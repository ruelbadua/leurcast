import { describe, expect, it } from 'vitest'
import { fitKey, leaves, measuredBoxes } from '../src/shared/textFit'
import { DEFAULT_FORMAT } from '../src/shared/format'
import { createSong, listSongs } from '../src/main/songRepo'
import { song, testDb } from './helpers'
import type { SlideElement } from '../src/shared/types'

const box = { left: 0, top: 0, right: 1920, bottom: 1080 }
const line = (top: number, height = 100, left = 100, width = 1000) => ({ left, top, right: left + width, bottom: top + height })
const el = (x: Partial<SlideElement>): SlideElement => ({ id: 'e', kind: 'text', x: 5, y: 5, w: 90, h: 50, text: 'Words', format: null, assetId: null, fit: 'contain', ...x })

describe('round 207: text too long', () => {
  it('sees lines that leave the screen, on every side', () => {
    expect(leaves([line(100), line(900)], box)).toBe(false)
    expect(leaves([line(-60)], box)).toBe(true)
    expect(leaves([line(1040)], box)).toBe(true)
    expect(leaves([line(100, 100, 1500, 600)], box)).toBe(true)
  })
  it('allows the empty room above and below the letters, and ignores empty lines', () => {
    expect(leaves([line(-15), line(995)], box)).toBe(false)
    expect(leaves([{ left: 0, top: -500, right: 0, bottom: -400 }], box)).toBe(false)
  })
  it('leaves boxes alone that reach past the edge on purpose, and turned, curved or hidden ones', () => {
    expect(measuredBoxes([el({}), el({ x: -20 }), el({ y: 80 }), el({ fx: { rotate: 10 } }), el({ hidden: true }), el({ kind: 'image' }), el({ text: ' ' })])).toHaveLength(1)
  })
  it('measures each look once', () => {
    expect(fitKey({ text: ' ' })).toBe('')
    expect(fitKey({ text: 'A', format: DEFAULT_FORMAT })).toBe(fitKey({ text: 'A', format: { ...DEFAULT_FORMAT } }))
    expect(fitKey({ text: 'A', format: DEFAULT_FORMAT })).not.toBe(fitKey({ text: 'A', format: { ...DEFAULT_FORMAT, fontScale: 150 } }))
    expect(fitKey({ text: 'A', elements: [el({ kind: 'image' })] })).toBe('')
  })
})

describe('round 207: song search by words in any order', () => {
  const make = () => {
    const db = testDb()
    const add = (title: string, body: string, x: object = {}) => createSong(db, song({ title, ...x, sections: [{ id: 'k', kind: 'verse', label: 'Verse 1', slides: body.split('|').map((b, i) => ({ id: `s${i}`, body: b, notes: '', background: null, media: null, format: null })) }] }))
    add('Zion Song', 'the holy river|runs down')
    add('Morning', 'a river so wide|and holy ground', { author: 'Test Writer' })
    add('Chords', 'ho[G]ly is the ri[C]ver')
    add('Other', 'only a river')
    return (query: string) => listSongs(db, { query, trashed: false }).map((s) => s.title)
  }
  it('finds every word wherever it stands, the exact words first', () => {
    const find = make()
    expect(find('holy river')).toEqual(['Zion Song', 'Chords', 'Morning'])
    expect(find('river holy')).toEqual(['Chords', 'Morning', 'Zion Song'])
    expect(find('writer river')).toEqual(['Morning'])
  })
  it('one word, nothing typed, and signs still work as before', () => {
    const find = make()
    expect(find('river')).toHaveLength(4)
    expect(find('  ')).toHaveLength(4)
    expect(find('100% _')).toEqual([])
    expect(find('holy nothing')).toEqual([])
  })
})
