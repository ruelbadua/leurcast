/**
 * Round 190: several Bible versions on one slide, side by side or stacked, at the largest size at which all of them fit. The size is
 * worked out here (no browser needed, a service is also read in the main process), so the widths are on the generous side: words must
 * never run out of their box, whatever font the slide uses.
 */
import type { TextFormat } from './types'

export interface Box { x: number; y: number; w: number; h: number }
/** Room for the versions on a slide that compares them: small margins, and one line for the reference when it is shown. */
export const COMPARE_AREA = { x: 3.5, y: 4, w: 93, h: 92, ref: 7 }
export const MAX_VERSIONS = 4
const GAP = { side: 3, stacked: 3 }
/** Above this a very short verse would only shout. */
const LARGEST = 320, SMALLEST = 20

/** Widths of bold letters in a plain sans font, in hundredths of the font size; other fonts are allowed for by `widthFactor`. */
const NARROW = 'iIjl.,:;\'’‘!|', SLIM = 'ftr()[]-–/"“” ', WIDE = 'mwMW—@%'
function charWidth(ch: string): number {
  if (ch === ' ') return 29
  if (NARROW.includes(ch)) return 32
  if (SLIM.includes(ch)) return 43
  if (WIDE.includes(ch)) return 95
  const c = ch.codePointAt(0) as number
  if ((c >= 0x1100 && c <= 0x11ff) || (c >= 0x2e80 && c <= 0xd7ff) || (c >= 0xf900 && c <= 0xfaff) || (c >= 0xff00 && c <= 0xffef) || c > 0x1f000) return 104 // Chinese, Japanese, Korean, emoji
  if (c >= 0x0300 && c <= 0x036f) return 0 // accents drawn over a letter
  return ch !== ch.toLowerCase() ? 73 : 61
}
function widthFactor(f: TextFormat): number {
  const name = f.fontFamily.toLowerCase()
  const face = /verdana|impact|arial black|bookman|courier|consolas|mono/.test(name) ? 1.18 : /narrow|condensed/.test(name) ? 0.9 : 1.02
  return face
}
const textWidth = (s: string): number => { let n = 0; for (const ch of s) n += charWidth(ch); return n / 100 }

/** How many lines `text` takes in a line `width` times the font size long. A word that is wider than a line gives Infinity (never cut), except where every letter may start a line. */
export function lineCount(text: string, width: number, spacing = 0): number {
  let lines = 0
  for (const para of text.split('\n')) {
    let used = 0
    lines++
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const each = /[\u2e80-\ud7ff\uf900-\ufaff]/.test(word) ? [...word] : [word]
      each.forEach((piece, i) => {
        const w = textWidth(piece) + spacing * [...piece].length, space = used > 0 && i === 0 ? 0.29 + spacing : 0
        if (w > width) lines = Infinity
        if (used > 0 && used + space + w > width) { lines++; used = w } else used += space + w
      })
    }
  }
  return lines
}

/** `need`: how tall each text really is, in percent of the slide. */
export interface Fitted { scale: number; boxes: Box[]; need: number[] }
/**
 * The boxes for `texts` in `area` (percent of the slide) and the one text size (percent) for all of them. Side by side: equal columns.
 * Stacked: each version gets the height its own words need, so a longer one does not make the others small.
 * `rel`: a text's size next to the others (a reference is smaller than its verse); `most` and `least` bound the size.
 */
export function fitVersions(texts: string[], area: Box, layout: 'side' | 'stacked', f: TextFormat, aspect = 16 / 9, labels = 0, o: { rel?: number[]; most?: number; least?: number; gap?: number } = {}): Fitted {
  const n = texts.length, h = 1000, w = h * aspect
  const words = f.caps === 'upper' ? texts.map((t) => t.toUpperCase()) : texts
  const pad = f.boxColor ? 2 * (f.boxPad ?? 0) / 100 : 0
  const spacing = Math.max(0, (f.letterSpacing ?? 0) / 100), wide = widthFactor(f)
  const side = layout === 'side', gap = o.gap ?? (side ? GAP.side : GAP.stacked)
  const boxW = side ? (area.w - gap * (n - 1)) / n : area.w
  const room = side ? area.h - labels : area.h - gap * (n - 1) - labels * n
  // The height each version needs at a scale, in percent of the slide.
  const needs = (scale: number): number[] => {
    return words.map((t, i) => {
      const px = (h / 13) * scale * (o.rel?.[i] ?? 1) / 100, line = (w * boxW) / 100 / px / wide - pad
      return ((lineCount(t, line, spacing) * f.lineHeight + pad) * px * 100) / h
    })
  }
  const fits = (scale: number): boolean => { const need = needs(scale); return (side ? Math.max(...need) : need.reduce((a, b) => a + b, 0)) <= room * 0.98 }
  const most = o.most ?? LARGEST
  let lo = Math.min(o.least ?? SMALLEST, most), hi = most
  if (fits(hi)) lo = hi
  else while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (fits(mid)) lo = mid; else hi = mid }
  const need = needs(lo).map((v) => (Number.isFinite(v) ? v : room / n))
  if (side) return { scale: lo, need, boxes: texts.map((_, i) => ({ x: area.x + i * (boxW + gap), y: area.y + labels, w: boxW, h: area.h - labels })) }
  const total = need.reduce((a, b) => a + b, 0) || 1
  let y = area.y
  const boxes = need.map((v): Box => { const height = v * (room / total), b = { x: area.x, y: y + labels, w: area.w, h: height }; y += labels + height + gap; return b })
  return { scale: lo, boxes, need }
}
