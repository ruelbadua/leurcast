import type { MotionEffect } from './motionLoops'

/**
 * Round 44: every kind of motion loop LeurCast can put behind slides, countdowns, playlists and presentations, under one id:
 *   <name>        a built-in loop drawn from layers (shared/motionLoops)
 *   svg-<name>    a built-in motion design: an animated SVG shipped in resources/motion (scripts/build-motion-designs.mjs)
 *   a-<assetId>   a motion loop the operator imported into the media library (SVG, GIF, or a background video)
 *   u-<key>       the operator's own design (the motion loop editor): another loop with new colours, speed, effects and a name
 */

export type SvgMotionGroup = 'Worship' | 'Event' | 'Dark' | 'Studio'
export interface SvgMotion { id: string; name: string; group: SvgMotionGroup; colors: string[] }

export const SVG_MOTIONS: SvgMotion[] = [
  { id: 'svg-worship-soft', name: "Soft Worship", group: 'Worship', colors: ["#ffe2a8","#c46bd6","#2f7bff","#ffd98f","#ffd18a","#050816","#141245","#2a0f45"] },
  { id: 'svg-light-ribbon', name: "Light Ribbon", group: 'Event', colors: ["#12379f","#44207f","#5a2c30","#bfe0ff","#7d8cff","#01030a","#080f2a","#0d0814"] },
  { id: 'svg-dark-obsidian-waves', name: "Obsidian Waves", group: 'Dark', colors: ["#010104","#04060f","#2b3cff","#00c2c7","#a42bff","#cfe8ff","#1a2766","#142055"] },
  { id: 'svg-dark-particle-globe', name: "Particle Globe", group: 'Dark', colors: ["#bfeaff","#1e5bff","#12d8c8","#7a35ff","#d8f2ff","#6fc8ff","#35f0e0","#a66bff"] },
  { id: 'svg-dark-light-tunnel', name: "Light Tunnel", group: 'Dark', colors: ["#ff3fb4","#3a4dff","#ff8a3d","#fff2fb","#ffe3f6","#ff37b0","#030106","#0a0414"] },
  { id: 'svg-dark-neural-network', name: "Neural Network", group: 'Dark', colors: ["#e8ffff","#0a8fb0","#2438d8","#7b2fd0","#d6fbff","#7ff6ff","#01040a","#04121f"] },
  { id: 'svg-dark-galaxy-vortex', name: "Galaxy Vortex", group: 'Dark', colors: ["#6a2cff","#ff5a7a","#1d6bff","#fff1dc","#ff9a6a","#fff4f0","#ffd9b0","#ff7fa8"] },
  { id: 'svg-dark-hexagon-pulse', name: "Hexagon Pulse", group: 'Dark', colors: ["#1668ff","#00d4b4","#8a3dff","#d9f4ff","#7fd8ff","#020409","#07101f","#010207"] },
  { id: 'svg-dark-light-pillars', name: "Light Pillars", group: 'Dark', colors: ["#ff9a3d","#7a4dff","#c23dff","#ff8fd0","#ff3d9a","#ff5a62","#ffffff","#ff3d81"] },
  { id: 'svg-event-aurora', name: "Aurora", group: 'Event', colors: ["#19e6a8","#22b8ff","#8a5cff","#ff5cc8","#e8fbff","#02101c","#0a0a2a"] },
  { id: 'svg-event-golden-bokeh', name: "Golden Bokeh", group: 'Event', colors: ["#ffc766","#ffe2a8","#ffe3a6","#d98a1f","#ffd27a","#0b0806","#1d1208","#080605"] },
  { id: 'svg-event-stage-lights', name: "Stage Lights", group: 'Event', colors: ["#2ad4ff","#ff3fa4","#ffb13d","#ffffff","#8b3dff","#9d6bff","#07051a","#12072b"] },
  { id: 'svg-event-clean-waves', name: "Clean Waves", group: 'Event', colors: ["#3d7bff","#7fd8ff","#ffffff","#dfe9f7","#8fd3ff","#a78bfa","#34d1c9","#1b3a8f"] },
  { id: 'svg-event-black-gold', name: "Black Gold", group: 'Event', colors: ["#ffffff","#000000","#8a5e17","#f2cd75","#ffd98a","#0c0a07","#1f1809","#100d08"] },
  { id: 'svg-event-magenta-violet', name: "Magenta Violet", group: 'Event', colors: ["#ffffff","#000000","#8a4dff","#ff8fd0","#ffc2ee","#180846","#3d126e","#6d1b72"] },
  { id: 'svg-event-motion', name: "Event Motion", group: 'Event', colors: ["#23d3b1","#ffc247","#ff5a52","#f5f1e8","#0a0e27","#3454ff","#151b45","#171f52"] },
  { id: 'svg-event-royal-blue', name: "Royal Blue", group: 'Event', colors: ["#ffffff","#000000","#2f7cff","#8fe4ff","#a9d4ff","#040f36","#0c2a78","#123f9a"] },
  { id: 'svg-studio-corporate-geometric', name: "Corporate Geometric", group: 'Studio', colors: ["#9ff0ff","#061637","#8fd8ff","#8ff3ff","#3f86ff","#d9fbff","#1f6bff","#12d6c5"] },
  { id: 'svg-studio-luxury-gold', name: "Luxury Gold", group: 'Studio', colors: ["#fff3cf","#d9a94c","#b87a1e","#ffe3a3","#e8ac48","#040302","#120c05","#050403"] },
  { id: 'svg-studio-worship-sun-cross', name: "Worship Sun Cross", group: 'Studio', colors: ["#fff0cc","#ffb25e","#f3a98e","#8f7ad8","#ffe9bd","#ffcd91","#060a26","#2a2263"] },
  { id: 'svg-studio-event-energy', name: "Event Energy", group: 'Studio', colors: ["#ff2fa8","#1fe4ff","#c45cff","#ffe66b","#7a3bff","#ffffff","#000000","#07021a"] },
  { id: 'svg-worship-sunrise', name: "Worship Sunrise", group: 'Worship', colors: ["#ffe9bd","#ffbd70","#ffd9a0","#8fb4ff","#ffd59a","#ffcf90","#02030c","#b9718a"] },
]

