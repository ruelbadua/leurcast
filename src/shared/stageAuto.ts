/**
 * Round 190: the stage display chooses its layout by what is live. Songs, slide decks and PowerPoint each have their own layout;
 * everything else (Bible, countdown, video, a single slide) has one more. Choosing a layout by hand (a quick button, a phone, a macro)
 * turns this off until Auto is pressed again, so nothing changes behind the operator's back.
 */
import type { Settings, Slide } from './types'

export type StageKindNow = 'song' | 'slides' | 'powerpoint' | 'other'
export interface StageAuto { on: boolean | null; song: string; slides: string; powerpoint: string; other: string }
/** `on: null` (nobody has chosen yet): on, unless a layout other than the standard one had been picked before this existed. */
export const DEFAULT_STAGE_AUTO: StageAuto = { on: null, song: 'builtin:lyrics-next', slides: 'builtin:slides', powerpoint: 'builtin:slides', other: 'builtin:lyrics-next' }
export const STAGE_AUTO_KINDS: { id: StageKindNow; label: string }[] = [
  { id: 'song', label: 'Songs' }, { id: 'slides', label: 'Slide decks' }, { id: 'powerpoint', label: 'PowerPoint' }, { id: 'other', label: 'Bible, video and the rest' }
]
/** Where a layout's id is chosen (macros, looks, phones), this word means "by itself". */
export const AUTO_LAYOUT = 'auto'

export function isStageAuto(x: unknown): x is StageAuto {
  if (typeof x !== 'object' || x === null) return false
  const a = x as Record<string, unknown>
  return (a.on === null || typeof a.on === 'boolean') && STAGE_AUTO_KINDS.every((k) => { const v = a[k.id]; return typeof v === 'string' && v.length > 0 && v.length <= 80 && v !== AUTO_LAYOUT })
}
type Chosen = Pick<Settings, 'stageLayoutId'> & Partial<Pick<Settings, 'stageAuto'>>
export const stageAutoOn = (s: Chosen): boolean => (s.stageAuto ?? DEFAULT_STAGE_AUTO).on ?? s.stageLayoutId === DEFAULT_STAGE_AUTO.other
/** The layout the stage shows now. */
export function stageLayoutNow(s: Chosen, kind: StageKindNow | undefined): string {
  return stageAutoOn(s) ? (s.stageAuto ?? DEFAULT_STAGE_AUTO)[kind ?? 'other'] : s.stageLayoutId
}

/** One part of a song as it is sung. `of`: the same words as an earlier part, so only its name is shown again. */
export interface StageSongPart { label: string; slides: string[]; of?: number }
/** `part` and `slide`: what is being sung; for a part that comes back, its words stand at `words`. */
export interface StageSong { parts: StageSongPart[]; part: number; slide: number; words: number }

export function buildStageSong(slides: Pick<Slide, 'text' | 'label'>[], live: number): StageSong | undefined {
  if (!slides.length || live < 0 || live >= slides.length) return undefined
  const parts: StageSongPart[] = []
  let part = 0, slide = 0
  slides.forEach((s, i) => {
    const last = parts[parts.length - 1], label = s.label ?? ''
    // The same part goes on over several slides; when its first words come again it is sung again.
    if (last && last.label === label && last.slides[0] !== s.text) last.slides.push(s.text)
    else parts.push({ label, slides: [s.text] })
    if (i === live) { part = parts.length - 1; slide = parts[part].slides.length - 1 }
  })
  const seen = new Map<string, number>()
  const out = parts.map((p, i): StageSongPart => {
    const key = JSON.stringify([p.label, p.slides]), first = seen.get(key)
    if (first === undefined) { seen.set(key, i); return p }
    return { label: p.label, slides: [], of: first }
  })
  return { parts: out, part, slide, words: out[part].of ?? part }
}
export function isStageSong(x: unknown): x is StageSong {
  if (typeof x !== 'object' || x === null) return false
  const s = x as Record<string, unknown>
  const at = (v: unknown, n: number): boolean => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < n
  if (!Array.isArray(s.parts) || !s.parts.length || s.parts.length > 400) return false
  const n = s.parts.length
  return at(s.part, n) && at(s.words, n) && at(s.slide, 1000) && s.parts.every((p: Record<string, unknown> | null) => !!p && typeof p.label === 'string' && p.label.length <= 200 &&
    Array.isArray(p.slides) && p.slides.length <= 200 && p.slides.every((t) => typeof t === 'string' && t.length <= 6000) && (p.of === undefined || at(p.of, n)))
}
