import { describe, expect, it } from 'vitest'
import { boundsOf, commonTurn, frameOf, handleRoom, rotateMany, scaleMany, slanted, turnHandle, TURN_GAP, type Rect } from '../src/shared/slideEdit'
import { resizeBox, HANDLES, HANDLE_DIR } from '../src/shared/resize'
import type { SlideElement } from '../src/shared/types'

const A = 16 / 9, W = 1600, H = 900
const el = (id: string, x: number, y: number, w: number, h: number, rotate = 0, more = {}): SlideElement => ({ id, kind: 'shape', shape: 'rect', x, y, w, h, text: '', format: null, assetId: null, fit: 'cover', ...(rotate ? { fx: { rotate } } : {}), ...more } as SlideElement)
const map = (els: SlideElement[]) => new Map(els.map((e) => [e.id, e]))
/** A point of a box (−1…1 on both sides) in square units, the box turned about its middle. */
const at = (b: Rect, deg: number, sx: number, sy: number): [number, number] => {
  const t = (deg * Math.PI) / 180, lx = (sx * b.w * A) / 2, ly = (sy * b.h) / 2
  return [(b.x + b.w / 2) * A + lx * Math.cos(t) - ly * Math.sin(t), b.y + b.h / 2 + lx * Math.sin(t) + ly * Math.cos(t)]
}
const gap = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1])
const heading = [el('a', 25, 30, 50, 14), el('b', 45, 48, 10, 1.5), el('c', 25, 52, 50, 7)]
const leaves = [el('a', 40, 40, 12, 30, -20), el('b', 50, 45, 12, 30, 40), el('c', 35, 50, 12, 30, 15)]

describe('round 191: the frame around several objects turns with them', () => {
  it('fits exactly as tightly at every angle as it did level', () => {
    const b = boundsOf(heading, A)!
    for (const d of [-170, -90, -24, 7, 45, 90, 133, 180]) {
      const els = rotateMany(heading, map(heading), b, d, A), turn = commonTurn(els)!, f = frameOf(els, turn, A)!
      expect(Math.abs((((turn - d + 540) % 360) + 360) % 360 - 180)).toBeLessThan(0.01)
      expect(Math.abs(f.w - b.w)).toBeLessThan(0.25); expect(Math.abs(f.h - b.h)).toBeLessThan(0.25)
      expect(gap(at(f, d, 0, 0), at(b, 0, 0, 0))).toBeLessThan(0.3)
    }
  })
  it('also for objects that each stood at their own angle, and is level again after undo', () => {
    const base = new Map(leaves.map((e) => [e.id, e.fx?.rotate ?? 0])), b = boundsOf(leaves, A)!
    expect(commonTurn(leaves)).toBeNull(); expect(commonTurn(leaves, base)).toBe(0)
    for (const d of [30, 90, 179, -120]) {
      const els = rotateMany(leaves, map(leaves), b, d, A), f = frameOf(els, commonTurn(els, base)!, A)!
      expect(commonTurn(els, base)).toBeCloseTo(d, 5); expect(Math.abs(f.w - b.w)).toBeLessThan(0.3); expect(Math.abs(f.h - b.h)).toBeLessThan(0.3)
    }
    expect(commonTurn([leaves[0], leaves[1], el('c', 0, 0, 5, 5, 99)], base)).toBeNull()
  })
  it('one object keeps its own box; a level frame is the old one', () => {
    expect(frameOf([leaves[0]], -20, A)).toEqual({ x: 40, y: 40, w: 12, h: 30 }); expect(frameOf(leaves, 0, A)).toEqual(boundsOf(leaves, A))
  })
})

