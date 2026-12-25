import { describe, expect, it } from 'vitest'
import { EventEmitter } from 'node:events'
import { readFileSync } from 'node:fs'
import { connect } from 'node:net'
import { ClockedVideoSound } from '../src/main/videoSound'
import { AppAudioFeed } from '../src/main/appAudioFeed'
import { CaptureHub } from '../src/main/captureHub'
import { DEFAULT_RECORD, buildRecordArgs } from '../src/shared/record'
import type { VideoClock } from '../src/shared/videoClock'

/** A decoder whose sound says where in the file it is: sample value = seconds / 100. */
function fakeDecoder(starts: number[]) {
  return ((_c: string, a: string[]) => {
    const at = Number(a[a.indexOf('-ss') + 1]); starts.push(at)
    const out = Object.assign(new EventEmitter(), { pause() {}, resume() {} })
    const child = Object.assign(new EventEmitter(), { stdout: out, stderr: new EventEmitter(), kill() {} })
    queueMicrotask(() => { const n = 48000 * 10, b = Buffer.alloc(n * 8); for (let i = 0; i < n; i++) { const v = (at + i / 48000) / 100; b.writeFloatLE(v, i * 8); b.writeFloatLE(v, i * 8 + 4) } out.emit('data', b) })
    return child
  }) as never
}
const setup = () => {
  const starts: number[] = [], told: (VideoClock | null)[] = []
  const t = { now: 1_000_000 }
  const s = new ClockedVideoSound({ ffmpeg: () => 'ffmpeg', videoFile: () => '/v.mp4', tell: (c) => told.push(c), now: () => t.now, spawnIt: fakeDecoder(starts) })
  s.room({ assetId: 7, playing: true, loop: false, positionMs: 2000, seekToken: 1, at: t.now }, 60)
  return { s, t, starts, told }
}
const silence = (): Buffer => Buffer.alloc(960 * 8)
const settle = () => new Promise<void>((r) => setTimeout(r, 5))
const last = (b: Buffer): number => b.readFloatLE(b.length - 8) * 100

describe('Round 169: the video sound of an own-size recording', () => {
  it('puts the moment of the video on the picture\u2019s own moment', async () => {
    const { s, t, told } = setup()
    expect(told).toEqual([]) // no recording yet: nothing is told or decoded
    s.start()
    expect(told[0]?.id).toBe(7)
    s.add(silence(), t.now + 500); await settle()
    expect(last(s.add(silence(), t.now + 520))).toBeCloseTo(2.52 + 959 / 48000, 2)
  })
  it('follows pictures that go out late', async () => {
    const { s, t } = setup()
    s.start(); s.pictureOffset(1100)
    s.add(silence(), t.now + 500); await settle()
    expect(last(s.add(silence(), t.now + 520))).toBeCloseTo(3.62 + 959 / 48000, 2)
  })
  it('is silent while the video is paused and after the recording, and leaves other sound alone', async () => {
    const { s, t, starts } = setup()
    const mic = silence(); mic.writeFloatLE(0.25, 0)
    expect(s.add(mic, t.now)).toBe(mic)
    s.start()
    s.room({ assetId: 7, playing: false, loop: false, positionMs: 2000, seekToken: 1, at: t.now }, 60)
    expect(s.add(mic, t.now + 100).readFloatLE(0)).toBeCloseTo(0.25)
    expect(starts).toEqual([])
    s.stop()
    expect(s.add(mic, t.now)).toBe(mic)
  })
  it('gives the feed\u2019s pieces their place from the origin the picture has', async () => {
    const walls: number[] = [], sizes: number[] = []
    const feed = new AppAudioFeed((pcm, wall) => { walls.push(wall); sizes.push(pcm.length / 8); return pcm })
    const port = await feed.open()
    const c = connect(port!, '127.0.0.1'); c.resume()
    await new Promise((r) => setTimeout(r, 120))
    feed.lineUp(5_000_000)
    const n = walls.length
    await new Promise((r) => setTimeout(r, 120))
    const before = sizes.slice(0, n).reduce((a, b) => a + b, 0)
    expect(walls[n]).toBeCloseTo(5_000_000 + before / 48, 0)
    expect(walls[n + 1] - walls[n]).toBeCloseTo(sizes[n] / 48, 1)
    c.destroy(); feed.close()
  })
  it('opens every recording page without its own video sound', () => {
    const src = readFileSync('src/main/index.ts', 'utf8')
    expect(src).toMatch(/recordHub = new CaptureHub\([^\n]*internalOutputUrl\(false\)/)
    expect(src.match(/startCaptureProcess\(network\.internalOutputUrl\(false\)/g)).toHaveLength(2)
    expect(src).toMatch(/startCapture: \(w, h, fps, onFrame, onAudio\) => \(\{ stop: recordHub\.subscribe/)
    const got: unknown[] = []
    const hub = new CaptureHub(() => ({ stop() {}, videoClock: (c: unknown) => got.push(c) }) as never)
    hub.subscribe(1, 1, 30, () => {}); hub.videoClock(null)
    expect(got).toEqual([null])
  })
  it('starts the sound of a new file at its place at once, and at the right one after a late start', async () => {
    const { s, t } = setup()
    s.start(); s.add(silence(), t.now + 500, true); await settle()
    s.pictureOffset(900); s.add(silence(), t.now + 520)
    // The next file's pictures are on time again: the offset of the one before is forgotten.
    expect(last(s.add(silence(), t.now + 540, true))).toBeCloseTo(2.54 + 959 / 48000, 1)
  })
  it('lets ffmpeg open the picture right after the sound', () => {
    const rec = { ...DEFAULT_RECORD, source: 'own' as const, encoder: 'libx264' as const }
    const a = buildRecordArgs(rec, 'Mic', 'win32', 'o.mkv', { appAudioPort: 5000, videoInput: 'tcp://127.0.0.1:6000' })
    const opts = (url: string): string[] => { const i = a.indexOf(url); return a.slice(a.lastIndexOf('-thread_queue_size', i), i) }
    for (const url of ['tcp://127.0.0.1:5000', 'tcp://127.0.0.1:6000']) expect(opts(url).join(' ')).toContain('-probesize 32 -analyzeduration 0')
    expect(opts('audio=Mic').join(' ')).not.toContain('probesize') // the microphone's own format is still looked at
  })
  it('lines a part up although its picture connects after the sound, and lets the part before finish', () => {
    const src = readFileSync('src/main/captureHelper.ts', 'utf8')
    expect(src).toMatch(/pacer\.start\(\)[\s\S]{0,500}toldOrigin > prev \+ 1000\) align\(toldOrigin\)/)
    expect(src).toContain('if (o.recording) sock?.end(); else sock?.destroy()')
    expect(readFileSync('src/main/recordController.ts', 'utf8')).toContain('if (!this.apart.has(old)) try { old.stdin.end() }')
  })
})
