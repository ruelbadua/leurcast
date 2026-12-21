/**
 * Round 132: the stream's video sound, made by LeurCast itself instead of the stream page's browser.
 *
 * Measured on the user's Windows PC (round 131's recording against the original video): the sound of a video that went through the
 * stream page (an audio player → Web Audio → the audio thread → LeurCast) reached the stream 1.7 s after its picture, then 1.9 s,
 * then, after a 1.1 s silence at 2:56 in the song, 3.0 s. The player's own clock (currentTime) and the picture kept perfect time
 * all along: only that player's SOUND fell behind, by an amount no rule could know beforehand (20 ms on the Linux test machine).
 *
 * So the browser no longer gives the stream a video's sound. One clock says which moment of the video belongs to each wall-clock
 * moment (VideoClock). The stream page's muted picture follows that clock; LeurCast decodes the file's sound with ffmpeg and puts
 * every sample on the stream's timeline by the same clock (VideoSoundReader). Both come from one clock, so they cannot drift apart,
 * however busy the computer is: a late picture catches up to the clock, and the sound is never late (it is made when it is due).
 */

/** Which moment of a video (seconds, `p`) belongs to the wall-clock moment `w` (Date.now ms), and whether it moves on from there. */
export interface VideoClock { id: number; p: number; w: number; on: boolean; loop: boolean; dur: number }

export const clockAt = (c: VideoClock, wallMs: number): number => {
  let x = c.on ? c.p + (wallMs - c.w) / 1000 : c.p
  if (c.dur > 0) {
    if (c.loop) x = ((x % c.dur) + c.dur) % c.dur
    else x = Math.min(x, c.dur)
  }
  return Math.max(0, x)
}

/** The room's video as LeurCast knows it (browserMediaOf): position `positionMs` read at `at` (Date.now). */
export interface RoomVideo { assetId: number; playing: boolean; loop: boolean; positionMs: number; seekToken: number; at?: number }

/** Where the room's video is at `now`, from its last report. */
export function roomAt(m: RoomVideo, now: number): number {
  const age = m.at ? now - m.at : 0
  return m.positionMs / 1000 + (m.playing && age > 0 && age < 5000 ? age / 1000 : 0)
}

/** Right after a start or a seek the room's video is still finding its feet: the clock follows it closely for this long. */
export const SETTLE_MS = 3000
/** Difference to the room the clock follows while it settles (a jump in the first seconds is not heard as one). */
export const SETTLE_GAP = 0.25 // round 133: 0.15 before
/** Afterwards, drift to the room is let go up to this much (a jump mid-song is heard); see round 131. */
export const DRIFT_GAP = 5

/**
 * The stream's clock for the room's video. A new video, play, pause, a seek or loop on or off starts it again at the room's
 * position; while settling it follows the room's reports closely, afterwards only a drift over DRIFT_GAP moves it (at most every 10 s).
 * `update` returns the new clock when it changed, else null.
 */
export class RoomFollower {
  clock: VideoClock | null = null
  private sig = ''
  private since = 0
  private jumpedAt = 0
  update(m: RoomVideo | null, dur: number, now: number): VideoClock | null {
    if (!m) {
      if (!this.clock) return null
      this.clock = null; this.sig = ''
      return null
    }
    const sig = `${m.assetId}|${m.playing}|${m.loop}|${m.seekToken}`
    const want = roomAt(m, now)
    const c = this.clock
    const fresh = (): VideoClock => {
      this.clock = { id: m.assetId, p: want, w: now, on: m.playing, loop: m.loop, dur: dur > 0 ? dur : c?.id === m.assetId ? c.dur : 0 }
      return this.clock
    }
    if (!c || sig !== this.sig) {
      this.sig = sig; this.since = now
      return fresh()
    }
    if (dur > 0 && c.dur !== dur) c.dur = dur
    if (!m.playing) return null
    let d = clockAt(c, now) - want
    if (c.loop && c.dur > 0) { if (d > c.dur / 2) d -= c.dur; else if (d < -c.dur / 2) d += c.dur }
    if (now - this.since < SETTLE_MS ? Math.abs(d) > SETTLE_GAP : Math.abs(d) > DRIFT_GAP && now - this.jumpedAt > 10_000) {
      this.jumpedAt = now
      return fresh()
    }
    return null
  }
}

export const VS_RATE = 48000
/** A jump in the clock smaller than this is evened out by playing the sound up to 0.5% faster or slower; larger ones jump. */
const SLEW_SEC = 0.08
const MAX_SLEW = 0.005
const FADE = 240 // 5 ms fades where the sound stops, starts or jumps

/**
 * The video's decoded sound (48 kHz stereo, from `start` seconds of the file) and where it is read. `read` adds the sound for
 * `n` stream frames to `out`, frame i belonging to the video moment `posAt(i)` (seconds, or null: no video sound then).
 */
