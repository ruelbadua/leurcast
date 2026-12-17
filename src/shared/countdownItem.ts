/**
 * A countdown as a service item: going live with it sets the countdown screen to this length (or target time) and caption, starts it
 * and shows it; the next slide from the service takes it away again.
 * Round 110: each item also keeps its own look (design, font, colours, background, animation, end text…), taken from the countdown
 * screen when the item is made. Changing one countdown item never changes another. Items saved before Round 110 had no look and
 * followed the shared countdown screen; the app gives them one at start-up (freezeCountdownLooks in the main process).
 */
export interface CountdownCue {
  mode: 'duration' | 'toTime'
  durationSec: number // 1..86399
  toTime: string // "HH:MM" (24 hours)
  caption: string // up to 120 characters; '' keeps the countdown's own caption
  look?: CountdownLook
}

/** The keys of the countdown screen that make up a countdown's look (everything except the timing and caption, which are the cue). */
export const LOOK_KEYS = ['endText', 'overrun', 'captionScale', 'timeScale', 'color', 'fontFamily', 'bold', 'shadow', 'showOn', 'bgColor', 'bgColor2', 'bgAssetId',
  'bgKind', 'bgDim', 'bgMotion', 'animation', 'finalAlert', 'bgGradient', 'bgCamera', 'design', 'designLook'] as const
export type LookKey = (typeof LOOK_KEYS)[number]
export type CountdownLook = Partial<Pick<import('./types').CountdownScreen, LookKey>>
const LOOK_SET: ReadonlySet<string> = new Set(LOOK_KEYS)
const LOOK_MAX_CHARS = 64_000

/** A stored look: a plain object with only look keys, of a sane size. */
export function isCountdownLook(x: unknown): x is CountdownLook {
  if (typeof x !== 'object' || x === null || Array.isArray(x)) return false
  if (!Object.keys(x).every((k) => LOOK_SET.has(k))) return false
  try { return JSON.stringify(x).length <= LOOK_MAX_CHARS } catch { return false }
}

/** The look part of a countdown screen. */
export function lookOf(screen: Partial<import('./types').CountdownScreen>): CountdownLook {
  const out: Record<string, unknown> = {}
  for (const k of LOOK_KEYS) if (screen[k] !== undefined) out[k] = screen[k]
  return out as CountdownLook
}
export const DEFAULT_COUNTDOWN_CUE: CountdownCue = { mode: 'duration', durationSec: 300, toTime: '10:00', caption: '' }

export function isCountdownCue(x: unknown): x is CountdownCue {
  if (typeof x !== 'object' || x === null) return false
  const c = x as Record<string, unknown>
  return (c.mode === 'duration' || c.mode === 'toTime') && Number.isInteger(c.durationSec) && (c.durationSec as number) >= 1 && (c.durationSec as number) <= 86399 &&
    typeof c.toTime === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(c.toTime) && typeof c.caption === 'string' && c.caption.length <= 120 && (c.look === undefined || isCountdownLook(c.look))
}

/** "5:00", "1:30:00" */
export function cueLength(sec: number): string {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`
}

/** What the item says in the service list: "Countdown · 5:00" or "Countdown to 10:30". */
export const describeCue = (c: CountdownCue): string => (c.mode === 'duration' ? `Countdown · ${cueLength(c.durationSec)}` : `Countdown to ${c.toTime}`)

/** The countdown screen's settings with this item's look, timing and caption put in. */
export function applyCue<T extends { mode: string; durationSec: number; toTime: string; caption: string }>(screen: T, c: CountdownCue): T {
  // With its own look, nothing of the shared screen's look is kept (a key the item's look leaves out stays out, e.g. no design).
  const base: Record<string, unknown> = { ...screen }
  if (c.look) for (const k of LOOK_KEYS) delete base[k]
  return { ...(base as T), ...(c.look ?? {}), mode: c.mode, durationSec: c.durationSec, toTime: c.toTime, ...(c.caption.trim() ? { caption: c.caption } : {}) }
}

/** The words on the item's slide card: the caption and the time. */
export const cueText = (c: CountdownCue, ownCaption: string): string => `${c.caption.trim() || ownCaption}\n${c.mode === 'duration' ? cueLength(c.durationSec) : c.toTime}`

/** Round 102 (the Countdown editor opened from a countdown item): the keys of the countdown screen that belong to a countdown item (its cue). */
const CUE_KEYS = ['mode', 'durationSec', 'toTime', 'caption'] as const

/** Splits an editor change into the item's new cue (null when no cue key changed) and the rest (for the shared countdown screen). */
export function splitCountdownPatch<CueScreen extends { mode: string; durationSec: number; toTime: string; caption: string }>(cue: CountdownCue, p: Partial<CueScreen>): { cue: CountdownCue | null; rest: Partial<CueScreen> } {
  const rest: Partial<CueScreen> = { ...p }
  let next: CountdownCue | null = null
  for (const k of CUE_KEYS) {
    if (!(k in p)) continue
    delete rest[k]
    const v: unknown = p[k]
    next = next ?? { ...cue }
    if (k === 'mode') { if (v === 'duration' || v === 'toTime') next.mode = v }
    else if (k === 'durationSec' && typeof v === 'number') next.durationSec = Math.max(1, Math.min(86399, Math.round(v)))
    else if (k === 'toTime' && typeof v === 'string') next.toTime = v
    else if (k === 'caption' && typeof v === 'string') next.caption = v.slice(0, 120)
  }
  return { cue: next && isCountdownCue(next) ? next : null, rest }
}


/** Round 110: an item's cue with a look change put in (an item saved without a look starts from the shared countdown screen's). */
export function withLook(cue: CountdownCue, shared: import('./types').CountdownScreen, change: Partial<import('./types').CountdownScreen>): CountdownCue {
  const look: Record<string, unknown> = { ...(cue.look ?? lookOf(shared)) }
  for (const k of LOOK_KEYS) {
    if (!(k in change)) continue
    const v = change[k]
    if (v === undefined) delete look[k]
    else look[k] = v
  }
  return { ...cue, look: look as CountdownLook }
}
