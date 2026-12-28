import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { makeElementDraw } from '../src/shared/elementDraw'
import { DEFAULT_FORMAT, effectCss, TEXT_EFFECTS } from '../src/shared/format'
import { deleteSlides, duplicateSlides, splitInHalf } from '../src/shared/songOps'
import { needsRehearsal, resumeStep, TUTORIAL_CHECKS, TUTORIAL_PARTS, tutorialOf, TUTORIALS } from '../src/shared/tutorials'
import type { SlideElement, SongSection, SongSlide, TextFormat } from '../src/shared/types'

const sl = (id: string, body = id, alt?: string): SongSlide => ({ id, body, background: null, media: null, format: null, ...(alt ? { alt } : {}) }) as SongSlide
const song = (): SongSection[] => [
  { id: 'v', kind: 'verse', label: 'Verse 1', slides: [sl('a'), sl('b'), sl('c')] },
  { id: 'r', kind: 'chorus', label: 'Chorus', slides: [sl('d')] }
] as SongSection[]
const ids = (s: SongSection[]): string => s.map((x) => `${x.id}:${x.slides.map((y) => y.id).join('')}`).join(' ')
let n = 0
const newId = (): string => String(++n)

describe('Round 221: several song slides at once', () => {
  it('copies stay in their section, after its last picked slide, in order', () => {
    n = 0
    const r = duplicateSlides(song(), ['d', 'c', 'a'], newId)
    expect(ids(r.sections)).toBe('v:abc12 r:d3')
    expect(r.added).toEqual(['1', '2', '3'])
    expect(r.sections[0].slides.map((x) => x.body)).toEqual(['a', 'b', 'c', 'a', 'c'])
    expect(duplicateSlides(song(), ['nope'], newId).added).toEqual([])
  })
  it('deletes them all, and a section that is left empty', () => {
    expect(ids(deleteSlides(song(), ['a', 'c']))).toBe('v:b r:d')
    expect(ids(deleteSlides(song(), ['d', 'b']))).toBe('v:ac')
    expect(deleteSlides(song(), ['a', 'b', 'c', 'd'])).toEqual([])
  })
})

describe('Round 221: a long slide becomes two', () => {
  const half = (body: string, alt?: string): SongSlide[] | undefined => splitInHalf([{ id: 'v', kind: 'verse', label: 'V', slides: [sl('x', body, alt)] } as SongSection], 'x', newId)?.[0].slides
  it('in the middle, or at an empty line near it', () => {
    expect(half('1\n2\n3\n4\n5')!.map((x) => x.body)).toEqual(['1\n2\n3', '4\n5'])
    expect(half('1\n2\n\n3\n4\n5')!.map((x) => x.body)).toEqual(['1\n2', '3\n4\n5'])
    expect(half('1')).toBeUndefined()
  })
  it('cuts a second language at the same line, or leaves it with the first half', () => {
    expect(half('1\n2', 'a\nb')!.map((x) => x.alt)).toEqual(['a', 'b'])
    expect(half('1\n2\n3\n4', 'a\nb')!.map((x) => x.alt)).toEqual(['a\nb', undefined])
  })
})

describe('Round 221: tutorials', () => {
  it('go on where they were left, with Rehearsal on', () => {
    const t = tutorialOf('emergency')!, on = t.steps.findIndex((s) => s.done?.t === 'check' && s.done.id === 'rehearsal-on')
    expect(resumeStep(t, on + 3, true)).toBe(on + 3)
    expect(resumeStep(t, on + 3, false)).toBe(on)
    expect(resumeStep(t, 99, true)).toBe(t.steps.length - 1)
    for (const x of TUTORIALS) for (let i = 0; i < x.steps.length; i++) expect(needsRehearsal(x, resumeStep(x, i, false)), `${x.id} ${i}`).toBe(false)
  })
  it('the new ones never ask to go online or to press Go Live', () => {
    for (const id of ['design-slide', 'recording', 'camera', 'stream-ready', 'obs']) {
      const t = tutorialOf(id)!
      expect(t, id).toBeTruthy()
      expect(t.steps.some((s) => s.point === 'go-live' || (s.done?.t === 'check' && s.done.id === 'live-on')), id).toBe(false)
    }
  })
  it('every page button that a tutorial points at is one of the app', () => {
    const bar = readFileSync('src/renderer/src/operator/ModuleBar.tsx', 'utf8'), ids = JSON.stringify(TUTORIAL_PARTS).match(/data-module=\\"([a-z]+)/g)!.map((x) => x.replace(/^.*"/, ''))
    expect(ids.length).toBeGreaterThan(5)
    for (const id of ids) expect(bar, id).toContain(`id: '${id}'`)
  })
  it('the guide for writers has every check and every part', () => {
    const readme = readFileSync('src/guide/README.md', 'utf8')
    for (const [id, what] of Object.entries(TUTORIAL_CHECKS)) expect(readme).toContain(`| \`${id}\` | ${what} |`)
    for (const id of Object.keys(TUTORIAL_PARTS)) expect(readme, id).toContain(`\`${id}\``)
  })
})

describe('Round 221: text effects on curved words', () => {
  const ED = makeElementDraw(), e = { kind: 'text', text: 'Grace', x: 0, y: 0, w: 50, h: 50, fx: { curve: 60 } } as unknown as SlideElement
  const draw = (f: Partial<TextFormat>, runs = [{ text: 'Grace & peace' }]): string => { const x = { ...DEFAULT_FORMAT, ...f }; return ED.curvedSvg(e, x, runs, 800, 400, 1080, 'u', x.effect ? effectCss(x).textShadow : undefined) }
  const texts = (s: string): number => s.split('<text ').length - 1
  it('a hard shadow is the words again, moved and in one colour; a soft one is a shadow', () => {
    expect(texts(draw({}))).toBe(1)
    expect(texts(draw({ effect: 'block', effectColor: '#112233' }))).toBe(7)
    expect(draw({ effect: 'block', effectColor: '#112233' })).toContain('fill="#112233"')
    expect(texts(draw({ effect: 'cast' }))).toBe(17)
    expect(texts(draw({ effect: 'press' }))).toBe(3)
    const glow = draw({ effect: 'glow', effectColor: '#112233' })
    expect(texts(glow)).toBe(1); expect(glow).toContain('data-soft="0 0 .2em #112233, 0 0 .5em #112233')
    expect(texts(draw({ effect: 'block' }, [{ text: 'x', color: '#ff0000' }] as never).split('</text>').slice(0, 6).join(''))).toBe(6)
    expect(draw({ effect: 'block' }, [{ text: 'x', color: '#ff0000' }] as never).split('#ff0000')).toHaveLength(2) // only the words themselves
  })
  it('the web page sets a soft shadow by script: its security rules block style="" in markup', () => {
    const pages = readFileSync('src/main/web/pages.ts', 'utf8')
    expect(draw({ effect: 'glow' })).toContain(' data-soft="')
    expect(pages).toContain('soft.style.textShadow=')
  })
  it('every effect but Background box and None changes how curved words look', () => {
    const plain = draw({})
    for (const x of TEXT_EFFECTS) if (x !== 'none' && x !== 'background') expect(draw({ effect: x }), x).not.toBe(plain)
  })
})
