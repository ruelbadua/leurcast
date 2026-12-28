import { describe, expect, it } from 'vitest'
import { parseOutline } from '../src/shared/remote'
import { largestFit } from '../src/shared/textFit'

describe('Round 225: words that are too long, on every screen', () => {
  it('words that fit keep the chosen size; longer ones get the largest size that fits', () => {
    expect(largestFit(98, () => true)).toBe(98)
    for (const room of [97, 60, 31, 9, 8]) expect(largestFit(98, (px) => px <= room)).toBe(room)
  })
  it('stops at the smallest size, and never makes a small size larger', () => {
    expect(largestFit(98, () => false)).toBe(8)
    expect(largestFit(6, () => false)).toBe(6)
  })
  it('the slide list for phones and the desk carries the mark, and only a real one', () => {
    const s = { id: 'a', label: 'Verse 1', group: 'Song', text: 'words' }
    expect(parseOutline([{ ...s, tooLong: true }])?.[0].tooLong).toBe(true)
    for (const tooLong of [false, 'yes', 1, undefined]) expect(parseOutline([{ ...s, tooLong }])?.[0]).not.toHaveProperty('tooLong')
  })
})
