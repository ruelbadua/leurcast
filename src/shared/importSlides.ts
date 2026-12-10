import { DEFAULT_FORMAT } from './format'
import type { PresentationInput, PresSlide, SlideElement } from './types'
import type { ElementAnimation, SlideTransition } from './animation'

export interface PptxImportResult { presentationId: number; title: string; slides: number; pictures: number; picturesAlreadyHere: number; warnings: string[]; animated?: number }

export interface PictureRef { assetId: number; name: string }

/** One full-screen picture per slide: a PDF's pages, or a folder of photos shown as a slideshow. */
export function slidesFromPictures(title: string, pictures: PictureRef[], newId: () => string, opts: { advanceSec?: number | null } = {}): PresentationInput {
  const slides: PresSlide[] = pictures.map((p, i) => {
    const el: SlideElement = { id: newId(), kind: 'image', x: 0, y: 0, w: 100, h: 100, text: '', format: null, assetId: p.assetId, fit: 'contain' }
    return {
      id: newId(), name: pictures.length > 1 ? `${p.name || 'Slide'} ${i + 1}`.slice(0, 80) : (p.name || 'Slide').slice(0, 80), background: null, media: null,
      elements: [el], playback: null, notes: '', advanceSec: opts.advanceSec && opts.advanceSec >= 1 ? Math.min(3600, Math.round(opts.advanceSec)) : null
    }
  })
  return { title: title.trim().slice(0, 120) || 'Imported slides', category: 'other', isTemplate: false, background: '#000000', backgroundMedia: null, format: { ...DEFAULT_FORMAT }, slides }
}

/** How an imported PowerPoint should look and move: an exact picture of each slide or editable boxes, and whose transitions. */
export interface PptxImportOptions {
  look: 'exact' | 'editable'
  transitions: 'app' | 'powerpoint'
  builds?: 'powerpoint' | 'off' // Round 77 (missing = powerpoint): an exact copy keeps PowerPoint's click animations (each animated object its own picture)
}
export const DEFAULT_PPTX_OPTIONS: PptxImportOptions = { look: 'exact', transitions: 'app', builds: 'powerpoint' }
export function parsePptxOptions(x: unknown): PptxImportOptions {
  const o = (typeof x === 'object' && x !== null ? x : {}) as Record<string, unknown>
  return { look: o.look === 'editable' ? 'editable' : 'exact', transitions: o.transitions === 'powerpoint' ? 'powerpoint' : 'app', builds: o.builds === 'off' ? 'off' : 'powerpoint' }
}

/** What renders the slides as pictures: PowerPoint itself (Windows), LibreOffice, or nothing (then the slides are rebuilt as boxes). */
export type SlideRenderer = 'powerpoint' | 'libreoffice' | 'none'

/** The reply to "import this PowerPoint": done, or the slides were drawn into a PDF the screen now turns into pictures. */
export type PptxStartResult =
  | ({ done: true; renderer: SlideRenderer } & PptxImportResult)
  | { done: false; renderer: 'libreoffice' | 'powerpoint'; title: string; slides: number; layers?: number[] } // layers: animated objects per slide (Round 77)

interface SlideMeta { name: string; notes: string; advanceSec?: number | null; transition?: SlideTransition | null }

/**
 * A presentation made of one exact picture per slide, carrying each slide's name, speaker notes, auto-advance time and (when asked)
 * PowerPoint's own transition. When the number of pictures differs from the slides read from the file (hidden slides the renderer
 * left out), the pictures are used alone, named Slide 1, 2…
 */
export function pictureDeckInput(title: string, meta: SlideMeta[], assetIds: number[], o: PptxImportOptions, newId: () => string): PresentationInput {
  const aligned = meta.length === assetIds.length
  return {
    title: title.slice(0, 120), category: 'powerpoint', isTemplate: false, background: '#000000', backgroundMedia: null, format: { ...DEFAULT_FORMAT },
    slides: assetIds.map((assetId, i) => {
      const m = aligned ? meta[i] : null
      return {
        id: newId(), name: (m?.name || `Slide ${i + 1}`).slice(0, 120), background: '#000000', media: { assetId, kind: 'image', dim: 0, fit: 'contain' },
        elements: [], playback: null, notes: (m?.notes ?? '').slice(0, 2000), advanceSec: m?.advanceSec ?? null,
        transition: o.transitions === 'powerpoint' ? m?.transition ?? null : null
      }
    })
  }
}

