import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { EventEmitter } from 'node:events'
import { spawnSync } from 'node:child_process'
import { connect } from 'node:net'
import { StreamController, FEED_LINGER_MS, type ChildLike, type StreamDeps } from '../src/main/streamController'
import { DEFAULT_STREAM, type StreamSettings, type StreamStatus } from '../src/shared/stream'
import { TS_PACKET } from '../src/shared/tsRelay'
import { RemoteAuth } from '../src/main/remoteAuth'
import { WebServer, FeedBehind, FEED_BACKLOG_BYTES, FEED_RESUME_BYTES, FEED_BEHIND_MS } from '../src/main/webServer'
import { DEFAULT_NETWORK, type NetworkSettings } from '../src/shared/remote'

const HAS = spawnSync('ffmpeg', ['-version']).status === 0
/** Two seconds of a real encoded stream (keyframe every 15 frames), as the stream's encoder gives it. */
const TS = HAS
  ? spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=size=160x90:rate=30', '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000', '-t', '2',
    '-c:v', 'libx264', '-preset', 'ultrafast', '-g', '15', '-c:a', 'aac', '-f', 'mpegts', 'pipe:1'], { maxBuffer: 64 * 1024 * 1024 }).stdout as Buffer
  : Buffer.alloc(0)

class FakeChild extends EventEmitter {
  stderr = new EventEmitter()
  stdout = new EventEmitter()
  ended = false
  killed: string[] = []
  stdin = { write: () => true, end: () => { this.ended = true }, once: () => {}, on: () => {} }
  kill(sig?: NodeJS.Signals) { this.killed.push(sig ?? 'SIGTERM'); return true }
  out(b: Uint8Array) { this.stdout.emit('data', Buffer.from(b)) }
  die(code: number | null = 0) { this.emit('exit', code) }
}

function make(over: Partial<StreamSettings> = {}) {
  let cfg: StreamSettings = { ...DEFAULT_STREAM, url: 'rtmp://live.example.com/app', ...over }
  const encoders: FakeChild[] = []
  const senders: FakeChild[] = []
  const timers: { fn: () => void; ms: number; live: boolean }[] = []
  const statuses: StreamStatus[] = []
  const logs: string[] = []
  let now = 10_000
  let ffmpeg: string | null = 'ffmpeg'
  const d: StreamDeps = {
    settings: () => cfg, key: () => 'SECRET123', platform: 'win32', findFfmpeg: () => ffmpeg,
    spawn: (_c, args) => {
      const c = new FakeChild()
      if (args.some((a) => /^rtmps?:/.test(a))) senders.push(c); else encoders.push(c)
      return c as unknown as ChildLike
    },
    startCapture: () => ({ stop() {} }), emit: (s) => statuses.push(s), now: () => now,
    schedule: (fn, ms) => { const t = { fn, ms, live: true }; timers.push(t); return t as never },
    cancel: (t) => { (t as unknown as { live: boolean }).live = false },
    log: (_l, m) => logs.push(m),
    pacer: () => ({ push() {}, start() {}, stop() {}, pause() {}, running: true, sent: 0, skipped: 0 }) as never
  }
  const c = new StreamController(d)
  /** Runs the timers waiting for exactly `ms` (the feed's linger, the stop grace). */
  const fire = (ms: number) => timers.filter((t) => t.live && t.ms === ms).forEach((t) => { t.live = false; t.fn() })
  const reader = () => {
    const got: Uint8Array[] = []
    let ends = 0
    const stop = c.feedTap({ write: (b) => got.push(b), congested: () => false }, () => { ends++ })
    return { got, stop, get ends() { return ends }, bytes: () => got.reduce((n, b) => n + b.length, 0) }
  }
  return {
    c, encoders, senders, statuses, logs, fire, reader,
    set: (p: Partial<StreamSettings>) => { cfg = { ...cfg, ...p } },
    noFfmpeg: () => { ffmpeg = null },
    tick: (ms: number) => { now += ms }
  }
}

