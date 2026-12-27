/** Round 190: extra outputs, the stage that switches by itself, larger compared Bibles, text slides in the designer, Find lyrics without ads. */
import { describe, expect, it } from 'vitest'
import { designTextSlide, addItem, createPlaylist, getPlaylist } from '../src/main/playlistRepo'
import { getPresentation, listPresentations } from '../src/main/presentationRepo'
import { adCss, isAdRequest } from '../src/shared/adRules'
import { COMPARE_AREA, fitVersions } from '../src/shared/compareFit'
import { extraFrames, extraIdOf, extraRoute, isExtraOutputs, newExtraOutput, pixelBounds, placeExtras, wallsLast, type ExtraOutput } from '../src/shared/extraOutputs'
import { DEFAULT_FORMAT } from '../src/shared/format'
import { FEATURES } from '../src/shared/license'
import { searchUrl } from '../src/shared/lyricsSearch'
import { AUTO_LAYOUT, buildStageSong, DEFAULT_STAGE_AUTO, isStageAuto, stageAutoOn, stageLayoutNow } from '../src/shared/stageAuto'
import { blankElement } from '../src/shared/slideEdit'
import type { OutputFrame } from '../src/shared/types'
import { DEFAULT_SETTINGS, validateSetting } from '../src/shared/validate'
import { testDb } from './helpers'

const frame = (p: Partial<OutputFrame> = {}): OutputFrame => ({ text: 'First line here\nSecond line here', background: '#102030', format: DEFAULT_FORMAT, media: null, elements: null, black: false, test: false, build: 0, transition: null, ...p }) as OutputFrame
const wall = (p: Partial<ExtraOutput> = {}): ExtraOutput => ({ ...newExtraOutput('w1', 1), ...p })

describe('extra outputs: which display', () => {
  const D = [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }], used = [{ id: 2, name: 'the audience screen' }, { id: null, name: 'the stage display' }]
  const e = (id: string, displayId: number | null = null, p: { placement?: 'fit' | 'pixels'; windowed?: boolean; now?: number } = {}) => ({ id, displayId, placement: 'fit' as const, windowed: false, ...p })
  it('never covers the main display or a screen in use, and never shares', () => {
    const r = placeExtras(D, 1, used, [e('a'), e('b'), e('c'), e('d', 1), e('x', 2)])
    expect(r.a).toMatchObject({ displayId: 3, fullscreen: true }); expect(r.b).toMatchObject({ displayId: 4, fullscreen: true })
    expect(r.c).toMatchObject({ displayId: 1, fullscreen: false }); expect(r.c.warning).toMatch(/No display is free/)
    expect(r.d.fullscreen).toBe(false); expect(r.x.warning).toMatch(/the audience screen/)
  })
  it('lets a chosen display win over an automatic one, and keeps an automatic one where it is', () => {
    const r = placeExtras(D, 1, used, [e('a'), e('b', 3)])
    expect(r.b.displayId).toBe(3); expect(r.a.displayId).toBe(4)
    expect(placeExtras(D, 1, [], [e('a', null, { now: 4 })]).a.displayId).toBe(4)
  })
  it('puts several walls on one LED processor by exact pixels', () => {
    const r = placeExtras(D, 1, used, [e('a', 3, { placement: 'pixels' }), e('b', 3, { placement: 'pixels' }), e('c', 3)])
    expect([r.a, r.b].every((x) => x.displayId === 3 && x.fullscreen)).toBe(true); expect(r.c.fullscreen).toBe(false)
    expect(pixelBounds({ bounds: { x: 1920, y: 0 }, scaleFactor: 1.25 }, { width: 500, height: 1000, offsetX: 250, offsetY: 0 })).toEqual({ x: 2120, y: 0, width: 400, height: 800 })
  })
  it('leaves the display of a wall to the wall while another one is free', () => { expect(wallsLast(D, [{ displayId: 2 }]).map((d) => d.id)).toEqual([1, 3, 4, 2]); expect(wallsLast(D, [{ displayId: null }])).toEqual(D) })
  it('says so when the display is unplugged', () => expect(placeExtras([{ id: 1 }], 1, [], [e('a', 9)]).a).toMatchObject({ fullscreen: false, warning: expect.stringMatching(/not connected/) }))
})

