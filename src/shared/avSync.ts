/**
 * Round 131: lip sync of a video in the stream, measured instead of assumed.
 *
 * User's recording against the original video: the picture was 1.0-1.1 s ahead of its sound for the whole song (and 0.4 s ahead
 * with the build before). The stream lines its picture up with its sound by how long the sound takes from the page's player to the
 * stream, and that time was a guess (20 ms for the page). On this Linux test machine it was about right; on the user's Windows PC
 * the sound took about a second longer (Chromium's audio path from a media element into Web Audio is buffered differently there,
 * and it grew with the larger audio buffer of round 130). No fixed number can be right everywhere, so it is measured: the sound
 * that really went to the stream is matched against the video file's own sound (decoded with ffmpeg), which says exactly which
 * moment of the video was heard; the page says which moment of the video its picture showed. The difference is how far the
 * picture is ahead, and the stream page holds its (muted) copy of the picture back by that much. It is measured again every few
 * seconds while a video with sound plays, so it follows any computer.
 */
export const SYNC_RATE = 8000 // the sound is compared at 8 kHz mono: plenty for timing to a fraction of a millisecond
const DECIM = 6 // 48 kHz to 8 kHz

/** The stream's sound as it went out, the last `seconds`, at 8 kHz mono, by its place on the sound's timeline. */
export class SoundHistory {
  private buf: Float32Array
  private end = 0 // 8 kHz samples written in all (the newest is at end - 1)
  private acc = 0
  private accN = 0
  constructor(seconds = 14) { this.buf = new Float32Array(SYNC_RATE * seconds) }
  /** Stereo frames at 48 kHz, interleaved float (as the pump sends them). `frame0` is the first frame's place (pump.sentFrames before). */
  push(stereo: Float32Array, frame0: number): void {
    const want = Math.floor(frame0 / DECIM)
    if (want > this.end + this.buf.length || want < this.end - 1) { this.end = want; this.acc = 0; this.accN = 0 } // a gap: start again
    const n = stereo.length >> 1
    for (let i = 0; i < n; i++) {
      this.acc += stereo[2 * i] + stereo[2 * i + 1]; this.accN += 2
      if (this.accN === DECIM * 2) { this.buf[this.end % this.buf.length] = this.acc / this.accN; this.end++; this.acc = 0; this.accN = 0 }
    }
  }
  /** `n` samples starting at 8 kHz sample `from`, or null when they are not all kept. */
  slice(from: number, n: number): Float32Array | null {
    if (from < 0 || from + n > this.end || from < this.end - this.buf.length) return null
    const out = new Float32Array(n)
    for (let i = 0; i < n; i++) out[i] = this.buf[(from + i) % this.buf.length]
    return out
  }
  get written(): number { return this.end }
}

function decimate(a: Float32Array, k: number): Float32Array {
  const n = Math.floor(a.length / k), o = new Float32Array(n)
  for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < k; j++) s += a[i * k + j]; o[i] = s / k }
  return o
}
/**
 * Round 148: the long searches are written as steps (generators) that pause every so often. runSteps runs them straight through;
 * runSliced (main process) gives way to other work every few milliseconds, so a lip sync check never holds up the program feed for
 * OBS and vMix (a check took about 1 s of LeurCast's main thread at once here, and the feed stopped for 0.8 s every 20 s).
 */
export type Steps<T> = Generator<void, T, void>
export function runSteps<T>(g: Steps<T>): T { for (;;) { const r = g.next(); if (r.done) return r.value } }
export async function runSliced<T>(g: Steps<T>, sliceMs = 6, pause: () => Promise<void> = () => new Promise((r) => setTimeout(r, 0)), now: () => number = () => performance.now()): Promise<T> {
  let t = now()
  for (;;) {
    const r = g.next()
    if (r.done) return r.value
    if (now() - t >= sliceMs) { await pause(); t = now() }
  }
}
/** Work between two pauses of a search: about this many multiplications. */
const STEP_WORK = 400_000
function* bestLagSteps(ref: Float32Array, seg: Float32Array, from: number, to: number): Steps<{ lag: number; score: number }> {
  let se = 0; for (let i = 0; i < seg.length; i++) se += seg[i] * seg[i]
  let best = -2, at = -1
  if (se <= 0) return { lag: -1, score: 0 }
  const every = Math.max(1, Math.floor(STEP_WORK / Math.max(1, seg.length)))
  let n = 0
  for (let l = Math.max(0, from); l <= Math.min(to, ref.length - seg.length); l++) {
    let d = 0, re = 0
    for (let i = 0; i < seg.length; i++) { const r = ref[l + i]; d += r * seg[i]; re += r * r }
    const c = re > 0 ? d / Math.sqrt(re * se) : 0
    if (c > best) { best = c; at = l }
    if (++n % every === 0) yield
  }
  return { lag: at, score: best }
}