describe('Round 137: the program feed for OBS and vMix', () => {
  it.skipIf(!HAS)('the first reader starts the drawing and the encoder for the feed alone; the stream status stays idle', () => {
    const h = make()
    const r = h.reader()
    expect(typeof r.stop).toBe('function')
    expect(h.encoders).toHaveLength(1)
    expect(h.senders).toHaveLength(0) // no destination: nothing goes to YouTube
    expect(h.c.get().state).toBe('idle')
    expect(h.statuses).toHaveLength(0) // the operator's stream controls do not change
    expect(h.c.feedReaderCount).toBe(1)
    h.encoders[0].out(TS)
    expect(r.bytes()).toBeGreaterThan(10_000)
    const first = r.got[0]
    expect(first[0]).toBe(0x47)
    expect(((first[1] & 0x1f) << 8) | first[2]).toBe(0) // the table of contents (PAT) first, then the stream from a keyframe
    expect(r.bytes() % TS_PACKET).toBe(0)
    expect(h.logs.some((l) => l.startsWith('Feed for OBS and vMix started'))).toBe(true)
  })

  it.skipIf(!HAS)('several programs read at once from the one encoder; it stops only 20 s after the last one leaves', () => {
    const h = make()
    const a = h.reader(), b = h.reader()
    expect(h.encoders).toHaveLength(1) // nothing encoded twice
    h.encoders[0].out(TS)
    expect(a.bytes()).toBeGreaterThan(10_000)
    expect(b.bytes()).toBe(a.bytes())
    ;(a.stop as () => void)()
    expect(h.c.feedReaderCount).toBe(1)
    ;(b.stop as () => void)()
    expect(h.encoders[0].ended).toBe(false) // OBS switching scenes or reconnecting gets it back at once
    const again = h.reader()
    expect(h.encoders).toHaveLength(1)
    ;(again.stop as () => void)()
    h.fire(FEED_LINGER_MS)
    expect(h.encoders[0].ended).toBe(true) // finished gracefully
    expect(h.encoders[0].killed).toContain('SIGTERM')
    h.encoders[0].die(0)
    expect(h.logs.some((l) => /Feed for OBS and vMix stopped \(nothing has read it for 20 s\)/.test(l))).toBe(true)
    expect(h.logs).not.toContain('Streaming stopped')
    expect(h.statuses).toHaveLength(0)
    h.reader()
    expect(h.encoders).toHaveLength(2) // a later reader starts it again
  })

  it('starting the stream while the feed runs adds the destinations to the running encoder; stopping it leaves the feed running', () => {
    const h = make()
    const r = h.reader()
    h.c.start()
    expect(h.encoders).toHaveLength(1) // no restart: OBS and vMix keep their picture
    expect(h.senders).toHaveLength(1)
    expect(h.c.get().state).toBe('starting')
    expect(h.logs.some((l) => l.startsWith('Streaming started on the running feed'))).toBe(true)
    h.c.stop()
    expect(h.senders[0].ended).toBe(true) // the connection to the service finishes
    expect(h.encoders[0].ended).toBe(false)
    expect(h.encoders[0].killed).toHaveLength(0)
    expect(h.c.get().state).toBe('idle')
    expect(r.ends).toBe(0)
    expect(h.c.feedReaderCount).toBe(1)
    expect(h.logs).toContain('Streaming stopped (the feed for OBS and vMix carries on)')
    h.senders[0].die(0) // its late exit is not a dropped connection
    expect(h.c.get().state).toBe('idle')
  })

  it('a stream with another bitrate restarts only the encoder; the readers stay connected', () => {
    const h = make({ videoKbps: 6000 })
    const r = h.reader()
    h.set({ videoKbps: 9000 })
    h.c.start()
    expect(h.encoders[0].killed).toContain('SIGKILL')
    h.encoders[0].die(null)
    expect(h.encoders).toHaveLength(2)
    expect(r.ends).toBe(0)
    expect(h.c.feedReaderCount).toBe(1)
  })

  it('a stream with another picture size starts everything again; the readers are told to connect again', () => {
    const h = make({ width: 1280, height: 720 })
    const r = h.reader()
    h.set({ width: 1920, height: 1080 })
    h.c.start()
    expect(r.ends).toBe(1)
    expect(h.c.feedReaderCount).toBe(0)
    expect(h.encoders).toHaveLength(2)
    expect(h.c.get().state).toBe('starting')
  })

  it('the stream stopping while nothing reads the feed ends everything as before', () => {
    const h = make()
    h.c.start()
    h.c.stop()
    expect(h.encoders[0].ended).toBe(true)
    h.encoders[0].die(0); h.senders[0].die(0)
    expect(h.c.get().state).toBe('idle')
    expect(h.logs).toContain('Streaming stopped')
  })

  it('a stream that started first is read by the feed too, and the feed outlives the stream', () => {
    const h = make()
    h.c.start()
    const r = h.reader()
    expect(h.encoders).toHaveLength(1)
    h.c.stop()
    expect(h.encoders[0].ended).toBe(false)
    expect(h.c.get().state).toBe('idle')
    ;(r.stop as () => void)()
    h.fire(FEED_LINGER_MS)
    expect(h.encoders[0].ended).toBe(true)
  })

  it('a failure while only the feed runs is logged, not shown as a failed stream', () => {
    const h = make()
    const r = h.reader()
    for (let i = 0; i < 3; i++) { h.encoders[h.encoders.length - 1].die(1); h.fire(1000) }
    expect(h.c.get().state).toBe('idle')
    expect(h.statuses.every((s) => s.state !== 'error')).toBe(true)
    expect(h.logs.some((l) => l.startsWith('Feed for OBS and vMix stopped:'))).toBe(true)
    expect(r.ends).toBe(1) // OBS sees the end and can try again
  })

  it('without ffmpeg the feed says why instead of starting', () => {
    const h = make()
    h.noFfmpeg()
    const r = h.reader()
    expect(typeof r.stop).toBe('string')
    expect(r.stop as string).toMatch(/ffmpeg was not found/)
    expect(h.encoders).toHaveLength(0)
  })
})

