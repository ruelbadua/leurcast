/** Round 193: the pieces the ready designs are written with (moved out of designLibrary, so the newer designs can use them too). */
import type { ElementFx, Fill, ShapeKind } from './design'
import type { ElementAnimation, ElementAnimType } from './animation'
import { bgGradient } from './format'
import { blankElement, PALETTES, type Palette } from './slideEdit'
import type { PresSlide, SlideElement, TextFormat } from './types'

export type DesignCategory = 'worship' | 'sermon' | 'scripture' | 'lyrics' | 'announcements' | 'events' | 'offering' | 'welcome' | 'countdown' | 'prayer' | 'general'
  | 'christmas' | 'easter' | 'sacraments' | 'youth' // Round 193
export const DESIGN_CATEGORIES: { id: DesignCategory; label: string }[] = [
  { id: 'worship', label: 'Church worship' }, { id: 'sermon', label: 'Sermon titles' }, { id: 'scripture', label: 'Bible verses' }, { id: 'lyrics', label: 'Worship lyrics' },
  { id: 'announcements', label: 'Announcements' }, { id: 'events', label: 'Events and conferences' }, { id: 'offering', label: 'Offering and giving' }, { id: 'welcome', label: 'Welcome' },
  { id: 'countdown', label: 'Countdown backgrounds' }, { id: 'prayer', label: 'Prayer and closing' },
  { id: 'christmas', label: 'Christmas' }, { id: 'easter', label: 'Easter' }, { id: 'sacraments', label: 'Baptism and communion' }, { id: 'youth', label: 'Children and youth' }, { id: 'general', label: 'General' }
]
export interface SlideDesign { id: string; name: string; category: DesignCategory; make: (newId: () => string) => PresSlide }

export type Anim = [ElementAnimType, number, number?]
export type Piece = Omit<SlideElement, 'id'>
export const an = (a?: Anim): { animation?: ElementAnimation } => (a ? { animation: { type: a[0], delayMs: a[1], durationMs: a[2] ?? 700 } } : {})
export const box = (kind: SlideElement['kind'], x: number, y: number, w: number, h: number): Piece => { const { id: _i, ...e } = blankElement('', kind, { x, y, w, h }); return e }
export interface T { s?: number; c?: string; w?: number; a?: TextFormat['align']; v?: TextFormat['vAlign']; font?: string; sp?: number; lh?: number; caps?: boolean; i?: boolean; fx?: ElementFx; f?: Partial<TextFormat> }
export const text = (t: string, x: number, y: number, w: number, h: number, o: T, a?: Anim): Piece => ({
  ...box('text', x, y, w, h), text: t,
  format: { fontFamily: o.font ?? 'Segoe UI', fontScale: o.s ?? 80, color: o.c ?? '#ffffff', bold: (o.w ?? 400) >= 600, weight: o.w ?? 400, align: o.a ?? 'center', vAlign: o.v ?? 'middle', lineHeight: o.lh ?? 1.15, shadow: false,
    ...(o.sp ? { letterSpacing: o.sp } : {}), ...(o.caps ? { caps: 'upper' as const } : {}), ...(o.i ? { italic: true } : {}), ...o.f },
  ...(o.fx ? { fx: o.fx } : {}), ...an(a)
})
export const solid = (color: string): Fill => ({ type: 'solid', color })
export const grad = (from: string, to: string, angle = 135): Fill => ({ type: 'gradient', from, to, angle })
export const shape = (s: ShapeKind, x: number, y: number, w: number, h: number, fill: Fill | string, fx?: ElementFx, a?: Anim): Piece => ({ ...box('shape', x, y, w, h), shape: s, fill: typeof fill === 'string' ? solid(fill) : fill, ...(fx ? { fx: fx.radius ? { ...fx, even: true } : fx } : {}), ...an(a) })
export const icon = (name: string, x: number, y: number, h: number, c: string, a?: Anim, stroke = 16, fx?: ElementFx): Piece => ({ ...shape('icon', x, y, Math.round(h * 5.625) / 10, h, c, fx, a), icon: name, line: { w: stroke, dash: 'solid', start: 'none', end: 'none' } })
export const line = (x: number, y: number, w: number, c: string, t = 5, a?: Anim): Piece => ({ ...shape('line', x, y, w, 2, c, undefined, a), line: { w: t, dash: 'solid', start: 'none', end: 'none' } })
export const pal = (id: string): Palette => PALETTES.find((p) => p.id === id)!

export function design(id: string, name: string, category: DesignCategory, palette: string, angle: number | 'radial', pieces: (p: Palette) => Piece[]): SlideDesign {
  return {
    id, name, category,
    make: (newId) => {
      const p = pal(palette)
      return {
        id: newId(), name, media: null, playback: null, notes: '',
        background: bgGradient(angle === 'radial' ? { type: 'gradient', kind: 'radial', from: p.bg2, to: p.bg, angle: 0 } : { type: 'gradient', from: p.bg, to: p.bg2, angle }),
        elements: pieces(p).map((e) => ({ ...e, id: newId() }))
      }
    }
  }
}
export const SERIF = 'Georgia', BOOK = 'Palatino Linotype'

export interface Combo { id: string; name: string; group: 'Headings' | 'Content blocks' | 'Decorations' | 'Photo layouts' | 'Labels'; make: (newId: () => string) => SlideElement[] }
export const combo = (id: string, name: string, group: Combo['group'], pieces: Piece[]): Combo => ({ id, name, group, make: (newId) => { const g = newId(); return pieces.map((e) => ({ ...e, id: newId(), ...(pieces.length > 1 ? { groupId: g } : {}) })) } })
export const frame = (s: ShapeKind, x: number, y: number, w: number, h: number): Piece => ({ ...box('image', x, y, w, h), shape: s, name: 'Picture frame' })
