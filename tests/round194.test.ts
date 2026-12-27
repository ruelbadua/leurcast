import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ANIMATION_KEYFRAMES_CSS, HOLE_MASK, transitionAnimations, TRANSITIONS } from '../src/shared/animation'

const read = (p: string): string => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8')
const rest = (v: string): string => v.slice(v.indexOf(' '))

describe('round 194: the old words leave with the transition', () => {
  it('in every transition but an instant cut, at the pace of the arriving slide', () => {
    for (const { type } of TRANSITIONS) {
      const a = transitionAnimations(type, 600)
      if (type === 'cut') { expect(a).toEqual({}); continue }
      expect(a.out ?? a.words, type).toBeTruthy()
      if (!a.out) expect(rest(a.words!), type).toBe(rest(a.in!)) // same length and same speed curve, so both edges meet
    }
  })
  it('has the keyframes in the app and cuts the circle out of the old words only', () => {
    const app = read('renderer/src/index.css'), view = read('renderer/src/components/OutputView.tsx')
    for (const k of ['wipeout', 'coverout', 'dropout', 'circleout']) { const line = ANIMATION_KEYFRAMES_CSS.split('\n').find((l) => l.startsWith(`@keyframes ${k} `)); expect(line).toBeTruthy(); expect(app).toContain(line) }
    expect(app).toContain("@property --hole { syntax: '<percentage>'")
    expect(HOLE_MASK).toContain('transparent var(--hole), #000 var(--hole)')
    expect(view).toContain("i === 0 && words && trans === 'circle' ? { maskImage: HOLE_MASK }")
    // The backgrounds stay whole under the arriving one: only the words' layer asks for it.
    expect(view.match(/styleFor\(i, true\)/g)).toHaveLength(1)
  })
})
