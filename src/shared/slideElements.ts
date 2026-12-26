import { plainText } from './richText'
import { DEFAULT_FORMAT, resolveFormat } from './format'
import { DEFAULT_FILL, type ShapeKind } from './design'
import { resolveMedia } from './media'
import type { PlaylistSlide, PresentationInput, PresSlide, SlideElement, TextFormat } from './types'

export type SlideKind = 'title' | 'text' | 'scripture' | 'image' | 'video' | 'announcement' | 'closing' | 'blank'
export const SLIDE_KINDS: { kind: SlideKind; label: string }[] = [
  { kind: 'title', label: 'Title slide' }, { kind: 'text', label: 'Text slide' }, { kind: 'scripture', label: 'Scripture slide' },
  { kind: 'image', label: 'Image slide' }, { kind: 'video', label: 'Video slide' }, { kind: 'announcement', label: 'Announcement slide' },
  { kind: 'closing', label: 'Closing slide' }, { kind: 'blank', label: 'Blank slide' }
]

const box = (id: string, x: number, y: number, w: number, h: number, text: string, fmt: Partial<TextFormat> | null = null): SlideElement =>
  ({ id, kind: 'text', x, y, w, h, text, format: fmt, assetId: null, fit: 'cover' })

/** Starting boxes for each kind of slide (percentages of the slide). */
export function layoutElements(kind: SlideKind, newId: () => string): SlideElement[] {
  switch (kind) {
    case 'title': return [box(newId(), 8, 28, 84, 28, 'Title', { fontScale: 170 }), box(newId(), 8, 60, 84, 16, 'Subtitle', { fontScale: 85, bold: false })]
    case 'text': return [box(newId(), 8, 10, 84, 80, 'Text', { align: 'left', fontScale: 90, vAlign: 'top' })]
    case 'scripture': return [box(newId(), 8, 12, 84, 64, 'Scripture text', { fontScale: 100 }), box(newId(), 8, 79, 84, 10, 'Book 1:1', { fontScale: 65, bold: false, align: 'right' })]
    case 'image': return [{ id: newId(), kind: 'image', x: 0, y: 0, w: 100, h: 100, text: '', format: null, assetId: null, fit: 'contain' }]
    case 'announcement': return [box(newId(), 8, 7, 84, 14, 'Announcements', { fontScale: 130 }), box(newId(), 8, 24, 84, 66, '• First announcement\n• Second announcement', { align: 'left', fontScale: 85, vAlign: 'top' })]
    case 'closing': return [box(newId(), 8, 34, 84, 32, 'Thank you', { fontScale: 160 })]
    default: return []
  }
}

export function newPresSlide(kind: SlideKind, newId: () => string, name?: string): PresSlide {
  return {
    id: newId(), name: name ?? SLIDE_KINDS.find((k) => k.kind === kind)?.label ?? 'Slide', background: null, media: null,
    elements: layoutElements(kind, newId), playback: null, notes: ''
  }
}

/** Round 190: a service's text slide as a slide for the designer. One box inside the usual margin, in the standard text format, so it looks just as it did. */
export function slideOfText(c: { title: string; text: string; background: string; media: PresSlide['media']; color?: string; music?: PresSlide['music'] }, newId: () => string): PresSlide {
  const M = DEFAULT_FORMAT.margin
  return { id: newId(), name: c.title, background: c.background, media: c.media, elements: [box(newId(), M, M, 100 - 2 * M, 100 - 2 * M, c.text, null)], playback: null, notes: '', ...(c.color ? { color: c.color } : {}), ...(c.music ? { music: c.music } : {}) }
}

export const elementsText = (els: SlideElement[]): string => els.filter((e) => e.kind === 'text' && e.text.trim()).map((e) => plainText(e.text)).join('\n')

