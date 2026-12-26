/**
 * Round 179: what the slide designer does to objects, without any screen: moving several at once, lining up, spreading out, groups,
 * layers, pasting, recolouring, layouts and animations. Every function takes a slide's objects and gives new ones back.
 */
import { DEFAULT_FILL, shapeLabel, type ElementFx, type Fill, type ShapeKind } from './design'
import { ELEMENT_ANIMATIONS, EXIT_ANIMATIONS, MAX_ANIM_DELAY_MS, MAX_FOLLOW, PATH_POINTS, type AnimEase, type AnimFollow, type ElementAnimation, type ElementAnimType, type EmphasisType } from './animation'
import { bgGradient, EFFECT_USES_COLOR, parseBgGradient, resolveFormat } from './format'
import { layoutElements, placeBox } from './slideElements'
import { iconLabel } from './slideIcons'
import type { PresSlide, SlideElement, TextEffect, TextFormat } from './types'
import { plainText } from './richText'

export interface Rect { x: number; y: number; w: number; h: number }
type Els = SlideElement[]
const r1 = (n: number): number => Math.round(n * 10) / 10

/** The name of an object in lists: its own, its words, or what it is. */
export function elementLabel(e: SlideElement): string {
  if (e.name) return e.name
  if (e.kind === 'text') return plainText(e.text).trim().split('\n')[0].slice(0, 40) || 'Empty text box'
  if (e.kind === 'shape') return e.shape === 'icon' ? iconLabel(e.icon ?? 'Icon') : shapeLabel(e.shape)
  return e.kind === 'camera' ? 'Camera' : e.kind === 'web' ? 'Web page' : 'Picture'
}

/** The box around objects as they stand on the slide, turned ones included. `aspect`: slide width ÷ height. */
export function boundsOf(els: readonly SlideElement[], aspect = 16 / 9): Rect | null {
  if (els.length === 0) return null
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const e of els) {
    const t = ((e.fx?.rotate ?? 0) * Math.PI) / 180, c = Math.abs(Math.cos(t)), s = Math.abs(Math.sin(t))
    const w = e.w * c + (e.h * s) / aspect, h = e.h * c + e.w * s * aspect
    const cx = e.x + e.w / 2, cy = e.y + e.h / 2
    x0 = Math.min(x0, cx - w / 2); x1 = Math.max(x1, cx + w / 2); y0 = Math.min(y0, cy - h / 2); y1 = Math.max(y1, cy + h / 2)
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}

const change = (els: Els, ids: ReadonlySet<string> | readonly string[], fn: (e: SlideElement) => SlideElement): Els => {
  const set = ids instanceof Set ? ids as ReadonlySet<string> : new Set(ids as readonly string[])
  return els.map((e) => (set.has(e.id) ? fn(e) : e))
}
/** What Ctrl+A picks: every object that can be seen, in the order they are drawn. */
export const allObjects = (els: Els): string[] => els.filter((e) => !e.hidden).map((e) => e.id)
export const patchMany = (els: Els, ids: readonly string[], patch: Partial<SlideElement>): Els => change(els, ids, (e) => ({ ...e, ...patch }))
/** Changes some looks and keeps the others; a value of undefined takes one away. */
export const patchFx = (els: Els, ids: readonly string[], fx: ElementFx): Els => change(els, ids, (e) => ({ ...e, fx: { ...e.fx, ...fx } }))
export const patchFormat = (els: Els, ids: readonly string[], f: Partial<TextFormat>): Els => change(els, ids, (e) => (e.kind === 'text' ? { ...e, format: { ...(e.format ?? {}), ...f } } : e))

/** Picking one object of a group picks them all. */
export function withGroups(els: readonly SlideElement[], ids: readonly string[]): string[] {
  const groups = new Set(els.filter((e) => ids.includes(e.id) && e.groupId).map((e) => e.groupId))
  return els.filter((e) => ids.includes(e.id) || (e.groupId && groups.has(e.groupId))).map((e) => e.id)
}
export const groupElements = (els: Els, ids: readonly string[], groupId: string): Els => {
  if (ids.length < 2) return els
  // Objects of a group sit next to each other in the layers, where the front one was.
  const set = new Set(ids), last = els.reduce((m, e, i) => (set.has(e.id) ? i : m), 0)
  const inside = els.filter((e) => set.has(e.id)).map((e) => ({ ...e, groupId }))
  return [...els.slice(0, last + 1).filter((e) => !set.has(e.id)), ...inside, ...els.slice(last + 1)]
}
export const ungroupElements = (els: Els, ids: readonly string[]): Els => change(els, ids, ({ groupId: _g, ...e }) => e)

/** Moves objects together. The whole selection stops where one of them would leave the slide completely. */
export function moveMany(els: Els, start: ReadonlyMap<string, Rect>, dx: number, dy: number): Els {
  return els.map((e) => { const s = start.get(e.id); return s ? { ...e, ...placeBox({ ...s, x: s.x + dx, y: s.y + dy }) } : e })
}
/** Degrees between -180 and 180. */
const level = (d: number): number => ((((d + 180) % 360) + 360) % 360) - 180
const turn = (e: SlideElement): number => e.fx?.rotate ?? 0
/**
 * Round 191: how far the frame around several objects is turned. Objects that all stand at one angle have a frame at that angle.
 * Otherwise the frame has turned as far as the objects have turned together since `base` (their angles while the frame was level);
 * null when they were turned one by one, so there is no such angle.
 */
export function commonTurn(els: readonly SlideElement[], base?: ReadonlyMap<string, number>): number | null {
  if (els.length === 0) return 0
  const first = turn(els[0])
  if (els.every((e) => Math.abs(level(turn(e) - first)) < 0.05)) return first
  if (!base || !els.every((e) => base.has(e.id))) return null
  const d = level(first - base.get(els[0].id)!)
  return els.every((e) => Math.abs(level(turn(e) - base.get(e.id)! - d)) < 0.15) ? d : null
}
/** The tightest box around objects with its sides turned by `degrees`; to be drawn turned about its own middle, as an object is. */
export function frameOf(els: readonly SlideElement[], degrees: number, aspect = 16 / 9): Rect | null {
  if (els.length === 1) return { x: els[0].x, y: els[0].y, w: els[0].w, h: els[0].h }
  if (els.length === 0 || degrees % 360 === 0) return boundsOf(els, aspect)
  const t = (degrees * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t)
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const e of els) {
    const u = (e.x + e.w / 2) * aspect, v = e.y + e.h / 2, lx = u * c + v * s, ly = -u * s + v * c
    const r = ((turn(e) - degrees) * Math.PI) / 180, rc = Math.abs(Math.cos(r)), rs = Math.abs(Math.sin(r))
    const hw = (e.w * aspect * rc + e.h * rs) / 2, hh = (e.h * rc + e.w * aspect * rs) / 2
    x0 = Math.min(x0, lx - hw); x1 = Math.max(x1, lx + hw); y0 = Math.min(y0, ly - hh); y1 = Math.max(y1, ly + hh)
  }
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, w = (x1 - x0) / aspect, h = y1 - y0
  return { x: (mx * c - my * s) / aspect - w / 2, y: mx * s + my * c - h / 2, w, h }
}
/** An object at a slant inside the frame cannot be stretched one way (it would no longer be a rectangle): such a selection keeps its shape. */
export const slanted = (els: Iterable<SlideElement>, degrees: number): boolean => [...els].some((e) => { const r = Math.abs(level(turn(e) - degrees)) % 90; return Math.min(r, 90 - r) > 0.5 })
/**
 * Fits objects from one box into another (resizing a selection), along the sides of a frame turned by `degrees`. Words grow with it
 * when the shape of the box stays the same.
 */
