import { execFileSync } from 'child_process'
import { existsSync, readFileSync } from 'fs'
import { mkdtemp, readdir, rm } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { describe, expect, it, vi } from 'vitest'
vi.mock('electron', () => ({ dialog: {}, BrowserWindow: {} }))
import { COUNTDOWN_DESIGNS, DESIGN_GROUPS, countdownDesign, instantiateDesign, liveLook } from '../src/shared/countdownDesigns'
import { designFromBuiltin, isCustomDesign } from '../src/shared/countdownCustom'
import { FREE_COUNTDOWN_DESIGNS } from '../src/shared/license'
import { fontFaceCss, fontMime, guessFontFace, isFontFile, isFontFileName, sniffFontExt } from '../src/shared/fonts'
import { FontLibrary } from '../src/main/fontLibrary'
import { shrinkArgs, shrinkFile } from '../src/main/shrinkMedia'
import * as scenes from '../src/renderer/src/components/liveCountdowns/themes'

const RES = join(__dirname, '..', 'resources', 'countdowns')
const TTF = Buffer.concat([Buffer.from([0, 1, 0, 0]), Buffer.alloc(400, 3)])
const OTF = Buffer.concat([Buffer.from('OTTO'), Buffer.alloc(400, 4)])
const WOFF2 = Buffer.concat([Buffer.from('wOF2'), Buffer.alloc(400, 5)])

