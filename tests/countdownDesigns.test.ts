import { describe, expect, it } from 'vitest'
import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { COUNTDOWN_DESIGNS, designFile, digitsFor, instantiateDesign, isDesignLook, parseDigitTag, prefixIds, recolor } from '../src/shared/countdownDesigns'
import { DEFAULT_COUNTDOWN, isCountdown } from '../src/shared/validate'


const dir = join(__dirname, '../resources/countdowns')
const load = (f: string): string => readFileSync(join(dir, `${f}.svg`), 'utf8')

describe('built-in countdown designs', () => {
  it('ships a template and a thumbnail for every design', () => {
    for (const d of COUNTDOWN_DESIGNS.filter((x) => !x.live)) {
      expect(existsSync(join(dir, `${d.id}.svg`)), d.id).toBe(true)
      expect(existsSync(join(dir, 'thumbs', `${d.id}.jpg`)), d.id).toBe(true)
      if (d.short) expect(existsSync(join(dir, `${d.id}-short.svg`)), d.id).toBe(true)
    }
  })

  it('templates carry nothing that runs and no outside links', () => {
    for (const d of COUNTDOWN_DESIGNS.filter((x) => !x.live)) for (const f of d.short ? [d.id, `${d.id}-short`] : [d.id]) {
      const s = load(f)
      expect(s).not.toMatch(/<script|<foreignObject|\son\w+\s*=|javascript:|<style/i)
      expect(s).not.toMatch(/href="(?!#|data:image\/)/)
    }
  })

  it('every template can show every digit for 1, 3, 5, 10 and 15 minutes', () => {
    for (const d of COUNTDOWN_DESIGNS.filter((x) => !x.live)) for (const len of [60, 180, 300, 600, 900]) {
      const s = load(designFile(d, len))
      const tags = [...s.matchAll(/data-cd="([^"]+)"/g)].map((m) => parseDigitTag(m[1])!)
      const has = (place: string, n: number): boolean => tags.some((t) => t.place === place && t.digits.includes(n))
      // Text digits a template lacks are copied when shown; shapes (seven segments) must already list every digit.
      const shapes = /<polygon[^>]*data-cd=/.test(s)
      for (let sec = len; sec >= 0; sec -= 7) {
        const dg = digitsFor(sec)
        for (const place of ['s1', 's10', 'm1'] as const) if (shapes) expect(has(place, dg[place]), `${d.id} ${len} ${place}=${dg[place]}`).toBe(true)
        expect(tags.some((t) => t.place === 's1'), d.id).toBe(true)
      }
    }
  })

  it('fills in the timings for the chosen length, with key times always climbing', () => {
    const s = instantiateDesign(load('night'), 60, undefined, 'x-')
    expect(s).not.toMatch(/\{\{/)
    for (const m of s.matchAll(/keyTimes="([^"]*)"/g)) {
      const v = m[1].split(';').map(Number)
      for (let i = 1; i < v.length; i++) expect(v[i]).toBeGreaterThan(v[i - 1])
      expect(v[0]).toBeGreaterThanOrEqual(0); expect(v[v.length - 1]).toBeLessThanOrEqual(1)
    }
    expect(s).toMatch(/dur="60s"/)
    expect(instantiateDesign(load('night'), 900, undefined, 'x-')).toMatch(/dur="900s"/)
  })

  it('changes colours and words, and prefixes ids', () => {
    const s = instantiateDesign(load('ring'), 300, { colors: { '#ff1744': '#123456' }, words: { 0: 'WELCOME <3' } }, 'p1-')
    expect(s).toContain('#123456')
    expect(s.toLowerCase()).not.toContain('#ff1744')
    expect(s).toContain('WELCOME &lt;3')
    expect(s).not.toContain('STARTING SOON')
    expect(prefixIds('<g id="a" fill="url(#a)"/><use href="#a"/>', 'z-')).toBe('<g id="z-a" fill="url(#z-a)"/><use href="#z-a"/>')
    expect(recolor('#ABCDEF #abcdef', { '#abcdef': '#000000' })).toBe('#000000 #000000')
  })

  it('digits for a time', () => {
    expect(digitsFor(905)).toEqual({ m10: 1, m1: 5, s10: 0, s1: 5 })
    expect(digitsFor(59)).toEqual({ m10: 0, m1: 0, s10: 5, s1: 9 })
  })

  it('checks a saved look and design', () => {
    expect(isDesignLook({ colors: { '#ff1744': '#00ff00' }, words: { 1: 'MINS' } })).toBe(true)
    expect(isDesignLook({ colors: { red: '#00ff00' } })).toBe(false)
    expect(isDesignLook({ words: { x: 'a' } })).toBe(false)
    const cd = DEFAULT_COUNTDOWN
    expect(isCountdown({ ...cd, design: 'ring', designLook: { words: { 0: 'SOON' } } })).toBe(true)
    expect(isCountdown({ ...cd, design: 'nope' })).toBe(false)
    expect(isCountdown({ ...cd, design: null })).toBe(true)
  })
})
