import { describe, expect, it } from 'vitest'
import { EventEmitter } from 'node:events'
import { spawnSync } from 'node:child_process'
import { StreamController, type ChildLike, type StreamDeps } from '../src/main/streamController'
import { DEFAULT_STREAM, buildEncoderArgs } from '../src/shared/stream'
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

describe.skipIf(!HAS)('round 91: with ffmpeg 7 or later, a short slow spell no longer stops the picture for good', () => {
  const cfg = { ...DEFAULT_STREAM, width: 320, height: 180, fps: 10, videoKbps: 300 }
  const args = buildEncoderArgs(cfg, 'linux')
  const out = args.slice(args.indexOf('-map'), args.indexOf('pipe:1'))
  const ts: Buffer = spawnSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=10', '-f', 'lavfi', '-i', 'sine=sample_rate=48000', '-t', '20',
    ...out.filter((a, i) => !(a === '-map') && !(out[i - 1] === '-map')), '-map', '0:v', '-map', '1:a', 'pipe:1'], { maxBuffer: 64 << 20 }).stdout

  it.each(['min', 'max'] as const)('the picture comes back at the next keyframe after the connection caught up, and stays (progress reported the %s way: min = ffmpeg 7+, max = ffmpeg 6)', (mode) => {
    let enc: Encoder | null = null
    let clock = 5000
    let snd: Sender | null = null
    const d: StreamDeps = {
      settings: () => cfg, key: () => 'k', platform: 'linux', findFfmpeg: () => 'ffmpeg',
      spawn: (_c, a) => { if (a.includes('pipe:1')) { enc = new Encoder(); return enc as unknown as ChildLike } snd = new Sender(); snd.mode = mode; return snd as unknown as ChildLike },
      startCapture: () => ({ stop() {} }), emit: () => {}, now: () => clock,
      schedule: () => ({}) as never, cancel: () => {},
      pacer: () => ({ push() {}, start() {}, stop() {}, pause() {}, running: true, sent: 0, skipped: 0 }) as never
    }
    const c = new StreamController(d)
    c.start()
    const pieces = 80 // 0.25 s of stream each
    const size = Math.ceil(ts.length / TS_PACKET / pieces) * TS_PACKET
    let videoAtSecond10 = 0
    for (let n = 0; n < pieces; n++) {
      clock = 5000 + n * 250 // the pieces arrive in real time (round 92: a backlog must last a second to count)
      snd!.backlog = n >= 8 && n < 16 ? 200_000 : 0 // a slow spell of 2 s, two seconds in (round 92: one that lasts over a second)
      enc!.stdout.emit('data', ts.subarray(n * size, (n + 1) * size))
      if (n % 4 === 3) snd!.report() // a progress report every second
      if (n === 40) videoAtSecond10 = snd!.videoFrames
    }
    // Some pictures were skipped during the slow spell...
    expect(snd!.videoFrames).toBeLessThan(200) // 200 in all: a slow spell that lasted skipped some
    // ...but in the second half (10 s, 100 frames) every picture went out again.
    expect(snd!.videoFrames - videoAtSecond10).toBeGreaterThanOrEqual(95)
  })
})
