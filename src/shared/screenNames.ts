/**
 * Round 58: the operator's own names for the three screens LeurCast drives ("Main projector", "Band monitor", "Lobby TV"), shown in
 * the editors, the screen cards and the top bar, and on the screen itself with Identify.
 */
export type ScreenRole = 'audience' | 'stage' | 'output2'
export interface ScreenNames { audience: string; stage: string; output2: string }

/** What each screen is, whatever the operator calls it. */
export const SCREEN_ROLES: Record<ScreenRole, { role: string; hint: string }> = {
  audience: { role: 'Audience Display', hint: 'What the congregation sees: songs, Scripture, slides and video.' },
  stage: { role: 'Stage Display', hint: 'What the band and speaker see: now, next, chords, notes and timers.' },
  output2: { role: 'Second Screen', hint: 'Another projector or TV: a second wall, the lobby, an overflow room.' }
}
export const DEFAULT_SCREEN_NAMES: ScreenNames = { audience: '', stage: '', output2: '' }
export const MAX_SCREEN_NAME = 40

/** Letters, digits, spaces and simple punctuation; empty means "use the role". */
export const isScreenName = (v: unknown): v is string => typeof v === 'string' && v.length <= MAX_SCREEN_NAME && /^[\p{L}\p{N} .,'’&()/#+-]*$/u.test(v)
export function isScreenNames(x: unknown): x is ScreenNames {
  if (typeof x !== 'object' || x === null) return false
  const n = x as Record<string, unknown>
  return isScreenName(n.audience) && isScreenName(n.stage) && isScreenName(n.output2) && Object.keys(n).length === 3
}

/** The name to show: the operator's, or the role when none is set. */
export const screenName = (names: Partial<ScreenNames> | undefined, role: ScreenRole): string => names?.[role]?.trim() || SCREEN_ROLES[role].role
/** "Main projector (Audience Display)", or just the role when there is no own name. */
export const screenTitle = (names: Partial<ScreenNames> | undefined, role: ScreenRole): string => {
  const own = names?.[role]?.trim()
  return own ? `${own} (${SCREEN_ROLES[role].role})` : SCREEN_ROLES[role].role
}
/** Tidies what was typed: one space between words, at most 40 characters, unknown characters dropped. */
export const cleanScreenName = (v: string): string => v.replace(/[^\p{L}\p{N} .,'’&()/#+-]/gu, '').replace(/\s+/g, ' ').trimStart().slice(0, MAX_SCREEN_NAME)

/** How long Identify shows the name on the screen. Round 163: 2.5 s (it was 5 s), then it fades out by itself. */
export const IDENTIFY_MS = 2500
/** The last part of that time, in which it fades out. */
export const IDENTIFY_FADE_MS = 400
