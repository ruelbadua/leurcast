import { describe, expect, it } from 'vitest'
import { EventEmitter } from 'node:events'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { RecordController, type RecordDeps } from '../src/main/recordController'
import type { CaptureHandle, ChildLike, DirectCaptureEvents } from '../src/main/streamController'
import { StreamController, type StreamDeps } from '../src/main/streamController'
import { DEFAULT_STREAM } from '../src/shared/stream'
import { FreshStart, TsRelay } from '../src/shared/tsRelay'
import { browserProps, browserSlideshow } from '../src/shared/browserOutput'
import { DEFAULT_PROP } from '../src/shared/overlays'
import { DEFAULT_FORMAT } from '../src/shared/format'
import type { OverlayState, PlaylistSlide, PropDef } from '../src/shared/types'
import { RemoteAuth } from '../src/main/remoteAuth'
import { WebServer } from '../src/main/webServer'
import { DEFAULT_NETWORK } from '../src/shared/remote'
import { DEFAULT_RECORD, spareFileName, type RecordStatus } from '../src/shared/record'

class FakeChild extends EventEmitter {
  ended = false; wrote: string[] = []; stderr = new EventEmitter(); killed = 0
  stdin = { write: (b: Uint8Array) => { this.wrote.push(Buffer.from(b).toString('latin1')); return true }, end: () => { this.ended = true }, once: () => {}, on: () => {} }
  kill() { this.killed++; return true }
  say(t: string) { this.stderr.emit('data', Buffer.from(t)) }
}
function rig(over: Partial<RecordDeps> = {}) {
  let now = 1_000_000
  const children: FakeChild[] = [], spawned: string[][] = [], statuses: RecordStatus[] = [], logs: string[] = []
  const drawings: { ev: DirectCaptureEvents; stopped: number; ended: number }[] = []
  const here: { stopped: number; frame: (f: Uint8Array) => void }[] = []
  const timers: { fn: () => void; ms: number; live: boolean }[] = []
  let ownEnded = 0
  let push: ((f: Uint8Array) => boolean) | null = null
  const d: RecordDeps = {
    settings: () => ({ ...DEFAULT_RECORD, source: 'own' }), audioDevice: () => 'Mixer', ffmpegPath: () => '', platform: 'win32', findFfmpeg: () => 'ffmpeg',
    folder: () => 'D', ensureFolder: () => {}, freeBytes: () => 50 * 1024 ** 3, exists: () => false, joinPath: (f, n) => `${f}/${n}`,
    spawn: (_c, a) => { const c = new FakeChild(); children.push(c); spawned.push(a); return c as unknown as ChildLike },
    startCapture: (_w, _h, _f, frame) => { const h = { stopped: 0, frame }; here.push(h); return { stop: () => { h.stopped++ } } },
    startDirectCapture: (_w, _h, _f, _s, ev): CaptureHandle => { const x = { ev, stopped: 0, ended: 0 }; drawings.push(x); return { stop: () => { x.stopped++ }, end: () => { x.ended++ } } },
    emit: (s) => statuses.push(s), now: () => now, log: (_l, m) => logs.push(m), ownEnded: () => { ownEnded++ },
    schedule: (fn, ms) => { const t = { fn, ms, live: true }; timers.push(t); return t }, cancel: (t) => { (t as { live: boolean }).live = false },
    pacer: (_n, write) => { push = write; return { push: () => {}, start() {}, pause() {}, stop() {}, running: true, sent: 0, skipped: 0 } as never },
    ...over
  }
  const fire = (ms: number) => timers.filter((t) => t.live && t.ms === ms).forEach((t) => { t.live = false; t.fn() })
  return { c: new RecordController(d), children, spawned, statuses, logs, drawings, here, fire, pass: (ms: number) => { now += ms }, ownEnded: () => ownEnded, write: (f: Uint8Array) => push!(f) }
}
const own = 'frame= 90 fps= 30 q=23.0 size=   2048KiB time=00:00:03.00 bitrate=5000.0kbits/s speed=1x\r'
const tick = async () => { for (let i = 0; i < 12; i++) await Promise.resolve() }