export function scaleMany(els: Els, start: ReadonlyMap<string, SlideElement>, from: Rect, to: Rect, words: boolean, baseScale = 100, degrees = 0, aspect = 16 / 9): Els {
  const kx = to.w / Math.max(0.1, from.w), ky = to.h / Math.max(0.1, from.h)
  const t = (degrees * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t)
  return els.map((e) => {
    const o = start.get(e.id)
    if (!o) return e
    const dx = (o.x + o.w / 2 - from.x - from.w / 2) * aspect, dy = o.y + o.h / 2 - from.y - from.h / 2
    const lx = (dx * c + dy * s) * kx, ly = (-dx * s + dy * c) * ky
    const r = ((turn(o) - degrees) * Math.PI) / 180, rc = Math.cos(r), rs = Math.sin(r)
    const w = o.w * Math.hypot(kx * rc, ky * rs), kh = Math.hypot(kx * rs, ky * rc), h = o.h * kh
    const box = placeBox({ w, h, x: to.x + to.w / 2 + (lx * c - ly * s) / aspect - w / 2, y: to.y + to.h / 2 + lx * s + ly * c - h / 2 })
    const scale = o.kind === 'text' && words ? { format: { ...(o.format ?? {}), fontScale: Math.min(2000, Math.max(15, Math.round((o.format?.fontScale ?? baseScale) * kh))) } } : {}
    return { ...e, ...box, ...scale }
  })
}

/** Where the round turn handle stands, in pixels of the slide as shown: `at` is its middle. */
export type TurnSide = 'bottom' | 'right' | 'left' | 'top' | 'inside'
export interface Room { l: number; t: number; r: number; b: number }
export const TURN_R = 13
/** From the side of the frame to the middle of the turn handle: clear of the resize handle on that side. */
export const TURN_GAP = 30
/**
 * Round 191: the turn handle is at the bottom of the object and goes round with it. Where that place cannot be reached (`room`: how
 * far around the slide, in pixels, the pointer can go), it is on the right, then left, then top, and for an object larger than
 * everything it waits just inside. `side` keeps it where it is during a drag.
 */
export function turnHandle(box: Rect, degrees: number, W: number, H: number, room: Room, out: readonly [number, number] = [0, 0], side?: TurnSide): { side: TurnSide; at: { x: number; y: number } } {
  const t = (degrees * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t)
  const cx = ((box.x + box.w / 2) * W) / 100, cy = ((box.y + box.h / 2) * H) / 100
  const X = (box.w * W) / 200 + out[0] + TURN_GAP, Y = (box.h * H) / 200 + out[1] + TURN_GAP
  const put = (k: TurnSide): { x: number; y: number } => { const [lx, ly] = k === 'right' ? [X, 0] : k === 'left' ? [-X, 0] : k === 'top' ? [0, -Y] : [0, Y]; return { x: cx + lx * c - ly * s, y: cy + lx * s + ly * c } }
  const fits = (p: { x: number; y: number }): boolean => p.x - TURN_R >= -room.l && p.x + TURN_R <= W + room.r && p.y - TURN_R >= -room.t && p.y + TURN_R <= H + room.b
  const use = side ?? (['bottom', 'right', 'left', 'top'] as const).find((k) => fits(put(k))) ?? 'inside'
  const p = put(use)
  if (use !== 'inside') return { side: use, at: p }
  const clamp = (v: number, lo: number, hi: number): number => Math.min(Math.max(lo, hi), Math.max(lo, v)), IN = TURN_R + 14
  // The middle of the part that can be seen, not under the handle that waits at the edge.
  const b = { l: Math.max(0, (box.x * W) / 100), r: Math.min(W, ((box.x + box.w) * W) / 100) }
  return { side: 'inside', at: { x: clamp(degrees % 180 === 0 ? (b.l + b.r) / 2 : p.x, IN, W - IN), y: clamp(p.y, IN, H - IN) } }
}
/** Pixels to move the resize handles outwards on an object too small for eight of them, so that none covers another. */
export const handleRoom = (widthPx: number, heightPx: number): [number, number] => [Math.max(0, (38 - widthPx) / 2), Math.max(0, (38 - heightPx) / 2)]

export type AlignTo = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom'
/** One object lines up with the slide; several line up with each other (or, with `slide`, with the slide together). */
export function alignElements(els: Els, ids: readonly string[], to: AlignTo, aspect = 16 / 9, slide = false): Els {
  const picked = els.filter((e) => ids.includes(e.id) && !e.locked)
  const area: Rect = picked.length > 1 && !slide ? boundsOf(picked, aspect)! : { x: 0, y: 0, w: 100, h: 100 }
  // A group moves as one thing.
  const units = new Map<string, SlideElement[]>()
  for (const e of picked) { const k = e.groupId ?? e.id; units.set(k, [...(units.get(k) ?? []), e]) }
  const whole = units.size === 1 && !slide ? { x: 0, y: 0, w: 100, h: 100 } : area
  const shift = new Map<string, [number, number]>()
  for (const u of units.values()) {
    const b = boundsOf(u, aspect)!
    const dx = to === 'left' ? whole.x - b.x : to === 'center' ? whole.x + whole.w / 2 - b.x - b.w / 2 : to === 'right' ? whole.x + whole.w - b.x - b.w : 0
    const dy = to === 'top' ? whole.y - b.y : to === 'middle' ? whole.y + whole.h / 2 - b.y - b.h / 2 : to === 'bottom' ? whole.y + whole.h - b.y - b.h : 0
    for (const e of u) shift.set(e.id, [dx, dy])
  }
  return els.map((e) => { const s = shift.get(e.id); return s ? { ...e, ...placeBox({ x: e.x + s[0], y: e.y + s[1], w: e.w, h: e.h }) } : e })
}
/** The same gap between three objects or more; the outer two stay where they are. */
export function distributeElements(els: Els, ids: readonly string[], axis: 'x' | 'y'): Els {
  const size = axis === 'x' ? 'w' : 'h'
  const picked = els.filter((e) => ids.includes(e.id) && !e.locked).sort((a, b) => a[axis] + a[size] / 2 - b[axis] - b[size] / 2)
  if (picked.length < 3) return els
  const first = picked[0], last = picked[picked.length - 1]
  const gap = (last[axis] + last[size] - first[axis] - picked.reduce((n, e) => n + e[size], 0)) / (picked.length - 1)
  const at = new Map<string, number>()
  let p = first[axis]
  for (const e of picked) { at.set(e.id, p); p += e[size] + gap }
  return els.map((e) => (at.has(e.id) && e.id !== first.id && e.id !== last.id ? { ...e, [axis]: r1(at.get(e.id)!) } : e))
}

export type OrderTo = 'front' | 'back' | 'forward' | 'backward'
export function orderElements(els: Els, ids: readonly string[], to: OrderTo): Els {
  const set = new Set(ids), mine = els.filter((e) => set.has(e.id)), rest = els.filter((e) => !set.has(e.id))
  if (mine.length === 0 || rest.length === 0) return els
  if (to === 'front') return [...rest, ...mine]
  if (to === 'back') return [...mine, ...rest]
  const next = [...els]
  if (to === 'forward') { for (let i = next.length - 2; i >= 0; i--) if (set.has(next[i].id) && !set.has(next[i + 1].id)) [next[i], next[i + 1]] = [next[i + 1], next[i]] }
  else for (let i = 1; i < next.length; i++) if (set.has(next[i].id) && !set.has(next[i - 1].id)) [next[i], next[i - 1]] = [next[i - 1], next[i]]
  return next
}
/** Puts an object at a place in the layers: `index` counts from the front (the top of the list). */
export function layerTo(els: Els, id: string, index: number): Els {
  const e = els.find((x) => x.id === id)
  if (!e) return els
  const rest = els.filter((x) => x.id !== id).reverse()
  rest.splice(Math.min(rest.length, Math.max(0, index)), 0, e)
  return rest.reverse()
}

