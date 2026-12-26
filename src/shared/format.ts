import type { TextEffect, TextFormat, TextOrient } from './types'

export const LATIN_FONTS = [
  'Segoe UI', 'Arial', 'Calibri', 'Verdana', 'Tahoma', 'Trebuchet MS', 'Georgia', 'Times New Roman', 'Palatino Linotype', 'Impact'
] as const

/** Fonts that ship with Windows for other scripts. A font that is not installed falls back to one that has the script. */
export const SCRIPT_FONTS = [
  { name: 'Nirmala UI', scripts: 'Tamil, Telugu, Hindi (Devanagari), Bengali and more' },
  { name: 'Mangal', scripts: 'Hindi (Devanagari)' },
  { name: 'Latha', scripts: 'Tamil' },
  { name: 'Gautami', scripts: 'Telugu' },
  { name: 'Traditional Arabic', scripts: 'Arabic' },
  { name: 'Sakkal Majalla', scripts: 'Arabic' },
  { name: 'Malgun Gothic', scripts: 'Korean' },
  { name: 'Microsoft YaHei', scripts: 'Chinese' },
  { name: 'Leelawadee UI', scripts: 'Thai' }
] as const

export const FONT_FAMILIES = [...LATIN_FONTS, ...SCRIPT_FONTS.map((f) => f.name)] as readonly string[]

/**
 * A font family name that is safe to use: the built-in ones, or any font installed on the computer whose name is letters, digits,
 * spaces and . _ - & ( ) + only (no quotes, semicolons or brackets, so it can never break out of CSS or HTML).
 */
export const isFontName = (v: unknown): v is string =>
  typeof v === 'string' && v.length > 0 && v.length <= 80 && v.trim() === v && /^[\p{L}\p{N} ._\-&()+]+$/u.test(v)

/** The largest text size: big display titles from PowerPoint (a 140 pt title on a 540 pt slide is about 340%) must fit, and a
 *  single word or number can fill a slide at 2000%. */
export const MAX_FONT_SCALE = 2000
export const MIN_FONT_SCALE = 15

/**
 * The Size slider: 1% steps up to 200% (where most text sits), 5% steps up to 1000% and 10% steps up to 2000%, so the whole
 * range fits one slider and the usual sizes are still easy to hit. A position is a whole number from 0 to SIZE_SLIDER_MAX.
 */
const SIZE_BANDS: { from: number; to: number; step: number }[] = [
  { from: MIN_FONT_SCALE, to: 200, step: 1 }, { from: 200, to: 1000, step: 5 }, { from: 1000, to: MAX_FONT_SCALE, step: 10 }
]
export const SIZE_SLIDER_MAX = SIZE_BANDS.reduce((n, b) => n + (b.to - b.from) / b.step, 0)
export function sizeToSlider(scale: number): number {
  const v = Math.min(MAX_FONT_SCALE, Math.max(MIN_FONT_SCALE, scale))
  let pos = 0
  for (const b of SIZE_BANDS) {
    if (v <= b.to) return pos + (v - b.from) / b.step
    pos += (b.to - b.from) / b.step
  }
  return pos
}
export function sliderToSize(position: number): number {
  let p = Math.min(SIZE_SLIDER_MAX, Math.max(0, Math.round(position)))
  for (const b of SIZE_BANDS) {
    const n = (b.to - b.from) / b.step
    if (p <= n) return b.from + p * b.step
    p -= n
  }
  return MAX_FONT_SCALE
}
/** A typed size ("250", "250%", " 7 5 ") as a whole percentage within the limits, or null when it is not a number. */
export function parseSizeInput(text: string): number | null {
  const t = text.replace(/[%\s]/g, '')
  if (!/^\d+(\.\d+)?$/.test(t)) return null
  return Math.min(MAX_FONT_SCALE, Math.max(MIN_FONT_SCALE, Math.round(Number(t))))
}

export const DEFAULT_FORMAT: TextFormat = {
  fontFamily: 'Segoe UI', fontScale: 100, bold: true, align: 'center', color: '#ffffff',
  lineHeight: 1.25, shadow: true, vAlign: 'middle', margin: 6
}

const HEX = /^#[0-9a-fA-F]{6}$/
const num = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max

