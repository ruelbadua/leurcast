import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  ANIMATION_KEYFRAMES_CSS, DEFAULT_TRANSITION_MS, EFFECT_NAMES, ELEMENT_ANIMATIONS, EMPHASIS_TYPES, EXIT_ANIMATIONS, isTransitionType, REPEATABLE, TEXT_ENTRANCES, timelineState, transitionAnimations, TRANSITIONS
} from '../src/shared/animation'
import { isLineStyle, LINE_LOOKS, SHAPES } from '../src/shared/design'
import { BACKGROUNDS, COMBOS, DESIGN_CATEGORIES, DESIGNS, FRAME_SHAPES } from '../src/shared/designLibrary'
import { MORE_COMBOS, MORE_DESIGNS } from '../src/shared/designsMore'
import { elementDraw, makeElementDraw } from '../src/shared/elementDraw'
import { DEFAULT_FORMAT, EFFECT_USES_COLOR, effectCss, isBgColor, TEXT_EFFECT_NAMES, TEXT_EFFECTS } from '../src/shared/format'
import * as E from '../src/shared/slideEdit'
import { ICON_GROUPS, ICONS } from '../src/shared/slideIcons'
import type { PresSlide, SlideElement } from '../src/shared/types'
import { isElement } from '../src/shared/validate'

const ids = (): (() => string) => { let n = 0; return () => `e${++n}` }
const unique = (l: string[]): void => { expect(l.filter((x, i) => l.indexOf(x) !== i)).toEqual([]) }
const read = (p: string): string => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8')
const base = { background: '#000000', format: DEFAULT_FORMAT }

describe('round 193: designs and blocks', () => {
  it('has names of its own for everything, and the new kinds of design', () => {
    for (const l of [DESIGNS, COMBOS, SHAPES, E.PALETTES, E.FONT_PAIRS, E.LOOKS, E.ANIM_PRESETS, E.MOVE_SHAPES]) unique(l.map((x) => x.id))
    unique(DESIGNS.map((d) => d.name)); unique(COMBOS.map((c) => c.name)); unique(SHAPES.map((s) => s.label)); unique(BACKGROUNDS.map((b) => b.name)); unique([...FRAME_SHAPES])
    for (const c of DESIGN_CATEGORIES) expect(MORE_DESIGNS.filter((d) => d.category === c.id).length, c.label).toBeGreaterThan(1)
    expect(BACKGROUNDS.every((b) => isBgColor(b.value))).toBe(true)
  })
  it('keeps words inside the slide and uses icons that exist', () => {
    const els = [...MORE_DESIGNS, ...MORE_COMBOS].flatMap((d) => { const m = d.make(ids()); return (Array.isArray(m) ? m : (m as PresSlide).elements).map((e) => [d.id, e] as const) })
    expect(els.filter(([, e]) => e.kind === 'text' && (e.x < 0 || e.y < 0 || e.x + e.w > 100.01 || e.y + e.h > 100.01)).map(([d, e]) => `${d}: ${e.text}`)).toEqual([])
    expect(els.filter(([, e]) => e.shape === 'icon' && !(e.icon! in ICONS)).map(([d, e]) => `${d}: ${e.icon}`)).toEqual([])
    expect(els.filter(([, e]) => !isElement(structuredClone(e))).map(([d]) => d)).toEqual([])
  })
  it('puts an empty picture in front of the panel it covers', () => {
    for (const d of MORE_DESIGNS) {
      const l = d.make(ids()).elements
      l.forEach((e, i) => { if (e.kind === 'image') expect(l.slice(i + 1).some((o) => o.kind === 'shape' && o.x < e.x + e.w && o.x + o.w > e.x && o.y < e.y + e.h && o.y + o.h > e.y && d.id !== 'welcome-photo'), d.id).toBe(false) })
    }
  })
})