/** Copies with ids and groups of their own, a little lower and to the right unless they come to another slide. */
export function copyElements(src: readonly SlideElement[], newId: () => string, offset = 2): Els {
  const groups = new Map<string, string>()
  return src.map((e) => {
    let groupId: string | undefined
    if (e.groupId) { if (!groups.has(e.groupId)) groups.set(e.groupId, newId()); groupId = groups.get(e.groupId) }
    const { groupId: _g, locked: _l, ...rest } = e
    return { ...rest, id: newId(), ...(groupId ? { groupId } : {}), ...(offset ? placeBox({ x: e.x + offset, y: e.y + offset * 1.5, w: e.w, h: e.h }) : {}) }
  })
}

// ---------------------------------------------------------------- new objects
export const blankElement = (id: string, kind: SlideElement['kind'], box: Rect): SlideElement => ({ id, kind, ...box, text: '', format: null, assetId: null, fit: 'cover' })
const TALL: Partial<Record<ShapeKind, number>> = { cross: 0.7, bookmark: 0.62, drop: 0.78, arch: 0.7, shield: 0.85, candle: 0.62, cup: 0.72, tree: 0.85, bell: 0.92, flame: 0.75, 'cross-ring': 0.72, bolt: 0.68 }
const WIDE: Partial<Record<ShapeKind, number>> = { banner: 3.4, tag: 2, hills: 4, zigzag: 9, waves: 2.2, bars: 2.2, bunting: 4.5, brush: 2.8, ticket: 1.8, flag: 2, 'half-ring': 2, sunrise: 2, rainbow: 2, tab: 2, callout: 1.7, bubble: 1.3, shout: 1.35, 'double-frame': 1.78, confetti: 1.78, grid: 1.78, checks: 1.6, fish: 1.7, mountain: 1.5, book: 1.4, dove: 1.15, crown: 1.3, gem: 1.15, ribbon: 4.2, divider: 9, wave: 4, swash: 5, 'block-arrow': 1.8, 'block-arrow2': 2.2, pointer: 2, speech: 1.35, thought: 1.3, cloud: 1.5, parallelogram: 1.8, trapezoid: 1.6, frame: 1.78, corners: 1.78, half: 2, stripes: 1.6, dots: 1.4, rect: 1.6, rounded: 1.6, slant: 1.4 }
/** A shape in the middle of the slide, in proportions that suit it (a star is as wide as it is tall). */
export function newShape(id: string, shape: ShapeKind, aspect = 16 / 9, icon?: string): SlideElement {
  if (shape === 'line') return { ...blankElement(id, 'shape', { x: 30, y: 47, w: 40, h: 6 }), shape, fill: { type: 'solid', color: '#ffffff' }, line: { w: 6, dash: 'solid', start: 'none', end: 'none' } }
  const ratio = TALL[shape] ?? WIDE[shape] ?? 1
  const h = shape === 'icon' ? 22 : ratio > 3 ? 14 : ratio > 1 ? 34 : 38, w = Math.min(90, (h * ratio) / aspect)
  const box = { x: r1((100 - w) / 2), y: r1((100 - h) / 2), w: r1(w), h: r1(h) }
  if (shape === 'icon') return { ...blankElement(id, 'shape', box), shape, icon: icon ?? 'star', fill: { type: 'solid', color: '#ffffff' }, line: { w: 18, dash: 'solid', start: 'none', end: 'none' } }
  const plain = ['divider', 'corners', 'frame', 'dots', 'rays', 'stripes', 'swash', 'double-frame', 'grid', 'waves', 'zigzag', 'bars', 'target'].includes(shape)
  return { ...blankElement(id, 'shape', box), shape, fill: plain ? { type: 'solid', color: '#ffffff' } : { ...DEFAULT_FILL }, ...(shape === 'rounded' ? { fx: { radius: 18, even: true } } : {}) }
}

/** The part of a picture that shows, as a crop, when it fills its box: so cropping starts from what is seen. `ratio`: picture width ÷ height; `boxRatio`: the box's, in pixels. */
export function coverCrop(ratio: number, boxRatio: number): { l: number; t: number; r: number; b: number } {
  if (!(ratio > 0) || !(boxRatio > 0)) return { l: 0, t: 0, r: 0, b: 0 }
  if (ratio > boxRatio) { const c = (1 - boxRatio / ratio) / 2; return { l: c, t: 0, r: c, b: 0 } }
  const c = (1 - ratio / boxRatio) / 2
  return { l: 0, t: c, r: 0, b: c }
}
/** Moves one side (or corner) of a crop: the picture stays where it is on the slide, only the window over it changes. Amounts in shares of the box. */
export function cropBy(e: SlideElement, dl: number, dt: number, dr: number, db: number): Pick<SlideElement, 'x' | 'y' | 'w' | 'h' | 'crop'> {
  const c = e.crop ?? { l: 0, t: 0, r: 0, b: 0 }
  const W = e.w / Math.max(0.02, 1 - c.l - c.r), H = e.h / Math.max(0.02, 1 - c.t - c.b) // the whole picture, in percent of the slide
  const lim = (v: number, other: number): number => Math.min(0.95 - other, Math.max(0, v))
  const l = lim(c.l + (dl * e.w) / W, c.r), r = lim(c.r + (dr * e.w) / W, l), t = lim(c.t + (dt * e.h) / H, c.b), b = lim(c.b + (db * e.h) / H, t)
  const x0 = e.x - c.l * W, y0 = e.y - c.t * H
  const q = (v: number): number => Math.round(v * 10000) / 10000
  return { x: r1(x0 + l * W), y: r1(y0 + t * H), w: Math.max(1, r1((1 - l - r) * W)), h: Math.max(1, r1((1 - t - b) * H)), crop: { l: q(l), t: q(t), r: q(r), b: q(b) } }
}

/** A new size and place worked out along a turned object's own sides, moved so that its other sides stay where they are on the slide. */
export function turnedPlace(from: Rect, to: Rect, degrees: number, aspect = 16 / 9): Rect {
  if (degrees % 360 === 0) return to
  const t = (degrees * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t)
  const dx = (to.x + to.w / 2 - from.x - from.w / 2) * aspect, dy = to.y + to.h / 2 - from.y - from.h / 2
  return { w: to.w, h: to.h, x: from.x + from.w / 2 + (dx * c - dy * s) / aspect - to.w / 2, y: from.y + from.h / 2 + dx * s + dy * c - to.h / 2 }
}
/** Turns objects together about the middle of `about`, by `degrees` from where they started. */
export function rotateMany(els: Els, start: ReadonlyMap<string, SlideElement>, about: Rect, degrees: number, aspect = 16 / 9): Els {
  const t = (degrees * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t), mx = about.x + about.w / 2, my = about.y + about.h / 2
  return els.map((e) => {
    const o = start.get(e.id)
    if (!o) return e
    const dx = (o.x + o.w / 2 - mx) * aspect, dy = o.y + o.h / 2 - my
    const turn = ((((o.fx?.rotate ?? 0) + degrees + 180) % 360) + 360) % 360 - 180
    const place = start.size === 1 ? {} : placeBox({ w: o.w, h: o.h, x: mx + (dx * c - dy * s) / aspect - o.w / 2, y: my + dx * s + dy * c - o.h / 2 })
    return { ...e, ...place, fx: { ...e.fx, rotate: Math.round(turn * 10) / 10 || undefined } }
  })
}

/**
 * Takes away a plain background: everything of the edge's colour that can be reached from the edge becomes see-through. `rgba` is
 * changed in place. Gives the share of the picture that was cleared. It cannot tell a person from a busy room; it is for logos,
 * drawings and pictures on one colour.
 */
