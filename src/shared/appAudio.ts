/**
 * LeurCast's own sound for the stream (the videos it plays), kept to a steady real-time clock. The page that draws the stream
 * sends its sound in bursts; the encoder needs exactly 48,000 stereo samples a second, every second, or the picture waits for
 * the sound. So the pump gives out sound at wall-clock pace: what arrived, then silence when nothing did, and it throws away
 * anything that piles up beyond a short buffer (so the sound never drifts behind the picture).
 */
export const APP_AUDIO_RATE = 48_000
const MAX_BUFFER_MS = 300
const START_MS = 60 // after running dry, wait for this much before playing again (no crackle from tiny bits)

export class PcmPump {
  private chunks: Int16Array[] = []
  private queued = 0 // stereo frames waiting
  private filling = true
  private t0 = -1
  private sent = 0

  constructor(private now: () => number = Date.now) {}

  /** Sound from the page: interleaved stereo, -1..1. */
  push(samples: Float32Array): void {
    const n = samples.length - (samples.length % 2)
    if (n === 0) return
    const pcm = new Int16Array(n)
    for (let i = 0; i < n; i++) { const v = Math.max(-1, Math.min(1, samples[i])); pcm[i] = v < 0 ? v * 0x8000 : v * 0x7fff }
    this.chunks.push(pcm); this.queued += n / 2
    const max = (APP_AUDIO_RATE * MAX_BUFFER_MS) / 1000
    while (this.queued > max && this.chunks.length > 1) { const d = this.chunks.shift()!; this.queued -= d.length / 2 }
  }

  get bufferedMs(): number { return (this.queued * 1000) / APP_AUDIO_RATE }
  /** Round 96: the wall-clock moment the first sample went out (the start of the sound's timeline in the stream), or -1. */
  get startedAt(): number { return this.t0 }

  /** The sound due since the last call (by the wall clock), as 16-bit little-endian stereo. */
  pull(): Buffer {
    const t = this.now()
    if (this.t0 < 0) this.t0 = t
    const due = Math.floor(((t - this.t0) * APP_AUDIO_RATE) / 1000) - this.sent
    if (due <= 0) return Buffer.alloc(0)
    this.sent += due
    const out = Buffer.alloc(due * 4) // silence unless filled below
    if (this.filling && this.queued >= (APP_AUDIO_RATE * START_MS) / 1000) this.filling = false
    if (this.filling) return out
    let frame = 0
    while (frame < due && this.chunks.length) {
      const c = this.chunks[0]
      const take = Math.min(due - frame, c.length / 2)
      for (let i = 0; i < take * 2; i++) out.writeInt16LE(c[i], (frame * 2 + i) * 2)
      frame += take; this.queued -= take
      if (take * 2 === c.length) this.chunks.shift(); else this.chunks[0] = c.subarray(take * 2)
    }
    if (frame < due) this.filling = true // ran dry: the rest is silence
    return out
  }
}
