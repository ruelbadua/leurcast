/**
 * Round 56: timeline cues. A service item can carry a timeline: steps at set times after the item's first slide goes live, each
 * moving to the next slide or running a macro (which can change lights, cameras, props…). Times are recorded by pressing Next
 * while rehearsing with the music, or typed in. The timeline stops by itself when another item goes live or the screen is cleared.
 */

export type TimelineDo = 'next' | 'macro'
export interface TimelineCue { atMs: number; do: TimelineDo; macroId?: string }
/** item key ("item:<id>") -> cues in time order */
export type Timelines = Record<string, TimelineCue[]>

export const MAX_TIMELINE_ITEMS = 300
export const MAX_TIMELINE_CUES = 200
export const MAX_TIMELINE_MS = 2 * 60 * 60 * 1000

export const timelineKey = (itemId: number): string => `item:${itemId}`
/** The service item a live slide belongs to (service slides are "<itemId>:<slide>"), or null. */
export function itemOfSlide(slideId: string): number | null {
  const m = /^(\d+):/.exec(slideId)
  const n = m ? Number(m[1]) : NaN
  return Number.isSafeInteger(n) && n > 0 ? n : null
}

export function isTimelineCue(x: unknown): x is TimelineCue {
  if (typeof x !== 'object' || x === null) return false
  const c = x as Record<string, unknown>
  if (typeof c.atMs !== 'number' || !Number.isInteger(c.atMs) || c.atMs < 0 || c.atMs > MAX_TIMELINE_MS) return false
  if (c.do === 'next') return c.macroId === undefined && Object.keys(c).every((k) => k === 'atMs' || k === 'do')
  if (c.do === 'macro') return typeof c.macroId === 'string' && c.macroId.length > 0 && c.macroId.length <= 64 && Object.keys(c).every((k) => k === 'atMs' || k === 'do' || k === 'macroId')
  return false
}

export function isTimelines(x: unknown): x is Timelines {
  if (typeof x !== 'object' || x === null || Array.isArray(x)) return false
  const e = Object.entries(x)
  return e.length <= MAX_TIMELINE_ITEMS && e.every(([k, v]) => /^item:\d{1,15}$/.test(k) && Array.isArray(v) && v.length <= MAX_TIMELINE_CUES && v.every(isTimelineCue) &&
    v.every((c, i) => i === 0 || (v[i - 1] as TimelineCue).atMs <= c.atMs))
}

/** Cues in time order (the editor lets them be typed in any order). */
export const sortCues = (cues: TimelineCue[]): TimelineCue[] => [...cues].sort((a, b) => a.atMs - b.atMs)

/** "1:05.3" from milliseconds (tenths of a second). */
export function formatCueTime(ms: number): string {
  const t = Math.max(0, Math.round(ms / 100))
  const min = Math.floor(t / 600), sec = Math.floor((t % 600) / 10), tenth = t % 10
  return `${min}:${String(sec).padStart(2, '0')}.${tenth}`
}

/** Milliseconds from "1:05.3", "65.3", "1:05" or "0:07"; null when it is not a time. */
export function parseCueTime(s: string): number | null {
  const m = /^\s*(?:(\d{1,3}):)?(\d{1,4})(?:[.,](\d{1,3}))?\s*$/.exec(s)
  if (!m) return null
  const min = m[1] ? Number(m[1]) : 0, sec = Number(m[2])
  if (m[1] && sec >= 60) return null
  const frac = m[3] ? Number(`0.${m[3]}`) : 0
  const ms = Math.round((min * 60 + sec + frac) * 1000)
  return ms <= MAX_TIMELINE_MS ? ms : null
}

/** The cues whose time has come: from index `next`, every cue at or before `elapsedMs`. */
export function dueCues(cues: readonly TimelineCue[], next: number, elapsedMs: number): { due: TimelineCue[]; next: number } {
  let i = next
  while (i < cues.length && cues[i].atMs <= elapsedMs) i++
  return { due: cues.slice(next, i), next: i }
}

/** A recording: the first press starts the clock at the item's first slide; every later slide change is a "next" at its time. */
export function recordStep(cues: TimelineCue[], startedAt: number, now: number): TimelineCue[] {
  return [...cues, { atMs: Math.min(MAX_TIMELINE_MS, Math.max(0, Math.round(now - startedAt))), do: 'next' as const }].slice(0, MAX_TIMELINE_CUES)
}

export const timelineLength = (cues: readonly TimelineCue[]): number => (cues.length ? cues[cues.length - 1].atMs : 0)
