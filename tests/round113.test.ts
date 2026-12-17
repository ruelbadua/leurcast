import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { MAX_FONT_SCALE, parseFormatPatch, parseSizeInput, SIZE_SLIDER_MAX, sizeToSlider, sliderToSize } from '../src/shared/format'

describe('Round 113 (raised to 2000% in Round 114): text size', () => {
  it('stores sizes up to 2000% and refuses more', () => {
    expect(MAX_FONT_SCALE).toBe(2000)
    expect(parseFormatPatch({ fontScale: 1000 })).toEqual({ fontScale: 1000 })
    expect(parseFormatPatch({ fontScale: 750 })).toEqual({ fontScale: 750 })
    expect(parseFormatPatch({ fontScale: 2000 })).toEqual({ fontScale: 2000 })
    expect(parseFormatPatch({ fontScale: 2001 })).toBeNull()
    expect(parseFormatPatch({ fontScale: 14 })).toBeNull()
  })

  it('slider: 1% steps to 200%, 5% to 1000%, 10% to 2000%, both ends reachable', () => {
    expect(sliderToSize(0)).toBe(15)
    expect(sliderToSize(SIZE_SLIDER_MAX)).toBe(2000)
    expect(sliderToSize(sizeToSlider(1000))).toBe(1000)
    expect(sliderToSize(sizeToSlider(1000) + 1)).toBe(1010)
    expect(SIZE_SLIDER_MAX).toBe(445)
    expect(sliderToSize(sizeToSlider(100))).toBe(100)
    expect(sliderToSize(sizeToSlider(100) + 1)).toBe(101)
    expect(sliderToSize(sizeToSlider(200))).toBe(200)
    expect(sliderToSize(sizeToSlider(200) + 1)).toBe(205)
    // Every position gives a different size, going up (no dead spots, no jumps back).
    let last = 0
    for (let p = 0; p <= SIZE_SLIDER_MAX; p++) { const v = sliderToSize(p); expect(v).toBeGreaterThan(last); last = v }
    // Old values and values out of range still place the knob sensibly.
    expect(sizeToSlider(5000)).toBe(SIZE_SLIDER_MAX)
    expect(sizeToSlider(1)).toBe(0)
  })

  it('typed sizes are read, rounded and kept in range', () => {
    expect(parseSizeInput('250')).toBe(250)
    expect(parseSizeInput(' 333 % ')).toBe(333)
    expect(parseSizeInput('99.6')).toBe(100)
    expect(parseSizeInput('5000')).toBe(2000)
    expect(parseSizeInput('3')).toBe(15)
    expect(parseSizeInput('big')).toBeNull()
    expect(parseSizeInput('')).toBeNull()
  })

  it('the Size control has the slider and the typing box', () => {
    const src = readFileSync('src/renderer/src/operator/FormatControls.tsx', 'utf8')
    expect(src).toContain('testId="text-size"')
    expect(src).toContain('data-text-size-slider')
    expect(src).toContain('max={SIZE_SLIDER_MAX}')
  })
})
