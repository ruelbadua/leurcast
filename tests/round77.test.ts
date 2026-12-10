import { describe, expect, it } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import { unzipSync, zipSync } from 'fflate'
import { applyReport, HEAVY_DROP_RATE, initialMedia, parseMediaReport } from '../src/shared/mediaReducer'
import { timeLeftText, videoCopyStill } from '../src/shared/mediaFollow'
import { buildLayerDeck, layerPage, matte, pagesOf, parseRaw, stillPage, unitsOf } from '../src/shared/pptxLayers'
import { layeredDeckInput, parseLayeredSlides, parsePptxOptions, slideFrame } from '../src/shared/importSlides'
import { parsePresentationInput } from '../src/shared/validate'
import { unzipDeck } from '../src/main/pptxImport'
import type { MediaState } from '../src/shared/types'

const playing: MediaState = { ...initialMedia, asset: { assetId: 1, kind: 'video', name: 'clip.mp4' } as never, playing: true, status: 'playing' }
const report = (dropRate?: number) => ({ positionMs: 5000, durationMs: 40000, status: 'playing' as const, error: null, ...(dropRate === undefined ? {} : { dropRate }) })

describe('Round 77: video that cannot keep up', () => {
  it('a computer that drops many frames twice in a row is marked heavy, once', () => {
    const one = applyReport(playing, report(0.4))
    expect(one.heavy).toBeFalsy()
    const two = applyReport(one, report(0.4))
    expect(two.heavy).toBe(true)
    expect(applyReport(two, report(0)).heavy).toBe(true) // stays until the next video
    expect(applyReport(applyReport(playing, report(0.1)), report(HEAVY_DROP_RATE - 0.01)).heavy).toBeFalsy()
  })
  it('the report may carry the share of dropped frames, between 0 and 1', () => {
    expect(parseMediaReport(report(0.3))?.dropRate).toBe(0.3)
    expect(parseMediaReport(report(1.5))).toBeNull()
    expect(parseMediaReport(report())?.dropRate).toBeUndefined()
  })
  it('the stage and Live monitor show a still picture when asked, or when the video is heavy on Auto', () => {
    expect(videoCopyStill('still', null)).toBe(true)
    expect(videoCopyStill('always', { heavy: true })).toBe(false)
    expect(videoCopyStill('auto', { heavy: true })).toBe(true)
    expect(videoCopyStill(undefined, { heavy: false })).toBe(false)
    expect(timeLeftText(30_000, 95_000)).toBe('1:05 left')
  })
  it('the operator screen no longer plays extra full copies of the live video', () => {
    const mon = readFileSync('src/renderer/src/operator/Monitors.tsx', 'utf8')
    expect(mon).toMatch(/VideoStill/)
    expect(mon).toMatch(/followStep/)
    const stage = readFileSync('src/renderer/src/stage/StageView.tsx', 'utf8')
    expect(stage).toMatch(/videoCopyStill\(/)
    const aud = readFileSync('src/renderer/src/audience/Audience.tsx', 'utf8')
    expect(aud).toMatch(/getVideoPlaybackQuality/)
  })
})

const FIXTURE = join(__dirname, 'fixtures', 'animated.pptx')
const files = () => unzipDeck(new Uint8Array(readFileSync(FIXTURE)))
const dec = new TextDecoder()

describe('Round 77: an exact PowerPoint copy that still builds on click', () => {
  it('finds the animated objects of each slide in stacking order, bullets one by one', () => {
    const f = files()
    const one = unitsOf(dec.decode(f.get('ppt/slides/slide1.xml')!))
    expect(one.units.map((u) => [u.id, u.para])).toEqual([['3', [0, 0]], ['3', [1, 1]], ['3', [2, 2]], ['4', null], ['5', null]])
    expect(one.units.map((u) => u.anim.step)).toEqual([1, 2, 3, 4, 5])
    expect(one.units[3].anim.type).toBe('zoom')
    expect(unitsOf(dec.decode(f.get('ppt/slides/slide2.xml')!)).units).toEqual([])
    expect(unitsOf(dec.decode(f.get('ppt/slides/slide3.xml')!)).units[0].anim.exit).toBe(true)
  })
  it('the still page leaves out what animates and hides animated bullets in place', () => {
    const xml = dec.decode(files().get('ppt/slides/slide1.xml')!)
    const { units } = unitsOf(xml)
    const still = stillPage(xml, units)
    parseRaw(still)
    expect(still).not.toMatch(/<p:cNvPr id="4"/)
    expect(still).not.toMatch(/<p:cNvPr id="5"/)
    expect(still).toMatch(/<p:cNvPr id="3"/) // the text box stays, its words made clear
    expect(still.match(/<a:alpha val="0"\/>/g)?.length).toBe(3)
    expect(still).not.toMatch(/<p:timing/)
  })
  it('a layer page holds one object alone on black or white, without the master', () => {
    const xml = dec.decode(files().get('ppt/slides/slide1.xml')!)
    const { units } = unitsOf(xml)
    const star = layerPage(xml, units[3], 'black')
    parseRaw(star)
    expect(star).toMatch(/showMasterSp="0"/)
    expect(star).toMatch(/<a:srgbClr val="000000"\/><\/a:solidFill><a:effectLst\/><\/p:bgPr>/)
    expect(star).toMatch(/<p:cNvPr id="4"/)
    expect(star).not.toMatch(/<p:cNvPr id="[235]"/)
    const second = layerPage(xml, units[1], 'white')
    expect(second).toMatch(/val="FFFFFF"/)
    expect(second).toMatch(/<p:cNvPr id="3"/)
    expect(second.match(/<a:alpha val="0"\/>/g)?.length).toBe(2) // the other two bullets
    expect(second).toMatch(/<a:noFill\/><a:ln><a:noFill\/><\/a:ln><a:effectLst\/>/) // the box itself is not drawn
  })
  it('builds a whole deck of pages that LibreOffice or PowerPoint can open', () => {
    const r = buildLayerDeck(files())!
    expect(r.plan.slides.map((s) => s.units.length)).toEqual([5, 0, 1])
    expect(r.plan.pages).toBe(15)
    expect(pagesOf(r.plan)).toBe(15)
    expect(r.plan.aspect).toBeCloseTo(16 / 9, 2)
    const pres = dec.decode(r.files.get('ppt/presentation.xml')!)
    expect(pres.match(/<p:sldId /g)?.length).toBe(15)
    const types = dec.decode(r.files.get('[Content_Types].xml')!)
    expect(types.match(/presentationml\.slide\+xml/g)?.length).toBe(15)
    expect([...r.files.keys()].some((k) => k.startsWith('ppt/notesSlides/'))).toBe(false)
    expect(dec.decode(r.files.get('ppt/slides/_rels/slide2.xml.rels')!)).toMatch(/slideLayout/)
    // It zips and unzips cleanly.
    const again = unzipSync(zipSync(Object.fromEntries(r.files), { level: 0 }))
    expect(Object.keys(again).length).toBe(r.files.size)
  })
  it('a deck without animations is drawn as before', () => {
    const f = files()
    for (const k of ['ppt/slides/slide1.xml', 'ppt/slides/slide3.xml']) f.set(k, new TextEncoder().encode(dec.decode(f.get(k)!).replace(/<p:timing>[\s\S]*<\/p:timing>/, '')))
    expect(buildLayerDeck(f)).toBeNull()
  })
  it('works out a see-through picture from the black and white pages', () => {
    // 3×1 pixels: nothing, half-see-through red, solid blue.
    const black = new Uint8ClampedArray([0, 0, 0, 255, 128, 0, 0, 255, 0, 0, 255, 255])
    const white = new Uint8ClampedArray([255, 255, 255, 255, 255, 127, 127, 255, 0, 0, 255, 255])
    const box = matte(black, white, 3, 1)
    expect(box).toEqual({ x: 1, y: 0, w: 2, h: 1 })
    expect([...black.slice(0, 4)]).toEqual([0, 0, 0, 0])
    expect(black[3 + 4]).toBeGreaterThan(120); expect(black[3 + 4]).toBeLessThan(135)
    expect(black[4]).toBeGreaterThan(250)
    expect([...black.slice(8)]).toEqual([0, 0, 255, 255])
    expect(matte(new Uint8ClampedArray([0, 0, 0, 255]), new Uint8ClampedArray([255, 255, 255, 255]), 1, 1)).toBeNull()
  })
  it('the screen’s pictures become slides with animated pictures on the still one', () => {
    const units = [2, 0]
    const drawn = parseLayeredSlides({ slides: [{ still: 10, layers: [{ unit: 1, assetId: 12, x: 50, y: 10, w: 20, h: 30 }, { unit: 0, assetId: 11, x: 5, y: 5, w: 40, h: 10 }] }, { still: 13, layers: [] }] }, units)!
    expect(drawn).not.toBeNull()
    const anims = [[{ type: 'fade' as const, delayMs: 0, durationMs: 500, step: 1 }, { type: 'zoom' as const, delayMs: 0, durationMs: 500, step: 2 }], []]
    let n = 0
    const input = layeredDeckInput('Deck', [{ name: 'A', notes: 'n' }, { name: 'B', notes: '' }], drawn, anims, 16 / 9, 16 / 9, parsePptxOptions({}), () => `id${n++}`)
    const ok = parsePresentationInput(input)
    expect(ok.ok).toBe(true)
    const s0 = input.slides[0]
    expect(s0.media).toMatchObject({ assetId: 10 })
    expect(s0.elements.map((e) => [e.assetId, e.animation?.step])).toEqual([[11, 1], [12, 2]])
    expect(s0.elements[1]).toMatchObject({ x: 50, y: 10, w: 20, h: 30, crop: { l: 0, t: 0, r: 0, b: 0 } })
    expect(input.slides[1].elements).toEqual([])
    // Bad answers from the screen are refused.
    expect(parseLayeredSlides({ slides: [{ still: 10, layers: [{ unit: 5, assetId: 1, x: 0, y: 0, w: 1, h: 1 }] }] }, units)).toBeNull()
    expect(parseLayeredSlides({ slides: [{ still: -1, layers: [] }] }, units)).toBeNull()
    expect(parseLayeredSlides([1, 2], units)).toBeNull()
  })
  it('a 4:3 deck on a 16:9 screen keeps its objects inside the slide’s own frame', () => {
    expect(slideFrame(16 / 9, 16 / 9)).toEqual({ x: 0, y: 0, w: 100, h: 100 })
    const f = slideFrame(4 / 3, 16 / 9)
    expect(f.w).toBeCloseTo(75); expect(f.x).toBeCloseTo(12.5); expect(f.h).toBe(100)
  })
  it('the import dialog offers it and the main process draws the layer deck', () => {
    const dlg = readFileSync('src/renderer/src/operator/ImportSlides.tsx', 'utf8')
    expect(dlg).toMatch(/data-pptx-builds/)
    expect(dlg).toMatch(/renderLayeredPdf/)
    const ipc = readFileSync('src/main/ipc.ts', 'utf8')
    expect(ipc).toMatch(/buildLayerDeck\(files\)/)
    expect(ipc).toMatch(/renderPdfWithPowerPoint/)
    expect(readFileSync('src/main/slideRender.ts', 'utf8')).toMatch(/\$p\.SaveAs\(\$Out, 32\)/)
  })
})

describe('Round 77: the phone may pick a shorter announcement time', () => {
  it('a shorter time is kept, a longer or odd one becomes the operator’s', async () => {
    const { phoneAskedSeconds } = await import('../src/shared/remote')
    expect(phoneAskedSeconds(10, { quickSeconds: 30 })).toBe(10)
    expect(phoneAskedSeconds(60, { quickSeconds: 30 })).toBe(30)
    expect(phoneAskedSeconds(7, { quickSeconds: 30 })).toBe(30)
    expect(phoneAskedSeconds('5', { quickSeconds: 30 })).toBe(30)
    expect(phoneAskedSeconds(5, undefined)).toBe(5)
  })
  it('the phone page offers the times up to the operator’s and the server uses phoneAskedSeconds', () => {
    const page = readFileSync('src/main/web/pages.ts', 'utf8')
    expect(page).toMatch(/data-phone-quick-time/)
    expect(page).toMatch(/if\(n>max\)return/)
    expect(readFileSync('src/main/webServer.ts', 'utf8')).toMatch(/q\.seconds = phoneAskedSeconds\(q\.seconds, net\)/)
  })
})
