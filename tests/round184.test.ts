import { describe, expect, it } from 'vitest'
import { createSong, getSong, saveSong } from '../src/main/songRepo'
import { checkSongs, fixSongs, unfixSongs } from '../src/main/songCheck'
import { hasChordLines, isChordLine, joinChords } from '../src/shared/chordLines'
import { stripChords } from '../src/shared/chords'
import { DEFAULT_FORMAT } from '../src/shared/format'
import { isChordPro, parseChordPro, parseSongSelectText, songFromForeignText } from '../src/shared/foreignSongs'
import { checkSong } from '../src/shared/songCheck'
import type { SongInput, SongSection } from '../src/shared/types'
import { testDb } from './helpers'

let n = 0
const id = (): string => `n${++n}`
const sec = (label: string, ...bodies: string[]): SongSection => ({ id: id(), kind: /^chorus/i.test(label) ? 'chorus' : 'verse', label, slides: bodies.map((body) => ({ id: id(), body, background: null, media: null, format: null })) })
const words = (s: { sections: SongSection[] } | null): string[] => s!.sections.map((x) => `${x.label}: ${x.slides.map((y) => y.body).join(' / ')}`)
const song = (sections: SongSection[], more: Partial<SongInput> = {}): SongInput => ({ title: 'Morning', author: '', copyright: '', licenseInfo: '', ccliNumber: '', language: 'en', tags: '', background: 'transparent', backgroundMedia: null, format: { ...DEFAULT_FORMAT }, originalImport: null, sections, ...more })

describe('Round 184: chord names of other countries', () => {
  it('reads German names only where an H or a Fis shows them', () => {
    expect(joinChords('E    H7  B\nWir singen heute').text).toBe('[E]Wir s[B7]inge[Bb]n heute')
    expect(joinChords('E    B\nWe sing today').text).toBe('[E]We si[B]ng today')
    expect(joinChords('[H7]Wir [Fis]singen').text).toBe('[B7]Wir [F#]singen')
    expect(joinChords('Hm  G  D').alone).toBe(1)
  })
  it('reads Do-Re-Mi names, and leaves sung notes alone', () => {
    expect(joinChords('Do       Sol/Si  Lam\nSanto santo es el Señor').text).toBe('[C]Santo san[G/B]to es el[Am] Señor')
    expect(joinChords('[Do]Santo [Sol]santo').text).toBe('[C]Santo [G]santo')
    for (const t of ['La la la', 'La  La  La', 'Fa la la la la', 'Do Re Mi', 'Si', 'Es ist gut', 'As we go', '[la] la la [la] la', 'A']) { expect(isChordLine(t), t).toBe(false); expect(hasChordLines(t), t).toBe(false) }
  })
})

describe('Round 184: song files', () => {
  const text = (s: SongInput): string[] => words(s)
  it('puts chord lines of a plain file into the words and writes named parts out', () => {
    const s = songFromForeignText('x', '[Verse 1]\nG     C\nMorning breaks\n\n[Chorus]\nD\nPraise the King\n\n[Verse 2]\nEvening falls\n\n[Chorus]', {}, 4, '')
    expect(text(s)).toEqual(['Verse 1: [G]Mornin[C]g breaks', 'Chorus: D\nPraise the King', 'Verse 2: Evening falls', 'Chorus: D\nPraise the King'].map((x) => x.replace('D\n', '[D]')))
  })
  it('leaves a file without chords exactly as it was', () => {
    const r = parseSongSelectText('Morning\n\nVerse 1\nMorning breaks\nand I sing\n\nChorus 1\nPraise the King\n\nCCLI Song # 1234567\nA. Writer', 4)
    expect(text(r.song)).toEqual(['Verse 1: Morning breaks\nand I sing', 'Chorus 1: Praise the King']); expect(r.warnings).toEqual([])
  })
  it('reads ChordPro', () => {
    const raw = '{title: Morning King}\n{artist: A. Writer}\n{key: G}\n{ccli: 1234567}\n{copyright: 2020 House}\n# mine\n{c: Slowly}\n\n[G]Morning [C]breaks\nand I sing\n\nEvening [D]falls\n\n{soc}\n[G]Praise the [*loud]King\n{eoc}\n\n{sot}\ne|--3--|\n{eot}\n\nNight is gone\n\n{chorus}\n\n{start_of_bridge: Bridge 2}\nHe is near\n{end_of_bridge}'
    expect(isChordPro(raw)).toBe(true); expect(isChordPro('Morning {breaks}\nand I sing')).toBe(false)
    const { song: s, warnings } = parseChordPro(raw, 'file')
    expect(text(s)).toEqual(['Verse 1: [G]Morning [C]breaks\nand I sing', 'Verse 2: Evening [D]falls', 'Chorus: [G]Praise the King', 'Verse 3: Night is gone', 'Chorus: [G]Praise the King', 'Bridge 2: He is near'])
    expect([s.title, s.author, s.key, s.ccliNumber, s.copyright]).toEqual(['Morning King', 'A. Writer', 'G', '1234567', '© 2020 House'])
    expect(warnings.join(' ')).toMatch(/Chorus: named again.*“Slowly”/)
  })
})

