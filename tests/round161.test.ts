import { describe, expect, it } from 'vitest'
import { EventEmitter } from 'node:events'
import { mkdtempSync, readFileSync, writeFileSync, existsSync, utimesSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PreviewCopies, previewArgs, previewName, wantsPreview, PREVIEW_WIDTH, type PreviewAsset } from '../src/main/videoPreview'
import { decodeQueryType, speedAdvice, type SpeedContext, type SpeedResult } from '../src/shared/speedCheck'
import { REST_CSS } from '../src/renderer/src/components/restContext'

const src = (p: string): string => readFileSync(join(__dirname, '..', p), 'utf8')
const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

/** A stand-in for ffmpeg: writes the output file and closes with `code` (or waits until killed). */
function fakeSpawn(opts: { code?: number; hold?: boolean; calls: string[][] }) {
  return ((_cmd: string, args: string[]) => {
    opts.calls.push(args)
    const p = new EventEmitter() as EventEmitter & { stderr: EventEmitter; pid: number; kill: () => void }
    p.stderr = new EventEmitter(); p.pid = 0
    p.kill = () => { setTimeout(() => p.emit('close', null), 1) }
    if (!opts.hold) setTimeout(() => { if ((opts.code ?? 0) === 0) writeFileSync(args[args.length - 1], 'mp4'); p.emit('close', opts.code ?? 0) }, 5)
    return p
  }) as never
}

function setup(o: { busy?: () => boolean; code?: number; hold?: boolean; width?: number | null } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'r161-'))
  const srcFile = join(root, 'video.mp4'); writeFileSync(srcFile, 'original')
  const asset: PreviewAsset = { id: 7, type: 'video', fileName: 'video.mp4', width: o.width === undefined ? 1920 : o.width }
  const calls: string[][] = []
  const pc = new PreviewCopies({ dir: join(root, 'previews'), ffmpeg: () => 'ffmpeg', asset: (id) => (id === 7 ? asset : null), sourcePath: () => srcFile, busy: o.busy ?? (() => false), spawnFn: fakeSpawn({ code: o.code, hold: o.hold, calls }) })
  return { root, pc, calls, asset, srcFile }
}

describe('Round 161: preview copies for the Live monitor, previews and stage display', () => {
  it('makes a 640-wide H.264 copy with the same frame rate and timeline, and its sound', () => {
    const a = previewArgs('in.mp4', 'out.mp4')
    expect(a.join(' ')).toContain(`scale='min(${PREVIEW_WIDTH},iw)':-2`)
    expect(a).toContain('libx264')
    expect(a.join(' ')).not.toMatch(/fps=|-r /) // no frame rate change: the copy follows the audience screen frame for frame
    expect(a.join(' ')).toContain('-map 0:a:0?') // sound for the operator's headphones (Preview monitor)
    expect(a).toContain('+faststart')
    expect(a[a.indexOf('-threads') + 1]).toBe('2')
    expect(a[a.length - 1]).toBe('out.mp4')
  })

  it('names copies by id and file, and only for videos wider than 960 (or not measured)', () => {
    expect(previewName(3, 'a.mp4')).toMatch(/^3-[0-9a-f]{10}\.mp4$/)
    expect(previewName(3, 'a.mp4')).not.toBe(previewName(3, 'b.mp4'))
    expect(wantsPreview({ id: 1, type: 'video', fileName: 'x', width: 1920 })).toBe(true)
    expect(wantsPreview({ id: 1, type: 'video', fileName: 'x', width: null })).toBe(true)
    expect(wantsPreview({ id: 1, type: 'video', fileName: 'x', width: 854 })).toBe(false)
    expect(wantsPreview({ id: 1, type: 'image', fileName: 'x', width: 4000 })).toBe(false)
    expect(wantsPreview({ id: 1, type: 'video', fileName: 'x', width: 1920, deleted: true })).toBe(false)
  })

  it('serves the original until the copy is made, then the copy', async () => {
    const { pc, calls, root } = setup()
    expect(await pc.pathFor(7)).toBeNull()
    for (let i = 0; i < 40 && !(await pc.pathFor(7)); i++) await wait(10)
    const p = await pc.pathFor(7)
    expect(p).toMatch(/previews[\\/]7-[0-9a-f]{10}\.mp4$/)
    expect(calls).toHaveLength(1)
    expect(readdirSync(join(root, 'previews')).filter((n) => n.startsWith('.'))).toEqual([]) // no half-written file left
    pc.stop(); rmSync(root, { recursive: true, force: true })
  })

  it('never starts while the live service is busy, and stops a running copy when it gets busy', async () => {
    let busy = true
    const { pc, calls, root } = setup({ busy: () => busy, hold: true })
    pc.want(7)
    await wait(30)
    expect(calls).toHaveLength(0) // a video plays, a stream or recording runs: nothing is made
    busy = false
    ;(pc as unknown as { tick(): void }).tick()
    await wait(30)
    expect(calls).toHaveLength(1)
    expect(pc.status().making).toBe(7)
    busy = true
    ;(pc as unknown as { tick(): void }).tick()
    await wait(30)
    expect(pc.status()).toEqual({ queued: 1, making: null }) // stopped and queued again
    pc.stop(); rmSync(root, { recursive: true, force: true })
  })

  it('makes a new copy when the original file changes, and sweeps copies nobody uses', async () => {
    const { pc, root } = setup()
    pc.want(7)
    for (let i = 0; i < 40 && !(await pc.pathFor(7)); i++) await wait(10)
    const p = (await pc.pathFor(7))!
    const old = Date.now() / 1000 - 100
    utimesSync(p, old, old) // the original is now newer than its copy (made smooth, or replaced)
    ;(pc as unknown as { ready: Map<number, string> }).ready.clear()
    expect(await pc.pathFor(7)).toBeNull()
    writeFileSync(join(root, 'previews', '99-0123456789.mp4'), 'stale')
    writeFileSync(join(root, 'previews', 'notes.txt'), 'not ours')
    await pc.sweep()
    expect(existsSync(join(root, 'previews', '99-0123456789.mp4'))).toBe(false)
    expect(existsSync(join(root, 'previews', 'notes.txt'))).toBe(true)
    pc.stop(); rmSync(root, { recursive: true, force: true })
  })

  it('a small video plays its original: no copy, no ffmpeg', async () => {
    const { pc, calls, root } = setup({ width: 640 })
    expect(await pc.pathFor(7)).toBeNull()
    await wait(30)
    expect(calls).toHaveLength(0)
    pc.stop(); rmSync(root, { recursive: true, force: true })
  })

  it('previews and the stage display ask for media://preview, the audience screens keep the original', () => {
    expect(src('src/renderer/src/operator/Monitors.tsx')).toContain("src={mediaUrl('preview', assetId)}")
    const aud = src('src/renderer/src/audience/Audience.tsx')
    expect(aud).toContain("mediaUrl(preview && follower ? 'preview' : 'asset', asset.id)")
    expect(src('src/renderer/src/stage/StageView.tsx')).toContain('<Foreground state={media} black={false} follower preview />')
    // The second screen is an audience screen: it is a follower without `preview`.
    expect(aud).toMatch(/<AudienceForeground black=\{live\.black\} follower=\{second\}/)
    expect(src('src/main/mediaProtocol.ts')).toMatch(/url\.host === 'preview' && a\.type === 'video' && preview/)
    // Copies live outside thumbs/, which the storage cleanup empties of files the library does not know.
    expect(src('src/main/index.ts')).toContain("dir: join(dirs.root, 'previews')")
  })
})