export class VideoSoundReader {
  private buf = new Float32Array(VS_RATE * 2 * 8)
  private frames = 0 // decoded frames kept, starting at bufStart
  bufStart = 0 // seconds of the file at buf[0]
  ended = false // the decoder reached the end of the file
  private rp = -1 // where the sound was read last (seconds of the file; -1 = not playing)
  private gain = 0 // fade state 0..1
  private lastL = 0
  private lastR = 0
  /** Times the sound was wanted but not decoded yet (for the log). */
  starved = 0

  /** The decoder starts again at `sec` (after a seek, a new video or a jump): what was kept is forgotten. */
  restart(sec: number): void { this.frames = 0; this.bufStart = sec; this.ended = false }
  /** Decoded sound from the decoder, interleaved stereo. */
  push(s: Float32Array): void {
    const n = s.length >> 1
    if ((this.frames + n) * 2 > this.buf.length) {
      const b = new Float32Array(Math.max(this.buf.length * 2, (this.frames + n) * 2)); b.set(this.buf.subarray(0, this.frames * 2)); this.buf = b
    }
    this.buf.set(s.subarray(0, n * 2), this.frames * 2)
    this.frames += n
  }
  /** Forgets what lies more than `keep` seconds before `sec` (memory stays small during a long video). */
  trim(sec: number, keep = 2): void {
    const drop = Math.floor((sec - keep - this.bufStart) * VS_RATE)
    if (drop < VS_RATE * 4 || drop >= this.frames) return
    this.buf.copyWithin(0, drop * 2, this.frames * 2); this.frames -= drop; this.bufStart += drop / VS_RATE
  }
  /** Seconds of the file decoded and kept: [bufStart, bufEnd). */
  get bufEnd(): number { return this.bufStart + this.frames / VS_RATE }
  /** Where the sound is being read (seconds of the file), or -1. */
  get position(): number { return this.rp }

  /** True when `sec` cannot be read from what is (or soon will be) decoded: the decoder should start again there. */
  needsRestart(sec: number): boolean {
    return sec < this.bufStart - 0.02 || (sec > this.bufEnd + 1.5 && !this.ended) || (this.ended && sec > this.bufEnd + 0.05 && this.frames === 0)
  }

  private sample(sec: number): [number, number] | null {
    const x = (sec - this.bufStart) * VS_RATE
    const i = Math.floor(x)
    if (i < 0 || i + 1 >= this.frames) return null
    const f = x - i, a = i * 2, b = a + 2
    return [this.buf[a] + (this.buf[b] - this.buf[a]) * f, this.buf[a + 1] + (this.buf[b + 1] - this.buf[a + 1]) * f]
  }

  read(out: Float32Array, n: number, posAt: (i: number) => number | null, gain: number): void {
    const step = 1 / VS_RATE
    for (let i = 0; i < n; i++) {
      const want = posAt(i)
      let L = 0, R = 0
      if (want === null) {
        // No video sound: fade out what was playing.
        if (this.gain > 0) { this.gain = Math.max(0, this.gain - 1 / FADE); L = this.lastL * this.gain; R = this.lastR * this.gain }
        this.rp = -1
      } else {
        if (this.rp < 0 || Math.abs(want - this.rp) > SLEW_SEC) {
          // Start, or a real jump: read from the new place, fading in (a jump fades the old sound out first).
          if (this.rp >= 0 && this.gain > 0) { this.gain = Math.max(0, this.gain - 1 / FADE); out[2 * i] += this.lastL * this.gain * gain; out[2 * i + 1] += this.lastR * this.gain * gain; this.rp += step; continue }
          this.rp = want
        } else {
          // Small differences (the clock was lined up again by a few ms): even them out by reading a touch faster or slower.
          const k = Math.max(-MAX_SLEW, Math.min(MAX_SLEW, (want - this.rp) * 0.5))
          this.rp += step * k
        }
        const s = this.sample(this.rp)
        if (s) {
          if (this.gain < 1) this.gain = Math.min(1, this.gain + 1 / FADE)
          this.lastL = s[0]; this.lastR = s[1]
          L = s[0] * this.gain; R = s[1] * this.gain
        } else {
          if (!this.ended || this.rp < this.bufEnd) this.starved++
          if (this.gain > 0) { this.gain = Math.max(0, this.gain - 1 / FADE); L = this.lastL * this.gain; R = this.lastR * this.gain }
        }
        this.rp += step
      }
      out[2 * i] += L * gain; out[2 * i + 1] += R * gain
    }
  }
}

/** A clock (or null) checked field by field, for passing between processes and into the stream page. */
export function cleanClock(x: unknown): VideoClock | null {
  if (!x || typeof x !== 'object') return null
  const o = x as Record<string, unknown>
  const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
  const id = num(o.id), p = num(o.p), w = num(o.w), dur = num(o.dur)
  if (id === null || p === null || w === null || dur === null) return null
  return { id: Math.round(id), p: Math.max(0, p), w, on: o.on === true, loop: o.loop === true, dur: Math.max(0, dur) }
}

/** The line the stream page runs to take a new clock (only numbers and booleans reach it). */
export const clockScript = (c: VideoClock | null): string => `window.__lcVideoClock&&window.__lcVideoClock(${JSON.stringify(cleanClock(c))})`
