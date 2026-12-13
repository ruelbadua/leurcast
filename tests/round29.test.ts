import { describe, expect, it } from 'vitest'
import { join } from 'path'
import { APP_NAME, legacyDataFolder } from '../src/shared/appName'
import { ART_STYLES, CUEDECK_COLORS, isArtSpec } from '../src/shared/design'
import { MOTION_LOOPS, motionHtml, motionLayers } from '../src/shared/motionLoops'
import { APPEARANCES, BRAND_WORD_COLORS, styleVars } from '../src/shared/appearance'
import { BRAND_ICON_SVG, BRAND_ICON_URI } from '../src/shared/brand'
import { remotePage } from '../src/main/web/pages'

describe('the name LeurCast', () => {
  it('keeps using the folder of the earlier name, so nobody loses their library', () => {
    const has = (files: string[]) => (p: string) => files.includes(p)
    const ad = '/appdata'
    expect(APP_NAME).toBe('LeurCast')
    expect(legacyDataFolder(ad, has([join(ad, 'Worship Presenter', 'library.db')]))).toBe(join(ad, 'Worship Presenter'))
    expect(legacyDataFolder(ad, has([join(ad, 'worship-presenter', 'library.db')]))).toBe(join(ad, 'worship-presenter'))
    // Once LeurCast has a library of its own, that one wins; a fresh computer gets the LeurCast folder.
    expect(legacyDataFolder(ad, has([join(ad, 'LeurCast', 'library.db'), join(ad, 'Worship Presenter', 'library.db')]))).toBeNull()
    expect(legacyDataFolder(ad, has([]))).toBeNull()
  })
  it('shows LeurCast on the phone remote, with its icon', () => {
    const html = remotePage('n0nce', '')
    expect(html).toContain('<title>LeurCast remote</title>')
    expect(html).toContain(BRAND_ICON_URI)
    expect(html).not.toMatch(/Shepherd/)
    expect(Buffer.from(BRAND_ICON_URI.split(',')[1], 'base64').toString()).toBe(BRAND_ICON_SVG)
  })
})

describe('logo colours follow the theme', () => {
  it('dark words on the light theme, light words on the dark ones', () => {
    for (const a of APPEARANCES) {
      const v = styleVars({ appearance: a.id, accentTheme: 'prism-slate', accentColor: '#4f7cff' } as never)
      const want = BRAND_WORD_COLORS[a.dark ? 'dark' : 'light']
      expect(v['--brand-mark']).toBe(want.mark)
      expect(v['--brand-leur']).toBe(want.leur)
      expect(v['--brand-cast']).toBe(want.cast)
    }
    // Round 99: the LeurCast logos (brand/svg/logo-horizontal-on-light.svg and -on-dark.svg)
    expect(BRAND_WORD_COLORS.light).toEqual({ mark: '#1e88d9', leur: '#0f141c', cast: '#1e88d9' })
    expect(BRAND_WORD_COLORS.dark).toEqual({ mark: '#ffffff', leur: '#ffffff', cast: '#a9bbd0' })
  })
})

describe('the LeurCast slide background', () => {
  it('is the first choice in Generate', () => {
    expect(ART_STYLES[0]).toEqual({ id: 'cuedeck', label: 'LeurCast' })
    expect(isArtSpec({ style: 'cuedeck', colors: CUEDECK_COLORS, seed: 1 })).toBe(true)
  })
  it('is a motion loop too (the first), with its three rings and a ripple', () => {
    expect(MOTION_LOOPS[0].id).toBe('cuedeck')
    const l = motionLayers('cuedeck')!
    expect(l.layers.filter((x) => x.includes('ml-breathe'))).toHaveLength(3)
    expect(l.layers.some((x) => x.includes('ml-ring'))).toBe(true)
    expect(motionHtml('cuedeck', true)).toContain('ml-still')
    expect(new Set(MOTION_LOOPS.map((m) => m.id)).size).toBe(MOTION_LOOPS.length)
  })
})
