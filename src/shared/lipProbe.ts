/**
 * Round 135: lip sync measured on the stream itself.
 *
 * Rounds 131-134 lined the video's picture up with its sound from what each part of LeurCast reported, and on this test machine the
 * result was right (picture within 0.00-0.05 s of its sound). On the user's PC the stream's picture stayed steadily ahead
 * of its sound (0.19-0.40 s, measured again with the picture decoded frame by frame; see the README) while every report said all was in step: something on that PC (the graphics-card encoder, the browser's video drawing
 * there, or another part) shifts the picture by an amount none of the reports can see. So LeurCast now does what was done here by
 * hand with the user's recordings: it decodes a few seconds of the stream it is sending, finds which moment of the video file the
 * picture shows and which moment the sound plays (both on the stream's own timeline), and moves the video's sound by the difference.
 *
 * The picture: small grey copies (64x36) of the stream's and the file's frames, compared by correlation; only frames of the file that
 * move, and that match one place clearly, count. The sound: findInFile (round 131).
 */
import { SYNC_RATE, findInFileSteps, runSteps, type Steps } from './avSync'

export const PROBE_W = 64
export const PROBE_H = 36
const PX = PROBE_W * PROBE_H

/** Frames made comparable: each with its mean taken away and scaled to length 1 (so brightness and contrast do not matter). */
export interface ProbeFrames { pts: number[]; px: Float32Array[] }
export function probeFrames(gray: Uint8Array, pts: number[]): ProbeFrames { return runSteps(probeFramesSteps(gray, pts)) }
/** Round 200: a few frames between pauses; preparing all of them at once was the longest step of a check on a slow computer. */
function* probeFramesSteps(gray: Uint8Array, pts: number[]): Steps<ProbeFrames> {
  const n = Math.min(pts.length, Math.floor(gray.length / PX))
  const px: Float32Array[] = []
  for (let k = 0; k < n; k++) {
    if (k % 16 === 15) yield
    const f = new Float32Array(PX)
    let m = 0
    for (let i = 0; i < PX; i++) { f[i] = gray[k * PX + i]; m += f[i] }
    m /= PX
    let e = 0
    for (let i = 0; i < PX; i++) { f[i] -= m; e += f[i] * f[i] }
    const s = e > 1e-6 ? 1 / Math.sqrt(e) : 0
    for (let i = 0; i < PX; i++) f[i] *= s
    px.push(f)
  }
  return { pts: pts.slice(0, n), px }
}

function dot(a: Float32Array, b: Float32Array): number { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s }

/** The `pts_time:` values ffmpeg's showinfo / ashowinfo wrote, in order. */
export function showinfoTimes(stderr: string): number[] {
  const r: number[] = []
  const re = /pts_time:\s*(-?[\d.]+)/g
  let m: RegExpExecArray | null
  while ((m = re.exec(stderr))) { const v = Number(m[1]); if (Number.isFinite(v)) r.push(v) }
  return r
}

/**
 * Where the stream's picture is against the file: the middle of (stream time - file time) over the file's frames that were found
 * clearly in the stream. Null when too few were (a still picture, the video not on screen, or not filling enough of it).
 */
export function pictureOffset(out: ProbeFrames, ref: ProbeFrames): { off: number; n: number; spread: number } | null {
  return runSteps(pictureOffsetSteps(out, ref))
}
function* pictureOffsetSteps(out: ProbeFrames, ref: ProbeFrames): Steps<{ off: number; n: number; spread: number } | null> {
  const d: number[] = []
  for (let i = 2; i < ref.px.length - 2; i++) {
    yield // Round 148: one frame of the file (about 0.5 ms) between pauses
    const r = ref.px[i]
    if (dot(r, ref.px[i - 2]) > 0.995 && dot(r, ref.px[i + 2]) > 0.995) continue // not moving: it would match anywhere
    let best = -2, bj = -1
    const c = out.px.map((o) => dot(o, r))
    for (let j = 0; j < c.length; j++) if (c[j] > best) { best = c[j]; bj = j }
    if (bj < 0 || best < 0.9) continue
    let other = -2
    for (let j = 0; j < c.length; j++) if (Math.abs(out.pts[j] - out.pts[bj]) > 0.25 && c[j] > other) other = c[j]
    if (other > best - 0.01) continue // found in more than one place
    d.push(out.pts[bj] - ref.pts[i])
  }
  // The file's window is wider than the stream that was kept, so pictures from outside it match a look-alike somewhere: those are
  // scattered, the right ones agree within a frame or so. The largest such group is taken, when it stands out clearly.
  const near = (x: number, w: number) => d.filter((y) => Math.abs(y - x) <= w)
  let at = 0, most = 0
  for (const x of d) { const n = near(x, 0.02).length; if (n > most) { most = n; at = x } }
  let elsewhere = 0
  for (const x of d) if (Math.abs(x - at) > 0.1) elsewhere = Math.max(elsewhere, near(x, 0.02).length)
  if (most < 12 || most < 3 * elsewhere) return null
  const g = near(at, 0.02).sort((a, b) => a - b)
  const q = (p: number) => g[Math.min(g.length - 1, Math.floor(p * g.length))]
  return { off: q(0.5), n: g.length, spread: q(0.75) - q(0.25) }
}

