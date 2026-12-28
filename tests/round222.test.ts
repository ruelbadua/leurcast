import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { computeView, initialLive, reduceLive } from '../src/shared/liveReducer'
import { canHalve, deletePresSlides, duplicatePresSlides, halvePresSlide, halves } from '../src/shared/presSlides'
import type { PresSlide, Slide, SlideElement } from '../src/shared/types'
import { parseCommand } from '../src/shared/validate'
import { holdScript } from '../src/shared/webControl'
import { WebTurner } from '../src/main/webTurn'

let n = 0
const id = (): string => `n${++n}`
const box = (eid: string, text: string, o: Partial<SlideElement> = {}): SlideElement => ({ id: eid, kind: 'text', x: 5, y: 5, w: 90, h: 90, text, assetId: null, fit: 'cover', format: null, ...o } as SlideElement)
const slide = (sid: string, elements: SlideElement[] = [], o: Partial<PresSlide> = {}): PresSlide => ({ id: sid, name: sid, background: null, media: null, elements, playback: null, notes: '', ...o })
const ids = (s: PresSlide[]): string => s.map((x) => x.id).join(' ')

describe('Pick several in presentations', () => {
  const five = ['a', 'b', 'c', 'd', 'e'].map((x) => slide(x, [box(`${x}1`, x)], x === 'b' ? { hotkey: 'F5' } : {}))
  it('duplicates the picked slides in their order, after the last one, with new ids and no second hotkey', () => {
    const r = duplicatePresSlides(five, ['d', 'b'], id)
    expect(r.slides.map((s) => s.name)).toEqual(['a', 'b', 'c', 'd', 'b (copy)', 'd (copy)', 'e'])
    expect(r.added).toEqual([r.slides[4].id, r.slides[5].id])
    expect(r.slides[4].hotkey).toBeUndefined()
    expect(r.slides[1].hotkey).toBe('F5')
    const all = r.slides.flatMap((s) => [s.id, ...s.elements.map((e) => e.id)])
    expect(new Set(all).size).toBe(all.length)
    expect(duplicatePresSlides(five, ['x'], id).slides).toBe(five)
  })
  it('deletes them and opens the slide that follows', () => {
    expect(deletePresSlides(five, ['b', 'c'], 'b')).toMatchObject({ open: 'd' })
    expect(ids(deletePresSlides(five, ['b', 'c'], 'b').slides)).toBe('a d e')
    expect(deletePresSlides(five, ['d', 'e'], 'e').open).toBe('c')
    expect(deletePresSlides(five, ['b'], 'e').open).toBe('e')
    expect(deletePresSlides(five, ['a', 'b', 'c', 'd', 'e'], 'a')).toEqual({ slides: [], open: null })
  })
})

describe('Make two slides in presentations', () => {
  it('cuts at an empty line, between lines, after a sentence, or between words', () => {
    expect(halves('one\ntwo\n\nthree\nfour')).toEqual(['one\ntwo', 'three\nfour'])
    expect(halves('one\ntwo\nthree\nfour')).toEqual(['one\ntwo', 'three\nfour'])
    expect(halves('The first sentence here. The second one is here.')).toEqual(['The first sentence here.', 'The second one is here.'])
    expect(halves('six small words without any stop')).toEqual(['six small words', 'without any stop'])
    expect(halves('Word')).toBeNull()
    expect(halves('  ')).toBeNull()
    expect(halves('Title\nand a very long line that goes on and on and on and on and on until it ends')![0]).toContain('very long')
  })
  it('keeps bold and color on both sides of the cut, and every word', () => {
    expect(halves('<b>one\ntwo</b>')).toEqual(['<b>one</b>', '<b>two</b>'])
    const [a, b] = halves('<color #ff0000>red words</color> and <i>more words</i>')!
    expect(`${a} ${b}`.replace(/<[^>]*>/g, '')).toBe('red words and more words')
  })
  const long = box('t', 'one\ntwo\nthree\nfour'), pic = box('p', '', { kind: 'image', assetId: 3 as never, groupId: 'g', animation: { type: 'fade', delayMs: 0, durationMs: 400 } as never })
  it('shares the long box over both slides and copies the rest', () => {
    const s = slide('s', [pic, box('h', 'Title', { groupId: 'g' }), long], { hotkey: 'F2', notes: 'Say this', group: 'Sermon' })
    const r = halvePresSlide([slide('a'), s, slide('z')], 's', ['t'], id)!
    expect(r.slides.map((x) => x.id)).toEqual(['a', 's', r.added, 'z'])
    const [, one, two] = r.slides
    expect(one.elements.map((e) => e.text)).toEqual(['', 'Title', 'one\ntwo'])
    expect(two.elements.map((e) => e.text)).toEqual(['', 'Title', 'three\nfour'])
    expect(two).toMatchObject({ notes: 'Say this', group: 'Sermon', name: 's (2)' })
    expect(two.hotkey).toBeUndefined()
    expect(two.elements[0].animation).toBeNull() // it stands there already
    expect(two.elements[0].groupId).toBe(two.elements[1].groupId)
    expect(two.elements[0].groupId).not.toBe('g')
    expect(two.elements.some((e) => s.elements.some((x) => x.id === e.id))).toBe(false)
  })
  it('goes on counting in a numbered list', () => {
    const r = halvePresSlide([slide('s', [box('t', 'a\nb\nc\nd', { format: { list: 'number' } as never })])], 's', ['t'], id)!
    expect(r.slides[0].elements[0]).toMatchObject({ text: 'a\nb', format: { list: 'number' } })
    expect(r.slides[1].elements[0]).toMatchObject({ text: '3.\u00a0c\n4.\u00a0d', format: { list: 'none' } })
  })
  it('leaves slides with click animations, a playing file or one word alone', () => {
    const click = slide('s', [{ ...long, animation: { type: 'fade', delayMs: 0, durationMs: 400, step: 1 } as never }])
    expect(canHalve(click)).toBe(false)
    expect(halvePresSlide([click], 's', ['t'], id)).toBeNull()
    expect(halvePresSlide([slide('s', [long], { playback: { id: 1, kind: 'video', title: 'v' } as never })], 's', ['t'], id)).toBeNull()
    expect(halvePresSlide([slide('s', [box('t', 'Word')])], 's', ['t'], id)).toBeNull()
  })
})

