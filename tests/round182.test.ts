import { readFileSync } from 'node:fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { DEFAULT_FORMAT } from '../src/shared/format'
import { findLyrics, nothingLost, parseRawPage, presentationSlides, sizeForSong, slidesFromLyrics, songName, splitVerse, type PageLine, type RawPage } from '../src/shared/lyricsImport'
import { cleanLyrics, isResultsPage } from '../src/shared/lyricsSearch'
import { parsePresentationInput } from '../src/shared/validate'

const file = (p: string): string => readFileSync(join(__dirname, '../src', p), 'utf8')
const page = (lines: PageLine[], more: Partial<RawPage> = {}): RawPage => ({ url: 'https://hymns.example/x', title: '', h1: '', og: '', site: '', song: '', artist: '', lines, hints: {}, cut: false, ...more })
const verse = (words: string, n: number, p: number[], s = 'DIV.v'): PageLine[] => Array.from({ length: n }, (_, i) => ({ t: `${words} line ${i + 1} of the song`, g: i ? 0.1 : 1.5, p, s }))

describe('round 182: slides from lyrics', () => {
  it('never loses, doubles or moves a line, whatever the song and the limit', () => {
    let seed = 7
    const rnd = (n: number): number => { seed = (seed * 48271) % 2147483647; return seed % n }
    const ends = ['', ',', '.', ';', '!', ' and'], heads = ['[Verse 1]', '[Chorus]', '[Bridge]', 'Pre-Chorus:', '[Outro]', '']
    for (let k = 0; k < 400; k++) {
      const text = Array.from({ length: 1 + rnd(8) }, () => {
        const h = heads[rnd(heads.length)], body = Array.from({ length: 1 + rnd(9) }, () => `${rnd(2) ? 'Word' : 'word'} ${rnd(40)} sung${ends[rnd(ends.length)]}`).join('\n')
        return h ? `${h}\n${body}` : body
      }).join('\n\n')
      for (const max of [1, 2, 3, 4, 6, 12]) for (const join of [true, false]) {
        const s = slidesFromLyrics(text, max, join)
        expect(nothingLost(text, s)).toBe(true)
        for (const sec of s) for (const x of sec.slides) expect(x.split('\n').length).toBeLessThanOrEqual(max)
      }
    }
  })
  it('keeps phrases together and does not leave one line alone', () => {
    expect(splitVerse(['One,', 'two.', 'Three,', 'four.', 'Five.'], 4).map((x) => x.length)).toEqual([2, 3])
    expect(splitVerse(['A long phrase that', 'goes on here.', 'Next one that', 'goes on and', 'ends here.', 'Last.'], 4).map((x) => x.length)).toEqual([2, 4])
    for (let n = 2; n < 30; n++) for (const m of [2, 3, 4, 5, 6]) { const s = splitVerse(Array.from({ length: n }, (_, i) => `Line ${i}`), m); expect(s.length).toBe(Math.ceil(n / m)); if (!(m === 2 && n % 2)) expect(Math.min(...s.map((x) => x.length))).toBeGreaterThan(1) }
  })
  it('puts short verses of one part on one slide, only when asked and only when they fit', () => {
    const t = '[Chorus]\nA\nB\n\nC\nD\n\nE\nF\nG'
    expect(slidesFromLyrics(t, 4)[0].slides).toEqual(['A\nB\nC\nD', 'E\nF\nG'])
    expect(slidesFromLyrics(t, 4, false)[0].slides).toHaveLength(3)
  })
  it('keeps the names and order of the parts, with a repeated chorus each time it is sung', () => {
    expect(slidesFromLyrics('[Verse 1]\na\n\n[Chorus]\nb\n\n[Verse 2]\nc\n\n[Chorus]\nb', 4).map((s) => `${s.kind}:${s.label}:${s.slides}`)).toEqual(['verse:Verse 1:a', 'chorus:Chorus:b', 'verse:Verse 2:c', 'chorus:Chorus:b'])
    expect(slidesFromLyrics('a1\na2\na3\n\nb1\nb2\nb3', 4).map((s) => s.label)).toEqual(['Verse 1', 'Verse 2'])
  })
  it('notices a missing or moved line', () => {
    const s = slidesFromLyrics('a\nb\n\nc', 1); expect(nothingLost('a\nb\n\nc', s)).toBe(true); expect(nothingLost('a\nb\n\nc\nd', s)).toBe(false); expect(nothingLost('b\na\n\nc', s)).toBe(false)
  })
  it('one text size for the whole song that fits', () => {
    const f = { lineHeight: 1.25, margin: 6 }, of = (t: string, m = 4): number => sizeForSong(slidesFromLyrics(t, m), f)
    expect(of('Short line\nand one more')).toBe(100)
    expect(of(Array(12).fill('A line of words').join('\n'), 12)).toBeLessThan(75)
    expect(of('A very long line of words that goes on and on and on, far wider than a screen')).toBe(70)
  })
  it('makes presentation slides that are valid, grouped by part and say where the words are from', () => {
    let n = 0
    const slides = presentationSlides(slidesFromLyrics('[Verse 1]\na\nb\nc\n\n[Chorus]\nd', 2), () => `id${n++}`, DEFAULT_FORMAT, true, 'hymns.example')
    expect(slides.map((s) => [s.group, s.elements[0].text])).toEqual([['Verse 1', expect.any(String)], ['Verse 1', expect.any(String)], ['Chorus', 'd']])
    expect(slides[0].notes).toContain('hymns.example'); expect(slides[1].notes).toBe(''); expect(slides[0].elements[0].format).toMatchObject({ align: 'center', fontScale: 100 })
    const r = parsePresentationInput({ title: 'x', category: 'lyrics', isTemplate: false, background: 'transparent', backgroundMedia: null, format: DEFAULT_FORMAT, slides })
    expect(r).toMatchObject({ ok: true })
  })
})

