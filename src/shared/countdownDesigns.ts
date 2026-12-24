/**
 * Round 44: built-in countdown designs. Each design is ONE template (resources/countdowns/<id>.svg, made from the per-length SVGs by
 * scripts/build-countdown-designs.mjs) that runs for any length: 1, 3, 5, 10, 15 minutes or anything else. LeurCast draws the SVG
 * inline, shows the digits from the real timer and moves the SVG's own clock with it, so pausing, resuming and joining late all
 * stay in step on every screen. Colours and words can be changed per countdown without touching the template.
 */

export interface CountdownDesign {
  id: string
  name: string
  group: 'Modern' | 'Scenes' | 'Premium' | 'Live'
  /** Short countdowns (under 10 minutes) use a second layout, <id>-short.svg, with one digit for the minutes. */
  short: boolean
  /** Words in the design besides the digits (STARTING SOON, MIN, SEC…), in order; the operator can change each. */
  words: string[]
  /** The colours worth changing, most used first. */
  colors: string[]
  /** Round 64: what each word is for, when the word itself says nothing (a live design's words start empty). */
  wordLabels?: string[]
  /** Round 64: a live design (drawn on a canvas each frame by components/liveCountdowns) instead of an SVG template: its scene. */
  live?: 'aurora' | 'goldenBokeh' | 'nebula' | 'stageBeams' | 'deepOcean'
}

/** The groups of built-in designs, in the order they are offered. */
export const DESIGN_GROUPS: { id: CountdownDesign['group']; label: string }[] = [
  { id: 'Modern', label: 'Modern' }, { id: 'Scenes', label: 'Scenes' }, { id: 'Premium', label: 'Premium scenes' }, { id: 'Live', label: 'Premium live' }
]

