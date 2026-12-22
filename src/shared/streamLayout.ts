import { isFontName } from './format'
import { isMotionId } from './motionLoops'
import { streamDesignFor, type StreamDesign } from './streamDesign'
import type { MotionDesign } from './motionDesigns'

/**
 * Round 146: the stream layout. The stream (and the feed for OBS and vMix, and the recording) is a canvas of its own: a background,
 * the program (what the stream shows: the audience screen it follows, or its own content, with the camera scene and the countdown)
 * in a box that can be made smaller and moved, and layers over it: a logo or other picture, and words (with the time, the date or the
 * church's name). The audience screen, the stage display and the phone never use it.
 *
 * Positions are shares of the canvas (0–100). The program keeps the screen's shape (16:9): its size is a share of the width and of
 * the height at once. Props, messages and stream black stay over the whole canvas as before.
 */
export interface StreamBackground {
  kind: 'color' | 'gradient' | 'image' | 'video' | 'motion'
  color: string
  color2: string
  /** Degrees, for a gradient. */
  angle: number
  assetId: number | null
  motion: string | null
  /** Darkening over a picture, video or loop, 0–80. */
  dim: number
}

export interface StreamProgramBox {
  /** Left and top edges, % of the canvas. */
  x: number
  y: number
  /** % of the canvas's width (and height): 100 fills it. */
  size: number
  /** Rounded corners, % of the box's height. */
  radius: number
  /** Border width in pixels at 1080p (0: none). */
  border: number
  borderColor: string
  shadow: boolean
}

interface LayerBase { id: string; name: string; x: number; y: number; w: number; h: number; opacity: number; visible: boolean }
export interface StreamImageLayer extends LayerBase { kind: 'image'; assetId: number | null; fit: 'contain' | 'cover' }
export interface StreamTextLayer extends LayerBase {
  kind: 'text'
  /** The words: {time}, {date} and {church} are filled in. */
  text: string
  font: string
  /** % of the canvas height. */
  size: number
  color: string
  bold: boolean
  align: 'left' | 'center' | 'right'
  shadow: boolean
  /** A coloured plate behind the words. */
  plate: boolean
  plateColor: string
}
export type StreamLayer = StreamImageLayer | StreamTextLayer

export interface StreamLayout {
  /** Off: the program fills the stream as before (nothing here is drawn). */
  enabled: boolean
  background: StreamBackground
  program: StreamProgramBox
  layers: StreamLayer[]
  /** Round 147: the saved layout (setting streamLayouts) this one is a copy of; missing for a Round 146 layout not saved by name. */
  id?: string
  name?: string
}

/**
 * Round 147: a saved stream layout (setting streamLayouts). The setting streamLayout stays the layout on the stream now: using a
 * saved one copies it there (with its id), and saving the one in use updates both, so the stream page and everything that reads
 * streamLayout are unchanged.
 */
export interface SavedStreamLayout {
  id: string
  name: string
  background: StreamBackground
  program: StreamProgramBox
  layers: StreamLayer[]
}
export const MAX_SAVED_LAYOUTS = 20

export const MAX_STREAM_LAYERS = 12
export const PROGRAM_SIZE = { min: 20, max: 100 }

export const DEFAULT_STREAM_LAYOUT: StreamLayout = {
  enabled: false,
  background: { kind: 'gradient', color: '#0f172a', color2: '#1e3a8a', angle: 135, assetId: null, motion: null, dim: 30 },
  program: { x: 4, y: 6, size: 76, radius: 2, border: 0, borderColor: '#ffffff', shadow: true },
  layers: []
}

const HEX = /^#[0-9a-f]{6}$/i
const ID = /^[a-z0-9-]{1,40}$/i
const num = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi
const str = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max
const assetOk = (v: unknown): boolean => v === null || (Number.isInteger(v) && (v as number) > 0)

export function isStreamBackground(x: unknown): x is StreamBackground {
  const b = x as StreamBackground
  return !!b && typeof b === 'object' && ['color', 'gradient', 'image', 'video', 'motion'].includes(b.kind) && str(b.color, 7) && HEX.test(b.color) &&
    str(b.color2, 7) && HEX.test(b.color2) && num(b.angle, 0, 360) && assetOk(b.assetId) && (b.motion === null || isMotionId(b.motion)) && num(b.dim, 0, 80)
}

export function isStreamProgramBox(x: unknown): x is StreamProgramBox {
  const p = x as StreamProgramBox
  return !!p && typeof p === 'object' && num(p.x, 0, 100) && num(p.y, 0, 100) && num(p.size, PROGRAM_SIZE.min, PROGRAM_SIZE.max) && num(p.radius, 0, 20) &&
    num(p.border, 0, 30) && str(p.borderColor, 7) && HEX.test(p.borderColor) && typeof p.shadow === 'boolean'
}

export function isStreamLayer(x: unknown): x is StreamLayer {
  const l = x as StreamLayer
  if (!l || typeof l !== 'object' || !str(l.id, 40) || !ID.test(l.id) || !str(l.name, 60) || !num(l.x, -50, 150) || !num(l.y, -50, 150) ||
    !num(l.w, 1, 200) || !num(l.h, 1, 200) || !num(l.opacity, 0, 100) || typeof l.visible !== 'boolean') return false
  if (l.kind === 'image') return assetOk(l.assetId) && (l.fit === 'contain' || l.fit === 'cover')
  if (l.kind === 'text') {
    return str(l.text, 300) && isFontName(l.font) && num(l.size, 1, 40) && str(l.color, 7) && HEX.test(l.color) && typeof l.bold === 'boolean' &&
      ['left', 'center', 'right'].includes(l.align) && typeof l.shadow === 'boolean' && typeof l.plate === 'boolean' && str(l.plateColor, 7) && HEX.test(l.plateColor)
  }
  return false
}