describe('Round 161: a slide nobody sees rests', () => {
  it('a covered or black slide pauses its loops and background video', () => {
    const ov = src('src/renderer/src/components/OutputView.tsx')
    expect(ov).toContain('const resting = covered || frame.black')
    expect(ov).toContain('<RestContext.Provider value={resting}>')
    expect(ov).toMatch(/if \(resting\) el\.pause\(\)/)
    expect(REST_CSS).toContain('animation-play-state: paused')
    expect(src('src/renderer/src/components/MotionDesignView.tsx')).toContain('document.hidden || restRef.current) return')
  })
})

describe('Round 161: the speed check names the cause of dropped video frames', () => {
  const ctx: SpeedContext = { liveCountdowns: 'auto', livePreviews: true, gpuEnabled: true, gpuAccelerated: true, outputWidth: 1920, outputHeight: 1080 }
  const video = (extra: Partial<SpeedResult>): SpeedResult => ({ id: 'video', fps: 49.7, worstMs: 483, droppedPct: 72.7, status: 'slow', assetId: 4, ...extra })
  it('asks the engine about the file’s own codec and bit depth', () => {
    expect(decodeQueryType('h264', false)).toContain('avc1.64')
    expect(decodeQueryType('hevc', true)).toContain('hvc1.2')
    expect(decodeQueryType('av1', true)).toContain('.10')
    expect(decodeQueryType('prores', false)).toBeNull()
  })
  it('says when the processor decodes the video, with one button to fix it', () => {
    const a = speedAdvice([video({ decode: { by: 'processor', codec: 'hevc', width: 3840, height: 2160, fps: 59.94, tenBit: true } })], ctx)
    const d = a.find((x) => x.id === 'decode')!
    expect(d.title).toMatch(/decoded by the processor/)
    expect(d.detail).toContain('HEVC 10-bit 3840 × 2160 at 60 fps')
    expect(d.action?.do).toEqual({ kind: 'smoothVideo', id: 4 })
    expect(a.find((x) => x.id === 'video')?.action).toBeUndefined() // one button, not two
  })
  it('says when the audience screen played a video during the test', () => {
    const a = speedAdvice([video({ alsoPlaying: 'Phil Wickham - What An Awesome God' })], ctx)
    expect(a.find((x) => x.id === 'busy')?.detail).toContain('Run the check again with nothing playing')
  })
  it('a smooth result needs neither note', () => {
    const a = speedAdvice([video({ status: 'good', droppedPct: 0, decode: { by: 'graphics', codec: 'h264', width: 1920, height: 1080, fps: 30, tenBit: false }, alsoPlaying: 'x' })], ctx)
    expect(a.some((x) => x.id === 'decode' || x.id === 'busy')).toBe(false)
  })
})

describe('Round 161: settings row', () => {
  it('a long list takes at most half the row, so its label keeps room', () => {
    expect(src('src/renderer/src/operator/settingsUi.tsx')).toContain('min-w-0 max-w-[50%] shrink-0')
  })
})