export function clearPlainBackground(rgba: Uint8ClampedArray, w: number, h: number, tolerance = 32): number {
  if (w < 2 || h < 2) return 0
  // The background colour is the one most of the edge has.
  const count = new Map<number, number>()
  const key = (i: number): number => (rgba[i] >> 4 << 8) | (rgba[i + 1] >> 4 << 4) | (rgba[i + 2] >> 4)
  const edge: number[] = []
  for (let x = 0; x < w; x++) edge.push(x, (h - 1) * w + x)
  for (let y = 1; y < h - 1; y++) edge.push(y * w, y * w + w - 1)
  for (const p of edge) if (rgba[p * 4 + 3] > 200) { const k = key(p * 4); count.set(k, (count.get(k) ?? 0) + 1) }
  let best = -1, most = 0
  for (const [k, n] of count) if (n > most) { most = n; best = k }
  if (best < 0) return 0
  let r = 0, g = 0, b = 0, n = 0
  for (const p of edge) if (key(p * 4) === best) { r += rgba[p * 4]; g += rgba[p * 4 + 1]; b += rgba[p * 4 + 2]; n++ }
  r /= n; g /= n; b /= n
  const far = (p: number): number => Math.max(Math.abs(rgba[p * 4] - r), Math.abs(rgba[p * 4 + 1] - g), Math.abs(rgba[p * 4 + 2] - b))
  const seen = new Uint8Array(w * h), stack = new Int32Array(w * h)
  let top = 0, cleared = 0
  for (const p of edge) if (!seen[p] && far(p) <= tolerance) { seen[p] = 1; stack[top++] = p }
  while (top > 0) {
    const p = stack[--top], x = p % w
    rgba[p * 4 + 3] = 0; cleared++
    if (x > 0 && !seen[p - 1] && far(p - 1) <= tolerance) { seen[p - 1] = 1; stack[top++] = p - 1 }
    if (x < w - 1 && !seen[p + 1] && far(p + 1) <= tolerance) { seen[p + 1] = 1; stack[top++] = p + 1 }
    if (p >= w && !seen[p - w] && far(p - w) <= tolerance) { seen[p - w] = 1; stack[top++] = p - w }
    if (p < w * (h - 1) && !seen[p + w] && far(p + w) <= tolerance) { seen[p + w] = 1; stack[top++] = p + w }
  }
  // Points next to the cleared part are half background: they fade by how much of it they still have, so no coloured rim stays.
  for (let p = 0; p < w * h; p++) {
    if (seen[p]) continue
    const x = p % w
    if (!((x > 0 && seen[p - 1]) || (x < w - 1 && seen[p + 1]) || (p >= w && seen[p - w]) || (p < w * (h - 1) && seen[p + w]))) continue
    const d = far(p)
    if (d < tolerance * 3) rgba[p * 4 + 3] = Math.round(rgba[p * 4 + 3] * (d - tolerance) / (tolerance * 2))
  }
  return cleared / (w * h)
}

// ---------------------------------------------------------------- colours
export interface Palette { id: string; name: string; bg: string; bg2: string; text: string; accent: string; soft: string }
/** Colour sets made for this app: a ground of two colours, the words, an accent and a softer one. */
export const PALETTES: Palette[] = [
  { id: 'midnight', name: 'Midnight gold', bg: '#0b1530', bg2: '#1c2f5c', text: '#ffffff', accent: '#f2b84b', soft: '#93a9d6' },
  { id: 'prism', name: 'Prism', bg: '#10141f', bg2: '#25304a', text: '#f3f6ff', accent: '#19c98a', soft: '#8b94a9' },
  { id: 'dawn', name: 'Dawn', bg: '#3b1d4a', bg2: '#d9674e', text: '#fff7ef', accent: '#ffd27a', soft: '#f3b59b' },
  { id: 'olive', name: 'Olive grove', bg: '#20291c', bg2: '#4d5f3a', text: '#f8f6ea', accent: '#d8b45a', soft: '#aebb95' },
  { id: 'ocean', name: 'Deep ocean', bg: '#04283a', bg2: '#0b6e86', text: '#f1fbff', accent: '#67e3d3', soft: '#8dc4d4' },
  { id: 'wine', name: 'Wine', bg: '#2a0d18', bg2: '#7a1f3d', text: '#fff4f1', accent: '#e8a87c', soft: '#d295a5' },
  { id: 'linen', name: 'Linen', bg: '#f6f0e4', bg2: '#e4d6bd', text: '#2f2a24', accent: '#a0522d', soft: '#8b7b66' },
  { id: 'sky', name: 'Morning sky', bg: '#e8f4fd', bg2: '#b7dcf5', text: '#12324a', accent: '#e2703a', soft: '#5f87a1' },
  { id: 'lilac', name: 'Lilac', bg: '#f3eefb', bg2: '#d6c5f0', text: '#33214f', accent: '#8b4fd1', soft: '#8272a0' },
  { id: 'mint', name: 'Mint', bg: '#eaf7f0', bg2: '#bfe6d2', text: '#123a2b', accent: '#0f8a5f', soft: '#5e8d79' },
  { id: 'mono', name: 'Black and white', bg: '#000000', bg2: '#2b2b2b', text: '#ffffff', accent: '#ffffff', soft: '#9a9a9a' },
  { id: 'ember', name: 'Ember', bg: '#160a06', bg2: '#5b1f0c', text: '#fff1e4', accent: '#ff7a2f', soft: '#c99a80' },
  // Round 193
  { id: 'royal', name: 'Royal purple', bg: '#1d0f3d', bg2: '#4a2a86', text: '#ffffff', accent: '#ffc857', soft: '#c0aee6' },
  { id: 'forest', name: 'Forest', bg: '#0d2119', bg2: '#1f5138', text: '#f3fbf5', accent: '#f4c95d', soft: '#a0c7af' },
  { id: 'noel', name: 'Christmas red', bg: '#3a0a10', bg2: '#8c1c26', text: '#fff8ef', accent: '#f3c96b', soft: '#e3b0a8' },
  { id: 'winter', name: 'Winter night', bg: '#0a1a33', bg2: '#27507e', text: '#f4faff', accent: '#bfe6ff', soft: '#9dbbd9' },
  { id: 'easter', name: 'Easter morning', bg: '#fff6e8', bg2: '#ffdcae', text: '#4a2b16', accent: '#b8481f', soft: '#8c6a50' },
  { id: 'teal', name: 'Teal and coral', bg: '#063b3f', bg2: '#0c5f63', text: '#f5fffd', accent: '#ff9478', soft: '#93cbc6' },
  { id: 'graphite', name: 'Graphite', bg: '#1b1d21', bg2: '#3a3e46', text: '#f7f8fa', accent: '#ffb020', soft: '#aab0bb' },
  { id: 'electric', name: 'Electric', bg: '#0b0b1f', bg2: '#2a1a6b', text: '#ffffff', accent: '#3ee6ff', soft: '#a9a4e0' },
  { id: 'berry', name: 'Berry', bg: '#3a0b34', bg2: '#7d1f62', text: '#fff5fb', accent: '#ffb3d1', soft: '#d9a0c4' },
  { id: 'harvest', name: 'Harvest', bg: '#3a2008', bg2: '#77450f', text: '#fff9ec', accent: '#ffcf5c', soft: '#dcb98a' },
  { id: 'paper', name: 'White paper', bg: '#ffffff', bg2: '#e9edf3', text: '#1b2230', accent: '#1f5fd0', soft: '#5f6b80' },
  { id: 'blush', name: 'Blush', bg: '#fdf1f0', bg2: '#f6d2d0', text: '#4b1f28', accent: '#b23a57', soft: '#8c5f68' },
  { id: 'sand', name: 'Desert sand', bg: '#faf3e6', bg2: '#ecd2a4', text: '#3d2b14', accent: '#8f4a12', soft: '#7d6748' },
  { id: 'sage', name: 'Sage', bg: '#f1f5ec', bg2: '#cfdcc0', text: '#25331c', accent: '#4f7230', soft: '#64745a' }
]
const lum = (hex: string): number => { const n = parseInt(hex.slice(1), 16); return (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255 }
const sat = (hex: string): number => { const n = parseInt(hex.slice(1), 16), a = [n >> 16, (n >> 8) & 255, n & 255]; return Math.max(...a) - Math.min(...a) }
/** Round 193: how well one colour is read on another (1 = not at all, 21 = black on white), as the web's accessibility rules count it. */
export function contrast(a: string, b: string): number {
  const l = (hex: string): number => { const n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4 }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] }
  const x = l(a), y = l(b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}