const layoutBody = (s: Omit<SavedStreamLayout, 'id' | 'name'>): boolean =>
  isStreamBackground(s.background) && isStreamProgramBox(s.program) &&
  Array.isArray(s.layers) && s.layers.length <= MAX_STREAM_LAYERS && s.layers.every(isStreamLayer) && new Set(s.layers.map((l) => l.id)).size === s.layers.length
const layoutName = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= 60

export function isStreamLayout(x: unknown): x is StreamLayout {
  const s = x as StreamLayout
  return !!s && typeof s === 'object' && typeof s.enabled === 'boolean' && layoutBody(s) &&
    (s.id === undefined || (str(s.id, 40) && ID.test(s.id))) && (s.name === undefined || layoutName(s.name))
}

export function isSavedStreamLayout(x: unknown): x is SavedStreamLayout {
  const s = x as SavedStreamLayout
  return !!s && typeof s === 'object' && str(s.id, 40) && ID.test(s.id) && layoutName(s.name) && layoutBody(s)
}

export function isSavedStreamLayouts(x: unknown): x is SavedStreamLayout[] {
  return Array.isArray(x) && x.length <= MAX_SAVED_LAYOUTS && x.every(isSavedStreamLayout) && new Set(x.map((l) => l.id)).size === x.length
}

/** The body of a layout (what is saved by name). */
export const layoutOf = (l: StreamLayout | SavedStreamLayout): Pick<SavedStreamLayout, 'background' | 'program' | 'layers'> => ({ background: l.background, program: l.program, layers: l.layers })

/** Which saved layout is on the stream now (null: none, or the layout in use is not one of the saved ones). */
export function activeLayoutId(current: StreamLayout | null | undefined, saved: readonly SavedStreamLayout[]): string | null {
  return current?.enabled && current.id && saved.some((s) => s.id === current.id) ? current.id : null
}

/**
 * Round 147: put a saved layout on the stream (id), or take the layout off (null): the new value of the setting streamLayout.
 * Used by the stream bar, the phone remote, the Control API and Companion alike.
 */
export function applySavedLayout(current: StreamLayout | null | undefined, saved: readonly SavedStreamLayout[], id: string | null): StreamLayout | Error {
  const cur = current ?? DEFAULT_STREAM_LAYOUT
  if (id === null) return { ...cur, enabled: false }
  const s = saved.find((x) => x.id === id)
  if (!s) return new Error('There is no saved stream layout with that id.')
  return { enabled: true, ...layoutOf(s), id: s.id, name: s.name }
}

/**
 * Round 147: a Round 146 layout (one, with no name) becomes the first saved layout, so nothing made then is lost; null when there is
 * nothing to keep (the default, never changed) or the saved list already has layouts.
 */
export function migrateLayouts(current: StreamLayout | null | undefined, saved: readonly SavedStreamLayout[] | null | undefined): { saved: SavedStreamLayout[]; current: StreamLayout } | null {
  if (!current || (saved && saved.length) || current.id) return null
  const changed = current.enabled || JSON.stringify(layoutOf(current)) !== JSON.stringify(layoutOf(DEFAULT_STREAM_LAYOUT))
  if (!changed) return null
  const s: SavedStreamLayout = { id: 'layout-1', name: 'Layout 1', ...layoutOf(current) }
  return { saved: [s], current: { ...current, id: s.id, name: s.name } }
}

/** Where the program sits, % of the canvas, kept inside it. */
export function programRect(p: StreamProgramBox): { x: number; y: number; w: number; h: number } {
  const size = Math.max(PROGRAM_SIZE.min, Math.min(PROGRAM_SIZE.max, p.size))
  return { x: Math.max(0, Math.min(100 - size, p.x)), y: Math.max(0, Math.min(100 - size, p.y)), w: size, h: size }
}

/** The words of a text layer with {church} filled in ({time} and {date} are filled in by the page, which keeps the clock). */
export const layerText = (text: string, church: string): string => text.replace(/\{church\}/gi, church)

/** The layout as LeurCast's stream page draws it (only when it is on and only on the stream page). */
export interface BrowserStreamLayout {
  background: StreamBackground & { design?: StreamDesign }
  program: StreamProgramBox
  layers: StreamLayer[]
}

export function browserStreamLayout(l: StreamLayout | null | undefined, church: string, motionDesigns?: MotionDesign[]): BrowserStreamLayout | null {
  if (!l || !l.enabled) return null
  const md = l.background.kind === 'motion' && l.background.motion ? streamDesignFor(l.background.motion, motionDesigns) : null
  const r = programRect(l.program)
  return {
    background: { ...l.background, ...(md ? { design: md } : {}) },
    program: { ...l.program, x: r.x, y: r.y, size: r.w },
    layers: l.layers.filter((x) => x.visible && x.opacity > 0).map((x) => (x.kind === 'text' ? { ...x, text: layerText(x.text, church).slice(0, 300) } : x))
  }
}

export function newTextLayer(id: string): StreamTextLayer {
  return { id, kind: 'text', name: 'Words', x: 6, y: 86, w: 60, h: 8, opacity: 100, visible: true, text: '{church} · Live', font: 'Inter', size: 4, color: '#ffffff', bold: true, align: 'left', shadow: true, plate: false, plateColor: '#000000' }
}

export function newImageLayer(id: string, assetId: number | null): StreamImageLayer {
  return { id, kind: 'image', name: 'Logo', x: 84, y: 5, w: 12, h: 12, opacity: 100, visible: true, assetId, fit: 'contain' }
}
