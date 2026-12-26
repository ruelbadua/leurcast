/**
 * Shapes, fills and effects for slide objects. Pure: it turns a description into CSS values and checks that a description
 * read from disk is safe to draw. Used by the slide designer, the audience screen and the operator's thumbnails.
 */
import type { CSSProperties } from 'react'
import { effectCss } from './format'
import { elementDraw } from './elementDraw'
import type { TextFormat } from './types'

export type ShapeKind = 'rect' | 'rounded' | 'ellipse' | 'triangle' | 'diamond'
  // Round 179: outlines, drawings, lines and icons (drawn by shared/elementDraw)
  | 'right-triangle' | 'parallelogram' | 'trapezoid' | 'pentagon' | 'hexagon' | 'octagon' | 'star4' | 'star5' | 'star6' | 'star8' | 'burst' | 'plus' | 'cross' | 'heart' | 'drop' | 'moon'
  | 'cloud' | 'shield' | 'leaf' | 'blob' | 'wave' | 'arch' | 'half' | 'quarter' | 'chevron' | 'pointer' | 'block-arrow' | 'block-arrow2' | 'speech' | 'thought' | 'ribbon' | 'bookmark' | 'slant'
  | 'ring' | 'frame' | 'corners' | 'divider' | 'rays' | 'dots' | 'stripes' | 'swash' | 'line' | 'icon'
  // Round 193
  | 'pie' | 'half-ring' | 'tab' | 'ticket' | 'gem' | 'house' | 'heptagon' | 'step' | 'flag'
  | 'sun' | 'flame' | 'fish' | 'dove' | 'crown' | 'cup' | 'candle' | 'bell' | 'bolt' | 'tree' | 'flower' | 'mountain' | 'book' | 'cross-ring' | 'star12'
  | 'callout' | 'bubble' | 'shout' | 'banner' | 'tag' | 'bent-arrow' | 'double-chevron'
  | 'scallop' | 'double-frame' | 'zigzag' | 'waves' | 'hills' | 'sunrise' | 'rainbow' | 'brush' | 'bars' | 'confetti' | 'checks' | 'grid' | 'target' | 'bunting'