describe('Round 64: premium countdowns', () => {
  const premium = COUNTDOWN_DESIGNS.filter((d) => d.group === 'Premium')
  const live = COUNTDOWN_DESIGNS.filter((d) => d.group === 'Live')

  it('adds 12 photo designs and 5 live ones, every id unique, every group offered', () => {
    expect(premium).toHaveLength(12)
    expect(live).toHaveLength(5)
    expect(new Set(COUNTDOWN_DESIGNS.map((d) => d.id)).size).toBe(COUNTDOWN_DESIGNS.length)
    for (const d of COUNTDOWN_DESIGNS) expect(DESIGN_GROUPS.some((g) => g.id === d.group)).toBe(true)
    // Free keeps the first three; every premium one needs Pro.
    expect(COUNTDOWN_DESIGNS.findIndex((d) => d.group === 'Premium')).toBeGreaterThanOrEqual(FREE_COUNTDOWN_DESIGNS)
  })

  it('every design has a thumbnail; every photo design a checked template with all its digits', () => {
    for (const d of COUNTDOWN_DESIGNS) expect(existsSync(join(RES, 'thumbs', `${d.id}.jpg`)), d.id).toBe(true)
    for (const d of premium) {
      const svg = readFileSync(join(RES, `${d.id}.svg`), 'utf8')
      expect(svg.match(/data-cd="(s1|s10|m1|m10):/g)?.length, d.id).toBe(28)
      expect(svg).not.toMatch(/<script|<foreignObject|\son\w+\s*=/i)
      expect(svg).not.toContain("c2pa:")
      expect(svg).not.toMatch(/href="(?!#|data:image\/)/)
    }
  })

  it('a photo design runs for any length: every timing is filled in', () => {
    for (const d of premium) {
      const tpl = readFileSync(join(RES, `${d.id}.svg`), 'utf8')
      for (const len of [60, 300, 900]) {
        const out = instantiateDesign(tpl, len, { colors: { [d.colors[0]]: '#123456' } }, 'x-')
        expect(out, `${d.id} ${len}`).not.toContain('{{')
        expect(out).toContain('#123456')
      }
    }
    // The 10-minute files move with the length: the ring/bar that ran 600 s runs 300 s in a 5-minute countdown.
    const aurora = instantiateDesign(readFileSync(join(RES, 'p-aurora.svg'), 'utf8'), 300, undefined, 'a-')
    expect(aurora).toContain('dur="300s"')
    expect(aurora).not.toContain('dur="600s"')
  })

  it('live designs: two colours and the words above the time can be changed', () => {
    const d = countdownDesign('live-aurora')!
    expect(d.live).toBe('aurora')
    expect(liveLook(d, undefined)).toEqual({ c1: '#5dffb0', c2: '#4cc9ff', label: '', hue: 0, bright: 100 })
    expect(liveLook(d, { colors: { '#5dffb0': '#ff0000' }, words: { 0: 'Starting soon' } })).toEqual({ c1: '#ff0000', c2: '#4cc9ff', label: 'Starting soon', hue: 0, bright: 100 })
    for (const x of live) {
      const make = (scenes as Record<string, () => { c1: string; c2: string; init: unknown; ring: unknown; draw: unknown }>)[x.live!]
      const a = make(), b = make()
      expect(a).not.toBe(b) // a fresh scene per screen
      expect([a.c1, a.c2]).toEqual(x.colors)
      expect(typeof a.init).toBe('function'); expect(typeof a.ring).toBe('function'); expect(typeof a.draw).toBe('function')
    }
  })

  it('premium designs can be customised in the designer like the others', () => {
    for (const id of ['p-new-year', 'live-stage-beams']) {
      const c = designFromBuiltin(id, { words: { 0: 'WELCOME' } })
      expect(c && isCustomDesign(c), id).toBe(true)
      expect(c!.background.builtin).toBe(id)
    }
  })

  it('the live scenes carry nothing that reaches outside the page', () => {
    const src = readFileSync(join(__dirname, '..', 'src', 'renderer', 'src', 'components', 'liveCountdowns', 'themes.ts'), 'utf8') +
      readFileSync(join(__dirname, '..', 'src', 'renderer', 'src', 'components', 'liveCountdowns', 'engine.ts'), 'utf8')
    expect(src).not.toMatch(/fetch\(|XMLHttpRequest|WebSocket|localStorage|eval\(|new Function|postMessage|location\.|addEventListener\('key/)
  })
})

describe('Round 64: own font files', () => {
  it('knows a font file by its first bytes, never its name', () => {
    expect(sniffFontExt(TTF)).toBe('ttf')
    expect(sniffFontExt(OTF)).toBe('otf')
    expect(sniffFontExt(WOFF2)).toBe('woff2')
    expect(sniffFontExt(Buffer.concat([Buffer.from('wOFF'), Buffer.alloc(20)]))).toBe('woff')
    expect(sniffFontExt(Buffer.from('<html><script>x</script>'))).toBeNull()
  })

  it('guesses the name, weight and style from the file name', () => {
    expect(guessFontFace('Montserrat-SemiBoldItalic.ttf')).toEqual({ family: 'Montserrat', weight: 600, style: 'italic' })
    expect(guessFontFace('OpenSans-Bold.woff2')).toEqual({ family: 'Open Sans', weight: 700, style: 'normal' })
    expect(guessFontFace('Lato Light.otf')).toEqual({ family: 'Lato', weight: 300, style: 'normal' })
    expect(guessFontFace('Church Script.ttf')).toEqual({ family: 'Church Script', weight: 400, style: 'normal' })
  })

  it('file names, types and @font-face rules for every kind', () => {
    for (const f of ['a-400-own1.ttf', 'a-400-own1.otf', 'a-400-own1.woff', 'a-400-latin.woff2']) expect(isFontFileName(f)).toBe(true)
    expect(isFontFileName('a.exe')).toBe(false)
    expect(fontMime('x.ttf')).toBe('font/ttf')
    expect(fontFaceCss([{ family: 'Mine', weight: 400, style: 'normal', file: 'mine-400-own1.otf', range: '' }], (f) => `media://font/${f}`)).toContain('format("opentype")')
  })

  it('adds, shares only with the tick, replaces the same face and removes', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'cd-own-'))
    try {
      let told = 0
      const lib = new FontLibrary(dir, () => { told++ })
      const a = await lib.addOwn({ family: 'Church Script', weight: 400, style: 'normal', bytes: TTF, share: false })
      expect(a).toMatchObject({ own: true, share: false })
      expect(a.file).toMatch(/\.ttf$/)
      expect(isFontFile(a)).toBe(true)
      expect(await lib.faces('Church Script')).toEqual([]) // not ticked: it never goes into an exported design
      const b = await lib.addOwn({ family: 'Church Script', weight: 400, style: 'normal', bytes: OTF, share: true })
      expect((await lib.list()).filter((f) => f.family === 'Church Script')).toEqual([b]) // replaced, old file gone
      expect((await readdir(dir)).filter((f) => f.endsWith('.ttf'))).toEqual([])
      expect((await lib.faces('church script')).map((f) => f.face.file)).toEqual([b.file])
      await expect(lib.addOwn({ family: 'Bad', weight: 400, style: 'normal', bytes: Buffer.from('<svg onload=x>'.padEnd(200)), share: true })).rejects.toThrow(/not a font file/)
      await expect(lib.addOwn({ family: '<b>', weight: 400, style: 'normal', bytes: TTF, share: true })).rejects.toThrow(/name/)
      await expect(lib.addOwn({ family: 'X', weight: 450, style: 'normal', bytes: TTF, share: true })).rejects.toThrow(/weight/)
      expect(await lib.removeOwn(b.file)).toBe(true)
      expect(await lib.list()).toEqual([])
      expect(told).toBe(3)
      // Fonts carried in a design file may now be any font type too.
      expect(await lib.addFaces([{ family: 'Carried', weight: 700, style: 'normal', range: '', bytes: TTF }])).toEqual(['Carried'])
      expect(await lib.removeOwn((await lib.list())[0].file)).toBe(false) // only own fonts are removed this way
    } finally { await rm(dir, { recursive: true, force: true }) }
  })
})

describe('Round 64: a smaller copy of a picture or loop for export', () => {
  it('builds the ffmpeg arguments, stronger on the second try', () => {
    const v0 = shrinkArgs('video', 'in.webm', 'out.mp4', 0), v1 = shrinkArgs('video', 'in.webm', 'out.mp4', 1)
    expect(v0).toContain('-an')
    expect(v0.join(' ')).toContain("scale='min(1920,iw)':-2")
    expect(v1.join(' ')).toContain("scale='min(1280,iw)':-2")
    expect(shrinkArgs('picture', 'in.png', 'out.jpg', 0)).toContain('-frames:v')
  })

  const ff = (() => { try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); return 'ffmpeg' } catch { return null } })()
  it.skipIf(!ff)('makes a real video smaller, or says it cannot', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'cd-shrink-'))
    try {
      const src = join(dir, 'big.mp4')
      execFileSync(ff!, ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=2560x1440:rate=25', '-t', '2', '-c:v', 'libx264', '-crf', '0', '-preset', 'ultrafast', src])
      const big = readFileSync(src).length
      const small = await shrinkFile(ff!, src, 'video', big / 4, dir)
      expect(small.length).toBeLessThan(big / 4)
      expect(small.toString('latin1', 4, 8)).toBe('ftyp')
      await expect(shrinkFile(ff!, src, 'video', 100, dir)).rejects.toThrow(/too large/)
      expect((await readdir(dir)).filter((f) => f.startsWith('leurcast-shrink'))).toEqual([]) // copies cleaned up
    } finally { await rm(dir, { recursive: true, force: true }) }
  }, 120_000)
})
