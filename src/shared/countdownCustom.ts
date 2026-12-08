/**
 * Round 58: countdown designs made in CueDeck's own Countdown designer. A design is a background and a list of boxes on a 16:9
 * screen: words, the timer (in several formats), shapes and a progress bar or ring, each with its own font, size, colour, style,
 * alignment and position. They are kept in settings (`countdownDesigns`); a countdown uses one with `design: "custom:<id>"`.
 * Pure rules only (validation, starters, timer text), so they can be tested without a screen.
 */
import { isMotionId } from './motionLoops'
import { isFontName } from './format'

export type CdElementKind = 'text' | 'timer' | 'shape' | 'progress'
/** How the timer box writes the time. */
export type CdTimerFormat = 'auto' | 'mm:ss' | 'h:mm:ss' | 'minutes' | 'seconds' | 'words'
export const CD_TIMER_FORMATS: { id: CdTimerFormat; label: string; sample: string }[] = [
  { id: 'auto', label: 'Automatic (4:59, 1:04:59)', sample: '4:59' },
  { id: 'mm:ss', label: 'Minutes and seconds (04:59)', sample: '04:59' },
  { id: 'h:mm:ss', label: 'Hours, minutes, seconds (0:04:59)', sample: '0:04:59' },
  { id: 'minutes', label: 'Minutes only (04)', sample: '04' },
  { id: 'seconds', label: 'Seconds only (59)', sample: '59' },
  { id: 'words', label: 'In words (4 min 59 sec)', sample: '4 min 59 sec' }
]

export interface CdElement {
  id: string
  kind: CdElementKind
  name: string
  /** Position and size, in percent of the screen (left, top, width, height). */
  x: number; y: number; w: number; h: number
  /** Text boxes: the words (several lines allowed). Timer boxes: words before and after the time, e.g. "Starting in {time}". */
  text: string
  format: CdTimerFormat
  fontFamily: string
  /** Text height in percent of the screen height (1–60). */
  size: number
  color: string
  bold: boolean
  italic: boolean
  underline: boolean
  uppercase: boolean
  /** Extra space between letters, in hundredths of the text size (−10…100). */
  letterSpacing: number
  /** Line height in percent (70–250). */
  lineHeight: number
  align: 'left' | 'center' | 'right'
  vAlign: 'top' | 'middle' | 'bottom'
  shadow: boolean
  /** An outline around the letters, in hundredths of the text size (0 = none). */
  outline: number
  outlineColor: string
  opacity: number // 0–100
  rotation: number // degrees, −180…180
  /** The box itself: a fill (or none), rounded corners (percent of the smaller side) and a border. Shapes are just this box. */
  fill: string | null
  fillOpacity: number // 0–100
  radius: number // 0–50
  border: number // 0–20, in tenths of a percent of the screen height
  borderColor: string
  /** Progress: a bar that empties (or a ring), in `color`, over a track in `trackColor`. Shapes: 'rect' or 'ellipse'. */
  style: 'bar' | 'ring' | 'rect' | 'ellipse'
  trackColor: string
  hidden?: boolean
  /** Shown only while counting, only at zero, or always. */
  when?: 'always' | 'running' | 'ended'
}

export interface CdBackground {
  kind: 'color' | 'gradient' | 'image' | 'motion' | 'none'
  color: string
  color2: string
  angle: number
  assetId: number | null
  assetKind?: 'image' | 'video'
  motion: string | null
  dim: number // 0–80
}

export interface CustomCountdownDesign {
  id: string
  name: string
  background: CdBackground
  elements: CdElement[]
  /** Words shown in a timer box once the countdown reaches zero (stops at zero only). */
  endText: string
  updatedAt: number
}

