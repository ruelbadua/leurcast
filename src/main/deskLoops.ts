import { MOTION_LOOPS } from '@shared/motionLoops'
import { assetMotionId, SVG_MOTIONS, type MotionDesign } from '@shared/motionDesigns'
import { loopFeature } from '@shared/planGates'
import { streamDesignFor } from '@shared/streamDesign'
import type { DeskLoop } from '@shared/desk'
import type { Feature } from '@shared/license'
import type { MediaAsset } from '@shared/types'

/**
 * Round 228: the motion loops the technician desk offers, in the order of the operator's own list: made here, imported, and the ones
 * that come with LeurCast. Only those this computer's plan has: the desk is no way round it.
 */
export function deskLoops(designs: readonly MotionDesign[], imported: readonly MediaAsset[], can: (f: Feature) => boolean): DeskLoop[] {
  const all: DeskLoop[] = [
    ...designs.map((d) => { const design = streamDesignFor(d.id, [...designs]); return { id: d.id, name: d.name, group: 'Your designs', ...(design ? { design } : {}) } }),
    ...imported.map((a) => ({ id: assetMotionId(a.id), name: a.name, group: 'Imported', asset: a.id })),
    ...SVG_MOTIONS.map((m) => ({ id: m.id, name: m.name, group: 'Motion designs' })),
    ...MOTION_LOOPS.map((m) => ({ id: m.id, name: m.name, group: 'Built-in loops' }))
  ]
  return all.filter((l) => { const f = loopFeature(l.id); return !f || can(f) })
}
