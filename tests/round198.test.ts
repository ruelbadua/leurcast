import { afterEach, describe, expect, it, vi } from 'vitest'
import { CameraWall, type CameraWallDeps } from '../src/main/cameraWall'
import { deskPage } from '../src/main/web/deskPage'
import { outputPage } from '../src/main/web/pages'
import { DEFAULT_CAMERA, type CameraSettings } from '../src/shared/camera'
import { parseSeen, parseStreamShots, shotOf, wallCameras, wallOpens, type StreamShot, type WallOpen } from '../src/shared/cameraWall'
import { isNetworkSettings } from '../src/shared/remote'
import { BUILTIN_LAYOUTS, EMPTY_FEED, layoutById, stageBoxes, stageShortName } from '../src/shared/stage'
import { DEFAULT_STAGE_AUTO, FRAMED_NOTES, isStageAuto, stageAutoFull, stageLayoutNow } from '../src/shared/stageAuto'
import { buildStagePayload } from '../src/shared/stagePayload'
import { validateSetting } from '../src/shared/validate'

const framed = layoutById([], 'builtin:framed'), notes = layoutById([], FRAMED_NOTES)
const place = (e: { x: number; y: number; w: number; h: number }) => [e.x, e.y, e.w, e.h]
describe('round 198: Framed with notes', () => {
  it('is Framed exactly while there are no notes, and only Next gives way when there are', () => {
    expect(notes.id).toBe(FRAMED_NOTES); expect(stageShortName(notes)).toBe('Framed + notes'); expect(new Set(BUILTIN_LAYOUTS.map((l) => l.id)).size).toBe(BUILTIN_LAYOUTS.length)
    for (const empty of ['', '  \n']) expect(stageBoxes(notes.elements, { notes: empty })).toEqual(framed.elements)
    const on = stageBoxes(notes.elements, { notes: 'Greet the visitors' })
    expect(on.map((e) => e.kind)).toEqual(['current', 'next', 'notes', 'message', 'clock', 'timer'])
    for (const e of on) if (e.kind !== 'next' && e.kind !== 'notes') expect(place(e)).toEqual(place(framed.elements.find((f) => f.id === e.id)!))
    const [n, no] = [on[1], on[2]]; expect(n.x + n.w).toBeLessThan(no.x); expect(no.x + no.w).toBe(63)
  })
  it('reaches a stage tablet in the same way', () => {
    const kinds = (t: string) => buildStagePayload({ ...EMPTY_FEED, hasLive: true, notes: t }, notes, { messages: [], props: [], timers: {} } as never, [{ id: 't', name: 'T', kind: 'countdown', ms: 1 } as never], 0).items.map((i) => `${i.kind} ${i.w}`)
    expect(kinds('Hi')).toContain('notes 35'); expect(kinds('')).not.toContain('notes 35'); expect(kinds('')).toContain('next 60')
  })
  it('works for a layout of your own: the box above or to the left grows; a box on top of others only goes away', () => {
    const b = (id: string, kind: string, x: number, y: number, w: number, h: number, o = {}) => ({ ...framed.elements[0], id, kind, x, y, w, h, ...o }) as never
    const go = (l: never[]) => stageBoxes(l, { notes: '' }).map((e) => [e.id, ...place(e)])
    expect(go([b('a', 'current', 0, 0, 50, 40), b('n', 'notes', 0, 45, 50, 50, { hideEmpty: true })])).toEqual([['a', 0, 0, 50, 95]])
    expect(go([b('a', 'current', 0, 0, 100, 100), b('n', 'notes', 20, 45, 50, 50, { hideEmpty: true })])).toEqual([['a', 0, 0, 100, 100]])
    expect(go([b('n', 'notes', 20, 45, 50, 50)])).toHaveLength(1) // not marked: stays, as before
    expect(validateSetting('stageLayouts', [{ ...notes, id: 'mine' }]).ok).toBe(true)
    expect(validateSetting('stageLayouts', [{ ...notes, id: 'mine', elements: [{ ...notes.elements[0], hideEmpty: 1 }] }]).ok).toBe(false)
  })
  it('is what Auto uses for slides; Framed given by round 197 becomes it, Framed chosen since then stays', () => {
    for (const k of ['slides', 'powerpoint', 'webslides', 'image'] as const) expect(DEFAULT_STAGE_AUTO[k]).toBe(FRAMED_NOTES)
    const { rev: _r, ...r197 } = { ...DEFAULT_STAGE_AUTO, on: true, slides: 'builtin:framed', powerpoint: 'builtin:slides', webslides: 'builtin:framed', image: 'builtin:framed', song: 'builtin:framed' }
    expect(isStageAuto(r197)).toBe(true)
    expect(stageAutoFull(r197)).toMatchObject({ on: true, rev: 198, slides: FRAMED_NOTES, webslides: FRAMED_NOTES, image: FRAMED_NOTES, powerpoint: 'builtin:slides', song: 'builtin:framed' })
    const since = { ...stageAutoFull(r197), slides: 'builtin:framed' }; expect(isStageAuto(since)).toBe(true); expect(stageAutoFull(since)).toEqual(since)
    expect(stageLayoutNow({ stageLayoutId: 'x', stageAuto: since }, 'slides')).toBe('builtin:framed')
  })
})

