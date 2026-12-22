import { describe, expect, it } from 'vitest'
import { EventEmitter } from 'node:events'
import { spawn, spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { StreamController, FEED_DROP_LOG_MS, type ChildLike, type StreamDeps } from '../src/main/streamController'
import { DEFAULT_STREAM, type StreamSettings } from '../src/shared/stream'
import { TsRelay, type RelaySink } from '../src/shared/tsRelay'
import { FeedBehind, FEED_BACKLOG_BYTES, FEED_RESUME_BYTES } from '../src/main/webServer'
import { RecordController, type RecordDeps } from '../src/main/recordController'
import { DEFAULT_RECORD, isRecordSettings, recordsProgram, buildCopyRecordArgs, type RecordSettings, type RecordStatus } from '../src/shared/record'
import { SrtOutput, SRT_CONNECT_MS, buildSrtArgs, srtCallerUrl, udpDoorbell, type SrtConfig, type SrtDeps } from '../src/main/srtOutput'
import { DEFAULT_NETWORK, isNetworkSettings } from '../src/shared/remote'

const HAS = spawnSync('ffmpeg', ['-version']).status === 0
const HAS_SRT = HAS && /\bsrt\b/.test(spawnSync('ffmpeg', ['-hide_banner', '-protocols']).stdout?.toString() ?? '')
const TS = HAS
  ? spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=size=160x90:rate=30', '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000', '-t', '2',
    '-c:v', 'libx264', '-preset', 'ultrafast', '-g', '15', '-c:a', 'aac', '-f', 'mpegts', 'pipe:1'], { maxBuffer: 64 * 1024 * 1024 }).stdout as Buffer
  : Buffer.alloc(0)

class FakeChild extends EventEmitter {
  stderr = new EventEmitter()
  stdout = new EventEmitter()
  ended = false
  killed: string[] = []
  written: Uint8Array[] = []
  writableLength = 0
  stdinEvents = new EventEmitter()
  stdin = {
    write: (c: Uint8Array) => { this.written.push(c); return true }, end: () => { this.ended = true },
    once: (e: string, cb: () => void) => this.stdinEvents.once(e, cb), on: (e: string, cb: () => void) => this.stdinEvents.on(e, cb),
    get writableLength() { return 0 }
  }
  constructor() { super(); const self = this; Object.defineProperty(this.stdin, 'writableLength', { get: () => self.writableLength }) }
  kill(sig?: NodeJS.Signals) { this.killed.push(sig ?? 'SIGTERM'); return true }
  out(b: Uint8Array) { this.stdout.emit('data', Buffer.from(b)) }
  say(t: string) { this.stderr.emit('data', Buffer.from(t)) }
  die(code: number | null = 0) { this.emit('exit', code) }
}

function makeStream(over: Partial<StreamSettings> = {}) {
  const cfg: StreamSettings = { ...DEFAULT_STREAM, url: 'rtmp://live.example.com/app', ...over }
  const encoders: FakeChild[] = []
  const timers: { fn: () => void; ms: number; live: boolean }[] = []
  const logs: string[] = []
  let now = 10_000
  const d: StreamDeps = {
    settings: () => cfg, key: () => 'SECRET123', platform: 'win32', findFfmpeg: () => 'ffmpeg',
    spawn: () => { const c = new FakeChild(); encoders.push(c); return c as unknown as ChildLike },
    startCapture: () => ({ stop() {} }), emit: () => {}, now: () => now,
    schedule: (fn, ms) => { const t = { fn, ms, live: true }; timers.push(t); return t as never },
    cancel: (t) => { (t as unknown as { live: boolean }).live = false },
    log: (_l, m) => logs.push(m),
    pacer: () => ({ push() {}, start() {}, stop() {}, pause() {}, running: true, sent: 0, skipped: 0 }) as never
  }
  return { c: new StreamController(d), encoders, logs, timers, tick: (ms: number) => { now += ms } }
}

