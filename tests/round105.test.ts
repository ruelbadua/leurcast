import { describe, expect, it } from 'vitest'
import { HANDLES, handleCursor, resizeBox, type Box } from '../src/shared/resize'

const A = 16 / 9
const box: Box = { x: 20, y: 20, w: 40, h: 30 }
const near = (b: Box, e: Box) => { for (const k of ['x', 'y', 'w', 'h'] as const) expect(b[k]).toBeCloseTo(e[k], 6) }

describe('Round 105: eight resize handles', () => {
  it('has four corners and four sides', () => {
    expect(HANDLES).toHaveLength(8)
    expect(new Set(HANDLES)).toEqual(new Set(['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']))
  })

  it('each handle moves only its own sides; the opposite side stays put', () => {
    near(resizeBox(box, 'se', 10, 5, { aspect: A }).box, { x: 20, y: 20, w: 50, h: 35 })
    near(resizeBox(box, 'nw', -10, -5, { aspect: A }).box, { x: 10, y: 15, w: 50, h: 35 })
    near(resizeBox(box, 'ne', 10, -5, { aspect: A }).box, { x: 20, y: 15, w: 50, h: 35 })
    near(resizeBox(box, 'sw', -10, 5, { aspect: A }).box, { x: 10, y: 20, w: 50, h: 35 })
    near(resizeBox(box, 'e', 10, 99, { aspect: A }).box, { x: 20, y: 20, w: 50, h: 30 })
    near(resizeBox(box, 'w', 10, 99, { aspect: A }).box, { x: 30, y: 20, w: 30, h: 30 })
    near(resizeBox(box, 'n', 99, 10, { aspect: A }).box, { x: 20, y: 30, w: 40, h: 20 })
    near(resizeBox(box, 's', 99, -10, { aspect: A }).box, { x: 20, y: 20, w: 40, h: 20 })
  })

  it('keeps proportions (Shift) from a corner and from a side', () => {
    const c = resizeBox(box, 'se', 20, 0, { aspect: A, keepRatio: true }).box
    expect(c.w / c.h).toBeCloseTo(box.w / box.h, 6)
    expect(c.x).toBe(20); expect(c.y).toBe(20); expect(c.w).toBeCloseTo(60, 6)
    const nw = resizeBox(box, 'nw', -20, 0, { aspect: A, keepRatio: true }).box
    expect(nw.x + nw.w).toBeCloseTo(60, 6); expect(nw.y + nw.h).toBeCloseTo(50, 6)
    const s = resizeBox(box, 'e', 20, 0, { aspect: A, keepRatio: true }).box
    expect(s.w / s.h).toBeCloseTo(box.w / box.h, 6)
    expect(s.y + s.h / 2).toBeCloseTo(35, 6) // grows up and down around its middle
  })

  it('resizes around the middle (Alt)', () => {
    near(resizeBox(box, 'e', 5, 0, { aspect: A, fromCenter: true }).box, { x: 15, y: 20, w: 50, h: 30 })
    near(resizeBox(box, 'se', 5, 5, { aspect: A, fromCenter: true }).box, { x: 15, y: 15, w: 50, h: 40 })
  })

  it('stops at the minimum size without moving the opposite side', () => {
    const b = resizeBox(box, 'w', 100, 0, { aspect: A, minW: 4 }).box
    expect(b.w).toBeCloseTo(4, 6); expect(b.x + b.w).toBeCloseTo(60, 6)
    const t = resizeBox(box, 'n', 0, 100, { aspect: A, minH: 3 }).box
    expect(t.h).toBeCloseTo(3, 6); expect(t.y + t.h).toBeCloseTo(50, 6)
  })

  it('inside: the dragged side stops at the canvas edge and the other side stays', () => {
    near(resizeBox(box, 'w', -50, 0, { aspect: A, inside: true }).box, { x: 0, y: 20, w: 60, h: 30 })
    near(resizeBox(box, 'se', 90, 90, { aspect: A, inside: true }).box, { x: 20, y: 20, w: 80, h: 80 })
    const r = resizeBox(box, 'se', 90, 0, { aspect: A, inside: true, keepRatio: true }).box
    expect(r.x + r.w).toBeLessThanOrEqual(100 + 1e-9); expect(r.y + r.h).toBeLessThanOrEqual(100 + 1e-9)
    expect(r.w / r.h).toBeCloseTo(box.w / box.h, 6)
  })

  it('snaps the dragged side to a guide and reports it', () => {
    const r = resizeBox(box, 'e', 29.5, 0, { aspect: A, snapX: [50, 90], snapDist: 1.2 })
    expect(r.guideX).toBe(90); expect(r.box.w).toBeCloseTo(70, 6)
    const l = resizeBox(box, 'w', -19.4, 0, { aspect: A, snapX: [0], snapDist: 1.2 })
    expect(l.guideX).toBe(0); near(l.box, { x: 0, y: 20, w: 60, h: 30 })
    expect(resizeBox(box, 'e', 10, 0, { aspect: A, snapX: [90], snapDist: 1.2 }).guideX).toBeNull()
  })

  it('a turned box keeps its opposite corner in place on the canvas', () => {
    const rot = 30
    const corner = (b: Box, lx: number, ly: number) => {
      // canvas point of a box corner (lx, ly ∈ {−1, 1}) in units where across and down match
      const t = (rot * Math.PI) / 180
      const cx = (b.x + b.w / 2) * A, cy = b.y + b.h / 2
      const hx = (lx * b.w * A) / 2, hy = (ly * b.h) / 2
      return [cx + hx * Math.cos(t) - hy * Math.sin(t), cy + hx * Math.sin(t) + hy * Math.cos(t)]
    }
    const before = corner(box, -1, -1)
    const after = resizeBox(box, 'se', 6, 4, { aspect: A, rotation: rot }).box
    const now = corner(after, -1, -1)
    expect(now[0]).toBeCloseTo(before[0], 6); expect(now[1]).toBeCloseTo(before[1], 6)
    expect(after.w).not.toBeCloseTo(box.w, 3)
  })

  it('cursors follow the handle and the turn', () => {
    expect(handleCursor('e')).toBe('ew-resize')
    expect(handleCursor('n')).toBe('ns-resize')
    expect(handleCursor('se')).toBe('nwse-resize')
    expect(handleCursor('ne')).toBe('nesw-resize')
    expect(handleCursor('e', 90)).toBe('ns-resize')
    expect(handleCursor('se', 45)).toBe('ns-resize')
  })
})