const src = (n: number, o = {}) => ({ id: `c${n}`, name: `Cam ${n}`, deviceId: `id${n}`, deviceLabel: `USB ${n} (0c45:000${n})`, mirror: false, ...o })
const camera = (active: number, stream = {}): CameraSettings => ({ ...DEFAULT_CAMERA, width: 1920, height: 1080, sources: [src(1), src(2), src(3)], deviceId: `id${active}`, deviceLabel: `USB ${active} (0c45:000${active})`, stream: { ...DEFAULT_CAMERA.stream, layout: 'full', ...stream } })
const key = (n: number) => `id${n}|USB ${n} (0c45:000${n})`
const keys = (l: WallOpen[]) => l.map((x) => x.key)

describe('round 198: which cameras LeurCast opens for the desk', () => {
  const none = new Set<string>()
  it('never one the stream shows or has; at the size set in LeurCast', () => {
    expect(keys(wallOpens(camera(1), false, none))).toEqual([key(1), key(2), key(3)]); expect(wallOpens(camera(1), false, none)[0]).toMatchObject({ width: 1920, height: 1080, fps: 30 })
    expect(keys(wallOpens(camera(1), true, none))).toEqual([key(2), key(3)])
    expect(keys(wallOpens(camera(1, { layout: 'equal', second: 'c3' }), true, none))).toEqual([key(2)])
    expect(keys(wallOpens(camera(1, { layout: 'off' }), true, none))).toHaveLength(3)
    expect(keys(wallOpens(camera(1, { layout: 'off' }), true, new Set([key(2)])))).toEqual([key(1), key(3)]) // kept open by the stream for a quick way back
  })
  it('none when the stream has "the first camera", which can be any; one device named twice once', () => {
    const c = { ...camera(1), deviceId: '', deviceLabel: '' }; expect(wallOpens(c, true, none)).toEqual([])
    expect(keys(wallOpens({ ...camera(1), sources: [src(1), src(1, { id: 'c2' })] }, false, none))).toEqual([key(1)])
    expect(wallCameras({ ...DEFAULT_CAMERA, deviceLabel: 'Webcam' })).toMatchObject([{ id: 'main', name: 'Webcam' }])
  })
  it('reads the stream page’s pictures and what a desk has, and nothing odd', () => {
    const l = parseStreamShots(JSON.stringify([{ k: key(1), label: 'x', jpg: 'QUJD' }, { k: 'other|', label: 'USB 2 (0c45:0002)', jpg: '' }, { k: 'a', label: 'b', jpg: '"><' }, null]))
    expect(l).toHaveLength(2); expect(shotOf(src(1), l)?.jpg).toBe('QUJD'); expect(shotOf(src(2), l)?.jpg).toBe(''); expect(shotOf(src(3), l)).toBeUndefined()
    expect(parseStreamShots('')).toEqual([]); expect(parseStreamShots('{}')).toEqual([])
    expect([...parseSeen('c1.12,main.3,c0.1,c2.x,../.1')]).toEqual([['c1', 12], ['main', 3]]); expect(parseSeen(null).size).toBe(0)
  })
})

/** A computer on which one program can have a camera at a time, as Windows does: LeurCast's hidden window, and the stream's page. */
function pc(first: CameraSettings, o: Partial<CameraWallDeps> = {}) {
  const has = new Map<string, 'window' | 'stream'>(), clashes: string[] = [], plans: string[][] = []
  let cam = first, streaming = false, opened = 0, closed = 0, page: string[] = []
  const wall: CameraWall = new CameraWall({
    camera: () => cam, streaming: () => streaming, lingerMs: 100, settleMs: 20, holdMs: 300,
    streamShots: async () => page.map((k): StreamShot => ({ k, label: '', jpg: 'U1RS' })),
    open: () => { opened++; return {
      plan: (n, cams) => { plans.push(keys(cams)); setTimeout(() => { // letting go of a camera takes 60 ms
        for (const [k, w] of [...has]) if (w === 'window' && !keys(cams).includes(k)) has.delete(k)
        wall.done(n)
        for (const k of keys(cams)) if (has.get(k) === 'stream') wall.failed(k, 'in use'); else { has.set(k, 'window'); wall.picture(k, Buffer.from('pic')) }
      }, 60) },
      close: () => { closed++; for (const [k, w] of [...has]) if (w === 'window') has.delete(k) }
    } },
    push: () => show(), ...o
  })
  // The stream's page: opens the camera it is told to show and lets the one before go.
  function show(): void {
    const c = wall.forStream(cam); if (!streaming || c.stream.layout === 'off') return
    const k = `${c.deviceId}|${c.deviceLabel}`; if (page.includes(k)) return
    if (has.get(k) === 'window') { clashes.push(k); return }
    for (const p of page) has.delete(p); has.set(k, 'stream'); page = [k]
  }
  return { wall, has, clashes, plans, show, get opened() { return opened }, get closed() { return closed }, get page() { return page },
    set: (c: CameraSettings) => { cam = c; show() }, stream: (on: boolean) => { streaming = on; if (on) show(); else { for (const p of page) has.delete(p); page = [] } }, look: (seen = '') => wall.next(parseSeen(seen), () => undefined) }
}

