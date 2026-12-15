/**
 * LeurCast's own sound for the stream and the recorder (the videos it plays), kept to a steady real-time clock. The page that draws
 * the output sends its sound in bursts, timed by its own audio clock; the encoder needs exactly 48,000 stereo samples a second,
 * every second, timed by this computer's clock, or the picture waits for the sound.
 *
 * Round 101 (user: "crackling and distorted audio during live streaming"): the two clocks never run at exactly the same speed (a
 * few hundredths of a percent apart is normal), so the buffer between them slowly fills or empties. The pump used to correct that
 * the hard way: when it ran dry it cut straight to silence and when it held too much it threw a whole piece away. Both cut the
 * waveform mid-swing, which is heard as a click; at a steady drift that is a click every few seconds, and with bursty delivery
 * (a busy computer) a crackle. Now it works like a professional sample-rate converter in a jitter buffer:
 *  - it keeps about TARGET_MS of sound waiting and follows the drift by playing a tiny bit faster or slower (at most 0.5%, far
 *    below what anyone can hear; the pitch change of a 0.5% speed-up is under a tenth of a semitone), reading between samples
 *    with linear interpolation, so the buffer never runs dry or overflows in normal use;
 *  - when it really does run dry (the page stopped sending: a video ended or was paused) it fades out over 5 ms instead of
 *    cutting, and fades in again when sound returns;
 *  - if far too much piles up (the computer froze for a moment) the old part is dropped with a 5 ms crossfade, not a cut.
 */
export const APP_AUDIO_RATE = 48_000
const TARGET_MS = 200 // sound kept waiting: bridges a hold-up of about a fifth of a second (a busy computer) without a gap
const MAX_MS = 600 // more than this waiting: drop down to TARGET_MS (only after the computer froze for a moment)
const START_MS = 120 // after running dry, wait for this much before playing again
const FADE = 240 // 5 ms at 48 kHz: fades and crossfades, too short to hear as a fade, long enough to never click
const MAX_ADJ = 0.005 // the largest speed correction (0.5%)

export class PcmPump {
  private q = new Float32Array(APP_AUDIO_RATE * 2) // interleaved stereo, frames [0, len)
  private len = 0
  private pos = 0 // read position in frames (fractional)
  private playing = false
  private rate = 1 // current speed correction
  private lastL = 0 // the last sample sent out, for fades
  private lastR = 0
  private xfade = 0 // samples of crossfade left (from holdL/holdR to the sound)
  private holdL = 0
  private holdR = 0
  private fadeOut = 0 // samples of fade-out left after running dry
  private t0 = -1
  private sent = 0
  /** Times the pump ran dry while playing, and times it dropped sound (for the log and tests). */
  underruns = 0
  drops = 0

  constructor(private now: () => number = Date.now) {}

  private get queued(): number { return Math.max(0, this.len - this.pos) }

  /** Sound from the page: interleaved stereo, -1..1. */
  push(samples: Float32Array): void {
    const n = Math.floor(samples.length / 2)
    if (n === 0) return
    // Keep the buffer compact: forget what has been read (one frame is kept for interpolation).
    const keep = Math.max(0, Math.floor(this.pos) - 1)
    if (keep > 0 && (keep > APP_AUDIO_RATE / 4 || this.len + n > this.q.length / 2)) {
      this.q.copyWithin(0, keep * 2, this.len * 2); this.len -= keep; this.pos -= keep
    }
    if ((this.len + n) * 2 > this.q.length) {
      const bigger = new Float32Array(Math.max(this.q.length * 2, (this.len + n) * 2))
      bigger.set(this.q.subarray(0, this.len * 2)); this.q = bigger
    }
    for (let i = 0; i < n * 2; i++) { const v = samples[i]; this.q[this.len * 2 + i] = v > 1 ? 1 : v < -1 ? -1 : (v || 0) }
    this.len += n
    const max = (APP_AUDIO_RATE * MAX_MS) / 1000
    if (this.queued > max) {
      // Far too much waiting: skip ahead to TARGET_MS, crossfading from what was playing so the skip cannot click.
      this.pos = this.len - (APP_AUDIO_RATE * TARGET_MS) / 1000
      this.drops++
      if (this.playing) { this.holdL = this.lastL; this.holdR = this.lastR; this.xfade = FADE }
    }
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
    const out = Buffer.alloc(due * 4)
    if (!this.playing && this.queued >= (APP_AUDIO_RATE * START_MS) / 1000) {
      // Sound (again): start from silence with a fade-in, about TARGET_MS behind the newest sound.
      this.playing = true
      this.pos = Math.max(this.pos, this.len - (APP_AUDIO_RATE * TARGET_MS) / 1000)
      this.holdL = this.lastL; this.holdR = this.lastR; this.xfade = FADE; this.fadeOut = 0; this.rate = 1
    }
    if (this.playing) {
      // Follow the drift: a little faster when more than TARGET_MS waits, a little slower when less. Smoothed, so the speed changes
      // slowly (a sudden change of speed would itself be heard).
      const err = (this.bufferedMs - TARGET_MS) / TARGET_MS
      const want = 1 + Math.max(-MAX_ADJ, Math.min(MAX_ADJ, err * 0.02))
      this.rate += (want - this.rate) * 0.05
    }
    for (let i = 0; i < due; i++) {
      let l = 0
      let r = 0
      if (this.playing && this.pos + 1 < this.len) {
        const p = Math.floor(this.pos)
        const f = this.pos - p
        const a = p * 2
        l = this.q[a] + (this.q[a + 2] - this.q[a]) * f
        r = this.q[a + 1] + (this.q[a + 3] - this.q[a + 1]) * f
        this.pos += this.rate
        if (this.xfade > 0) { const g = 1 - this.xfade / FADE; l = this.holdL + (l - this.holdL) * g; r = this.holdR + (r - this.holdR) * g; this.xfade-- }
      } else {
        if (this.playing) { this.playing = false; this.underruns++; this.fadeOut = FADE; this.holdL = this.lastL; this.holdR = this.lastR; this.xfade = 0 }
        if (this.fadeOut > 0) { const g = this.fadeOut / FADE; l = this.holdL * g; r = this.holdR * g; this.fadeOut-- }
      }
      this.lastL = l; this.lastR = r
      out.writeInt16LE(toInt16(l), i * 4)
      out.writeInt16LE(toInt16(r), i * 4 + 2)
    }
    return out
  }
}

const toInt16 = (v: number): number => { const c = v > 1 ? 1 : v < -1 ? -1 : v; return Math.round(c < 0 ? c * 0x8000 : c * 0x7fff) }