describe('Round 173: the program is saved beside an own-size recording from its start', () => {
  const make = (over: Partial<RecordDeps> = {}) => {
    const removed: string[] = [], renamed: string[] = []
    let send: ((c: Uint8Array) => void) | null = null, end: (() => void) | null = null, left = 0
    const h = rig({
      exists: (p) => p.includes('/') && h.children.length > 1, files: { write: () => {}, remove: (p) => removed.push(p), rename: (a, b) => renamed.push(`${a} > ${b}`), size: () => 1000 },
      spareTap: () => ({ tap: (w, e) => { send = w; end = e; return () => { left++ } }, leave: () => { left++ } }), ...over
    })
    h.c.start(); h.drawings[0]?.ev.ready('tcp://127.0.0.1:5001')
    return { ...h, removed, renamed, send: (t: string) => send!(Buffer.from(t)), end: () => end!(), left: () => left }
  }
  it('when drawing does not keep up, it is the whole recording, under the recording\u2019s name', async () => {
    const h = make()
    const name = h.c.get().file!
    expect(h.spawned[1].at(-1)).toBe(spareFileName(name, 1))
    h.send('ts'); expect(h.children[1].wrote).toEqual(['ts'])
    h.children[0].say(own); h.pass(12_000)
    expect(h.c.follow(() => { throw new Error('not needed') })).toBe('spare')
    expect(h.drawings[0].ended).toBe(1) // nothing to wait for
    h.send('more'); expect(h.children[1].wrote).toEqual(['ts', 'more'])
    expect(h.c.get()).toMatchObject({ state: 'recording', file: name })
    h.children[0].emit('exit', 0)
    expect(h.removed).toEqual([])
    h.c.stop(); h.children[1].emit('exit', 0); await tick()
    h.children[2].say('  Duration: 00:01:00.00, start: 0.000000, bitrate: 1 kb/s\n'); h.children[2].emit('exit', 1); await tick()
    expect(h.removed).toEqual([name])
    expect(h.renamed).toEqual([`${spareFileName(name, 1)} > ${name}`])
    expect(h.c.get()).toMatchObject({ state: 'idle', file: name })
    expect(h.left()).toBe(1)
  })
  it('a spare that cannot be read leaves the recording\u2019s own file alone', async () => {
    const h = make(); h.children[0].say(own); h.c.follow(() => () => {}); h.children[0].emit('exit', 0)
    h.c.stop(); h.children[1].emit('exit', 0); await tick()
    h.children[2].say('Invalid data found\n'); h.children[2].emit('exit', 1); await tick()
    expect(h.removed).toEqual([]); expect(h.renamed).toEqual([])
    expect(h.logs.some((l) => /own picture is kept/.test(l))).toBe(true)
  })
  it('a recording that keeps up drops it after two minutes, or at Stop, and deletes it', () => {
    for (const how of ['time', 'stop', 'end'] as const) {
      const h = make(); h.children[0].say(own)
      if (how === 'time') h.fire(120_000); else if (how === 'stop') h.c.stop(); else h.end()
      expect(h.children[1].killed).toBe(1)
      expect(h.removed).toContain(spareFileName(h.c.get().file!, 1))
      expect(h.left()).toBe(1)
      if (how !== 'stop') expect(h.c.get().state).toBe('recording')
    }
  })
  it('without a running program, or with little room on the drive, there is none', () => {
    expect(make({ spareTap: () => null }).children).toHaveLength(1)
    expect(make({ freeBytes: () => 1.5 * 1024 ** 3 }).children).toHaveLength(1)
  })
})