/**
 * Where the stream's sound is against the file: the middle of (stream time - file time) over 2 s pieces of the stream's sound found
 * clearly in the file (a piece with the microphone or a limiter peak over it matches less well and is left out).
 */
export function soundOffset(out: Float32Array, outStart: number, ref: Float32Array, refStart: number): { off: number; score: number } | null {
  return runSteps(soundOffsetSteps(out, outStart, ref, refStart))
}
function* soundOffsetSteps(out: Float32Array, outStart: number, ref: Float32Array, refStart: number): Steps<{ off: number; score: number } | null> {
  const len = 2 * SYNC_RATE, d: number[] = [], sc: number[] = []
  for (let a = 0; a + len <= out.length; a += SYNC_RATE / 2) {
    const r = yield* findInFileSteps(ref, refStart, out.subarray(a, a + len))
    if (r && r.score >= 0.6) { d.push(outStart + a / SYNC_RATE - r.mediaSec); sc.push(r.score) }
  }
  if (d.length < 2) return null
  d.sort((x, y) => x - y)
  const mid = d[d.length >> 1]
  const near = d.filter((x) => Math.abs(x - mid) < 0.02)
  if (near.length < Math.max(2, d.length / 2)) return null
  return { off: mid, score: sc.reduce((x, y) => x + y, 0) / sc.length }
}

/**
 * How far the stream's picture is ahead of its sound (seconds; negative: behind), from the decoded stream and the decoded file. Both
 * are on the stream's own timeline, so nothing LeurCast assumed about any part of the way enters it.
 */
type LeadInput = {
  outGray: Uint8Array; outPts: number[]; refGray: Uint8Array; refPts: number[]
  outSound: Float32Array; outSoundStart: number; refSound: Float32Array; refSoundStart: number
}
type Lead = { lead: number; pictures: number; soundScore: number } | { fail: string }
export function measureLead(o: LeadInput): Lead { return runSteps(measureLeadSteps(o)) }
/** Round 148: the same, as steps (see runSliced in avSync.ts): the main process runs it in slices of a few milliseconds. */
export function* measureLeadSteps(o: LeadInput): Steps<Lead> {
  const pic = yield* pictureOffsetSteps(yield* probeFramesSteps(o.outGray, o.outPts), yield* probeFramesSteps(o.refGray, o.refPts))
  if (!pic) return { fail: 'the picture could not be matched with the video file (a still picture, or the video not filling the screen)' }
  const snd = yield* soundOffsetSteps(o.outSound, o.outSoundStart, o.refSound, o.refSoundStart)
  if (!snd) return { fail: 'the sound could not be matched with the video file (too quiet, or too much other sound mixed in)' }
  return { lead: snd.off - pic.off, pictures: pic.n, soundScore: snd.score }
}

/**
 * The correction: two measurements in a row that agree (within 60 ms) and say more than 40 ms move the video's sound by their middle
 * value. Kept for as long as LeurCast runs, so the next stream starts in step. At most ±1.5 s (more is not believed).
 */
export const LIP_MAX_MS = 1500
export class LipFix {
  ms = 0
  private last: number | null = null
  /** A measured lead (s). Returns the change applied (ms), or 0. */
  add(leadSec: number): number {
    const prev = this.last
    this.last = leadSec
    if (prev === null || Math.abs(prev - leadSec) > 0.06) return 0
    const m = ((prev + leadSec) / 2) * 1000
    if (Math.abs(m) < 40) return 0
    const next = Math.max(-LIP_MAX_MS, Math.min(LIP_MAX_MS, this.ms + m))
    const ch = next - this.ms
    this.ms = next
    this.last = null
    return ch
  }
}

export { SYNC_RATE }