describe('round 182: finding the song on a page', () => {
  const menu: PageLine[] = Array.from({ length: 40 }, (_, i) => ({ t: `Menu ${i}`, g: 0.2, p: [0, 1], s: 'LI.', a: 1 }))
  const prose: PageLine[] = [{ t: 'word '.repeat(60), g: 1, p: [0, 9], s: 'P.' }]
  it('takes the verses and leaves the rest of the site', () => {
    const r = findLyrics(page([...menu, { t: 'Share', g: 1, p: [0, 2], s: 'DIV.x' }, ...verse('First', 4, [0, 2, 3, 4]), ...verse('Second', 5, [0, 2, 3, 5]), ...prose]))
    expect(r.ok && r.song.text.split('\n').filter(Boolean)).toHaveLength(9); expect(r.ok && r.song.text.split('\n\n')).toHaveLength(2); expect(r.ok && r.song.doubts).toEqual([])
  })
  it('puts a song together that the page keeps in several boxes', () => {
    const r = findLyrics(page([...menu, ...verse('First', 4, [0, 2, 3]), ...prose, ...verse('Second', 4, [0, 2, 4])], { hints: { 'DIV.lyrics': [3, 4] } }))
    expect(r.ok && r.song.text.split('\n').filter(Boolean)).toHaveLength(8)
  })
  it('takes nothing from a page that does not let its words be copied, or has no song', () => {
    const r = findLyrics(page(verse('First', 8, [0, 3]).map((l) => ({ ...l, u: 1 as const })))); expect(r.ok).toBe(false); expect(!r.ok && r.why).toContain('does not allow')
    expect(findLyrics(page([...menu, ...prose])).ok).toBe(false); expect(findLyrics(page([])).ok).toBe(false)
  })
  it('never brings in half a song without saying so', () => {
    const d = (r: ReturnType<typeof findLyrics>): string => (r.ok ? r.song.doubts.join(' ') : 'none')
    const v = verse('First', 8, [0, 2, 3])
    expect(d(findLyrics(page([...v, ...verse('Hidden', 4, [0, 2, 4]).map((l) => ({ ...l, x: 1 as const }))])))).toContain('folded away')
    expect(d(findLyrics(page([...v, { t: 'Show more', g: 1, p: [0, 2, 5], s: 'BUTTON.', b: 1 }])))).toContain('folded away')
    expect(d(findLyrics(page([...v.slice(0, 7), { ...v[7], t: 'and so it goes…' }])))).toContain('only a part')
    expect(d(findLyrics(page(v.slice(0, 5))))).toContain('Only 5 lines')
    expect(d(findLyrics(page([...v, { t: '(Repeat Chorus)', g: 1, p: [0, 2, 3], s: 'DIV.v' }])))).toContain('repeated')
    expect(d(findLyrics(page(v, { cut: true })))).toContain('very long')
  })
  it('reads title and artist in the usual ways of writing them', () => {
    const n = (o: Partial<RawPage>, q = ''): string => { const r = songName({ title: '', h1: '', og: '', site: '', song: '', artist: '', ...o }, q); return `${r.title} / ${r.author}` }
    expect(n({ title: 'Test Choir - Morning King Lyrics | HymnSite' })).toBe('Morning King / Test Choir')
    expect(n({ title: 'Morning King - Test Choir', h1: 'Morning King' })).toBe('Morning King / Test Choir')
    expect(n({ title: 'Morning King - Test Choir' }, 'morning king')).toBe('Morning King / Test Choir')
    expect(n({ title: 'Morning King Lyrics by Test Choir' })).toBe('Morning King / Test Choir')
    expect(n({ song: 'Morning King', artist: 'Test Choir', title: 'x - y' })).toBe('Morning King / Test Choir')
    expect(n({ h1: 'Morning King Lyrics' })).toBe('Morning King / ')
  })
  it('keeps the copyright line and song number out of the verses', () => {
    expect(cleanLyrics('One\nTwo\n\n© 1999 Some Music\nCCLI Song # 1234567\nCCLI License # 999')).toEqual({ text: 'One\nTwo', author: '', copyright: '© 1999 Some Music', ccli: '1234567' })
  })
  it('does not trust what the page sends', () => {
    expect(parseRawPage(null)).toBeNull(); expect(parseRawPage('{')).toBeNull(); expect(parseRawPage('{"lines":3}')).toBeNull()
    expect(parseRawPage(JSON.stringify({ lines: [{ t: 5 }, { t: 'ok', p: ['a', 1], g: 'x' }, null], hints: { a: 'no' }, title: 7 }))).toMatchObject({ title: '', lines: [{ t: 'ok', p: [1], g: 0 }], hints: { a: [] } })
  })
  it('knows a page of results', () => {
    expect(isResultsPage('https://www.google.com/search?q=x')).toBe(true); expect(isResultsPage('https://www.google.com.ph/search?q=x')).toBe(true); expect(isResultsPage('https://duckduckgo.com/?q=x')).toBe(true)
    expect(isResultsPage('https://hymns.example/google.com')).toBe(false); expect(isResultsPage('https://sites.google.com/view/hymns')).toBe(false)
  })
  it('saves nothing without the button, the permission box and, for an open song, a question', () => {
    const d = file('renderer/src/operator/LyricsImport.tsx')
    expect(d).toContain('disabled={busy || !count || !whole || !mayUse}'); expect(d).toContain("useState(!draft?.from)"); expect(d).toMatch(/dest === 'open'[\s\S]{0,200}confirmAsk/)
  })
})

describe('round 182: buttons around the slide', () => {
  it('nothing of an object reaches over them on the Presentations page', () => {
    expect(file('renderer/src/operator/SlideCanvas.tsx')).toContain("overflow: 'clip', overflowClipMargin: EDGE")
    const modal = file('renderer/src/operator/Panels.tsx') // 100vh is wrong once the interface is scaled
    expect(modal).toContain('grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)]'); expect(modal).not.toContain('max-h-[calc(100vh-2rem)]')
    expect(file('renderer/src/components/ResizeHandles.tsx')).toContain('within')
  })
})
