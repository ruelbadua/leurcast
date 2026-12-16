/**
 * Resizing a box from any of its eight handles, the way design tools do it.
 * Boxes are in percent of the canvas (x, y, w, h). The canvas aspect (width ÷ height) is needed so that a
 * turned box and "keep proportions" behave the same in both directions, because 1% across is wider than 1% down.
 */
export interface Box { x: number; y: number; w: number; h: number }
export type Handle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w'
export const HANDLES: readonly Handle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']
export const HANDLE_LABELS: Record<Handle, string> = {
  nw: 'top left', n: 'top', ne: 'top right', e: 'right', se: 'bottom right', s: 'bottom', sw: 'bottom left', w: 'left'
}
/** Which way a handle pulls: −1 left/up, 1 right/down, 0 not on that axis. */
export const HANDLE_DIR: Record<Handle, [number, number]> = {
  nw: [-1, -1], n: [0, -1], ne: [1, -1], e: [1, 0], se: [1, 1], s: [0, 1], sw: [-1, 1], w: [-1, 0]
}
export const isCorner = (h: Handle): boolean => h.length === 2

export interface ResizeOptions {
  /** Canvas width ÷ height. */
  aspect: number
  /** Degrees the box is turned (clockwise), as drawn with CSS rotate(). */
  rotation?: number
  /** Keep the box's width-to-height ratio (Shift, or always for a logo). */
  keepRatio?: boolean
  /** Grow and shrink around the middle instead of the opposite side (Alt). */
  fromCenter?: boolean
  /** Smallest and largest size, in percent. */
  minW?: number; minH?: number; maxW?: number; maxH?: number
  /** Keep an unturned box inside the canvas: the dragged side stops at the edge and the other side stays put. */
  inside?: boolean
  /** Snap the dragged sides of an unturned box to these lines (percent), within `snapDist`. */
  snapX?: number[]; snapY?: number[]; snapDist?: number
}
export interface ResizeResult { box: Box; guideX: number | null; guideY: number | null }

const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n))

/**
 * The box after its `handle` has been dragged by (dx, dy) percent of the canvas from where the drag began.
 * The side or corner opposite the handle stays where it is (or the middle, with fromCenter), also for a turned box.
 */