describe('extra outputs: what they show', () => {
  it('lays the words out again inside the screen, at the chosen place', () => {
    for (const [w, h] of [[512, 1024], [384, 1152], [3840, 1080], [1920, 1080]]) for (const place of ['top-left', 'middle-center', 'bottom-right'] as const) {
      const { main, inset } = extraFrames(frame(), wall({ width: w, height: h, place, textSize: 250 }))
      expect(inset).toBeNull(); const b = main.elements![0]
      expect(b.x).toBeGreaterThanOrEqual(0); expect(b.y).toBeGreaterThanOrEqual(0); expect(b.x + b.w).toBeLessThanOrEqual(100.01); expect(b.y + b.h).toBeLessThanOrEqual(100.01)
      expect(b.format!.vAlign).toBe(place.split('-')[0])
    }
    const y = (p: ExtraOutput['place']): number => extraFrames(frame(), wall({ place: p })).main.elements![0].y
    expect(y('top-left')).toBeLessThan(y('middle-left')); expect(y('middle-left')).toBeLessThan(y('bottom-left'))
  })
  it('shows a designed slide whole, without its camera (a web page is a picture there since round 195)', () => {
    const at = { x: 0, y: 0, w: 50, h: 50 }, els = [blankElement('t', 'text', at), blankElement('s', 'shape', at), blankElement('c', 'camera', at), blankElement('u', 'web', at)]
    els[0].text = 'Hello'
    expect(extraFrames(frame({ elements: els }), wall()).inset!.elements!.map((e) => e.id)).toEqual(['t', 's', 'u'])
    expect(extraFrames(frame({ elements: els }), wall({ show: 'words' })).main.elements!.map((e) => e.text)).toEqual(['Hello'])
  })
  it('has its own background, shows none of the words when asked, and goes black with the rest', () => {
    const own = wall({ background: 'own', show: 'background', own: { ...wall().own, kind: 'gradient', color: '#112233', color2: '#445566', angle: 90 } })
    const { main } = extraFrames(frame(), own)
    expect(main.background).toBe('linear-gradient(90deg, #112233, #445566)'); expect(main.elements).toEqual([]); expect(main.text).toBe('')
    expect(extraFrames(frame({ black: true }), wall()).main).toMatchObject({ black: true, elements: [] })
  })
  it('is a checked setting, up to four, and a Pro feature', () => {
    expect(DEFAULT_SETTINGS.extraOutputs).toEqual([]); expect(isExtraOutputs([wall()])).toBe(true)
    expect(validateSetting('extraOutputs', [wall(), wall()]).ok).toBe(false); expect(validateSetting('extraOutputs', [wall({ width: 0 })]).ok).toBe(false)
    expect(validateSetting('extraOutputs', [1, 2, 3, 4, 5].map((n) => wall({ id: `w${n}` }))).ok).toBe(false)
    expect(extraIdOf(extraRoute('w1'))).toBe('w1'); expect(extraIdOf('output2')).toBeNull(); expect(FEATURES.extraOutputs.tier).toBe('pro')
  })
})

describe('the stage that switches by itself', () => {
  it('follows what is live until a layout is chosen by hand', () => {
    const s = { stageLayoutId: DEFAULT_STAGE_AUTO.other, stageAuto: DEFAULT_STAGE_AUTO }
    expect(stageAutoOn(s)).toBe(true); expect(stageLayoutNow(s, 'slides')).toBe('builtin:framed-notes'); expect(stageLayoutNow(s, 'song')).toBe('builtin:lyrics-next')
    expect(stageLayoutNow({ stageLayoutId: 'builtin:chords', stageAuto: DEFAULT_STAGE_AUTO }, 'slides')).toBe('builtin:chords')
    expect(stageLayoutNow({ stageLayoutId: 'builtin:chords', stageAuto: { ...DEFAULT_STAGE_AUTO, on: true, powerpoint: 'mine' } }, 'powerpoint')).toBe('mine')
    expect(isStageAuto({ ...DEFAULT_STAGE_AUTO, song: 5 })).toBe(false); expect(AUTO_LAYOUT).toBe('auto')
  })
  it('gives the whole song with the live slide marked', () => {
    const song = buildStageSong([{ text: 'a one\na two', label: 'Verse 1' }, { text: 'a three', label: 'Verse 1' }, { text: 'c one', label: 'Chorus' }] as never, 1)!
    expect(song.parts.map((p) => p.label)).toEqual(['Verse 1', 'Chorus']); expect([song.part, song.slide]).toEqual([0, 1])
  })
})