export function newElement(kind: 'text' | 'image' | 'shape' | 'camera', newId: () => string, shape: ShapeKind = 'rounded'): SlideElement {
  if (kind === 'shape') return { id: newId(), kind: 'shape', x: 30, y: 30, w: 40, h: 40, text: '', format: null, assetId: null, fit: 'cover', shape, fill: { ...DEFAULT_FILL } }
  if (kind === 'camera') return { id: newId(), kind: 'camera', x: 55, y: 15, w: 40, h: 40, text: '', format: null, assetId: null, fit: 'cover', shape: 'rounded', fx: { radius: 8 } }
  return kind === 'text'
    ? box(newId(), 20, 20, 60, 20, 'New textbox', null)
    : { id: newId(), kind: 'image', x: 25, y: 25, w: 50, h: 50, text: '', format: null, assetId: null, fit: 'contain' }
}

/** Round 179: the objects as the screens get them: without the hidden ones and without what only the slide designer needs. */
export function liveElements(els: SlideElement[]): SlideElement[] {
  if (!els.some((e) => e.hidden || e.locked !== undefined || e.name !== undefined || e.groupId !== undefined || e.hidden !== undefined)) return els
  return els.filter((e) => !e.hidden).map(({ hidden: _h, locked: _l, name: _n, groupId: _g, ...e }) => e)
}

/** What goes on the screen for a presentation slide, with the presentation's look filled in. */
export function liveSlideOf(p: Pick<PresentationInput, 'background' | 'backgroundMedia' | 'format'>, s: PresSlide, id = s.id): PlaylistSlide {
  return {
    id, text: elementsText(liveElements(s.elements)), background: s.background ?? p.background, label: s.name, format: p.format ?? DEFAULT_FORMAT,
    media: resolveMedia(s.media, p.backgroundMedia), elements: liveElements(s.elements),
    ...(s.playback ? { action: { type: 'playMedia' as const, asset: s.playback } } : {}),
    ...(s.advanceSec ? { advanceSec: s.advanceSec } : {}),
    ...(s.transition ? { transition: s.transition } : {}),
    ...(s.notes.trim() ? { notes: s.notes } : {}),
    ...(s.color ? { color: s.color } : {}),
    ...(s.motion ? { motion: s.motion } : {}),
    ...(s.hotkey ? { hotkey: s.hotkey } : {}),
    ...(s.music ? { music: s.music } : {})
  }
}

/** The element's own text format over the slide's. */
export const elementFormat = (base: TextFormat, e: SlideElement): TextFormat => resolveFormat(base, e.format)

// ---- editing helpers (pure, so they can be tested) ----
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))
const round = (n: number) => Math.round(n * 2) / 2

/** Keeps a box on the slide, at least 4% wide and tall. */
export function fitBox(e: Pick<SlideElement, 'x' | 'y' | 'w' | 'h'>): Pick<SlideElement, 'x' | 'y' | 'w' | 'h'> {
  const w = clamp(round(e.w), 4, 100)
  const h = clamp(round(e.h), 4, 100)
  return { w, h, x: clamp(round(e.x), 0, 100 - w), y: clamp(round(e.y), 0, 100 - h) }
}

const tenth = (n: number) => Math.round(n * 10) / 10
/**
 * Round 179: where an object may be in the slide designer: finer steps than fitBox, down to 1%, and it may reach over the edges as
 * long as a part of it stays on the slide to take hold of.
 */
export function placeBox(e: Pick<SlideElement, 'x' | 'y' | 'w' | 'h'>): Pick<SlideElement, 'x' | 'y' | 'w' | 'h'> {
  const w = clamp(tenth(e.w), 1, 300), h = clamp(tenth(e.h), 1, 300)
  const keepX = Math.min(3, w / 2), keepY = Math.min(3, h / 2)
  return { w, h, x: tenth(clamp(tenth(e.x), Math.max(-200, keepX - w), 100 - keepX)), y: tenth(clamp(tenth(e.y), Math.max(-200, keepY - h), 100 - keepY)) }
}

export function moveElementOrder(els: SlideElement[], id: string, dir: 1 | -1): SlideElement[] {
  const i = els.findIndex((e) => e.id === id)
  const j = i + dir
  if (i < 0 || j < 0 || j >= els.length) return els
  const next = [...els]
  ;[next[i], next[j]] = [next[j], next[i]]
  return next
}

export function applyBackgroundToAll(slides: PresSlide[], fromId: string): PresSlide[] {
  const src = slides.find((s) => s.id === fromId)
  if (!src) return slides
  return slides.map((s) => ({ ...s, background: src.background, media: src.media }))
}
