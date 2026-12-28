import { describe, expect, it } from 'vitest'
import { readFileSync } from 'fs'
import { MediaController } from '../src/main/mediaController'
import { itemShowsVideo, resumeAfterCrash } from '../src/shared/mediaReducer'
import { arcPoints, emphasisFromBehaviour, parseTiming, samplePath } from '../src/shared/pptx'
import { parseXml } from '../src/shared/xml'

const clip = { id: 7, kind: 'video' as const, title: 'Trailer' }
const src = (f: string) => readFileSync(f, 'utf8')

describe('Round 81: a video item goes live and keeps playing', () => {
  it('Go Live on a video item always starts it; the autoplay setting is only for the Media library', () => {
    const store = src('src/renderer/src/operator/store.ts')
    expect(store).toContain("window.api.media.command({ type: 'load', asset: slide.action.asset, autoplay: true })")
    expect(store).not.toContain('autoplay: get().settings.videoAutoplay')
    expect(src('src/renderer/src/operator/mediaStore.ts')).toContain('settings.videoAutoplay')
    expect(src('src/renderer/src/operator/SettingsDialog.tsx')).toContain('Start a video or sound when I pick it in the Media library')
  })
  it('a crash of the audience page carries on from where the video was; Ctrl+R still pauses', () => {
    const m = new MediaController(() => undefined, () => 1000)
    m.dispatch({ type: 'load', asset: clip, autoplay: true })
    m.onAudienceReady(5)
    m.report({ positionMs: 42000, durationMs: 120000, status: 'playing', error: null })
    const token = m.get().seek!.token
    m.markCrash()
    const after = m.onAudienceReady(5)
    expect(after).toMatchObject({ playing: true, status: 'loading', seek: { ms: 42000, token: token + 1 } })
    m.report({ positionMs: 50000, durationMs: 120000, status: 'playing', error: null })
    const paused = m.onAudienceReady(5) // a reload nobody announced (Ctrl+R) still pauses
    expect(paused.playing).toBe(false)
    expect(paused.seek).toEqual({ ms: 50000, token: token + 2 }) // ...where the video was, not at an older jump
  })
  it('a crash while paused or finished stays paused', () => {
    const m = new MediaController(() => undefined)
    m.dispatch({ type: 'load', asset: clip, autoplay: false })
    expect(resumeAfterCrash(m.get()).playing).toBe(false)
    expect(resumeAfterCrash({ ...m.get(), playing: true, status: 'ended' }).playing).toBe(false)
  })
  it('the window manager tells the media controller about a crash before reloading', () => {
    const w = src('src/main/windows.ts')
    expect(w.indexOf('this.onAudienceCrash?.()')).toBeGreaterThan(0)
    expect(w.indexOf('this.onAudienceCrash?.()')).toBeLessThan(w.indexOf('win.reload() // audience re-pulls'))
    expect(src('src/main/index.ts')).toContain('windows.onAudienceCrash = () => media.markCrash()')
  })
  it('the playing video’s service item shows LIVE, not "last"', () => {
    expect(itemShowsVideo({ type: 'media', refId: 7 }, 7)).toBe(true)
    expect(itemShowsVideo({ type: 'media', refId: 8 }, 7)).toBe(false)
    expect(itemShowsVideo({ type: 'song', refId: 7 }, 7)).toBe(false)
    expect(itemShowsVideo({ type: 'media', refId: 7 }, null)).toBe(false)
    expect(src('src/renderer/src/operator/PlaylistBody.tsx')).toMatch(/itemLive\(it, live\.current\?\.id, videoAssetId\)\) return <span[^>]*>\{long\}<span[^>]*>LIVE/) // Round 84: through itemLive
  })
  it('the main screen ignores events from a video that already left, and retries a refused play', () => {
    const a = src('src/renderer/src/audience/Audience.tsx')
    expect(a).toContain('e.currentTarget === ref.current')
    for (const h of ['onPlaying', 'onPause', 'onEnded', 'onError']) expect(a).toMatch(new RegExp(`${h}: \\(e: SyntheticEvent<HTMLMediaElement>\\) => \\{[^}]*mine\\(e\\)`))
    expect(a).toContain('if (++stuck >= 2)')
    expect(a).toContain('WATCH_OPEN_SECONDS')
  })
})

