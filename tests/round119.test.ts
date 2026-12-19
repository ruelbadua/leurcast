import { describe, expect, it, vi } from 'vitest'
import { EventEmitter } from 'node:events'
import { connect } from 'node:net'
import { FrameClock, encoderQueueFrames } from '../src/shared/stream'
import { PAGE_SOUND_DELAY_MS, PUMP_LAG_MS, PictureSoundLineUp, pictureAgeMs } from '../src/shared/appAudio'
import { RecordController, type RecordDeps } from '../src/main/recordController'
import { StreamController, type ChildLike, type DirectCaptureEvents, type StreamDeps } from '../src/main/streamController'
import { DEFAULT_RECORD } from '../src/shared/record'
import { DEFAULT_STREAM } from '../src/shared/stream'

/**
 * A model of ffmpeg 7+ reading a live picture and live sound (fftools/ffmpeg_sched.c, as remembered): the picture is read only
 * while it is at most 100 ms ahead of the sound read so far; the sound arrives in `chunkMs` pieces (85 ms: ffmpeg's own pieces for
 * raw sound; 500 ms: a sound card that ignores the 50 ms asked for). Returns how many of the frames the encoder read in the
 * second half were a new picture. Every millisecond the page paints at 30 fps; the clock ticks every 4 ms.
 */
function run(o: { align: number | null; chunkMs: number; depth: number; secs?: number; soundStartMs?: number; delayMs?: number }) {
  let now = 0
  const fps = 30, P = 1000 / fps
  const pipe: number[] = []
  const clock = new FrameClock(fps, (f) => { if (pipe.length >= o.depth) return false; pipe.push(f[0] | (f[1] << 8) | (f[2] << 16)); return true },
    () => now, (() => 1) as never, () => {}, 5, o.depth, undefined, undefined, () => pipe.length < o.depth)
  clock.start()
  let pic = 0, nextPaint = 0, read = 0
  const got: number[] = []
  const a0 = o.soundStartMs ?? 1500 // the encoder reads its sound from here on (it opened the picture first)
  for (now = 0; now < (o.secs ?? 30) * 1000; now += 1) {
    if (now >= nextPaint) { pic++; clock.push(new Uint8Array([pic & 255, (pic >> 8) & 255, pic >> 16, 0])); nextPaint += P }
    if (o.align !== null && now === o.align) clock.align(a0 - PUMP_LAG_MS - PAGE_SOUND_DELAY_MS)
    if (now % 4 === 0) clock.tick()
    if (now >= a0) {
      const soundPts = Math.floor(Math.max(0, now - a0 - (o.delayMs ?? 0)) / o.chunkMs) * o.chunkMs
      while (pipe.length && read * P <= soundPts + 100) { got.push(pipe.shift()!); read++ }
    }
  }
  const tail = got.slice(Math.floor(got.length / 2))
  let fresh = 0, run = 0, longest = 0
  for (let i = 1; i < tail.length; i++) { if (tail[i] !== tail[i - 1]) { fresh++; run = 0 } else longest = Math.max(longest, ++run) }
  return { fresh: fresh / (tail.length - 1), resynced: clock.resynced, longest }
}
const fresh = (o: Parameters<typeof run>[0]) => run(o).fresh

