import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { designFilter, isMotionDesign, newMotionDesign, retime, SVG_MOTIONS, swapColors, colorsIn } from '../src/shared/motionDesigns'
import { isMotionId } from '../src/shared/motionLoops'
import { parseBackgroundMedia } from '../src/shared/media'
import { mapSettingsMedia } from '../src/shared/backup'
import { validateSetting } from '../src/shared/validate'

const dir = join(__dirname, '../resources/motion')

describe('built-in motion designs', () => {
  it('ships every design with a thumbnail, and none has anything that runs or reaches outside', () => {
    expect(SVG_MOTIONS.length).toBe(22)
    for (const m of SVG_MOTIONS) {
      expect(existsSync(join(dir, 'thumbs', `${m.id}.jpg`)), m.id).toBe(true)
      const s = readFileSync(join(dir, `${m.id}.svg`), 'utf8')
      expect(s, m.id).not.toMatch(/<script|<foreignObject|\son\w+\s*=|javascript:|@import/i)
      expect(s, m.id).not.toMatch(/href\s*=\s*"(?!#|data:image\/)/i)
    }
  })

  it('knows every kind of motion id', () => {
    expect(isMotionId('aurora')).toBe(true)
    expect(isMotionId('svg-event-aurora')).toBe(true)
    expect(isMotionId('svg-nope')).toBe(false)
    expect(isMotionId('a-12')).toBe(true)
    expect(isMotionId('a-0')).toBe(false)
    expect(isMotionId('u-abcd1234')).toBe(true)
    expect(isMotionId('u-AB')).toBe(false)
    expect(parseBackgroundMedia({ assetId: 0, kind: 'motion', motion: 'svg-dark-light-tunnel', dim: 20, fit: 'cover' })?.motion).toBe('svg-dark-light-tunnel')
  })
})

describe('motion design changes', () => {
  it('changes speed for SVG timings and CSS animations alike', () => {
    const svg = '<animate dur="4s" begin="1.5s;x.end+2s"/><animate dur="10"/><animate dur="indefinite"/><g style="animation: spin 8s linear infinite"/>'
    const r = retime(svg, 200)
    expect(r).toContain('dur="2s"'); expect(r).toContain('begin="0.75s;x.end+1s"'); expect(r).toContain('dur="5"'); expect(r).toContain('dur="indefinite"'); expect(r).toContain('spin 4s linear')
    expect(retime(svg, 100)).toBe(svg)
    expect(retime('<style>.a{animation-duration:3s;animation-delay:-1s}</style>', 50)).toBe('<style>.a{animation-duration:6s;animation-delay:-2s}</style>')
  })

  it('swaps colours all at once and lists them', () => {
    expect(swapColors('#AABBCC #112233', { '#aabbcc': '#112233', '#112233': '#aabbcc' })).toBe('#112233 #aabbcc')
    expect(colorsIn('#111111 #222222 #111111 url(data:image/png;base64,#333333)')).toEqual(['#111111', '#222222'])
    expect(designFilter({ hue: 30, saturation: 100, brightness: 120 })).toBe('hue-rotate(30deg) brightness(120%)')
  })

  it('checks a saved design', () => {
    const d = newMotionDesign('svg-event-aurora', 'Mine')
    expect(isMotionDesign(d, isMotionId)).toBe(true)
    expect(isMotionDesign({ ...d, base: 'u-abcdef' }, isMotionId)).toBe(false) // never another own design
    expect(isMotionDesign({ ...d, speed: 1000 }, isMotionId)).toBe(false)
    expect(isMotionDesign({ ...d, colors: { red: '#000000' } }, isMotionId)).toBe(false)
    expect(isMotionDesign({ ...d, overlay: 'fireworks' }, isMotionId)).toBe(false)
    expect(validateSetting('motionDesigns', [d]).ok).toBe(true)
    expect(validateSetting('motionDesigns', [d, d]).ok).toBe(false)
  })

  it('backups carry imported loops under designs and the countdown', () => {
    const d = { ...newMotionDesign('a-5', 'From a file'), id: 'u-aaaa1111' }
    const gone = { ...newMotionDesign('a-6', 'Gone'), id: 'u-bbbb2222' }
    const out = mapSettingsMedia({ motionDesigns: [d, gone], countdown: { bgAssetId: null, bgMotion: 'a-5' } }, (id) => (id === 5 ? 50 : null))
    expect((out.motionDesigns as { base: string }[]).map((x) => x.base)).toEqual(['a-50'])
    expect((out.countdown as { bgMotion: string }).bgMotion).toBe('a-50')
  })
})
