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

/** Round 210: the "Show me" card: as above, but over a large part it goes to the part's lower right corner, so its title and first controls stay readable. */
export function pointerCardPlace(box: TourBox | null, cw: number, ch: number, vw: number, vh: number): { left: number; top: number } {
  const at = tourCardPlace(box, cw, ch, vw, vh)
  if (!box) return at
  const over = at.left < box.left + box.width && at.left + cw > box.left && at.top < box.top + box.height && at.top + ch > box.top
  return over ? { left: Math.max(12, Math.min(box.left + box.width - cw - 14, vw - cw - 12)), top: Math.max(12, Math.min(box.top + box.height - ch - 14, vh - ch - 12)) } : at
}

const overlap = (a: TourBox, b: TourBox): number => Math.max(0, Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top))
/**
 * Round 212: the card of a tutorial stays while the person works in the part it points at, so it goes where it covers the least of it,
 * and of the window (`dialog`) the part is in: under, over or beside the part, beside the window, or in a corner.
 */
export function workCardPlace(box: TourBox, dialog: TourBox | null, cw: number, ch: number, vw: number, vh: number, gap = 10, m = 8): { left: number; top: number } {
  const x = (n: number): number => Math.max(m, Math.min(n, vw - cw - m)), y = (n: number): number => Math.max(m, Math.min(n, vh - ch - m))
  const beside = (b: TourBox): [number, number][] => [[b.left + b.width + gap, box.top], [b.left - gap - cw, box.top]]
  const under: [number, number][] = [[box.left + box.width / 2 - cw / 2, box.top + box.height + gap], [box.left + box.width / 2 - cw / 2, box.top - gap - ch]]
  const spots: [number, number][] = [...(dialog ? beside(dialog) : []), ...under, ...beside(box), [vw, vh], [0, vh], [vw, 0], [0, 0]]
  let best = { left: 0, top: 0 }, least = Infinity
  for (const [l, t] of spots) {
    const c = { left: x(l), top: y(t), width: cw, height: ch }, cost = overlap(c, box) * 1000 + (dialog ? overlap(c, dialog) : 0)
    if (cost < least) { least = cost; best = { left: c.left, top: c.top } }
  }
  return best
}
