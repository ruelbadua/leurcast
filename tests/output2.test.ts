import { describe, expect, it } from 'vitest'
import { chooseOutput2Target, DEFAULT_OUTPUT2, isOutput2Settings } from '../src/shared/output2'
import { DEFAULT_SETTINGS, validateSetting } from '../src/shared/validate'

const D = (...ids: number[]) => ids.map((id) => ({ id }))

describe('second audience screen placement', () => {
  it('automatically takes a display that is not the main, audience or stage one', () => {
    expect(chooseOutput2Target(D(1, 2, 3, 4), 1, 2, 3, null, false)).toEqual({ displayId: 4, fullscreen: true, warning: null })
    expect(chooseOutput2Target(D(1, 2, 3), 1, 2, null, null, false)).toEqual({ displayId: 3, fullscreen: true, warning: null })
  })
  it('falls back to a window on the main display, saying why, when nothing is free', () => {
    const r = chooseOutput2Target(D(1, 2, 3), 1, 2, 3, null, false)
    expect(r).toMatchObject({ displayId: 1, fullscreen: false })
    expect(r.warning).toMatch(/no free display/)
    expect(chooseOutput2Target(D(1), 1, null, null, null, false)).toEqual({ displayId: 1, fullscreen: false, warning: null })
  })
  it('honours a chosen display, but never covers the audience or stage screen', () => {
    expect(chooseOutput2Target(D(1, 2, 3), 1, 2, null, 3, false)).toEqual({ displayId: 3, fullscreen: true, warning: null })
    expect(chooseOutput2Target(D(1, 2, 3), 1, 2, null, 2, false).warning).toMatch(/same display as the audience/)
    expect(chooseOutput2Target(D(1, 2, 3), 1, 2, 3, 3, false).warning).toMatch(/same display as the stage/)
    expect(chooseOutput2Target(D(1, 2), 1, 2, null, 9, false).warning).toMatch(/not connected/)
    expect(chooseOutput2Target(D(1, 2, 3), 1, 2, null, 3, true)).toEqual({ displayId: 3, fullscreen: false, warning: null })
  })
  it('validates its settings', () => {
    expect(DEFAULT_SETTINGS.output2).toEqual(DEFAULT_OUTPUT2)
    expect(validateSetting('output2', { displayId: 5, look: 'words', wordsScale: 150 }).ok).toBe(true)
    expect(isOutput2Settings({ displayId: null, look: 'party', wordsScale: 100 })).toBe(false)
    expect(isOutput2Settings({ displayId: null, look: 'mirror', wordsScale: 500 })).toBe(false)
  })
})

describe('Round 69: Put the second screen back in full screen', () => {
  const D = (...ids: number[]) => ids.map((id) => ({ id }))
  it('with the audience on the only other display, asking for full screen uses the main display (it did nothing before)', () => {
    expect(chooseOutput2Target(D(1, 2), 1, 2, null, null, false).fullscreen).toBe(false)
    const r = chooseOutput2Target(D(1, 2), 1, 2, null, null, false, true)
    expect(r).toMatchObject({ displayId: 1, fullscreen: true })
    expect(r.warning).toMatch(/Esc/)
  })
  it('one display only: asked → full screen on it', () => {
    expect(chooseOutput2Target(D(1), 1, null, null, null, false, true)).toMatchObject({ displayId: 1, fullscreen: true })
  })
  it('the main display chosen in Settings: full screen there when asked', () => {
    expect(chooseOutput2Target(D(1, 2), 1, null, null, 1, false, true)).toEqual({ displayId: 1, fullscreen: true, warning: null })
  })
  it('never covers the audience or stage display, and a free display still comes first', () => {
    expect(chooseOutput2Target(D(1, 2), 1, 2, null, 2, false, true).fullscreen).toBe(false)
    expect(chooseOutput2Target(D(1, 2, 3), 1, 2, null, null, false, true)).toEqual({ displayId: 3, fullscreen: true, warning: null })
    expect(chooseOutput2Target(D(1), 1, 1, null, null, false, true).fullscreen).toBe(false)
  })
  it('Move to a window still wins', () => {
    expect(chooseOutput2Target(D(1, 2), 1, 2, null, null, true, false).fullscreen).toBe(false)
  })
})