describe('compared Bible versions', () => {
  const V = ['In the beginning God created the heaven and the earth. And the earth was without form, and void; and darkness was upon the face of the deep.', 'En el principio creó Dios los cielos y la tierra. Y la tierra estaba desordenada y vacía.', 'Au commencement, Dieu créa les cieux et la terre.']
  it('keeps every version inside the screen, one size, and shorter words larger', () => {
    for (const layout of ['side', 'stacked'] as const) for (const n of [2, 3]) {
      const f = fitVersions(V.slice(0, n), COMPARE_AREA, layout, DEFAULT_FORMAT)
      expect(f.boxes).toHaveLength(n)
      for (const b of f.boxes) { expect(b.x + b.w).toBeLessThanOrEqual(100); expect(b.y + b.h).toBeLessThanOrEqual(100) }
      expect(f.need.every((h, i) => h <= f.boxes[i].h + 0.01)).toBe(true)
      expect(fitVersions(V.slice(0, n).map(() => 'In the beginning'), COMPARE_AREA, layout, DEFAULT_FORMAT).scale).toBeGreaterThan(f.scale)
    }
  })
})

describe('a text slide of a playlist in the slide designer', () => {
  it('becomes a designed slide in the same place, with its words', () => {
    const db = testDb(), p = createPlaylist(db, { name: 'S', eventName: '', serviceDate: null, isTemplate: false })
    addItem(db, p.id, { type: 'slide', title: 'Welcome', text: 'Welcome\nto church', background: '#123456' })
    addItem(db, p.id, { type: 'slide', title: 'After', text: 'After', background: '#123456' })
    const item = getPlaylist(db, p.id)!.items[0], r = designTextSlide(db, p.id, item.id), after = getPlaylist(db, p.id)!.items
    expect(after[0]).toMatchObject({ id: item.id, type: 'presentation', refId: r.presentationId }); expect(after).toHaveLength(2)
    const pres = getPresentation(db, r.presentationId)!
    expect(pres.title).toBe('Welcome'); expect(pres.slides[0].elements![0].text).toContain('to church')
    expect(() => designTextSlide(db, p.id, item.id)).toThrow(/Only text slides/)
    expect(listPresentations(db, { query: '', templates: false, trashed: false } as never).filter((x) => x.title === 'Welcome')).toHaveLength(1)
  })
})

describe('Find lyrics', () => {
  it('leaves out requests to advertising networks, and nothing else', () => {
    for (const u of ['https://pagead2.googlesyndication.com/a.js', 'https://doubleclick.net/x', 'https://a.b.criteo.com/']) expect(isAdRequest(u)).toBe(true)
    for (const u of ['https://www.google.com/search?q=x', 'https://notdoubleclick.net/', 'https://hymns.example/doubleclick.net', 'https://ajax.googleapis.com/j.js', 'nonsense']) expect(isAdRequest(u)).toBe(false)
  })
  it('hides what each search engine marks as advertising', () => {
    expect(adCss('https://www.google.com/search?q=x')).toContain('#tads'); expect(adCss('https://www.bing.com/search')).toContain('li.b_ad'); expect(adCss('https://hymns.example/')).not.toContain('#tads')
    expect(searchUrl('duckduckgo', 'grace', true)).toBe('https://duckduckgo.com/?q=grace%20lyrics&k1=-1'); expect(searchUrl('google', 'grace', true)).toBe(searchUrl('google', 'grace'))
  })
})
