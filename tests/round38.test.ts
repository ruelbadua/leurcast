import { describe, expect, it } from 'vitest'
import { DEFAULT_UI, normalizeUiPrefs } from '../src/shared/uiPrefs'
import { ACTION_BY_ID } from '../src/shared/shortcuts'

describe('Prepare and Service modes', () => {
  it('start in Prepare, remember Service, and read anything else as Prepare', () => {
    expect(DEFAULT_UI.serviceMode).toBe(false)
    expect(normalizeUiPrefs({ ...DEFAULT_UI, serviceMode: true }).serviceMode).toBe(true)
    expect(normalizeUiPrefs({ ...DEFAULT_UI, serviceMode: 'yes' as never }).serviceMode).toBe(false)
    expect(normalizeUiPrefs({}).serviceMode).toBe(false) // saved before this version
  })
})

describe('one way to clear the screen', () => {
  it('End Live has a key now that its second button is gone (Shift+C), and still asks first', () => {
    expect(ACTION_BY_ID.clearAll.defaults).toEqual(['Shift+C'])
    expect(ACTION_BY_ID.clearAll.dangerous).toBe(true)
  })
})