/** Validates a partial format (per-slide overrides). Returns null if any present field is invalid or unknown. */
export function parseFormatPatch(x: unknown): Partial<TextFormat> | null {
  if (typeof x !== 'object' || x === null || Array.isArray(x)) return null
  const o = x as Record<string, unknown>
  const out: Partial<TextFormat> = {}
  for (const [k, v] of Object.entries(o)) {
    if (v === undefined) continue // a setting turned off in an editor (it is not stored)
    switch (k) {
      case 'fontFamily': if (isFontName(v)) out.fontFamily = v; else return null; break
      case 'fontScale': if (num(v, MIN_FONT_SCALE, MAX_FONT_SCALE)) out.fontScale = v; else return null; break
      case 'bold': if (typeof v === 'boolean') out.bold = v; else return null; break
      case 'align': if (v === 'left' || v === 'center' || v === 'right') out.align = v; else return null; break
      case 'color': if (typeof v === 'string' && HEX.test(v)) out.color = v; else return null; break
      case 'lineHeight': if (num(v, 0.8, 2.5)) out.lineHeight = v; else return null; break
      case 'shadow': if (typeof v === 'boolean') out.shadow = v; else return null; break
      case 'vAlign': if (v === 'top' || v === 'middle' || v === 'bottom') out.vAlign = v; else return null; break
      case 'margin': if (num(v, 0, 25)) out.margin = v; else return null; break
      case 'italic': case 'underline': case 'strike': if (typeof v === 'boolean') out[k] = v; else return null; break
      case 'letterSpacing': if (num(v, -10, 50)) out.letterSpacing = v; else return null; break
      case 'caps': if (v === 'none' || v === 'upper' || v === 'lower' || v === 'title') out.caps = v; else return null; break
      case 'boxColor': if (typeof v === 'string' && (v === '' || HEX.test(v))) out.boxColor = v; else return null; break
      case 'boxOpacity': if (num(v, 0, 100)) out.boxOpacity = v; else return null; break
      case 'boxRadius': if (num(v, 0, 100)) out.boxRadius = v; else return null; break
      case 'boxPad': if (num(v, 0, 100)) out.boxPad = v; else return null; break
      case 'boxStyle': if (v === 'block' || v === 'lines') out.boxStyle = v; else return null; break
      case 'weight': if (num(v, 100, 900) && Number.isInteger(v)) out.weight = v; else return null; break
      case 'noWrap': if (typeof v === 'boolean') out.noWrap = v; else return null; break
      case 'opacity': if (num(v, 10, 100)) out.opacity = v; else return null; break
      case 'dir': if (v === 'ltr' || v === 'rtl') out.dir = v; else return null; break
      case 'vertical': case 'justify': if (typeof v === 'boolean') out[k] = v; else return null; break
      case 'effect': if (typeof v === 'string' && (TEXT_EFFECTS as readonly string[]).includes(v)) out.effect = v as TextEffect; else return null; break
      case 'effectColor': if (typeof v === 'string' && HEX.test(v)) out.effectColor = v; else return null; break
      case 'orient': if (typeof v === 'string' && (TEXT_ORIENTS as readonly string[]).includes(v)) out.orient = v as TextOrient; else return null; break
      case 'list': if (v === 'none' || v === 'bullet' || v === 'number') out.list = v; else return null; break
      default: return null
    }
  }
  return out
}

/** A complete, valid format (every field present). */
export function parseFormat(x: unknown): TextFormat | null {
  const p = parseFormatPatch(x)
  if (!p) return null
  return Object.keys(DEFAULT_FORMAT).every((k) => k in p) ? (p as TextFormat) : null
}

/** Stored JSON may be old or damaged: fall back to defaults field by field. */
export function sanitizeFormat(x: unknown): TextFormat {
  const full = parseFormat(x)
  if (full) return full
  const out = { ...DEFAULT_FORMAT }
  if (typeof x === 'object' && x !== null) {
    for (const [k, v] of Object.entries(x as Record<string, unknown>)) {
      const one = parseFormatPatch({ [k]: v })
      if (one) Object.assign(out, one)
    }
  }
  return out
}

export const resolveFormat = (base: TextFormat, over: Partial<TextFormat> | null | undefined): TextFormat =>
  over ? { ...base, ...over } : base

/** "#rrggbb" and an opacity (0..100) as an rgba() colour. */
export function rgba(hex: string, opacity: number): string {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex)
  if (!m) return 'transparent'
  return `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${Math.max(0, Math.min(100, opacity)) / 100})`
}
const CAPS = { none: 'none', upper: 'uppercase', lower: 'lowercase', title: 'capitalize' } as const

/** Round 44: the text effects, as offered in the editors (Canva-style). */
export const TEXT_EFFECTS = ['none', 'lift', 'hollow', 'splice', 'outline', 'echo', 'glitch', 'neon', 'background', 'glow', 'block', 'cast', 'sticker', 'press'] as const
export const TEXT_EFFECT_NAMES: Record<TextEffect, string> = {
  none: 'None', lift: 'Lift', hollow: 'Hollow', splice: 'Splice', outline: 'Outline', echo: 'Echo', glitch: 'Glitch', neon: 'Neon', background: 'Background',
  glow: 'Glow', block: 'Block', cast: 'Long shadow', sticker: 'Sticker', press: 'Pressed' // Round 193
}
/** The effects that use the second colour. */
export const EFFECT_USES_COLOR: Record<TextEffect, boolean> = { none: false, lift: false, hollow: false, splice: true, outline: true, echo: false, glitch: false, neon: true, background: true, glow: true, block: true, cast: false, sticker: true, press: false }

