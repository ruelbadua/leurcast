/**
 * Round 190: extra outputs, for LED side walls and more audience screens. Each has its own shape, text position and background, and
 * follows the same live state as the audience screen. Pure rules only: what a screen shows, and which display it may take.
 */
import { fitVersions, type Box } from './compareFit'
import { DEFAULT_FORMAT, resolveFormat } from './format'
import { plainText } from './richText'
import { isStreamBackground, type StreamBackground } from './streamLayout'
import type { BackgroundMedia, OutputFrame, SlideElement, TextFormat } from './types'

export type ExtraShow = 'slides' | 'words' | 'background'
export type ExtraPlace = 'slide' | `${'top' | 'middle' | 'bottom'}-${'left' | 'center' | 'right'}`
export interface ExtraOutput {
  id: string
  name: string
  displayId: number | null // null = automatic: a free display
  /** The wall's own size in pixels: its shape, and with `placement: 'pixels'` its exact size on the display. */
  width: number
  height: number
  /** fit: the whole display, as large as the shape allows. pixels: exactly this many pixels from a corner, for an LED processor. */
  placement: 'fit' | 'pixels'
  offsetX: number
  offsetY: number
  show: ExtraShow
  /** 'slide': words and pictures as on the slide. Otherwise the words are laid out again for this screen, at this place. */
  place: ExtraPlace
  textWidth: number // percent of the screen, 30..100
  textSize: number // percent, 50..250
  align: 'slide' | 'left' | 'center' | 'right'
  background: 'live' | 'own'
  own: StreamBackground
  messages: boolean
  videos: 'contain' | 'cover' | 'off'
  /** Round 192: opens by itself when LeurCast starts and more than one display is connected. */
  atStart?: boolean
}
export const MAX_EXTRA_OUTPUTS = 4
export const EXTRA_SHOWS: { id: ExtraShow; label: string; hint: string }[] = [
  { id: 'slides', label: 'Slides', hint: 'Songs, Scripture and designed slides' },
  { id: 'words', label: 'Words only', hint: 'The words of every slide, without its pictures' },
  { id: 'background', label: 'Background only', hint: 'No words: a side wall that carries the mood of the slide' }
]
export const EXTRA_SHAPES: { label: string; w: number; h: number }[] = [
  { label: 'Widescreen 16:9', w: 1920, h: 1080 }, { label: 'Standard 4:3', w: 1024, h: 768 }, { label: 'Ultrawide 21:9', w: 2560, h: 1080 }, { label: 'Banner 32:9', w: 3840, h: 1080 },
  { label: 'Portrait 9:16', w: 1080, h: 1920 }, { label: 'Square 1:1', w: 1080, h: 1080 }, { label: 'Side wall 1:2', w: 512, h: 1024 }, { label: 'Tall wall 1:3', w: 384, h: 1152 }
]
export const EXTRA_SIZE = { min: 64, max: 7680 }
export const PLACES: ExtraPlace[] = ['top-left', 'top-center', 'top-right', 'middle-left', 'middle-center', 'middle-right', 'bottom-left', 'bottom-center', 'bottom-right']

export const newExtraOutput = (id: string, n: number): ExtraOutput => ({
  id, name: `Side wall ${n}`, displayId: null, width: 512, height: 1024, placement: 'fit', offsetX: 0, offsetY: 0, show: 'slides', place: 'middle-center', textWidth: 92, textSize: 100, align: 'center',
  background: 'live', own: { kind: 'color', color: '#000000', color2: '#1b3a6b', angle: 160, assetId: null, motion: null, dim: 0 }, messages: false, videos: 'cover'
})
/** The id is part of the window's address, so only plain letters and digits. */
const ID = /^[a-z0-9]{1,24}$/
export const extraRoute = (id: string): string => `extra-${id}`
export const extraIdOf = (route: string): string | null => /^extra-([a-z0-9]{1,24})$/.exec(route)?.[1] ?? null

export function isExtraOutput(x: unknown): x is ExtraOutput {
  if (typeof x !== 'object' || x === null) return false
  const o = x as Record<string, unknown>
  const int = (v: unknown, a: number, b: number): boolean => typeof v === 'number' && Number.isInteger(v) && v >= a && v <= b
  return typeof o.id === 'string' && ID.test(o.id) && typeof o.name === 'string' && o.name.trim().length > 0 && o.name.length <= 40 &&
    (o.displayId === null || int(o.displayId, 0, Number.MAX_SAFE_INTEGER)) && int(o.width, EXTRA_SIZE.min, EXTRA_SIZE.max) && int(o.height, EXTRA_SIZE.min, EXTRA_SIZE.max) &&
    (o.placement === 'fit' || o.placement === 'pixels') && int(o.offsetX, 0, 16384) && int(o.offsetY, 0, 16384) && EXTRA_SHOWS.some((s) => s.id === o.show) &&
    (o.place === 'slide' || PLACES.includes(o.place as ExtraPlace)) && int(o.textWidth, 30, 100) && int(o.textSize, 50, 250) && ['slide', 'left', 'center', 'right'].includes(o.align as string) &&
    (o.background === 'live' || o.background === 'own') && isStreamBackground(o.own) && typeof o.messages === 'boolean' && (o.atStart === undefined || typeof o.atStart === 'boolean') && ['contain', 'cover', 'off'].includes(o.videos as string)
}
export const isExtraOutputs = (x: unknown): x is ExtraOutput[] =>
  Array.isArray(x) && x.length <= MAX_EXTRA_OUTPUTS && x.every(isExtraOutput) && new Set(x.map((o) => o.id)).size === x.length

