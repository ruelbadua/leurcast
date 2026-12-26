import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ELEMENT_ANIMATIONS, EMPHASIS_TYPES, EXIT_ANIMATIONS, isElementAnimation, maxBuildStep, timelineState, withoutClicks } from '../src/shared/animation'
import { SHAPES } from '../src/shared/design'
import { COMBOS, DESIGNS, DESIGN_CATEGORIES } from '../src/shared/designLibrary'
import { bgGradient, DEFAULT_FORMAT, isBgColor, parseBgGradient } from '../src/shared/format'
import * as E from '../src/shared/slideEdit'
import { ICONS } from '../src/shared/slideIcons'
import { motionCss, type MotionFx } from '../src/shared/textMotion'
import { liveSlideOf } from '../src/shared/slideElements'
import type { PresSlide, SlideElement } from '../src/shared/types'
import { isElement, isSlide } from '../src/shared/validate'

const ids = (): (() => string) => { let n = 0; return () => `e${++n}` }
const PRES = { background: 'transparent', backgroundMedia: null, format: DEFAULT_FORMAT }
/** What crosses to the main process is a copy: undefined is dropped, as here. */
const sent = <T>(x: T): T => structuredClone(x)
const refused = (els: SlideElement[]): string[] => els.filter((e) => !isElement(sent(e))).map((e) => JSON.stringify(e))

describe('round 179: the design library', () => {
  it('every ready design can be saved and can go live', () => {
    const bad = DESIGNS.flatMap((d) => { const s: PresSlide = d.make(ids()); return isSlide(sent(liveSlideOf(PRES as never, s))) && refused(s.elements).length === 0 ? [] : [`${d.id}: ${refused(s.elements).join('; ')}`] })
    expect(bad).toEqual([])
  })
  it('every ready group of objects too', () => { expect(COMBOS.flatMap((c) => refused(c.make(ids())))).toEqual([]) })
  it('covers every category the church asked for', () => {
    for (const c of DESIGN_CATEGORIES) expect(DESIGNS.filter((d) => d.category === c.id).length, c.label).toBeGreaterThan(1)
    expect(new Set(DESIGNS.map((d) => d.id)).size).toBe(DESIGNS.length)
  })
})

describe('round 179: editing always leaves a slide that can be saved', () => {
  const deck = (): SlideElement[] => { const id = ids(); return [...DESIGNS.find((d) => d.id === 'worship-arches')!.make(id).elements, ...COMBOS.flatMap((c) => c.make(id)).slice(0, 8)] }
  it('whatever is done, in any order (a presentation with one bad object would not save at all)', () => {
    let seed = 7
    const rnd = (n: number): number => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n }
    let els = deck(); const id = ids(), nid = (): string => `n${id()}`
    for (let i = 0; i < 4000; i++) {
      const pick = els.filter(() => rnd(3) === 0).map((e) => e.id), start = new Map(els.filter((e) => pick.includes(e.id)).map((e) => [e.id, e])), box = E.boundsOf([...start.values()]), what = rnd(17)
      if (!box) continue
      if (what === 0) els = E.moveMany(els, start, rnd(300) - 150, rnd(300) - 150)
      if (what === 1) els = E.scaleMany(els, start, box, { x: rnd(200) - 100, y: rnd(200) - 100, w: rnd(300) / 7, h: rnd(300) / 9 }, true)
      if (what === 2) els = E.alignElements(els, pick, (['left', 'center', 'right', 'top', 'middle', 'bottom'] as const)[rnd(6)], 16 / 9, rnd(2) === 0)
      if (what === 3) els = E.distributeElements(els, pick, rnd(2) ? 'x' : 'y')
      if (what === 4) els = E.rotateMany(els, start, box, rnd(720) - 360)
      if (what === 5) els = E.groupElements(els, pick, nid())
      if (what === 6) els = E.ungroupElements(els, pick)
      if (what === 7) els = E.orderElements(els, pick, (['front', 'back', 'forward', 'backward'] as const)[rnd(4)])
      if (what === 8 && els.length < 40) els = [...els, ...E.copyElements([...start.values()], nid)]
      if (what === 9) els = E.applyFonts(els, E.FONT_PAIRS[rnd(E.FONT_PAIRS.length)], DEFAULT_FORMAT)
      if (what === 10) els = E.ANIM_PRESETS[rnd(E.ANIM_PRESETS.length)].make(els)
      if (what === 11) els = E.animateMany(els, pick, 'enter', { type: ELEMENT_ANIMATIONS[rnd(ELEMENT_ANIMATIONS.length)].type, step: rnd(5), delayMs: rnd(19000), durationMs: 50 + rnd(4900) }, rnd(1500))
      if (what === 12) els = E.animateMany(els, pick, 'exit', { type: EXIT_ANIMATIONS[rnd(EXIT_ANIMATIONS.length)].type, step: rnd(5), delayMs: rnd(19000), durationMs: 500, ease: 'spring' })
      if (what === 13) els = E.animateMany(els, pick, 'emphasis', { type: EMPHASIS_TYPES[rnd(EMPHASIS_TYPES.length)], step: rnd(5), delayMs: 0, durationMs: 500 })
      if (what === 14) els = E.animateMany(els, pick, (['enter', 'exit', 'emphasis'] as const)[rnd(3)], null)
      if (what === 15) els = E.recolourSlide({ id: 's', name: '', background: null, media: null, elements: els, playback: null, notes: '' }, E.PALETTES[rnd(E.PALETTES.length)], { background: '#000000', format: DEFAULT_FORMAT }).elements
      if (what === 16 && els.length < 40) els = E.applyLayout(els, E.LAYOUTS[rnd(E.LAYOUTS.length)], nid, DEFAULT_FORMAT)
      const bad = refused(els)
      if (bad.length) throw new Error(`step ${i}, kind ${what}: ${bad[0]}`)
    }
    expect(new Set(els.map((e) => e.id)).size).toBe(els.length)
  })
  it('every shape and icon, on wide and tall screens', () => {
    for (const a of [16 / 9, 4 / 3, 9 / 16, 32 / 9]) expect(refused([...SHAPES.map((s) => E.newShape(`s-${s.id}`, s.id, a)), ...Object.keys(ICONS).map((k) => E.newShape(`i-${k}`, 'icon', a, k))])).toEqual([])
  })
})

