/** Where a poster is looked for, in seconds: the first picture that is not one plain colour is taken; 0 is for a very short clip. */
export const POSTER_TIMES = [1, 3, 6, 12, 0] as const

/**
 * Round 208: whether a picture is one plain colour (a video that fades in from white or black). `rgba` four bytes a pixel, any order
 * of the colours. One pixel in a hundred may differ (a logo in a corner is still nothing to recognise a video by).
 */
export function isPlain(rgba: ArrayLike<number>): boolean {
  const n = Math.floor(rgba.length / 4), step = Math.max(1, Math.floor(n / 4000))
  const mean = [0, 0, 0]
  let seen = 0
  for (let i = 0; i < n; i += step) { for (let c = 0; c < 3; c++) mean[c] += rgba[i * 4 + c]; seen++ }
  if (!seen) return false
  for (let c = 0; c < 3; c++) mean[c] /= seen
  let off = 0
  for (let i = 0; i < n; i += step) if (Math.abs(rgba[i * 4] - mean[0]) > 12 || Math.abs(rgba[i * 4 + 1] - mean[1]) > 12 || Math.abs(rgba[i * 4 + 2] - mean[2]) > 12) off++
  return off / seen < 0.01
}
