import { describe, expect, it } from 'vitest'
import { EventEmitter } from 'node:events'
import { createServer } from 'node:net'
import { StreamController, type ChildLike, type StreamDeps } from '../src/main/streamController'
import { checkOne } from '../src/main/streamCheck'
import { DEFAULT_STREAM, adaptBitrate, congestionBitrate, buildFfmpegArgs, classifyFailure, initialStream, streamHealth, YOUTUBE_SECURE } from '../src/shared/stream'

class Child extends EventEmitter {
  killed: string[] = []
  stderr = new EventEmitter()
  stdin = { write: () => true, end: () => {}, once: () => {}, on: () => {} }
  kill(sig?: NodeJS.Signals) { this.killed.push(sig ?? 'SIGTERM'); return true }
  say(t: string) { this.stderr.emit('data', Buffer.from(t)) }
}
let clock = 0
const sent = (kb: number, speed: number) => `size=${kb}kB time=00:00:10.00 bitrate=999kbits/s speed=${speed}x\r` // a sender: what went out so far
const progress = (frame: number, kbps: number, speed: number) => `frame=${frame} fps=13 q=28.0 size=512kB time=00:00:10.00 bitrate=${kbps}kbits/s speed=${speed}x\r`
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

function harness(over: Partial<StreamDeps> = {}) {
  const children: Child[] = []
  const spawned: string[][] = []
  const timers: { fn: () => void; ms: number; live: boolean }[] = []
  const logs: string[] = []
  const d: StreamDeps = {
    settings: () => ({ ...DEFAULT_STREAM, videoKbps: 3000 }), key: () => 'KEY', platform: 'win32', findFfmpeg: () => 'ffmpeg',
    spawn: (_c, a) => { const c = new Child(); children.push(c); spawned.push(a); return c as unknown as ChildLike },
    startCapture: () => ({ stop: () => {}, refresh: () => {} }), emit: () => {}, now: () => clock,
    schedule: (fn, ms) => { const t = { fn, ms, live: true }; timers.push(t); return t as never },
    cancel: (t) => { (t as unknown as { live: boolean }).live = false },
    pacer: () => ({ push() {}, start() {}, stop() {}, pause() {}, running: true, sent: 0, skipped: 0 }) as never,
    log: (_l, m) => logs.push(m), ...over
  }
  return { c: new StreamController(d), children, spawned, timers, logs }
}

describe('a slow or blocked upload', () => {
  it('blames the upload, not the computer, when little data goes out', () => {
    const live = { ...initialStream, state: 'live' as const, fps: 13, bitrateKbps: 499, speed: 0.6 }
    expect(streamHealth(live, 30, 3000)?.text).toMatch(/upload is carrying only about 499 kbps of the 3000/)
    expect(streamHealth({ ...live, bitrateKbps: 2900 }, 30, 3000)?.text).toMatch(/cannot encode fast enough/)
  })
  it('lowers the bitrate to what gets through, never below 500, only after a few reports', () => {
    const slow = { speed: 0.6, bitrateKbps: 1000 }
    expect(adaptBitrate(3000, [slow, slow])).toBeNull()
    expect(adaptBitrate(3000, [slow, slow, slow])).toBe(800)
    expect(adaptBitrate(3000, [slow, slow, { speed: 1, bitrateKbps: 3000 }])).toBeNull()
    expect(adaptBitrate(600, [{ speed: 0.5, bitrateKbps: 300 }, { speed: 0.5, bitrateKbps: 300 }, { speed: 0.5, bitrateKbps: 300 }])).toBe(500)
    expect(adaptBitrate(500, [slow, slow, slow])).toBeNull()
  })
  it('dynamic bitrate, as OBS: steps down when frames are skipped, back up after two quiet minutes, never below 400', () => {
    expect(congestionBitrate(3000, 3000, 0.2, 0)).toBe(2100)
    expect(congestionBitrate(3000, 3000, 0.4, 0, 1000, 96)).toBe(700) // straight to what the connection carried
    expect(congestionBitrate(3000, 3000, 0.4, 0, 5000, 96)).toBe(2100) // at least 30% lower
    expect(congestionBitrate(500, 3000, 0.5, 0)).toBe(400)
    expect(congestionBitrate(400, 3000, 0.5, 0)).toBeNull()
    expect(congestionBitrate(3000, 3000, 0.05, 0)).toBeNull() // a few skips are just evened out
    expect(congestionBitrate(1000, 3000, 0, 60)).toBeNull()
    expect(congestionBitrate(1000, 3000, 0, 130)).toBe(1300)
    expect(congestionBitrate(2900, 3000, 0, 130)).toBe(3000)
    expect(congestionBitrate(3000, 3000, 0, 500)).toBeNull()
  })
  it('can be switched off', () => {
    const h = harness({ settings: () => ({ ...DEFAULT_STREAM, videoKbps: 3000, adapt: false }) })
    clock = 0
    h.c.start(); h.children[0].say(progress(400, 3000, 1)); h.children[1].say(sent(100, 1))
    for (let i = 1; i <= 3; i++) { clock += 2000; h.children[1].say(sent(100 + i * 124.75, 0.6)) }
    expect(h.children[0].killed).toEqual([])
  })
})

describe('the address cannot be looked up for a moment', () => {
  it('waits and tries again instead of starting ffmpeg to fail, and says why in plain words', async () => {
    let ok = false
    const h = harness({ lookup: async () => { if (!ok) throw Object.assign(new Error('getaddrinfo ENOTFOUND'), { code: 'ENOTFOUND' }) } })
    h.c.start()
    await wait(10)
    expect(h.children).toHaveLength(1) // the encoder runs; no sender is started to fail
    expect(h.c.get().state).toBe('reconnecting')
    expect(h.c.get().message).toMatch(/could not look up the streaming address/)
    ok = true
    h.timers.find((t) => t.live && t.ms === 1000)!.fn()
    await wait(10)
    expect(h.children).toHaveLength(2)
  })
  it('reads ffmpeg’s Windows look-up error the same way', () => {
    expect(classifyFailure('[tcp @ 0x1] Failed to resolve hostname a.rtmp.youtube.com: The name does not resolve for the supplied parameters')).toMatchObject({ fatal: false })
    expect(classifyFailure('Failed to resolve hostname x').message).toMatch(/DNS/)
  })
})

describe('the ffmpeg command', () => {
  it('YouTube goes over the secure connection by default, and x264-only options stay with x264', () => {
    expect(DEFAULT_STREAM.url).toBe(YOUTUBE_SECURE)
    expect(buildFfmpegArgs({ ...DEFAULT_STREAM, encoder: 'h264_nvenc' }, 'k', 'win32')).not.toContain('-sc_threshold')
    expect(buildFfmpegArgs(DEFAULT_STREAM, 'k', 'win32')).toContain('-sc_threshold')
  })
})

describe('Test connection', () => {
  it('reports a reachable port, a closed one, and a name that cannot be found', async () => {
    const srv = createServer((s) => s.destroy()).listen(0, '127.0.0.1')
    await new Promise((r) => srv.once('listening', r))
    const port = (srv.address() as { port: number }).port
    const ok = await checkOne('Local', `rtmp://127.0.0.1:1:${port}/live`)
    expect(ok.error).toBeNull(); expect(ok.connectMs).not.toBeNull()
    srv.close()
    const closed = await checkOne('Closed', 'rtmp://127.0.0.1:1/live')
    expect(closed.error).toMatch(/refused or blocked/)
    const nameless = await checkOne('Nowhere', 'rtmp://no-such-host.invalid/live')
    expect(nameless.error).toMatch(/could not be looked up/)
  })
})
