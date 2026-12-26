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
 *
 * Round 123 (user: "crumpling or crinkling-paper-like sound", "audio does not match the video"):
 *  - the sound goes to ffmpeg as 32-bit float (f32le), not 16-bit. 16-bit needed every sample cut off at full scale here, so a loud
 *    song (most are mastered right up to full scale) plus the mixer's level was flat-topped: hard clipping, heard as harsh
 *    distortion. Now nothing is cut here; ffmpeg's limiter brings only the peaks down, smoothly, to -2 dBFS (streamMix.ts).
 *  - its clock is the monotonic one (performance.now), so a change of the computer's time (an internet time update) cannot make
 *    it send a burst or a gap; the wall-clock start is still given for lining up the picture (startedAt).
 *  - a pump left over from an earlier stream used to be asked for all the sound "due" since that stream (hours of it, in one
 *    piece: "RangeError: Array buffer allocation failed" in the user's log). At most MAX_DUE_MS is made at once now; more than that
 *    means the computer was asleep or frozen, and the rest is counted as sent.
 */
export const APP_AUDIO_RATE = 48_000
export const TARGET_MS = 200 // sound kept waiting: bridges a hold-up of about a fifth of a second (a busy computer) without a gap
const MAX_MS = 600 // more than this waiting: drop down to TARGET_MS (only after the computer froze for a moment)
// After running dry, wait for this much before playing again. Round 123: the full TARGET_MS (it was 120 ms): starting short meant
// the next 15–20 s were spent playing 0.5% slow to fill up, and the sound drifted 50–70 ms behind the picture meanwhile.
const START_MS = TARGET_MS
const FADE = 240 // 5 ms at 48 kHz: fades and crossfades, too short to hear as a fade, long enough to never click
const MAX_ADJ = 0.005 // the largest speed correction (0.5%)
const MAX_DUE_MS = 1000 // the most sound made in one call (see above)
const CATCH_UP_MS = 10_000 // round 149: a hold-up up to this long is made up; a longer one is skipped (see pull)
const LIMIT = 8 // only a broken value (Infinity) is cut; real sound over full scale is left to ffmpeg's limiter (+18 dB of room)
/** Bytes per stereo frame of the pump's output (two 32-bit floats). */
export const PUMP_FRAME_BYTES = 8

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

  private wall0 = -1
  /**
   * Round 178: the timeline began `ago` ms before now (the microphone was already heard then, see liveSync.ts): that much silence goes out
   * first. Called once, before the first pull.
   */
  begin(ago: number): void { this.t0 = this.now() - ago; this.wall0 = this.wall() - ago }
  /** `now`: a monotonic clock in ms. `wall`: the wall clock, only for startedAt (the picture is lined up in wall-clock time). */
  constructor(private now: () => number = () => performance.now(), private wall: () => number = Date.now) {}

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
    for (let i = 0; i < n * 2; i++) { const v = samples[i]; this.q[this.len * 2 + i] = v > LIMIT ? LIMIT : v < -LIMIT ? -LIMIT : (v || 0) }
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
  private lowMs = Infinity
  private highMs = 0
  /**
   * Round 126: for the log (Stream health): how much sound waited (lowest and highest since the last call), the speed correction
   * now, and the times it ran dry or dropped sound in all. A cut in the stream's sound made here shows as "ran dry" or "dropped".
   */
  stats(): { lowMs: number; highMs: number; speed: number; underruns: number; drops: number } {
    const r = { lowMs: Number.isFinite(this.lowMs) ? Math.round(this.lowMs) : Math.round(this.bufferedMs), highMs: Math.round(Math.max(this.highMs, this.bufferedMs)), speed: this.rate, underruns: this.underruns, drops: this.drops }
    this.lowMs = Infinity; this.highMs = 0
    return r
  }
  private skipped = 0
  /** Round 149: ms of the timeline skipped after a gap longer than CATCH_UP_MS (sample f goes out at startedAt + skippedMs + f / rate). */
  get skippedMs(): number { return (this.skipped * 1000) / APP_AUDIO_RATE }
  /** Round 131: stereo frames sent out so far (the next frame's place on the sound's timeline, from startedAt). */
  get sentFrames(): number { return this.sent }
  /** Round 96: the wall-clock moment the first sample went out (the start of the sound's timeline in the stream), or -1. */
  get startedAt(): number { return this.wall0 }

  /** The sound due since the last call (by the clock), as 32-bit float little-endian stereo (f32le). */
  pull(): Buffer {
    const t = this.now()
    if (this.t0 < 0) { this.t0 = t; this.wall0 = this.wall() }
    let due = Math.floor(((t - this.t0) * APP_AUDIO_RATE) / 1000) - this.sent
    if (due <= 0) return Buffer.alloc(0)
    // Round 149: a hold-up of up to CATCH_UP_MS (this process was busy) is made up in pieces of MAX_DUE_MS over the next calls,
    // so the sound's timeline keeps to the clock. Before, all but one second of it was counted as sent and never made: the
    // encoder's sound then ran that much behind the clock for good, and the picture waited for it (the user's 0.6.7 log: after
    // four hold-ups of the main process, every stream picture went out 0.7-1.1 s late until the feed stopped). Only a longer gap
    // (asleep) is skipped, and `skippedMs` says by how much, so the picture is lined up with the sound again.
    const catchUp = (APP_AUDIO_RATE * CATCH_UP_MS) / 1000
    const most = (APP_AUDIO_RATE * MAX_DUE_MS) / 1000
    if (due > catchUp) { this.sent += due - most; this.skipped += due - most; due = most } // asleep: the gap is skipped
    else if (due > most) due = most // busy for a moment: the rest comes in the next calls
    this.sent += due
    const out = Buffer.alloc(due * PUMP_FRAME_BYTES)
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
    if (this.playing) { const b = this.bufferedMs; if (b < this.lowMs) this.lowMs = b; if (b > this.highMs) this.highMs = b }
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
      out.writeFloatLE(l, i * 8)
      out.writeFloatLE(r, i * 8 + 4)
    }
    return out
  }
}

