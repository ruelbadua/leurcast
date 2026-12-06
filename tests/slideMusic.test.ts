import { describe, expect, it } from 'vitest'
import { isSlideMusic, parseNewItem, parsePresentationInput } from '../src/shared/validate'
import { liveSlideOf } from '../src/shared/slideElements'
import { DEFAULT_FORMAT } from '../src/shared/format'

const pres = (music: unknown) => ({
  title: 'Music', category: 'other' as const, isTemplate: false, background: '#000000', backgroundMedia: null, format: { ...DEFAULT_FORMAT },
  slides: [{ id: 'one', name: 'One', background: null, media: null, playback: null, notes: '', elements: [], ...(music ? { music } : {}) }]
})

describe('slide background music', () => {
  it('accepts play and stop, refuses bad values', () => {
    expect(isSlideMusic({ assetId: 4, title: 'Intro', action: 'play', volume: 60 })).toBe(true)
    expect(isSlideMusic({ assetId: 0, title: '', action: 'stop' })).toBe(true)
    expect(isSlideMusic({ assetId: 0, title: 'x', action: 'play' })).toBe(false)
    expect(isSlideMusic({ assetId: 4, title: 'x', action: 'loud' })).toBe(false)
    expect(isSlideMusic({ assetId: 4, title: 'x', action: 'play', volume: 101 })).toBe(false)
    expect(isSlideMusic({ assetId: 1.5, title: 'x', action: 'play' })).toBe(false)
  })
  it('is kept on presentation slides, saved, and carried to the screen slide', async () => {
    const music = { assetId: 7, title: 'Pad', action: 'play' as const, volume: 70 }
    const ok = parsePresentationInput(pres(music))
    expect(ok.ok).toBe(true)
    expect(parsePresentationInput(pres({ ...music, action: 'nope' })).ok).toBe(false)
    if (!ok.ok) return
    const { testDb } = await import('./helpers')
    const { createPresentation, getPresentation } = await import('../src/main/presentationRepo')
    const db = testDb()
    const got = getPresentation(db, createPresentation(db, ok.value).id)!
    expect(got.slides[0].music).toEqual(music)
    expect(liveSlideOf(got, got.slides[0]).music).toEqual(music)
  })
  it('is kept on a custom text slide added to a service', () => {
    const r = parseNewItem({ type: 'slide', title: 'Welcome', text: 'Hi', background: '#000000', music: { assetId: 3, title: 'Song', action: 'play' } })
    expect(r.ok && r.value.type === 'slide' && r.value.music?.assetId).toBe(3)
  })
})
