import { describe, expect, it } from 'vitest'
import { deskLoops } from '../src/main/deskLoops'
import { quickLoopSlide } from '../src/renderer/src/operator/QuickShow'
import { parseQuickRequest } from '../src/shared/chat'
import { MOTION_LOOPS } from '../src/shared/motionLoops'
import { SVG_MOTIONS } from '../src/shared/motionDesigns'

describe('Round 228: motion loops from the technician desk', () => {
  const imported = [{ id: 7, name: 'Clouds' }] as never
  it('lists only what the plan has; imported loops are always there', () => {
    expect(deskLoops([], imported, () => false).map((l) => l.id)).toEqual(['a-7'])
    expect(deskLoops([], imported, (f) => f === 'motionLoops')).toHaveLength(1 + MOTION_LOOPS.length)
    expect(deskLoops([], imported, () => true)).toHaveLength(1 + MOTION_LOOPS.length + SVG_MOTIONS.length)
  })
  it('reads a request, and nothing that is no loop', () => {
    expect(parseQuickRequest({ full: true, loop: 'ocean-depths' })).toMatchObject({ full: true, loop: 'ocean-depths' })
    for (const x of [{ full: true, loop: 'nope' }, { loop: 'ocean-depths' }, { full: true, loop: '../x' }, { full: true, loop: 5 }]) expect(parseQuickRequest(x)).toBeNull()
  })
  it('is a quick slide, so “Take it down” knows it', () => {
    const s = quickLoopSlide('ocean-depths', 'Ocean Depths')
    expect(s.id).toMatch(/^quick-/); expect(s.media).toMatchObject({ kind: 'motion', motion: 'ocean-depths', dim: 0 })
  })
})