describe('round 179: editing objects', () => {
  const box = (id: string, x: number, y: number, w: number, h: number, more: Partial<SlideElement> = {}): SlideElement => ({ ...E.blankElement(id, 'shape', { x, y, w, h }), shape: 'rect', fill: { type: 'solid', color: '#ff0000' }, ...more })
  it('groups are picked, moved and copied whole, and a copy is a group of its own', () => {
    const els = E.groupElements([box('a', 0, 0, 10, 10), box('b', 20, 0, 10, 10), box('c', 50, 50, 10, 10)], ['a', 'b'], 'g')
    expect(E.withGroups(els, ['a']).sort()).toEqual(['a', 'b'])
    const c = E.copyElements(els.slice(0, 2), ids())
    expect(c[0].groupId).toBe(c[1].groupId)
    expect(c[0].groupId).not.toBe('g')
  })
  it('lines up, spreads out and keeps the order of layers', () => {
    const els = [box('a', 5, 5, 10, 10), box('b', 30, 20, 20, 10), box('c', 80, 60, 10, 10)], all = ['a', 'b', 'c']
    expect(E.alignElements(els, all, 'left').map((e) => e.x)).toEqual([5, 5, 5])
    expect(E.alignElements(els, ['a'], 'right', 16 / 9, true)[0].x).toBe(90)
    const s = E.distributeElements(els, all, 'x'); expect(s[1].x - 15).toBeCloseTo(80 - (s[1].x + 20), 0)
    expect(E.orderElements(els, ['a'], 'front').map((e) => e.id)).toEqual(['b', 'c', 'a'])
    expect(E.orderElements(els, ['c'], 'backward').map((e) => e.id)).toEqual(['a', 'c', 'b'])
    expect(E.layerTo(els, 'a', 0).map((e) => e.id)).toEqual(['b', 'c', 'a'])
  })
  it('cropping keeps what stays in the frame in its place', () => {
    const r = E.cropBy(box('a', 20, 20, 50, 50), 0, 0, 0.4, 0)
    expect([r.x, r.w, r.crop!.r]).toEqual([20, 30, 0.4])
  })
  it('takes away a plain background, not the same colour inside the subject', () => {
    const w = 9, h = 9, px = new Uint8ClampedArray(w * h * 4).fill(255)
    for (let y = 2; y < 7; y++) for (let x = 2; x < 7; x++) if (!(x === 4 && y === 4)) px.set([200, 0, 0, 255], (y * w + x) * 4)
    E.clearPlainBackground(px, w, h)
    expect([px[3], px[(3 * w + 3) * 4 + 3], px[(4 * w + 4) * 4 + 3]]).toEqual([0, 255, 255])
  })
  it('sets one part of an animation and leaves the others', () => {
    let a = E.setAnimPart(null, 'enter', { type: 'pop', step: 0, delayMs: 100, durationMs: 400 })
    a = E.setAnimPart(a, 'exit', { type: 'fade', step: 2, delayMs: 0, durationMs: 300 })
    a = E.setAnimPart(a, 'emphasis', { type: 'pulse', step: 1, delayMs: 0, durationMs: 900, repeat: 0 })
    expect(isElementAnimation(a)).toBe(true)
    expect(E.animPart(a, 'enter')!.type).toBe('pop')
    a = E.setAnimPart(a, 'enter', null)
    expect([E.animPart(a, 'enter'), E.animPart(a, 'exit')!.type, E.animPart(a, 'emphasis')!.repeat]).toEqual([null, 'fade', 0])
    expect(E.setAnimPart(E.setAnimPart(a, 'exit', null), 'emphasis', null)).toBeNull()
  })
  it('a palette recolours the slide, and coming back gives the first colours again', () => {
    const s = DESIGNS.find((d) => d.id === 'worship-wave')!.make(ids()), base = { background: '#000000', format: DEFAULT_FORMAT }
    const there = E.recolourSlide(s, E.PALETTES[6], base)
    expect(there.background).not.toBe(s.background)
    expect(isBgColor(there.background!)).toBe(true)
    expect(there.elements.map((e) => e.text)).toEqual(s.elements.map((e) => e.text))
  })
  it('gradients as backgrounds are read back as they were', () => {
    const g = bgGradient({ type: 'gradient', from: '#112233', mid: '#445566', to: '#778899', angle: 45 })
    expect(isBgColor(g)).toBe(true)
    expect(parseBgGradient(g)).toMatchObject({ from: '#112233', mid: '#445566', to: '#778899', angle: 45 })
    for (const bad of ['linear-gradient(1deg,url(x),red)', 'red', 'url(javascript:1)', '#12345']) expect(isBgColor(bad), bad).toBe(false)
  })
})

