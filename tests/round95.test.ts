import { describe, expect, it } from 'vitest'
import { FrameClock } from '../src/shared/stream'
import { audioPlan } from '../src/shared/streamMix'

/**
 * A model of ffmpeg 7+ (fftools/ffmpeg_sched.c): the picture input is read only while it is at most 100 ms ahead of the sound.
 * The sound reaches the encoder `latencyMs` after it was heard, in pieces of `pieceMs`. The connection holds `depth` frames.
 * Returns the share of frames in the stream that show a new picture.
 */
function stream(depth: number, pieceMs: number, latencyMs = 300, seconds = 20): { newShare: number; maxLateMs: number } {
  let now = 0
  let tick = null as (() => void) | null
  const queue: number[] = [] // frames waiting in the connection (their picture numbers)
  const read: number[] = []
  const c = new FrameClock(30, (f) => { if (queue.length >= depth) return false; queue.push(f[0] + f[1] * 256); return true }, () => now,
    (fn) => { tick = fn; return 1 as never }, () => {}, 5, depth, 3000, 6, () => queue.length < depth)
  let pic = 0
  const paint = () => { pic++; c.push(new Uint8Array([pic % 256, Math.floor(pic / 256) % 256])) }
  paint(); c.start()
  let late = 0
  for (now = 1; now <= seconds * 1000; now++) {
    if (now % 33 === 0) paint()
    if (now % 11 === 0) tick?.()
    // the sound the encoder has: whole pieces heard up to (now - latency)
    const soundMs = Math.floor(Math.max(0, now - latencyMs) / pieceMs) * pieceMs
    while (queue.length && (read.length * 1000) / 30 <= soundMs + 100) read.push(queue.shift()!)
    if (now % 5000 === 0) late = Math.max(late, c.takeStats().maxLateMs)
  }
  const tail = read.slice(-300)
  const fresh = tail.filter((x, i) => i === 0 || x !== tail[i - 1]).length
  return { newShare: fresh / tail.length, maxLateMs: late }
}

describe('round 95: smooth stream with ffmpeg 7+ and live sound (user log: repeats 110 of 150, maxLateMs 333)', () => {
  it('round 94: sound in 100 ms pieces and a 6-frame connection, about 1 frame in 4 is a new picture', () => {
    expect(stream(6, 100).newShare).toBeLessThan(0.4)
  })
  it('round 95: sound in ~21 ms pieces and a 0.8 s connection, (nearly) every frame is a new picture', () => {
    const r = stream(24, 21)
    expect(r.newShare).toBeGreaterThan(0.95)
    expect(r.maxLateMs).toBeLessThan(100)
  })
  it('each change helps on its own; together they give a new picture in (nearly) every frame', () => {
    const r = { old: stream(6, 100).newShare, pieces: stream(6, 21).newShare, depth: stream(24, 100).newShare, both: stream(24, 21).newShare }
    console.log('round 95 model, share of new pictures:', JSON.stringify(r))
    expect(r.pieces).toBeGreaterThan(r.old)
    expect(r.depth).toBeGreaterThan(r.old)
    expect(r.both).toBeGreaterThanOrEqual(Math.max(r.pieces, r.depth))
  })
  it('a longer sound delay (0.6 s) still fits in the connection', () => {
    expect(stream(24, 21, 600).newShare).toBeGreaterThan(0.95)
  })
  it('the stream’s sound goes to the encoder in 21 ms pieces (one AAC frame), not 100 ms', () => {
    const p = audioPlan({ device: true, page: true, micGain: 1 })
    expect(p.filter).toMatch(/volume=2,(aresample=[^,]+,)?(alimiter=[^,]+,)?asetnsamples=n=1024:p=0,astats=/) // round 101: a peak limiter may sit before the meter
    expect(p.filter).not.toContain('4800')
  })
})
