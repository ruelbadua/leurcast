import { describe, expect, it } from 'vitest'
import { currentLinesPerSlide, LINES_PER_SLIDE, relineSections } from '../src/shared/lyrics'
import type { SongSection } from '../src/shared/types'

let n = 0
const id = () => `n${++n}`
const slide = (body: string, extra: Record<string, unknown> = {}) => ({ id: id(), body, background: null, media: null, format: null, ...extra })
const verse: SongSection = { id: 'v1', kind: 'verse', label: 'Verse 1', slides: [slide('Amazing grace\nhow sweet the sound\nthat saved a wretch\nlike me', { background: '#123456', notes: 'soft' })] }
const chorus: SongSection = { id: 'c1', kind: 'chorus', label: 'Chorus', slides: [slide('My chains are gone\nI’ve been set free'), slide('My God my Saviour\nhas ransomed me')] }

describe('Lines per slide in Songs', () => {
  it('offers 1, 2, 3, 4 and the whole stanza', () => {
    expect([...LINES_PER_SLIDE]).toEqual([1, 2, 3, 4, 0])
  })
  it('re-flows every section to that many lines, in order, without losing a line', () => {
    const two = relineSections([verse, chorus], 2, id)
    expect(two[0].slides.map((s) => s.body)).toEqual(['Amazing grace\nhow sweet the sound', 'that saved a wretch\nlike me'])
    expect(two[1].slides.map((s) => s.body)).toEqual(['My chains are gone\nI’ve been set free', 'My God my Saviour\nhas ransomed me'])
    const one = relineSections([verse], 1, id)
    expect(one[0].slides).toHaveLength(4)
    const three = relineSections([verse], 3, id)
    expect(three[0].slides.map((s) => s.body.split('\n').length)).toEqual([3, 1])
  })
  it('“All” puts each stanza on one slide, and the section keeps its id, name and look', () => {
    const all = relineSections([chorus, verse], 0, id)
    expect(all[0]).toMatchObject({ id: 'c1', label: 'Chorus' })
    expect(all[0].slides).toHaveLength(1)
    expect(all[0].slides[0].body.split('\n')).toHaveLength(4)
    const v = relineSections([verse], 2, id)[0]
    expect(v.slides.every((s) => s.background === '#123456')).toBe(true)
    expect(v.slides[0].notes).toBe('soft')
  })
  it('leaves a section with a translation alone, and changes nothing when it already fits', () => {
    const bilingual: SongSection = { id: 'b', kind: 'verse', label: 'Verse 2', slides: [slide('one\ntwo\nthree', { alt: 'uno\ndos\ntres' })] }
    expect(relineSections([bilingual], 1, id)[0]).toBe(bilingual)
    expect(relineSections([chorus], 2, id)[0]).toBe(chorus)
  })
  it('knows the current choice', () => {
    expect(currentLinesPerSlide([chorus])).toBe(2)
    expect(currentLinesPerSlide([verse, chorus])).toBe(4)
    expect(currentLinesPerSlide([{ ...verse, slides: [slide('1\n2\n3\n4\n5\n6')] }])).toBeNull()
  })
})