export const CUSTOM_PREFIX = 'custom:'
export const MAX_CUSTOM_DESIGNS = 60
export const MAX_ELEMENTS = 30
export const customDesignId = (design: string | null | undefined): string | null => (typeof design === 'string' && design.startsWith(CUSTOM_PREFIX) ? design.slice(CUSTOM_PREFIX.length) : null)
export const findCustomDesign = (designs: readonly CustomCountdownDesign[] | undefined, design: string | null | undefined): CustomCountdownDesign | undefined => {
  const id = customDesignId(design)
  return id ? designs?.find((d) => d.id === id) : undefined
}

const HEX = /^#[0-9a-f]{6}$/i
const ID = /^[a-z0-9-]{1,40}$/i
const num = (v: unknown, lo: number, hi: number): boolean => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi
const str = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max

export function isCdElement(x: unknown): x is CdElement {
  if (typeof x !== 'object' || x === null) return false
  const e = x as Record<string, unknown>
  return typeof e.id === 'string' && ID.test(e.id) && ['text', 'timer', 'shape', 'progress'].includes(e.kind as string) && str(e.name, 60) &&
    num(e.x, -50, 150) && num(e.y, -50, 150) && num(e.w, 1, 200) && num(e.h, 1, 200) && str(e.text, 400) &&
    CD_TIMER_FORMATS.some((f) => f.id === e.format) && isFontName(e.fontFamily) && num(e.size, 1, 60) && typeof e.color === 'string' && HEX.test(e.color) &&
    typeof e.bold === 'boolean' && typeof e.italic === 'boolean' && typeof e.underline === 'boolean' && typeof e.uppercase === 'boolean' &&
    num(e.letterSpacing, -10, 100) && num(e.lineHeight, 70, 250) && ['left', 'center', 'right'].includes(e.align as string) && ['top', 'middle', 'bottom'].includes(e.vAlign as string) &&
    typeof e.shadow === 'boolean' && num(e.outline, 0, 30) && typeof e.outlineColor === 'string' && HEX.test(e.outlineColor) && num(e.opacity, 0, 100) && num(e.rotation, -180, 180) &&
    (e.fill === null || (typeof e.fill === 'string' && HEX.test(e.fill))) && num(e.fillOpacity, 0, 100) && num(e.radius, 0, 50) && num(e.border, 0, 20) && typeof e.borderColor === 'string' && HEX.test(e.borderColor) &&
    ['bar', 'ring', 'rect', 'ellipse'].includes(e.style as string) && typeof e.trackColor === 'string' && HEX.test(e.trackColor) &&
    (e.hidden === undefined || typeof e.hidden === 'boolean') && (e.when === undefined || ['always', 'running', 'ended'].includes(e.when as string))
}

export function isCdBackground(x: unknown): x is CdBackground {
  if (typeof x !== 'object' || x === null) return false
  const b = x as Record<string, unknown>
  return ['color', 'gradient', 'image', 'motion', 'none'].includes(b.kind as string) && typeof b.color === 'string' && HEX.test(b.color) && typeof b.color2 === 'string' && HEX.test(b.color2) &&
    num(b.angle, 0, 360) && (b.assetId === null || (typeof b.assetId === 'number' && Number.isInteger(b.assetId) && b.assetId > 0)) &&
    (b.assetKind === undefined || b.assetKind === 'image' || b.assetKind === 'video') && (b.motion === null || isMotionId(b.motion)) && num(b.dim, 0, 80)
}

export function isCustomDesign(x: unknown): x is CustomCountdownDesign {
  if (typeof x !== 'object' || x === null) return false
  const d = x as Record<string, unknown>
  return typeof d.id === 'string' && ID.test(d.id) && typeof d.name === 'string' && d.name.trim().length > 0 && d.name.length <= 60 && isCdBackground(d.background) &&
    Array.isArray(d.elements) && d.elements.length <= MAX_ELEMENTS && d.elements.every(isCdElement) && new Set(d.elements.map((e: CdElement) => e.id)).size === d.elements.length &&
    str(d.endText, 100) && num(d.updatedAt, 0, 1e15)
}

