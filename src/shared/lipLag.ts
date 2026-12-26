/**
 * Round 178: how far the lips and the voice in a video file are apart. The lips are followed by a face tracker (main/lipCheck.ts): how
 * open the mouth is, 25 times a second. The voice's loudness in the sounds the mouth's shape makes (1-3 kHz, and less so 0.4-1 kHz) goes
 * up and down with it. The two are compared at every shift from -0.6 to +0.6 s; the shift where they agree best is the answer.
 *
 * One sentence is not enough: single clips of 5-20 s gave wrong answers in tests with real talking faces. Over a minute or more the
 * right shift stands out (two sets of real clips in sync: 0 and +20 ms). So an answer is only given when there was enough of a face
 * to see, the best shift stands clear of every other, and both halves of the material agree with it (see verdict).
 */
export const LIP_FPS = 25
export const MAX_SHIFT = 60 // in steps of 10 ms
export const AUDIO_RATE = 16000
/** One picture: gap between the lips, jaw open, whole mouth's height (each relative to the face); null without a face. */
export type Lips = readonly [number, number, number] | null
const N = 512, HOP = 160

function power(x: Float32Array, at: number, win: Float64Array, re: Float64Array, im: Float64Array): void {
  for (let i = 0; i < N; i++) { const j = at - N / 2 + i; re[i] = j >= 0 && j < x.length ? x[j] * win[i] : 0; im[i] = 0 }
  for (let i = 1, j = 0; i < N; i++) { let b = N >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { const t = re[i]; re[i] = re[j]; re[j] = t } }
  for (let len = 2; len <= N; len <<= 1) {
    const a = (-2 * Math.PI) / len, h = len >> 1
    for (let k = 0; k < h; k++) {
      const c = Math.cos(a * k), s = Math.sin(a * k)
      for (let i = k; i < N; i += len) { const r = re[i + h] * c - im[i + h] * s, m = re[i + h] * s + im[i + h] * c; re[i + h] = re[i] - r; im[i + h] = im[i] - m; re[i] += r; im[i] += m }
    }
  }
}
const hann = (n: number): number[] => { const k = Array.from({ length: n }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 1)) / (n + 1))); const s = k.reduce((a, b) => a + b, 0); return k.map((v) => v / s) }
function smooth(x: number[], k: number[]): number[] {
  const h = k.length >> 1, last = x.length - 1
  return x.map((_, i) => { let s = 0; for (let j = 0; j < k.length; j++) s += k[j] * x[Math.max(0, Math.min(last, i + j - h))]; return s })
}
/** Without the slow changes (a face turning, someone speaking up). */
const detrend = (x: number[], n: number): number[] => { const s = smooth(x, hann(n)); return x.map((v, i) => v - s[i]) }
const spread = (x: number[]): number => { const m = x.reduce((a, b) => a + b, 0) / x.length; return Math.sqrt(x.reduce((a, b) => a + (b - m) ** 2, 0) / x.length) }

/** The voice, 100 times a second: [1-3 kHz, 0.4-1 kHz], log loudness without its slow changes. */
export function voice(pcm: Float32Array): [number[], number[]] {
  const n = Math.floor(pcm.length / HOP), win = new Float64Array(N), re = new Float64Array(N), im = new Float64Array(N)
  for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1))
  const hz = AUDIO_RATE / N, mid: number[] = [], low: number[] = []
  let all = 0
  for (let t = 0; t < n; t++) {
    power(pcm, t * HOP, win, re, im)
    let a = 0, b = 0
    for (let k = 0; k <= N / 2; k++) { const p = re[k] * re[k] + im[k] * im[k], f = k * hz; all += p; if (f >= 1000 && f < 3000) a += p; else if (f >= 400 && f < 1000) b += p }
    mid.push(a); low.push(b)
  }
  const floor = 1e-3 * all / Math.max(1, n) + 1e-12, flat = new Array(7).fill(1 / 7) as number[]
  const f = (x: number[]): number[] => detrend(smooth(x.map((v) => Math.log(v + floor)), flat), 151)
  return [f(mid), f(low)]
}