export type ShapeGroup = 'Basic' | 'Stars and symbols' | 'Arrows and bubbles' | 'Decoration'
export const SHAPES: { id: ShapeKind; label: string; group: ShapeGroup }[] = [
  { id: 'rect', label: 'Rectangle', group: 'Basic' }, { id: 'rounded', label: 'Rounded', group: 'Basic' }, { id: 'ellipse', label: 'Ellipse', group: 'Basic' }, { id: 'triangle', label: 'Triangle', group: 'Basic' },
  { id: 'diamond', label: 'Diamond', group: 'Basic' }, { id: 'right-triangle', label: 'Right triangle', group: 'Basic' }, { id: 'parallelogram', label: 'Parallelogram', group: 'Basic' }, { id: 'trapezoid', label: 'Trapezoid', group: 'Basic' },
  { id: 'pentagon', label: 'Pentagon', group: 'Basic' }, { id: 'hexagon', label: 'Hexagon', group: 'Basic' }, { id: 'octagon', label: 'Octagon', group: 'Basic' }, { id: 'half', label: 'Half circle', group: 'Basic' },
  { id: 'quarter', label: 'Quarter circle', group: 'Basic' }, { id: 'arch', label: 'Arch window', group: 'Basic' }, { id: 'slant', label: 'Slanted panel', group: 'Basic' },
  { id: 'star4', label: 'Sparkle', group: 'Stars and symbols' }, { id: 'star5', label: 'Star', group: 'Stars and symbols' }, { id: 'star6', label: 'Six-point star', group: 'Stars and symbols' }, { id: 'star8', label: 'Eight-point star', group: 'Stars and symbols' },
  { id: 'burst', label: 'Badge', group: 'Stars and symbols' }, { id: 'cross', label: 'Cross', group: 'Stars and symbols' }, { id: 'plus', label: 'Plus', group: 'Stars and symbols' }, { id: 'heart', label: 'Heart', group: 'Stars and symbols' },
  { id: 'drop', label: 'Drop', group: 'Stars and symbols' }, { id: 'moon', label: 'Moon', group: 'Stars and symbols' }, { id: 'cloud', label: 'Cloud', group: 'Stars and symbols' }, { id: 'shield', label: 'Shield', group: 'Stars and symbols' }, { id: 'leaf', label: 'Leaf', group: 'Stars and symbols' },
  { id: 'block-arrow', label: 'Arrow', group: 'Arrows and bubbles' }, { id: 'block-arrow2', label: 'Two-way block arrow', group: 'Arrows and bubbles' }, { id: 'chevron', label: 'Chevron', group: 'Arrows and bubbles' }, { id: 'pointer', label: 'Pointer', group: 'Arrows and bubbles' },
  { id: 'speech', label: 'Speech bubble', group: 'Arrows and bubbles' }, { id: 'thought', label: 'Thought bubble', group: 'Arrows and bubbles' }, { id: 'ribbon', label: 'Ribbon', group: 'Arrows and bubbles' }, { id: 'bookmark', label: 'Bookmark', group: 'Arrows and bubbles' },
  { id: 'ring', label: 'Ring', group: 'Decoration' }, { id: 'frame', label: 'Frame', group: 'Decoration' }, { id: 'corners', label: 'Corner frame', group: 'Decoration' }, { id: 'divider', label: 'Divider', group: 'Decoration' },
  { id: 'rays', label: 'Rays', group: 'Decoration' }, { id: 'dots', label: 'Dots', group: 'Decoration' }, { id: 'stripes', label: 'Stripes', group: 'Decoration' }, { id: 'wave', label: 'Wave', group: 'Decoration' }, { id: 'blob', label: 'Soft blob', group: 'Decoration' }, { id: 'swash', label: 'Brush stroke', group: 'Decoration' }
]
// Round 193
SHAPES.push(
  ...([['pie', 'Pie'], ['half-ring', 'Half ring'], ['tab', 'Tab'], ['ticket', 'Ticket'], ['gem', 'Gem'], ['house', 'House'], ['heptagon', 'Heptagon'], ['step', 'Step'], ['flag', 'Swallow flag']] as const).map(([id, label]) => ({ id, label, group: 'Basic' as const })),
  ...([['cross-ring', 'Ringed cross'], ['dove', 'Dove'], ['fish', 'Fish'], ['flame', 'Flame'], ['candle', 'Candle'], ['cup', 'Cup'], ['crown', 'Crown'], ['bell', 'Bell'], ['book', 'Open book'], ['tree', 'Tree'], ['flower', 'Flower'], ['mountain', 'Mountain'],
    ['sun', 'Sun'], ['bolt', 'Lightning'], ['star12', 'Twelve-point star']] as const).map(([id, label]) => ({ id, label, group: 'Stars and symbols' as const })),
  ...([['bent-arrow', 'Bent arrow'], ['double-chevron', 'Double chevron'], ['callout', 'Callout box'], ['bubble', 'Round bubble'], ['shout', 'Shout'], ['banner', 'Banner'], ['tag', 'Tag']] as const).map(([id, label]) => ({ id, label, group: 'Arrows and bubbles' as const })),
  ...([['scallop', 'Scalloped circle'], ['double-frame', 'Double frame'], ['zigzag', 'Zigzag'], ['waves', 'Wave lines'], ['hills', 'Hills'], ['sunrise', 'Sunrise'], ['rainbow', 'Rainbow'], ['brush', 'Paint stroke'], ['bars', 'Sound bars'], ['confetti', 'Confetti'],
    ['checks', 'Checks'], ['grid', 'Grid'], ['target', 'Circles'], ['bunting', 'Bunting']] as const).map(([id, label]) => ({ id, label, group: 'Decoration' as const }))
)
export const shapeLabel = (s: ShapeKind | undefined): string => s === 'line' ? 'Line' : s === 'icon' ? 'Icon' : SHAPES.find((x) => x.id === s)?.label ?? 'Shape'

