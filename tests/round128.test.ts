import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { FrameClock } from '../src/shared/stream'
import { SOUND_WATCH_JS } from '../src/main/web/pages'
import { cornerOf, DEFAULT_CAMERA, stripCameras, withCorner, type CameraSettings } from '../src/shared/camera'

type Step = (s: Record<string, number>, w: number, c: number, m: number) => number
const swStep = new Function(`${SOUND_WATCH_JS}; return swStep`)() as Step

/** Runs the watch every 250 ms; `sound(t)` and `video(t)` give the sound clock and the video's clock at wall time t (seconds). */
function watch(seconds: number, sound: (t: number) => number, video: (t: number) => number): { t: number; ms: number }[] {
  const s = {} as Record<string, number>
  const out: { t: number; ms: number }[] = []
  for (let t = 0; t <= seconds; t += 0.25) { const ms = swStep(s, t, sound(t), video(t)); if (ms) out.push({ t, ms }) }
  return out
}

describe('Round 128: the stream sound is kept with its video', () => {
  it('does nothing in normal play, over loops, or with a slow drift between the clocks', () => {
    expect(watch(600, (t) => t + 3, (t) => t)).toEqual([])
    expect(watch(300, (t) => t, (t) => t % 7.3)).toEqual([]) // a looping 7.3 s video
    expect(watch(600, (t) => t * 0.999, (t) => t)).toEqual([]) // 0.1% drift, 0.6 s over ten minutes
    expect(watch(600, (t) => t, (t) => t * 0.999)).toEqual([])
    // clocks that read with up to ±20 ms of jitter (the sound clock moves in 10 ms steps, the video's in frames)
    let r = 3; const rnd = (): number => { r = (r * 1103515245 + 12345) & 0x7fffffff; return r / 0x7fffffff - 0.5 }
    expect(watch(1200, (t) => t + rnd() * 0.04, (t) => t + rnd() * 0.04)).toEqual([])
  })

  it('re-seats the video once when the sound processing stopped for half a second while the video ran on (the user’s stall)', () => {
    // Sound clock stops from 115.5 s to 116.05 s, then runs on 0.55 s behind the video for good.
    const sound = (t: number): number => (t < 115.5 ? t : t < 116.05 ? 115.5 : t - 0.55)
    const hits = watch(300, sound, (t) => t)
    expect(hits.length).toBe(1)
    expect(hits[0].t).toBeGreaterThan(116)
    expect(hits[0].t).toBeLessThan(117.5)
    expect(hits[0].ms).toBeGreaterThan(450)
    expect(hits[0].ms).toBeLessThan(600)
  })

  it('a stall of the whole page (video and sound stop together) or a short hiccup is left alone', () => {
    const both = (t: number): number => (t < 50 ? t : t < 50.6 ? 50 : t - 0.6)
    expect(watch(120, both, both)).toEqual([])
    const blip = (t: number): number => (t < 50 ? t : t < 50.06 ? 50 : t - 0.06) // 60 ms
    expect(watch(120, blip, (t) => t)).toEqual([])
  })

  it('the watch is in the stream page, for videos and music, and logs what it did', () => {
    const src = readFileSync(join(__dirname, '../src/main/web/pages.ts'), 'utf8')
    expect(src).toContain('${SOUND_WATCH_JS}')
    expect(src).toMatch(/connect\(vgain\);watchSound\(v\)/)
    expect(src).toMatch(/g\.connect\(mgain\);watchSound\(a\)/)
    expect(src).toContain('x.currentTime=x.currentTime')
    expect(src).toContain('behind its video')
  })
})

