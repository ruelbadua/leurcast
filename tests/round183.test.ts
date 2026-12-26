import { readFileSync } from 'node:fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { hasChordLines, isChordLine, joinChords, repeatsIn, wordsOnly, writeRepeats } from '../src/shared/chordLines'
import { sheetText, stripChords } from '../src/shared/chords'
import { findLyrics, nothingLost, slidesFromLyrics, type PageLine, type RawPage } from '../src/shared/lyricsImport'
import { cleanLyrics } from '../src/shared/lyricsSearch'

const src = (p: string): string => readFileSync(join(__dirname, '../src', p), 'utf8')

describe('round 183: chords above the words', () => {
  it('knows a line of chords from a line that is sung', () => {
    for (const l of ['G       C    G', '   D/F#', 'Am', 'F#m7b5  Bb', '| G  | C  |', '[G]   [C]', 'G  D  (x2)', 'Bsus4 - B', 'N.C.  G  D']) expect(isChordLine(l), l).toBe(true)
    for (const l of ['A', 'Amazing grace', 'A Am I', 'Go', 'Dad', 'Be', 'Glory', '', 'A mighty fortress', '[Chorus]', '[G]Amazing [C]grace', '1 2 3', 'Bridge', '...', 'Abba Father']) expect(isChordLine(l), l).toBe(false)
  })
  it('puts every chord over its letter and never changes a word', () => {
    const sheet = '[Verse 1]\nG        C       G\nAmazing  grace how sweet\n   D/F#\nthe sound\n\n[Chorus]\nEm\nPraise God'
    const j = joinChords(sheet)
    expect(j.text).toBe('[Verse 1]\n[G]Amazing  [C]grace ho[G]w sweet\nthe[D/F#] sound\n\n[Chorus]\n[Em]Praise God')
    expect(stripChords(j.text)).toBe('[Verse 1]\nAmazing  grace how sweet\nthe sound\n\n[Chorus]\nPraise God')
    expect(sheetText('[G]Amazing  [C]grace')).toBe('G        C\nAmazing  grace')
  })
  it('leaves words without chords alone, to the letter', () => {
    for (const t of ['One\nTwo\n\nA\nB\n\n[Chorus]\nC', 'A mighty fortress\nis our God', '  spaces\tstay\r\n']) expect(joinChords(t)).toEqual({ text: t, alone: 0, rough: false })
    expect(joinChords('Em  G\nOh\n\nA\nmen').text).toBe('[Em]Oh[G]\n\n[A]men')
  })
  it('leaves chords without words out and says so; says when the places are lost', () => {
    expect(joinChords('[Intro]\nG  C  D\n\n[Verse]\nG\nAmazing')).toEqual({ text: '[Intro]\n\n[Verse]\n[G]Amazing', alone: 1, rough: false })
    expect(joinChords('G C D\nA long line of words that has lost its spaces').rough).toBe(true)
  })
  it('any chord sheet: the words come through whole', () => {
    let seed = 11
    const rnd = (n: number): number => { seed = (seed * 48271) % 2147483647; return seed % n }, ch = ['G', 'C', 'Am7', 'D/F#', 'Bb', 'Esus4', 'F#m']
    for (let k = 0; k < 300; k++) {
      const words: string[] = [], sheet: string[] = []
      for (let i = 0; i < 1 + rnd(12); i++) {
        const w = Array.from({ length: 1 + rnd(7) }, () => ['grace', 'how', 'sweet', 'the', 'Lord', 'a'][rnd(6)]).join(' ')
        let c = ''; for (let q = 0; q < 1 + rnd(4); q++) c += ' '.repeat(1 + rnd(9)) + ch[rnd(ch.length)]
        if (rnd(3)) sheet.push(c + '  Am')
        sheet.push(w); words.push(w)
      }
      const j = joinChords(sheet.join('\n')).text
      expect(stripChords(j)).toBe(words.join('\n'))
      for (const max of [2, 4]) { const s = slidesFromLyrics(j, max); expect(nothingLost(j, s)).toBe(true); expect(s.flatMap((x) => x.slides).map(stripChords).join('\n')).toBe(words.join('\n')) }
    }
  })
  it('the audience text has no chords and no holes where they were', () => {
    expect(wordsOnly('[Verse 1]\n[G]Amaz[C]ing [D] grace\n[G] [C]\nthe [Em]sound')).toBe('[Verse 1]\nAmazing grace\nthe sound')
    expect(wordsOnly('No  chords here')).toBe('No  chords here')
  })
})