/** Words on a card or a label that can no longer be read in the new colours take the palette's colour that is read best there. */
function readable(els: Els, p: Palette): Els {
  return els.map((e, i) => {
    const c = e.format?.color
    if (e.kind !== 'text' || !c) return e
    const x = e.x + e.w / 2, y = e.y + e.h / 2
    const under = els.slice(0, i).reverse().find((o) => o.kind === 'shape' && o.shape !== 'line' && o.shape !== 'icon' && o.fill?.type === 'solid' && !o.hidden && (o.fx?.opacity ?? 100) >= 60 && x > o.x && x < o.x + o.w && y > o.y && y < o.y + o.h)
    if (under?.fill?.type !== 'solid') return e
    const on = under.fill.color
    if (contrast(c, on) >= 3) return e
    const best = [p.text, p.bg, p.bg2].sort((a, b) => contrast(b, on) - contrast(a, on))[0]
    return contrast(best, on) > contrast(c, on) ? { ...e, format: { ...e.format, color: best } } : e
  })
}
/**
 * A slide in another set of colours. A design made here says which colour is which (`from`); otherwise the words take the text
 * colour, strong colours the accent, and quiet ones the soft colour.
 */
export function recolourSlide(s: PresSlide, to: Palette, inherited: { background: string; format: TextFormat }): PresSlide {
  const from = PALETTES.find((p) => { const g = parseBgGradient(s.background); return s.background === p.bg || (g !== null && (g.from === p.bg || g.from === p.bg2)) })
  const map = (c: string, words: boolean): string => {
    const x = c.toLowerCase()
    if (from) for (const k of ['text', 'accent', 'soft', 'bg', 'bg2'] as const) if (from[k] === x) return to[k]
    if (words) return sat(x) > 90 ? to.accent : to.text
    return sat(x) > 70 ? to.accent : Math.abs(lum(x) - lum(to.bg)) < 0.25 ? to.bg2 : to.soft
  }
  const fill = (f: Fill | undefined): Fill | undefined => !f ? f : f.type === 'solid' ? { ...f, color: map(f.color, false) }
    : f.type === 'gradient' ? { ...f, from: from ? map(f.from, false) : to.accent, to: from ? map(f.to, false) : to.bg2, ...(f.mid ? { mid: map(f.mid, false) } : {}) } : f
  const g = parseBgGradient(s.background)
  return {
    ...s,
    background: s.background === 'transparent' || (s.background === null && inherited.background === 'transparent' && !!s.media) ? s.background : g ? bgGradient({ ...g, from: to.bg, to: to.bg2, mid: undefined }) : bgGradient({ type: 'gradient', from: to.bg, to: to.bg2, angle: 150 }),
    elements: readable(s.elements.map((e) => ({
      ...e, ...(e.fill ? { fill: fill(e.fill) } : {}),
      ...(e.fx?.borderColor ? { fx: { ...e.fx, borderColor: map(e.fx.borderColor, false) } } : {}),
      ...(e.kind === 'text' ? { format: { ...(e.format ?? {}), color: map(resolveFormat(inherited.format, e.format).color, true), ...(e.format?.boxColor ? { boxColor: map(e.format.boxColor, false) } : {}) } } : {})
    })), to)
  }
}

export interface FontPair { id: string; name: string; head: string; body: string; weight: number }
/** Fonts every Windows computer has, so a slide looks the same on the church computer. */
export const FONT_PAIRS: FontPair[] = [
  { id: 'modern', name: 'Modern', head: 'Segoe UI', body: 'Segoe UI', weight: 800 }, { id: 'classic', name: 'Classic', head: 'Georgia', body: 'Georgia', weight: 700 },
  { id: 'poster', name: 'Poster', head: 'Impact', body: 'Segoe UI', weight: 400 }, { id: 'book', name: 'Book', head: 'Palatino Linotype', body: 'Segoe UI', weight: 700 },
  { id: 'friendly', name: 'Friendly', head: 'Trebuchet MS', body: 'Trebuchet MS', weight: 700 }, { id: 'elegant', name: 'Elegant', head: 'Palatino Linotype', body: 'Palatino Linotype', weight: 400 },
  { id: 'clean', name: 'Clean', head: 'Calibri', body: 'Calibri', weight: 700 }, { id: 'news', name: 'News', head: 'Georgia', body: 'Verdana', weight: 700 },
  // Round 193: these come with Windows 10 and 11 too
  { id: 'headline', name: 'Headline', head: 'Arial Black', body: 'Arial', weight: 400 }, { id: 'signage', name: 'Signage', head: 'Bahnschrift', body: 'Bahnschrift', weight: 700 },
  { id: 'gazette', name: 'Gazette', head: 'Franklin Gothic Medium', body: 'Cambria', weight: 400 }, { id: 'letterpress', name: 'Letterpress', head: 'Cambria', body: 'Calibri', weight: 700 },
  { id: 'soft', name: 'Soft', head: 'Candara', body: 'Candara', weight: 700 }, { id: 'refined', name: 'Refined', head: 'Constantia', body: 'Corbel', weight: 700 },
  { id: 'handwritten', name: 'Handwritten', head: 'Segoe Script', body: 'Segoe UI', weight: 700 }, { id: 'notebook', name: 'Notebook', head: 'Segoe Print', body: 'Segoe UI', weight: 700 },
  { id: 'ornate', name: 'Ornate', head: 'Gabriola', body: 'Palatino Linotype', weight: 400 }, { id: 'traditional', name: 'Traditional', head: 'Times New Roman', body: 'Times New Roman', weight: 700 }
]
/** The largest words are the heading, the rest is body text. */
export function applyFonts(els: Els, p: FontPair, base: TextFormat): Els {
  const size = (e: SlideElement): number => resolveFormat(base, e.format).fontScale
  const top = Math.max(0, ...els.filter((e) => e.kind === 'text').map(size))
  return els.map((e) => (e.kind !== 'text' ? e : { ...e, format: { ...(e.format ?? {}), ...(size(e) >= top * 0.85 ? { fontFamily: p.head, weight: p.weight, bold: p.weight >= 600 } : { fontFamily: p.body }) } }))
}

// ---------------------------------------------------------------- looks: colours, fonts and the letters' effect together
export interface SlideLook { id: string; name: string; palette: string; fonts: string; effect?: TextEffect }
/** Round 193: a whole style in one press. */
export const LOOKS: SlideLook[] = [
  { id: 'evening', name: 'Evening service', palette: 'midnight', fonts: 'classic' }, { id: 'youth', name: 'Youth night', palette: 'electric', fonts: 'headline', effect: 'glow' },
  { id: 'chapel', name: 'Chapel', palette: 'wine', fonts: 'elegant' }, { id: 'sunday', name: 'Bright Sunday', palette: 'paper', fonts: 'modern' },
  { id: 'christmas', name: 'Christmas', palette: 'noel', fonts: 'refined' }, { id: 'easter', name: 'Easter', palette: 'easter', fonts: 'book' },
  { id: 'poster', name: 'Poster', palette: 'graphite', fonts: 'poster', effect: 'block' }, { id: 'garden', name: 'Garden', palette: 'sage', fonts: 'soft' },
  { id: 'handmade', name: 'Handmade', palette: 'blush', fonts: 'notebook' }, { id: 'broadcast', name: 'Broadcast', palette: 'teal', fonts: 'signage' },
  { id: 'harvest', name: 'Harvest', palette: 'harvest', fonts: 'letterpress' }, { id: 'majesty', name: 'Majesty', palette: 'royal', fonts: 'refined', effect: 'lift' }
]
/** The slide in this look. The largest words get the look's effect; an effect chosen before gives way, so looks can be tried one after another. */
export function applyLook(s: PresSlide, l: SlideLook, inherited: { background: string; format: TextFormat }): PresSlide {
  const to = PALETTES.find((p) => p.id === l.palette)!, pair = FONT_PAIRS.find((f) => f.id === l.fonts)!
  const size = (e: SlideElement): number => resolveFormat(inherited.format, e.format).fontScale
  const top = Math.max(0, ...s.elements.filter((e) => e.kind === 'text').map(size))
  const next = recolourSlide(s, to, inherited)
  return { ...next, elements: applyFonts(next.elements, pair, inherited.format).map((e) => {
    if (e.kind !== 'text' || size(e) < top * 0.85) return e
    const { effect: _e, effectColor: _c, ...f } = e.format ?? {}
    // A coloured block behind letters of the same colour could not be read.
    return { ...e, format: { ...f, effect: l.effect ?? 'none', ...(l.effect && EFFECT_USES_COLOR[l.effect] ? { effectColor: f.color === to.accent ? to.bg2 : to.accent } : {}) } }
  }) }
}