export function areCustomDesigns(x: unknown): x is CustomCountdownDesign[] {
  return Array.isArray(x) && x.length <= MAX_CUSTOM_DESIGNS && x.every(isCustomDesign) && new Set(x.map((d: CustomCountdownDesign) => d.id)).size === x.length
}

// ---------------------------------------------------------------- the time, written the way a box asks

/** The timer text for `ms` (negative = overtime) in a format; `{time}` in the box's words is replaced by it. */
export function cdTimeText(ms: number, format: CdTimerFormat, direction: 'down' | 'up' = 'down'): string {
  const neg = ms < 0
  const abs = Math.abs(ms)
  const total = direction === 'down' ? Math.ceil(abs / 1000) : Math.floor(abs / 1000)
  const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60
  const p2 = (n: number) => String(n).padStart(2, '0')
  const sign = neg && total > 0 ? '-' : ''
  switch (format) {
    case 'mm:ss': return `${sign}${p2(h * 60 + m)}:${p2(s)}`
    case 'h:mm:ss': return `${sign}${h}:${p2(m)}:${p2(s)}`
    case 'minutes': return `${sign}${p2(h * 60 + m)}`
    case 'seconds': return `${sign}${p2(s)}`
    case 'words': {
      const parts = [h ? `${h} h` : '', h || m ? `${m} min` : '', `${s} sec`].filter(Boolean)
      return `${sign}${parts.join(' ')}`
    }
    default: return `${sign}${h > 0 ? `${h}:${p2(m)}:${p2(s)}` : `${m}:${p2(s)}`}`
  }
}

/** What a timer box shows: its words with {time} replaced (no {time} in the words: the time alone, or the words then the time). */
export function timerBoxText(e: Pick<CdElement, 'text' | 'format'>, time: string): string {
  if (e.text.includes('{time}')) return e.text.split('{time}').join(time)
  return e.text.trim() ? `${e.text.trim()} ${time}` : time
}

/** Whether a box is drawn now. */
export const cdVisible = (e: Pick<CdElement, 'hidden' | 'when'>, ended: boolean): boolean => !e.hidden && (e.when === 'ended' ? ended : e.when === 'running' ? !ended : true)

// ---------------------------------------------------------------- new boxes and designs

let seq = 0
export const cdUid = (p: string): string => `${p}-${Date.now().toString(36)}${(seq++ % 1296).toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`

const BASE: Omit<CdElement, 'id' | 'kind' | 'name'> = {
  x: 20, y: 40, w: 60, h: 20, text: '', format: 'auto', fontFamily: 'Segoe UI', size: 8, color: '#ffffff', bold: false, italic: false, underline: false, uppercase: false,
  letterSpacing: 0, lineHeight: 115, align: 'center', vAlign: 'middle', shadow: true, outline: 0, outlineColor: '#000000', opacity: 100, rotation: 0,
  fill: null, fillOpacity: 100, radius: 0, border: 0, borderColor: '#ffffff', style: 'bar', trackColor: '#ffffff', when: 'always'
}

/** A new box of a kind, with sensible first values. */
export function newElement(kind: CdElementKind, over: Partial<CdElement> = {}): CdElement {
  const k: Record<CdElementKind, Partial<CdElement>> = {
    text: { name: 'Text', text: 'Starting soon', y: 22, h: 14, size: 7, bold: true },
    timer: { name: 'Timer', y: 38, h: 30, size: 22, bold: true, format: 'auto' },
    shape: { name: 'Shape', x: 25, y: 30, w: 50, h: 40, fill: '#000000', fillOpacity: 45, radius: 6, shadow: false, style: 'rect' },
    progress: { name: 'Progress', x: 25, y: 76, w: 50, h: 2.5, color: '#3aa6ff', trackColor: '#ffffff', style: 'bar', radius: 50, shadow: false }
  }
  return { ...BASE, ...k[kind], ...over, name: over.name ?? k[kind].name ?? 'Box', id: over.id ?? cdUid('e'), kind }
}