describe('round 198: the pictures and the stream share the cameras', () => {
  afterEach(() => { vi.useRealTimers() })
  const run = (ms: number) => vi.advanceTimersByTimeAsync(ms)
  it('opens nothing until a desk looks, sends only newer pictures, and lets all go after the last look', async () => {
    vi.useFakeTimers(); const p = pc(camera(1)); await run(1000); expect(p.opened).toBe(0)
    let a = p.look(); await run(120); const got = await a; expect(got.map((s) => s.state)).toEqual(['live', 'live', 'live']); expect(got[0].jpg).toBeTruthy()
    a = p.look(got.map((s) => `${s.id}.${s.n}`).join(',')); await run(350); expect((await a).every((s) => s.jpg === undefined)).toBe(true); expect(p.opened).toBe(1)
    await run(150); expect(p.closed).toBe(1); expect(p.has.size).toBe(0); await run(5000); expect(p.opened).toBe(1)
  })
  const watch = (p: ReturnType<typeof pc>) => { let on = true; void (async () => { while (on) await p.look() })(); return () => { on = false } }
  it('a camera put on the stream is let go first, so the stream’s first try works; then its picture comes from the stream', async () => {
    vi.useFakeTimers(); const p = pc(camera(1)); p.stream(true); expect(p.page).toEqual([key(1)]); const stop = watch(p); await run(800)
    expect(p.plans.at(-1)).toEqual([key(2), key(3)])
    for (const n of [2, 3, 1, 2]) {
      p.set(camera(n)); expect(p.page).not.toEqual([key(n)]) // the camera before stays on the stream meanwhile
      await run(120); expect(p.page).toEqual([key(n)]); await run(700)
      const now = p.wall.next(new Map(), () => undefined); await run(60); expect((await now).map((s) => s.state)).toEqual(['live', 'live', 'live'])
      expect([...p.has].sort()).toEqual([1, 2, 3].map((x) => [key(x), x === n ? 'stream' : 'window']))
    }
    expect(p.clashes).toEqual([]); stop(); await run(1000)
  })
  it('the stream comes first: when a page still finds a camera in use, every camera is let go for a while', async () => {
    vi.useFakeTimers(); const p = pc(camera(1, { layout: 'off' })); p.stream(true); const stop = watch(p); await run(500); expect(p.has.size).toBe(3)
    p.wall.heard('Stream camera: 1280x720'); expect(p.plans.at(-1)).toHaveLength(3)
    p.wall.heard('The stream could not open the camera USB 1: NotReadableError Could not start video source'); await run(100); expect(p.has.size).toBe(0)
    const s = p.wall.next(new Map(), () => undefined); await run(4000); expect((await s)[0].state).toBeDefined(); await run(12_000); expect(p.has.size).toBe(3); stop(); await run(1000)
  })
  it('never holds the stream back for long, even when the hidden window does not answer', async () => {
    vi.useFakeTimers(); const told: number[] = []; let c = camera(1)
    const w = new CameraWall({ camera: () => c, streaming: () => true, streamShots: async () => [], open: () => ({ plan: () => undefined, close: () => undefined }), push: () => { told.push(Date.now()); expect(w.forStream(c)).toBe(c) } })
    w.forStream(c); void w.next(new Map(), () => undefined); await run(300); const before = c; c = camera(2)
    expect(w.forStream(c)).toBe(before); await run(1400); expect(told).toHaveLength(0); await run(200); expect(told).toHaveLength(1); w.stop()
  })
  it('without a desk looking the stream gets its settings as they are', () => { const c = camera(2), p = pc(camera(1)); p.stream(true); expect(p.wall.forStream(c)).toBe(c) })
})

describe('round 198: the pages', () => {
  it('the desk asks for all cameras in one question, and the stream page can name its own', () => {
    const d = deskPage('n0', 'Church'); expect(d).toContain('/api/desk/cameras?n='); expect(d).toContain('id="cam-wall"'); 
    expect(() => new Function(/<script[^>]*>([\s\S]*?)<\/script>/.exec(d)![1])).not.toThrow()
    expect(outputPage('n0')).toContain('window.lcCams=function')
  })
  it('can be turned off, and older settings mean on', () => {
    const n = { remoteEnabled: true, outputEnabled: true, allowStream: true, port: 8787, pin: '1234' }
    expect(isNetworkSettings(n)).toBe(true); expect(isNetworkSettings({ ...n, deskPictures: false })).toBe(true); expect(isNetworkSettings({ ...n, deskPictures: 'no' })).toBe(false)
  })
})