// ---------------------------------------------------------------- layouts: the slide's own words in another arrangement
export interface SlideLayout { id: string; name: string; boxes: (Rect & { f?: Partial<TextFormat>; pic?: boolean })[] }
export const LAYOUTS: SlideLayout[] = [
  { id: 'title', name: 'Title', boxes: [{ x: 8, y: 30, w: 84, h: 26, f: { fontScale: 170, align: 'center', vAlign: 'bottom', weight: 800, bold: true } }, { x: 14, y: 60, w: 72, h: 14, f: { fontScale: 75, align: 'center', vAlign: 'top', bold: false, weight: 400 } }] },
  { id: 'title-left', name: 'Title left', boxes: [{ x: 7, y: 34, w: 70, h: 28, f: { fontScale: 160, align: 'left', vAlign: 'bottom', weight: 800, bold: true } }, { x: 7, y: 65, w: 60, h: 14, f: { fontScale: 72, align: 'left', vAlign: 'top', bold: false, weight: 400 } }] },
  { id: 'heading', name: 'Heading and text', boxes: [{ x: 7, y: 8, w: 86, h: 16, f: { fontScale: 115, align: 'left', vAlign: 'middle', weight: 800, bold: true } }, { x: 7, y: 28, w: 86, h: 62, f: { fontScale: 80, align: 'left', vAlign: 'top', bold: false, weight: 400 } }] },
  { id: 'two', name: 'Two columns', boxes: [{ x: 7, y: 8, w: 86, h: 15, f: { fontScale: 110, align: 'left', vAlign: 'middle', weight: 800, bold: true } }, { x: 7, y: 28, w: 41, h: 62, f: { fontScale: 68, align: 'left', vAlign: 'top', bold: false, weight: 400 } }, { x: 52, y: 28, w: 41, h: 62, f: { fontScale: 68, align: 'left', vAlign: 'top', bold: false, weight: 400 } }] },
  { id: 'pic-right', name: 'Picture right', boxes: [{ x: 6, y: 16, w: 42, h: 30, f: { fontScale: 115, align: 'left', vAlign: 'bottom', weight: 800, bold: true } }, { x: 6, y: 50, w: 42, h: 36, f: { fontScale: 66, align: 'left', vAlign: 'top', bold: false, weight: 400 } }, { x: 53, y: 0, w: 47, h: 100, pic: true }] },
  { id: 'pic-left', name: 'Picture left', boxes: [{ x: 53, y: 16, w: 41, h: 30, f: { fontScale: 115, align: 'left', vAlign: 'bottom', weight: 800, bold: true } }, { x: 53, y: 50, w: 41, h: 36, f: { fontScale: 66, align: 'left', vAlign: 'top', bold: false, weight: 400 } }, { x: 0, y: 0, w: 47, h: 100, pic: true }] },
  { id: 'verse', name: 'Verse', boxes: [{ x: 10, y: 14, w: 80, h: 58, f: { fontScale: 100, align: 'center', vAlign: 'middle' } }, { x: 20, y: 77, w: 60, h: 10, f: { fontScale: 62, align: 'center', vAlign: 'middle', bold: true, weight: 700 } }] },
  { id: 'lower', name: 'Lower third', boxes: [{ x: 5, y: 70, w: 70, h: 14, f: { fontScale: 90, align: 'left', vAlign: 'bottom', weight: 800, bold: true } }, { x: 5, y: 85, w: 70, h: 8, f: { fontScale: 52, align: 'left', vAlign: 'top', bold: false, weight: 400 } }] }
]
/** Text boxes and pictures move to the layout's places in reading order. Shapes and what does not fit stay where they are; missing boxes are added. */
export function applyLayout(els: Els, l: SlideLayout, newId: () => string, base: TextFormat): Els {
  const size = (e: SlideElement): number => resolveFormat(base, e.format).fontScale
  const words = els.filter((e) => e.kind === 'text' && !e.locked && !e.hidden).sort((a, b) => size(b) - size(a) || a.y - b.y || a.x - b.x)
  // The heading is the biggest; the others keep their reading order.
  const texts = [...words.slice(0, 1), ...words.slice(1).sort((a, b) => a.y - b.y || a.x - b.x)]
  const pics = els.filter((e) => e.kind === 'image' && !e.locked && !e.hidden)
  const put = new Map<string, Partial<SlideElement>>(), extra: Els = []
  let t = 0, p = 0
  for (const b of l.boxes) {
    const box = { x: b.x, y: b.y, w: b.w, h: b.h }
    if (b.pic) {
      const e = pics[p++]
      if (e) put.set(e.id, { ...box, fit: 'cover', crop: undefined }); else extra.push({ ...blankElement(newId(), 'image', box) })
    } else {
      const e = texts[t++]
      if (e) put.set(e.id, { ...box, format: { ...(e.format ?? {}), ...b.f } })
      else extra.push({ ...layoutElements('closing', newId)[0], ...box, text: t === 1 ? 'Heading' : 'Text', format: b.f ?? null })
    }
  }
  return [...els.map((e) => (put.has(e.id) ? { ...e, ...put.get(e.id) } : e)), ...extra]
}

