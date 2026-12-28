/** Round 207 (Q206-05): do a slide's words stay on the audience screen? The measuring itself is in the operator window (TextFit.tsx). */
import type { Slide, SlideElement } from './types'

export interface Rect { left: number; top: number; right: number; bottom: number }
/** What decides how the words of a slide are drawn. */
export type WordsOf = Pick<Slide, 'text'> & Partial<Pick<Slide, 'format' | 'elements' | 'alt'>>

/**
 * The text boxes worth measuring. A box that itself reaches past the edge was put there on purpose (a word sliding in, a large
 * letter as decoration), and a turned or curved one has no straight lines to measure.
 */
export const measuredBoxes = (elements: readonly SlideElement[]): SlideElement[] => elements.filter((e) =>
  e.kind === 'text' && !e.hidden && e.text.trim() !== '' && !e.fx?.rotate && !e.fx?.curve && e.x >= -0.5 && e.y >= -0.5 && e.x + e.w <= 100.5 && e.y + e.h <= 100.5)

/** The same words, look and boxes give the same key, so each is measured once. Empty: nothing to measure. */
export function fitKey(s: WordsOf): string {
  if (s.elements) {
    const boxes = measuredBoxes(s.elements)
    return boxes.length ? JSON.stringify([s.format, boxes.map((e) => [e.x, e.y, e.w, e.h, e.text, e.format, e.fx])]) : ''
  }
  return s.text.trim() || s.alt?.trim() ? JSON.stringify([s.format, s.text, s.alt]) : ''
}

/**
 * Is part of a line of words outside the box? A line's rectangle has empty room above and below the letters, so a sixth of its
 * height may stick out before letters are really cut off.
 */
export function leaves(lines: readonly Rect[], box: Rect): boolean {
  return lines.some((r) => {
    if (r.right - r.left < 1 || r.bottom - r.top < 1) return false
    const room = (r.bottom - r.top) / 6
    return r.left < box.left - room || r.right > box.right + room || r.top < box.top - room || r.bottom > box.bottom + room
  })
}

/** Round 225: `size` when it fits, otherwise the largest whole size below it that does (`least` when none does). */
export function largestFit(size: number, fits: (px: number) => boolean, least = 8): number {
  if (size <= least || fits(size)) return size
  let lo = least, hi = size
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (fits(mid)) lo = mid; else hi = mid }
  return lo
}