describe('Round 119: the picture keeps moving when ffmpeg 7+ reads it in step with the sound', () => {
  it('model: the cause. Round 118\'s recorder let one frame wait for ffmpeg: most frames are copies', () => {
    expect(fresh({ align: 50, chunkMs: 85, depth: 1 })).toBeLessThan(0.5)
    expect(fresh({ align: 50, chunkMs: 500, depth: 1 })).toBeLessThan(0.2)
  })

  it('model: without the shared timeline (round 118\'s stream before the page\'s sound played) the clock now copes too', () => {
    expect(fresh({ align: null, chunkMs: 500, depth: 45 })).toBeGreaterThan(0.95)
  })

  it('model: the fix. Lined up from the start, 1.5 s of frames waiting (2 s in the app): every frame a new picture', () => {
    for (const chunkMs of [21, 85, 500]) expect(fresh({ align: 50, chunkMs, depth: 45 })).toBe(1)
    // the line-up told late (round 118: once the sound played) still recovers, but the start is lost
    expect(fresh({ align: 13_000, chunkMs: 85, depth: 45 })).toBe(1)
  })

  it('model: an encoder that holds the picture back longer than the queue: room is made once, the picture keeps moving', () => {
    // a sound device in 500 ms pieces, mixed in and held back another 1.5 s: 2.2 s in all, more than the 1.5 s queue
    const r = run({ align: 50, chunkMs: 500, depth: 45, delayMs: 1500, secs: 40 })
    expect(r.fresh).toBeGreaterThan(0.85) // before: 0.07 (one new picture in 15)
    expect(r.longest).toBeLessThanOrEqual(2) // before: runs of 14 copies
    expect(r.resynced).toBeGreaterThan(0)
    expect(r.resynced).toBeLessThan(60) // the 0.7 s it could not cover and a third of the queue, not a running count
    // within the queue nothing is given up: the line-up stays exact
    expect(run({ align: 50, chunkMs: 500, depth: 45, delayMs: 300 }).resynced).toBe(0)
  })

  it('a queue that overflows into a batch of copies again and again gets room (at most one queue); a rare overflow does not', () => {
    const clockWith = (fullEvery: number) => {
      let now = 0
      const c = new FrameClock(30, () => true, () => now, (() => 1) as never, () => {}, 5, 45, 3000, 6, () => now % fullEvery >= 300)
      c.start(); c.align(0)
      let pic = 0
      for (now = 0; now < 60_000; now += 4) { if (now % 33 === 0) c.push(new Uint8Array([++pic & 255])); c.tick() }
      return c.resynced
    }
    expect(clockWith(1500)).toBe(45) // the queue sat full for 0.3 s every 1.5 s: room was made, up to one queue (15 at a time)
    expect(clockWith(3500)).toBe(0) // once in a while: left alone (the line-up stays exact)
  })

  it('2 s of frames may wait for the encoder, at most 400 MB, at least 6', () => {
    expect(encoderQueueFrames(30, 1280 * 720 * 4)).toBe(60)
    expect(encoderQueueFrames(60, 1280 * 720 * 4)).toBe(113)
    expect(encoderQueueFrames(30, 1920 * 1080 * 4)).toBe(50)
    expect(encoderQueueFrames(60, 1920 * 1080 * 4)).toBe(50)
    expect(encoderQueueFrames(60, 3840 * 2160 * 4)).toBe(12)
    expect(encoderQueueFrames(10, 64)).toBe(20)
    expect(encoderQueueFrames(60, 1e9)).toBe(6)
  })

  it('the line-up is given as soon as the pump runs, before any sound plays, and then stays put', () => {
    const l = new PictureSoundLineUp()
    expect(l.next(-1, 0, 0, 25, false)).toBeNull()
    expect(l.next(10_000, 0, 10_000, 25, false)).toBe(10_000 - PUMP_LAG_MS - 25)
    // silence, then sound with the level wobbling as the page hands it over in pieces: nothing moves
    for (let t = 10_020; t < 13_000; t += 20) expect(l.next(10_000, 0, t, 25, false)).toBeNull()
    for (let t = 13_000; t < 40_000; t += 20) expect(l.next(10_000, 200 + 25 * Math.sin(t / 97), t, 25, true)).toBeNull()
  })

  it('it moves once for the old sound tap and once for a waiting that is really different, never more', () => {
    const l = new PictureSoundLineUp()
    expect(l.next(10_000, 0, 10_000, 25, false)).toBe(9_775)
    expect(l.next(10_000, 0, 10_020, 85, false)).toBe(9_715) // pieces of 2048+: the old processor, 60 ms later
    const moves: number[] = []
    for (let t = 10_040; t < 30_000; t += 20) { const o = l.next(10_000, 280, t, 85, true); if (o !== null) moves.push(o) }
    expect(moves).toHaveLength(1)
    expect(moves[0]).toBeLessThan(9_715 - 34)
    expect(moves[0]).toBeGreaterThan(10_000 - 280 - 85 - 10)
    for (let t = 30_000; t < 40_000; t += 20) expect(l.next(10_000, 100, t, 85, true)).toBeNull()
    // measured here: about 180 ms waiting against the 200 assumed: corrected once (the picture was 20 ms late)
    const m = new PictureSoundLineUp()
    expect(m.next(10_000, 0, 10_000, 25, false)).toBe(9_775)
    const fixes: number[] = []
    for (let t = 10_020; t < 30_000; t += 20) { const o = m.next(10_000, 180, t, 25, true); if (o !== null) fixes.push(o) }
    expect(fixes).toEqual([10_000 - 180 - 25])
  })

  it('the recorder lines its picture up as soon as ffmpeg reads the sound, and lets 2 s of frames wait', () => {
    vi.useFakeTimers()
    try {
      const aligned: number[] = []
      let timing: { startedAt: number; bufferedMs: number; pieceFrames: number; playing: boolean } | null = null
      const written: number[] = []
      class Child extends EventEmitter {
        stderr = new EventEmitter()
        stdin = { writableLength: 0, destroyed: false, write: (b: Uint8Array) => { written.push(b.length); this.stdin.writableLength += b.length; return false }, end: () => {}, once: () => {}, on: () => {} }
        kill() { return true }
      }
      let child: Child | null = null
      let write: ((f: Uint8Array) => boolean) | null = null
      let clockArgs: unknown[] = []
      const d: RecordDeps = {
        settings: () => ({ ...DEFAULT_RECORD, width: 1280, height: 720, fps: 30 }), audioDevice: () => '', ffmpegPath: () => '', platform: 'win32', findFfmpeg: () => 'ffmpeg',
        folder: () => 'D:\\Rec', ensureFolder: () => {}, freeBytes: () => 50 * 1024 ** 3, exists: () => false, joinPath: (f, n) => `${f}\\${n}`,
        spawn: () => (child = new Child()) as unknown as ChildLike,
        startCapture: () => ({ stop: () => {} }),
        appAudio: { port: () => 4321, push: () => {}, timing: () => timing },
        emit: () => {}, schedule: () => 0, cancel: () => {},
        pacer: (fps, w) => { write = w; clockArgs = [fps]; return { push() {}, start() {}, stop() {}, running: true, sent: 0, skipped: 0, align: (o: number) => aligned.push(o) } as never }
      }
      const c = new RecordController(d)
      c.start()
      expect(clockArgs[0]).toBe(30)
      const start = Date.now()
      timing = { startedAt: start, bufferedMs: 0, pieceFrames: 0, playing: false } // ffmpeg reads silence: no page sound yet
      const before = performance.now()
      vi.advanceTimersByTime(100)
      expect(aligned).toHaveLength(1)
      // a whole frame (33 ms at 30 fps) for the age of the picture the in-process capture hands over
      const expected = before + 100 - (Date.now() - (start - PUMP_LAG_MS - PAGE_SOUND_DELAY_MS)) + 2 * pictureAgeMs(30)
      expect(Math.abs(aligned[0] - expected)).toBeLessThan(5)
      expect(pictureAgeMs(30)).toBeCloseTo(16.67, 1)
      const frame = new Uint8Array(1280 * 720 * 4)
      let n = 0
      while (write!(frame)) n++
      expect(n).toBe(60) // round 118: 1 (the next waited for ffmpeg to read it)
      child!.stdin.writableLength = 0
      expect(write!(frame)).toBe(true)
      c.stop()
    } finally { vi.useRealTimers() }
  })

  it('the stream tells the drawing process its timeline as soon as the pump runs, without waiting for the page’s sound', async () => {
    class FakeChild extends EventEmitter {
      stdin = Object.assign(new EventEmitter(), { write: () => true, end: () => {}, destroyed: false, writableLength: 0 })
      stdout = new EventEmitter(); stderr = new EventEmitter(); pid = 1
      kill() { return true }
    }
    const told: number[] = []
    const logs: string[] = []
    let ev: DirectCaptureEvents | null = null
    const d: StreamDeps = {
      settings: () => ({ ...DEFAULT_STREAM, url: 'rtmp://127.0.0.1:1/live' }), key: () => 'K', platform: 'linux', findFfmpeg: () => 'ffmpeg',
      appAudio: true,
      spawn: () => new FakeChild() as unknown as ChildLike,
      startCapture: () => ({ stop() {} }),
      startDirectCapture: (_w, _h, _f, _s, e) => { ev = e; return { stop() {}, timeline: (o: number) => told.push(o) } },
      emit: () => {}, log: (_l, m) => logs.push(m)
    }
    const c = new StreamController(d)
    c.start()
    ev!.ready('tcp://127.0.0.1:1')
    await new Promise((r) => setTimeout(r, 100))
    const port = (c as unknown as { audioPort: number }).audioPort
    const before = Date.now()
    const sock = connect(port, '127.0.0.1')
    sock.on('data', () => {})
    await new Promise((r) => sock.once('connect', r))
    await new Promise((r) => setTimeout(r, 300)) // no page sound at all (a slide)
    sock.destroy()
    c.stop()
    expect(told).toHaveLength(1)
    // half a frame later for the age of the newest picture (pictureAgeMs)
    expect(told[0]).toBeGreaterThan(before - PUMP_LAG_MS - PAGE_SOUND_DELAY_MS + pictureAgeMs(30) - 50)
    expect(told[0]).toBeLessThan(before - PUMP_LAG_MS - PAGE_SOUND_DELAY_MS + pictureAgeMs(30) + 100)
    expect(logs.some((m) => m.startsWith('Stream picture lined up with its sound (sound waiting 200 ms here'))).toBe(true)
  })
})