describe('round 191: resizing a turned selection', () => {
  it('the dragged handle follows and the opposite one stays, from all eight, at many angles', () => {
    for (const set of [heading, leaves]) for (const d of [0, 30, 90, 145, -60]) {
      const b = boundsOf(set, A)!, base = new Map(set.map((e) => [e.id, e.fx?.rotate ?? 0]))
      const els = d ? rotateMany(set, map(set), b, d, A) : set, turn = commonTurn(els, base)!, f = frameOf(els, turn, A)!, whole = slanted(els, turn)
      expect(whole).toBe(set === leaves)
      for (const hd of HANDLES) {
        const { box } = resizeBox(f, hd, 9, 7, { aspect: A, rotation: turn, keepRatio: whole, minW: 1, minH: 1, maxW: 300, maxH: 300 })
        const next = scaleMany(els, map(els), f, box, whole, 100, turn, A), g = frameOf(next, turn, A)!, [sx, sy] = HANDLE_DIR[hd]
        expect(commonTurn(next, base)).toBeCloseTo(turn, 5)
        // Very thin objects stop at 1 % of the slide, which the frame may show.
        expect(gap(at(g, turn, -sx, -sy), at(f, turn, -sx, -sy)), `${hd} at ${d}`).toBeLessThan(0.7)
        expect(gap(at(g, turn, sx, sy), at(box, turn, sx, sy)), `${hd} at ${d}`).toBeLessThan(0.7)
      }
    }
  })
  it('an object standing across the frame grows along the right side', () => {
    const els = [el('a', 20, 20, 20, 20), el('b', 50, 20, 10, 20, 90)], f = boundsOf(els, A)!
    const next = scaleMany(els, map(els), f, { ...f, w: f.w * 2 }, false, 100, 0, A)
    expect(next[1].h).toBeCloseTo(40, 0); expect(next[1].w).toBeCloseTo(10, 0)
  })
})

describe('round 191: the turn handle', () => {
  const room = { l: 60, t: 90, r: 60, b: 60 }
  it('is under the object, on its bottom side at every angle, always the same way off', () => {
    const b = { x: 40, y: 40, w: 20, h: 20 }
    for (const d of [0, 20, 90, 180, -135]) {
      const h = turnHandle(b, d, W, H, room), t = (d * Math.PI) / 180
      expect(h.side).toBe('bottom'); expect(h.at.x).toBeCloseTo(800 - (90 + TURN_GAP) * Math.sin(t)); expect(h.at.y).toBeCloseTo(450 + (90 + TURN_GAP) * Math.cos(t))
    }
    expect(turnHandle({ x: 0, y: 0, w: 100, h: 100 }, 0, W, H, room).side).toBe('bottom')
  })
  it('goes to the right side when there is no room below, and stays put during a drag', () => {
    const low = { x: 40, y: 80, w: 20, h: 40 }
    expect(turnHandle(low, 0, W, H, room)).toEqual({ side: 'right', at: { x: 960 + TURN_GAP, y: 900 } }); expect(turnHandle(low, 0, W, H, room, [0, 0], 'bottom').side).toBe('bottom')
  })
  it('can always be reached', () => {
    const none = { l: 0, t: 0, r: 0, b: 0 }
    for (const r of [room, none]) for (const b of [{ x: -20, y: -40, w: 140, h: 190 }, { x: 0, y: 0, w: 100, h: 100 }, { x: -30, y: 96, w: 40, h: 30 }, { x: 95, y: -20, w: 30, h: 30 }]) for (let d = -180; d < 180; d += 15) {
      const { at: p } = turnHandle(b, d, W, H, r)
      expect(p.x - 13).toBeGreaterThanOrEqual(-r.l); expect(p.x + 13).toBeLessThanOrEqual(W + r.r); expect(p.y - 13).toBeGreaterThanOrEqual(-r.t); expect(p.y + 13).toBeLessThanOrEqual(H + r.b)
    }
  })
  it('small objects have their handles further out so that none covers another', () => {
    expect(handleRoom(200, 4)).toEqual([0, 17]); expect(handleRoom(38, 100)).toEqual([0, 0])
  })
})