export const svgMotion = (id: string): SvgMotion | undefined => SVG_MOTIONS.find((m) => m.id === id)
export const svgMotionUrl = (id: string): string => `media://builtin-motion/${id}.svg`
export const svgMotionThumbUrl = (id: string): string => `media://builtin-motion/thumbs/${id}.jpg`

/** The operator's own motion design (kept in Settings.motionDesigns, so every screen has it). */
export interface MotionDesign {
  id: string
  name: string
  mood: string
  /** The loop it starts from: a built-in loop, a built-in motion design or an imported loop (never another of your designs). */
  base: string
  /** Colours of the base swapped for others (#rrggbb to #rrggbb). */
  colors?: Record<string, string>
  /** 25 to 400 (%): how fast it moves. */
  speed: number
  /** The whole picture shifted round the colour wheel (-180 to 180), made more or less colourful and lighter or darker (%). */
  hue: number
  saturation: number
  brightness: number
  /** Mirrored left to right. */
  mirror: boolean
  /** Slowly moving closer and back (a gentle zoom). */
  zoom: boolean
  /** An extra moving layer on top: stars, rays, snow… with its colours. */
  overlay: MotionEffect
  overlayColor?: string
  overlayColor2?: string
}

const HEX = /^#[0-9a-f]{6}$/
export const USER_ID = /^u-[a-z0-9]{4,24}$/
export const ASSET_ID = /^a-([1-9]\d{0,11})$/
export const OVERLAYS: MotionEffect[] = ['none', 'stars', 'rays', 'waves', 'embers', 'bokeh', 'ribbons', 'dust', 'grid', 'streaks', 'rings', 'clouds', 'lattice', 'leaks', 'snow', 'kaleido', 'shimmer']

export const assetMotionId = (assetId: number): string => `a-${assetId}`
export const motionAssetId = (id: string): number | null => { const m = ASSET_ID.exec(id); return m ? Number(m[1]) : null }