export const COUNTDOWN_DESIGNS: CountdownDesign[] = [
  { id: "classic", name: "Classic Tiles", group: "Modern", short: false, words: ["MINUTES", "SECONDS"], colors: ["#00e676", "#ff1744", "#2979ff", "#8e86a8", "#ffb347", "#ff3b5c", "#8b5cf6", "#ff7a18"] },
  { id: "ring", name: "Ring", group: "Modern", short: true, words: ["STARTING SOON", "MIN", "SEC", "PLEASE TAKE YOUR SEATS", "TIME'S UP"], colors: ["#ff1744", "#2979ff", "#00e676", "#9db4e0", "#2563eb", "#c026d3", "#ffffff", "#060a18"] },
  { id: "orbit", name: "Orbit", group: "Modern", short: false, words: ["MIN", "SEC"], colors: ["#2dffd0", "#00e676", "#2979ff", "#ff1744", "#ffcf5a", "#ff3b5c", "#00ffc8", "#00ffa3"] },
  { id: "golden-rays", name: "Golden Rays", group: "Modern", short: false, words: [], colors: ["#ffe9a0", "#fff6c8", "#7dffb0", "#ff4d6d", "#00e676", "#2979ff", "#ffffff", "#ff1744"] },
  { id: "hex", name: "Hex Neon", group: "Modern", short: true, words: [], colors: ["#2979ff", "#00e676", "#ff1744", "#c6ff00", "#ff2d3d", "#10140a", "#07090a", "#030405"] },
  { id: "liquid", name: "Liquid", group: "Modern", short: false, words: [], colors: ["#1a1245", "#ff4d8d", "#00e676", "#2979ff", "#ff1744", "#ff6b6b", "#7c5cff", "#ffd93d"] },
  { id: "synthwave", name: "Synthwave", group: "Modern", short: false, words: [], colors: ["#00e676", "#2979ff", "#ff1744", "#14002c", "#ff3cac", "#00e5ff", "#ff4fa3", "#ff8ac8"] },
  { id: "christmas", name: "Christmas", group: "Scenes", short: false, words: [], colors: ["#ffd45a", "#fff4d6", "#5dff9a", "#ff3b3b", "#2979ff", "#ff1744", "#4da3ff", "#ff7ad9"] },
  { id: "forest", name: "Forest", group: "Scenes", short: false, words: [], colors: ["#fff8d8", "#2979ff", "#ff1744", "#00e676", "#fff3a0", "#e4ff7a", "#c9ff8a", "#cfeee0"] },
  { id: "night", name: "Night Lake", group: "Scenes", short: false, words: [], colors: ["#e6efff", "#eaf2ff", "#dfe9ff", "#ffffff", "#cfe0ff", "#fff3df", "#00e676", "#ff1744"] },
  { id: "storm", name: "Storm", group: "Scenes", short: false, words: [], colors: ["#e6f3ff", "#ff1744", "#2979ff", "#00e676", "#8fb0f0", "#d6ebf7", "#12161c", "#cfe0ff"] },
  { id: "sunrise", name: "Sunrise", group: "Scenes", short: false, words: [], colors: ["#fff4cf", "#00e676", "#2979ff", "#ff1744", "#ffd27a", "#1d1740", "#7dffb0", "#fff1c0"] },
  // Round 64: the premium designs: photo scenes (SVG templates like the others) and live ones drawn on a canvas every frame.
  { id: "p-aurora", name: "Aurora Sky", group: "Premium", short: false, words: [], colors: ["#2979ff", "#ff1744", "#5dffb0", "#8fd8ff", "#00e676", "#b06cff", "#f0fff8", "#ff4d5e"] },
  { id: "p-bokeh-city", name: "City Bokeh", group: "Premium", short: false, words: [], colors: ["#ffe9c0", "#ff9a5a", "#fff1d0", "#ffd27a", "#ff1744", "#2979ff", "#00e676", "#ffb454"] },
  { id: "p-embers", name: "Embers", group: "Premium", short: false, words: [], colors: ["#ffd27a", "#ff6a1a", "#ffb04a", "#ff8a2a", "#ff1744", "#2979ff", "#00e676", "#ff9a3c"] },
  { id: "p-gold-dust", name: "Gold Dust", group: "Premium", short: false, words: [], colors: ["#fff0c0", "#ffd27a", "#ffb347", "#ffe9b0", "#ff1744", "#2979ff", "#00e676", "#ff4d5e"] },
  { id: "p-milky-way", name: "Milky Way", group: "Premium", short: false, words: [], colors: ["#2979ff", "#ff1744", "#00e676", "#ffd9a0", "#9fc8ff", "#fff8ee", "#ff4d5e", "#000208"] },
  { id: "p-mist-mountains", name: "Misty Mountains", group: "Premium", short: false, words: [], colors: ["#8fb0ff", "#cfe0ff", "#ffc08a", "#ff1744", "#00e676", "#2979ff", "#e4ff7a", "#fff3a0"] },
  { id: "p-new-year", name: "New Year", group: "Premium", short: false, words: [], colors: ["#ffe9b0", "#ffd27a", "#f5d56a", "#ffd45a", "#cfe8ff", "#ffb347", "#ff8a3d", "#fff4d6"] },
  { id: "p-nebula", name: "Nebula", group: "Premium", short: false, words: [], colors: ["#dff4ff", "#2979ff", "#00e676", "#ff1744", "#c9a6ff", "#ffb27a", "#ffffff", "#ff4d5e"] },
  { id: "p-planetrise", name: "Planetrise", group: "Premium", short: false, words: [], colors: ["#9fe0ff", "#bfe8ff", "#ff1744", "#00e676", "#2979ff", "#ffffff", "#f4f9ff", "#ff4d5e"] },
  { id: "p-prism", name: "Prism", group: "Premium", short: false, words: [], colors: ["#ffb27a", "#ff1744", "#00e676", "#ff6ad0", "#7ae0ff", "#2979ff", "#ff4d5e", "#9fd8ff"] },
  { id: "p-storm-clouds", name: "Storm Clouds", group: "Premium", short: false, words: [], colors: ["#9fc8ff", "#ff4d5e", "#2979ff", "#ff1744", "#00e676", "#8fb0f0", "#ffffff", "#cfe0ff"] },
  { id: "p-underwater", name: "Underwater", group: "Premium", short: false, words: [], colors: ["#bdf6ff", "#cfffff", "#e8ffff", "#2979ff", "#01141c", "#5ff0ff", "#ff1744", "#8fffff"] },
  { id: "live-aurora", name: "Aurora Ribbons", group: "Live", short: false, words: [""], wordLabels: ["Words above the time"], colors: ["#5dffb0", "#4cc9ff"], live: "aurora" },
  { id: "live-golden-bokeh", name: "Golden Bokeh", group: "Live", short: false, words: [""], wordLabels: ["Words above the time"], colors: ["#ffd36b", "#ff9a3c"], live: "goldenBokeh" },
  { id: "live-nebula", name: "Nebula Swirl", group: "Live", short: false, words: [""], wordLabels: ["Words above the time"], colors: ["#b58cff", "#ff5fb0"], live: "nebula" },
  { id: "live-stage-beams", name: "Stage Beams", group: "Live", short: false, words: [""], wordLabels: ["Words above the time"], colors: ["#7fd0ff", "#c46bff"], live: "stageBeams" },
  { id: "live-deep-ocean", name: "Deep Ocean", group: "Live", short: false, words: [""], wordLabels: ["Words above the time"], colors: ["#62f0ff", "#3f86ff"], live: "deepOcean" }
]