describe('Round 81: arcs in motion paths', () => {
  it('a half circle passes through its top and ends exactly at its end', () => {
    const p = arcPoints(0, 0, 0.5, 0.5, 0, false, true, 1, 0)
    expect(p[p.length - 1]).toEqual([1, 0])
    const mid = p[7]
    expect(mid[0]).toBeCloseTo(0.5, 5)
    expect(Math.abs(mid[1])).toBeCloseTo(0.5, 5)
  })
  it('radii too small are scaled up; zero radii are a straight line', () => {
    const p = arcPoints(0, 0, 0.1, 0.1, 0, false, true, 1, 0)
    expect(Math.abs(p[7][1])).toBeCloseTo(0.5, 5)
    expect(arcPoints(0, 0, 0, 0.3, 0, false, true, 1, 0)).toEqual([[1, 0]])
  })
  it('a path with an arc is curved and sampled along the arc', () => {
    const s = samplePath('M 0 0 A 0.2 0.2 0 0 1 0.4 0 E')!
    expect(s.curved).toBe(true)
    expect(s.points[s.points.length - 2]).toBeCloseTo(40, 3)
    expect(Math.max(...s.points.filter((_, i) => i % 2 === 1).map(Math.abs))).toBeGreaterThan(15)
  })
})

const effect = (preset: string, inner: string) =>
  `<p:par><p:cTn id="5" fill="hold"><p:stCondLst><p:cond delay="indefinite"/></p:stCondLst><p:childTnLst><p:par><p:cTn id="9" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst><p:par><p:cTn id="10" presetID="${preset}" presetClass="emph" presetSubtype="0" fill="hold" nodeType="clickEffect"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>${inner}<p:set><p:cBhvr><p:cTn id="11" dur="600"/><p:tgtEl><p:spTgt spid="2"/></p:tgtEl></p:cBhvr></p:set></p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par>`
const deck = (...clicks: string[]) =>
  `<p:sld xmlns:p="p" xmlns:a="a"><p:cSld><p:spTree><p:sp><p:nvSpPr><p:cNvPr id="2" name="Title"/></p:nvSpPr><p:spPr/></p:sp></p:spTree></p:cSld><p:timing><p:tnLst><p:par><p:cTn id="1" nodeType="tmRoot"><p:childTnLst><p:seq><p:cTn id="2" nodeType="mainSeq"><p:childTnLst>${clicks.join('')}</p:childTnLst></p:cTn></p:seq></p:childTnLst></p:cTn></p:par></p:tnLst></p:timing></p:sld>`

describe('Round 81: theme colours and effects read from what they do', () => {
  it('a colour change to a theme colour uses the deck’s theme, with its darker change', () => {
    const tally = { unsupported: 0, extra: 0, approximated: 0 }
    const xml = deck(effect('1', '<p:animClr clrSpc="rgb"><p:to><a:schemeClr val="accent2"/></p:to></p:animClr>'), effect('1', '<p:animClr clrSpc="rgb"><p:to><a:schemeClr val="accent1"><a:lumMod val="50000"/></a:schemeClr></p:to></p:animClr>'))
    const e = parseTiming(parseXml(xml), tally, { accent2: '#ed7d31', accent1: '#4472c4' })
    expect(e[0].follow.color).toBe('#ed7d31')
    expect(e[1].follow.color).toMatch(/^#[0-9a-f]{6}$/)
    expect(e[1].follow.color).not.toBe('#4472c4')
    expect(tally.approximated).toBe(0)
  })
  it('an unknown preset number is read from its steps', () => {
    const tally = { unsupported: 0, extra: 0, approximated: 0 }
    const attr = (a: string) => `<p:set><p:cBhvr><p:cTn id="12" dur="500"/><p:tgtEl><p:spTgt spid="2"/></p:tgtEl><p:attrNameLst><p:attrName>${a}</p:attrName></p:attrNameLst></p:cBhvr><p:to><p:strVal val="x"/></p:to></p:set>`
    const xml = deck(effect('97', attr('style.fontWeight')), effect('98', attr('style.textDecorationUnderline')), effect('99', '<p:animRot by="5400000"/>'), effect('96', attr('style.fontFamily')))
    const e = parseTiming(parseXml(xml), tally)
    expect(e.map((x) => x.follow.type)).toEqual(['boldflash', 'underline', 'spin', 'font']) // Round 84: a font change is read too
    expect(tally.approximated).toBe(0)
    expect(emphasisFromBehaviour(parseXml('<p:par><p:animScale/></p:par>'))).toBe('grow')
  })
})