/** Round 179: a straight line: thickness (px on a 1080 screen), solid or broken, and what sits at each end. An icon uses `w` for its strokes (tenths). */
export type LineEnd = 'none' | 'arrow' | 'dot' | 'bar'
export interface LineStyle { w: number; dash: 'solid' | 'dash' | 'dot' | 'dashdot' | 'double' | 'wavy' | 'zigzag'; start: LineEnd; end: LineEnd }
/** Round 193 added the last four. */
export const LINE_LOOKS = ['solid', 'dash', 'dot', 'dashdot', 'double', 'wavy', 'zigzag'] as const
const ENDS = ['none', 'arrow', 'dot', 'bar']
export const isLineStyle = (x: unknown): x is LineStyle => {
  if (typeof x !== 'object' || x === null) return false
  const l = x as Record<string, unknown>
  return num(l.w, 1, 60) && (LINE_LOOKS as readonly unknown[]).includes(l.dash) && ENDS.includes(l.start as string) && ENDS.includes(l.end as string)
}

export type Fill =
  | { type: 'solid'; color: string }
  | { type: 'gradient'; from: string; to: string; angle: number; mid?: string; kind?: 'linear' | 'radial' }
  | { type: 'image'; assetId: number; fit: 'cover' | 'contain' }
  | { type: 'video'; assetId: number }
  | { type: 'camera' }

/** Looks that can be put on any object. Every field is optional; missing means "none". */
export interface ElementFx {
  opacity?: number // 5..100
  rotate?: number // -180..180 degrees
  blur?: number // 0..24 px, blurs the object itself
  brightness?: number // 40..180 percent
  grayscale?: boolean
  shadow?: number // 0..40: soft drop shadow size
  glow?: number // 0..40: coloured halo size
  glowColor?: string
  outlineW?: number // 0..12: text outline (text objects)
  outlineColor?: string
  radius?: number // 0..50: corner roundness in percent (rounded shapes, pictures, boxes)
  even?: boolean // Round 180: every corner as round across as down (radius then counts from the shorter side); without it a wide box gets oval corners
  borderW?: number // 0..20
  borderColor?: string
  // Round 179
  flipH?: boolean
  flipV?: boolean
  contrast?: number // 40..180 percent
  saturate?: number // 0..200 percent
  sepia?: number // 0..100 percent
  hue?: number // -180..180 degrees
  shadowColor?: string
  shadowX?: number // -60..60 px on a 1080 screen; the default shadow falls straight down
  shadowY?: number
  curve?: number // -100..100: text along an arc (text objects)
}

const HEX = /^#[0-9a-fA-F]{6}$/
const num = (v: unknown, lo: number, hi: number): boolean => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi
const id = (v: unknown): boolean => typeof v === 'number' && Number.isInteger(v) && v > 0

export const isShapeKind = (v: unknown): v is ShapeKind => v === 'line' || v === 'icon' || (typeof v === 'string' && SHAPES.some((s) => s.id === v))

export function isFill(x: unknown): x is Fill {
  if (typeof x !== 'object' || x === null) return false
  const f = x as Record<string, unknown>
  switch (f.type) {
    case 'solid': return typeof f.color === 'string' && HEX.test(f.color)
    case 'gradient': return typeof f.from === 'string' && HEX.test(f.from) && typeof f.to === 'string' && HEX.test(f.to) && num(f.angle, 0, 360) && (f.mid === undefined || (typeof f.mid === 'string' && HEX.test(f.mid))) && (f.kind === undefined || f.kind === 'linear' || f.kind === 'radial')
    case 'image': return id(f.assetId) && (f.fit === 'cover' || f.fit === 'contain')
    case 'video': return id(f.assetId)
    case 'camera': return true
    default: return false
  }
}

