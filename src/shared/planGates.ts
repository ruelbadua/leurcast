import { COUNTDOWN_DESIGNS } from './countdownDesigns'
import { FREE_COUNTDOWN_DESIGNS, type Feature } from './license'
import { MOTION_LOOPS } from './motionLoops'

/**
 * Round 109: which paid feature a ready-made design needs, or null when it is free. Only choosing one is checked: a slide, song or
 * countdown that already uses a design keeps showing it on every plan (nothing you made is locked).
 */

/** A motion loop: the 34 built-in loops need Pro, the 22 motion designs (svg-…) Studio; your own imported and edited loops are free. */
export function loopFeature(id: string | null | undefined): Feature | null {
  if (!id) return null
  if (id.startsWith('svg-')) return 'premium'
  return MOTION_LOOPS.some((m) => m.id === id) ? 'motionLoops' : null
}

/** A built-in countdown design: the first three are free, Premium and Live designs need Studio, the other Modern and Scenes ones Pro. */
export function countdownFeature(id: string | null | undefined): Feature | null {
  if (!id) return null
  const i = COUNTDOWN_DESIGNS.findIndex((d) => d.id === id)
  if (i < 0 || i < FREE_COUNTDOWN_DESIGNS) return null
  const g = COUNTDOWN_DESIGNS[i].group
  return g === 'Premium' || g === 'Live' ? 'premium' : 'countdownDesigns'
}
