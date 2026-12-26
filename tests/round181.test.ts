import { readFileSync } from 'node:fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { cleanLyrics, hasHeadings, isWebPage, loadProblem, markSections, searchUrl, titleFrom } from '../src/shared/lyricsSearch'
import { parseLyrics } from '../src/shared/lyrics'
import { roleOfPage } from '../src/shared/processBreakdown'
import { blankElement, MOVE_SHAPES, movePath, onlyEffect, readMove, withTrial, type AnimPart } from '../src/shared/slideEdit'

const file = (p: string): string => readFileSync(join(__dirname, '../src', p), 'utf8')

describe('round 181: looking for lyrics on the web', () => {
  it('searches by title, artist or a few words, and only adds “lyrics” when it is not there', () => {
    expect(searchUrl('google', ' Amazing   Grace ')).toBe('https://www.google.com/search?q=Amazing%20Grace%20lyrics')
    expect(searchUrl('google', 'Amazing Grace lyrics')).toBe('https://www.google.com/search?q=Amazing%20Grace%20lyrics')
    expect(searchUrl('bing', 'a&b=c #1')).toBe('https://www.bing.com/search?q=a%26b%3Dc%20%231%20lyrics')
    expect(searchUrl('duckduckgo', '   ')).toBeNull()
  })
  it('opens web pages only', () => {
    expect(isWebPage('https://hymns.example/x')).toBe(true)
    for (const u of ['file:///etc/passwd', 'javascript:alert(1)', 'mailto:a@b.example', 'media://x', 'https://user:pw@x.example', 'nonsense']) expect(isWebPage(u)).toBe(false)
  })
  it('says why a page did not load, and nothing when it was only left for another', () => {
    expect(loadProblem(-3, 'ERR_ABORTED', 'https://a.example')).toBeNull()
    expect(loadProblem(-106, '', 'https://a.example')).toMatchObject({ offline: true })
    expect(loadProblem(-118, '', 'https://www.a.example/x')).toEqual({ offline: false, text: 'a.example took too long to answer.' })
    expect(loadProblem(-202, '', 'https://a.example')?.text).toContain('certificate')
    expect(loadProblem(-999, 'ERR_X', 'https://a.example')?.text).toContain('ERR_X')
  })
  it('keeps lines and gaps, turns headings into sections, and finds the writer', () => {
    const c = cleanLyrics('[Verse 1: Choir]\r\nAmazing grace!\u00a0How sweet\r\nThat saved\r\n\r\n\r\n\r\n(Chorus)\r\nPraise God\r\nYou might also like\r\n12Embed\r\nSongwriters: John Newton / Someone Else\r\n')
    expect(c).toEqual({ text: '[Verse 1]\nAmazing grace! How sweet\nThat saved\n\n[Chorus]\nPraise God', author: 'John Newton, Someone Else', copyright: '', ccli: '' })
    expect(parseLyrics(c.text, 4).map((s) => s.label)).toEqual(['Verse 1', 'Chorus'])
  })
  it('does not take ordinary lines away or for headings', () => {
    const song = 'Written on my heart today\nBridge over troubled water\nVerse by verse I sing\n(oh, how sweet)\nLast line here'
    expect(cleanLyrics(song).text).toBe(song)
  })
  it('marks the part that comes back as the chorus, only when there are no headings yet', () => {
    expect(markSections('One\n\nPraise!\n\nTwo\n\npraise')).toBe('[Verse 1]\nOne\n\n[Chorus]\nPraise!\n\n[Verse 2]\nTwo\n\n[Chorus]\npraise')
    expect(markSections('One\n\nTwo')).toBe('[Verse 1]\nOne\n\n[Verse 2]\nTwo')
    expect(markSections('[Chorus]\nOne')).toBe('[Chorus]\nOne'); expect(hasHeadings('One\nTwo')).toBe(false)
  })
  it('starts the title from what was searched for', () => {
    expect(titleFrom('amazing grace song lyrics')).toBe('Amazing Grace'); expect(titleFrom('“How Great” lyrics')).toBe('How Great')
  })
  it('keeps the web page apart from LeurCast and from the screens', () => {
    const src = file('main/lyricsBrowser.ts')
    for (const need of ['sandbox: true', 'contextIsolation: true', 'nodeIntegration: false', 'setPermissionRequestHandler((_w, _p, cb) => cb(false))', 'setAudioMuted(true)', "return { action: 'deny' }", 'e.preventDefault())', 'operatorOnly(e)']) expect(src).toContain(need)
    expect(src).not.toMatch(/preload:|setUserAgent|onHeadersReceived|x-frame-options/i)
    expect(roleOfPage('https://www.google.com/search?q=x', 'window')).toBe('web')
  })
})

describe('round 181: trying an animation', () => {
  const at = { x: 0, y: 0, w: 10, h: 10 }, a = blankElement('a', 'text', at), b = { ...blankElement('b', 'shape', at), animation: { type: 'fade' as const, delayMs: 200, durationMs: 400 } }
  const zoom = { type: 'zoom', step: 0, delayMs: 700, durationMs: 900 } as AnimPart
  it('changes only the picked object, and not the slide it was given', () => {
    const before = JSON.stringify([a, b]), t = withTrial([a, b], { enter: { a: zoom } })
    expect(JSON.stringify([a, b])).toBe(before); expect(t[1]).toBe(b); expect(t[0].animation).toMatchObject({ type: 'zoom', delayMs: 700, durationMs: 900 })
    expect(withTrial([{ ...a, locked: true }], { enter: { a: zoom } })[0].animation).toBeUndefined()
  })
  it('plays the one effect at once, without the waiting time or the other animations', () => {
    const t = onlyEffect([a, b], 'enter', { a: zoom })
    expect(t[0].animation).toMatchObject({ type: 'zoom', delayMs: 0, durationMs: 900 }); expect(t[1].animation).toBeNull()
    expect(onlyEffect([a], 'enter', { a: zoom }, true)[0].animation).toMatchObject({ delayMs: 700 })
  })
  it('reads a drawn path back as the shape it was made from', () => {
    for (const { id } of MOVE_SHAPES) expect(readMove(movePath({ shape: id, angle: 40, far: 30 }))).toMatchObject({ shape: id, angle: 40, far: 30 })
  })
  it('reducing window animations does not stop a tried effect, and the screens are never told of one', () => {
    expect(file('renderer/src/index.css')).toContain('*:not(.ml-root *, .fx-show *)')
    expect(file('renderer/src/operator/design/tryout.ts')).not.toMatch(/live\.dispatch|goLive/)
  })
})
