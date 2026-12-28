import { maxBuildStep } from './animation'
import { parseRich, plainText, toMarkup, type RichRun } from './richText'
import type { PresSlide, SlideElement } from './types'

/** Round 222: work on several slides of a presentation at once, and one slide with too many words made into two. */

const copyOf = (s: PresSlide, newId: () => string): PresSlide => {
  const { hotkey: _key, ...rest } = s // one key puts one slide on screen
  return { ...rest, id: newId(), name: `${s.name.slice(0, 73)} (copy)`, elements: s.elements.map((e) => ({ ...e, id: newId() })) }
}

/** The picked slides once more, in their order, after the last one of them. */
export function duplicatePresSlides(slides: PresSlide[], ids: readonly string[], newId: () => string): { slides: PresSlide[]; added: string[] } {
  const set = new Set(ids), from = slides.filter((s) => set.has(s.id))
  if (!from.length) return { slides, added: [] }
  const copies = from.map((s) => copyOf(s, newId)), at = slides.indexOf(from[from.length - 1]) + 1
  return { slides: [...slides.slice(0, at), ...copies, ...slides.slice(at)], added: copies.map((s) => s.id) }
}

/** Without these slides, and the slide to open next: the one that follows the open one, else the last. */
export function deletePresSlides(slides: PresSlide[], ids: readonly string[], open: string | null): { slides: PresSlide[]; open: string | null } {
  const set = new Set(ids), left = slides.filter((s) => !set.has(s.id))
  if (open && !set.has(open) && left.some((s) => s.id === open)) return { slides: left, open }
  const i = slides.findIndex((s) => s.id === open)
  const next = (i >= 0 ? slides.slice(i + 1).find((s) => !set.has(s.id)) : undefined) ?? left[left.length - 1]
  return { slides: left, open: next?.id ?? null }
}

/** The text cut at a character of its plain words; the marks for bold, colour and so on are closed and opened again. */
function cutRich(runs: RichRun[], at: number): [string, string] {
  const a: RichRun[] = [], b: RichRun[] = []
  let n = 0
  for (const r of runs) {
    const k = Math.min(r.text.length, Math.max(0, at - n))
    if (k > 0) a.push({ ...r, text: r.text.slice(0, k) })
    if (k < r.text.length) b.push({ ...r, text: r.text.slice(k) })
    n += r.text.length
  }
  const trim = (x: RichRun[], end: boolean): RichRun[] => {
    const y = x.map((r) => ({ ...r }))
    while (y.length) {
      const r = y[end ? y.length - 1 : 0]
      r.text = end ? r.text.replace(/\s+$/, '') : r.text.replace(/^\s+/, '')
      if (r.text) break
      if (end) y.pop(); else y.shift()
    }
    return y
  }
  return [toMarkup(trim(a, true)), toMarkup(trim(b, false))]
}

/**
 * Words in two halves: at an empty line near the middle, else between two lines, else (one long paragraph) after a sentence near the
 * middle, else between two words. Null when there is only one word.
 */
export function halves(text: string): [string, string] | null {
  const runs = parseRich(text), plain = runs.map((r) => r.text).join('')
  const from = plain.length - plain.trimStart().length, to = plain.trimEnd().length, mid = (from + to) / 2, len = to - from
  /** The place nearest to the middle where `re` matches, no further off than `part` of the length. */
  const near = (re: RegExp, part: number): number | null => {
    let best: number | null = null
    for (const m of plain.matchAll(re)) {
      const at = m.index + m[0].length
      if (at <= from || at >= to || Math.abs(at - mid) > len * part) continue
      if (best === null || Math.abs(at - mid) < Math.abs(best - mid)) best = at
    }
    return best
  }
  const at = near(/\n[^\S\n]*\n/g, 0.25) ?? near(/\n/g, 0.3) ?? near(/[.!?…:;。！？]["”’)]*\s+/g, 0.25) ?? near(/\s+/g, 0.3) ?? near(/\s+/g, 0.5)
  if (at === null) return null
  const [a, b] = cutRich(runs, at)
  return a && b ? [a, b] : null
}

/** Whether a slide can be made into two: not one with clicks (each click has its place on one slide), and not one that plays a file. */
export const canHalve = (s: PresSlide): boolean => maxBuildStep(s.elements) === 0 && !s.playback

/** A numbered list goes on counting on the second slide: its numbers are written out there, since a list always starts at 1. */
function goOn(format: NonNullable<SlideElement['format']>, first: string, text: string): Pick<SlideElement, 'text' | 'format'> {
  const words = (l: string): boolean => plainText(l).trim() !== ''
  let n = first.split('\n').filter(words).length
  return { format: { ...format, list: 'none' }, text: text.split('\n').map((l) => (words(l) ? `${++n}.\u00a0${l}` : l)).join('\n') }
}

/**
 * One slide made into two: the words of these boxes (the ones that are too long) are shared over both, and everything else stands on both.
 * Null when nothing can be cut.
 */
export function halvePresSlide(slides: PresSlide[], slideId: string, boxes: readonly string[], newId: () => string): { slides: PresSlide[]; added: string } | null {
  const i = slides.findIndex((s) => s.id === slideId), s = slides[i]
  if (!s || !canHalve(s)) return null
  const cut = new Map<string, [string, string]>()
  for (const e of s.elements) if (e.kind === 'text' && boxes.includes(e.id)) { const h = halves(e.text); if (h) cut.set(e.id, h) }
  if (!cut.size) return null
  const groups = new Map<string, string>()
  const second = s.elements.map((e): SlideElement => {
    const g = e.groupId && (groups.get(e.groupId) ?? groups.set(e.groupId, newId()).get(e.groupId))
    // What stands on both slides does not come in a second time; the new words do, as the first half did.
    const [a, b] = cut.get(e.id) ?? ['', e.text]
    return { ...e, id: newId(), text: b, ...(cut.has(e.id) && e.format?.list === 'number' ? goOn(e.format, a, b) : {}), ...(g ? { groupId: g } : {}), ...(cut.has(e.id) || !e.animation ? {} : { animation: null }) }
  })
  const { hotkey: _key, music: _music, ...rest } = s // the music plays on from the first slide
  const two: PresSlide = { ...rest, id: newId(), name: `${s.name.slice(0, 76)} (2)`, elements: second }
  const one: PresSlide = { ...s, elements: s.elements.map((e) => (cut.has(e.id) ? { ...e, text: cut.get(e.id)![0] } : e)) }
  return { slides: [...slides.slice(0, i), one, two, ...slides.slice(i + 1)], added: two.id }
}