export function resizeBox(start: Box, handle: Handle, dx: number, dy: number, o: ResizeOptions): ResizeResult {
  const A = o.aspect > 0 && Number.isFinite(o.aspect) ? o.aspect : 16 / 9
  const [sx, sy] = HANDLE_DIR[handle]
  const k = o.fromCenter ? 2 : 1
  const rot = o.rotation ? ((o.rotation % 360) + 360) % 360 : 0
  const turned = rot !== 0
  const t = (rot * Math.PI) / 180, cos = Math.cos(t), sin = Math.sin(t)
  // Work in units where across and down are the same length: u = x·A, v = y.
  const w0 = start.w * A, h0 = start.h
  const cx0 = start.x * A + w0 / 2, cy0 = start.y + h0 / 2
  const ux = dx * A, uy = dy
  // The pointer movement along the box's own sides.
  const lx = ux * cos + uy * sin
  const ly = -ux * sin + uy * cos

  let minW = (o.minW ?? 1) * A, minH = o.minH ?? 1
  let maxW = (o.maxW ?? 100) * A, maxH = o.maxH ?? 100
  if (o.inside && !turned) {
    const right = 100 * A - (start.x * A + w0), bottom = 100 - (start.y + h0)
    if (o.fromCenter) { maxW = Math.min(maxW, 2 * Math.min(cx0, 100 * A - cx0)); maxH = Math.min(maxH, 2 * Math.min(cy0, 100 - cy0)) }
    else {
      if (sx === 1) maxW = Math.min(maxW, 100 * A - start.x * A)
      if (sx === -1) maxW = Math.min(maxW, start.x * A + w0)
      if (sy === 1) maxH = Math.min(maxH, 100 - start.y)
      if (sy === -1) maxH = Math.min(maxH, start.y + h0)
      // A side handle with keepRatio grows the other way around the middle, so it must fit there too.
      if (o.keepRatio && sx === 0) maxW = Math.min(maxW, w0 + 2 * Math.min(start.x * A, right))
      if (o.keepRatio && sy === 0) maxH = Math.min(maxH, h0 + 2 * Math.min(start.y, bottom))
    }
  }
  minW = Math.min(minW, maxW); minH = Math.min(minH, maxH)

  let w = sx ? w0 + sx * lx * k : w0
  let h = sy ? h0 + sy * ly * k : h0
  let guideX: number | null = null, guideY: number | null = null

  if (o.keepRatio && w0 > 0 && h0 > 0) {
    // Follow whichever side moved more (for a corner), or the dragged side (for a side handle).
    let f = !sy ? w / w0 : !sx ? h / h0 : Math.abs(w / w0 - 1) >= Math.abs(h / h0 - 1) ? w / w0 : h / h0
    const fMin = Math.max(minW / w0, minH / h0), fMax = Math.min(maxW / w0, maxH / h0)
    f = clamp(f, Math.min(fMin, fMax), fMax)
    w = w0 * f; h = h0 * f
  } else {
    w = clamp(w, minW, maxW); h = clamp(h, minH, maxH)
    // Snap the dragged sides (only for an unturned box, where a side is a straight line on the canvas).
    if (!turned && !o.fromCenter && o.snapDist) {
      const d = o.snapDist
      const near = (p: number, ts: number[] | undefined): number | null => {
        let best: number | null = null
        for (const tv of ts ?? []) if (Math.abs(tv - p) <= d && (best === null || Math.abs(tv - p) < Math.abs(best - p))) best = tv
        return best
      }
      if (sx) {
        const edge = sx === 1 ? start.x + w / A : start.x + start.w - w / A
        const hit = near(edge, o.snapX)
        if (hit !== null) {
          const nw = clamp((sx === 1 ? hit - start.x : start.x + start.w - hit) * A, minW, maxW)
          if (Math.abs(nw - w) <= d * A + 1e-9) { w = nw; guideX = hit }
        }
      }
      if (sy) {
        const edge = sy === 1 ? start.y + h : start.y + start.h - h
        const hit = near(edge, o.snapY)
        if (hit !== null) {
          const nh = clamp(sy === 1 ? hit - start.y : start.y + start.h - hit, minH, maxH)
          if (Math.abs(nh - h) <= d + 1e-9) { h = nh; guideY = hit }
        }
      }
    }
  }

  // Move the middle so the opposite side (or the middle itself) stays put.
  if (!turned) {
    // Exact for an unturned box, so the side that is not dragged never shifts by a rounding error.
    const nw = w / A
    const x = o.fromCenter ? start.x + (start.w - nw) / 2 : sx === -1 ? start.x + start.w - nw : sx === 1 ? start.x : start.x + (start.w - nw) / 2
    const y = o.fromCenter ? start.y + (start.h - h) / 2 : sy === -1 ? start.y + start.h - h : sy === 1 ? start.y : start.y + (start.h - h) / 2
    return { box: { x, y, w: nw, h }, guideX, guideY }
  }
  const mx = o.fromCenter ? 0 : (sx * (w - w0)) / 2
  const my = o.fromCenter ? 0 : (sy * (h - h0)) / 2
  const cx = cx0 + mx * cos - my * sin
  const cy = cy0 + mx * sin + my * cos
  return { box: { x: (cx - w / 2) / A, y: cy - h / 2, w: w / A, h }, guideX, guideY }
}

/** The resize cursor for a handle on a box turned by `rotation` degrees, so the arrows follow the turned side. */
export function handleCursor(handle: Handle, rotation = 0): string {
  const base: Record<Handle, number> = { n: 0, ne: 45, e: 90, se: 135, s: 180, sw: 225, w: 270, nw: 315 }
  const a = (((base[handle] + rotation) % 180) + 180) % 180
  const step = Math.round(a / 45) % 4
  return ['ns-resize', 'nesw-resize', 'ew-resize', 'nwse-resize'][step]
}

/** The nearest of `targets` when `v` is within `within` of it, else `v` itself (a slider that clicks into 0° and every 45°). */
export function snapValue(v: number, targets: number[], within: number): number {
  let best = v, gap = within
  for (const t of targets) { const d = Math.abs(t - v); if (d <= gap) { best = t; gap = d } }
  return best
}
/** Where a rotation slider clicks in: 0° and every 45°. */
export const ROTATION_SNAPS = [-180, -135, -90, -45, 0, 45, 90, 135, 180]