/** CSS for a text effect, given the text colour (f.color) and the effect colour. Shared by every window; pages.ts has the same in plain JS. */
export function effectCss(f: TextFormat): Record<string, string> {
  const c = f.color, e = f.effectColor ?? '#ff3cac'
  switch (f.effect) {
    case 'lift': return { textShadow: '0 0.08em 0.4em rgba(0,0,0,0.55)' }
    case 'hollow': return { color: 'transparent', WebkitTextStroke: `0.035em ${c}`, textShadow: 'none' }
    case 'splice': return { color: 'transparent', WebkitTextStroke: `0.035em ${c}`, textShadow: `0.07em 0.07em 0 ${e}` }
    case 'outline': return { WebkitTextStroke: `0.08em ${e}`, paintOrder: 'stroke fill', textShadow: 'none' }
    case 'echo': return { textShadow: `0.06em 0.06em 0 ${rgba(c, 50)}, 0.12em 0.12em 0 ${rgba(c, 30)}, 0.18em 0.18em 0 ${rgba(c, 15)}` }
    case 'glitch': return { textShadow: '-0.05em 0 0 rgba(0,255,255,0.85), 0.05em 0 0 rgba(255,0,200,0.85)' }
    case 'neon': return { textShadow: `0 0 0.05em #fff, 0 0 0.15em ${e}, 0 0 0.35em ${e}, 0 0 0.7em ${e}` }
    case 'background': return { background: e, padding: '0.05em 0.3em', borderRadius: '0.15em', boxDecorationBreak: 'clone', WebkitBoxDecorationBreak: 'clone', textShadow: 'none' }
    case 'glow': return { textShadow: `0 0 .2em ${e}, 0 0 .5em ${e}, 0 0 .9em ${e}` }
    case 'block': return { textShadow: [15, 30, 45, 60, 75, 90].map((i) => `.0${i}em .0${i}em 0 ${e}`).join(',') }
    case 'cast': return { textShadow: [15, 30, 45, 60, 75, 90, 105, 120, 135, 150, 165, 180, 195, 210, 225, 240].map((i) => { const d = `.${('00' + i).slice(-3)}em`; return `${d} ${d} 0 rgba(0,0,0,${(250 - i) / 1000})` }).join(',') }
    case 'sticker': return { WebkitTextStroke: `.16em ${e}`, paintOrder: 'stroke fill', textShadow: '0 .1em .18em rgba(0,0,0,.45)' }
    case 'press': return { textShadow: '0 -.025em 0 rgba(0,0,0,.55), 0 .03em 0 rgba(255,255,255,.45)' }
    default: return {}
  }
}

/** The extra text styling as CSS property values (shared by every window and the browser-source page). */
export function extraTextCss(f: TextFormat): Record<string, string | number> {
  const deco = [f.underline ? 'underline' : '', f.strike ? 'line-through' : ''].filter(Boolean).join(' ')
  return {
    ...(f.italic ? { fontStyle: 'italic' } : {}),
    ...(deco ? { textDecoration: deco } : {}),
    ...(f.letterSpacing ? { letterSpacing: `${f.letterSpacing / 100}em` } : {}),
    ...(f.caps && f.caps !== 'none' ? { textTransform: CAPS[f.caps] } : {}),
    ...(f.weight ? { fontWeight: f.weight } : {}),
    ...(f.opacity !== undefined && f.opacity < 100 ? { opacity: f.opacity / 100 } : {}),
    ...(f.orient || f.dir || f.vertical ? orientCss(textOrient(f)) : {}), // nothing chosen: the browser's own order for every script
    ...(f.justify ? { textAlign: 'justify', textAlignLast: f.align } : {}),
    ...(f.effect && f.effect !== 'none' && f.effect !== 'background' ? effectCss(f) : {})
  }
}

/** Round 45: the text directions, in the order the editors offer them. */
export const TEXT_ORIENTS = ['ltr', 'rtl', 'ttb', 'btt', 'stacked', 'vertical', 'angleCcw', 'angleCw', 'up', 'down'] as const
export const TEXT_ORIENT_NAMES: Record<TextOrient, string> = {
  ltr: 'Left to right', rtl: 'Right to left', ttb: 'Top to bottom', btt: 'Bottom to top', stacked: 'Stacked', vertical: 'Vertical text',
  angleCcw: 'Angle counterclockwise', angleCw: 'Angle clockwise', up: 'Rotate text up', down: 'Rotate text down'
}

