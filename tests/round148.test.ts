import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { FrameClock } from '../src/shared/stream'
import { findInFile, findInFileSteps, runSliced, runSteps, SYNC_RATE } from '../src/shared/avSync'
import { measureLead, measureLeadSteps } from '../src/shared/lipProbe'
import { StreamProgramEngine } from '../src/main/streamProgramEngine'
import { isStreamScene, sceneLayoutTarget, type StreamScene } from '../src/shared/streamScenes'

const src = (p: string): string => readFileSync(join(__dirname, '..', p), 'utf8')

// Round 148: Chromium paints each video picture twice, a few ms apart. Before, the second copy waited out the paint slot and
// reached the clock 20 ms later as a new picture; the clock's kept picture gave way to it, so the video on the feed stepped 0, 2, 0, 2.
function run(sameAsUpdate: boolean, seed = 3): Map<string, number> {
  let now = 0
  let tick = null as (() => void) | null
  const sent: number[] = []
  const c = new FrameClock(30, (f) => { sent.push(f[0] | (f[1] << 8)); return true }, () => now, (fn) => { tick = fn; return 1 as never }, () => { tick = null })
  c.keepOne = true
  let r = seed
  const rnd = (): number => { r = (r * 1103515245 + 12345) & 0x7fffffff; return r / 0x7fffffff }
  // video picture n painted at about n/30 s (±7 ms, as measured), then again 2-5 ms later
  const ev: { t: number; n: number; second: boolean }[] = []
  for (let n = 1; n <= 300; n++) {
    const t = n * (1000 / 30) + (rnd() - 0.5) * 14
    ev.push({ t, n, second: false })
    ev.push({ t: sameAsUpdate ? t + 2 + rnd() * 3 : t + 20, n, second: true })
  }
  ev.sort((a, b) => a.t - b.t)
  let p = 0
  c.start()
  // ticks every 11 ms (period / 3), the phase of the page's pictures drifting against them
  for (now = 0; now < 301 * (1000 / 30); now += 11.1) {
    while (p < ev.length && ev[p].t <= now) {
      const e = ev[p++]; const f = new Uint8Array([e.n & 255, e.n >> 8])
      if (e.second && sameAsUpdate) c.update(f); else c.push(f)
    }
    tick?.()
  }
  const steps = new Map<string, number>()
  for (let i = 1; i < sent.length; i++) { const k = String(sent[i] - sent[i - 1]); steps.set(k, (steps.get(k) ?? 0) + 1) }
  return steps
}

describe('Round 148: the video on the OBS/vMix feed moves one picture per frame', () => {
  it('the late copy of a picture pushed out the next one (the old way)', () => {
    let bad = 0
    for (const seed of [1, 2, 3, 4, 5]) { const s = run(false, seed); bad += (s.get('0') ?? 0) + (s.get('2') ?? 0) }
    expect(bad).toBeGreaterThan(50)
  })
  it('a copy of the same moment only refreshes the picture: every picture goes out, in order', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const s = run(true, seed)
      const ones = s.get('1') ?? 0
      const other = [...s.entries()].filter(([k]) => k !== '1').reduce((a, [, v]) => a + v, 0)
      expect(ones).toBeGreaterThan(280)
      expect(other).toBeLessThanOrEqual(6)
    }
  })
  it('update keeps the picture number (no new picture) and works before the first picture', () => {
    let now = 0
    const sent: number[] = []
    let tick = null as (() => void) | null
    const c = new FrameClock(30, (f) => { sent.push(f[0]); return true }, () => now, (fn) => { tick = fn; return 1 as never }, () => { tick = null })
    c.keepOne = true
    c.update(new Uint8Array([7]))
    c.start(); tick?.()
    expect(sent).toEqual([7])
    c.update(new Uint8Array([8])) // the same moment, newer copy: the next frame repeats with it
    now = 34; tick?.()
    expect(sent).toEqual([7, 8])
    expect(c.repeats).toBe(1)
  })
  it('the paint handler treats a paint within 8 ms of the one before as the same moment', () => {
    const s = src('src/main/streamCapture.ts')
    expect(s).toContain('const SAME_MS = 8')
    expect(s).toContain('deliver(image, true)')
    expect(src('src/main/captureHelper.ts')).toContain('if (same) { pacer.update(f); return }')
  })
})