describe('round 193: shapes, lines and icons', () => {
  it('draws every shape inside its box, at any proportion', () => {
    for (const s of SHAPES) {
      if (['rect', 'rounded', 'ellipse'].includes(s.id)) continue
      for (const [w, h] of [[300, 300], [1900, 90], [40, 900]]) {
        const d = elementDraw.shapePath(s.id, w, h)
        expect(d, s.id).toMatch(/^M/); expect(d, s.id).not.toMatch(/NaN|Infinity|undefined/)
      }
      // Without curves every number pair is a point.
      const d = elementDraw.shapePath(s.id, 200, 100)
      if (!/[AQC]/.test(d)) { const n = d.match(/-?[\d.]+/g)!.map(Number); n.forEach((v, i) => { expect(v, `${s.id} ${v}`).toBeGreaterThanOrEqual(-1.5); expect(v, `${s.id} ${v}`).toBeLessThanOrEqual((i % 2 ? 100 : 200) + 1.5) }) }
    }
  })
  it('draws the same from its source text, as the stream page carries it', () => {
    const copy = new Function(`return (${makeElementDraw.toString()})()`)() as typeof elementDraw
    for (const s of SHAPES) expect(copy.shapePath(s.id, 320, 180)).toBe(elementDraw.shapePath(s.id, 320, 180))
  })
  it('has lines in every look', () => {
    const svg = LINE_LOOKS.map((dash) => { const line = { w: 6, dash, start: 'none' as const, end: 'arrow' as const }; expect(isLineStyle(line)).toBe(true); return elementDraw.overlaySvg({ ...E.newShape('l', 'line'), line }, 400, 40, 1, ICONS, 'u') })
    expect(new Set(svg).size).toBe(LINE_LOOKS.length)
    expect(svg.join()).not.toMatch(/NaN|style=/)
    expect(isLineStyle({ w: 6, dash: 'other', start: 'none', end: 'none' })).toBe(false)
  })
  it('puts every icon in a group that is shown', () => {
    for (const [k, [g, svg]] of Object.entries(ICONS)) { expect(ICON_GROUPS as readonly string[], k).toContain(g); expect(svg, k).toMatch(/^<(path|circle|rect|line|ellipse|polyline|polygon) /); expect(svg, k).not.toMatch(/style=|<script|on\w+=/) }
  })
})