/** The direction in force: `orient`, or what Round 44's `dir`/`vertical` meant. */
export const textOrient = (f: TextFormat): TextOrient => f.orient ?? (f.vertical ? 'ttb' : f.dir === 'rtl' ? 'rtl' : 'ltr')

/** How far the whole text is turned (degrees, clockwise), for the angle and rotate directions and bottom to top. */
export function orientRotation(o: TextOrient): number {
  return o === 'angleCcw' ? -45 : o === 'angleCw' ? 45 : o === 'btt' || o === 'up' ? 180 : 0
}

/** The directions whose lines run up or down the box (they wrap at the box's height and sit in its middle). */
export const isVerticalOrient = (o: TextOrient): boolean => o === 'ttb' || o === 'btt' || o === 'stacked' || o === 'vertical' || o === 'up' || o === 'down'
/** The 45° directions: the text is drawn narrower so that, turned, it stays inside its box. */
export const isAngledOrient = (o: TextOrient): boolean => o === 'angleCcw' || o === 'angleCw'

/** The writing mode and reading order for a direction (the turn is drawn separately: see orientRotation). */
export function orientCss(o: TextOrient): Record<string, string> {
  switch (o) {
    // "Override" makes the order visible in any script: English typed right to left reads backwards, Arabic forced left to right too.
    case 'ltr': return { direction: 'ltr', unicodeBidi: 'bidi-override' }
    case 'rtl': return { direction: 'rtl', unicodeBidi: 'bidi-override' }
    // Rotate text up / down are the spreadsheet names for bottom to top / top to bottom: the letters turned, lines along the box's height.
    case 'ttb': case 'btt': case 'up': case 'down': return { writingMode: 'vertical-rl', textOrientation: 'mixed' }
    case 'stacked': return { writingMode: 'vertical-lr', textOrientation: 'upright' }
    case 'vertical': return { writingMode: 'vertical-rl', textOrientation: 'upright' }
    default: return {}
  }
}

/** Round 44: a bullet or a number at the start of each line that has words (works on plain and rich text alike). */
export function listText(text: string, list: TextFormat['list']): string {
  if (!list || list === 'none') return text
  let n = 0
  return text.split('\n').map((line) => (line.replace(/<[^>]*>/g, '').trim() ? `${list === 'bullet' ? '•' : `${++n}.`}\u00a0${line}` : line)).join('\n')
}

/** The background behind the text, when there is one: a panel behind the whole text, or a highlight behind each line. */
export function textBox(f: TextFormat): { style: 'block' | 'lines'; background: string; radius: string; pad: string } | null {
  if (!f.boxColor && f.effect === 'background') return { style: 'lines', background: f.effectColor ?? '#ff3cac', radius: '0.15em', pad: '0.3em' }
  if (!f.boxColor) return null
  const op = f.boxOpacity ?? 70
  if (op <= 0) return null
  return { style: f.boxStyle ?? 'block', background: rgba(f.boxColor, op), radius: `${(f.boxRadius ?? 20) / 100}em`, pad: `${(f.boxPad ?? 30) / 100}em` }
}

/** A slide background colour: #rrggbb, or "transparent" (nothing behind the words: black on a projector, see-through in OBS and vMix). */
export const TRANSPARENT = 'transparent'
/** Round 179: or a blend of two or three colours, written exactly as bgGradient() writes it (so nothing else can reach the CSS). */
const BG_BLEND = /^(?:linear-gradient\((\d{1,3})deg|radial-gradient\(circle at 50% 50%), (#[0-9a-fA-F]{6}), (?:(#[0-9a-fA-F]{6}), )?(#[0-9a-fA-F]{6})\)$/
export interface BgBlend { type: 'gradient'; from: string; to: string; angle: number; mid?: string; kind?: 'linear' | 'radial' }
export const bgGradient = (g: BgBlend): string => {
  const stops = `${g.from}, ${g.mid ? `${g.mid}, ` : ''}${g.to}`
  return g.kind === 'radial' ? `radial-gradient(circle at 50% 50%, ${stops})` : `linear-gradient(${Math.round(Math.min(360, Math.max(0, g.angle)))}deg, ${stops})`
}
export function parseBgGradient(v: unknown): BgBlend | null {
  const m = typeof v === 'string' ? BG_BLEND.exec(v) : null
  if (!m || Number(m[1] ?? 0) > 360) return null
  return { type: 'gradient', from: m[2], to: m[4], angle: m[1] === undefined ? 0 : Number(m[1]), ...(m[3] ? { mid: m[3] } : {}), ...(m[1] === undefined ? { kind: 'radial' as const } : {}) }
}
export const isBgColor = (v: unknown): v is string => typeof v === 'string' && (/^#[0-9a-fA-F]{6}$/.test(v) || v === TRANSPARENT || parseBgGradient(v) !== null)
