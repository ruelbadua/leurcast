import { describe, expect, it } from 'vitest'
import { MediaController } from '../src/main/mediaController'
import { videoOnAir } from '../src/shared/mediaReducer'
import { describeFollow, isAnimFollow, PATH_POINTS, timelineState, withoutFollow, ANIMATION_KEYFRAMES_CSS, type ElementAnimation } from '../src/shared/animation'
import { parseTiming, samplePath } from '../src/shared/pptx'
import { parseXml } from '../src/shared/xml'
import { readFileSync } from 'fs'
import type { MediaState } from '../src/shared/types'

const clip = { id: 7, kind: 'video' as const, title: 'Welcome' }

describe('Round 80: the first video of a service plays', () => {
  it('a new audience window does not pause the video that opened it; a reload still does', () => {
    const states: MediaState[] = []
    const m = new MediaController((s) => states.push(s))
    m.dispatch({ type: 'load', asset: clip, autoplay: true })
    expect(m.get().playing).toBe(true)
    expect(m.onAudienceReady(41).playing).toBe(true) // the window Go Live just opened
    expect(m.onAudienceReady(41).playing).toBe(false) // the same page loading again (a crash or Ctrl+R)
    m.dispatch({ type: 'play' })
    expect(m.onAudienceReady(42).playing).toBe(true) // a window opened again later
  })
  it('a video counts as on air, music does not', () => {
    const m = new MediaController(() => undefined)
    expect(videoOnAir(m.get())).toBe(false)
    m.dispatch({ type: 'load', asset: clip, autoplay: true })
    expect(videoOnAir(m.get())).toBe(true)
    m.dispatch({ type: 'load', asset: { id: 8, kind: 'audio', title: 'Hymn' }, autoplay: true })
    expect(videoOnAir(m.get())).toBe(false)
  })
  it('the operator’s on-air labels and End Live look at the video', () => {
    for (const f of ['TopBar', 'ControlBar', 'Workspace', 'ScriptureRail', 'Monitors']) expect(readFileSync(`src/renderer/src/operator/${f}.tsx`, 'utf8')).toMatch(/videoOnAir|isVideoOnAir/)
    expect(readFileSync('src/renderer/src/operator/liveActions.ts', 'utf8')).toContain('videoOnAir(useMedia.getState().playback)')
  })
})

describe('Round 80: curved motion paths', () => {
  it('a straight line is sampled evenly and needs no curve', () => {
    const s = samplePath('M 0 0 L 0.4 0 E')!
    expect(s.curved).toBe(false)
    expect(s.points).toHaveLength(PATH_POINTS * 2)
    expect(s.points.filter((_, i) => i % 2 === 0)).toEqual([5, 10, 15, 20, 25, 30, 35, 40])
  })
  it('a curve passes through its middle, not straight across', () => {
    // A half circle to the right and back: it ends where it started, but goes 50% across on the way.
    const s = samplePath('M 0 0 C 0.66 0 0.66 0.5 0 0.5 E')!
    expect(s.curved).toBe(true)
    const xs = s.points.filter((_, i) => i % 2 === 0)
    expect(Math.max(...xs)).toBeGreaterThan(45)
    expect(s.points.slice(-2)).toEqual([0, 50])
  })
  it('reads relative commands and gives up on a path with no length', () => {
    expect(samplePath('m 0 0 l 0.1 0.1 l 0.1 -0.1 e')!.points.slice(-2)).toEqual([20, 0])
    expect(samplePath('M 0 0 E')).toBeNull()
    expect(samplePath('')).toBeNull()
  })
  it('PowerPoint import keeps the curve and the editor’s check accepts it', () => {
    const tally = { unsupported: 0, extra: 0, approximated: 0 }
    const e = parseTiming(parseXml(deck(click(effect('2', 'path', '0', '<p:animMotion path="M 0 0 C 0.1 0.2 0.3 0.4 0.5 0.5 E"/>')))), tally)
    expect(e[0].follow.path).toHaveLength(PATH_POINTS * 2)
    expect(e[0].follow).toMatchObject({ dx: 50, dy: 50 })
    expect(isAnimFollow(e[0].follow)).toBe(true)
    expect(isAnimFollow({ ...e[0].follow, path: [1, 2, 3] })).toBe(false)
    expect(tally.approximated).toBe(0)
  })
  it('plays through the sampled points and stays at the end', () => {
    const a: ElementAnimation = { type: 'none', delayMs: 0, durationMs: 500, step: 0, then: [{ kind: 'move', type: 'move', step: 1, delayMs: 0, durationMs: 900, dx: 10, dy: 0, path: [2, 2, 4, 3, 6, 4, 8, 3, 10, 2, 10, 1, 10, 0.5, 10, 0] }] }
    const now = timelineState(a, 1, { w: 20, h: 10 })
    expect(now.animation).toContain('el-path 900ms')
    expect(now.vars).toMatchObject({ '--p0x': '0%', '--p1x': '10%', '--p3y': '40%', '--p8x': '50%' })
    expect(timelineState(a, 2, { w: 20, h: 10 }).translate).toBe('50% 0%')
    expect(ANIMATION_KEYFRAMES_CSS).toContain('@keyframes el-path')
    expect(readFileSync('src/renderer/src/index.css', 'utf8')).toMatch(/@keyframes el-path[\s\S]*@keyframes el-boldflash[\s\S]*@keyframes el-wave[\s\S]*@keyframes el-tint/)
  })
})

// A slide's click sequence the way PowerPoint saves it (as in the Round 78 tests).
const effect = (spid: string, cls: string, preset: string, inner = '') =>
  `<p:par><p:cTn id="9" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst><p:par><p:cTn id="10" presetID="${preset}" presetClass="${cls}" presetSubtype="0" fill="hold" nodeType="clickEffect"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>${inner}<p:set><p:cBhvr><p:cTn id="11" dur="600"/><p:tgtEl><p:spTgt spid="${spid}"/></p:tgtEl></p:cBhvr></p:set></p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par>`