/** The outputs that open when LeurCast starts. With one display they would only cover the operator's own screen, so none do. */
export const opensAtStart = (list: readonly ExtraOutput[], displays: number, licensed: boolean): string[] => (licensed && displays > 1 ? list.filter((o) => o.atStart).map((o) => o.id) : [])

// ---------- Which display ----------

export interface ExtraTarget { displayId: number; fullscreen: boolean; warning: string | null }
/**
 * Where each open extra output goes, in the order of the list. None ever covers the operator's main display or a display the audience
 * screen, the stage or the second screen uses. Two that fill their display never share one; those placed by exact pixels may, side by
 * side on the one display an LED processor gives. Without a display, an output is a window on the main display, with the reason.
 */
export function placeExtras(
  displays: { id: number }[], primaryId: number, used: { id: number | null; name: string }[], extras: (Pick<ExtraOutput, 'id' | 'displayId' | 'placement'> & { windowed: boolean; now?: number | null })[]
): Record<string, ExtraTarget> {
  const out: Record<string, ExtraTarget> = {}
  const by = new Map<number, string>(), pixels = new Set<number>()
  for (const u of used) if (u.id !== null) by.set(u.id, u.name)
  // Chosen displays go first, so an automatic one never takes a display another output was given by name.
  const order = [...extras.filter((e) => e.displayId !== null), ...extras.filter((e) => e.displayId === null)]
  for (const e of order) {
    const window = (warning: string | null): ExtraTarget => ({ displayId: primaryId, fullscreen: false, warning })
    const free = (id: number): boolean => id !== primaryId && !by.has(id) && (e.placement === 'pixels' || !pixels.has(id))
    let at: number | null = null, why: string | null = null
    if (e.displayId !== null) {
      if (!displays.some((d) => d.id === e.displayId)) why = 'Its display is not connected, so it is in a window on the main display.'
      else if (e.displayId === primaryId) why = 'The main display is yours, so this output is in a window there. Choose another display.'
      else if (!free(e.displayId)) why = `Its display is used by ${by.get(e.displayId) ?? 'another extra output'}, so it is in a window on the main display. Choose another display.`
      else at = e.displayId
    } else {
      // It stays where it is while it may, so opening or closing another screen does not move it.
      at = e.now != null && displays.some((d) => d.id === e.now) && free(e.now) ? e.now : displays.find((d) => free(d.id) && !pixels.has(d.id))?.id ?? displays.find((d) => free(d.id))?.id ?? null
      if (at === null) why = displays.length > 1 ? 'No display is free, so it is in a window on the main display.' : null
    }
    if (at === null || e.windowed) { out[e.id] = window(at === null ? why : null); continue }
    if (e.placement === 'pixels') pixels.add(at); else by.set(at, 'another extra output')
    out[e.id] = { displayId: at, fullscreen: true, warning: null }
  }
  return out
}

/** The displays in the order an automatic screen looks through them: those given to an extra output by name come last. */
export const wallsLast = <T extends { id: number }>(displays: T[], extras: Pick<ExtraOutput, 'displayId'>[]): T[] => {
  const given = (d: T): boolean => extras.some((o) => o.displayId === d.id)
  return [...displays.filter((d) => !given(d)), ...displays.filter(given)]
}

/** The window of an output placed by exact pixels: a display's own scaling (125%, 150%) is taken out, so a pixel here is a pixel there. */
export function pixelBounds(display: { bounds: { x: number; y: number }; scaleFactor: number }, o: Pick<ExtraOutput, 'width' | 'height' | 'offsetX' | 'offsetY'>): { x: number; y: number; width: number; height: number } {
  const k = display.scaleFactor || 1, r = (n: number): number => Math.round(n / k)
  return { x: display.bounds.x + r(o.offsetX), y: display.bounds.y + r(o.offsetY), width: Math.max(1, r(o.width)), height: Math.max(1, r(o.height)) }
}

// ---------- What it shows ----------

const MARGIN = 4
const isText = (e: SlideElement): boolean => e.kind === 'text' && plainText(e.text).trim() !== ''
/** Live pictures and web pages stay on the audience screen: a camera can only be opened once, and a web page would load again here. */
const HERE = (e: SlideElement): boolean => e.kind !== 'camera' && e.kind !== 'web'

