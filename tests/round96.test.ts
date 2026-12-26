import { TARGET_MS } from '../src/shared/appAudio'
import { describe, expect, it } from 'vitest'
import { connect } from 'node:net'
import { EventEmitter } from 'node:events'
import { DEFAULT_STREAM, FrameClock } from '../src/shared/stream'
import { PcmPump } from '../src/shared/appAudio'
import { PAGE_SOUND_DELAY_MS, StreamController, type ChildLike, type DirectCaptureEvents, type StreamDeps } from '../src/main/streamController'

/**
 * A model of the stream with ffmpeg 7+ (fftools/ffmpeg_sched.c reads the picture input only while it is at most 100 ms ahead of
 * the sound). The pictures start at 0 ms; the sound timeline starts `soundStartMs` later (the encoder opens the picture input
 * first, then connects to the sound) and reaches the encoder `latencyMs` after it was heard. The connection holds 24 frames
 * (round 95). Returns how much older (positive) the picture of each frame is than the sound at the same time in the stream.
 */
function offset(aligned: boolean, soundStartMs = 500, latencyMs = 300, seconds = 20): { medianMs: number } {
  let now = 0
  let tick = null as (() => void) | null
  const depth = 24
  const queue: number[] = []
  const read: number[] = []
  const c = new FrameClock(30, (f) => { if (queue.length >= depth) return false; queue.push(new DataView(f.buffer).getUint32(0, true)); return true }, () => now,
    (fn) => { tick = fn; return 1 as never }, () => {}, 5, depth, 3000, 6, () => queue.length < depth)
  const paint = () => { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, now, true); c.push(b) } // the picture carries its paint time
  paint(); c.start()
  let told = false
  for (now = 1; now <= seconds * 1000; now++) {
    if (now % 33 === 0) paint()
    if (aligned && !told && now >= soundStartMs + 20) { told = true; c.align(soundStartMs) } // main tells the drawing process
    if (now % 11 === 0) tick?.()
    const soundPts = now - latencyMs - soundStartMs // the latest sound the encoder has, on the stream's timeline
    while (queue.length && (read.length * 1000) / 30 <= soundPts + 100) read.push(queue.shift()!)
  }
  // frame n is shown with the sound heard at soundStartMs + n / 30 s
  const diffs = read.map((paintedAt, n) => soundStartMs + (n * 1000) / 30 - paintedAt).slice(-300).sort((a, b) => a - b)
  return { medianMs: diffs[Math.floor(diffs.length / 2)] }
}

describe('round 96: the sound and the picture line up (user: "the audio plays ahead of the video")', () => {
  it('model: before, the picture was about half a second older than the sound with it', () => {
    const r = offset(false)
    console.log('round 96 model, picture older than its sound by (ms), before:', r.medianMs, 'after:', offset(true).medianMs)
    expect(r.medianMs).toBeGreaterThan(300)
  })
  it('model: with the sound’s timeline shared, they match within a frame', () => {
    expect(Math.abs(offset(true).medianMs)).toBeLessThan(40)
  })
  it('model: the same with a longer sound delay (0.6 s) and a later sound start (1.5 s)', () => {
    expect(Math.abs(offset(true, 1500, 600).medianMs)).toBeLessThan(40)
    expect(Math.abs(offset(true, 200, 100).medianMs)).toBeLessThan(40)
  })

  it('FrameClock.align: frame n is due at origin + n / fps; frames sent ahead make it wait, and no resync moves it', () => {
    let now = 1000
    let tick = null as (() => void) | null
    const sent: number[] = []
    const c = new FrameClock(10, () => { sent.push(now); return true }, () => now, (fn) => { tick = fn; return 1 as never }, () => {})
    c.push(new Uint8Array([1]))
    c.start() // frame 0 at 1000
    c.align(1500) // the sound began at 1500: frame 0 belonged there
    for (now = 1001; now <= 3000; now++) tick?.()
    // frame 1 is due at 1600, frame 15 at 3000
    expect(sent[1]).toBe(1600)
    expect(sent).toHaveLength(16)
    expect(c.resynced).toBe(0)
  })
  it('FrameClock.align with an earlier origin: the frames owed go at once', () => {
    let now = 2000
    let tick = null as (() => void) | null
    let n = 0
    const c = new FrameClock(10, () => { n++; return true }, () => now, (fn) => { tick = fn; return 1 as never }, () => {})
    c.push(new Uint8Array([1]))
    c.start()
    c.align(1000)
    tick?.()
    expect(n).toBe(11) // frames 0..10 (1000..2000)
  })
  it('PcmPump.startedAt is the moment of the first pull, -1 before', () => {
    let t = 500
    const p = new PcmPump(() => t, () => t)
    expect(p.startedAt).toBe(-1)
    p.pull(); t = 900; p.pull()
    expect(p.startedAt).toBe(500)
  })

  it('the controller tells the drawing process when the sound began, minus the sound waiting in the pump and in the page', async () => {
    class FakeChild extends EventEmitter {
      stdin = Object.assign(new EventEmitter(), { write: () => true, end: () => {}, destroyed: false, writableLength: 0 })
      stdout = new EventEmitter(); stderr = new EventEmitter(); pid = 1
      kill() { return true }
    }
    const told: number[] = []
    let ev: DirectCaptureEvents | null = null
    const d: StreamDeps = {
      settings: () => ({ ...DEFAULT_STREAM, url: 'rtmp://127.0.0.1:1/live' }), key: () => 'K', platform: 'linux', findFfmpeg: () => 'ffmpeg',
      appAudio: true,
      spawn: () => new FakeChild() as unknown as ChildLike,
      startCapture: () => ({ stop() {} }),
      startDirectCapture: (_w, _h, _f, _s, e) => { ev = e; return { stop() {}, timeline: (o: number) => told.push(o) } },
      emit: () => {}
    }
    const c = new StreamController(d)
    c.start()
    ev!.ready('tcp://127.0.0.1:1')
    await new Promise((r) => setTimeout(r, 100))
    const port = (c as unknown as { audioPort: number }).audioPort
    expect(port).toBeGreaterThan(0)
    const before = Date.now()
    const sock = connect(port, '127.0.0.1')
    sock.on('data', () => {})
    await new Promise((r) => sock.once('connect', r))
    ev!.audio!(new Float32Array(48000 * 2 * 0.1)) // 100 ms of sound waiting
    await new Promise((r) => setTimeout(r, 300))
    sock.destroy()
    c.stop()
    expect(told.length).toBeGreaterThanOrEqual(1)
    // the first pull happened just after the connection; what the sound buffer is kept at (Round 178: not what waits right now) and the page's delay put it earlier
    expect(PAGE_SOUND_DELAY_MS).toBe(85)
    expect(told[0]).toBeGreaterThan(before - TARGET_MS - PAGE_SOUND_DELAY_MS - 50)
    expect(told[0]).toBeLessThan(before - TARGET_MS - PAGE_SOUND_DELAY_MS + 100)
  })
})