describe('Round 137: /feed/program.ts', () => {
  const KEY = 'k'.repeat(32)
  const net: NetworkSettings = { ...DEFAULT_NETWORK, outputEnabled: true }
  let feed: ((sink: { write(c: Uint8Array): void; congested(): boolean }, end: () => void) => (() => void) | string) | undefined
  const server = new WebServer({
    network: () => net, outputKey: () => KEY, outputAllowed: () => true, churchName: () => 'X', auth: new RemoteAuth(),
    programFeed: (s: { write(c: Uint8Array): void; congested(): boolean }, e: () => void) => (feed ? feed(s, e) : 'off')
  } as unknown as ConstructorParameters<typeof WebServer>[0])
  let port = 0
  beforeAll(async () => { port = (await server.start('127.0.0.1', 0)).port })
  afterAll(async () => { await server.stop() })

  /** A raw request, as ffmpeg (OBS's Media Source) sends it; returns the head and the body as they came. */
  const raw = (path: string, until: (body: Buffer) => boolean, ms = 3000) => new Promise<{ head: string; body: Buffer }>((done) => {
    const s = connect(port, '127.0.0.1', () => s.write(`GET ${path} HTTP/1.1\r\nHost: 127.0.0.1\r\nUser-Agent: Lavf/60.16.100\r\nAccept: */*\r\nRange: bytes=0-\r\nIcy-MetaData: 1\r\n\r\n`))
    let buf = Buffer.alloc(0)
    const finish = () => { const i = buf.indexOf('\r\n\r\n'); s.destroy(); done({ head: buf.subarray(0, i).toString('latin1'), body: buf.subarray(i + 4) }) }
    const t = setTimeout(finish, ms)
    s.on('data', (b) => { buf = Buffer.concat([buf, b]); const i = buf.indexOf('\r\n\r\n'); if (i >= 0 && until(buf.subarray(i + 4))) { clearTimeout(t); finish() } })
    s.on('end', () => { clearTimeout(t); finish() })
  })

  it('needs the output key and “Web pages for OBS, vMix and stage tablets” on', async () => {
    feed = () => () => {}
    expect((await fetch(`http://127.0.0.1:${port}/feed/program.ts?key=nope`)).status).toBe(404)
    net.outputEnabled = false
    expect((await fetch(`http://127.0.0.1:${port}/feed/program.ts?key=${KEY}`)).status).toBe(404)
    net.outputEnabled = true
  })

  it('says why when the feed cannot start', async () => {
    feed = () => 'ffmpeg was not found.'
    const r = await fetch(`http://127.0.0.1:${port}/feed/program.ts?key=${KEY}`)
    expect(r.status).toBe(503)
    expect((await r.json()).error).toBe('ffmpeg was not found.')
  })

  it('carries the stream as plain MPEG-TS (no chunks, no length) and stops reading when the program leaves', async () => {
    let sink: { write(c: Uint8Array): void; congested(): boolean } | null = null
    let left = 0
    feed = (s) => { sink = s; setTimeout(() => { s.write(Buffer.alloc(TS_PACKET, 0x47)); s.write(Buffer.alloc(TS_PACKET, 0x47)) }, 20); return () => { left++ } }
    const r = await raw(`/feed/program.ts?key=${KEY}`, (b) => b.length >= 2 * TS_PACKET)
    expect(r.head).toMatch(/^HTTP\/1\.1 200 OK/)
    expect(r.head).toMatch(/Content-Type: video\/mp2t/i)
    expect(r.head).not.toMatch(/Transfer-Encoding/i)
    expect(r.head).not.toMatch(/Content-Length/i)
    expect(r.body.length).toBe(2 * TS_PACKET) // the bytes exactly, no chunk sizes in between
    expect(sink!.congested()).toBe(false)
    await new Promise((res) => setTimeout(res, 50))
    expect(left).toBe(1)
  })

  it('a reader that stops reading for a moment is marked behind, and is not once it has caught up', async () => {
    let sink: { write(c: Uint8Array): void; congested(): boolean } | null = null
    feed = (sk) => { sink = sk; return () => {} }
    const sock = connect(port, '127.0.0.1', () => sock.write(`GET /feed/program.ts?key=${KEY} HTTP/1.1\r\nHost: x\r\n\r\n`))
    await new Promise((res) => sock.once('data', res)) // the answer comes at once, before any video
    sock.pause()
    const chunk = Buffer.alloc(TS_PACKET * 1000, 0x47)
    let sent = 0
    while (!sink!.congested() && sent < 40_000_000) { sink!.write(chunk); sent += chunk.length; await new Promise((res) => setImmediate(res)) }
    expect(sink!.congested()).toBe(true)
    sock.resume()
    for (let i = 0; i < 400 && sink!.congested(); i++) await new Promise((res) => setTimeout(res, 5))
    expect(sink!.congested()).toBe(false)
    sock.destroy()
  })

  it('behind: skips video above 2 MB waiting and only resumes under 256 KB; still behind after 20 s means it cannot keep up', () => {
    let now = 0
    const b = new FeedBehind(() => now)
    expect(b.update(1_000_000)).toBe(false)
    expect(b.update(FEED_BACKLOG_BYTES + 1)).toBe(true)
    expect(b.update(1_500_000)).toBe(true) // under the limit, but not caught up: the video stays off (it used to resume here)
    expect(b.update(FEED_RESUME_BYTES + 1)).toBe(true)
    expect(b.update(FEED_RESUME_BYTES - 1)).toBe(false)
    expect(b.update(FEED_BACKLOG_BYTES + 1)).toBe(true)
    now = FEED_BEHIND_MS - 1; expect(b.hopeless).toBe(false)
    now = FEED_BEHIND_MS + 1; expect(b.hopeless).toBe(true)
  })

  it('ends the connection when LeurCast ends the feed', async () => {
    feed = (s, end) => { setTimeout(() => { s.write(Buffer.alloc(TS_PACKET, 0x47)); end() }, 20); return () => {} }
    const r = await raw(`/feed/program.ts?key=${KEY}`, () => false)
    expect(r.body.length).toBe(TS_PACKET)
  })
})
