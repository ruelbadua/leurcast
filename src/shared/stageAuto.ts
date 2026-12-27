/**
 * Round 190: the stage display chooses its layout by what is live. Choosing a layout by hand (a quick button, a phone, a macro) turns
 * this off until Auto is pressed again, so nothing changes behind the operator's back.
 * Round 197: what is on the slide decides first (a web page, a video, a picture, a motion loop), then where it came from (a song, a
 * PowerPoint file, a deck). Before, only the second was looked at, so a web slide show and a video both counted as "the rest".
 */
import { isWebPresentationUrl } from './liveNav'
import type { MediaState, Settings, Slide, SlideElement } from './types'

export type StageKindNow = 'song' | 'slides' | 'powerpoint' | 'webslides' | 'image' | 'video' | 'web' | 'loop' | 'other'
/** `rev`: saved since round 198, when Framed for slides became Framed with notes. */
export type StageAuto = { on: boolean | null; rev?: number } & Record<StageKindNow, string>
export const FRAMED_NOTES = 'builtin:framed-notes'
const FRAMED = FRAMED_NOTES, LARGE = 'builtin:current-large'
/** `on: null` (nobody has chosen yet): on, unless a layout other than the standard one had been picked before this existed. */
export const DEFAULT_STAGE_AUTO: StageAuto = {
  on: null, rev: 198, song: 'builtin:lyrics-next', slides: FRAMED, powerpoint: FRAMED, webslides: FRAMED, image: FRAMED, video: LARGE, web: LARGE, loop: LARGE, other: 'builtin:lyrics-next'
}
/** `label` names the kind in the settings, `now` one slide of it (what Auto says it sees). */
export const STAGE_AUTO_KINDS: { id: StageKindNow; label: string; now: string }[] = [
  { id: 'song', label: 'Songs', now: 'Song' }, { id: 'powerpoint', label: 'PowerPoint', now: 'PowerPoint' }, { id: 'webslides', label: 'Canva and other web slides', now: 'Web slides' },
  { id: 'slides', label: 'Other presentations', now: 'Presentation' }, { id: 'image', label: 'Pictures', now: 'Picture' }, { id: 'video', label: 'Videos', now: 'Video' },
  { id: 'web', label: 'Websites (YouTube, Vimeo…)', now: 'Website' }, { id: 'loop', label: 'Motion loops', now: 'Motion loop' }, { id: 'other', label: 'Bible, text and the rest', now: 'Text' }
]
const ROUND_190: StageKindNow[] = ['song', 'slides', 'powerpoint', 'other']

/** What a slide shows, when that is more than words: it covers at least half of the slide, or there are no words at all. */
export function slideContent(s: Pick<Slide, 'text' | 'media' | 'elements' | 'action'>): 'webslides' | 'web' | 'video' | 'image' | 'loop' | null {
  if (s.action?.type === 'playMedia') return s.action.asset.kind === 'video' ? 'video' : null
  const els = (s.elements ?? []).filter((e) => !e.hidden)
  const web = els.find((e) => e.kind === 'web')
  if (web) return isWebPresentationUrl(web.text) ? 'webslides' : 'web'
  const words = (s.text ?? '').trim() !== '' || els.some((e) => e.kind === 'text' && e.text.trim() !== '')
  const share = (e: SlideElement): number => Math.max(0, Math.min(100, e.x + e.w) - Math.max(0, e.x)) * Math.max(0, Math.min(100, e.y + e.h) - Math.max(0, e.y)) / 10_000
  const shows = (of: (e: SlideElement) => boolean): boolean => els.some((e) => of(e) && (!words || share(e) >= 0.5))
  if (shows((e) => e.kind === 'shape' && e.fill?.type === 'video')) return 'video'
  if (shows((e) => e.kind === 'image' || (e.kind === 'shape' && e.fill?.type === 'image'))) return 'image'
  // Behind words a picture, video or loop is only a background; behind other boxes (a camera, a drawing) as well.
  if (words || els.length > 0 || !s.media) return null
  return s.media.kind === 'motion' ? 'loop' : s.media.kind
}

/** Where the live slide was sent from: the songs, a PowerPoint file, another presentation, or anything else. */
export type StageFrom = 'song' | 'powerpoint' | 'slides' | 'other'
export function stageKindOf(slide: Slide | null, from: StageFrom, playing?: Pick<MediaState, 'asset' | 'status'> | null): StageKindNow {
  // A playing video covers the audience screen, whatever slide is under it; when it ends that slide counts again.
  if (playing?.asset?.kind === 'video' && !['idle', 'ended', 'error'].includes(playing.status)) return 'video'
  if (!slide) return 'other'
  if (from === 'song') return 'song' // also its slides without words
  const what = slideContent(slide)
  // One deck keeps one layout: a picture among its slides does not change it. A web page, a video or a loop fills the screen, so it does.
  return from !== 'other' && (what === 'image' || what === null) ? from : what ?? 'other'
}

/** Where a layout's id is chosen (macros, looks, phones), this word means "by itself". */
export const AUTO_LAYOUT = 'auto'

const isLayoutId = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 80 && v !== AUTO_LAYOUT
/** Also as it was saved before round 197 (a backup, an older version), without the kinds that came with it. */
export function isStageAuto(x: unknown): x is StageAuto {
  if (typeof x !== 'object' || x === null) return false
  const a = x as Record<string, unknown>
  return (a.on === null || typeof a.on === 'boolean') && (a.rev === undefined || a.rev === 198) && STAGE_AUTO_KINDS.every((k) => (a[k.id] === undefined && !ROUND_190.includes(k.id)) || isLayoutId(a[k.id]))
}
/** The choices with every kind filled in. What was saved before round 197 keeps the layouts chosen by hand and takes the new standard ones for the rest.
 * Round 198: Framed as it was given in round 197 becomes Framed with notes (the same picture until a slide has notes); Framed chosen since then stays. */
export function stageAutoFull(a: Partial<StageAuto> | undefined): StageAuto {
  if (!a) return DEFAULT_STAGE_AUTO
  const before = a.webslides === undefined, out = { ...DEFAULT_STAGE_AUTO, on: a.on ?? null }
  for (const { id } of STAGE_AUTO_KINDS) {
    const v = a[id]
    if (a.rev === undefined && v === 'builtin:framed' && DEFAULT_STAGE_AUTO[id] === FRAMED) continue
    if (v !== undefined && !(before && (id === 'slides' || id === 'powerpoint') && v === 'builtin:slides')) out[id] = v
  }
  return out
}
type Chosen = Pick<Settings, 'stageLayoutId'> & Partial<Pick<Settings, 'stageAuto'>>
export const stageAutoOn = (s: Chosen): boolean => (s.stageAuto ?? DEFAULT_STAGE_AUTO).on ?? s.stageLayoutId === DEFAULT_STAGE_AUTO.other
/** The layout the stage shows now. */
export function stageLayoutNow(s: Chosen, kind: StageKindNow | undefined): string {
  return stageAutoOn(s) ? stageAutoFull(s.stageAuto)[kind ?? 'other'] : s.stageLayoutId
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