describe('Round 184: check songs', () => {
  it('says nothing about a good song, a deliberate blank slide or a line of chords for the band', () => {
    expect(checkSong(song([sec('Intro', ''), sec('Verse 1', '[G]Morning breaks', 'La la la'), sec('Interlude', '[G] [D] [Em]')]), id)).toBeNull()
  })
  it('finds a chord line that was cut off from its words by the end of a slide', () => {
    const s = song([sec('Verse 1', 'G     C\nMorning breaks\nD', 'and I sing', 'G  D', 'to the King')]), f = checkSong(s, id)!
    expect(words(f)).toEqual(['Verse 1: [G]Mornin[C]g breaks / [D]and I sing / [G]to [D]the King'])
    expect(f.sections[0].slides.map((x) => x.id)).toEqual([0, 1, 3].map((i) => s.sections[0].slides[i].id))
    expect(checkSong({ sections: f.sections }, id)).toBeNull()
  })
  it('reads the chord names of the whole song, not of one slide', () => {
    expect(words(checkSong(song([sec('Verse 1', 'E   H7\nWir singen', 'E   B\nund loben')]), id))).toEqual(['Verse 1: [E]Wir [B7]singen / [E]und [Bb]loben'])
  })
  it('writes named parts out, and keeps them inside when arrangements name the parts', () => {
    const s = (): SongSection[] => [sec('Verse 1', 'Morning breaks\n(Repeat Chorus)'), sec('Chorus', 'Praise the King'), sec('Verse 2', 'Evening falls'), sec('Chorus', '')]
    expect(words(checkSong(song(s()), id))).toEqual(['Verse 1: Morning breaks', 'Chorus: Praise the King', 'Chorus: Praise the King', 'Verse 2: Evening falls', 'Chorus: Praise the King'])
    expect(words(checkSong(song(s(), { arrangements: [{ id: 'a', name: 'Short', order: ['Verse 1'] }] }), id))[0]).toBe('Verse 1: Morning breaks / Praise the King')
    const f = checkSong(song(s()), id)!, all = f.sections.flatMap((x) => [x.id, ...x.slides.map((y) => y.id)])
    expect(new Set(all).size).toBe(all.length)
  })
  it('never loses a word', () => {
    const s = song([sec('Verse 1', 'G    C\nMorning breaks\nand I sing\n(Chorus)', 'D\nstill'), sec('Chorus', 'A\nmighty King', 'E  A')]), f = checkSong(s, id)!
    const all = stripChords(f.sections.flatMap((x) => x.slides.map((y) => y.body)).join(' '))
    for (const w of ['Morning breaks', 'and I sing', 'still', 'mighty King']) expect(all).toContain(w)
  })
  it('corrects the library with everything else kept, puts it back, and respects later edits', async () => {
    const db = testDb(), arrangements = [{ id: 'a', name: 'Short', order: ['Verse 1'] }]
    const a = sec('Verse 1', 'G     C\nMorning breaks'); a.slides[0] = { ...a.slides[0], notes: 'softly', format: { fontScale: 80 }, media: 'none' }
    const one = createSong(db, song([a], { arrangements, tags: 'Easter' })), two = createSong(db, song([sec('Verse 1', 'D   A\nEvening falls')], { title: 'Evening' }))
    createSong(db, song([sec('Verse 1', 'Night is gone')], { title: 'Night' }))
    const r = await checkSongs(db); expect([r.songs, r.items.map((i) => i.title), r.undo]).toEqual([3, ['Evening', 'Morning'], 0])
    expect(getSong(db, one.id)).toEqual(one)
    const x = await fixSongs(db, [...r.items, { id: 999, updatedAt: '' }]); expect([x.fixed, x.skipped.length, x.undo]).toEqual([2, 1, 2])
    const now = getSong(db, one.id)!
    expect(now.sections[0].slides[0]).toEqual({ ...one.sections[0].slides[0], id: now.sections[0].slides[0].id, body: '[G]Mornin[C]g breaks' })
    expect([now.arrangements, now.tags, now.key]).toEqual([arrangements, 'Easter', 'C'])
    expect((await checkSongs(db)).items).toEqual([])
    const { id: _i, createdAt: _c, updatedAt: _u, ...mine } = getSong(db, two.id)!
    await new Promise((ok) => setTimeout(ok, 5)); saveSong(db, two.id, { ...mine, title: 'Evening mine' })
    const b = unfixSongs(db); expect([b.fixed, b.skipped, b.undo]).toEqual([1, ['Evening'], 0])
    const bare = (l: SongSection[]): unknown => l.map(({ label, kind, slides }) => [label, kind, slides.map(({ id: _x, ...y }) => y)])
    expect(bare(getSong(db, one.id)!.sections)).toEqual(bare(one.sections)); expect(getSong(db, two.id)!.title).toBe('Evening mine')
    // looked at, then edited: left alone
    const again = (await checkSongs(db)).items; expect(again).toHaveLength(1)
    const { id: _a, createdAt: _b, updatedAt: _d, ...m } = getSong(db, one.id)!
    await new Promise((ok) => setTimeout(ok, 5)); saveSong(db, one.id, { ...m, author: 'me' })
    expect((await fixSongs(db, again)).fixed).toBe(0)
  })
})