export function newMotionDesign(base: string, name: string, mood = 'Custom'): MotionDesign {
  return { id: `u-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, name, mood, base, speed: 100, hue: 0, saturation: 100, brightness: 100, mirror: false, zoom: false, overlay: 'none' }
}

const num = (x: unknown, lo: number, hi: number): boolean => typeof x === 'number' && Number.isFinite(x) && x >= lo && x <= hi
const str = (x: unknown, max: number): boolean => typeof x === 'string' && x.length <= max

export function isMotionDesign(x: unknown, isBase: (id: string) => boolean): x is MotionDesign {
  if (typeof x !== 'object' || x === null) return false
  const d = x as Record<string, unknown>
  return typeof d.id === 'string' && USER_ID.test(d.id) && str(d.name, 80) && (d.name as string).trim() !== '' && str(d.mood, 40) &&
    typeof d.base === 'string' && !USER_ID.test(d.base) && isBase(d.base) &&
    (d.colors === undefined || (typeof d.colors === 'object' && d.colors !== null && Object.entries(d.colors).length <= 40 && Object.entries(d.colors).every(([k, v]) => HEX.test(k) && typeof v === 'string' && HEX.test(v)))) &&
    num(d.speed, 25, 400) && num(d.hue, -180, 180) && num(d.saturation, 0, 300) && num(d.brightness, 20, 250) &&
    typeof d.mirror === 'boolean' && typeof d.zoom === 'boolean' && typeof d.overlay === 'string' && OVERLAYS.includes(d.overlay as MotionEffect) &&
    (d.overlayColor === undefined || (typeof d.overlayColor === 'string' && HEX.test(d.overlayColor))) &&
    (d.overlayColor2 === undefined || (typeof d.overlayColor2 === 'string' && HEX.test(d.overlayColor2)))
}

/** The CSS filter for a design's hue, colourfulness and lightness ('' when unchanged). */
export function designFilter(d: Pick<MotionDesign, 'hue' | 'saturation' | 'brightness'>): string {
  const f: string[] = []
  if (d.hue) f.push(`hue-rotate(${d.hue}deg)`)
  if (d.saturation !== 100) f.push(`saturate(${d.saturation}%)`)
  if (d.brightness !== 100) f.push(`brightness(${d.brightness}%)`)
  return f.join(' ')
}

/** Swaps colours (#rrggbb, any case) all at once, so one swap never feeds another. */
export function swapColors(text: string, colors: Record<string, string> | undefined): string {
  const map = new Map(Object.entries(colors ?? {}).filter(([a, b]) => a !== b).map(([a, b]) => [a.toLowerCase(), b]))
  if (!map.size) return text
  return text.replace(/#[0-9a-fA-F]{6}\b/g, (c) => map.get(c.toLowerCase()) ?? c)
}

const scale = (v: string, f: number): string => String(Math.round(Number(v) * f * 1000) / 1000)

/**
 * Makes an animation run at `speed` %: every SVG timing (dur, begin, end, repeatDur) and every CSS animation time is stretched or
 * shortened by the same amount, so the parts keep moving together and a loop still joins up.
 */
export function retime(text: string, speed: number): string {
  if (!speed || speed === 100) return text
  const f = 100 / speed
  const clock = (v: string): string => v.replace(/(-?\d*\.?\d+)(ms|s|min|h)\b/g, (_m, n, u) => scale(n, f) + u)
  return text
    .replace(/\s(dur|begin|end|repeatDur)="([^"]*)"/g, (m, a, v: string) => {
      if (v === 'indefinite' || v === 'media') return m
      // A bare number is seconds; with units or event references only the times change.
      return /^\s*-?\d*\.?\d+\s*$/.test(v) ? ` ${a}="${scale(v.trim(), f)}"` : ` ${a}="${clock(v)}"`
    })
    .replace(/(animation(?:-duration|-delay)?\s*:\s*)([^;"}]+)/g, (_m, k, v: string) => k + clock(v))
}

/** The colours worth offering for a loop's text (its layers or its SVG): the most used #rrggbb values, most used first. */
export function colorsIn(text: string, max = 8): string[] {
  const n = new Map<string, number>()
  for (const m of text.replace(/data:image\/[^"')]*/g, '').matchAll(/#[0-9a-fA-F]{6}\b/g)) { const c = m[0].toLowerCase(); n.set(c, (n.get(c) ?? 0) + 1) }
  return [...n].sort((a, b) => b[1] - a[1]).slice(0, max).map(([c]) => c)
}
