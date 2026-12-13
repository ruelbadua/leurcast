import { describe, expect, it } from 'vitest'
import { EventEmitter } from 'node:events'
import { StreamController, DIRECT_READY_MS, type ChildLike, type DirectCaptureEvents, type StreamDeps } from '../src/main/streamController'
import { DEFAULT_STREAM, buildEncoderArgs } from '../src/shared/stream'
import { CAPTURE_FLAG, MAX_MESSAGE, MessageReader, captureArg, floats, message, parseCaptureArg } from '../src/shared/captureLink'

class FakeChild extends EventEmitter {
  stderr = new EventEmitter()
  stdout = new EventEmitter()
  written = 0
  stdin = { write: () => { this.written++; return true }, end: () => {}, once: () => {}, on: () => {} }
  killed: string[] = []
  kill(sig?: string) { this.killed.push(sig ?? 'SIGTERM'); return true }
}
function make(opts: { direct?: boolean } = {}) {
  const children: { c: FakeChild; args: string[] }[] = []
  const timers: { fn: () => void; ms: number; live: boolean }[] = []
  const own: number[] = []
  const directs: { ev: DirectCaptureEvents; stopped: boolean; refreshed: number }[] = []
  const pushed: Uint8Array[] = []
  const d: StreamDeps = {
    settings: () => DEFAULT_STREAM, key: () => 'SECRET123', platform: 'win32', findFfmpeg: (p) => p || 'ffmpeg',
    spawn: (_c, args) => { const c = new FakeChild(); children.push({ c, args }); return c as unknown as ChildLike },
    startCapture: () => { own.push(1); return { stop() {} } },
    ...(opts.direct === false ? {} : {
      startDirectCapture: (_w: number, _h: number, _f: number, _s: boolean, ev: DirectCaptureEvents) => {
        const x = { ev, stopped: false, refreshed: 0 }
        directs.push(x)
        return { stop() { x.stopped = true }, refresh() { x.refreshed++ } }
      }
    }),
    emit: () => {}, now: () => 5000,
    schedule: (fn, ms) => { const t = { fn, ms, live: true }; timers.push(t); return t as never },
    cancel: (t) => { (t as unknown as { live: boolean }).live = false },
    pacer: () => ({ push(f: Uint8Array) { pushed.push(f) }, start() {}, stop() {}, pause() {}, running: true, sent: 0, skipped: 0 }) as never
  }
  const c = new StreamController(d)
  const fire = (ms?: number) => timers.filter((t) => t.live && (ms === undefined || t.ms === ms)).forEach((t) => { t.live = false; t.fn() })
  const encoders = () => children.filter((x) => x.args.includes('pipe:1'))
  return { c, children, timers, fire, encoders, own, directs, pushed }
}
const input = (args: string[]) => args[args.indexOf('-i', args.indexOf('rawvideo')) + 1]