export const DEFAULT_CD_BACKGROUND: CdBackground = { kind: 'gradient', color: '#0b1220', color2: '#1e3a8a', angle: 135, assetId: null, motion: null, dim: 30 }

export function newDesign(name = 'My countdown', over: Partial<CustomCountdownDesign> = {}): CustomCountdownDesign {
  return {
    id: cdUid('cd'), name, background: { ...DEFAULT_CD_BACKGROUND }, endText: 'Welcome', updatedAt: Date.now(),
    elements: [newElement('text', { text: 'The service will begin in' }), newElement('timer')],
    ...over
  }
}

/** A copy with new ids, for "Duplicate" and for starting from a ready-made design. */
export function copyDesign(d: CustomCountdownDesign, name = `${d.name} copy`): CustomCountdownDesign {
  return { ...structuredClone(d), id: cdUid('cd'), name: name.slice(0, 60), elements: d.elements.map((e) => ({ ...structuredClone(e), id: cdUid('e') })), updatedAt: Date.now() }
}

/** Ready-made designs to start from (they are copied, never changed). */
export const STARTER_DESIGNS: CustomCountdownDesign[] = [
  {
    id: 'starter-classic', name: 'Classic centre', endText: 'Welcome', updatedAt: 0, background: { ...DEFAULT_CD_BACKGROUND },
    elements: [
      newElement('text', { id: 'cap', name: 'Caption', text: 'The service will begin in', y: 24, h: 12, size: 6, bold: false }),
      newElement('timer', { id: 'time', name: 'Timer', y: 37, h: 30, size: 24 }),
      newElement('progress', { id: 'bar', name: 'Progress bar', y: 74, h: 1.6, color: '#ffffff', trackColor: '#ffffff' })
    ]
  },
  {
    id: 'starter-card', name: 'Glass card', endText: 'Please take your seats', updatedAt: 0, background: { kind: 'gradient', color: '#1a1245', color2: '#7c3aed', angle: 120, assetId: null, motion: null, dim: 30 },
    elements: [
      newElement('shape', { id: 'card', name: 'Card', x: 22, y: 22, w: 56, h: 56, fill: '#ffffff', fillOpacity: 12, radius: 8, border: 3, borderColor: '#ffffff' }),
      newElement('text', { id: 'cap', name: 'Caption', text: 'WELCOME', x: 22, y: 28, w: 56, h: 10, size: 4.5, letterSpacing: 40, bold: true, color: '#e9ddff' }),
      newElement('timer', { id: 'time', name: 'Timer', x: 22, y: 38, w: 56, h: 26, size: 20, format: 'mm:ss' }),
      newElement('text', { id: 'sub', name: 'Under the time', text: 'until we begin', x: 22, y: 64, w: 56, h: 8, size: 3.6, italic: true, color: '#e9ddff', bold: false })
    ]
  },
  {
    id: 'starter-lower', name: 'Lower bar', endText: 'Starting now', updatedAt: 0, background: { kind: 'color', color: '#000000', color2: '#000000', angle: 0, assetId: null, motion: null, dim: 0 },
    elements: [
      newElement('shape', { id: 'band', name: 'Band', x: 0, y: 76, w: 100, h: 16, fill: '#0b1220', fillOpacity: 85, radius: 0 }),
      newElement('progress', { id: 'bar', name: 'Progress bar', x: 0, y: 92, w: 100, h: 1, radius: 0, color: '#ff4d6d', trackColor: '#0b1220' }),
      newElement('text', { id: 'cap', name: 'Caption', text: 'Service starts in', x: 5, y: 76, w: 50, h: 16, size: 5, align: 'left', bold: true }),
      newElement('timer', { id: 'time', name: 'Timer', x: 55, y: 76, w: 40, h: 16, size: 9, align: 'right', format: 'mm:ss' })
    ]
  },
  {
    id: 'starter-split', name: 'Minutes and seconds', endText: 'Welcome', updatedAt: 0, background: { kind: 'gradient', color: '#04121f', color2: '#0f766e', angle: 160, assetId: null, motion: null, dim: 30 },
    elements: [
      newElement('text', { id: 'cap', name: 'Caption', text: 'STARTING SOON', y: 18, h: 10, size: 5, letterSpacing: 30, bold: true, color: '#99f6e4' }),
      newElement('shape', { id: 'tile1', name: 'Minutes tile', x: 22, y: 32, w: 26, h: 34, fill: '#000000', fillOpacity: 35, radius: 10 }),
      newElement('shape', { id: 'tile2', name: 'Seconds tile', x: 52, y: 32, w: 26, h: 34, fill: '#000000', fillOpacity: 35, radius: 10 }),
      newElement('timer', { id: 'min', name: 'Minutes', x: 22, y: 32, w: 26, h: 28, size: 18, format: 'minutes' }),
      newElement('timer', { id: 'sec', name: 'Seconds', x: 52, y: 32, w: 26, h: 28, size: 18, format: 'seconds' }),
      newElement('text', { id: 'mlab', name: 'MIN label', text: 'MIN', x: 22, y: 58, w: 26, h: 7, size: 3, letterSpacing: 30, color: '#99f6e4', shadow: false }),
      newElement('text', { id: 'slab', name: 'SEC label', text: 'SEC', x: 52, y: 58, w: 26, h: 7, size: 3, letterSpacing: 30, color: '#99f6e4', shadow: false })
    ]
  },
  {
    id: 'starter-ring', name: 'Ring', endText: 'Welcome', updatedAt: 0, background: { kind: 'color', color: '#060a18', color2: '#060a18', angle: 0, assetId: null, motion: null, dim: 0 },
    elements: [
      newElement('progress', { id: 'ring', name: 'Ring', x: 34.2, y: 20, w: 31.6, h: 56.2, style: 'ring', color: '#ff1744', trackColor: '#ffffff', border: 12 }),
      newElement('timer', { id: 'time', name: 'Timer', x: 34.2, y: 20, w: 31.6, h: 56.2, size: 13 }),
      newElement('text', { id: 'cap', name: 'Caption', text: 'PLEASE TAKE YOUR SEATS', y: 82, h: 8, size: 3.4, letterSpacing: 25, color: '#9db4e0', shadow: false })
    ]
  }
]

