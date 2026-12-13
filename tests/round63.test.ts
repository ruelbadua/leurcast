import { mkdtemp, readFile, rm, writeFile } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { describe, expect, it, vi } from 'vitest'
vi.mock('electron', () => ({ dialog: {}, BrowserWindow: {} }))
import { isCustomDesign, newDesign, newElement, type CdBackground, type CustomCountdownDesign } from '../src/shared/countdownCustom'
import { CD_PACK_FORMAT, designFontFamilies, isVideoLoopName, MOTION_FILE_SLOT, packDesign, packDesigns, unpackDesign, unpackFile } from '../src/shared/countdownExchange'
import { packCountdownDesigns, readCountdownFile } from '../src/main/exchange'
import { FontLibrary } from '../src/main/fontLibrary'
import { ensureDirs, importFiles } from '../src/main/mediaFiles'
import { getAsset } from '../src/main/mediaRepo'
import { testDb } from './helpers'

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')
// The start of an MP4 file (the media library checks the first bytes), then filler.
const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypisom'), Buffer.alloc(200, 7)])
const WOFF2 = (n: number) => Buffer.concat([Buffer.from('wOF2'), Buffer.alloc(300, n)])
const b64 = (b: Buffer | string) => Buffer.from(b).toString('base64')
const bg = (over: Partial<CdBackground>): CdBackground => ({ kind: 'gradient', color: '#000000', color2: '#111111', angle: 0, assetId: null, motion: null, dim: 15, ...over })
const withFont = (name: string, font: string, over: Partial<CustomCountdownDesign> = {}) =>
  newDesign(name, { elements: [newElement('text', { text: 'Welcome', fontFamily: font }), newElement('timer', { fontFamily: 'Verdana' }), newElement('shape', { fontFamily: 'Ignored Font' })], ...over })
const offline = (async () => { throw new Error('offline') }) as unknown as typeof fetch

describe('Round 63: several countdown designs in one file', () => {
  it('a pack comes back as separate designs with new ids, in order', () => {
    const a = newDesign('Advent'), b = newDesign('Easter'), c = newDesign('Harvest')
    const text = packDesigns([{ design: a }, { design: b }, { design: c }])
    expect(JSON.parse(text).format).toBe(CD_PACK_FORMAT)
    const r = unpackFile(text)
    expect(r.map((x) => x.design.name)).toEqual(['Advent', 'Easter', 'Harvest'])
    for (const x of r) { expect(isCustomDesign(x.design)).toBe(true); expect([a.id, b.id, c.id]).not.toContain(x.design.id) }
    // a single-design file still reads as one
    expect(unpackFile(packDesign(a))).toHaveLength(1)
    expect(() => unpackDesign(text)).toThrow(/several/)
  })

  it('skips a damaged design in a pack with a note, and refuses packs that are empty, all damaged or newer', () => {
    const p = JSON.parse(packDesigns([{ design: newDesign('Good') }, { design: newDesign('Broken') }]))
    p.items[1].design.elements = 'nonsense'
    const r = unpackFile(JSON.stringify(p))
    expect(r.map((x) => x.design.name)).toEqual(['Good'])
    expect(r[0].notes.join(' ')).toMatch(/1 design in the file was damaged/)
    expect(() => unpackFile(JSON.stringify({ ...p, items: [] }))).toThrow(/no countdown designs/)
    expect(() => unpackFile(JSON.stringify({ ...p, items: [p.items[1]] }))).toThrow(/damaged/)
    expect(() => unpackFile(JSON.stringify({ ...p, version: 2 }))).toThrow(/newer LeurCast/)
  })
})