describe('Round 138: frame drops on the feed', () => {
  it('a reader counts as behind only past 4 s of the program (at least 2 MB), and as caught up under 1 s (at least 256 KB)', () => {
    let t = 0
    const b = new FeedBehind(() => t)
    expect(b.limits).toEqual({ behind: FEED_BACKLOG_BYTES, resume: FEED_RESUME_BYTES }) // nothing measured yet
    // 12 Mbit/s (1.5 MB a second): OBS reading in bursts with 3 MB waiting was "behind" before and lost pictures
    for (let i = 0; i < 40; i++) { b.sent(150_000); t += 100 }
    const l = b.limits
    expect(l.behind).toBeGreaterThan(5_500_000)
    expect(l.behind).toBeLessThan(6_500_000)
    expect(l.resume).toBeGreaterThan(1_300_000)
    expect(b.update(3_000_000)).toBe(false)
    expect(b.update(7_000_000)).toBe(true)
    expect(b.update(2_000_000)).toBe(true) // between the two limits: still behind
    expect(b.update(1_000_000)).toBe(false)
    // a low bitrate keeps the old minimums
    let u = 0
    const s = new FeedBehind(() => u)
    for (let i = 0; i < 40; i++) { s.sent(20_000); u += 100 }
    expect(s.limits).toEqual({ behind: FEED_BACKLOG_BYTES, resume: FEED_RESUME_BYTES })
  })

  it.skipIf(!HAS)('pictures left out for a slow reader are written to the log with who it was, at most every 10 s, and when it leaves', () => {
    const h = makeStream()
    let congested = true
    const stop = h.c.feedTap({ write: () => {}, congested: () => congested }, () => {}, 'the program at 192.168.1.20')
    expect(typeof stop).toBe('function')
    h.encoders[0].out(TS)
    h.encoders[0].out(TS)
    const said = h.logs.filter((l) => /the program at 192\.168\.1\.20 did not take the program as fast as it came, so \d+ video frame\(s\) were left out/.test(l))
    expect(said.length).toBe(1)
    expect(said[0]).toMatch(/network between the two/) // Round 142: raising Network Buffering is no longer the advice
    h.encoders[0].out(TS)
    expect(h.logs.filter((l) => /were left out/.test(l)).length).toBe(1) // not again within 10 s
    h.tick(FEED_DROP_LOG_MS)
    h.encoders[0].out(TS)
    expect(h.logs.filter((l) => /were left out/.test(l)).length).toBe(2)
    h.encoders[0].out(TS)
    congested = false
    ;(stop as () => void)()
    // Round 142: the rest is told when it leaves, as the program stopping (it disconnected right after)
    expect(h.logs.filter((l) => /were left out/.test(l)).length).toBe(2)
    expect(h.logs.filter((l) => /192\.168\.1\.20 stopped taking pictures before it disconnected \(\d+ video frame/.test(l)).length).toBe(1)
  })

  it.skipIf(!HAS)('the recording and the SRT output are not counted as programs reading the feed; rejoin starts a reader cleanly', () => {
    const h = makeStream()
    const got: Uint8Array[] = []
    const r = h.c.feedTap({ write: (b) => got.push(b) }, () => {}, 'the recording', false)
    if (typeof r === 'string') throw new Error(r)
    expect(h.c.feedReaderCount).toBe(0)
    const o = h.c.feedTap({ write: () => {} }, () => {}, 'the program at 127.0.0.1')
    expect(h.c.feedReaderCount).toBe(1)
    h.encoders[0].out(TS)
    const before = got.length
    expect(before).toBeGreaterThan(0)
    r.rejoin()
    h.encoders[0].out(TS)
    const first = got[before]
    expect(((first[1] & 0x1f) << 8) | first[2]).toBe(0) // a rejoined reader starts again with the tables (PAT), then a keyframe
    expect(h.logs.some((l) => l.includes('the recording started reading it'))).toBe(true)
    ;(o as () => void)(); r()
  })
})

function makeRec(rec: RecordSettings = DEFAULT_RECORD) {
  const children: FakeChild[] = []; const spawned: string[][] = []; const statuses: RecordStatus[] = []; const logs: string[] = []
  const timers: { fn: () => void; ms: number; live: boolean }[] = []
  const cap = { starts: 0 }
  const d: RecordDeps = {
    settings: () => rec, audioDevice: () => '', ffmpegPath: () => '', platform: 'win32', findFfmpeg: () => 'ffmpeg',
    folder: () => 'D:\\Rec', ensureFolder: () => {}, freeBytes: () => 50 * 1024 ** 3, exists: () => false, joinPath: (f, n) => `${f}\\${n}`,
    spawn: (_c, a) => { const c = new FakeChild(); children.push(c); spawned.push(a); return c as unknown as never },
    startCapture: () => { cap.starts++; return { stop: () => {} } },
    emit: (s) => statuses.push(s), now: () => new Date(2026, 11, 21, 10, 0).getTime(), log: (_l, m) => logs.push(m),
    schedule: (fn, ms) => { const t = { fn, ms, live: true }; timers.push(t); return t }, cancel: (t) => { (t as { live: boolean }).live = false },
    pacer: () => ({ push() {}, start() {}, stop() {}, running: true, sent: 0, skipped: 0 }) as never
  }
  return { c: new RecordController(d), children, spawned, statuses, logs, cap }
}

describe('Round 138: the offline recording saves the program', () => {
  it('Start recording saves the program by default (older settings too); "own" keeps the separate recording', () => {
    expect(recordsProgram(DEFAULT_RECORD)).toBe(true)
    expect(recordsProgram({ ...DEFAULT_RECORD, source: 'program' })).toBe(true)
    expect(recordsProgram({ ...DEFAULT_RECORD, source: 'own' })).toBe(false)
    expect(isRecordSettings({ ...DEFAULT_RECORD, source: 'own' })).toBe(true)
    expect(isRecordSettings({ ...DEFAULT_RECORD, source: 'other' })).toBe(false)
  })

  it('copies the program into the file without drawing or encoding again; the program stopping finishes the file', () => {
    const h = makeRec()
    let write: ((c: Uint8Array) => void) | null = null
    let end: (() => void) | null = null
    let left = 0
    h.c.start({ kind: 'program', fromStream: (w, e) => { write = w; end = e; return () => { left++ } } })
    expect(h.spawned[0]).toEqual(buildCopyRecordArgs('D:\\Rec\\LeurCast-2026-12-21-1000.mkv'))
    expect(h.cap.starts).toBe(0)
    expect(h.logs.some((l) => /saves the encoded program \(the same picture and sound as the feed for OBS and vMix/.test(l))).toBe(true)
    write!(new Uint8Array([0x47, 0, 0]))
    expect(h.children[0].written).toHaveLength(1)
    h.children[0].say('size=       1kB time=00:00:01.05 bitrate=   7.7kbits/s speed=2.02x    \r')
    expect(h.c.get().state).toBe('recording')
    end!()
    expect(h.c.sourceEnded).toBe(true)
    expect(h.c.get().state).toBe('stopping')
    expect(h.children[0].ended).toBe(true) // ffmpeg finishes the file properly
    expect(left).toBe(1)
    expect(h.logs.some((l) => /The program the recording reads stopped; the file is finished and saved/.test(l))).toBe(true)
    h.children[0].die(0)
    expect(h.c.get().state).toBe('idle')
  })

  it('pressing Stop is not a stopped program', () => {
    const h = makeRec()
    let end: (() => void) | null = null
    h.c.start({ kind: 'program', fromStream: (_w, e) => { end = e; return () => {} } })
    h.c.stop()
    end!()
    expect(h.c.sourceEnded).toBe(false)
  })
})

function makeSrt(cfg: SrtConfig | null = { port: 9710, latencyMs: 200, passphrase: '0123456789abcdef' }) {
  const children: FakeChild[] = []; const spawned: string[][] = []; const logs: string[] = []
  const timers: { fn: () => void; ms: number; live: boolean }[] = []
  const taps: { sink: RelaySink; end: () => void; who: string; now: boolean; left: boolean }[] = []
  const bells: { port: number; knock: () => void; fail: (m: string) => void; closed: boolean }[] = []
  const gop: boolean[] = []
  let tapError: string | null = null
  let conf = cfg
  const d: SrtDeps = {
    config: () => conf, findFfmpeg: () => 'ffmpeg',
    spawn: (_c, a) => { const c = new FakeChild(); children.push(c); spawned.push(a); return c as never },
    feedTap: (sink, end, who, _http, now) => {
      if (tapError) return tapError
      const t = { sink, end, who, now, left: false }
      taps.push(t)
      return () => { t.left = true }
    },
    keepGop: (on) => { gop.push(on) },
    doorbell: (port, knock, fail) => {
      // like the real one: it lets go of the port before it rings or fails
      const b = { port, knock: () => { b.closed = true; knock() }, fail: (m: string) => { b.closed = true; fail(m) }, closed: false }
      bells.push(b); return () => { b.closed = true }
    },
    log: (_l, m) => logs.push(m),
    schedule: (fn, ms) => { const t = { fn, ms, live: true }; timers.push(t); return t }, cancel: (t) => { (t as { live: boolean }).live = false }
  }
  const fire = (ms?: number) => timers.filter((t) => t.live && (ms === undefined || t.ms === ms)).forEach((t) => { t.live = false; t.fn() })
  const openBells = () => bells.filter((b) => !b.closed)
  return {
    s: new SrtOutput(d), children, spawned, logs, taps, bells, openBells, gop, fire,
    callers: () => taps.filter((t) => t.who === 'the SRT caller'),
    setConf: (c: SrtConfig | null) => { conf = c }, failTap: (e: string | null) => { tapError = e }
  }
}

describe('Round 138: the program over SRT', () => {
  it('builds an ffmpeg SRT listener that copies the program, and the caller addresses (latency in microseconds)', () => {
    const c = { port: 9710, latencyMs: 200, passphrase: '0123456789abcdef' }
    const a = buildSrtArgs(c)
    expect(a.join(' ')).toContain('-f mpegts -i pipe:0 -map 0 -c copy -f mpegts')
    expect(a[a.length - 1]).toBe('srt://0.0.0.0:9710?mode=listener&latency=200000&pkt_size=1316&passphrase=0123456789abcdef&pbkeylen=16')
    expect(a).toContain('-analyzeduration')
    expect(srtCallerUrl('192.168.1.5', c)).toBe('srt://192.168.1.5:9710?mode=caller&latency=200000&passphrase=0123456789abcdef')
    expect(buildSrtArgs({ ...c, passphrase: '' }).join(' ')).not.toContain('passphrase')
  })

  it('holds the port until a caller knocks, then gives it the program from the last keyframe at once; listens again when it leaves', () => {
    const h = makeSrt()
    h.s.apply()
    expect(h.s.get().state).toBe('waiting')
    expect(h.gop).toEqual([true]) // the program keeps its last keyframe on hand
    expect(h.taps).toHaveLength(1) // the program runs, so a caller is answered at once…
    expect(h.taps[0]).toMatchObject({ who: 'the SRT output', now: false })
    expect(h.children).toHaveLength(0) // …but no ffmpeg waits with an old start of the program
    expect(h.openBells().map((b) => b.port)).toEqual([9710])
    h.bells[0].knock() // a caller's first handshake packet
    expect(h.children).toHaveLength(1)
    const caller = h.callers()[0]
    expect(caller.now).toBe(true) // from the last keyframe, without waiting for the next one
    const child = h.children[0]
    child.writableLength = 2 * 1024 * 1024
    caller.sink.write(new Uint8Array(188))
    expect(child.written).toHaveLength(1) // while ffmpeg waits for the caller to come back, everything is kept: no jump in time
    expect(caller.sink.congested?.()).toBe(false)
    child.writableLength = 0
    child.say("Output #0, mpegts, to 'srt://0.0.0.0:9710?mode=listener&latency=200000&passphrase=0123456789abcdef':\n")
    expect(h.s.get().state).toBe('connected')
    expect(h.logs.some((l) => l.includes('a program connected'))).toBe(true)
    caller.sink.write(new Uint8Array(188))
    expect(child.written).toHaveLength(2)
    child.say('Error writing trailer: Input/output error\nConversion failed!\n')
    child.die(1)
    expect(caller.left).toBe(true)
    expect(h.s.get().state).toBe('waiting')
    expect(h.logs.some((l) => /disconnected after \d+ s; listening again/.test(l))).toBe(true)
    expect(h.openBells()).toHaveLength(0)
    h.fire()
    expect(h.openBells()).toHaveLength(1) // the doorbell again
    expect(h.logs.join('\n')).not.toContain('0123456789abcdef') // the passphrase is never written to the log
  })

  it('a knock that does not connect (a wrong passphrase) is let go after a while', () => {
    const h = makeSrt()
    h.s.apply()
    h.bells[0].knock()
    expect(h.children).toHaveLength(1)
    h.fire(SRT_CONNECT_MS)
    expect(h.children[0].killed).toContain('SIGKILL')
    expect(h.callers()[0].left).toBe(true)
    expect(h.logs.some((l) => l.includes('did not connect'))).toBe(true)
    h.children[0].die(null) // its exit after the kill changes nothing
    h.fire()
    expect(h.openBells()).toHaveLength(1)
    expect(h.s.get().state).toBe('waiting')
  })

  it('says when the port is taken, keeps trying, and follows the settings (new port restarts, off stops)', () => {
    const h = makeSrt()
    h.s.apply()
    h.bells[0].fail('UDP port 9710 is in use by another program. Choose another SRT port.')
    expect(h.s.get()).toEqual({ state: 'error', message: 'UDP port 9710 is in use by another program. Choose another SRT port.' })
    expect(h.logs.filter((l) => l.includes('in use'))).toHaveLength(1)
    h.fire()
    expect(h.bells).toHaveLength(2)
    expect(h.s.get().state).toBe('waiting')
    h.s.apply() // same settings: nothing restarts
    expect(h.bells).toHaveLength(2)
    h.bells[1].knock()
    h.setConf({ port: 9800, latencyMs: 500, passphrase: '0123456789abcdef' })
    h.s.apply()
    expect(h.children[0].killed).toContain('SIGKILL')
    expect(h.openBells().map((b) => b.port)).toEqual([9800])
    h.openBells()[0].knock()
    expect(h.spawned[1].join(' ')).toContain('srt://0.0.0.0:9800?mode=listener&latency=500000')
    h.setConf(null)
    h.s.apply()
    expect(h.s.get().state).toBe('off')
    expect(h.children[1].killed).toContain('SIGKILL')
    expect(h.taps.every((t) => t.left)).toBe(true)
    expect(h.gop[h.gop.length - 1]).toBe(false)
    h.fire()
    expect(h.openBells()).toHaveLength(0)
    expect(h.children).toHaveLength(2)
  })

  it('the program stopping or not starting: it tries again later', () => {
    const h = makeSrt()
    h.failTap('The feed is restarting; try again in a few seconds.')
    h.s.apply()
    expect(h.s.get()).toEqual({ state: 'error', message: 'The feed is restarting; try again in a few seconds.' })
    h.failTap(null)
    h.fire()
    expect(h.s.get().state).toBe('waiting')
    h.openBells()[0].knock()
    const caller = h.callers()[0]
    caller.end() // the program restarted with new streaming settings
    expect(h.children[0].killed).toContain('SIGKILL')
    expect(h.s.get().state).toBe('waiting')
    h.fire()
    expect(h.openBells()).toHaveLength(1)
  })

  it('settings: SRT is off in older settings, and its port and latency are checked', () => {
    expect(isNetworkSettings(DEFAULT_NETWORK)).toBe(true)
    expect(isNetworkSettings({ ...DEFAULT_NETWORK, srtOn: true, srtPort: 9710, srtLatencyMs: 200 })).toBe(true)
    expect(isNetworkSettings({ ...DEFAULT_NETWORK, srtPort: 80 })).toBe(false)
    expect(isNetworkSettings({ ...DEFAULT_NETWORK, srtLatencyMs: 10 })).toBe(false)
  })

  it.skipIf(!HAS_SRT)('with the real ffmpeg: an SRT caller (as OBS or vMix) receives the program, picture and sound', async () => {
    const relay = new TsRelay()
    const cfg = { port: 19710 + Math.floor(Math.random() * 500), latencyMs: 120, passphrase: 'abcdef0123456789' }
    const logs: string[] = []
    const s = new SrtOutput({
      config: () => cfg, findFfmpeg: () => 'ffmpeg', log: (_l, m) => logs.push(m),
      spawn: (c, a) => spawn(c, a, { stdio: ['pipe', 'ignore', 'pipe'] }) as never,
      keepGop: (on) => { relay.keepGop = on },
      feedTap: (sink, _end, _who, _http, now) => { if (now) relay.addFromLastKeyframe(sink); else relay.add(sink); return () => relay.remove(sink) }
    })
    s.apply()
    // the "encoder": the test program, looped, in real time
    let i = 0
    const pace = setInterval(() => { const step = 188 * 120; relay.push(TS.subarray(i, i + step)); i += step; if (i >= TS.length) i = 0 }, 20)
    try {
      await new Promise((r) => setTimeout(r, 1500))
      expect(s.get().state).toBe('waiting')
      // asynchronously: the "encoder" above must keep running while the caller reads
      const rx = await new Promise<{ status: number | null; stdout: Buffer; stderr: string }>((resolve) => {
        const p = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', srtCallerUrl('127.0.0.1', cfg), '-t', '2', '-c', 'copy', '-f', 'mpegts', 'pipe:1'])
        const out: Buffer[] = []; let err = ''
        p.stdout.on('data', (b: Buffer) => out.push(b)); p.stderr.on('data', (b: Buffer) => { err += b.toString() })
        const t = setTimeout(() => p.kill('SIGKILL'), 15000)
        p.on('exit', (code) => { clearTimeout(t); resolve({ status: code, stdout: Buffer.concat(out), stderr: err }) })
      })
      if (rx.status !== 0) console.log(rx.stderr, logs)
      expect(rx.status).toBe(0)
      const probe = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type', '-of', 'csv=p=0', '-i', 'pipe:0'], { input: rx.stdout })
      expect([...new Set(probe.stdout.toString().trim().split(/\s+/))].sort()).toEqual(['audio', 'video'])
      expect(logs.some((l) => l.includes('a program connected'))).toBe(true)
    } finally { clearInterval(pace); s.dispose() }
  }, 30000)
})

describe('Round 138: the relay keeps the program since its last keyframe (for SRT)', () => {
  const pid = (b: Uint8Array, at = 0) => ((b[at + 1] & 0x1f) << 8) | b[at + 2]
  it.skipIf(!HAS)('a reader added "from the last keyframe" gets the program table and that keyframe at once', () => {
    const relay = new TsRelay()
    relay.keepGop = true
    const half = Math.floor(TS.length / 2 / 188) * 188
    relay.push(TS.subarray(0, half))
    const got: Uint8Array[] = []
    relay.addFromLastKeyframe({ write: (c) => got.push(c) })
    expect(got.length).toBeGreaterThanOrEqual(3)
    expect(pid(got[0])).toBe(0) // PAT
    const third = got[2]
    expect(pid(third)).not.toBe(0)
    expect(third[1] & 0x40).toBe(0x40) // the keyframe's first packet starts a picture
    const before = got.reduce((n, c) => n + c.byteLength, 0)
    relay.push(TS.subarray(half, half + 188 * 10))
    expect(got.reduce((n, c) => n + c.byteLength, 0)).toBe(before + 188 * 10) // then the program goes on without a gap
    // the same with a keyframe a reader would have waited for: an ordinary reader gets nothing until the next keyframe
    const plain: Uint8Array[] = []
    relay.add({ write: (c) => plain.push(c) })
    expect(plain.length).toBeLessThan(3)
  })

  it.skipIf(!HAS)('without keepGop nothing is kept, and a reader waits for the next keyframe as before', () => {
    const relay = new TsRelay()
    relay.push(TS.subarray(0, 188 * 400))
    const got: Uint8Array[] = []
    relay.addFromLastKeyframe({ write: (c) => got.push(c) })
    expect(got.length).toBe(0)
  })
})

describe('Round 138: the SRT doorbell (a real UDP port)', () => {
  it('rings on the first packet and lets the port go; says when the port is taken', async () => {
    const { createSocket } = await import('node:dgram')
    const port = 20710 + Math.floor(Math.random() * 500)
    let knocked = 0
    const fails: string[] = []
    udpDoorbell(port, () => { knocked++ }, (m) => fails.push(m))
    await new Promise((r) => setTimeout(r, 100))
    const second: string[] = []
    udpDoorbell(port, () => {}, (m) => second.push(m))
    await new Promise((r) => setTimeout(r, 100))
    expect(second).toEqual([`UDP port ${port} is in use by another program. Choose another SRT port.`])
    const tx = createSocket('udp4')
    await new Promise<void>((r) => tx.send(Buffer.from('hi'), port, '127.0.0.1', () => r()))
    await new Promise((r) => setTimeout(r, 200))
    expect(knocked).toBe(1)
    expect(fails).toEqual([])
    // the port is free again for ffmpeg
    const again = createSocket('udp4')
    await new Promise<void>((resolve, reject) => { again.once('error', reject); again.bind(port, '0.0.0.0', () => resolve()) })
    again.close(); tx.close()
  })
})

describe('Round 138: the audience page', () => {
  it('view=audience leaves the stream\'s camera layout out', () => {
    const src = readFileSync('src/main/web/pages.ts', 'utf8')
    expect(src).toContain("var AUDIENCE=q.get('view')==='audience';")
    // Round 147: the countdown's camera comes first, and only on the stream page (cdCamOf uses streamPage(), which leaves the audience page out)
    expect(src).toContain("var c=cdCam||((mode==='frame'&&!transparent&&!phone&&!AUDIENCE)?o.camera:null);")
    expect(src).toContain("var k=streamPage()&&o.countdown&&o.countdown.camera")
    const net = readFileSync('src/main/network.ts', 'utf8')
    expect(net).toContain('audienceUrls: n.outputEnabled && key ? urls(`/output?view=audience&key=${key}`) : [],')
  })
})