const click = (...effects: string[]) => `<p:par><p:cTn id="5" fill="hold"><p:stCondLst><p:cond delay="indefinite"/></p:stCondLst><p:childTnLst>${effects.join('')}</p:childTnLst></p:cTn></p:par>`
const deck = (...clicks: string[]) =>
  `<p:sld xmlns:p="p" xmlns:a="a"><p:cSld><p:spTree><p:sp><p:nvSpPr><p:cNvPr id="2" name="Title"/></p:nvSpPr><p:spPr/></p:sp></p:spTree></p:cSld><p:timing><p:tnLst><p:par><p:cTn id="1" nodeType="tmRoot"><p:childTnLst><p:seq><p:cTn id="2" nodeType="mainSeq"><p:childTnLst>${clicks.join('')}</p:childTnLst></p:cTn></p:seq></p:childTnLst></p:cTn></p:par></p:tnLst></p:timing></p:sld>`

describe('Round 80: more emphasis effects', () => {
  it('reads colour changes, darken, lighten, grey, complementary, bold flash, underline and wave', () => {
    const tally = { unsupported: 0, extra: 0, approximated: 0 }
    const e = parseTiming(parseXml(deck(
      click(effect('2', 'emph', '3', '<p:animClr clrSpc="rgb"><p:cBhvr><p:cTn id="12" dur="500"/><p:tgtEl><p:spTgt spid="2"/></p:tgtEl></p:cBhvr><p:to><a:srgbClr val="FF0000"/></p:to></p:animClr>')),
      click(effect('2', 'emph', '24')), click(effect('2', 'emph', '30')), click(effect('2', 'emph', '25')), click(effect('2', 'emph', '21')),
      click(effect('2', 'emph', '10')), click(effect('2', 'emph', '18')), click(effect('2', 'emph', '34')),
      click(effect('2', 'emph', '1', '<p:animClr clrSpc="rgb"><p:to><a:schemeClr val="accent2"/></p:to></p:animClr>'))
    )), tally)
    expect(e.map((x) => x.follow.type)).toEqual(['color', 'darken', 'lighten', 'desaturate', 'complementary', 'boldflash', 'underline', 'wave', 'color'])
    expect(e[0].follow.color).toBe('#ff0000')
    expect(e[8].follow.color).toBeUndefined() // a theme colour cannot be read here
    expect(tally.approximated).toBe(1)
    expect(e.every((x) => isAnimFollow(x.follow))).toBe(true)
  })
  it('colours, filters and underline stay after their click; bold flash and wave leave nothing', () => {
    const f = (type: string, step: number, extra = {}) => ({ kind: 'emphasis' as const, type: type as never, step, delayMs: 0, durationMs: 500, ...extra })
    const a: ElementAnimation = { type: 'none', delayMs: 0, durationMs: 500, step: 0, then: [f('color', 1, { color: '#00ff00' }), f('darken', 2), f('underline', 3), f('boldflash', 4), f('wave', 5)] }
    const s = { w: 20, h: 10 }
    expect(timelineState(a, 0, s).color).toBeUndefined()
    expect(timelineState(a, 1, s).color).toBe('#00ff00')
    const dark = timelineState(a, 2, s)
    expect(dark).toMatchObject({ color: '#00ff00', filter: 'brightness(0.55)', vars: { '--f0': 'none', '--f1': 'brightness(0.55)' } })
    expect(dark.animation).toContain('el-tint')
    expect(timelineState(a, 3, s).underline).toBe(true)
    expect(timelineState(a, 4, s).animation).toContain('el-boldflash')
    const end = timelineState(a, 6, s)
    expect(end).toMatchObject({ color: '#00ff00', filter: 'brightness(0.55)', underline: true })
    expect(end.animation).toBeUndefined()
  })
})

describe('Round 80: the editor lists an object’s later effects', () => {
  const a: ElementAnimation = { type: 'fade', delayMs: 0, durationMs: 500, step: 1, then: [
    { kind: 'emphasis', type: 'spin', step: 2, delayMs: 0, durationMs: 500, turn: 90 },
    { kind: 'move', type: 'move', step: 3, delayMs: 0, durationMs: 500, dx: 40, dy: -10, path: Array(16).fill(1) },
    { kind: 'emphasis', type: 'color', step: 4, delayMs: 0, durationMs: 500, color: '#ff0000' },
    { kind: 'exit', type: 'fade', step: 5, delayMs: 0, durationMs: 500 }
  ] }
  it('describes each one in words', () => {
    expect(a.then!.map(describeFollow)).toEqual(['Spin 90°', 'Motion path (curved), 40% right, 10% up', 'Change colour to #ff0000', 'Goes out (fade)'])
  })
  it('removes one, and an object left with nothing has no animation', () => {
    expect(withoutFollow(a, 0)!.then!.map((f) => f.type)).toEqual(['move', 'color', 'fade'])
    const only: ElementAnimation = { type: 'none', delayMs: 0, durationMs: 500, step: 0, then: [a.then![0]] }
    expect(withoutFollow(only, 0)).toBeNull()
    expect(withoutFollow({ ...a, then: [a.then![0]] }, 0)).toEqual({ type: 'fade', delayMs: 0, durationMs: 500, step: 1 })
  })
  it('the presentation editor shows the list with a remove button for each', () => {
    const src = readFileSync('src/renderer/src/operator/PresentationViews.tsx', 'utf8')
    expect(src).toContain('data-effects-list')
    expect(src).toContain('withoutFollow(el.animation!, i)')
  })
})