/**
 * Where `seg` (the stream's sound, 8 kHz) is found in `ref` (the file's sound, 8 kHz, starting at refStartSec): the moment of the
 * file that was heard at seg's first sample, and how alike they are (1 = the same sound; the microphone or music mixed in lowers
 * it). First coarsely at 1 kHz, then exactly at 8 kHz.
 */
export function findInFile(ref: Float32Array, refStartSec: number, seg: Float32Array): { mediaSec: number; score: number } | null {
  return runSteps(findInFileSteps(ref, refStartSec, seg))
}
export function* findInFileSteps(ref: Float32Array, refStartSec: number, seg: Float32Array): Steps<{ mediaSec: number; score: number } | null> {
  if (seg.length < SYNC_RATE || ref.length < seg.length) return null
  let energy = 0; for (let i = 0; i < seg.length; i++) energy += seg[i] * seg[i]
  if (Math.sqrt(energy / seg.length) < 0.003) return null // silence: nothing to match
  const c = yield* bestLagSteps(decimate(ref, 8), decimate(seg, 8), 0, Math.floor(ref.length / 8))
  if (c.lag < 0) return null
  const f = yield* bestLagSteps(ref, seg, c.lag * 8 - 16, c.lag * 8 + 16)
  if (f.lag < 0) return null
  return { mediaSec: refStartSec + f.lag / SYNC_RATE, score: f.score }
}

/** What the stream page says about its picture: the wall-clock moment, the video's time shown then, its id and seek count. */
export interface PictureReport { w: number; p: number; id: number; k: number; e?: number }

/** A report line from the stream page: `LCSYNC {"w":…,"p":…,"id":…,"k":…}`; null when it is not one. */
export function parsePictureReport(line: string): PictureReport | null {
  if (!line.startsWith('LCSYNC ')) return null
  try {
    const o = JSON.parse(line.slice(7)) as Record<string, unknown>
    const w = Number(o.w), p = Number(o.p), id = Number(o.id), k = Number(o.k)
    if (![w, p, id, k].every(Number.isFinite) || p < 0 || id < 0) return null
    const e = Number(o.e)
    return Number.isFinite(e) ? { w, p, id, k, e } : { w, p, id, k }
  } catch { return null }
}

/** The picture's time at wall-clock `wallMs`, from the reports around it (null when a seek or another video lies between). */
export function pictureAt(reps: PictureReport[], wallMs: number): number | null {
  let best: PictureReport | null = null
  for (const r of reps) if (!best || Math.abs(r.w - wallMs) < Math.abs(best.w - wallMs)) best = r
  if (!best || Math.abs(best.w - wallMs) > 4000) return null
  // Every report within 6 s on the same video, without a seek, must agree with the picture playing at normal speed.
  for (const r of reps) {
    if (Math.abs(r.w - best.w) > 6000) continue
    if (r.id !== best.id || r.k !== best.k) return null
    if (Math.abs((r.p - best.p) - (r.w - best.w) / 1000) > 0.15) return null
  }
  return best.p + (wallMs - best.w) / 1000
}

/**
 * How far the picture is held back, from the measurements: three in a row that agree (within 80 ms) move it by their middle value,
 * when that is more than 45 ms (less is not seen, and chasing it would only make the picture hunt). Further than MAX_HOLD is not believed (a seek or a loop between the measurements).
 */
export const MAX_HOLD_SEC = 2.5
export class HoldBack {
  sec = 0
  private seen: number[] = []
  /** A new measurement of how far the picture is ahead of its sound (seconds); returns the new hold-back when it changed. */
  add(lead: number): number | null {
    if (!Number.isFinite(lead) || Math.abs(lead) > MAX_HOLD_SEC) { this.seen = []; return null }
    this.seen.push(lead)
    if (this.seen.length > 3) this.seen.shift()
    if (this.seen.length < 3) return null
    const s = [...this.seen].sort((a, b) => a - b)
    if (s[2] - s[0] > 0.08) return null
    const mid = s[1]
    this.seen = []
    if (Math.abs(mid) <= 0.045) return null
    const next = Math.max(0, Math.min(MAX_HOLD_SEC, this.sec + mid))
    if (Math.abs(next - this.sec) < 0.01) return null
    this.sec = next
    return next
  }
}
