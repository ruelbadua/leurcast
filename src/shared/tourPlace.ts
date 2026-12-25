/** The highlighted area of a tour step, in window pixels. */
export interface TourBox { top: number; left: number; width: number; height: number }

/**
 * Round 166: where the card goes, kept wholly inside the window. Below the highlighted area when it fits, else above it, else
 * beside it (right, then left), else over it near its top. Before, a tall area (the preview column) put the card "above" it with
 * nowhere to go, so it ran off the top of the window and only its last line and buttons showed.
 */
export function tourCardPlace(box: TourBox | null, cw: number, ch: number, vw: number, vh: number, gap = 14, m = 12): { left: number; top: number } {
  const clampX = (x: number): number => Math.min(Math.max(m, x), Math.max(m, vw - cw - m))
  const clampY = (y: number): number => Math.min(Math.max(m, y), Math.max(m, vh - ch - m))
  if (!box) return { left: clampX((vw - cw) / 2), top: clampY((vh - ch) / 2) }
  const midX = clampX(box.left + box.width / 2 - cw / 2)
  if (box.top + box.height + gap + ch + m <= vh) return { left: midX, top: box.top + box.height + gap }
  if (box.top - gap - ch >= m) return { left: midX, top: box.top - gap - ch }
  const midY = clampY(box.top + box.height / 2 - ch / 2)
  if (box.left + box.width + gap + cw + m <= vw) return { left: box.left + box.width + gap, top: midY }
  if (box.left - gap - cw >= m) return { left: box.left - gap - cw, top: midY }
  return { left: midX, top: clampY(box.top + gap) }
}
