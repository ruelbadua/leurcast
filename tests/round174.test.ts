import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { StreamProgramEngine } from '../src/main/streamProgramEngine'
import { isStreamScene, isStreamSceneItem, sceneItemLabel, sceneSteps, type SceneResolver, type StreamScene } from '../src/shared/streamScenes'
import { MicAlarm, MicLevel, silentFor } from '../src/shared/micWatch'
import { deskNote } from '../src/shared/desk'
import { parseOutline } from '../src/shared/remote'
import { collectRefIds } from '../src/shared/storageCleanup'
import { deskPage } from '../src/main/web/deskPage'
import { remotePage } from '../src/main/web/pages'
import { MOTION_LOOPS } from '../src/shared/motionLoops'
import { EventEmitter } from 'node:events'
import { VideoSoundTrack } from '../src/main/videoSound'

const loop = MOTION_LOOPS[0].id
const res: SceneResolver = {
  slides: () => null, video: (id) => (id === 4 ? { title: 'Promo' } : null), picture: (id) => (id === 9 ? { title: 'Poster' } : null),
  loop: (m) => m === loop, problem: () => null
}
const sc = (items: StreamScene['items']): StreamScene => ({ id: 'sc-1', name: 'Welcome', followAtZero: false, items })

describe('Round 174: a picture or motion loop as a scene step, and a video that repeats', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())
  it('accepts the new steps, still accepts the old ones, and refuses wrong ones', () => {
    expect(isStreamScene(sc([{ kind: 'picture', assetId: 9, title: 'Poster', seconds: 10 }, { kind: 'loop', motion: loop, title: 'L', seconds: 30 }, { kind: 'video', assetId: 4, title: 'Promo', times: 3 }, { kind: 'video', assetId: 4, title: 'Promo' }]))).toBe(true)
    for (const x of [{ kind: 'picture', assetId: 0, title: 'x', seconds: 10 }, { kind: 'picture', assetId: 9, title: 'x' }, { kind: 'loop', motion: '../x', title: 'x', seconds: 9 }, { kind: 'loop', motion: loop, title: 'x', seconds: 1 },
      { kind: 'video', assetId: 4, title: 'x', times: 0 }, { kind: 'video', assetId: 4, title: 'x', times: 1.5 }, { kind: 'video', assetId: 4, title: 'x', times: 999 }, { kind: 'video', assetId: 4, title: 'x', extra: 1 }]) expect(isStreamSceneItem(x)).toBe(false)
  })
  it('makes slides of them, and names what is gone', () => {
    const r = sceneSteps(sc([{ kind: 'picture', assetId: 9, title: 'Old name', seconds: 10, transition: { type: 'dip', ms: 500 } }, { kind: 'loop', motion: loop, title: 'Soft', seconds: 20 },
      { kind: 'picture', assetId: 1, title: 'Lost', seconds: 5 }, { kind: 'loop', motion: 'u-abcdef', title: 'Mine', seconds: 5 }]), res)
    expect(r.steps[0]).toMatchObject({ kind: 'slide', ms: 10_000, label: 'Poster', transition: { type: 'dip' }, slide: { media: { assetId: 9, kind: 'image', fit: 'contain', dim: 0 } } })
    expect(r.steps[1]).toMatchObject({ kind: 'slide', ms: 20_000, slide: { media: { kind: 'motion', motion: loop } } })
    expect(r.skipped).toEqual(['the picture "Lost" (not in the media library)', 'the motion loop "Mine" (deleted)'])
    expect(sceneItemLabel({ kind: 'video', assetId: 4, title: 'Promo', times: 3 })).toBe('Video: Promo (3 times)')
    expect(sceneItemLabel({ kind: 'video', assetId: 4, title: 'Promo' })).toBe('Video: Promo (to its end)')
  })
  const run = (items: StreamScene['items']) => {
    const e = new StreamProgramEngine({ onChange: () => {}, scene: () => sc(items), resolver: res, videoInfo: (id) => (id === 4 ? { durMs: 5_000, title: 'Promo' } : null) })
    e.dispatch({ type: 'scene', id: 'sc-1' })
    return e
  }
  it('plays the video the set number of times, from its start each time, then goes on', () => {
    const e = run([{ kind: 'video', assetId: 4, title: 'Promo', times: 3 }, { kind: 'picture', assetId: 9, title: 'Poster', seconds: 10 }])
    const seen: (string | undefined)[] = [e.get().scene?.label]
    const token = e.get().video!.seekToken
    vi.advanceTimersByTime(5_100); seen.push(e.get().scene?.label)
    expect(e.get().video).toMatchObject({ playing: true, positionMs: 0, seekToken: token + 1 })
    vi.advanceTimersByTime(5_100); seen.push(e.get().scene?.label)
    vi.advanceTimersByTime(5_100); seen.push(e.get().scene?.label)
    expect(seen).toEqual(['Promo (1 of 3)', 'Promo (2 of 3)', 'Promo (3 of 3)', 'Poster'])
    expect(e.get().video).toBeNull()
    vi.advanceTimersByTime(10_000) // round again: counted from one
    expect(e.get().scene?.label).toBe('Promo (1 of 3)')
    e.dispose()
  })
  it('a video without a number plays once, as before; stopping during a repeat stops', () => {
    const e = run([{ kind: 'video', assetId: 4, title: 'Promo' }, { kind: 'loop', motion: loop, title: 'Soft', seconds: 10 }])
    expect(e.get().scene?.label).toBe('Promo')
    vi.advanceTimersByTime(5_100)
    expect(e.get().scene?.label).toBe('Soft')
    e.dispose()
    const f = run([{ kind: 'video', assetId: 4, title: 'Promo', times: 2 }])
    f.dispatch({ type: 'stopScene' })
    vi.advanceTimersByTime(20_000)
    expect(f.get().scene).toBeNull()
    expect(f.get().video?.playing).toBe(false)
    f.dispose()
  })
})