describe('round 183: parts that come again', () => {
  const song = '[Verse 1]\nOne\n\n[Chorus]\nPraise\nHim\n\n[Verse 2]\nTwo\n\n'
  it('writes out a part that is only named', () => {
    for (const r of ['[Chorus]', '(Repeat Chorus)', 'Repeat chorus x2', '[Chorus x2]', '[Refrain]', 'Back to the Chorus']) {
      expect(repeatsIn(song + r).fill, r).toHaveLength(1)
      const s = slidesFromLyrics(writeRepeats(song + r), 4)
      expect(s.map((x) => x.kind), r).toEqual(['verse', 'chorus', 'verse', 'chorus']); expect(s[3].slides, r).toEqual(['Praise\nHim'])
    }
    expect(repeatsIn(writeRepeats(`${song}[Chorus]\n\n[Bridge]\nB\n\n[Chorus]`))).toEqual({ fill: [], empty: [] })
  })
  it('does not guess when the words are nowhere, or there are two of the kind', () => {
    expect(repeatsIn(`${song}[Bridge]`)).toEqual({ fill: [], empty: ['Bridge'] })
    expect(repeatsIn('[Chorus 1]\nA\n\n[Chorus 2]\nB\n\n[Chorus]')).toEqual({ fill: [], empty: ['Chorus'] })
    expect(repeatsIn('[Verse 1]\nA\n\n[Verse 3]').fill).toEqual([])
    expect(repeatsIn('Repeat the sounding joy\nRepeat, repeat').fill.concat(repeatsIn('Sing again\nSing to the King').fill)).toEqual([])
    expect(writeRepeats(song)).toBe(song)
  })
  it('a part named without words makes no blank slide', () => expect(slidesFromLyrics(`[Intro]\n\n${song}[Outro]`, 4).map((s) => s.label)).toEqual(['Verse 1', 'Chorus', 'Verse 2']))
  it('“Chorus x2” is a name, not a line to sing', () => expect(cleanLyrics('Verse 1\nOne\n\nChorus x2\nPraise\n\n(Chorus 2x)').text).toBe('[Verse 1]\nOne\n\n[Chorus x2]\nPraise\n\n[Chorus 2x]'))
})

describe('round 183: on a page', () => {
  const page = (lines: PageLine[], more: Partial<RawPage> = {}): RawPage => ({ url: 'https://hymns.example/x', title: '', h1: '', og: '', site: '', song: '', artist: '', lines, hints: {}, cut: false, ...more })
  it('takes chords along, also when the page keeps them in blocks beside the lyrics', () => {
    const lines = Array.from({ length: 6 }, (_, i): PageLine[] => [{ t: 'G C', r: 'G       C', g: i % 3 ? 0.1 : 1.5, p: [0, 1, 10 + i], s: 'DIV.ch' }, { t: `Line ${i} that we sing`, g: 0, p: [0, 1, 20 + i], s: 'DIV.lyrics' }]).flat()
    const r = findLyrics(page(lines, { hints: { 'DIV.lyrics': [20, 21, 22, 23, 24, 25] } }))
    expect(r.ok && r.song.text.split('\n')[0]).toBe('[G]Line 0 t[C]hat we sing'); expect(r.ok && r.song.text.split('\n\n')).toHaveLength(2)
    expect(r.ok && wordsOnly(r.song.text).split('\n').filter(Boolean)).toHaveLength(6)
  })
  it('closing the window asks when words were changed, and slides for everybody have no chords', () => {
    const d = src('renderer/src/operator/LyricsImport.tsx')
    expect(d).toContain('onClose={() => void leave()}'); expect(d).toContain('!(chords && forSong) ? wordsOnly(lyrics)'); expect(d).not.toMatch(/onClick=\{\(\) => setDialog\(null\)\}/)
    expect(hasChordLines('G  C\nAmazing')).toBe(true)
  })
})
