/**
 * Round 180: cutting a person out of a picture. The model (src/main/cutOut.ts) says roughly where the person is, on a small copy of the
 * picture; its edge is soft and misses hair. Here that edge is moved onto the picture's own: within a small window the mask is made a
 * plain sum of the red, green and blue around it (a guided filter, He, Sun and Tang 2010), worked out on the small copy and then applied to
 * the full-size picture, so the cut follows the picture's own lines at its own sharpness.
 */
export const CUT_SIDE = 960 // longest side of the small copy

const blur = (src: Float32Array, w: number, h: number, r: number): Float32Array<ArrayBuffer> => {
  const mid = new Float32Array(w * h), out = new Float32Array(w * h), k = 2 * r + 1
  for (let y = 0; y < h; y++) {
    const o = y * w
    let s = src[o] * (r + 1)
    for (let x = 0; x < r; x++) s += src[o + Math.min(w - 1, x)]
    for (let x = 0; x < w; x++) { s += src[o + Math.min(w - 1, x + r)] - (x > 0 ? src[o + Math.max(0, x - r - 1)] : src[o]); mid[o + x] = s / k }
  }
  const sum = new Float64Array(w)
  for (let x = 0; x < w; x++) { sum[x] = mid[x] * (r + 1); for (let y = 0; y < r; y++) sum[x] += mid[Math.min(h - 1, y) * w + x] }
  for (let y = 0; y < h; y++) {
    const add = Math.min(h - 1, y + r) * w, sub = Math.max(0, y - r - 1) * w
    for (let x = 0; x < w; x++) { sum[x] += mid[add + x] - mid[sub + x]; out[y * w + x] = sum[x] / k }
  }
  return out
}

/** How the mask follows the colours around each point of the small copy: red, green, blue and a constant. `mask`: 0 to 255. */
export function edgesOf(rgba: Uint8ClampedArray, w: number, h: number, mask: Uint8Array): [Float32Array, Float32Array, Float32Array, Float32Array] {
  const n = w * h, r = Math.max(2, Math.round(Math.max(w, h) / 60)), soft = 1e-4
  const plane = (f: (i: number) => number): Float32Array => { const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = f(i); return blur(a, w, h, r) }
  const c = (i: number, k: number): number => rgba[i * 4 + k] / 255, m = (i: number): number => mask[i] / 255
  const R = plane((i) => c(i, 0)), G = plane((i) => c(i, 1)), B = plane((i) => c(i, 2)), P = plane(m)
  const rr = plane((i) => c(i, 0) ** 2), rg = plane((i) => c(i, 0) * c(i, 1)), rb = plane((i) => c(i, 0) * c(i, 2))
  const gg = plane((i) => c(i, 1) ** 2), gb = plane((i) => c(i, 1) * c(i, 2)), bb = plane((i) => c(i, 2) ** 2)
  const rp = plane((i) => c(i, 0) * m(i)), gp = plane((i) => c(i, 1) * m(i)), bp = plane((i) => c(i, 2) * m(i))
  const a = new Float32Array(n), b = new Float32Array(n), d = new Float32Array(n), e = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const s00 = rr[i] - R[i] * R[i] + soft, s01 = rg[i] - R[i] * G[i], s02 = rb[i] - R[i] * B[i]
    const s11 = gg[i] - G[i] * G[i] + soft, s12 = gb[i] - G[i] * B[i], s22 = bb[i] - B[i] * B[i] + soft
    const v0 = rp[i] - R[i] * P[i], v1 = gp[i] - G[i] * P[i], v2 = bp[i] - B[i] * P[i]
    const c00 = s11 * s22 - s12 * s12, c01 = s02 * s12 - s01 * s22, c02 = s01 * s12 - s02 * s11, det = s00 * c00 + s01 * c01 + s02 * c02
    if (det > 1e-15) {
      a[i] = (c00 * v0 + c01 * v1 + c02 * v2) / det
      b[i] = (c01 * v0 + (s00 * s22 - s02 * s02) * v1 + (s01 * s02 - s00 * s12) * v2) / det
      d[i] = (c02 * v0 + (s01 * s02 - s00 * s12) * v1 + (s00 * s11 - s01 * s01) * v2) / det
    }
    e[i] = P[i] - a[i] * R[i] - b[i] * G[i] - d[i] * B[i]
  }
  return [blur(a, w, h, r), blur(b, w, h, r), blur(d, w, h, r), blur(e, w, h, r)]
}

/** Makes everything but the person see-through, in place. Gives the share of the picture that stays (0 when there is no person). */
export function cutPerson(full: Uint8ClampedArray, W: number, H: number, small: Uint8ClampedArray, w: number, h: number, mask: Uint8Array): number {
  let found = 0
  for (let i = 0; i < mask.length; i++) if (mask[i] > 127) found++
  if (found / (w * h) < 0.004) return 0
  const [a, b, d, e] = edgesOf(small, w, h, mask)
  let kept = 0
  for (let y = 0; y < H; y++) {
    const fy = Math.min(h - 1, Math.max(0, ((y + 0.5) * h) / H - 0.5)), y0 = Math.floor(fy), y1 = Math.min(h - 1, y0 + 1), ty = fy - y0
    for (let x = 0; x < W; x++) {
      const fx = Math.min(w - 1, Math.max(0, ((x + 0.5) * w) / W - 0.5)), x0 = Math.floor(fx), x1 = Math.min(w - 1, x0 + 1), tx = fx - x0
      const p = y0 * w + x0, q = y0 * w + x1, r = y1 * w + x0, s = y1 * w + x1
      const k0 = (1 - tx) * (1 - ty), k1 = tx * (1 - ty), k2 = (1 - tx) * ty, k3 = tx * ty, i = (y * W + x) * 4
      const at = (v: Float32Array): number => v[p] * k0 + v[q] * k1 + v[r] * k2 + v[s] * k3
      const v = (at(a) * full[i] + at(b) * full[i + 1] + at(d) * full[i + 2]) / 255 + at(e)
      const alpha = Math.min(1, Math.max(0, (v - 0.15) / 0.7)) // a faint rest of the room goes, the person is whole
      full[i + 3] = Math.round(full[i + 3] * alpha)
      kept += alpha
    }
  }
  return kept / (W * H)
}