describe('round 193: styles', () => {
  it('the new colours can be read', () => {
    for (const p of E.PALETTES.slice(12)) for (const g of [p.bg, p.bg2]) { expect(E.contrast(p.text, g), `${p.id} words`).toBeGreaterThan(4.5); expect(E.contrast(p.accent, g), `${p.id} accent`).toBeGreaterThan(3); expect(E.contrast(p.soft, g), `${p.id} soft`).toBeGreaterThan(3) }
  })
  it('keeps words on cards and labels readable in every palette and look', () => {
    const bad: string[] = []
    const check = (name: string, els: SlideElement[]): void => els.forEach((e, i) => {
      if (e.kind !== 'text') return
      const x = e.x + e.w / 2, y = e.y + e.h / 2
      const u = els.slice(0, i).reverse().find((o) => o.kind === 'shape' && o.shape !== 'line' && o.shape !== 'icon' && o.fill?.type === 'solid' && (o.fx?.opacity ?? 100) >= 60 && x > o.x && x < o.x + o.w && y > o.y && y < o.y + o.h)
      if (u?.fill?.type === 'solid' && E.contrast(e.format!.color!, u.fill.color) < 2.9) bad.push(`${name}: ${e.text} ${e.format!.color} on ${u.fill.color}`)
    })
    for (const d of DESIGNS) { for (const p of E.PALETTES) check(`${d.id} in ${p.id}`, E.recolourSlide(d.make(ids()), p, base).elements); for (const l of E.LOOKS) check(`${d.id} as ${l.id}`, E.applyLook(d.make(ids()), l, base).elements) }
    expect(bad).toEqual([])
  })
  it('a look uses colours and fonts that exist, and looks can be tried one after another', () => {
    for (const l of E.LOOKS) { expect(E.PALETTES.some((p) => p.id === l.palette), l.id).toBe(true); expect(E.FONT_PAIRS.some((f) => f.id === l.fonts), l.id).toBe(true) }
    const s = DESIGNS.find((d) => d.id === 'sermon-frame')!.make(ids()), by = (id: string) => E.LOOKS.find((l) => l.id === id)!
    const youth = E.applyLook(s, by('youth'), base), plain = E.applyLook(youth, by('sunday'), base)
    const head = (x: PresSlide) => x.elements.find((e) => e.text.startsWith('Grace'))!.format!
    expect(head(youth)).toMatchObject({ effect: 'glow', fontFamily: 'Arial Black' }); expect(head(plain)).toMatchObject({ effect: 'none', fontFamily: 'Segoe UI' }); expect(head(plain).effectColor).toBeUndefined()
    for (const x of [youth, plain]) { expect(x.elements.map((e) => [e.x, e.y, e.w, e.h, e.text])).toEqual(s.elements.map((e) => [e.x, e.y, e.w, e.h, e.text])); expect(x.elements.every((e) => isElement(structuredClone(e)))).toBe(true) }
  })
  it('letter effects look the same on the stream page', () => {
    const src = read('main/web/pages.ts'), line = src.split('\n').find((l) => l.startsWith('function fx(f){'))!
    const page = new Function('hex', `${line};return fx`)((h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(',')) as (f: object) => string
    const tidy = (v: string): string => v.replace(/\s*,\s*/g, ',').replace(/(^|[^\d])0\./g, '$1.')
    for (const effect of ['glow', 'block', 'cast', 'sticker', 'press'] as const) {
      expect(TEXT_EFFECTS).toContain(effect); expect(TEXT_EFFECT_NAMES[effect]).toBeTruthy(); expect(typeof EFFECT_USES_COLOR[effect]).toBe('boolean')
      const app = effectCss({ ...DEFAULT_FORMAT, effect, effectColor: '#112233' }), css = Object.fromEntries(page({ color: '#ffffff', effect, effectColor: '#112233' }).split(';').filter(Boolean).map((d) => [d.slice(0, d.indexOf(':')), d.slice(d.indexOf(':') + 1)]))
      expect(tidy(css['text-shadow'])).toBe(tidy(app.textShadow))
      if (app.WebkitTextStroke) expect(tidy(css['-webkit-text-stroke'])).toBe(tidy(app.WebkitTextStroke))
    }
  })
})

describe('round 193: animations', () => {
  const keys = new Map([...ANIMATION_KEYFRAMES_CSS.matchAll(/@keyframes ([\w-]+) (.*)/g)].map((m) => [m[1], m[2]]))
  it('every effect and transition has its keyframes, the same in the app and on the stream page', () => {
    for (const t of ELEMENT_ANIMATIONS) if (t.type !== 'none' && !t.type.startsWith('fly-') && !TEXT_ENTRANCES.includes(t.type)) expect(keys.has(`el-${t.type}`), t.type).toBe(true)
    for (const t of REPEATABLE) expect(keys.has(`el-${t}`), t).toBe(true)
    for (const t of TRANSITIONS) { const a = transitionAnimations(t.type, 500); for (const v of [a.in, a.out, a.words]) if (v) expect(keys.has(v.split(' ')[0]), v).toBe(true); expect(isTransitionType(t.type)).toBe(true); expect(DEFAULT_TRANSITION_MS[t.type]).toBeGreaterThanOrEqual(0) }
    const app = read('renderer/src/index.css'), at = ANIMATION_KEYFRAMES_CSS.indexOf('@keyframes backin')
    expect(at).toBeGreaterThan(0); expect(app).toContain(ANIMATION_KEYFRAMES_CSS.slice(at).trim())
  })
  it('a repeating effect ends where it began', () => {
    for (const t of ['heartbeat', 'breathe', 'hop', 'tada', 'sway', 'nudge']) expect(keys.get(`el-${t}`), t).toMatch(/0%.*100%/)
    const st = timelineState({ type: 'none', delayMs: 0, durationMs: 500, then: [{ kind: 'emphasis', type: 'turn', step: 0, delayMs: 0, durationMs: 4000, repeat: 0 }] }, 0, { w: 20, h: 20 })
    expect(st.animation).toContain('el-turn 4000ms'); expect(st.animation).toContain('infinite')
  })
  it('every effect can be chosen in the Animate panel, and has a name', () => {
    const panel = read('renderer/src/operator/design/AnimatePanel.tsx')
    for (const t of ELEMENT_ANIMATIONS) if (t.type !== 'none' && !/^(slide|fly|wipe)-/.test(t.type)) expect(panel, t.type).toContain(`'${t.type}'`)
    for (const t of REPEATABLE) { expect(panel, t).toContain(`'${t}'`); expect(EFFECT_NAMES[t]).toBeTruthy(); expect(EMPHASIS_TYPES).toContain(t) }
    for (const t of EXIT_ANIMATIONS) expect(ELEMENT_ANIMATIONS.some((x) => x.type === t.type), t.type).toBe(true)
  })
  it('reads every path back with the settings it was made with', () => {
    for (const { id } of E.MOVE_SHAPES) for (const angle of [0, 45, 90, 200, 315]) for (const far of [12, 40, 90]) expect(E.readMove(E.movePath({ shape: id, angle, far })), `${id} ${angle} ${far}`).toMatchObject({ shape: id, angle, far })
    for (const id of E.CLOSED_MOVES) expect(E.movePath({ shape: id, angle: 30, far: 40 })).toMatchObject({ dx: 0, dy: 0 })
  })
  it('one-press sets make slides that can be saved, and nothing large floats for ever', () => {
    for (const p of E.ANIM_PRESETS) for (const d of DESIGNS) { const els = p.make(d.make(ids()).elements); expect(els.filter((e) => !isElement(structuredClone(e))).length, `${p.id} ${d.id}`).toBe(0) }
    const alive = E.ANIM_PRESETS.find((p) => p.id === 'alive')!.make(DESIGNS.flatMap((d) => d.make(ids()).elements))
    expect(alive.some((e) => e.animation?.then?.some((f) => f.repeat === 0))).toBe(true)
    expect(alive.filter((e) => e.w > 60 && e.animation?.then).length).toBe(0)
  })
})