/** Round 77: one animated object drawn as its own see-through picture, where it sits on the slide (percent of the slide). */
export interface LayerPicture { unit: number; assetId: number; x: number; y: number; w: number; h: number }
/** What the screen drew from the layer deck: each slide's still picture and its animated objects. */
export interface LayeredSlides { slides: { still: number; layers: LayerPicture[] }[] }

const MAX_LAYERED_SLIDES = 500
export function parseLayeredSlides(x: unknown, units: readonly number[]): LayeredSlides | null {
  const o = x as { slides?: unknown } | null
  if (!o || typeof o !== 'object' || !Array.isArray(o.slides) || o.slides.length === 0 || o.slides.length > MAX_LAYERED_SLIDES || o.slides.length > units.length) return null
  const okNum = (n: unknown, lo: number, hi: number): n is number => typeof n === 'number' && Number.isFinite(n) && n >= lo && n <= hi
  const slides: LayeredSlides['slides'] = []
  for (const [i, raw] of o.slides.entries()) {
    const sl = raw as { still?: unknown; layers?: unknown } | null
    if (!sl || !Number.isInteger(sl.still) || (sl.still as number) <= 0 || !Array.isArray(sl.layers) || sl.layers.length > units[i]) return null
    const layers: LayerPicture[] = []
    for (const l of sl.layers as unknown[]) {
      const L = l as Record<string, unknown> | null
      if (!L || !Number.isInteger(L.unit) || (L.unit as number) < 0 || (L.unit as number) >= units[i] || !Number.isInteger(L.assetId) || (L.assetId as number) <= 0) return null
      if (!okNum(L.x, 0, 100) || !okNum(L.y, 0, 100) || !okNum(L.w, 0.01, 100) || !okNum(L.h, 0.01, 100)) return null
      if (layers.some((p) => p.unit === L.unit)) return null
      layers.push({ unit: L.unit as number, assetId: L.assetId as number, x: L.x, y: L.y, w: L.w, h: L.h })
    }
    slides.push({ still: sl.still as number, layers })
  }
  return { slides }
}

/** Where the slide sits on the screen when its picture is fitted inside it (a 4:3 deck on a 16:9 screen has bars at the sides). */
export function slideFrame(slideAspect: number, screenAspect: number): { x: number; y: number; w: number; h: number } {
  if (!(slideAspect > 0) || !(screenAspect > 0) || Math.abs(slideAspect - screenAspect) < 0.005) return { x: 0, y: 0, w: 100, h: 100 }
  if (slideAspect > screenAspect) { const h = (screenAspect / slideAspect) * 100; return { x: 0, y: (100 - h) / 2, w: 100, h } }
  const w = (slideAspect / screenAspect) * 100
  return { x: (100 - w) / 2, y: 0, w, h: 100 }
}

/**
 * Round 77: an exact copy that still builds on click. Each slide is its still picture (the slide without what animates) with one
 * picture per animated object on top, at its place and with the entrance or exit PowerPoint gave it, so Next plays them in order.
 */
export function layeredDeckInput(title: string, meta: SlideMeta[], drawn: LayeredSlides, anims: readonly (readonly ElementAnimation[])[], slideAspect: number, screenAspect: number, o: PptxImportOptions, newId: () => string): PresentationInput {
  const base = pictureDeckInput(title, meta.length === drawn.slides.length ? meta : [], drawn.slides.map((s) => s.still), o, newId)
  const f = slideFrame(slideAspect, screenAspect)
  const r2 = (n: number) => Math.round(n * 100) / 100
  base.slides.forEach((slide, i) => {
    const layers = [...drawn.slides[i].layers].sort((a, b) => a.unit - b.unit)
    slide.elements = layers.map((l): SlideElement => {
      const w = Math.max(0.05, r2((l.w * f.w) / 100)), h = Math.max(0.05, r2((l.h * f.h) / 100))
      return {
        id: newId(), kind: 'image', x: Math.min(100 - w, Math.max(0, r2(f.x + (l.x * f.w) / 100))), y: Math.min(100 - h, Math.max(0, r2(f.y + (l.y * f.h) / 100))), w, h,
        text: '', format: null, assetId: l.assetId, fit: 'cover', crop: { l: 0, t: 0, r: 0, b: 0 }, animation: anims[i]?.[l.unit] ?? null
      }
    })
  })
  return base
}