describe('Round 63: fonts and video loops inside design files', () => {
  it('lists the fonts a design writes with, and keeps only sound font faces of those fonts', () => {
    const d = withFont('Fonts', 'Montserrat')
    expect(designFontFamilies(d)).toEqual(['Montserrat', 'Verdana'])
    const face = { family: 'Montserrat', weight: 400, style: 'normal' as const, range: 'U+0000-00FF, U+0131', base64: b64(WOFF2(1)) }
    const r = unpackDesign(packDesign(d, { fonts: [
      face,
      { ...face, family: 'Not Used' }, // a font the design does not use
      { ...face, weight: 450.5 }, // not a weight
      { ...face, range: 'url(evil)' }, // not a character range
      { ...face, base64: 'not base64!' },
      { ...face, family: '<script>' }
    ] }))
    expect(r.fonts).toEqual([face])
  })

  it('a video used as a motion loop travels as a file', () => {
    expect(isVideoLoopName('Walk-in.mp4')).toBe(true)
    expect(isVideoLoopName('Glow.svg')).toBe(false)
    const r = unpackDesign(packDesign(newDesign('Video loop', { background: bg({ kind: 'motion', motion: 'a-9' }) }), { motionFile: { name: 'Walk-in.mp4', base64: b64(MP4) } }))
    expect(r.motionFile?.name).toBe('Walk-in.mp4')
    expect(r.design.background.motion).toBe(MOTION_FILE_SLOT)
  })

  it('exports a pack with pictures, a video loop and library fonts once, and imports it on another computer', async () => {
    const root = await mkdtemp(join(tmpdir(), 'cd63-'))
    try {
      // this computer: a picture and a video in the media library, a Google font in the font library
      const db = testDb()
      const dirs = await ensureDirs(join(root, 'here'))
      await writeFile(join(root, 'Sunrise.png'), PNG); await writeFile(join(root, 'Walk-in.mp4'), MP4)
      const added = (await importFiles(db, dirs, [join(root, 'Sunrise.png'), join(root, 'Walk-in.mp4')])).added
      const pic = added.find((a) => a.type === 'image')!, vid = added.find((a) => a.type === 'video')!
      const fonts = new FontLibrary(join(root, 'here-fonts'), () => {}, offline)
      expect(await fonts.addFaces([{ family: 'Montserrat', weight: 400, style: 'normal', range: 'U+0000-00FF', bytes: WOFF2(1) }, { family: 'Montserrat', weight: 700, style: 'normal', range: 'U+0000-00FF', bytes: WOFF2(2) }])).toEqual(['Montserrat'])
      const designs = [
        withFont('Picture one', 'Montserrat', { background: bg({ kind: 'image', assetId: pic.id, assetKind: 'image' }) }),
        withFont('Picture two', 'Montserrat', { background: bg({ kind: 'image', assetId: pic.id, assetKind: 'image' }) }),
        withFont('Video loop', 'Our Church Sans', { background: bg({ kind: 'motion', motion: `a-${vid.id}` }) })
      ]
      const pack = await packCountdownDesigns(db, dirs, designs, [], fonts)
      expect(pack.count).toBe(3)
      const file = JSON.parse(pack.text)
      expect(file.items.map((i: { fonts?: unknown[] }) => i.fonts?.length ?? 0)).toEqual([2, 0, 0]) // the faces go in once
      expect(file.items[2].motionFile.name).toBe('Walk-in.mp4')
      expect(pack.notes.join(' ')).toMatch(/“Video loop”: The font “Our Church Sans” is not in the file: only fonts LeurCast added from Google Fonts, and font files added in LeurCast with the tick/)
      expect(pack.notes.join(' ')).not.toMatch(/Verdana/) // a standard font is not mentioned
      const path = join(root, 'Countdown designs.cdcountdown')
      await writeFile(path, pack.text)

      // the other computer: empty media and font libraries, no internet
      const db2 = testDb()
      const dirs2 = await ensureDirs(join(root, 'there'))
      const fonts2 = new FontLibrary(join(root, 'there-fonts'), () => {}, offline)
      const got = await readCountdownFile(db2, dirs2, path, undefined, fonts2)
      expect(got.map((g) => g.design.name)).toEqual(['Picture one', 'Picture two', 'Video loop'])
      expect(got[0].design.background.assetId).toBe(got[1].design.background.assetId) // the same picture, added once
      const loop = /^a-(\d+)$/.exec(got[2].design.background.motion ?? '')
      expect(getAsset(db2, Number(loop?.[1]))).toMatchObject({ type: 'video' })
      expect((await fonts2.list()).filter((f) => f.family === 'Montserrat').map((f) => f.weight).sort()).toEqual([400, 700])
      expect(got[0].notes).toEqual([])
      expect(got[2].notes.join(' ')).toMatch(/The font “Our Church Sans” is not on this computer/)
      const index = JSON.parse(await readFile(join(root, 'there-fonts', 'index.json'), 'utf8'))
      expect(index).toHaveLength(2)
      // importing again adds no second copy of the faces
      await readCountdownFile(db2, dirs2, path, undefined, fonts2)
      expect(await fonts2.list()).toHaveLength(2)
    } finally { await rm(root, { recursive: true, force: true }) }
  })

  it('refuses a font face that is not a woff2 file, and a video loop that is not a video', async () => {
    const root = await mkdtemp(join(tmpdir(), 'cd63b-'))
    try {
      const fonts = new FontLibrary(join(root, 'fonts'), () => {}, offline)
      expect(await fonts.addFaces([{ family: 'Montserrat', weight: 400, style: 'normal', range: '', bytes: Buffer.concat([Buffer.from('MZ'), Buffer.alloc(300)]) }])).toEqual([])
      const db = testDb()
      const dirs = await ensureDirs(join(root, 'media'))
      const path = join(root, 'fake.cdcountdown')
      await writeFile(path, packDesign(newDesign('Fake video', { background: bg({ kind: 'motion', motion: 'a-3' }) }), { motionFile: { name: 'Walk-in.mp4', base64: b64('this is not a video file at all, only words') } }))
      const [r] = await readCountdownFile(db, dirs, path, undefined, fonts)
      expect(r.design.background.kind).toBe('gradient')
      expect(r.notes[0]).toMatch(/could not be added/)
    } finally { await rm(root, { recursive: true, force: true }) }
  })
})
