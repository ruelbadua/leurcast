import { describe, expect, it } from 'vitest'
import { EventEmitter } from 'node:events'
import { spawn, spawnSync } from 'node:child_process'
import { StreamController, type ChildLike, type StreamDeps } from '../src/main/streamController'
import { DEFAULT_STREAM, FrameClock, buildEncoderArgs } from '../src/shared/stream'
import { TS_PACKET, ptsAt } from '../src/shared/tsRelay'

const HAS = spawnSync('ffmpeg', ['-version']).status === 0

/** A sender that sends everything at once and reports, like ffmpeg 7 and later, how far the trailing stream (picture or sound) got. */
class Sender extends EventEmitter {
  stderr = new EventEmitter()
  stdout = new EventEmitter()
  backlog = 0
  first = -1
  last = new Map<number, number>()
  videoFrames = 0
  bytes = 0
  stdin = {
    write: (c: Uint8Array) => {
      this.bytes += c.length
      for (let i = 0; i + TS_PACKET <= c.length; i += TS_PACKET) {
        const pid = ((c[i + 1] & 0x1f) << 8) | c[i + 2]
        const p = ptsAt(c, i)
        if (p < 0) continue
        if (this.first < 0) this.first = p
        this.last.set(pid, p)
        if (pid === 0x100) this.videoFrames++
      }
      return true
    },
    end: () => {}, once: () => {}, on: () => {},
    get writableLength() { return 0 }
  }
  constructor() { super(); Object.defineProperty(this.stdin, 'writableLength', { get: () => this.backlog }) }
  mode: 'min' | 'max' = 'min'
  report(): void {
    if (this.first < 0 || this.last.size < 2) return
    // ffmpeg 7 and later: the stream furthest behind; ffmpeg 6: the newest
    const trailing = (this.mode === 'min' ? Math.min(...this.last.values()) : Math.max(...this.last.values())) - this.first
    this.stderr.emit('data', Buffer.from(`total_size=${this.bytes}\nout_time_us=${Math.round(trailing / 90) * 1000}\nspeed=1x\nprogress=continue\n`))
  }
  kill() { return true }
}
class Encoder extends EventEmitter {
  stderr = new EventEmitter(); stdout = new EventEmitter()
  stdin = { write: () => true, end: () => {}, once: () => {}, on: () => {} }
  kill() { return true }
}


/** A FrameClock driven by a hand-moved clock: `run(ms)` moves time on, ticking every 11 ms unless the process is "starved". */
function clockRig(write: (f: Uint8Array) => boolean = () => true) {
  let now = 0
  let tick: (() => void) | null = null
  const c = new FrameClock(30, write, () => now, (fn) => { tick = fn; return 1 as never }, () => { tick = null })
  return {
    c,
    run(ms: number, starved = false) { const end = now + ms; while (now < end) { now = Math.min(end, now + 11); if (!starved) tick?.() } }
  }
}

describe('round 92: the stream video clock (as in OBS)', () => {
  it('sends exactly 30 frames a second, and a tick that was held up for 2.9 s sends the frames it owes at once', () => {
    let n = 0
    const r = clockRig(() => { n++; return true })
    r.c.push(new Uint8Array(4))
    r.c.start()
    r.run(5000)
    expect(n).toBe(151) // frames 0..150 for 0..5 s
    r.run(2900, true) // Windows let the process run only every 2.9 s (the user's recording)
    r.run(11)
    expect(n).toBe(Math.floor(7911 / (1000 / 30)) + 1) // no hole in the timeline: the encoder catches up
    expect(r.c.lost).toBe(0)
    expect(r.c.maxLateMs).toBeGreaterThan(2800)
  })
  it('an encoder that cannot take frames for a moment gets them afterwards; one far behind gives the surplus up (counted)', () => {
    let open = true
    let n = 0
    const r = clockRig(() => { if (!open) return false; n++; return true })
    r.c.push(new Uint8Array(4)); r.c.start()
    r.run(1000)
    open = false; r.run(500); open = true; r.run(11)
    expect(n).toBe(Math.floor(1511 / (1000 / 30)) + 1)
    open = false; r.run(7000); open = true; r.run(11)
    expect(r.c.lost + r.c.resynced).toBeGreaterThan(50) // long behind: given up (round 94: after 3 s, as a resync), not sent as a pile
    expect(r.c.skipped).toBeGreaterThan(0)
  })
  it('repeats count the frames that showed no new picture; a new picture goes out on the next tick', () => {
    const sent: number[] = []
    const r = clockRig((f) => { sent.push(f[0]); return true })
    r.c.push(new Uint8Array([1])); r.c.start()
    r.run(100)
    r.c.push(new Uint8Array([2]))
    r.run(34)
    expect(sent.at(-1)).toBe(2)
    expect(r.c.repeats).toBeGreaterThan(0)
  })
})