describe('Round 174: the microphone on the technician desk', () => {
  it('shows the loudest reading of the last half second, and nothing when nobody listens', () => {
    const m = new MicLevel()
    expect(m.read(0)).toBeNull()
    m.feed(-40.4, 1_000); m.feed(-12.2, 1_100); m.feed(-50, 1_200)
    expect(m.read(1_250)).toBe(-12)
    m.feed(-Infinity, 1_700)
    expect(m.read(1_750)).toBe(-99)
    expect(m.read(4_000)).toBeNull()
  })
  it('keeps since when it has been silent, until it is heard everywhere', () => {
    const told: boolean[] = []
    const a = new MicAlarm((e) => told.push(e.silent), () => 100_000)
    a.report('stream', { device: 'm', silent: true, sec: 30, heard: false })
    expect(a.since).toBe(70_000)
    a.report('recording', { device: 'm', silent: true, sec: 5, heard: false })
    expect(a.since).toBe(70_000)
    a.report('stream', { device: 'm', silent: false, sec: 0, heard: true })
    expect(a.since).toBe(70_000)
    a.report('recording', { device: 'm', silent: false, sec: 0, heard: true })
    expect(a.since).toBeNull()
    expect(told).toEqual([true, false])
    expect([silentFor(1_000), silentFor(47_000), silentFor(200_000)]).toEqual([10, 40, 180])
  })
  it('the page has the meter and the warning, and no longer says that a change waits for the next start', () => {
    const p = deskPage('n', 'Church')
    expect(p).toContain('id="mic-level"'); expect(p).toContain('id="mic-warn"')
    expect(p).not.toContain('from their next start')
    expect(deskNote({ type: 'streamMic', device: 'Desk mic' }, 'Sam')).toBe('Sam changed the microphone to “Desk mic”.')
  })
})

describe('Round 174: Stream only on a web page slide', () => {
  it('carries the reason to the phone and the desk', () => {
    expect(parseOutline([{ id: 'w', text: '', noStream: 'A web page…' }, { id: 'a', text: 'Hi' }])).toMatchObject([{ id: 'w', noStream: 'A web page…' }, { id: 'a' }])
    expect(parseOutline([{ id: 'a', text: 'Hi' }])![0]).not.toHaveProperty('noStream')
    expect(remotePage('n', 'Church')).toContain('toStream&&sl.noStream')
    expect(deskPage('n', 'Church')).toContain('toStream&&sl.noStream')
    expect(readFileSync('src/main/network.ts', 'utf8')).toMatch(/noStream\s+if \(why\) throw new Error\(why\)/)
  })
})

describe('Round 174: files only a scene, a presentation or the countdown uses are not "unused"', () => {
  it('counts imported motion loops named in settings', () => {
    expect([...collectRefIds('{"kind":"loop","motion":"a-12"},{"kind":"picture","assetId":7}')].sort()).toEqual([12, 7])
  })
  it('the clean-up list leaves out what usedMediaIds finds', () => {
    const src = readFileSync('src/main/ipc.ts', 'utf8')
    expect(src).toContain('const used = usedMediaIds(db); return previewUnused(db).filter((a) => !used.has(a.id))')
    expect(src).toContain("ipcMain.handle('media:unused', () => unusedNow())")
    expect(src).toContain('new Set(unusedNow().map((a) => a.id))')
  })
})

describe('Round 174: long services', () => {
  it('ends the sound decoder of a video even while it waits to write', () => {
    const made: { sig: unknown[]; closed: number }[] = []
    const spawnIt = () => {
      const m = { sig: [] as unknown[], closed: 0 }; made.push(m)
      const stdout = Object.assign(new EventEmitter(), { pause: () => {}, resume: () => {}, destroy: () => { m.closed++ } })
      return Object.assign(new EventEmitter(), { stdout, stderr: new EventEmitter(), kill: (s?: unknown) => { m.sig.push(s); return true } }) as never
    }
    const t = new VideoSoundTrack('ffmpeg', 'a.mp4', 1, spawnIt)
    t.prepare(0); t.stop()
    expect(made).toEqual([{ sig: ['SIGKILL'], closed: 1 }])
  })
  it('the process that draws the stream begins with an empty cache, before its page opens', () => {
    const src = readFileSync('src/main/captureHelper.ts', 'utf8')
    expect(src.indexOf('defaultSession.clearCache()')).toBeGreaterThan(0)
    expect(src.indexOf('defaultSession.clearCache()')).toBeLessThan(src.indexOf('connect(o.port'))
  })
})
