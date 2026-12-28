/**
 * Round 179: how a slide's objects are drawn, in one place. The app's screens (components/OutputView) and the stream page, OBS,
 * vMix and phone pages (main/web/pages.ts) both run this same code, so what the slide designer shows is what every output shows.
 * Before, the pages had a short copy of their own that left out shadows, glow, borders, outlines and picture filters.
 *
 * `makeElementDraw` needs nothing from outside itself (the pages carry its source as text): no imports, no shared constants, and no
 * `style="…"` inside the SVG it writes (the pages' security policy blocks those). Everything it is given has been checked by
 * shared/validate; words are escaped here.
 */
import type { ElementFx, Fill, LineStyle, ShapeKind } from './design'
import type { SlideElement, TextFormat } from './types'
import type { TimelineState } from './animation'

type Css = Record<string, string | number>
export interface ElementDraw {
  fillCss: (f: Fill | undefined) => string
  /** The outline of a shape as an SVG path for a box of w × h pixels; '' for the ones CSS draws by itself (rect, rounded, ellipse). */
  shapePath: (s: ShapeKind, w: number, h: number) => string
  /** The silhouette (clip) of a box in this shape, with its border when CSS can draw it (`k`: screen height ÷ 1080). */
  clipCss: (s: ShapeKind | undefined, fx: ElementFx | undefined, w: number, h: number, k?: number) => Css
  /** Drawn over the filled box: the border of a path shape, or the whole of a line or an icon. '' when there is nothing. */
  overlaySvg: (e: SlideElement, w: number, h: number, k: number, icons: Record<string, [string, string]>, uid: string) => string
  /** Where the object is and what its timeline does to it now. */
  outerCss: (e: SlideElement, ts: TimelineState) => Css
  /** What the object itself looks like: turned, flipped, see-through, filters, shadow, border. `k`: screen height ÷ 1080. */
  innerCss: (e: SlideElement, k: number) => Css
  textCss: (fx: ElementFx | undefined, baseShadow: boolean, k: number) => Css
  curvedSvg: (e: SlideElement, f: TextFormat, runs: CurveRun[], w: number, h: number, screenH: number, uid: string, shadow?: string) => string
  bgCss: (m: { posX?: number; posY?: number; zoom?: number; blur?: number; flip?: boolean; fit: string }, k: number) => Css
  dimCss: (m: { dim: number; tint?: string }) => string
}
export interface CurveRun { text: string; b?: boolean; i?: boolean; color?: string }

