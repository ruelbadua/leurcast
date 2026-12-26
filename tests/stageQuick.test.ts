import { describe, expect, it } from 'vitest'
import { BUILTIN_LAYOUTS, DEFAULT_STAGE_QUICK, quickLayouts, stageShortName } from '../src/shared/stage'
import { validateSetting } from '../src/shared/validate'

const mine = { ...BUILTIN_LAYOUTS[0], id: 'custom:1', name: 'Youth night with countdown' }

describe('quick stage layout buttons', () => {
  it('shows the five usual layouts until the operator chooses', () => {
    expect(quickLayouts([], undefined).map(stageShortName)).toEqual(['Lyrics', 'Full song', 'Chords', 'Slides', 'Sermon'])
    expect(DEFAULT_STAGE_QUICK).toHaveLength(5)
  })
  it('keeps the chosen order, skips deleted layouts, and shortens long names', () => {
    expect(quickLayouts([mine], ['builtin:sermon', 'custom:gone', 'custom:1']).map(stageShortName)).toEqual(['Sermon', 'Youth night wit…'])
  })
  it('accepts up to six distinct layouts', () => {
    expect(validateSetting('stageQuick', ['a', 'b']).ok).toBe(true)
    expect(validateSetting('stageQuick', ['a', 'a']).ok).toBe(false)
    expect(validateSetting('stageQuick', ['1', '2', '3', '4', '5', '6', '7']).ok).toBe(false)
  })
})
