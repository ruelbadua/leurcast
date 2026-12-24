/**
 * Round 162: the automatic performance governor. It watches the computer (processor, memory) and the audience screen (frames it
 * drops while a video plays) and lightens the operator window when the computer stays overloaded, then gives the lightness back
 * when it has stayed calm for a while. It never touches what the audience, the stream or a recording gets, and never changes
 * the camera or stream settings.
 *
 * Built not to flicker: a change needs the condition to last (20 s to lighten, 2 minutes to restore), the two thresholds are far
 * apart (85% to lighten, under 60% to restore), every level is held for at least a minute, it moves one step at a time, and it
 * waits while the live picture is changing (a slide going live, a video starting) so it never acts in the middle of one.
 */

/** 0: as the operator chose it. 1: still pictures in the operator previews. 2: also no window animations. */
export type GovLevel = 0 | 1 | 2

export interface GovInput {
  at: number
  cpu: number // the whole computer, 0..100
  memPct: number // memory in use, 0..100
  dropRate: number | null // share of frames the audience screen dropped in the last second, while a video plays; else null
  liveChangedAt: number // when the live picture last changed (slide, video, countdown)
}

export interface GovChange { at: number; from: GovLevel; to: GovLevel; reason: string }

export interface GovState {
  level: GovLevel
  changedAt: number // when the level last changed (0 at start)
  overSince: number | null // since when the computer has been overloaded without a break
  calmSince: number | null // since when it has been calm without a break
  reason: string // the latest reading, in plain words
  history: GovChange[] // the latest changes, newest last
}

export const GOV = {
  overCpu: 85, // lighten above this
  calmCpu: 60, // restore only under this
  overMem: 92,
  calmMem: 85,
  overDrop: 0.08, // the audience screen drops more than 8% of a video's frames
  calmDrop: 0.02,
  lightenAfterMs: 20_000,
  restoreAfterMs: 120_000,
  holdMs: 60_000, // the least time a level is kept
  quietAfterLiveMs: 4_000, // no change in the first seconds after the live picture changed
  maxLevel: 2 as GovLevel,
  historyLength: 8
}

export const initialGov = (): GovState => ({ level: 0, changedAt: 0, overSince: null, calmSince: null, reason: 'Watching', history: [] })

/** Why the computer counts as overloaded now, or null. */
export function overloadReason(i: GovInput): string | null {
  if (i.dropRate !== null && i.dropRate > GOV.overDrop) return `the audience screen drops ${Math.round(i.dropRate * 100)}% of the video's frames`
  if (i.cpu >= GOV.overCpu) return `the processor is at ${Math.round(i.cpu)}%`
  if (i.memPct >= GOV.overMem) return `memory is ${Math.round(i.memPct)}% full`
  return null
}

/** Whether there is room to spare again (every reading well under its limit). */
export function isCalm(i: GovInput): boolean {
  return i.cpu < GOV.calmCpu && i.memPct < GOV.calmMem && (i.dropRate === null || i.dropRate < GOV.calmDrop)
}

/** One reading in, the new state out (pure). Readings arrive every two seconds or so. */
export function governorStep(st: GovState, i: GovInput): GovState {
  const over = overloadReason(i)
  const calm = !over && isCalm(i)
  const overSince = over ? st.overSince ?? i.at : null
  const calmSince = calm ? st.calmSince ?? i.at : null
  const reading = over ? `Busy: ${over}` : calm ? 'Calm' : 'Busy but coping'
  const held = i.at - st.changedAt >= GOV.holdMs || st.changedAt === 0
  const quiet = i.at - i.liveChangedAt >= GOV.quietAfterLiveMs
  const next = { ...st, overSince, calmSince, reason: reading }
  const change = (to: GovLevel, why: string): GovState => ({
    ...next, level: to, changedAt: i.at, overSince: null, calmSince: null,
    history: [...st.history, { at: i.at, from: st.level, to, reason: why }].slice(-GOV.historyLength)
  })
  if (over && overSince !== null && i.at - overSince >= GOV.lightenAfterMs && held && quiet && st.level < GOV.maxLevel)
    return change((st.level + 1) as GovLevel, `Lightened: ${over} for ${Math.round((i.at - overSince) / 1000)} s`)
  if (calm && calmSince !== null && i.at - calmSince >= GOV.restoreAfterMs && held && quiet && st.level > 0)
    return change((st.level - 1) as GovLevel, `Restored: calm for ${Math.round((i.at - calmSince) / 60000)} min`)
  return next
}

/** What each level turns off in the operator window (on top of what the operator chose; nothing is ever turned on). */
export function levelEffects(level: GovLevel): { stillPreviews: boolean; noWindowAnimations: boolean } {
  return { stillPreviews: level >= 1, noWindowAnimations: level >= 2 }
}

export const LEVEL_TEXT: Record<GovLevel, string> = {
  0: 'Everything as you set it',
  1: 'Lighter: the operator previews show still pictures',
  2: 'Lighter: still previews and no window animations'
}