export function makeElementDraw(): ElementDraw {
  const n2 = (v: number): number => Math.round(v * 100) / 100
  const esc = (t: string): string => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  const poly = (w: number, h: number, pts: number[][]): string => pts.map((p, i) => (i ? 'L' : 'M') + n2(p[0] * w) + ' ' + n2(p[1] * h)).join('') + 'Z'
  const ring = (n: number, inner: number, turn = 0): number[][] => {
    // Points of a star (or, with inner 1, a regular polygon), stretched to touch all four sides of the box.
    const p: number[][] = []
    const m = inner < 1 ? n * 2 : n
    for (let i = 0; i < m; i++) { const r = inner < 1 && i % 2 ? inner : 1, a = (i / m) * Math.PI * 2 - Math.PI / 2 + turn; p.push([Math.cos(a) * r, Math.sin(a) * r]) }
    const xs = p.map((q) => q[0]), ys = p.map((q) => q[1])
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
    return p.map((q) => [(q[0] - x0) / (x1 - x0), (q[1] - y0) / (y1 - y0)])
  }
  // Curved outlines written for a 100 × 100 box: every number is a coordinate pair, so it stretches by scaling x and y.
  const curves: Record<string, string> = {
    heart: 'M50 96C20 72 0 54 0 30C0 12 13 3 27 3C38 3 46 9 50 18C54 9 62 3 73 3C87 3 100 12 100 30C100 54 80 72 50 96Z',
    drop: 'M50 0C64 24 88 44 88 66C88 86 71 100 50 100C29 100 12 86 12 66C12 44 36 24 50 0Z',
    moon: 'M66 2C38 6 20 26 20 52C20 80 42 100 70 98C80 97 88 94 94 88C70 90 52 74 52 48C52 28 58 14 66 2Z',
    cloud: 'M24 88C10 88 0 78 0 64C0 52 8 43 19 41C20 22 34 10 51 10C66 10 78 19 82 33C93 34 100 44 100 58C100 76 90 88 76 88Z',
    shield: 'M50 0C64 9 82 13 100 13C100 56 86 84 50 100C14 84 0 56 0 13C18 13 36 9 50 0Z',
    leaf: 'M0 100C0 40 30 0 100 0C100 66 62 100 0 100Z',
    blob: 'M52 2C74 0 98 18 99 44C100 72 82 98 54 99C26 100 2 84 1 56C0 28 28 4 52 2Z',
    wave: 'M0 22C17 -4 33 -4 50 22C67 48 83 48 100 22L100 100L0 100Z',
    arch: 'M0 100L0 50C0 22 22 0 50 0C78 0 100 22 100 50L100 100Z',
    half: 'M0 100C0 45 22 0 50 0C78 0 100 45 100 100Z',
    quarter: 'M0 100L0 0C55 0 100 45 100 100Z',
    speech: 'M12 0L88 0C95 0 100 5 100 14L100 62C100 71 95 76 88 76L42 76L20 100L24 76L12 76C5 76 0 71 0 62L0 14C0 5 5 0 12 0Z',
    thought: 'M22 66C9 66 0 58 0 46C0 36 8 28 18 27C20 11 34 2 51 2C66 2 78 10 82 21C93 22 100 30 100 41C100 56 91 66 78 66ZM30 72C36 72 40 75 40 80C40 85 36 88 30 88C24 88 20 85 20 80C20 75 24 72 30 72ZM12 90C15 90 18 92 18 95C18 98 15 100 12 100C9 100 6 98 6 95C6 92 9 90 12 90Z',
    swash: 'M0 62C26 40 62 30 100 34C70 38 42 48 20 66C44 58 68 56 92 60C62 64 34 72 8 88C16 78 26 70 36 64C24 62 12 62 0 62Z'
  }
  // Round 193
  Object.assign(curves, {
    flame: 'M54 0C60 22 90 38 90 66C90 86 72 100 50 100C28 100 10 86 10 64C10 48 20 38 28 28C30 40 34 46 42 48C38 32 42 14 54 0Z',
    dove: 'M0 40C10 28 20 26 30 32C34 36 36 40 40 42C44 24 56 6 78 0C76 8 77 13 80 17C88 16 95 17 100 20C94 27 90 31 84 34C88 37 92 39 97 40C88 48 78 52 68 53C64 70 50 80 34 80C28 88 20 95 10 100C13 92 14 86 15 78C22 72 24 64 22 56C18 50 12 46 6 45C4 43 2 42 0 40Z',
    fish: 'M0 50C14 20 34 4 54 4C68 4 78 16 85 30L100 8L100 92L85 70C78 84 68 96 54 96C34 96 14 80 0 50Z',
    cup: 'M12 0L88 0C90 34 76 54 57 58L57 82C68 84 76 90 78 100L22 100C24 90 32 84 43 82L43 58C24 54 10 34 12 0Z',
    candle: 'M50 0C56 10 66 17 66 27C66 34 59 39 54 39L54 45L74 45L74 88L92 88L92 100L8 100L8 88L26 88L26 45L46 45L46 39C41 39 34 34 34 27C34 17 44 10 50 0Z',
    bell: 'M50 0C56 0 60 4 60 10C78 15 86 30 86 48C86 66 90 74 100 80L100 86L64 86C64 94 58 100 50 100C42 100 36 94 36 86L0 86L0 80C10 74 14 66 14 48C14 30 22 15 40 10C40 4 44 0 50 0Z',
    tree: 'M50 0C64 0 74 8 76 20C90 22 100 32 100 46C100 60 88 70 72 70L57 70L57 100L43 100L43 70L28 70C12 70 0 60 0 46C0 32 10 22 24 20C26 8 36 0 50 0Z',
    book: 'M50 14C38 2 18 0 0 6L0 88C18 82 38 86 50 98C62 86 82 82 100 88L100 6C82 0 62 2 50 14ZM48 22L48 84C38 78 22 74 7 77L7 13C22 9 38 12 48 22ZM52 22C62 12 78 9 93 13L93 77C78 74 62 78 52 84Z',
    bubble: 'M50 0C78 0 100 17 100 40C100 63 78 80 50 80C44 80 38 79 33 78C26 88 16 96 6 100C11 92 14 82 13 70C5 62 0 52 0 40C0 17 22 0 50 0Z',
    banner: 'M16 0L84 0L84 18L100 18L92 58L100 100L74 100L74 80L26 80L26 100L0 100L8 58L0 18L16 18Z',
    'bent-arrow': 'M0 100L0 52C0 28 18 14 40 14L64 14L64 0L100 27L64 54L64 40L42 40C32 40 26 46 26 54L26 100Z',
    hills: 'M0 58C12 34 26 24 40 32C50 38 56 48 64 50C76 52 86 30 100 26L100 100L0 100Z',
    brush: 'M2 40C16 26 30 22 44 24C62 20 82 10 99 14C95 22 97 28 92 34C98 40 94 48 98 54C92 60 96 68 88 72C64 76 46 84 26 82C20 88 12 88 6 84C10 78 4 72 3 66C8 60 0 52 2 40Z',
    tab: 'M0 100L0 26C0 10 8 0 20 0L80 0C92 0 100 10 100 26L100 100Z'
  })
  // A closed outline drawn from its distance to the middle at every angle, stretched to touch all four sides.
  const polar = (w: number, h: number, n: number, r: (a: number) => number): string => {
    const p: number[][] = []
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 - Math.PI / 2, q = r(a + Math.PI / 2); p.push([Math.cos(a) * q, Math.sin(a) * q]) }
    const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
    return poly(w, h, p.map((q) => [(q[0] - x0) / (x1 - x0), (q[1] - y0) / (y1 - y0)]))
  }
  // A band between two half circles that stand on the bottom edge (radii in shares of the box).
  const halfBand = (w: number, h: number, a: number, b: number): string => `M${n2(w / 2 - (w / 2) * a)} ${n2(h)}A${n2((w / 2) * a)} ${n2(h * a)} 0 0 1 ${n2(w / 2 + (w / 2) * a)} ${n2(h)}L${n2(w / 2 + (w / 2) * b)} ${n2(h)}A${n2((w / 2) * b)} ${n2(h * b)} 0 0 0 ${n2(w / 2 - (w / 2) * b)} ${n2(h)}Z`
  // A band along a line that goes up and down: `f` gives its height (0 to 1) for each place along it.
  const band = (w: number, top: number, thick: number, high: number, steps: number, f: (u: number) => number): string => {
    let up = '', back = ''
    for (let i = 0; i <= steps; i++) { const u = i / steps, y = top + high * f(u); up += (i ? 'L' : 'M') + n2(u * w) + ' ' + n2(y); back = 'L' + n2(u * w) + ' ' + n2(y + thick) + back }
    return up + back + 'Z'
  }
  const scaled = (d: string, w: number, h: number): string => {
    let odd = false
    return d.replace(/-?[0-9.]+/g, (v) => { odd = !odd; return String(n2((Number(v) * (odd ? w : h)) / 100)) + ' ' })
  }
  const circle = (cx: number, cy: number, rx: number, ry: number): string => `M${n2(cx - rx)} ${n2(cy)}A${n2(rx)} ${n2(ry)} 0 1 0 ${n2(cx + rx)} ${n2(cy)}A${n2(rx)} ${n2(ry)} 0 1 0 ${n2(cx - rx)} ${n2(cy)}Z`
  // The other way round, so the two outlines leave a hole between them.
  const hole = (cx: number, cy: number, rx: number, ry: number): string => `M${n2(cx - rx)} ${n2(cy)}A${n2(rx)} ${n2(ry)} 0 1 1 ${n2(cx + rx)} ${n2(cy)}A${n2(rx)} ${n2(ry)} 0 1 1 ${n2(cx - rx)} ${n2(cy)}Z`
  const rect = (x: number, y: number, a: number, b: number, back = false): string => back
    ? `M${n2(x)} ${n2(y)}L${n2(x)} ${n2(y + b)}L${n2(x + a)} ${n2(y + b)}L${n2(x + a)} ${n2(y)}Z`
    : `M${n2(x)} ${n2(y)}L${n2(x + a)} ${n2(y)}L${n2(x + a)} ${n2(y + b)}L${n2(x)} ${n2(y + b)}Z`

  function shapePath(s: ShapeKind, w: number, h: number): string {
    const t = Math.min(w, h)
    switch (s) {
      case 'triangle': return poly(w, h, [[0.5, 0], [1, 1], [0, 1]])
      case 'right-triangle': return poly(w, h, [[0, 0], [1, 1], [0, 1]])
      case 'diamond': return poly(w, h, [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]])
      case 'parallelogram': return poly(w, h, [[0.22, 0], [1, 0], [0.78, 1], [0, 1]])
      case 'trapezoid': return poly(w, h, [[0.2, 0], [0.8, 0], [1, 1], [0, 1]])
      case 'pentagon': return poly(w, h, ring(5, 1))
      case 'hexagon': return poly(w, h, ring(6, 1, Math.PI / 6))
      case 'octagon': return poly(w, h, ring(8, 1, Math.PI / 8))
      case 'star4': return poly(w, h, ring(4, 0.38))
      case 'star5': return poly(w, h, ring(5, 0.45))
      case 'star6': return poly(w, h, ring(6, 0.58))
      case 'star8': return poly(w, h, ring(8, 0.68))
      case 'burst': return poly(w, h, ring(18, 0.82))
      case 'plus': return poly(w, h, [[0.35, 0], [0.65, 0], [0.65, 0.35], [1, 0.35], [1, 0.65], [0.65, 0.65], [0.65, 1], [0.35, 1], [0.35, 0.65], [0, 0.65], [0, 0.35], [0.35, 0.35]])
      case 'cross': return poly(w, h, [[0.38, 0], [0.62, 0], [0.62, 0.26], [1, 0.26], [1, 0.44], [0.62, 0.44], [0.62, 1], [0.38, 1], [0.38, 0.44], [0, 0.44], [0, 0.26], [0.38, 0.26]])
      case 'chevron': return poly(w, h, [[0, 0], [0.7, 0], [1, 0.5], [0.7, 1], [0, 1], [0.3, 0.5]])
      case 'pointer': return poly(w, h, [[0, 0], [0.8, 0], [1, 0.5], [0.8, 1], [0, 1]])
      case 'block-arrow': return poly(w, h, [[0, 0.28], [0.62, 0.28], [0.62, 0], [1, 0.5], [0.62, 1], [0.62, 0.72], [0, 0.72]])
      case 'block-arrow2': return poly(w, h, [[0, 0.5], [0.26, 0], [0.26, 0.28], [0.74, 0.28], [0.74, 0], [1, 0.5], [0.74, 1], [0.74, 0.72], [0.26, 0.72], [0.26, 1]])
      case 'ribbon': return poly(w, h, [[0, 0], [1, 0], [0.92, 0.5], [1, 1], [0, 1], [0.08, 0.5]])
      case 'bookmark': return poly(w, h, [[0, 0], [1, 0], [1, 1], [0.5, 0.78], [0, 1]])
      case 'slant': return poly(w, h, [[0, 0], [1, 0], [0.72, 1], [0, 1]])
      case 'ring': { const b = t * 0.14; return circle(w / 2, h / 2, w / 2, h / 2) + hole(w / 2, h / 2, w / 2 - b, h / 2 - b) }
      case 'frame': { const b = t * 0.08; return rect(0, 0, w, h) + rect(b, b, w - 2 * b, h - 2 * b, true) }
      case 'corners': {
        const a = t * 0.28, b = Math.max(2, t * 0.035)
        return `M0 0L${n2(a)} 0L${n2(a)} ${n2(b)}L${n2(b)} ${n2(b)}L${n2(b)} ${n2(a)}L0 ${n2(a)}ZM${n2(w)} 0L${n2(w)} ${n2(a)}L${n2(w - b)} ${n2(a)}L${n2(w - b)} ${n2(b)}L${n2(w - a)} ${n2(b)}L${n2(w - a)} 0Z` +
          `M${n2(w)} ${n2(h)}L${n2(w - a)} ${n2(h)}L${n2(w - a)} ${n2(h - b)}L${n2(w - b)} ${n2(h - b)}L${n2(w - b)} ${n2(h - a)}L${n2(w)} ${n2(h - a)}ZM0 ${n2(h)}L0 ${n2(h - a)}L${n2(b)} ${n2(h - a)}L${n2(b)} ${n2(h - b)}L${n2(a)} ${n2(h - b)}L${n2(a)} ${n2(h)}Z`
      }
      case 'divider': {
        const b = Math.max(1, Math.min(h * 0.12, w * 0.006)), g = Math.min(h / 2, w * 0.06), c = h / 2
        return rect(0, c - b / 2, w / 2 - g * 1.6, b) + rect(w / 2 + g * 1.6, c - b / 2, w / 2 - g * 1.6, b) + `M${n2(w / 2)} ${n2(c - g)}L${n2(w / 2 + g)} ${n2(c)}L${n2(w / 2)} ${n2(c + g)}L${n2(w / 2 - g)} ${n2(c)}Z`
      }
      case 'rays': {
        let d = ''
        for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, q = 0.07; d += `M${n2(w / 2)} ${n2(h / 2)}L${n2(w / 2 + Math.cos(a - q) * w / 2)} ${n2(h / 2 + Math.sin(a - q) * h / 2)}L${n2(w / 2 + Math.cos(a + q) * w / 2)} ${n2(h / 2 + Math.sin(a + q) * h / 2)}Z` }
        return d
      }
      case 'dots': {
        const step = t / 6, r = step * 0.16
        const cols = Math.min(24, Math.max(1, Math.floor(w / step))), rows = Math.min(24, Math.max(1, Math.floor(h / step)))
        let d = ''
        for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) d += circle(((i + 0.5) * w) / cols, ((j + 0.5) * h) / rows, r, r)
        return d
      }
      // Round 193
      case 'heptagon': return poly(w, h, ring(7, 1))
      case 'star12': return poly(w, h, ring(12, 0.72))
      case 'gem': return poly(w, h, [[0.24, 0], [0.76, 0], [1, 0.36], [0.5, 1], [0, 0.36]])
      case 'house': return poly(w, h, [[0.5, 0], [1, 0.44], [0.86, 0.44], [0.86, 1], [0.14, 1], [0.14, 0.44], [0, 0.44]])
      case 'step': return poly(w, h, [[0, 0], [0.5, 0], [0.5, 0.5], [1, 0.5], [1, 1], [0, 1]])
      case 'flag': return poly(w, h, [[0, 0], [1, 0], [0.82, 0.5], [1, 1], [0, 1]])
      case 'crown': return poly(w, h, [[0, 0.18], [0.26, 0.5], [0.5, 0], [0.74, 0.5], [1, 0.18], [0.9, 0.78], [0.1, 0.78]]) + rect(w * 0.1, h * 0.85, w * 0.8, h * 0.15)
      case 'bolt': return poly(w, h, [[0.6, 0], [0.05, 0.58], [0.42, 0.58], [0.3, 1], [0.95, 0.38], [0.55, 0.38]])
      case 'mountain': return poly(w, h, [[0.36, 0], [0.56, 0.42], [0.68, 0.24], [1, 1], [0, 1]])
      case 'pie': return `M${n2(w / 2)} ${n2(h / 2)}L${n2(w / 2)} 0A${n2(w / 2)} ${n2(h / 2)} 0 1 0 ${n2(w)} ${n2(h / 2)}Z`
      case 'half-ring': return halfBand(w, h, 1, 0.68)
      case 'rainbow': return halfBand(w, h, 1, 0.84) + halfBand(w, h, 0.74, 0.58) + halfBand(w, h, 0.48, 0.32)
      case 'ticket': { const r = t * 0.16; return `M0 0L${n2(w)} 0L${n2(w)} ${n2(h / 2 - r)}A${n2(r)} ${n2(r)} 0 0 0 ${n2(w)} ${n2(h / 2 + r)}L${n2(w)} ${n2(h)}L0 ${n2(h)}L0 ${n2(h / 2 + r)}A${n2(r)} ${n2(r)} 0 0 0 0 ${n2(h / 2 - r)}Z` }
      case 'tag': { const q = Math.min(w * 0.3, h * 0.5), r = Math.min(h * 0.09, w * 0.05); return `M${n2(q)} 0L${n2(w)} 0L${n2(w)} ${n2(h)}L${n2(q)} ${n2(h)}L0 ${n2(h / 2)}Z` + circle(q * 0.95, h / 2, r, r) }
      case 'callout': { const b = h * 0.8, q = Math.min(w * 0.09, h * 0.2); return `M0 0L${n2(w)} 0L${n2(w)} ${n2(b)}L${n2(w / 2 + q)} ${n2(b)}L${n2(w / 2)} ${n2(h)}L${n2(w / 2 - q)} ${n2(b)}L0 ${n2(b)}Z` }
      case 'shout': return poly(w, h, ring(14, 0.76).map((p, i) => (i === 17 ? [0.12, 1] : p)))
      case 'double-chevron': return poly(w, h, [[0, 0], [0.26, 0], [0.54, 0.5], [0.26, 1], [0, 1], [0.28, 0.5]]) + poly(w, h, [[0.46, 0], [0.72, 0], [1, 0.5], [0.72, 1], [0.46, 1], [0.74, 0.5]])
      case 'cross-ring': {
        const r = Math.min(w / 2, h * 0.3), cy = h * 0.37, b = r * 0.24, a = Math.min(w * 0.09, h * 0.07)
        return hole(w / 2, cy, r * 0.78, r * 0.78) + circle(w / 2, cy, r * 0.78 - b, r * 0.78 - b) + `M${n2(w / 2 - a)} 0L${n2(w / 2 + a)} 0L${n2(w / 2 + a)} ${n2(cy - a)}L${n2(w)} ${n2(cy - a)}L${n2(w)} ${n2(cy + a)}L${n2(w / 2 + a)} ${n2(cy + a)}L${n2(w / 2 + a)} ${n2(h)}L${n2(w / 2 - a)} ${n2(h)}L${n2(w / 2 - a)} ${n2(cy + a)}L0 ${n2(cy + a)}L0 ${n2(cy - a)}L${n2(w / 2 - a)} ${n2(cy - a)}Z`
      }
      case 'sun': {
        let d = circle(w / 2, h / 2, w * 0.27, h * 0.27)
        for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, q = 0.1, at = (r: number, e: number): string => n2(w / 2 + (Math.cos(a + e) * w * r) / 2) + ' ' + n2(h / 2 + (Math.sin(a + e) * h * r) / 2); d += `M${at(0.66, -q)}L${at(1, 0)}L${at(0.66, q)}Z` }
        return d
      }
      case 'flower': return polar(w, h, 120, (a) => 0.55 + 0.45 * Math.sqrt(Math.abs(Math.cos(a * 3)))) + circle(w / 2, h / 2, w * 0.1, h * 0.1)
      case 'scallop': return polar(w, h, 192, (a) => 0.88 + 0.12 * Math.sqrt(Math.abs(Math.cos(a * 8))))
      case 'double-frame': { const b = t * 0.035, g = t * 0.075; return rect(0, 0, w, h) + rect(b, b, w - 2 * b, h - 2 * b, true) + rect(g, g, w - 2 * g, h - 2 * g) + rect(g + b / 2, g + b / 2, w - 2 * g - b, h - 2 * g - b, true) }
      case 'zigzag': { const n = Math.max(2, Math.min(40, Math.round(w / Math.max(1, h * 1.2)))), b = h * 0.34; return band(w, 0, b, h - b, n * 2, (u) => (Math.round(u * n * 2) % 2 ? 0 : 1)) }
      case 'waves': { const b = h * 0.09; let d = ''; for (let i = 0; i < 4; i++) d += band(w, (h * i) / 4, b, h * 0.13, 48, (u) => (1 - Math.cos(u * Math.PI * 6)) / 2); return d }
      case 'sunrise': {
        let d = halfBand(w, h, 0.42, 0.001)
        for (let i = 0; i < 9; i++) { const a = Math.PI * (1 + (i + 0.5) / 9), q = 0.075, at = (r: number, e: number): string => n2(w / 2 + (Math.cos(a + e) * w * r) / 2) + ' ' + n2(h + Math.sin(a + e) * h * r); d += `M${at(0.52, -q)}L${at(1, -q)}L${at(1, q)}L${at(0.52, q)}Z` }
        return d
      }
      case 'bars': { const v = [0.3, 0.55, 0.85, 0.5, 1, 0.7, 0.4, 0.75, 0.95, 0.6, 0.35, 0.5, 0.25], n = v.length, a = (w / n) * 0.55; let d = ''; for (let i = 0; i < n; i++) d += rect(((i + 0.5) * w) / n - a / 2, (h * (1 - v[i])) / 2, a, h * v[i]); return d }
      case 'confetti': {
        let d = ''
        for (let i = 0; i < 44; i++) {
          const x = (i * 0.7548777 + 0.3) % 1, y = (i * 0.5698403 + 0.6) % 1, g = i * 2.4 // spread evenly, never two in one place
          const s = t * 0.028, X = s + x * (w - 2 * s), Y = s + y * (h - 2 * s), c = Math.cos(g) * s, q = Math.sin(g) * s
          d += i % 3 === 2 ? circle(X, Y, s * 0.55, s * 0.55) : `M${n2(X - c + q * 0.4)} ${n2(Y - q - c * 0.4)}L${n2(X + c + q * 0.4)} ${n2(Y + q - c * 0.4)}L${n2(X + c - q * 0.4)} ${n2(Y + q + c * 0.4)}L${n2(X - c - q * 0.4)} ${n2(Y - q + c * 0.4)}Z`
        }
        return d
      }
      case 'checks': { const step = t / 4, c = Math.min(24, Math.max(2, Math.round(w / step))), r = Math.min(24, Math.max(2, Math.round(h / step))); let d = ''; for (let i = 0; i < c; i++) for (let j = 0; j < r; j++) if ((i + j) % 2 === 0) d += rect((i * w) / c, (j * h) / r, w / c, h / r); return d }
      case 'grid': { const step = t / 6, c = Math.min(30, Math.max(2, Math.round(w / step))), r = Math.min(30, Math.max(2, Math.round(h / step))), b = Math.max(1, t * 0.008); let d = ''; for (let i = 0; i <= c; i++) d += rect((i * (w - b)) / c, 0, b, h); for (let j = 0; j <= r; j++) d += rect(0, (j * (h - b)) / r, w, b); return d }
      case 'target': return circle(w / 2, h / 2, w / 2, h / 2) + hole(w / 2, h / 2, w * 0.46, h * 0.46) + circle(w / 2, h / 2, w * 0.36, h * 0.36) + hole(w / 2, h / 2, w * 0.32, h * 0.32) + circle(w / 2, h / 2, w * 0.22, h * 0.22) + hole(w / 2, h / 2, w * 0.18, h * 0.18) + circle(w / 2, h / 2, w * 0.08, h * 0.08)
      case 'bunting': {
        const n = Math.max(3, Math.min(16, Math.round(w / Math.max(1, h * 0.62)))), sag = h * 0.22, b = Math.max(1, h * 0.035), y = (u: number): number => sag * 4 * u * (1 - u)
        let d = band(w, 0, b, 1, 32, y)
        for (let i = 0; i < n; i++) { const a = (i + 0.08) / n, z = (i + 0.92) / n, m = (a + z) / 2; d += `M${n2(a * w)} ${n2(y(a))}L${n2(z * w)} ${n2(y(z))}L${n2(m * w)} ${n2(y(m) + h * 0.76)}Z` }
        return d
      }
      case 'stripes': { let d = ''; for (let i = 0; i < 5; i++) d += rect(0, (i * h) / 4.5, w, h / 9); return d }
      default: return curves[s] ? scaled(curves[s], w, h) : ''
    }
  }
  const byCss = (s: ShapeKind | undefined): boolean => !s || s === 'rect' || s === 'rounded' || s === 'ellipse'

  function clipCss(s: ShapeKind | undefined, fx: ElementFx | undefined, w: number, h: number, k = 0): Css {
    if (byCss(s)) {
      const css: Css = {}
      if (s === 'ellipse') css.borderRadius = '50%'
      else if (fx?.even && w > 0 && h > 0) css.borderRadius = n2((Math.min(w, h) * (fx.radius ?? (s === 'rounded' ? 18 : 0))) / 100) + 'px'
      else if (s === 'rounded') css.borderRadius = (fx?.radius ?? 18) + '%'
      else if (fx?.radius) css.borderRadius = fx.radius + '%'
      if (fx?.borderW && k) { css.border = n2(Math.max(0.5, fx.borderW * k)) + 'px solid ' + (fx.borderColor ?? '#ffffff'); css.boxSizing = 'border-box' }
      return css
    }
    if (s === 'line' || s === 'icon') return {}
    return { clipPath: "path('" + shapePath(s as ShapeKind, w, h) + "')" }
  }

  function fillCss(f: Fill | undefined): string {
    if (!f) return 'transparent'
    if (f.type === 'solid') return f.color
    if (f.type === 'gradient') {
      const stops = f.from + ', ' + (f.mid ? f.mid + ', ' : '') + f.to
      return f.kind === 'radial' ? 'radial-gradient(circle at 50% 50%, ' + stops + ')' : 'linear-gradient(' + Math.round(f.angle) + 'deg, ' + stops + ')'
    }
    return '#111827'
  }

  function overlaySvg(e: SlideElement, w: number, h: number, k: number, icons: Record<string, [string, string]>, uid: string): string {
    if (!e.shape || (e.kind !== 'shape' && e.kind !== 'image' && e.kind !== 'camera')) return ''
    const f = e.fill
    // Lines and icons are drawn with a colour or a blend of two or three.
    let defs = '', ink = '#ffffff'
    if (f?.type === 'solid') ink = f.color
    else if (f?.type === 'gradient') {
      const a = ((f.angle - 90) * Math.PI) / 180, x = Math.cos(a) / 2, y = Math.sin(a) / 2
      const box = e.shape === 'icon' ? 24 : 0
      const X = (v: number): number => n2(box ? v * 24 : v * w), Y = (v: number): number => n2(box ? v * 24 : v * h)
      defs = `<defs><linearGradient id="${uid}" gradientUnits="userSpaceOnUse" x1="${X(0.5 - x)}" y1="${Y(0.5 - y)}" x2="${X(0.5 + x)}" y2="${Y(0.5 + y)}"><stop offset="0" stop-color="${f.from}"/>${f.mid ? `<stop offset="0.5" stop-color="${f.mid}"/>` : ''}<stop offset="1" stop-color="${f.to}"/></linearGradient></defs>`
      ink = `url(#${uid})`
    }
    if (e.shape === 'icon') {
      const ic = e.icon && Object.prototype.hasOwnProperty.call(icons, e.icon) ? icons[e.icon] : null
      const sw = Math.max(0.5, Math.min(4, (e.line?.w ?? 18) / 10))
      return ic ? `<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="${ink}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" overflow="visible">${defs}${ic[1]}</svg>` : ''
    }
    if (e.shape === 'line') {
      const l: LineStyle = e.line ?? { w: 6, dash: 'solid', start: 'none', end: 'none' }
      const t = Math.max(1, l.w * k), y = n2(h / 2), hs = t * 3.2 // half of an arrow head's width
      const pad = (c: string): number => (c === 'arrow' ? hs * 1.5 : c === 'dot' ? t * 1.6 : t / 2)
      const x0 = l.start === 'none' ? 0 : pad(l.start), x1 = w - (l.end === 'none' ? 0 : pad(l.end))
      const cap = (c: string, x: number, dir: number): string => c === 'arrow' ? `<path d="M${n2(x)} ${y}L${n2(x - dir * hs * 1.7)} ${n2(h / 2 - hs)}L${n2(x - dir * hs * 1.7)} ${n2(h / 2 + hs)}Z" fill="${ink}"/>`
        : c === 'dot' ? `<circle cx="${n2(x - dir * t * 1.6)}" cy="${y}" r="${n2(t * 1.6)}" fill="${ink}"/>`
          : c === 'bar' ? `<path d="M${n2(x - (dir * t) / 2)} ${n2(h / 2 - hs)}L${n2(x - (dir * t) / 2)} ${n2(h / 2 + hs)}" stroke="${ink}" stroke-width="${n2(t)}"/>` : ''
      const dash = l.dash === 'dash' ? ` stroke-dasharray="${n2(t * 3)} ${n2(t * 2)}"` : l.dash === 'dot' ? ` stroke-dasharray="0 ${n2(t * 2)}" stroke-linecap="round"` : l.dash === 'dashdot' ? ` stroke-dasharray="${n2(t * 4)} ${n2(t * 2.2)} 0 ${n2(t * 2.2)}" stroke-linecap="round"` : ''
      // Round 193: two thin lines, waves, or a zigzag, between the same two ends.
      if (l.dash === 'double' || l.dash === 'wavy' || l.dash === 'zigzag') {
        let d = ''
        if (l.dash === 'double') d = `M${n2(x0)} ${n2(h / 2 - t)}L${n2(x1)} ${n2(h / 2 - t)}M${n2(x0)} ${n2(h / 2 + t)}L${n2(x1)} ${n2(h / 2 + t)}`
        else {
          const half = Math.max(1, t * (l.dash === 'wavy' ? 4 : 2.6)), n = Math.max(2, Math.min(400, Math.round((x1 - x0) / half / 2) * 2)), a = (x1 - x0) / n, up = t * 1.8
          d = `M${n2(x0)} ${y}`
          for (let i = 1; i <= n; i++) { const s = i % 2 ? -1 : 1, X = x0 + a * i; d += l.dash === 'wavy' ? `Q${n2(X - a / 2)} ${n2(h / 2 + s * up * 1.6)} ${n2(X)} ${y}` : `L${n2(X - a / 2)} ${n2(h / 2 + s * up)}L${n2(X)} ${y}` }
        }
        return `<svg viewBox="0 0 ${n2(w)} ${n2(h)}" width="100%" height="100%" fill="none" overflow="visible">${defs}<path d="${d}" stroke="${ink}" stroke-width="${n2(l.dash === 'double' ? t * 0.6 : t)}" stroke-linejoin="round"/>${cap(l.start, 0, -1)}${cap(l.end, w, 1)}</svg>`
      }
      return `<svg viewBox="0 0 ${n2(w)} ${n2(h)}" width="100%" height="100%" fill="none" overflow="visible">${defs}<path d="M${n2(x0)} ${y}L${n2(x1)} ${y}" stroke="${ink}" stroke-width="${n2(t)}"${dash}/>${cap(l.start, 0, -1)}${cap(l.end, w, 1)}</svg>`
    }
    const b = e.fx?.borderW
    if (!b || byCss(e.shape)) return ''
    return `<svg viewBox="0 0 ${n2(w)} ${n2(h)}" width="100%" height="100%" fill="none" overflow="visible"><path d="${shapePath(e.shape, w, h)}" stroke="${e.fx?.borderColor ?? '#ffffff'}" stroke-width="${n2(b * k)}" stroke-linejoin="round"/></svg>`
  }

  function outerCss(e: SlideElement, ts: TimelineState): Css {
    const css: Css = { visibility: ts.hidden ? 'hidden' : 'visible' }
    // The words' own entrances need words: anything else fades in, and so does curved text.
    const fades = ts.words && (e.kind !== 'text' || !!e.fx?.curve) ? `el-fade ${ts.words.durationMs}ms cubic-bezier(.2,.7,.2,1) ${ts.words.delayMs}ms both` : ''
    const anim = [ts.animation, fades].filter(Boolean).join(', ')
    if (anim) css.animation = anim
    if (ts.translate) css.translate = ts.translate
    if (ts.scale !== undefined) css.scale = String(ts.scale)
    if (ts.rotate !== undefined) css.rotate = ts.rotate + 'deg'
    if (ts.opacity !== undefined) css.opacity = ts.opacity
    if (ts.filter) css.filter = ts.filter
    for (const v in ts.vars) css[v] = ts.vars[v]
    return css
  }

  function innerCss(e: SlideElement, k: number): Css {
    const fx = e.fx
    const css: Css = {}
    if (!fx) return css
    const flt: string[] = []
    const text = e.kind === 'text' && !fx.curve // its shadow and glow sit on the letters (textCss)
    const pct = (v: number | undefined): v is number => v !== undefined && v !== 100
    if (fx.blur) flt.push(`blur(${n2(fx.blur * k)}px)`)
    if (pct(fx.brightness)) flt.push(`brightness(${fx.brightness}%)`)
    if (pct(fx.contrast)) flt.push(`contrast(${fx.contrast}%)`)
    if (pct(fx.saturate)) flt.push(`saturate(${fx.saturate}%)`)
    if (fx.sepia) flt.push(`sepia(${fx.sepia}%)`)
    if (fx.hue) flt.push(`hue-rotate(${fx.hue}deg)`)
    if (fx.grayscale) flt.push('grayscale(1)')
    if (fx.shadow && !text) flt.push(`drop-shadow(${n2((fx.shadowX ?? 0) * k)}px ${n2((fx.shadowY ?? Math.round(fx.shadow / 3)) * k)}px ${n2(fx.shadow * k)}px ${fx.shadowColor ? fx.shadowColor + 'b3' : 'rgba(0,0,0,0.65)'})`)
    if (fx.glow && !text) flt.push(`drop-shadow(0 0 ${n2(fx.glow * k)}px ${fx.glowColor ?? '#ffffff'})`)
    if (fx.opacity !== undefined && fx.opacity < 100) css.opacity = fx.opacity / 100
    const t = (fx.rotate ? `rotate(${fx.rotate}deg)` : '') + (fx.flipH || fx.flipV ? ` scale(${fx.flipH ? -1 : 1}, ${fx.flipV ? -1 : 1})` : '')
    if (t) css.transform = t.trim()
    if (flt.length) css.filter = flt.join(' ')
    // The border and round corners of a text box or web page; pictures, shapes and cameras have theirs on the clip (clipCss, overlaySvg).
    return e.kind === 'text' || e.kind === 'web' ? { ...css, ...clipCss(undefined, fx, 0, 0, k) } : css
  }

  function textCss(fx: ElementFx | undefined, baseShadow: boolean, k: number): Css {
    const s: string[] = []
    if (baseShadow) s.push('0 3px 10px rgba(0,0,0,0.7)')
    if (fx?.shadow) s.push(`${n2((fx.shadowX ?? 0) * k)}px ${n2((fx.shadowY ?? Math.round(fx.shadow / 4)) * k)}px ${n2(fx.shadow * k)}px ${fx.shadowColor ? fx.shadowColor + 'cc' : 'rgba(0,0,0,0.8)'}`)
    if (fx?.glow) { const c = fx.glowColor ?? '#ffffff'; s.push(`0 0 ${n2(fx.glow * k)}px ${c}`, `0 0 ${n2(Math.round(fx.glow / 2) * k)}px ${c}`) }
    const css: Css = { textShadow: s.length ? s.join(', ') : 'none' }
    if (fx?.outlineW) { css.WebkitTextStroke = `${n2(fx.outlineW * k)}px ${fx.outlineColor ?? '#000000'}`; css.paintOrder = 'stroke fill' }
    return css
  }

  /**
   * Round 221: the effect's CSS shadows (sizes in em) for words along an arc. A shadow without blur is the words once more, moved: a CSS
   * shadow turns with every letter, so a block or a long shadow would fall to all sides. A blurred one looks the same turned.
   */
  function curveShadows(shadow: string | undefined, fs: number): { hard: { x: number; y: number; color: string }[]; soft: string } {
    const hard: { x: number; y: number; color: string }[] = [], soft: string[] = []
    for (const one of (shadow && shadow !== 'none' ? shadow : '').split(/,(?![^(]*\))/)) {
      const m = /^\s*(-?[\d.]+)(?:em)?\s+(-?[\d.]+)(?:em)?\s+(-?[\d.]+)(?:em)?\s+(.+?)\s*$/.exec(one)
      if (!m) continue
      if (Number(m[3]) === 0) hard.unshift({ x: Number(m[1]) * fs, y: Number(m[2]) * fs, color: m[4] }) // the last in the list lies lowest
      else soft.push(one.trim())
    }
    return { hard, soft: soft.join(', ') }
  }

  /** Words along an arc: curve 100 is a half circle opening down (an arch), -100 one opening up. One line; line breaks become spaces. */
  function curvedSvg(e: SlideElement, f: TextFormat, runs: CurveRun[], w: number, h: number, screenH: number, uid: string, shadow?: string): string {
    const q = Math.max(0.02, Math.min(1, Math.abs(e.fx?.curve ?? 0) / 100)), up = (e.fx?.curve ?? 0) > 0
    const fs = (screenH / 13) * (f.fontScale / 100), k = screenH / 1080
    const c = Math.max(4, (w - fs) / 2), r = (c * (1 + q * q)) / (2 * q), sag = q * c // half the box, the circle, how far it bends
    const cx = w / 2
    // The middle of the words sits in the middle of the box; the path goes far round the circle, so long words are never cut off.
    const apex = up ? h / 2 - sag / 2 + fs * 0.35 : h / 2 + sag / 2 + fs * 0.35
    const cy = up ? apex + r : apex - r, a = Math.PI * 0.97
    const pt = (t: number): string => n2(cx + Math.sin(t) * r) + ' ' + n2(up ? cy - Math.cos(t) * r : cy + Math.cos(t) * r)
    const d = `M${pt(-a)}A${n2(r)} ${n2(r)} 0 0 ${up ? 1 : 0} ${pt(0)}A${n2(r)} ${n2(r)} 0 0 ${up ? 1 : 0} ${pt(a)}`
    const fx = f.effect, ec = f.effectColor ?? '#ff3cac', hollow = fx === 'hollow' || fx === 'splice'
    const line = hollow ? [f.color, fs * 0.035] : fx === 'outline' ? [ec, fs * 0.08] : fx === 'sticker' ? [ec, fs * 0.16] : e.fx?.outlineW ? [e.fx.outlineColor ?? '#000000', e.fx.outlineW * k] : null
    const weight = f.weight ?? (f.bold ? 700 : 400)
    const caps = (t: string): string => f.caps === 'upper' ? t.toUpperCase() : f.caps === 'lower' ? t.toLowerCase() : f.caps === 'title' ? t.replace(/(^|\s)(\S)/g, (m) => m.toUpperCase()) : t
    const draw = (own: boolean): string => runs.map((x) => {
      const at = (x.b ? ' font-weight="700"' : '') + (x.i ? ' font-style="italic"' : '') + (own && x.color && !hollow ? ` fill="${esc(x.color)}"` : '')
      return `<tspan${at}>${esc(caps(x.text).replace(/\s+/g, ' '))}</tspan>`
    }).join('')
    const deco = [f.underline ? 'underline' : '', f.strike ? 'line-through' : ''].filter(Boolean).join(' ')
    const cast = curveShadows(shadow, fs)
    const face = `text-anchor="middle" font-family="${esc('"' + f.fontFamily + '", "Segoe UI", system-ui, sans-serif')}" font-size="${n2(fs)}" font-weight="${weight}"${f.italic ? ' font-style="italic"' : ''}${f.letterSpacing ? ` letter-spacing="${n2((f.letterSpacing / 100) * fs)}"` : ''}${deco ? ` text-decoration="${deco}"` : ''}`
    const line1 = (own: boolean): string => `<textPath href="#${uid}" startOffset="50%">${draw(own)}</textPath></text>`
    return `<svg viewBox="0 0 ${n2(w)} ${n2(h)}" width="100%" height="100%" overflow="visible"><path id="${uid}" d="${d}" fill="none"/><g${f.opacity !== undefined && f.opacity < 100 ? ` opacity="${f.opacity / 100}"` : ''}>` +
      cast.hard.map((c) => `<text ${face} transform="translate(${n2(c.x)} ${n2(c.y)})" fill="${esc(c.color)}">${line1(false)}`).join('') +
      `<text ${face} fill="${hollow ? 'none' : esc(f.color)}"${cast.soft ? ` data-soft="${esc(cast.soft)}"` : ''}${line ? ` stroke="${esc(String(line[0]))}" stroke-width="${n2(Number(line[1]))}" paint-order="stroke" stroke-linejoin="round"` : ''}>` +
      `${line1(true)}</g></svg>`
  }

  function bgCss(m: { posX?: number; posY?: number; zoom?: number; blur?: number; flip?: boolean; fit: string }, k: number): Css {
    const css: Css = { objectFit: m.fit === 'contain' ? 'contain' : 'cover' }
    const px = m.posX ?? 50, py = m.posY ?? 50
    if (px !== 50 || py !== 50) css.objectPosition = px + '% ' + py + '%'
    // A soft picture is drawn a little larger, so its faded edges stay off the screen.
    const z = ((m.zoom ?? 100) / 100) * (m.blur ? 1 + m.blur / 250 : 1)
    if (z !== 1 || m.flip) { css.transform = `scale(${m.flip ? -n2(z * 100) / 100 : n2(z * 100) / 100}, ${n2(z * 100) / 100})`; css.transformOrigin = m.flip ? '50% ' + py + '%' : px + '% ' + py + '%' }
    if (m.blur) css.filter = `blur(${n2(m.blur * k)}px)`
    return css
  }
  function dimCss(m: { dim: number; tint?: string }): string {
    const t = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(m.tint ?? '')
    return `rgba(${t ? [t[1], t[2], t[3]].map((x) => parseInt(x, 16)).join(',') : '0,0,0'},${m.dim / 100})`
  }

  return { fillCss, shapePath, clipCss, overlaySvg, outerCss, innerCss, textCss, curvedSvg, bgCss, dimCss }
}

export const elementDraw: ElementDraw = makeElementDraw()
