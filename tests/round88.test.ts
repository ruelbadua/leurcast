import { describe, expect, it } from 'vitest'
import { EventEmitter } from 'node:events'
import { StreamController, START_SLOW_MS, type ChildLike, type StreamDeps } from '../src/main/streamController'
import { DEFAULT_STREAM } from '../src/shared/stream'

class FakeChild extends EventEmitter {
  stderr = new EventEmitter()
  stdout = new EventEmitter()
  stdin = { write: () => true, end: () => {}, once: () => {}, on: () => {} }
  kill() { return true }
  say(t: string) { this.stderr.emit('data', Buffer.from(t)) }
}
function make() {
  const children: { c: FakeChild; args: string[] }[] = []
  const timers: { fn: () => void; ms: number; live: boolean }[] = []
  const d: StreamDeps = {
    settings: () => DEFAULT_STREAM, key: () => 'SECRET123', platform: 'win32', findFfmpeg: (p) => p || 'ffmpeg',
    spawn: (_c, args) => { const c = new FakeChild(); children.push({ c, args }); return c as unknown as ChildLike },
    startCapture: () => ({ stop() {} }), emit: () => {}, now: () => 5000,
    schedule: (fn, ms) => { const t = { fn, ms, live: true }; timers.push(t); return t as never },
    cancel: (t) => { (t as unknown as { live: boolean }).live = false },
    pacer: () => ({ push() {}, start() {}, stop() {}, pause() {}, running: true, sent: 0, skipped: 0 }) as never
  }
  const c = new StreamController(d)
  const fire = (ms?: number) => timers.filter((t) => t.live && (ms === undefined || t.ms === ms)).forEach((t) => { t.live = false; t.fn() })
  const encoders = () => children.filter((x) => x.args.includes('pipe:1'))
  return { c, children, timers, fire, encoders }
}

describe('round 88: the stream no longer stays on “Starting…” for ever', () => {
  it('an encoder that keeps failing at start with an unknown error stops after 3 tries and shows ffmpeg’s words', () => {
    const h = make()
    h.c.start()
    for (let i = 0; i < 3; i++) {
      const e = h.encoders().at(-1)!.c
      e.say('[h264_mf @ 0000] something odd happened on this computer\n')
      e.emit('exit', 1)
      if (i < 2) { expect(h.c.get().state).toBe('starting'); h.fire(1000) }
    }
    expect(h.encoders()).toHaveLength(3)
    const st = h.c.get()
    expect(st.state).toBe('error')
    expect(st.message).toMatch(/stopped 3 times while starting.*something odd happened on this computer.*Software \(x264\)/)
  })
  it('a start that is not on air after 30 s says what it waits for (here: the service has not accepted the connection)', () => {
    const h = make()
    h.c.start()
    h.encoders()[0].c.stdout.emit('data', Buffer.alloc(188)) // the encoder works
    const sender = h.children.find((x) => !x.args.includes('pipe:1'))!.c
    sender.say('Connection to tcp://a.rtmps.youtube.com:443 failed: Connection timed out\n')
    h.fire(START_SLOW_MS)
    expect(h.c.get().state).toBe('starting')
    expect(h.c.get().warning).toMatch(/Still not on air after 30 seconds: the stream service has not accepted the connection yet \(ffmpeg: “Connection to tcp:\/\/a\.rtmps\.youtube\.com:443 failed: Connection timed out”\)/)
    expect(h.c.get().warning).not.toContain('SECRET123')
  })
})
