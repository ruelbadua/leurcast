import { describe, expect, it } from 'vitest'
import { EventEmitter } from 'node:events'
import { StreamController, type ChildLike, type StreamDeps } from '../src/main/streamController'
import {
  DEFAULT_STREAM, FramePacer, QUALITY_PRESETS, STALL_MS, buildFfmpegArgs, classifyFailure, initialStream, isStreamSettings, lastLines, reduceStream, streamHealth
} from '../src/shared/stream'

class Child extends EventEmitter {
  killed: string[] = []
  stderr = new EventEmitter()
  stdin = { write: () => true, end: () => {}, once: () => {}, on: () => {} }
  kill(sig?: NodeJS.Signals) { this.killed.push(sig ?? 'SIGTERM'); return true }
  say(t: string) { this.stderr.emit('data', Buffer.from(t)) }
}
const PROGRESS = 'frame=  60 fps= 30 q=28.0 size=512kB time=00:00:02.00 bitrate=3000.0kbits/s dup=0 drop=0 speed=1x\r'
const SENT = 'size=     512kB time=00:00:02.00 bitrate=3000.0kbits/s speed=1x\r'

function harness() {
  const children: Child[] = []
  const timers: { fn: () => void; ms: number; live: boolean }[] = []
  const pacer = { pauses: 0, stops: 0, starts: 0 }
  let refreshes = 0
  const d: StreamDeps = {
    settings: () => DEFAULT_STREAM, key: () => 'KEY', platform: 'win32', findFfmpeg: () => 'ffmpeg',
    spawn: () => { const c = new Child(); children.push(c); return c as unknown as ChildLike },
    startCapture: () => ({ stop: () => {}, refresh: () => { refreshes++ } }),
    emit: () => {}, now: () => 1000,
    schedule: (fn, ms) => { const t = { fn, ms, live: true }; timers.push(t); return t as never },
    cancel: (t) => { (t as unknown as { live: boolean }).live = false },
    pacer: () => ({ push() {}, start() { pacer.starts++ }, stop() { pacer.stops++ }, pause() { pacer.pauses++ }, running: true, sent: 0, skipped: 0 }) as never
  }
  const c = new StreamController(d)
  const live = () => timers.filter((t) => t.live)
  return { c, children, timers, live, pacer, refreshes: () => refreshes }
}

describe('streaming keeps going', () => {
  it('a reconnect asks for a fresh picture, so a still slide streams again at once (the encoder keeps running)', () => {
    const h = harness()
    h.c.start(); h.children[0].say(PROGRESS); h.children[1].say(SENT)
    const before = h.refreshes()
    h.children[1].say('Connection reset by peer'); h.children[1].emit('exit', 1)
    expect(h.c.get().state).toBe('reconnecting')
    expect(h.pacer.pauses).toBe(0) // the encoder never stopped
    expect(h.pacer.stops).toBe(0)
    h.live().find((t) => t.ms === 1000)!.fn()
    expect(h.children).toHaveLength(3)
    expect(h.refreshes()).toBe(before + 1)
    h.children[2].say(SENT)
    expect(h.c.get()).toMatchObject({ state: 'live', recovered: { times: 1, at: 1000 } })
    expect(h.c.get().recovered!.message).toMatch(/closed the connection|dropped/)
  })
  it('a hung connection (no data moving for 15 s) is reconnected instead of showing Live forever', () => {
    const h = harness()
    h.c.start(); h.children[0].say(PROGRESS); h.children[1].say(SENT)
    const dog = h.live().find((t) => t.ms === 15000)!
    expect(dog).toBeTruthy()
    h.children[1].say(SENT)
    expect(dog.live).toBe(false) // progress re-arms it
    h.live().find((t) => t.ms === 15000)!.fn()
    expect(h.children[1].killed).toEqual(['SIGKILL'])
    h.children[1].emit('exit', null)
    expect(h.c.get().state).toBe('reconnecting')
    expect(h.c.get().message).toMatch(/stopped moving/)
  })
  it('a stuck encoder (no progress for 25 s) is restarted', () => {
    const h = harness()
    h.c.start(); h.children[0].say(PROGRESS)
    h.live().find((t) => t.ms === STALL_MS)!.fn()
    expect(h.children[0].killed).toEqual(['SIGKILL'])
  })
  it('the pacer can pause without forgetting the last frame', () => {
    const out: number[] = []
    let tick: () => void = () => {}
    const p = new FramePacer(30, (f) => { out.push(f[0]); return true }, (fn) => { tick = fn; return 1 as never }, () => {})
    p.push(new Uint8Array([7])); p.start(); tick()
    p.pause(); p.start(); tick()
    expect(out).toEqual([7, 7])
    p.stop(); p.start(); tick()
    expect(out).toEqual([7, 7])
  })
  it('silence is made at real-time pace and a sound card gets a bigger buffer', () => {
    const silent = buildFfmpegArgs(DEFAULT_STREAM, 'k', 'win32')
    expect(silent.slice(silent.indexOf('lavfi') - 2, silent.indexOf('lavfi') + 1)).toEqual(['-re', '-f', 'lavfi'])
    const mixer = buildFfmpegArgs({ ...DEFAULT_STREAM, audioDevice: 'Line In (USB Audio)' }, 'k', 'win32').join(' ')
    expect(mixer).toContain('-rtbufsize 64M -audio_buffer_size 50 -f dshow -i audio=Line In (USB Audio)')
  })
  it('explains an old ffmpeg, and gives up only after about ten minutes', () => {
    expect(classifyFailure("Unrecognized option 'stats_period'.")).toMatchObject({ fatal: true })
    expect(classifyFailure("Unrecognized option 'stats_period'.").message).toMatch(/4\.4/)
    expect(classifyFailure('LEURCAST_STALLED')).toMatchObject({ fatal: false })
  })
  it('keeps what the encoder said, without progress lines, to copy', () => {
    expect(lastLines('frame= 1 fps=0\nOpening rtmp://x/••••\nConnection reset by peer\nLEURCAST_STALLED')).toBe('Opening rtmp://x/••••\nConnection reset by peer')
    const s = reduceStream(reduceStream(initialStream, { type: 'start' }), { type: 'exit', stderr: 'Server returned 403 Forbidden', stopping: false })
    expect(s).toMatchObject({ state: 'error', detail: 'Server returned 403 Forbidden' })
  })
})

describe('easy settings', () => {
  it('quality choices are valid settings, Standard being the default', () => {
    for (const q of QUALITY_PRESETS) expect(isStreamSettings({ ...DEFAULT_STREAM, width: q.width, height: q.height, fps: q.fps, videoKbps: q.videoKbps })).toBe(true)
    const std = QUALITY_PRESETS.find((q) => q.id === 'standard')!
    expect([std.width, std.height, std.fps, std.videoKbps]).toEqual([DEFAULT_STREAM.width, DEFAULT_STREAM.height, DEFAULT_STREAM.fps, DEFAULT_STREAM.videoKbps])
  })
  it('says in plain words how the stream is doing', () => {
    const live = { ...initialStream, state: 'live' as const, fps: 30, bitrateKbps: 3000, speed: 1 }
    expect(streamHealth(live, 30, 3000)?.level).toBe('good')
    expect(streamHealth({ ...live, speed: 0.7 }, 30, 3000)?.level).toBe('bad')
    expect(streamHealth({ ...live, fps: 20 }, 30, 3000)?.level).toBe('busy')
    expect(streamHealth({ ...live, bitrateKbps: 1000 }, 30, 3000)?.text).toMatch(/upload/)
    expect(streamHealth(initialStream, 30, 3000)).toBeNull()
  })
})
