import { useMemo } from 'react'
import { MOTION_LOOPS, motionLoop } from '@shared/motionLoops'
import { assetMotionId, motionAssetId, SVG_MOTIONS, svgMotion, USER_ID } from '@shared/motionDesigns'
import type { MediaAsset } from '@shared/types'
import { useMotionDesigns } from '../components/MotionDesignView'
import { useMedia } from './mediaStore'

/** Round 44: one entry per motion loop the operator can use, whatever kind it is. */
export interface LoopEntry { id: string; name: string; sub: string; kind: 'layer' | 'svg' | 'own' | 'imported'; asset?: MediaAsset }
export interface LoopSection { key: string; title: string; hint: string; entries: LoopEntry[] }

/** True when a loop is an animated file (heavy to play many at once): lists show its still picture, the preview plays it. */
export function isHeavyLoop(id: string, base?: string): boolean {
  const b = base ?? id
  return !!svgMotion(b) || motionAssetId(b) !== null
}

export function useMotionCatalog(): { sections: LoopSection[]; all: LoopEntry[]; find: (id: string | null | undefined) => LoopEntry | undefined } {
  const designs = useMotionDesigns((s) => s.list)
  const library = useMedia((s) => s.library)
  return useMemo(() => {
    const imported = library.filter((a) => !a.deleted && (a.category === 'motion' || (a.category === 'background' && a.type === 'video')))
    const sections: LoopSection[] = [
      { key: 'own', title: 'Your designs', hint: 'Loops you made in the motion loop editor: any loop with your colours, speed and effects.', entries: designs.map((d) => ({ id: d.id, name: d.name, sub: d.mood || 'Custom', kind: 'own' as const })) },
      { key: 'svg', title: 'Motion designs', hint: 'Animated designs that come with LeurCast.', entries: SVG_MOTIONS.map((m) => ({ id: m.id, name: m.name, sub: m.group, kind: 'svg' as const })) },
      { key: 'layer', title: 'Built-in loops', hint: 'Light loops drawn by LeurCast itself.', entries: MOTION_LOOPS.map((m) => ({ id: m.id, name: m.name, sub: m.mood, kind: 'layer' as const })) },
      { key: 'imported', title: 'Imported motion loops', hint: 'Moving SVG designs, animated GIFs and background videos from your media library.', entries: imported.map((a) => ({ id: assetMotionId(a.id), name: a.name, sub: a.fileName.split('.').pop()?.toUpperCase() ?? '', kind: 'imported' as const, asset: a })) }
    ]
    const all = sections.flatMap((s) => s.entries)
    const find = (id: string | null | undefined): LoopEntry | undefined => {
      if (!id) return undefined
      const e = all.find((x) => x.id === id)
      if (e) return e
      // A loop that is not listed any more (a deleted design, a removed file) still has a name where one can be found.
      const l = motionLoop(id)
      return l ? { id, name: l.name, sub: l.mood, kind: 'layer' } : USER_ID.test(id) ? undefined : undefined
    }
    return { sections, all, find }
  }, [designs, library])
}