/** The lengths offered as quick buttons. Any other length can be typed. */
export const DESIGN_LENGTHS = [1, 3, 5, 10, 15]

export const countdownDesign = (id: unknown): CountdownDesign | undefined => (typeof id === 'string' ? COUNTDOWN_DESIGNS.find((d) => d.id === id) : undefined)

/** The template file for a length: the short layout under 10 minutes when the design has one. */
export const designFile = (d: CountdownDesign, lengthSec: number): string => (d.short && lengthSec < 600 ? `${d.id}-short` : d.id)

/** A countdown's own changes to a design: colours swapped (from → to) and words replaced (by index). */
export interface DesignLook {
  colors?: Record<string, string>; words?: Record<string, string>
  /** Round 65: a live design's scene turned round the colour wheel, in degrees (−180…180). Round 66: also a photo design's photos. */
  hue?: number
  /** Round 66: the scene's (or the photos') brightness in percent (40…160; 100 is as designed). */
  bright?: number
}

const HEX = /^#[0-9a-f]{6}$/
export function isDesignLook(x: unknown): x is DesignLook {
  if (typeof x !== 'object' || x === null) return false
  const o = x as Record<string, unknown>
  const colors = o.colors === undefined || (typeof o.colors === 'object' && o.colors !== null && Object.entries(o.colors).length <= 40 &&
    Object.entries(o.colors).every(([k, v]) => HEX.test(k) && typeof v === 'string' && HEX.test(v)))
  const words = o.words === undefined || (typeof o.words === 'object' && o.words !== null && Object.entries(o.words).length <= 20 &&
    Object.entries(o.words).every(([k, v]) => /^\d{1,2}$/.test(k) && typeof v === 'string' && v.length <= 80))
  const hue = o.hue === undefined || (typeof o.hue === 'number' && Number.isInteger(o.hue) && o.hue >= -180 && o.hue <= 180)
  const bright = o.bright === undefined || (typeof o.bright === 'number' && Number.isInteger(o.bright) && o.bright >= 40 && o.bright <= 160)
  return colors && words && hue && bright
}

const xmlText = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const num = (n: number): string => String(Math.round(n * 1000) / 1000)
const num4 = (n: number): string => String(Math.round(n * 100000) / 100000)

/** Swaps colours in SVG text (any case), all at once so a swap never feeds into another. */
export function recolor(svg: string, colors: Record<string, string> | undefined): string {
  const map = new Map(Object.entries(colors ?? {}).filter(([a, b]) => a !== b).map(([a, b]) => [a.toLowerCase(), b]))
  if (!map.size) return svg
  return svg.replace(/#[0-9a-fA-F]{6}\b/g, (c) => map.get(c.toLowerCase()) ?? c)
}

/** Gives every id a prefix (and every reference to it), so two copies of a design on one page never borrow each other's parts. */
export function prefixIds(svg: string, prefix: string): string {
  return svg.replace(/\sid="([^"]+)"/g, ` id="${prefix}$1"`).replace(/url\(#([^)]+)\)/g, `url(#${prefix}$1)`).replace(/href="#([^"]+)"/g, `href="#${prefix}$1"`)
}

