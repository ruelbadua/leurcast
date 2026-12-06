import { describe, expect, it } from 'vitest'
import { DEFAULT_FORMAT, extraTextCss, listText, parseFormatPatch, textBox } from '../src/shared/format'

describe('Canva-style text options', () => {
  it('validates the new fields', () => {
    expect(parseFormatPatch({ opacity: 50, dir: 'rtl', vertical: true, justify: true, effect: 'neon', effectColor: '#00ff00', list: 'number' })).not.toBeNull()
    expect(parseFormatPatch({ opacity: 5 })).toBeNull()
    expect(parseFormatPatch({ dir: 'up' })).toBeNull()
    expect(parseFormatPatch({ effect: 'sparkle' })).toBeNull()
    expect(parseFormatPatch({ effectColor: 'red' })).toBeNull()
    expect(parseFormatPatch({ list: 'dash' })).toBeNull()
  })
  it('turns them into CSS', () => {
    const css = extraTextCss({ ...DEFAULT_FORMAT, opacity: 40, dir: 'rtl', vertical: true, justify: true, effect: 'hollow' })
    expect(css).toMatchObject({ opacity: 0.4, writingMode: 'vertical-rl', textAlign: 'justify', textAlignLast: 'center', color: 'transparent' })
    expect(String(css.WebkitTextStroke)).toContain('#ffffff')
    expect(extraTextCss({ ...DEFAULT_FORMAT, effect: 'neon', effectColor: '#00ff00' }).textShadow).toContain('#00ff00')
    expect(extraTextCss({ ...DEFAULT_FORMAT, opacity: 100 })).not.toHaveProperty('opacity')
  })
  it('draws the Background effect as a highlight behind each line', () => {
    expect(textBox({ ...DEFAULT_FORMAT, effect: 'background', effectColor: '#112233' })).toMatchObject({ style: 'lines', background: '#112233' })
    expect(textBox({ ...DEFAULT_FORMAT, effect: 'background', boxColor: '#000000', boxOpacity: 50 })?.style).toBe('block')
  })
  it('numbers or bullets the lines that have words', () => {
    expect(listText('One\n\nTwo\nThree', 'number')).toBe('1. One\n\n2. Two\n3. Three')
    expect(listText('<b>Bold</b>\n<i></i>', 'bullet')).toBe('• <b>Bold</b>\n<i></i>')
    expect(listText('Same', 'none')).toBe('Same')
  })
})

describe('Round 45 text directions', () => {
  it('accepts every direction and refuses others; a cleared setting is skipped', async () => {
    const { TEXT_ORIENTS } = await import('../src/shared/format')
    expect(TEXT_ORIENTS).toHaveLength(10)
    for (const o of TEXT_ORIENTS) expect(parseFormatPatch({ orient: o })).toEqual({ orient: o })
    expect(parseFormatPatch({ orient: 'diagonal' })).toBeNull()
    expect(parseFormatPatch({ orient: undefined, dir: undefined, color: '#ffffff' })).toEqual({ color: '#ffffff' })
  })
  it('forces the reading order only when one is chosen', () => {
    expect(extraTextCss({ ...DEFAULT_FORMAT })).not.toHaveProperty('direction')
    expect(extraTextCss({ ...DEFAULT_FORMAT, orient: 'ltr' })).toMatchObject({ direction: 'ltr', unicodeBidi: 'bidi-override' })
    expect(extraTextCss({ ...DEFAULT_FORMAT, orient: 'rtl' })).toMatchObject({ direction: 'rtl', unicodeBidi: 'bidi-override' })
  })
  it('lays out and turns each direction', async () => {
    const { orientCss, orientRotation, textOrient, isVerticalOrient } = await import('../src/shared/format')
    expect(orientCss('ttb')).toMatchObject({ writingMode: 'vertical-rl', textOrientation: 'mixed' })
    expect(orientCss('stacked')).toMatchObject({ writingMode: 'vertical-lr', textOrientation: 'upright' })
    expect(orientCss('vertical')).toMatchObject({ writingMode: 'vertical-rl', textOrientation: 'upright' })
    expect([orientRotation('btt'), orientRotation('up'), orientRotation('down'), orientRotation('angleCcw'), orientRotation('angleCw'), orientRotation('ltr')]).toEqual([180, 180, 0, -45, 45, 0])
    expect(isVerticalOrient('up') && !isVerticalOrient('angleCw')).toBe(true)
    // Round 44 settings still read the same way
    expect(textOrient({ ...DEFAULT_FORMAT, vertical: true })).toBe('ttb')
    expect(textOrient({ ...DEFAULT_FORMAT, dir: 'rtl' })).toBe('rtl')
  })
})