describe('Previous into a web presentation', () => {
  const s = (sid: string): Slide => ({ id: sid, text: sid, background: '#000000' })
  it('says that the operator went back, until anything else goes live', () => {
    const back = reduceLive(initialLive, { type: 'goLive', slide: s('a'), back: true })
    expect(back.back).toBe(true)
    expect(reduceLive(back, { type: 'black' }).back).toBe(true) // the same slide is still live
    expect(reduceLive(back, { type: 'goLive', slide: s('b') }).back).toBeUndefined()
    expect(reduceLive(back, { type: 'clearAll' }).back).toBeUndefined()
    expect(computeView(back)).toEqual(computeView(reduceLive(initialLive, { type: 'goLive', slide: s('a') })))
  })
  it('is checked where the command comes in', () => {
    expect(parseCommand({ type: 'goLive', slide: s('a'), back: true })).toEqual({ type: 'goLive', slide: s('a'), back: true })
    expect(parseCommand({ type: 'goLive', slide: s('a'), back: false, cut: true })).toEqual({ type: 'goLive', slide: s('a'), cut: true })
    expect(parseCommand({ type: 'goLive', slide: s('a'), back: 1 })).toBeNull()
  })
  it('knows the last page again, so Next goes on at once', async () => {
    const w = {} as never, still = new Uint8Array(64)
    const t = new WebTurner(() => [w], async () => ({ ok: true }), { look: async () => ({ sig: 'x', at: null, loading: false }), picture: async () => still })
    ;(t as unknown as { memory: unknown }).memory = { turned: true, counter: false, sigMoves: true, doubt: null }
    t.leave('a'); t.reset()
    t.resume('b')
    expect((await t.turn(1)).result).toBe('maybe')
    t.reset(); t.resume('a')
    expect((await t.turn(1)).result).toBe('end')
  })
  it('stops what plays in the page while it is out of sight, and lets it go on after', () => {
    const el = (paused: boolean) => ({ paused, isConnected: true, pause() { this.paused = true }, play() { this.paused = false; return Promise.resolve() } })
    const a = el(false), b = el(true), late = el(false), on: Record<string, (e: unknown) => void> = {}
    const win = {}, doc = { querySelectorAll: () => [a, b], addEventListener: (k: string, f: never) => { on[k] = f }, removeEventListener: (k: string) => { delete on[k] } }
    const run = (x: boolean): void => { new Function('window', 'document', `return ${holdScript(x)}`)(win, doc) }
    run(true)
    expect([a.paused, b.paused]).toEqual([true, true])
    on.play({ target: late })
    expect(late.paused).toBe(true)
    run(false)
    expect([a.paused, b.paused, late.paused]).toEqual([false, true, false])
    expect(on.play).toBeUndefined()
  })
  it('only the audience windows keep a page, and the kept one never gets keys', () => {
    const src = (p: string): string => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8')
    expect(src('renderer/src/audience/Audience.tsx')).toContain('KeepWebContext.Provider')
    for (const f of ['renderer/src/stage/StageWindow.tsx', 'renderer/src/audience/ExtraOutput.tsx', 'renderer/src/operator/Monitors.tsx']) expect(src(f)).not.toContain('KeepWebContext')
    expect(src('renderer/src/components/keptWeb.tsx')).toContain("f.removeAttribute('data-shepherd-web')")
  })
})