describe('Round 128: a kept picture never holds the stream picture back more than two frames', () => {
  it('a kept picture older than two frames gives way to the newest', () => {
    let now = 0
    let tick = null as (() => void) | null
    const sent: number[] = []
    const c = new FrameClock(30, (f) => { sent.push(f[0]); return true }, () => now, (fn) => { tick = fn; return 1 as never }, () => { tick = null })
    c.keepOne = true
    c.start()
    c.push(new Uint8Array([1])); tick?.() // sends 1
    now = 10; c.push(new Uint8Array([2])); now = 12; c.push(new Uint8Array([3])) // 2 kept
    now = 34; tick?.()
    expect(sent).toEqual([1, 2])
    // 4 painted, then 5 painted 80 ms later before the next send: 4 is too old by then
    now = 40; c.push(new Uint8Array([4])); now = 120; c.push(new Uint8Array([5]))
    now = 121; tick?.()
    expect(sent.includes(4)).toBe(false)
    expect(sent[sent.length - 1]).toBe(5)
  })
})

describe('Round 128: the bottom bar Camera panel', () => {
  const base: CameraSettings = { ...DEFAULT_CAMERA, stream: { ...DEFAULT_CAMERA.stream, layout: 'pip', corner: 'br' } }

  it('lists the named cameras, and the camera chosen in Settings when it has no name yet', () => {
    expect(stripCameras(DEFAULT_CAMERA)).toEqual([])
    const one = { ...DEFAULT_CAMERA, deviceId: 'abc', deviceLabel: 'USB Camera' }
    expect(stripCameras(one)).toEqual([{ id: '', name: 'USB Camera', active: true }])
    const named = { ...one, sources: [{ id: 'c1', name: 'Pulpit', deviceId: 'abc', deviceLabel: 'USB Camera', mirror: false }] }
    expect(stripCameras(named)).toEqual([{ id: 'c1', name: 'Pulpit', active: true }])
    const other = { ...named, deviceId: 'zzz', deviceLabel: 'Wide cam' }
    expect(stripCameras(other).map((x) => x.name)).toEqual(['Pulpit', 'Wide cam'])
  })

  it('moves the camera to a corner, keeping everything else', () => {
    const tl = withCorner(base, 'stream', 'tl')
    expect(tl.stream).toEqual({ ...base.stream, corner: 'tl' })
    expect(tl.screen).toBe(base.screen)
    expect(cornerOf(tl, 'stream')).toBe('tl')
    // a layout without a corner picture becomes "camera in a corner"
    const full = { ...base, stream: { ...base.stream, layout: 'full' as const } }
    expect(withCorner(full, 'stream', 'bl').stream.layout).toBe('pip')
    // "slides in a corner" keeps its layout; its slides move
    const sl = { ...base, stream: { ...base.stream, layout: 'slides' as const } }
    expect(withCorner(sl, 'stream', 'tr').stream).toMatchObject({ layout: 'slides', corner: 'tr' })
    const both = withCorner(base, 'both', 'tr')
    expect(both.screen.corner).toBe('tr'); expect(both.stream.corner).toBe('tr')
    expect(cornerOf(both, 'both')).toBe('tr')
    expect(cornerOf(base, 'screen')).toBeNull() // projector shows slides only
  })

  it('the panel shows the cameras and the four corner buttons, and appears once a camera is named', () => {
    const v = readFileSync(join(__dirname, '../src/renderer/src/operator/CameraViews.tsx'), 'utf8')
    expect(v).toContain('aria-label="Camera position"')
    expect(v).toContain("(['tl', 'tr', 'bl', 'br'] as Corner[])")
    expect(v).toContain('stripCameras(cam)')
    const f = readFileSync(join(__dirname, '../src/renderer/src/operator/FloatingTools.tsx'), 'utf8')
    expect(f).toContain("(cam.sources ?? []).length > 0")
  })
})

describe('Round 128: the page sound allowance', () => {
  it('takes each picture 20 ms earlier (the sound always came after its picture in the measured streams)', async () => {
    const { WORKLET_SOUND_DELAY_MS, PAGE_SOUND_DELAY_MS } = await import('../src/main/streamController')
    expect(WORKLET_SOUND_DELAY_MS).toBe(20)
    expect(WORKLET_SOUND_DELAY_MS).toBeLessThan(PAGE_SOUND_DELAY_MS)
  })
  it('the log says the page sound timing', () => {
    const src = readFileSync(join(__dirname, '../src/main/web/pages.ts'), 'utf8')
    expect(src).toContain('Stream sound timing: output latency')
  })
})
