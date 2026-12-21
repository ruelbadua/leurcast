/**
 * Round 136: LeurCast's source in OBS and its input in vMix were called "CueDeck" when they were added before the app was renamed
 * (Round 99), and the name saved in LeurCast's settings stayed "CueDeck" too, so OBS and vMix still showed LeurCast as CueDeck.
 * Migration 016 renames the saved name; this finds the old source or input in OBS or vMix so LeurCast renames it there as well.
 */
export const LEGACY_SOURCE_NAMES = ['CueDeck']

/**
 * The old name to rename to `wanted`, or null: only when `wanted` is LeurCast's own name, nothing in OBS/vMix has it yet, and exactly
 * one source has an old name (a source the operator named themselves is never touched).
 */
export function legacySourceToRename(names: readonly string[], wanted: string): string | null {
  const w = wanted.trim().toLowerCase()
  if (w !== 'leurcast' || names.some((n) => n.trim().toLowerCase() === w)) return null
  const old = names.filter((n) => LEGACY_SOURCE_NAMES.some((l) => l.toLowerCase() === n.trim().toLowerCase()))
  return old.length === 1 ? old[0] : null
}
