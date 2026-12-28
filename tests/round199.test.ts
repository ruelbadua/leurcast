import { describe, expect, it, vi } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { ACCENT_THEMES, APPEARANCES, accentInk, contrast, styleVars, type RGB } from '../src/shared/appearance'
import { HELP_TOPICS } from '../src/shared/help'
import { isCut } from '../src/renderer/src/operator/autoTitle'
import { rowOverflows } from '../src/renderer/src/operator/useFit'

const read = (p: string): string => readFileSync(p, 'utf8')
const files = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(d, e.name)) : /\.tsx?$/.test(e.name) ? [join(d, e.name)] : []))
const ui = files('src/renderer/src')
const rgb = (s: string): RGB => s.split(' ').map(Number) as RGB
const mix = (a: RGB, b: RGB, t: number): RGB => a.map((v, i) => v + (b[i] - v) * t) as RGB

describe('round 199: words that can be read', () => {
  it('the accent as words is readable on cards and on its own soft tint, in every style and accent', () => {
    for (const a of APPEARANCES) for (const t of ACCENT_THEMES) {
      const look = { appearance: a.id, accentTheme: t.id, accentColor: '#19c98a' }, ink = accentInk(look), acc = rgb(styleVars(look)['--accent-rgb'])
      for (const on of [a.panel, a.raised, mix(a.panel, acc, 0.15), mix(a.raised, acc, 0.15)]) expect(contrast(ink, on), `${a.id}/${t.id}`).toBeGreaterThanOrEqual(4.4)
    }
  })
  it('white words on the red buttons are readable in every style', () => {
    for (const a of APPEARANCES) expect(contrast([255, 255, 255], rgb(styleVars({ appearance: a.id, accentTheme: ACCENT_THEMES[0].id, accentColor: '#19c98a' })['--c-live-fill'])), a.id).toBeGreaterThanOrEqual(4.5)
  })
  it('no part of the window uses a colour that does not exist, or a size name that is really a colour', () => {
    const bad: string[] = []
    for (const f of ui) for (const m of read(f).matchAll(/(?<![\w-])(?:text|bg|border|ring)-accent(?![\w-])|(?<!bg-ink )(?<![\w-])text-base(?![\w-])/g)) bad.push(`${f}: ${m[0]}`)
    expect(bad).toEqual([])
  })
  it('white words on the phone remote are not on the pale green or red', () => {
    const p = read('src/main/web/pages.ts')
    expect(p).not.toContain('#1f9d55')
    expect(p).not.toMatch(/#e5484d;color:#fff|color:#fff;background:#e5484d/)
    expect(contrast([255, 255, 255], [0x1a, 0x7f, 0x45])).toBeGreaterThanOrEqual(4.5)
    expect(contrast([255, 255, 255], [0xd1, 0x34, 0x38])).toBeGreaterThanOrEqual(4.5)
  })
})

describe('round 199: long names and narrow windows', () => {
  it('knows a cut-off name from one that fits', () => {
    const box = (sw: number, cw: number, sh = 10, ch = 10) => ({ scrollWidth: sw, clientWidth: cw, scrollHeight: sh, clientHeight: ch })
    expect(isCut(box(300, 100), { overflowX: 'hidden', textOverflow: 'ellipsis' })).toBe(true)
    expect(isCut(box(100, 100), { overflowX: 'hidden', textOverflow: 'ellipsis' })).toBe(false)
    expect(isCut(box(300, 100), { overflowX: 'auto', textOverflow: 'clip' })).toBe(false)
    expect(isCut(box(100, 100, 60, 30), { overflowX: 'hidden', textOverflow: 'clip', webkitLineClamp: '2' })).toBe(true)
  })
  it('a bar that runs off the left edge in Arabic does not fit either', () => {
    const bar = (direction: string, left: number, right: number): HTMLElement => {
      const child = { getBoundingClientRect: () => ({ left, right }), css: { position: 'static' } }
      return { getBoundingClientRect: () => ({ left: 0, right: 500, width: 500 }), offsetWidth: 500, children: [child], css: { direction, paddingLeft: '10px', paddingRight: '10px' } } as unknown as HTMLElement
    }
    vi.stubGlobal('getComputedStyle', (e: { css: unknown }) => e.css)
    try {
      expect(rowOverflows(bar('rtl', -120, 490))).toBe(true)
      expect(rowOverflows(bar('rtl', 10, 490))).toBe(false)
      expect(rowOverflows(bar('ltr', 10, 520))).toBe(true)
      expect(rowOverflows(bar('ltr', 10, 490))).toBe(false)
    } finally { vi.unstubAllGlobals() }
  })
  it('the desk keeps its header buttons whole on a tablet', () => {
    const d = read('src/main/web/deskPage.ts')
    expect(d).toContain('.bar>button{flex:none;white-space:nowrap}')
    expect(d).toContain('.bar>button>span{display:none}')
  })
})

it('round 199: help starts with the first service, not with the old name', () => {
  expect(HELP_TOPICS[0].id).toBe('first-service')
  expect(HELP_TOPICS.findIndex((t) => t.id === 'renamed')).toBeGreaterThan(100)
})