// ---------------------------------------------------------------- animations
export type AnimPhase = 'enter' | 'emphasis' | 'move' | 'exit'
export interface AnimPart {
  type: ElementAnimType | EmphasisType | 'move'; step: number; delayMs: number; durationMs: number; ease?: AnimEase; repeat?: number
  /** Round 181: how far it moves and along which curve, how large it grows, how far it turns, how much still shows. */
  dx?: number; dy?: number; path?: number[]; scale?: number; turn?: number; opacity?: number
}
const EXTRAS = ['ease', 'repeat', 'dx', 'dy', 'path', 'scale', 'turn', 'opacity'] as const
/** An old "leaves instead of arriving" becomes a way out among the later effects, so an object can have both. */
const tidy = (a: ElementAnimation | null | undefined): ElementAnimation => {
  if (!a) return { type: 'none', delayMs: 0, durationMs: 500 }
  if (!a.exit) return a
  const { exit: _e, step = 0, ...rest } = a
  return { ...rest, type: 'none', step: 0, then: [{ kind: 'exit', type: 'fade', step, delayMs: a.delayMs, durationMs: a.durationMs }, ...(a.then ?? [])] }
}
const lastOf = (a: ElementAnimation, kind: 'emphasis' | 'exit' | 'move'): number => { const t = a.then ?? []; for (let i = t.length - 1; i >= 0; i--) if (t[i].kind === kind) return i; return -1 }
export function animPart(a0: ElementAnimation | null | undefined, phase: AnimPhase): AnimPart | null {
  if (!a0) return null
  const a = tidy(a0)
  if (phase === 'enter') return a.type === 'none' ? null : { type: a.type, step: a.step ?? 0, delayMs: a.delayMs, durationMs: a.durationMs, ...(a.ease ? { ease: a.ease } : {}) }
  const i = lastOf(a, phase)
  if (i < 0) return null
  const f = a.then![i]
  const part: AnimPart = { type: f.type as EmphasisType, step: f.step, delayMs: f.delayMs, durationMs: f.durationMs }
  for (const k of EXTRAS) if (f[k] !== undefined) Object.assign(part, { [k]: f[k] })
  return part
}
/** Sets (or, with null, takes away) how an object arrives, gets attention, moves or leaves. The object's other effects stay. */
export function setAnimPart(a0: ElementAnimation | null | undefined, phase: AnimPhase, p: AnimPart | null): ElementAnimation | null {
  const a = tidy(a0)
  let next: ElementAnimation
  if (phase === 'enter') {
    const { ease: _e, step: _s, ...rest } = a
    next = p ? { ...rest, type: p.type as ElementAnimType, delayMs: p.delayMs, durationMs: p.durationMs, ...(p.step ? { step: p.step } : {}), ...(p.ease ? { ease: p.ease } : {}) } : { ...rest, type: 'none', delayMs: 0 }
  } else {
    const i = lastOf(a, phase), then = [...(a.then ?? [])]
    const old: Partial<AnimFollow> = i >= 0 && p && then[i].type === p.type ? then[i] : {}
    const kept: Partial<AnimFollow> = { ...old }
    for (const k of [...EXTRAS, 'auto'] as const) delete kept[k]
    const f: AnimFollow | null = p ? { ...kept, kind: phase, type: p.type, step: p.step, delayMs: p.delayMs, durationMs: p.durationMs, ...Object.fromEntries(EXTRAS.filter((k) => p[k] !== undefined && !(k === 'repeat' && p[k] === 1)).map((k) => [k, p[k]])), ...(phase === 'exit' && p.step === 0 ? { auto: true } : {}) } : null
    if (f) { if (i >= 0) then[i] = f; else if (then.length < MAX_FOLLOW) then.push(f) } else if (i >= 0) then.splice(i, 1)
    next = { ...a, then }
  }
  if (!next.then?.length) { const { then: _t, ...rest } = next; next = rest }
  return next.type === 'none' && !next.then ? null : next
}
/** Gives several objects one effect, each starting `gapMs` after the one before (from top to bottom). */
export function animateMany(els: Els, ids: readonly string[], phase: AnimPhase, p: AnimPart | null, gapMs = 0): Els {
  const order = els.filter((e) => ids.includes(e.id)).sort((a, b) => a.y - b.y || a.x - b.x).map((e) => e.id)
  return change(els, ids, (e) => ({ ...e, animation: setAnimPart(e.animation, phase, p && { ...p, delayMs: Math.min(MAX_ANIM_DELAY_MS, p.delayMs + order.indexOf(e.id) * gapMs) }) }))
}


/** Round 181: what is being tried on some objects: for each of them its own effect, so their delays and other settings stay apart. */
export type AnimParts = Record<string, AnimPart>
export type AnimTrial = Partial<Record<AnimPhase, AnimParts>>
/** The objects with everything that is tried on them. An object that is locked or gone by now is left alone. */
export function withTrial(els: Els, trial: AnimTrial): Els {
  return els.map((e) => {
    if (e.locked) return e
    let a = e.animation
    for (const phase of Object.keys(trial) as AnimPhase[]) { const p = trial[phase]?.[e.id]; if (p) a = setAnimPart(a, phase, p) }
    return a === e.animation ? e : { ...e, animation: a }
  })
}
/** For the preview of one effect: the objects with only that effect, starting at once (or, with `wait`, after its real delay). */
export function onlyEffect(els: Els, phase: AnimPhase, parts: AnimParts, wait = false): Els {
  const first = Math.min(...Object.values(parts).map((p) => p.delayMs)), lead = phase === 'exit' ? 250 : 0
  return els.map((e) => {
    const p = parts[e.id]
    return { ...e, animation: p ? setAnimPart(null, phase, { ...p, step: 0, delayMs: wait ? p.delayMs : p.delayMs - first + lead, ...(p.repeat === 0 ? { repeat: 3 } : {}) }) : null }
  })
}
/** Room for one more effect of this kind on the object? */
export const roomFor = (e: SlideElement, phase: AnimPhase): boolean => phase === 'enter' || !!animPart(e.animation, phase) || (e.animation?.then?.length ?? 0) < MAX_FOLLOW

// ---- which way: 'slide', 'fly' and 'wipe' each have four directions
export type Dir = 'left' | 'right' | 'up' | 'down'
export const DIRS: readonly Dir[] = ['left', 'right', 'up', 'down']
const OPPOSITE: Record<Dir, Dir> = { left: 'right', right: 'left', up: 'down', down: 'up' }
const FAMILY = /^(slide|fly)-(left|right|up|down)$/, WIPE = /^wipe-from-(left|right|top|bottom)$/
const FROM: Record<string, Dir> = { left: 'right', right: 'left', top: 'down', bottom: 'up' }
/** 'slide', 'fly' or 'wipe', and the way the object really moves (an exit plays its entrance backwards). Null: no direction to choose. */
export function dirOf(phase: AnimPhase, type: string): { family: 'slide' | 'fly' | 'wipe'; dir: Dir } | null {
  const m = FAMILY.exec(type), w = WIPE.exec(type)
  if (!m && !w) return null
  const dir = m ? m[2] as Dir : FROM[w![1]]
  return { family: m ? m[1] as 'slide' | 'fly' : 'wipe', dir: phase === 'exit' ? OPPOSITE[dir] : dir }
}
export function withDir(phase: AnimPhase, family: 'slide' | 'fly' | 'wipe', dir: Dir): ElementAnimType {
  const d = phase === 'exit' ? OPPOSITE[dir] : dir
  return (family === 'wipe' ? `wipe-from-${Object.keys(FROM).find((k) => FROM[k] === d)}` : `${family}-${d}`) as ElementAnimType
}