describe('round 179: animations on every screen', () => {
  const D = { w: 1920, h: 1080 }
  it('an object waits hidden for its click, and is out of the way after leaving', () => {
    const a = E.setAnimPart(E.setAnimPart(null, 'enter', { type: 'fade', step: 1, delayMs: 0, durationMs: 300 }), 'exit', { type: 'fade', step: 2, delayMs: 0, durationMs: 300 })
    expect([0, 1, 2, 3].map((b) => timelineState(a, b, D, false).hidden)).toEqual([true, false, true, true])
  })
  it('a slide shown where nobody clicks (an announcement loop) shows everything', () => {
    const els = withoutClicks(E.ANIM_PRESETS.find((p) => p.id === 'clicks')!.make(DESIGNS[0].make(ids()).elements))
    expect(maxBuildStep(els)).toBe(0)
    expect(refused(els)).toEqual([])
  })
  it('the stream page brings in words at the same moments as the app', () => {
    const src = readFileSync('src/main/web/pages.ts', 'utf8'), at = src.indexOf('function pieceCss'), code = src.slice(at, src.indexOf('\nfunction wordsIn', at))
    const piece = new Function(`${code};return pieceCss`)() as (t: string, dur: number, delay: number, i: number, n: number) => string
    for (const type of ['typewriter', 'words', 'letters'] as const) for (const n of [1, 4, 23]) for (const i of [0, n >> 1, n - 1]) {
      const fx: MotionFx = { type: ({ typewriter: 'type-on', words: 'word-rise', letters: 'char-cascade' } as const)[type], speed: 'custom', durationMs: 1200, delayMs: 300, easing: 'smooth', loop: false }
      expect(piece(type, 1200, 300, i, n), `${type} ${i}/${n}`).toBe(motionCss(fx, 'in', i, n))
    }
  })
  it('the transparent browser source is clear all the way (the black of <html> covered the camera in OBS)', () => {
    const src = readFileSync('src/main/web/pages.ts', 'utf8')
    expect(src).toContain('html.transparent,body.transparent{background:transparent}')
    expect(src).toContain("document.documentElement.className=document.body.className='transparent'")
  })
})
