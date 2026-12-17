import { readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { resizeBox } from '../src/shared/resize'

const src = (f: string) => readFileSync(join(__dirname, '..', f), 'utf8')

describe('Round 111: slide designer frame follows a turned object', () => {
  it('SlideCanvas turns the selection box and handles with Object › Rotate', () => {
    const s = src('src/renderer/src/operator/SlideCanvas.tsx')
    expect(s).toMatch(/const turnOf = \(el: SlideElement\): number => el\.fx\?\.rotate \?\? 0/)
    expect(s).toMatch(/rotate\(\$\{turnOf\(el\)\}deg\)/)
    expect(s).toMatch(/<ResizeHandles[^>]*rotation=\{turnOf\(el\)\}/)
    expect(s).toMatch(/rotation: d\.rotation/)
  })

  it('the text editing box is turned too', () => {
    expect(src('src/renderer/src/operator/InlineTextEditor.tsx')).toMatch(/rotate\(\$\{el\.fx\.rotate\}deg\)/)
  })

  it('resizing a turned box from the bottom-right corner keeps the opposite corner still', () => {
    // slide boxes are in % of the slide; across is scaled by the slide's aspect to get true distances
    const A = 16 / 9, box = { x: 30, y: 30, w: 40, h: 30 }
    const rot = -35
    const corner = (b: typeof box, sx: number, sy: number) => {
      const t = (rot * Math.PI) / 180, cx = (b.x + b.w / 2) * A, cy = b.y + b.h / 2
      const px = (sx * b.w * A) / 2, py = (sy * b.h) / 2
      return [cx + px * Math.cos(t) - py * Math.sin(t), cy + px * Math.sin(t) + py * Math.cos(t)]
    }
    const before = corner(box, -1, -1)
    const r = resizeBox(box, 'se', 4, 3, { aspect: A, rotation: rot, minW: 4, minH: 4 })
    const after = corner(r.box, -1, -1)
    expect(Math.hypot(after[0] - before[0], after[1] - before[1])).toBeLessThan(1e-6)
    expect(r.box.w).toBeGreaterThan(box.w)
  })
})