/** Whether the words are laid out again for this screen (otherwise the slide is shown as it was designed, whole). */
export function laysOutWords(frame: OutputFrame, o: Pick<ExtraOutput, 'show' | 'place'>): boolean {
  if (o.show === 'background') return false
  if (o.show === 'words') return true
  return o.place !== 'slide' && (!frame.elements || (frame.elements.some(isText) && frame.elements.every((e) => e.kind === 'text')))
}

/** The output's own background as a slide's. */
export function ownBackground(b: StreamBackground): { background: string; media: BackgroundMedia | null } {
  const media = (b.kind === 'image' || b.kind === 'video') && b.assetId !== null ? { assetId: b.assetId, kind: b.kind, dim: b.dim, fit: 'cover' as const }
    : b.kind === 'motion' && b.motion ? { assetId: 0, kind: 'motion' as const, motion: b.motion, dim: b.dim, fit: 'cover' as const } : null
  return { background: b.kind === 'gradient' ? `linear-gradient(${b.angle}deg, ${b.color}, ${b.color2})` : b.kind === 'color' ? b.color : '#000000', media }
}

/** The words of the slide in reading order, with their size next to the largest of them. */
function wordsOf(frame: OutputFrame, altColor: string): { text: string; rel: number; format: Partial<TextFormat> }[] {
  if (!frame.elements) {
    const text = frame.text.trim()
    return text ? [{ text, rel: 1, format: {} }, ...(frame.alt?.trim() ? [{ text: frame.alt.trim(), rel: 0.7, format: { color: altColor, italic: true, bold: false } }] : [])] : []
  }
  const boxes = frame.elements.filter((e) => isText(e) && (e.animation?.step ?? 0) <= (frame.build ?? 0) && !/-name\d+$/.test(e.id)).sort((a, b) => a.y - b.y || a.x - b.x)
  const size = (e: SlideElement): number => resolveFormat(frame.format, e.format).fontScale
  const top = Math.max(1, ...boxes.map(size))
  return boxes.map((e) => ({ text: plainText(e.text).trim(), rel: Math.max(0.4, size(e) / top), format: e.format ?? {} }))
}

/**
 * The live picture for one extra output. `main` is drawn at this screen's own size; `inset`, when there is one, is the slide as it was
 * designed, drawn at the audience screen's size and fitted whole into this one.
 */
export function extraFrames(frame: OutputFrame, o: ExtraOutput, altColor = '#ffe08a'): { main: OutputFrame; inset: OutputFrame | null } {
  const back: OutputFrame = { ...frame, text: '', elements: [], footer: undefined, alt: undefined, ...(o.background === 'live' ? {} : ownBackground(o.own)) }
  if (frame.black || frame.test || o.show === 'background') return { main: back, inset: null }
  if (!laysOutWords(frame, o)) {
    const elements = frame.elements ? frame.elements.filter(HERE) : null
    const { alt: _a, ...rest } = frame
    return { main: back, inset: { ...(frame.elements ? rest : frame), background: 'transparent', media: null, elements } }
  }
  const words = wordsOf(frame, altColor)
  if (!words.length) return { main: back, inset: null }
  const base = frame.format ?? DEFAULT_FORMAT
  const [v, side] = (o.place === 'slide' ? 'middle-center' : o.place).split('-') as ['top' | 'middle' | 'bottom', 'left' | 'center' | 'right']
  const w = Math.min(o.textWidth, 100 - 2 * MARGIN)
  const area: Box = { x: side === 'left' ? MARGIN : side === 'right' ? 100 - MARGIN - w : (100 - w) / 2, y: MARGIN, w, h: 100 - 2 * MARGIN }
  // As large as on the audience screen (an upright screen counts by its width), smaller only when the words would not fit.
  const top = Math.max(1, ...(frame.elements?.filter(isText).map((e) => resolveFormat(base, e.format).fontScale) ?? [base.fontScale]))
  const portrait = Math.min(1, (13 * o.width) / (15 * o.height))
  const fmt = resolveFormat(base, words[0].format)
  const most = Math.max(5, Math.round((top * portrait * o.textSize) / 100))
  const fit = fitVersions(words.map((x) => x.text), area, 'stacked', fmt, o.width / o.height, 0, { rel: words.map((x) => x.rel), most, least: 5, gap: 1.5 })
  // The parts keep to the chosen edge together: each box is as tall as its words, not spread over the screen.
  const tall = fit.need.reduce((a, b) => a + b, 0) + 1.5 * (words.length - 1)
  let y = v === 'top' ? area.y : v === 'bottom' ? area.y + area.h - tall : area.y + (area.h - tall) / 2
  const elements = words.map((x, i): SlideElement => {
    const e: SlideElement = {
      id: `extra-${i}`, kind: 'text', x: area.x, y, w: area.w, h: fit.need[i], text: x.text, assetId: null, fit: 'cover',
      format: { ...x.format, fontScale: Math.max(5, Math.round(fit.scale * x.rel)), vAlign: v, ...(o.align === 'slide' ? {} : { align: o.align }), margin: 0 }
    }
    y += fit.need[i] + 1.5
    return e
  })
  return { main: { ...back, format: base, elements }, inset: null }
}