export function isFx(x: unknown): x is ElementFx {
  if (typeof x !== 'object' || x === null) return false
  const f = x as Record<string, unknown>
  const opt = (k: string, ok: (v: unknown) => boolean) => f[k] === undefined || ok(f[k])
  const hex = (v: unknown) => typeof v === 'string' && HEX.test(v)
  return opt('opacity', (v) => num(v, 5, 100)) && opt('rotate', (v) => num(v, -180, 180)) && opt('blur', (v) => num(v, 0, 24)) && opt('brightness', (v) => num(v, 40, 180)) &&
    opt('grayscale', (v) => typeof v === 'boolean') && opt('shadow', (v) => num(v, 0, 40)) && opt('glow', (v) => num(v, 0, 40)) && opt('glowColor', hex) &&
    opt('outlineW', (v) => num(v, 0, 12)) && opt('outlineColor', hex) && opt('radius', (v) => num(v, 0, 50)) && opt('even', (v) => typeof v === 'boolean') && opt('borderW', (v) => num(v, 0, 20)) && opt('borderColor', hex) &&
    opt('flipH', (v) => typeof v === 'boolean') && opt('flipV', (v) => typeof v === 'boolean') && opt('contrast', (v) => num(v, 40, 180)) && opt('saturate', (v) => num(v, 0, 200)) && opt('sepia', (v) => num(v, 0, 100)) &&
    opt('hue', (v) => num(v, -180, 180)) && opt('shadowColor', hex) && opt('shadowX', (v) => num(v, -60, 60)) && opt('shadowY', (v) => num(v, -60, 60)) && opt('curve', (v) => num(v, -100, 100))
}

export const DEFAULT_FILL: Fill = { type: 'gradient', from: '#3aa6ff', to: '#7c3aed', angle: 135 }

/** The silhouette of a shape as CSS, in a box of w × h pixels. */
export const shapeCss = (shape: ShapeKind, fx?: ElementFx, w = 100, h = 100): CSSProperties => elementDraw.clipCss(shape, fx, w, h) as CSSProperties

/** The colour part of a fill as a CSS background (images, video and camera are drawn as elements, so they give a plain colour here). */
export const fillBackground = (fill: Fill | undefined): string => elementDraw.fillCss(fill)

/** Text effects: outline, shadow and glow drawn on the letters themselves (`k`: screen height ÷ 1080). */
/** `f` (Round 44): a text effect (neon, hollow…) from the text format wins over the box's own shadow and outline. */
export function textFxCss(fx: ElementFx | undefined, baseShadow: boolean, f?: TextFormat, k = 1): CSSProperties {
  const css = elementDraw.textCss(fx, baseShadow, k) as CSSProperties
  return f?.effect && f.effect !== 'none' && f.effect !== 'background' ? { ...css, ...(effectCss(f) as CSSProperties) } : css
}

// ---------- Pictures made inside the app ----------

export type ArtStyle = 'cuedeck' | 'gradient' | 'aurora' | 'bokeh' | 'rays' | 'waves'
export const ART_STYLES: { id: ArtStyle; label: string }[] = [
  { id: 'cuedeck', label: 'LeurCast' }, { id: 'gradient', label: 'Smooth gradient' }, { id: 'aurora', label: 'Aurora glow' }, { id: 'bokeh', label: 'Soft lights' }, { id: 'rays', label: 'Light rays' }, { id: 'waves', label: 'Flowing waves' }
]
/** The LeurCast slide background's colours: deep navy, the blue of its rings, and the warm light in the middle. */
export const CUEDECK_COLORS: [string, string, string] = ['#080c12', '#3c536b', '#f08a4b']
export interface ArtSpec { style: ArtStyle; colors: [string, string, string]; seed: number }

/** A small seeded random generator, so the same picture can be drawn again from the same settings. */
export function seeded(seed: number): () => number {
  let a = (seed >>> 0) || 1
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

export function isArtSpec(x: unknown): x is ArtSpec {
  if (typeof x !== 'object' || x === null) return false
  const a = x as Record<string, unknown>
  return typeof a.style === 'string' && ART_STYLES.some((s) => s.id === a.style) && Array.isArray(a.colors) && a.colors.length === 3 && a.colors.every((c) => typeof c === 'string' && HEX.test(c)) && typeof a.seed === 'number'
}