// ---- motion paths, in percent of the slide's width and height
export type MoveShape = 'straight' | 'arc' | 'curve' | 'zigzag' | 'hops' | 'circle' | 'bounces' | 'loop' | 'square' | 'eight' | 'return'
export const MOVE_SHAPES: { id: MoveShape; label: string }[] = [
  { id: 'straight', label: 'Straight' }, { id: 'arc', label: 'Arc' }, { id: 'curve', label: 'S-curve' }, { id: 'zigzag', label: 'Zigzag' }, { id: 'hops', label: 'Hops' }, { id: 'circle', label: 'Circle' },
  { id: 'bounces', label: 'Bouncing ball' }, { id: 'loop', label: 'With a loop' }, { id: 'square', label: 'Square' }, { id: 'eight', label: 'Figure of eight' }, { id: 'return', label: 'There and back' } // Round 193
]
/** Paths that end where they began: how far they reach is read from their middle point. */
export const CLOSED_MOVES: readonly MoveShape[] = ['circle', 'square', 'eight', 'return']
export interface Move { shape: MoveShape; /** Degrees: 0 = right, 90 = down. */ angle: number; /** Percent of the slide's width; for a circle, how wide it is. */ far: number }
// Along the way (0 to 1) and to the side, both in parts of the distance; one point for each keyframe after the start.
const K = Array.from({ length: PATH_POINTS }, (_, i) => (i + 1) / PATH_POINTS)
const SIDE: Record<Exclude<MoveShape, 'straight'>, [number, number][]> = {
  arc: K.map((t) => [(1 - Math.cos(Math.PI * t)) / 2, -Math.sin(Math.PI * t) / 2]),
  curve: K.map((t) => [t, -Math.sin(2 * Math.PI * t) * 0.22]),
  zigzag: K.map((t, i) => [t, i === PATH_POINTS - 1 ? 0 : [-0.12, 0, 0.12, 0][i % 4]]),
  hops: K.map((t, i) => [t, i % 2 ? 0 : -0.16]),
  circle: K.map((t) => [(1 - Math.cos(2 * Math.PI * t)) / 2, -Math.sin(2 * Math.PI * t) / 2]),
  bounces: [[0.14, -0.3], [0.28, 0], [0.4, -0.18], [0.54, 0], [0.64, -0.09], [0.76, 0], [0.88, -0.03], [1, 0]],
  loop: [[0.28, 0], [0.55, -0.03], [0.68, -0.16], [0.5, -0.3], [0.32, -0.16], [0.45, -0.03], [0.72, 0], [1, 0]],
  square: [[0, -0.5], [0.5, -0.5], [1, -0.5], [1, 0], [1, 0.5], [0.5, 0.5], [0, 0.5], [0, 0]],
  eight: K.map((t) => [(1 - Math.cos(2 * Math.PI * t)) / 2, -Math.sin(4 * Math.PI * t) * 0.25]),
  return: K.map((t) => [1 - Math.abs(1 - 2 * t), 0])
}
/** `aspect`: slide width ÷ height, so that a circle is round and an angle is the angle seen. */
export function movePath(m: Move, aspect = 16 / 9): { dx: number; dy: number; path?: number[] } {
  const c = Math.cos((m.angle * Math.PI) / 180), s = Math.sin((m.angle * Math.PI) / 180), n = (v: number): number => (Math.round(Math.min(300, Math.max(-300, v)) * 100) / 100) || 0
  const at = ([u, v]: [number, number]): [number, number] => [n((u * c - v * s) * m.far), n((u * s + v * c) * m.far * aspect)]
  if (m.shape === 'straight') { const [dx, dy] = at([1, 0]); return { dx, dy } }
  const p = SIDE[m.shape].map(at)
  return { dx: p[PATH_POINTS - 1][0], dy: p[PATH_POINTS - 1][1], path: p.flat() }
}
/** The settings a path was made with; null for a path drawn elsewhere (PowerPoint). */
export function readMove(f: { dx?: number; dy?: number; path?: number[] }, aspect = 16 / 9): Move | null {
  const of = (shape: MoveShape, x: number, y: number): Move => ({ shape, angle: (Math.round((Math.atan2(y / aspect, x) * 180) / Math.PI) + 360) % 360, far: Math.round(Math.hypot(x, y / aspect) * 10) / 10 })
  const dx = f.dx ?? 0, dy = f.dy ?? 0
  if (!f.path) return of('straight', dx, dy)
  for (const { id } of MOVE_SHAPES) {
    if (id === 'straight') continue
    const m = CLOSED_MOVES.includes(id) ? of(id, f.path[PATH_POINTS - 2], f.path[PATH_POINTS - 1]) : of(id, dx, dy)
    if (m.far > 0 && movePath(m, aspect).path!.every((v, i) => Math.abs(v - f.path![i]) < 0.6 + m.far * 0.02)) return m
  }
  return null
}

export interface AnimPreset { id: string; name: string; hint: string; make: (els: Els) => Els }
const inTurn = (type: ElementAnimType, gap: number, durationMs: number, ease?: AnimEase) => (els: Els): Els => {
  const order = [...els].sort((a, b) => a.y - b.y || a.x - b.x).map((e) => e.id)
  return els.map((e) => ({ ...e, animation: setAnimPart(e.animation, 'enter', { type, step: 0, delayMs: Math.min(MAX_ANIM_DELAY_MS, order.indexOf(e.id) * gap), durationMs, ...(ease ? { ease } : {}) }) }))
}
/** One entrance for the words and another for everything else, in turn. */
const mixed = (words: ElementAnimType, rest: ElementAnimType, gap: number, wordsMs: number, restMs: number, ease?: AnimEase) => (els: Els): Els =>
  inTurn(rest, gap, restMs, ease)(els).map((e) => (e.kind === 'text' ? { ...e, animation: { ...e.animation!, type: words, durationMs: wordsMs } } : e))
/** One press for a whole slide (or the picked objects). */
export const ANIM_PRESETS: AnimPreset[] = [
  { id: 'gentle', name: 'Gentle', hint: 'Everything fades in, one after another', make: inTurn('fade', 250, 700) },
  { id: 'rise', name: 'Rise', hint: 'Slides up in turn', make: inTurn('slide-up', 180, 650, 'ease-out') },
  { id: 'pop', name: 'Pop', hint: 'Pops in, springy', make: inTurn('pop', 160, 500, 'spring') },
  { id: 'drop', name: 'Drop', hint: 'Falls into place', make: inTurn('drop', 180, 800) },
  { id: 'focus', name: 'Focus', hint: 'Comes out of a blur', make: inTurn('blur', 200, 900) },
  { id: 'sides', name: 'From the sides', hint: 'Left and right in turn', make: (els) => { const o = [...els].sort((a, b) => a.y - b.y || a.x - b.x).map((e) => e.id); return inTurn('fly-right', 200, 800, 'ease-out')(els).map((e) => (o.indexOf(e.id) % 2 ? { ...e, animation: { ...e.animation!, type: 'fly-left' as const } } : e)) } },
  { id: 'title', name: 'Typed title', hint: 'Words are typed, the rest fades in', make: (els) => { let t = 0; return inTurn('fade', 200, 600)(els).map((e) => (e.kind === 'text' && t++ === 0 ? { ...e, animation: { ...e.animation!, type: 'typewriter' as const, durationMs: 1400 } } : e)) } },
  { id: 'clicks', name: 'On each click', hint: 'One object for every press of Next', make: (els) => { const o = [...els].sort((a, b) => a.y - b.y || a.x - b.x).map((e) => e.id); return els.map((e) => ({ ...e, animation: setAnimPart(e.animation, 'enter', { type: 'slide-up', step: Math.min(60, o.indexOf(e.id) + 1), delayMs: 0, durationMs: 500 }) })) } },
  // Round 193
  { id: 'cinema', name: 'Cinema', hint: 'Slowly settles from large', make: inTurn('zoom-out', 260, 1300, 'ease-out') },
  { id: 'drift', name: 'Drift', hint: 'Floats up softly', make: inTurn('drift', 220, 1000) },
  { id: 'light', name: 'Out of the light', hint: 'Bright first, then clear', make: inTurn('shine-in', 240, 1100) },
  { id: 'curtain', name: 'Curtain', hint: 'Opens to both sides', make: inTurn('split', 180, 800, 'ease-out') },
  { id: 'cards', name: 'Cards', hint: 'Tilts up like cards on a table', make: inTurn('tilt-up', 160, 750, 'ease-out') },
  { id: 'stamps', name: 'Stamps', hint: 'Lands with weight', make: inTurn('stamp', 240, 600) },
  { id: 'wordflow', name: 'Word flow', hint: 'Words one by one, the rest opens', make: mixed('words', 'iris', 260, 1200, 800) },
  { id: 'quiet', name: 'Quiet words', hint: 'Words fade in one by one', make: mixed('words-fade', 'fade', 350, 1800, 900) },
  { id: 'playful', name: 'Playful', hint: 'Jelly shapes, rising letters', make: mixed('letters', 'jelly-in', 180, 1000, 700) },
  { id: 'together', name: 'All together', hint: 'Everything fades in at once', make: inTurn('fade', 0, 900) },
  { id: 'alive', name: 'Stays alive', hint: 'Fades in, then shapes and pictures keep floating', make: (els) => inTurn('fade', 180, 700)(els).map((e) => {
    // Something that fills the slide (or a strip of it) stays still: only smaller things float.
    if (e.kind === 'text' || e.w * e.h > 1800 || e.w > 60 || e.h > 70) return e
    return { ...e, animation: setAnimPart(e.animation, 'emphasis', { type: 'float', step: 0, delayMs: Math.min(MAX_ANIM_DELAY_MS, e.animation!.delayMs + 700), durationMs: 4000, repeat: 0 }) }
  }) }
]
export const animName = (phase: AnimPhase, type: string): string => (phase === 'exit' ? EXIT_ANIMATIONS : ELEMENT_ANIMATIONS).find((t) => t.type === type)?.label ?? type