/** How well each shift fits (index 0: the sound 0.6 s earlier), summed; and how many pictures had a face. */
export interface Fit { score: number[]; faces: number }
const RUN = 38, PIECE = 125
/** One stretch of the file (its pictures and its sound begin at the same moment), in pieces of 5 s. */
export function fit(lips: readonly Lips[], pcm: Float32Array): Fit[] {
  const v = voice(pcm), sd = v.map(spread)
  if (!(sd[0] > 0.05)) return [] // silence
  const out: Fit[] = []
  for (let from = 0; from < lips.length; from += PIECE) {
    const f: Fit = { score: new Array(2 * MAX_SHIFT + 1).fill(0) as number[], faces: 0 }
    const end = Math.min(lips.length, from + PIECE)
    for (let a = from; a < end; a++) {
      if (!lips[a]) continue
      let b = a
      while (b < end && lips[b]) b++
      if (b - a >= RUN) {
        for (let w = 0; w < 3; w++) {
          let m = detrend(lips.slice(a, b).map((x) => x![w]), 39)
          const s = spread(m) + 1e-9
          m = m.map((x) => Math.max(-3, Math.min(3, x / s)))
          v.forEach((e, k) => {
            const weight = (k === 0 ? 1 : 0.5) / (sd[k] || 1)
            for (let j = 0; j <= 2 * MAX_SHIFT; j++) {
              let sum = 0, n = 0, dot = 0, ms = 0
              for (let i = 0; i < m.length; i++) { const q = (a + i) * 4 + 2 + j - MAX_SHIFT; if (q >= 0 && q < e.length) { sum += e[q]; n++; dot += m[i] * e[q]; ms += m[i] } }
              if (n) f.score[j] += weight * (dot - ms * (sum / n))
            }
          })
        }
        f.faces += b - a
      }
      a = b
    }
    if (f.faces >= 60) out.push(f)
  }
  return out
}

export type LipVerdict =
  | { found: true; /** + the sound comes after the lips (the picture is ahead). */ ms: number; sure: boolean; faceSec: number }
  | { found: false; why: 'no-face' | 'too-little' | 'unclear'; faceSec: number }
/**
 * Measured on 16 real clips in sync, mixed at random 600 times: with 90 s or more of a speaking face the rule was never wrong and mostly
 * within 30 ms ("sure"); with 40-90 s about 1 in 50 answers was wrong ("likely"); with less it is not used.
 */
export function verdict(fits: readonly Fit[]): LipVerdict {
  const faces = fits.reduce((a, f) => a + f.faces, 0), faceSec = Math.round(faces / LIP_FPS)
  if (faces === 0) return { found: false, why: 'no-face', faceSec }
  if (faceSec < 40) return { found: false, why: 'too-little', faceSec }
  const half: number[][] = [0, 1].map((h) => new Array(2 * MAX_SHIFT + 1).fill(0).map((_, j) => fits.reduce((a, f, i) => a + (i % 2 === h ? f.score[j] : 0), 0)))
  const all = half[0].map((v, i) => v + half[1][i])
  const best = all.indexOf(Math.max(...all)), sd = spread(all)
  const others = all.filter((_, i) => Math.abs(i - best) >= 15)
  const clear = (all[best] - Math.max(...others)) / (sd || 1)
  const agrees = half.every((h) => Math.max(...h.slice(Math.max(0, best - 8), best + 9)) >= Math.max(...h) - 0.35 * spread(h))
  if (clear < 1.2 || !agrees || best < 3 || best > 2 * MAX_SHIFT - 3) return { found: false, why: 'unclear', faceSec }
  return { found: true, ms: (best - MAX_SHIFT) * 10, sure: faceSec >= 90, faceSec }
}
/** People do not notice the sound up to 45 ms early or 125 ms late (ITU-R BT.1359); the check itself is good to about 30 ms. */
export const IN_SYNC_MS = 40

/**
 * The corrected copy: nothing is encoded again (-c copy), so the quality stays; only the times of the picture or of the sound move, always
 * later (a file cannot begin before 0). `ms` as in LipVerdict.
 */
export function shiftArgs(input: string, output: string, ms: number): string[] {
  const d = (Math.abs(ms) / 1000).toFixed(3), later = ['-itsoffset', d, '-i', input], plain = ['-i', input]
  // The sound is late: the picture goes later. The sound is early: the sound does.
  const pic = ms > 0
  return ['-hide_banner', '-loglevel', 'error', '-nostdin', '-n', ...(pic ? later : plain), ...(pic ? plain : later), '-map', '0:v:0', '-map', '1:a', '-c', 'copy', '-map_metadata', '0', ...(/\.(mp4|m4v|mov)$/i.test(output) ? ['-movflags', '+faststart'] : []), output]
}
export const shiftedName = (file: string, n: number): string => file.replace(/(\.[^.\\/]+)$/, ` (lip sync${n > 1 ? ` ${n}` : ''})$1`)