describe('round 90: the stream is drawn in its own process, not in the one that feeds the audience screens', () => {
  it('the helper’s command line carries numbers and a token only (never the page address or its key), and is checked', () => {
    const a = captureArg({ port: 4321, token: 'abcdefghijklmnopqrstuvwx', width: 1280, height: 720, fps: 30, sound: true })
    expect(a).toBe(`${CAPTURE_FLAG}=4321:abcdefghijklmnopqrstuvwx:1280:720:30:1`)
    expect(parseCaptureArg(['electron', '.', a])).toEqual({ port: 4321, token: 'abcdefghijklmnopqrstuvwx', width: 1280, height: 720, fps: 30, sound: true })
    expect(parseCaptureArg(['electron', '.'])).toBeNull()
    for (const bad of ['0:abcdefghijklmnopqrstuvwx:1280:720:30:1', '4321:short:1280:720:30:1', '4321:abcdefghijklmnopqrstuvwx:99999:720:30:1', '4321:abcdefghijklmnopqrstuvwx:1280:720:0:1', '4321:abc def ghijklmnopqrstuvwx:1280:720:30:1'])
      expect(parseCaptureArg([`${CAPTURE_FLAG}=${bad}`])).toBeNull()
  })
  it('messages survive being split or joined by the connection; an oversized one ends it', () => {
    const got: string[] = []
    const r = new MessageReader((t, b) => got.push(`${t}:${b.toString('utf8')}`))
    const all = Buffer.concat([message('U', Buffer.from('http://127.0.0.1:1/output?key=x')), message('r'), message('A', Buffer.alloc(8))])
    for (let i = 0; i < all.length; i += 3) expect(r.push(all.subarray(i, i + 3))).toBe(true)
    expect(got).toEqual(['U:http://127.0.0.1:1/output?key=x', 'r:', `A:${Buffer.alloc(8).toString('utf8')}`])
    const huge = Buffer.alloc(5); huge.write('A'); huge.writeUInt32LE(MAX_MESSAGE + 1, 1)
    expect(new MessageReader(() => {}).push(huge)).toBe(false)
    expect(floats(Buffer.alloc(6))).toBeNull()
    expect(floats(Buffer.from(new Float32Array([0.5, -0.25]).buffer))).toEqual(new Float32Array([0.5, -0.25]))
  })
  it('the encoder reads the pictures from the helper’s port, with stdin commands off (a stray “q” would end it)', () => {
    const a = buildEncoderArgs(DEFAULT_STREAM, 'win32', { videoInput: 'tcp://127.0.0.1:5555' })
    expect(input(a)).toBe('tcp://127.0.0.1:5555')
    expect(a).toContain('-nostdin')
    const b = buildEncoderArgs(DEFAULT_STREAM, 'win32')
    expect(input(b)).toBe('pipe:0')
    expect(b).not.toContain('-nostdin')
  })
  it('the encoder starts once the helper is ready, reads from it, and LeurCast writes no pictures itself', () => {
    const h = make()
    h.c.start()
    expect(h.directs).toHaveLength(1)
    expect(h.own).toHaveLength(0)
    expect(h.encoders()).toHaveLength(0) // waiting for the helper (and the sound port, which never opens in this test)
  })
  it('without LeurCast’s own sound: ready → encoder on the helper’s port; picture counts come from the helper', () => {
    const h = make()
    ;(h.c as unknown as { d: StreamDeps }).d.appAudio = false
    h.c.start()
    h.directs[0].ev.ready('tcp://127.0.0.1:5555')
    expect(h.encoders()).toHaveLength(1)
    expect(input(h.encoders()[0].args)).toBe('tcp://127.0.0.1:5555')
    h.directs[0].ev.frames(42, 90)
    expect((h.c as unknown as { diag(): string }).diag()).toMatch(/^Drawn by its own process\. Encoder libx264 veryfast\. Page pictures 42, to encoder 90/)
    // The first-picture watch does not push black into the encoder's stdin (the helper sends black itself).
    h.fire(1500)
    expect(h.pushed).toHaveLength(0)
    expect(h.encoders()[0].c.written).toBe(0)
  })
  it('a helper that is not ready in time: LeurCast draws the stream itself, as before', () => {
    const h = make()
    ;(h.c as unknown as { d: StreamDeps }).d.appAudio = false
    h.c.start()
    h.fire(DIRECT_READY_MS)
    expect(h.directs[0].stopped).toBe(true)
    expect(h.own).toHaveLength(1)
    expect(input(h.encoders()[0].args)).toBe('pipe:0')
    // and it stays that way for the next stream on this run of LeurCast
    h.c.stop(); for (const x of h.children) x.c.emit('exit', 0)
    h.c.start()
    expect(h.directs).toHaveLength(1)
    expect(h.own).toHaveLength(2)
  })
  it('a helper that ends while streaming: LeurCast takes over the drawing and starts a new encoder reading from itself', () => {
    const h = make()
    ;(h.c as unknown as { d: StreamDeps }).d.appAudio = false
    h.c.start()
    h.directs[0].ev.ready('tcp://127.0.0.1:5555')
    const first = h.encoders()[0].c
    first.stdout.emit('data', Buffer.alloc(188))
    h.directs[0].ev.gone('the stream drawing process ended (code 1)')
    expect(h.own).toHaveLength(1)
    expect(first.killed).toEqual(['SIGTERM'])
    first.emit('exit', 255)
    expect(h.encoders()).toHaveLength(2)
    expect(input(h.encoders()[1].args)).toBe('pipe:0')
    expect(h.encoders()[1].args).not.toContain('-nostdin')
    expect(h.c.get().state).not.toBe('error')
  })
  it('stopping ends the helper', () => {
    const h = make()
    ;(h.c as unknown as { d: StreamDeps }).d.appAudio = false
    h.c.start()
    h.directs[0].ev.ready('tcp://127.0.0.1:5555')
    h.c.stop()
    for (const x of h.children) x.c.emit('exit', 0)
    expect(h.directs[0].stopped).toBe(true)
  })
  it('with no helper available (older set-ups, tests), nothing changes', () => {
    const h = make({ direct: false })
    ;(h.c as unknown as { d: StreamDeps }).d.appAudio = false
    h.c.start()
    expect(h.own).toHaveLength(1)
    expect(input(h.encoders()[0].args)).toBe('pipe:0')
  })
})