/** Moves and sizes a box so it stays on the screen; also rounds to half percents. */
export function clampElementBox(e: Pick<CdElement, 'x' | 'y' | 'w' | 'h'>): Pick<CdElement, 'x' | 'y' | 'w' | 'h'> {
  const r = (n: number) => Math.round(n * 2) / 2
  const w = Math.min(100, Math.max(1, r(e.w))), h = Math.min(100, Math.max(1, r(e.h)))
  return { w, h, x: Math.min(100 - w, Math.max(0, r(e.x))), y: Math.min(100 - h, Math.max(0, r(e.y))) }
}

/** Lines a box up with the screen: 'left' | 'hcenter' | 'right' | 'top' | 'vcenter' | 'bottom'. */
export function alignOnScreen(e: Pick<CdElement, 'x' | 'y' | 'w' | 'h'>, where: 'left' | 'hcenter' | 'right' | 'top' | 'vcenter' | 'bottom'): { x: number; y: number } {
  switch (where) {
    case 'left': return { x: 0, y: e.y }
    case 'hcenter': return { x: Math.round((100 - e.w) * 5) / 10, y: e.y }
    case 'right': return { x: 100 - e.w, y: e.y }
    case 'top': return { x: e.x, y: 0 }
    case 'vcenter': return { x: e.x, y: Math.round((100 - e.h) * 5) / 10 }
    case 'bottom': return { x: e.x, y: 100 - e.h }
  }
}