describe('Round 173: another microphone in a recording LeurCast draws itself', () => {
  const sound = (over: { origin: number | null }) => ({ port: () => 5000, push: () => {}, origin: () => over.origin, lineUp: () => {} })
  it('the part before gets the pictures until the new microphone is open', () => {
    const at = { origin: 1 as number | null }
    const h = rig({ startDirectCapture: undefined, appAudio: sound(at) }); h.c.start(); h.children[0].say(own)
    at.origin = null
    h.c.deviceChanged('Choir'); h.fire(400)
    expect(h.children).toHaveLength(2)
    h.write(Buffer.from('a'))
    expect(h.children[0].wrote).toEqual(['a']); expect(h.children[0].ended).toBe(false)
    at.origin = 2; h.fire(50)
    expect(h.children[0].ended).toBe(true)
    h.write(Buffer.from('b')); expect(h.children[1].wrote).toEqual(['b'])
  })
  it('it does not wait for ever, and a second change ends the part that never began', () => {
    const at = { origin: null as number | null }
    const h = rig({ startDirectCapture: undefined, appAudio: sound(at) }); h.c.start(); h.children[0].say(own)
    h.c.deviceChanged('Choir'); h.fire(400); h.c.deviceChanged('Desk'); h.fire(400)
    expect(h.children[1].ended).toBe(true); expect(h.children[0].ended).toBe(false)
    h.fire(6000)
    expect(h.children[0].ended).toBe(true)
    h.write(Buffer.from('b')); expect(h.children[2].wrote).toEqual(['b'])
  })
  it('Stop meanwhile ends both', () => {
    const h = rig({ startDirectCapture: undefined, appAudio: sound({ origin: null }) }); h.c.start(); h.children[0].say(own)
    h.c.deviceChanged('Choir'); h.fire(400); h.c.stop()
    expect(h.children[0].ended && h.children[1].ended).toBe(true)
  })
})

