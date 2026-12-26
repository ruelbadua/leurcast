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
  curvedSvg: (e: SlideElement, f: TextFormat, runs: CurveRun[], w: number, h: number, screenH: number, uid: string) => string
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
      const dash = l.dash === 'dash' ? ` stroke-dasharray="${n2(t * 3)} ${n2(t * 2)}"` : l.dash === 'dot' ? ` stroke-dasharray="0 ${n2(t * 2)}" stroke-linecap="round"` : ''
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

  /** Words along an arc: curve 100 is a half circle opening down (an arch), -100 one opening up. One line; line breaks become spaces. */
  function curvedSvg(e: SlideElement, f: TextFormat, runs: CurveRun[], w: number, h: number, screenH: number, uid: string): string {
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
    const line = hollow ? [f.color, fs * 0.035] : fx === 'outline' ? [ec, fs * 0.08] : e.fx?.outlineW ? [e.fx.outlineColor ?? '#000000', e.fx.outlineW * k] : null
    const weight = f.weight ?? (f.bold ? 700 : 400)
    const caps = (t: string): string => f.caps === 'upper' ? t.toUpperCase() : f.caps === 'lower' ? t.toLowerCase() : f.caps === 'title' ? t.replace(/(^|\s)(\S)/g, (m) => m.toUpperCase()) : t
    const words = runs.map((x) => {
      const at = (x.b ? ' font-weight="700"' : '') + (x.i ? ' font-style="italic"' : '') + (x.color && !hollow ? ` fill="${esc(x.color)}"` : '')
      return `<tspan${at}>${esc(caps(x.text).replace(/\s+/g, ' '))}</tspan>`
    }).join('')
    const deco = [f.underline ? 'underline' : '', f.strike ? 'line-through' : ''].filter(Boolean).join(' ')
    return `<svg viewBox="0 0 ${n2(w)} ${n2(h)}" width="100%" height="100%" overflow="visible"><path id="${uid}" d="${d}" fill="none"/>` +
      `<text text-anchor="middle" font-family="${esc('"' + f.fontFamily + '", "Segoe UI", system-ui, sans-serif')}" font-size="${n2(fs)}" font-weight="${weight}"${f.italic ? ' font-style="italic"' : ''}${f.letterSpacing ? ` letter-spacing="${n2((f.letterSpacing / 100) * fs)}"` : ''}` +
      `${deco ? ` text-decoration="${deco}"` : ''} fill="${hollow ? 'none' : esc(f.color)}"${f.opacity !== undefined && f.opacity < 100 ? ` opacity="${f.opacity / 100}"` : ''}${line ? ` stroke="${esc(String(line[0]))}" stroke-width="${n2(Number(line[1]))}" paint-order="stroke" stroke-linejoin="round"` : ''}>` +
      `<textPath href="#${uid}" startOffset="50%">${words}</textPath></text></svg>`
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