describe.skipIf(!HAS)('round 92: a held-up encoder no longer freezes the picture (real ffmpeg)', () => {
  // The encoder reads its pictures in bursts every 2.9 s (a starved process). Before: each picture got the time ffmpeg read it,
  // the gaps were filled with copies (the frozen picture viewers saw). Now: frame n has the time n / fps, so nothing is copied.
  const run = async (args: string[]): Promise<{ frames: number; dup: number }> => {
    const cfg = { ...DEFAULT_STREAM, width: 160, height: 90, fps: 30, videoKbps: 300, encoder: 'libx264' as const }
    const a = buildEncoderArgs(cfg, 'linux').map((x) => (x === 'pipe:1' ? '-' : x))
    const p = spawn('ffmpeg', [...args, ...a.slice(a.indexOf('-hide_banner') + 1)].filter((x) => x !== '-hide_banner'), { stdio: ['pipe', 'pipe', 'pipe'] })
    let err = ''
    p.stdin.on('error', () => { /* ended */ })
    p.stderr.on('data', (d) => { err += d })
    p.stdout.on('data', () => {})
    const frame = (i: number) => { const b = Buffer.alloc(160 * 90 * 4, i % 251); return b }
    let i = 0
    for (let burst = 0; burst < 3; burst++) {
      for (let k = 0; k < 87; k++) p.stdin.write(frame(i++)) // 2.9 s of frames, read in one go
      await new Promise((res) => setTimeout(res, 2900)) // in real time: the video clock makes 30 a second
    }
    p.stdin.end()
    const gone = new Promise((res) => p.on('exit', res))
    setTimeout(() => p.kill('SIGINT'), 2500) // the silence input never ends by itself
    await gone
    const last = (k: string) => Number([...err.matchAll(new RegExp(`${k}=(\\d+)`, 'g'))].at(-1)?.[1] ?? 0)
    return { frames: last('frame'), dup: last('dup_frames') }
  }
  it('the frames that reached the encoder all reach the stream, none is a copy', async () => {
    const now = await run([])
    expect(now.dup).toBe(0)
    expect(now.frames).toBeGreaterThanOrEqual(255) // 261 in; the very end may still be in the encoder when it is stopped
    // The old timing, for comparison: most of the stream was copies of the last picture.
    const before = await run(['-use_wallclock_as_timestamps', '1'])
    expect(before.dup).toBeGreaterThan(now.dup + 30)
  }, 40_000)
})

describe.skipIf(!HAS)('round 92: a burst from the encoder is not taken for a slow connection', () => {
  const cfg = { ...DEFAULT_STREAM, width: 320, height: 180, fps: 10, videoKbps: 300 }
  const args = buildEncoderArgs(cfg, 'linux')
  const out = args.slice(args.indexOf('-map'), args.indexOf('pipe:1'))
  const ts: Buffer = spawnSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=10', '-f', 'lavfi', '-i', 'sine=sample_rate=48000', '-t', '20',
    ...out.filter((a, i) => !(a === '-map') && !(out[i - 1] === '-map')), '-map', '0:v', '-map', '1:a', 'pipe:1'], { maxBuffer: 64 << 20 }).stdout

  const send = (burstBacklog: (n: number) => number) => {
    let enc: Encoder | null = null
    let snd: Sender | null = null
    let clock = 5000
    const d: StreamDeps = {
      settings: () => cfg, key: () => 'k', platform: 'linux', findFfmpeg: () => 'ffmpeg',
      spawn: (_c, a) => { if (a.includes('pipe:1')) { enc = new Encoder(); return enc as unknown as ChildLike } snd = new Sender(); return snd as unknown as ChildLike },
      startCapture: () => ({ stop() {} }), emit: () => {}, now: () => clock,
      schedule: () => ({}) as never, cancel: () => {},
      pacer: () => ({ push() {}, start() {}, stop() {}, pause() {}, running: true, sent: 0, skipped: 0 }) as never
    }
    new StreamController(d).start()
    const pieces = 80
    const size = Math.ceil(ts.length / TS_PACKET / pieces) * TS_PACKET
    for (let n = 0; n < pieces; n++) {
      clock = 5000 + n * 250
      snd!.backlog = burstBacklog(n)
      enc!.stdout.emit('data', ts.subarray(n * size, (n + 1) * size))
      if (n % 4 === 3) snd!.report()
    }
    return snd!.videoFrames
  }
  it('every 3 s the encoder hands over 3 s at once (it was held up) and the pipe empties within a moment: no picture is skipped', () => {
    // 3 s of stream at 428 kbps is about 160 KB: the backlog the burst leaves for an instant, every 12th piece
    expect(send((n) => (n % 12 === 11 ? 160_000 : 0))).toBe(200)
  })
  it('a connection that stays behind is still held back', () => {
    expect(send((n) => (n >= 8 && n < 24 ? 200_000 : 0))).toBeLessThan(180)
  })
})