describe('Round 148: the lip sync check gives way to the feed', () => {
  const noise = (n: number, seed: number): Float32Array => { let a = seed >>> 0; return Float32Array.from({ length: n }, () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 - 0.5 }) }
  it('the step versions give the same answers as before', () => {
    const ref = noise(12 * SYNC_RATE, 9)
    const seg = ref.slice(5 * SYNC_RATE, 7 * SYNC_RATE)
    expect(runSteps(findInFileSteps(ref, 1, seg))).toEqual(findInFile(ref, 1, seg))
    expect(findInFile(ref, 1, seg)?.mediaSec).toBeCloseTo(6, 3)
  })
  it('runSliced pauses every few ms and the result is the same', async () => {
    const ref = noise(20 * SYNC_RATE, 4)
    const seg = ref.slice(9 * SYNC_RATE, 11 * SYNC_RATE)
    let pauses = 0
    const r = await runSliced(findInFileSteps(ref, 0, seg), 2, async () => { pauses++ })
    expect(r?.mediaSec).toBeCloseTo(9, 3)
    expect(pauses).toBeGreaterThan(3)
  })
  it('no step of a whole check takes long (each slice is short)', async () => {
    const fr = 64 * 36
    const mk = (n: number, off: number): Uint8Array => { const g = new Uint8Array(n * fr); for (let i = 0; i < n; i++) for (let k = 0; k < fr; k++) g[i * fr + k] = (((i + off) * 37) ^ (k * 13)) & 255; return g }
    const ref = noise(20 * SYNC_RATE, 2)
    const o = { outGray: mk(120, 30), outPts: Array.from({ length: 120 }, (_, i) => 10 + i / 30), refGray: mk(240, 0), refPts: Array.from({ length: 240 }, (_, i) => 9 + i / 30), outSound: ref.slice(10 * SYNC_RATE, 14 * SYNC_RATE), outSoundStart: 10, refSound: ref, refSoundStart: 0 }
    // Round 200: a busy test computer can stop this process in the middle of any step (52 ms once on GitHub), and that says nothing
    // about the step. The check runs the same steps every time, so each step counts with its shortest time of three runs.
    const want = measureLead(o)
    const once = (): number[] => {
      const g = measureLeadSteps(o), took: number[] = []
      for (;;) { const t = performance.now(); const r = g.next(); took.push(performance.now() - t); if (r.done) { expect(r.value).toEqual(want); return took } }
    }
    const runs = [once(), once(), once()]
    expect(new Set(runs.map((r) => r.length)).size).toBe(1)
    expect(runs[0].length).toBeGreaterThan(250) // before, the whole check (about 1 s here) was one block
    expect(Math.max(...runs[0].map((_, i) => Math.min(...runs.map((r) => r[i]))))).toBeLessThan(40)
  })
  it('the main process runs the check in slices', () => {
    const s = src('src/main/lipProbe.ts')
    expect(s).toContain('return await runSliced(measureLeadSteps({')
    expect(s).not.toMatch(/return measureLead\(/)
  })
})

describe('Round 148: a pre-service scene can change the stream layout', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })
  const base: StreamScene = { id: 'sc-1', name: 'Welcome', items: [{ kind: 'countdown', seconds: 10 }], followAtZero: true }
  const make = (scenes: StreamScene[], left: { v: number | null }) => {
    const used: [string | null, string][] = []
    const e = new StreamProgramEngine({
      onChange: () => {}, now: () => Date.now(), scene: (id) => scenes.find((x) => x.id === id) ?? null,
      resolver: { slides: () => null, video: () => null, problem: () => null }, countdownLeft: () => left.v,
      useLayout: (id, why) => { used.push([id, why]) }
    })
    return { e, used }
  }
  it('saves and checks the two choices', () => {
    expect(isStreamScene({ ...base, layout: 'layout-1', endLayout: 'off' })).toBe(true)
    expect(isStreamScene({ ...base, layout: 'bad id!' })).toBe(false)
    expect(isStreamScene(base)).toBe(true) // a Round 145 scene leaves the layout as it is
    expect([sceneLayoutTarget(undefined), sceneLayoutTarget('off'), sceneLayoutTarget('layout-2')]).toEqual([undefined, null, 'layout-2'])
  })
  it('its layout when it starts, the end layout when the countdown reaches zero', () => {
    const left = { v: 5_000 as number | null }
    const { e, used } = make([{ ...base, layout: 'before', endLayout: 'sermon' }], left)
    e.dispatch({ type: 'scene', id: 'sc-1' })
    expect(used).toEqual([['before', 'the scene "Welcome" started']])
    vi.advanceTimersByTime(300); left.v = 0; vi.advanceTimersByTime(300)
    expect(used[1]).toEqual(['sermon', 'the scene "Welcome" ended'])
    expect(e.get().mode).toBe('follow')
    e.dispose()
  })
  it('the end layout also when stopped; another scene uses its own and not the first one\'s end layout', () => {
    const left = { v: null as number | null }
    const scenes: StreamScene[] = [{ ...base, endLayout: 'off' }, { ...base, id: 'sc-2', name: 'Promo', layout: 'promo' }]
    const { e, used } = make(scenes, left)
    e.dispatch({ type: 'scene', id: 'sc-1' })
    expect(used).toEqual([]) // no layout while it plays: left as it is
    e.dispatch({ type: 'scene', id: 'sc-2' })
    expect(used).toEqual([['promo', 'the scene "Promo" started']])
    e.dispatch({ type: 'stopScene' })
    expect(used.length).toBe(1) // sc-2 has no end layout
    e.dispatch({ type: 'scene', id: 'sc-1' }); e.dispatch({ type: 'follow' })
    expect(used[1]).toEqual([null, 'the scene "Welcome" ended'])
    e.dispose()
  })
  it('a layout that cannot be used is written to the log and the scene still plays', () => {
    const logs: string[] = []
    const e = new StreamProgramEngine({
      onChange: () => {}, now: () => Date.now(), scene: () => ({ ...base, layout: 'gone' }),
      resolver: { slides: () => null, video: () => null, problem: () => null }, log: (_l, m) => { logs.push(m) },
      useLayout: () => { throw new Error('that layout is not saved any more') }
    })
    e.dispatch({ type: 'scene', id: 'sc-1' })
    expect(e.get().scene?.name).toBe('Welcome')
    expect(logs.some((m) => /layout could not be changed .*not saved any more/.test(m))).toBe(true)
    e.dispose()
  })
  it('the main process puts the saved layout on the stream; the editor and the bar monitor', () => {
    expect(src('src/main/index.ts')).toContain("const v = applySavedLayout(settings.get('streamLayout'), settings.get('streamLayouts') ?? [], id)")
    expect(src('src/renderer/src/operator/StreamScenes.tsx')).toContain("data-scene-layout={k}")
    const bar = src('src/renderer/src/operator/StreamProgramBar.tsx')
    expect(bar).toContain('<StreamLayoutView layout={settings.streamLayout}')
    expect(bar).toContain('{(own || layoutOn) && (')
  })
})
