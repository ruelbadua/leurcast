import { describe, expect, it } from 'vitest'
import { mediaSignature } from '../src/shared/media'
import { buildStageFeed, stageSlideOf, stageVisual } from '../src/shared/stage'
import { initialLive, reduceLive } from '../src/shared/liveReducer'
import { parseStageFeed } from '../src/shared/validate'
import type { BackgroundMedia, Slide } from '../src/shared/types'

const motion = (id: string): BackgroundMedia => ({ assetId: 0, kind: 'motion', motion: id, dim: 20, fit: 'cover' })

describe('Round 104: each song slide shows its own background on the screens', () => {
  it('two different motion loops are different backgrounds (they used to look the same: asset 0)', () => {
    expect(mediaSignature(motion('svg-event-golden-bokeh'))).not.toBe(mediaSignature(motion('aurora')))
    expect(mediaSignature(motion('aurora'))).toBe(mediaSignature(motion('aurora')))
  })
  it('pictures and videos still differ by file, darkness and fit; none is empty', () => {
    const pic: BackgroundMedia = { assetId: 5, kind: 'image', dim: 0, fit: 'cover' }
    expect(mediaSignature(pic)).not.toBe(mediaSignature({ ...pic, assetId: 6 }))
    expect(mediaSignature(pic)).not.toBe(mediaSignature({ ...pic, dim: 30 }))
    expect(mediaSignature(pic)).not.toBe(mediaSignature({ ...pic, fit: 'contain' }))
    expect(mediaSignature(null)).toBe('')
  })
})

const s = (id: string, text: string, group: string, label: string, extra: Partial<Slide> = {}): Slide => ({ id, text, background: '#000000', group, label, ...extra })
const picture: Partial<Slide> = { media: { assetId: 7, kind: 'image', dim: 0, fit: 'cover' } }
const list: Slide[] = [
  s('w', '', 'Welcome', 'Logo', picture),
  s('a1', 'Jesus I need You', 'Song A', 'Chorus', { notes: 'band out', chords: '[G]Jesus', songId: 3, music: { assetId: 2, title: 'pad', action: 'play' } }),
  s('a2', 'Hear now this grace', 'Song A', 'Chorus'),
  s('v', '', 'Clip', 'Video', { action: { type: 'playMedia', asset: { id: 9, kind: 'video', title: 'Announcements' } } })
]
const live = (id: string) => reduceLive(initialLive, { type: 'goLive', slide: list.find((x) => x.id === id)! })

describe('Round 104: the stage Next box', () => {
  it('a one-slide item (welcome picture) has the first slide of the next item as next', () => {
    const f = buildStageFeed(live('w'), list)
    expect(f).toMatchObject({ next: 'Jesus I need You', nextSection: 'Song A · Chorus', nextItem: 'Song A' })
    expect(f.nextSlide?.id).toBe('a1')
  })
  it('the next slide carries what the audience will see, not the operator’s notes, chords or music', () => {
    const n = buildStageFeed(live('w'), list).nextSlide!
    expect(n).toMatchObject({ text: 'Jesus I need You', label: 'Chorus' })
    for (const k of ['notes', 'chords', 'songId', 'music']) expect(n).not.toHaveProperty(k)
    expect(stageSlideOf(list[3])).not.toHaveProperty('action')
  })
  it('inside a song the next slide is the next lyrics, with its section', () => {
    expect(buildStageFeed(live('a1'), list)).toMatchObject({ next: 'Hear now this grace', nextSection: 'Chorus' })
  })
  it('a slide without words is named (a video), and nothing at the end', () => {
    expect(buildStageFeed(live('a2'), list)).toMatchObject({ next: '▶ Announcements', nextSection: 'Clip · Video' })
    const end = buildStageFeed(live('v'), list)
    expect(end).toMatchObject({ next: '', nextSection: '' })
    expect(end.nextSlide).toBeUndefined()
  })
  it('a picture slide next is drawn as a picture, words stay words', () => {
    const pic = buildStageFeed(reduceLive(initialLive, { type: 'goLive', slide: list[3] }), [list[3], list[0]]).nextSlide!
    expect(stageVisual({ text: pic.text, media: pic.media ?? null, elements: pic.elements ?? null, black: false }, null)).toBe('slide')
    const words = buildStageFeed(live('w'), list).nextSlide!
    expect(stageVisual({ text: words.text, media: words.media ?? null, elements: null, black: false }, null)).toBe('text')
  })
  it('the stage window accepts the feed with the next slide and refuses a broken one', () => {
    const f = buildStageFeed(live('w'), list)
    expect(parseStageFeed(JSON.parse(JSON.stringify(f)))).not.toBeNull()
    expect(parseStageFeed({ ...f, nextSlide: { id: '', text: 1 } })).toBeNull()
  })
})
