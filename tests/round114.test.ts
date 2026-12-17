import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { clampRound, formatNumber, parseNumberInput } from '../src/shared/numberInput'

describe('Round 114: value boxes beside the sliders', () => {
  it('reads typed numbers with units, signs and decimal commas', () => {
    expect(parseNumberInput('45', -180, 180)).toBe(45)
    expect(parseNumberInput('-12°', -180, 180)).toBe(-12)
    expect(parseNumberInput('−30', -180, 180)).toBe(-30) // the minus sign a keyboard layout may type
    expect(parseNumberInput(' 75 % ', 5, 100)).toBe(75)
    expect(parseNumberInput('0,25 em', -0.1, 0.5, 2)).toBe(0.25)
    expect(parseNumberInput('1.333', 0.8, 2.5, 2)).toBe(1.33)
    expect(parseNumberInput('.5', 0, 1, 2)).toBe(0.5)
    expect(parseNumberInput('12px', 0, 40)).toBe(12)
  })

  it('keeps typed values inside the allowed range and ignores text', () => {
    expect(parseNumberInput('400', -180, 180)).toBe(180)
    expect(parseNumberInput('2', 5, 100)).toBe(5)
    expect(parseNumberInput('abc', 0, 40)).toBeNull()
    expect(parseNumberInput('', 0, 40)).toBeNull()
    expect(parseNumberInput('1-2', 0, 40)).toBeNull()
    expect(clampRound(-0.001, -1, 1, 2)).toBe(0)
    expect(formatNumber(1.2, 2)).toBe('1.20')
    expect(formatNumber(7, 0)).toBe('7')
  })

  it('every slider the request named has a value box', () => {
    const fmt = readFileSync('src/renderer/src/operator/FormatControls.tsx', 'utf8')
    for (const l of ['Line spacing', 'Safe margin', 'Letter spacing', 'Transparency']) expect(fmt).toContain(`<FormatSlider label="${l}"`)
    expect(fmt).toContain('<NumberBox label="Text size"')
    const fx = readFileSync('src/renderer/src/operator/ObjectControls.tsx', 'utf8')
    for (const l of ['Opacity', 'Rotate', 'Shadow', 'Glow', 'Outline']) expect(fx).toContain(`<Slider exact label="${l}"`)
    const shell = readFileSync('src/renderer/src/operator/EditorShell.tsx', 'utf8')
    expect(shell).toContain('<NumberBox label={label}')
  })
})
