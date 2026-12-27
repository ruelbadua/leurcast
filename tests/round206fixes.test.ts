import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { applyReport, initialMedia, reduceMedia } from '../src/shared/mediaReducer'
import { END, formatReference, parseReference } from '../src/shared/bibleRef'
import { MAX_PRESENTATION_SLIDES } from '../src/shared/validate'
import { MAX_SLIDES } from '../src/shared/pptx'
import type { MediaReport } from '../src/shared/types'

const read = (f: string): string => readFileSync(join(__dirname, '../src', f), 'utf8')
const ranges = (t: string) => { const r = parseReference(t); return r.ok ? r.ref.ranges.map((g) => [g.c1, g.v1, g.c2, g.v2]) : r.error }

describe('Q206-03: books with one chapter', () => {
  it('reads a bare number after them as a verse', () => {
    expect(ranges('Jude 3')).toEqual([[1, 3, 1, 3]])
    expect(ranges('Philemon 4-6')).toEqual([[1, 4, 1, 6]])
    expect(ranges('Obadiah 2, 4')).toEqual([[1, 2, 1, 2], [1, 4, 1, 4]])
    expect(ranges('3 John 2')).toEqual([[1, 2, 1, 2]])
    const r = parseReference('Jude 3'); expect(r.ok && formatReference(r.ref)).toBe('Jude 1:3')
  })
  it('leaves the whole chapter, full references and every other book as they were', () => {
    expect(ranges('Jude 1')).toEqual([[1, 1, 1, END]])
    expect(ranges('Jude 1:3-5')).toEqual([[1, 3, 1, 5]])
    expect(ranges('John 3')).toEqual([[3, 1, 3, END]])
    expect(ranges('1 John 3')).toEqual([[3, 1, 3, END]])
    expect(ranges('Psalms 1-3')).toEqual([[1, 1, 3, END]])
  })
})

describe('Q206-06: a video that cannot play', () => {
  const rep = (status: MediaReport['status'], error: string | null = null): MediaReport => ({ positionMs: 0, durationMs: 0, status, error }) as MediaReport
  const load = (id: number) => ({ type: 'load', asset: { id, kind: 'video', title: 'v' }, autoplay: true }) as const
  it('keeps its error when the player then says it is paused', () => {
    let s = applyReport(reduceMedia(initialMedia, load(1)), rep('error', 'missing'))
    s = applyReport(s, rep('paused'))
    expect([s.status, s.error, s.playing]).toEqual(['error', 'missing', false])
  })
  it('does not hold up what is played next, and an ordinary pause is still a pause', () => {
    let s = applyReport(reduceMedia(initialMedia, load(1)), rep('error', 'missing'))
    s = applyReport(reduceMedia(s, load(2)), rep('playing'))
    expect([s.status, s.error]).toEqual(['playing', null])
    expect(applyReport(reduceMedia(s, { type: 'pause' }), rep('paused')).status).toBe('paused')
  })
})

describe('the other fixes', () => {
  it('Q206-02: a presentation holds as many slides as the PowerPoint import reads', () => {
    expect(MAX_PRESENTATION_SLIDES).toBe(MAX_SLIDES)
  })
  it('Q206-01: Next and Previous go on from the slide that is on its way', () => {
    const s = read('renderer/src/operator/store.ts')
    expect(s).toContain('stepInList(get().liveList, way[way.length - 1], dir)')
    expect(s).toMatch(/const sendSlide = [^\n]*\n\s+onTheWay = null/)
  })
  it('Q206-04: "Used in" names presentations', () => {
    expect(read('main/mediaRepo.ts')).toContain('presentations: presentationsUsing(db, id)')
    expect(read('renderer/src/operator/MediaViews.tsx')).toContain('Presentation: ${s}')
  })
  it('Q206-07: the upload speed is measured over at least half a second', () => {
    expect(read('main/streamController.ts')).toContain('now - s.last.at >= 500')
  })
})
