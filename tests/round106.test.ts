import { describe, expect, it } from 'vitest'
import { ROTATION_SNAPS, resizeBox, snapValue } from '../src/shared/resize'

describe('Round 106: rotation slider clicks into 0°; turned boxes', () => {
  it('snaps a dragged rotation to 0° and every 45° within 3°', () => {
    for (const v of [-3, -2, -1, 1, 2, 3]) expect(snapValue(v, ROTATION_SNAPS, 3)).toBe(0)
    expect(snapValue(4, ROTATION_SNAPS, 3)).toBe(4)
    expect(snapValue(-4, ROTATION_SNAPS, 3)).toBe(-4)
    expect(snapValue(47, ROTATION_SNAPS, 3)).toBe(45)
    expect(snapValue(-88, ROTATION_SNAPS, 3)).toBe(-90)
    expect(snapValue(178, ROTATION_SNAPS, 3)).toBe(180)
    expect(snapValue(30, ROTATION_SNAPS, 3)).toBe(30)
  })
  it('a turned box keeps every opposite corner or side in place, for each handle and several angles', () => {
    const A = 16 / 9, box = { x: 30, y: 30, w: 30, h: 20 }
    const pt = (b: typeof box, lx: number, ly: number, rot: number) => {
      const t = (rot * Math.PI) / 180, cx = (b.x + b.w / 2) * A, cy = b.y + b.h / 2, hx = (lx * b.w * A) / 2, hy = (ly * b.h) / 2
      return [cx + hx * Math.cos(t) - hy * Math.sin(t), cy + hx * Math.sin(t) + hy * Math.cos(t)]
    }
    const DIR = { nw: [-1, -1], n: [0, -1], ne: [1, -1], e: [1, 0], se: [1, 1], s: [0, 1], sw: [-1, 1], w: [-1, 0] } as const
    for (const rot of [30, -45, 90, 135, 180]) {
      for (const [h, [sx, sy]] of Object.entries(DIR)) {
        const before = pt(box, -sx, -sy, rot)
        const after = resizeBox(box, h as keyof typeof DIR, 3, -2, { aspect: A, rotation: rot }).box
        const now = pt(after, -sx, -sy, rot)
        expect(now[0]).toBeCloseTo(before[0], 6); expect(now[1]).toBeCloseTo(before[1], 6)
      }
    }
  })
})