/** Never lets anything that could run into the page, even from a damaged template (the built-in ones are checked when made). */
export function inertSvg(svg: string): string {
  return svg.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '').replace(/\son\w+\s*=\s*("[^"]*"|'[^']*')/gi, '')
    .replace(/(href\s*=\s*")(?!#|data:image\/)[^"]*"/gi, '$1#"').replace(/<\?xml[^>]*>/g, '')
}

/**
 * The template as SVG for a countdown of `lengthSec` seconds: timings filled in, colours and words changed, ids prefixed. The SVG
 * fills its box (it keeps its 16:9 shape and covers). Digits start hidden; the view shows them.
 */
export function instantiateDesign(template: string, lengthSec: number, look: DesignLook | undefined, prefix: string, wholeScene = false): string {
  const T = Math.max(1, Math.round(lengthSec))
  let s = template
    .replace(/\{\{D0\}\}/g, num(T)).replace(/\{\{D1\}\}/g, num(T + 1))
    .replace(/keyTimes="([^"]*\{\{E[^"]*)"/g, (_m, kt: string) => {
      // "n seconds before the end" as a share of the animation. Kept strictly in order: a 1-minute countdown would otherwise make
      // "60 seconds before the end" the same moment as the start, and the browser drops an animation whose times do not climb.
      let prev = -1
      const out = kt.split(';').map((k) => {
        const m = k.match(/^\{\{E([01]):([\d.]+)\}\}$/)
        let v = m ? (T - Number(m[2])) / (T + Number(m[1])) : Number(k)
        v = Math.min(1, Math.max(v, prev < 0 ? 0 : prev + 0.0001))
        prev = v
        return num4(v)
      })
      return `keyTimes="${out.join(';')}"`
    })
    .replace(/\{\{B:(-?[\d.]+)\}\}/g, (_m, n) => num(T - Number(n)))
  if (look?.words) s = s.replace(/(data-cdt="(\d+)"[^>]*>)[^<]*</g, (m, open, i) => (look.words?.[i] !== undefined ? `${open}${xmlText(look.words[i])}<` : m))
  s = recolor(s, look?.colors)
  const pf = photoFilter(look)
  // Round 67: the drawn Scenes have no photo: the whole picture turns, except the digits and the words.
  if (pf && wholeScene) s = filterScene(s, pf)
  // Round 162: the drawn parts made into pictures ahead of time (data-flat) are not photos: they keep their colours, as before
  else if (pf) s = s.replace(/<image\b(?![^>]*\sdata-flat)/g, `<image style="filter:${pf}"`)
  s = s.replace(/<svg\b([^>]*)>/, (_m, a) => `<svg${a.replace(/\s(width|height|preserveAspectRatio)="[^"]*"/g, '')} width="100%" height="100%" preserveAspectRatio="xMidYMid slice">`)
  return prefixIds(inertSvg(s), prefix)
}

/** Round 66: the photo designs (the Premium scenes with photos inside); their photos can be turned and brightened. */
const NO_PHOTO = new Set(['p-new-year'])
export const designHasPhoto = (d: CountdownDesign): boolean => d.group === 'Premium' && !NO_PHOTO.has(d.id)

/** Round 67: the original drawn Scenes (Christmas, Forest, Night Lake, Storm, Sunrise): their whole picture can be turned and brightened. */
export const designIsScene = (d: CountdownDesign): boolean => d.group === 'Scenes' && !d.live

/**
 * Round 67: puts `filter` on everything the SVG draws except the digits (data-cd, and the glow that copies them with href="#digits")
 * and the words (data-cdt), which keep their own colours. Top-level parts in a row share one group, in the same order, so what
 * is drawn over what does not change. <defs>, <style> and <metadata> are left alone.
 */
export function filterScene(svg: string, filter: string): string {
  const open = svg.match(/<svg\b[^>]*>/)
  if (!open || open.index === undefined) return svg
  const start = open.index + open[0].length
  const end = svg.lastIndexOf('</svg>')
  if (end < start) return svg
  const body = svg.slice(start, end)
  type Part = { text: string; keep: boolean }
  const parts: Part[] = []
  const tag = /<(\/?)([A-Za-z][\w:-]*)\b[^>]*?(\/?)>|<!--[\s\S]*?-->/g
  let depth = 0, from = 0, last = 0
  let m: RegExpExecArray | null
  const push = (text: string, name: string): void => {
    const keep = /^(defs|style|metadata|title|desc)$/i.test(name) || /\sdata-cdt?="/.test(text) || /href="#digits"/.test(text)
    parts.push({ text, keep })
  }
  while ((m = tag.exec(body))) {
    if (m[0].startsWith('<!--')) continue
    const [, close, name, self] = m
    if (close) {
      depth--
      if (depth === 0) { push(body.slice(from, tag.lastIndex), name); last = tag.lastIndex }
      continue
    }
    if (depth === 0) { if (body.slice(last, m.index).trim()) parts.push({ text: body.slice(last, m.index), keep: true }); from = m.index }
    if (self) { if (depth === 0) { push(body.slice(from, tag.lastIndex), name); last = tag.lastIndex } }
    else depth++
  }
  if (depth !== 0) return svg // not well formed: leave it as it is
  parts.push({ text: body.slice(last), keep: true })
  let out = ''
  let inGroup = false
  for (const p of parts) {
    const wrap = !p.keep && p.text.trim() !== ''
    if (wrap && !inGroup) { out += `<g data-scene-filter="1" style="filter:${filter}">`; inGroup = true }
    if (!wrap && inGroup && p.text.trim() !== '') { out += '</g>'; inGroup = false }
    out += p.text
  }
  if (inGroup) out += '</g>'
  return svg.slice(0, start) + out + svg.slice(end)
}

/** Round 66: the CSS filter for a look's hue and brightness ('' when neither is changed). */
export function photoFilter(look: DesignLook | undefined): string {
  const hue = Math.round(Number(look?.hue) || 0), bright = Math.round(Number(look?.bright) || 100)
  const parts: string[] = []
  if (hue && hue >= -180 && hue <= 180) parts.push(`hue-rotate(${hue}deg)`)
  if (bright !== 100 && bright >= 40 && bright <= 160) parts.push(`brightness(${bright}%)`)
  return parts.join(' ')
}

export type DigitPlace = 's1' | 's10' | 'm1' | 'm10'

/** The digit each place shows for `sec` seconds left (minutes past 99 keep their last two digits). */
export function digitsFor(sec: number): Record<DigitPlace, number> {
  const r = Math.max(0, Math.floor(sec))
  return { s1: r % 10, s10: Math.floor((r % 60) / 10), m1: Math.floor(r / 60) % 10, m10: Math.floor(r / 600) % 10 }
}

/** Reads data-cd="m1:0,2,3": the place and the digits the element is shown for. */
export function parseDigitTag(v: string | null): { place: DigitPlace; digits: number[] } | null {
  const m = v?.match(/^(s1|s10|m1|m10):([\d,]+)$/)
  return m ? { place: m[1] as DigitPlace, digits: m[2].split(',').map(Number) } : null
}

/** Round 64: a live design's two colours and its words above the time, with the countdown's own changes. */
export function liveLook(d: CountdownDesign, look: DesignLook | undefined): { c1: string; c2: string; label: string; hue: number; bright: number } {
  const [a, b] = d.colors
  return { c1: look?.colors?.[a] ?? a, c2: look?.colors?.[b] ?? b, label: (look?.words?.['0'] ?? d.words[0] ?? '').slice(0, 80), hue: look?.hue ?? 0, bright: look?.bright ?? 100 }
}