describe('Round 173: wiring', () => {
  const src = readFileSync('src/main/index.ts', 'utf8')
  it('the program is only saved beside a recording when it runs already, and is given back when not needed', () => {
    expect(src).toMatch(/spareTap: \(\) => \{ if \(!streamController\.programRunning\) return null/)
    expect(src).toMatch(/if \(how !== true\) p\.leave\(\)/)
  })
})

const HAS = spawnSync('ffmpeg', ['-version']).status === 0
/** Four seconds of a real encoded stream, a keyframe every second. */
const TS = HAS
  ? spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=size=160x90:rate=30', '-t', '4', '-c:v', 'libx264', '-preset', 'ultrafast', '-tune', 'zerolatency', '-g', '30', '-f', 'mpegts', '-muxdelay', '0', '-muxpreload', '0', 'pipe:1'], { maxBuffer: 64 * 1024 * 1024 }).stdout as Buffer
  : Buffer.alloc(0)

describe('Round 173: OBS and vMix begin at a picture that is on time', () => {
  it('late keyframes are passed over, but not an encoder that is always late', () => {
    const slow = new FreshStart(); expect([3.1, 1.1, 0.2].map((l) => slow.ok(l))).toEqual([false, false, true])
    expect(new FreshStart().ok(0.3)).toBe(true)
    const steady = new FreshStart(); expect([1.4, 1.35].map((l) => steady.ok(l))).toEqual([false, true])
  })
  it.skipIf(!HAS)('the reader starts at the next keyframe, never in between, and is not kept waiting for ever', () => {
    let now = 0
    const relay = new TsRelay(() => now), got: number[] = [], asked: number[] = []
    relay.add({ write: (c) => { got.push(c.length); return true } }, (pts) => { asked.push(pts); return pts > 1.5 })
    for (let i = 0; i < TS.length; i += 188 * 4) { now += 3000; relay.push(TS.subarray(i, i + 188 * 4)); if (got.length) break }
    expect(asked.length).toBeGreaterThanOrEqual(1)
    expect(got.length).toBeGreaterThan(0)
    let forced = 0; now = 0
    const never = new TsRelay(() => now)
    never.add({ write: () => { forced++; return true } }, () => false)
    for (let i = 0; i < TS.length; i += 188 * 4) { now += 100; never.push(TS.subarray(i, i + 188 * 4)) }
    expect(forced).toBeGreaterThan(0)
  })
  it.skipIf(!HAS)('a program that opens the feed itself waits too; the recording does not', () => {
    const enc = new FakeChild() as FakeChild & { stdout: EventEmitter }; enc.stdout = new EventEmitter()
    let now = 100_000
    const c = new StreamController({
      settings: () => ({ ...DEFAULT_STREAM, url: '' }), key: () => '', platform: 'win32', findFfmpeg: () => 'ffmpeg', spawn: () => enc as unknown as ChildLike,
      startCapture: () => ({ stop() {} }), emit: () => {}, now: () => now, schedule: () => 0 as never, cancel: () => {}, log: () => {},
      pacer: () => ({ push() {}, start() {}, stop() {}, pause() {}, running: true, sent: 0, skipped: 0 }) as never
    } as StreamDeps)
    let obs = 0, rec = 0
    c.feedTap({ write: (b) => { obs += b.length; return true } }, () => {})
    c.feedTap({ write: (b) => { rec += b.length; return true } }, () => {}, 'the recording', false)
    ;(c as unknown as { sharedOrigin: number }).sharedOrigin = now
    now += 3000 // the encoder opened for 3 s: the first keyframes come late
    const half = Math.floor(TS.length / 2 / 188) * 188
    let at = 0; while (at < half) { enc.stdout.emit('data', TS.subarray(at, at + 188 * 8)); at += 188 * 8 }
    expect(rec).toBeGreaterThan(0)
    const early = obs
    while (at < TS.length) { enc.stdout.emit('data', TS.subarray(at, at + 188 * 8)); at += 188 * 8 }
    expect(early).toBe(0); expect(obs).toBeGreaterThan(0); expect(obs).toBeLessThan(rec)
  })
})

describe('Round 173: announcement loops on the stream', () => {
  const show: PropDef = { ...DEFAULT_PROP, id: 'p1', name: 'Loop', kind: 'slideshow', presentationId: 7, interval: 12 }
  const slide = (id: string): PlaylistSlide => ({ id, text: id, background: '#123456', label: id, format: DEFAULT_FORMAT, media: { assetId: 0, kind: 'motion', motion: 'svg-worship-soft', dim: 0, fit: 'cover' }, elements: [], notes: 'only for the presenter' } as unknown as PlaylistSlide)
  it('the page is told which slides, how long each, and when they changed; never the presenter\u2019s notes', () => {
    const o = { props: ['p1'] } as unknown as OverlayState
    expect(browserProps(o, [show], [], 0, () => 'r1')[0].show).toEqual({ id: 7, sec: 12, rev: 'r1' })
    expect(browserProps(o, [{ ...show, presentationId: undefined }], [], 0)[0].show).toBeUndefined()
    const f = browserSlideshow([slide('A'), slide('B')])
    expect(f.map((x) => x.text)).toEqual(['A', 'B'])
    expect(JSON.stringify(f)).not.toContain('presenter')
  })
  it('the slides need the key, and only a loop that is on can be read', async () => {
    const KEY = 'k'.repeat(32)
    const server = new WebServer({
      network: () => ({ ...DEFAULT_NETWORK, outputEnabled: true }), outputKey: () => KEY, outputAllowed: () => true, churchName: () => 'X', auth: new RemoteAuth(),
      slideshow: (id: number) => (id === 7 ? browserSlideshow([slide('A')]) : null)
    } as unknown as ConstructorParameters<typeof WebServer>[0])
    const { port } = await server.start('127.0.0.1', 0)
    const get = (q: string) => fetch(`http://127.0.0.1:${port}/api/output/slideshow?${q}`)
    try {
      expect((await get('id=7')).status).toBe(404)
      expect((await get(`id=8&key=${KEY}`)).status).toBe(404)
      expect((await get(`id=7%20or&key=${KEY}`)).status).toBe(404)
      expect((await (await get(`id=7&key=${KEY}`)).json()).slides[0].text).toBe('A')
    } finally { await server.stop() }
  })
  it('the page keeps each loop\u2019s box between redraws', () => {
    const page = readFileSync('src/main/web/pages.ts', 'utf8')
    expect(page).toMatch(/if\(!n\.classList\|\|!n\.classList\.contains\('show'\)\)propsEl\.removeChild/)
    expect(page).toContain("if(p.kind==='slideshow'){if(p.show)drawShow(p,z);return}")
  })
})
