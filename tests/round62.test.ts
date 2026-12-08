import { mkdtemp, rm, writeFile } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { describe, expect, it, vi } from 'vitest'
vi.mock('electron', () => ({ dialog: {}, BrowserWindow: {} }))
import { isCustomDesign, newDesign, type CdBackground } from '../src/shared/countdownCustom'
import { motionNeeds, MOTION_FILE_SLOT, packDesign, unpackDesign } from '../src/shared/countdownExchange'
import { isMotionDesign, newMotionDesign, type MotionDesign } from '../src/shared/motionDesigns'
import { isMotionId } from '../src/shared/motionLoops'
import { readCountdownDesignFile } from '../src/main/exchange'
import { ensureDirs } from '../src/main/mediaFiles'
import { getAsset } from '../src/main/mediaRepo'
import { validateSetting } from '../src/shared/validate'
import { testDb } from './helpers'

const bg = (motion: string): CdBackground => ({ kind: 'motion', color: '#000000', color2: '#111111', angle: 0, assetId: null, motion, dim: 15 })
const own = (base: string): MotionDesign => ({ ...newMotionDesign(base, 'Our Easter glow', 'Celebration'), hue: 40, speed: 80, overlay: 'stars' })
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 9"><rect width="16" height="9" fill="#123456"><animate attributeName="opacity" values="1;0.5;1" dur="4s" repeatCount="indefinite"/></rect></svg>'
const b64 = (s: string) => Buffer.from(s).toString('base64')

describe('Round 62: motion backgrounds travel with a countdown design', () => {
  it('works out what has to travel', () => {
    const d1 = own('easter-sunrise'), d2 = own('a-42')
    expect(motionNeeds('easter-sunrise', [])).toEqual({ design: null, assetId: null, missing: false })
    expect(motionNeeds(d1.id, [d1])).toEqual({ design: d1, assetId: null, missing: false })
    expect(motionNeeds(d2.id, [d2])).toEqual({ design: d2, assetId: 42, missing: false })
    expect(motionNeeds('a-7', [])).toEqual({ design: null, assetId: 7, missing: false })
    expect(motionNeeds('u-gone1234', [])).toMatchObject({ missing: true })
  })

  it('an own design over a built-in loop comes back with a new id and the same look', () => {
    const md = own('easter-sunrise')
    expect(isMotionDesign(md, isMotionId)).toBe(true)
    const d = newDesign('Easter', { background: bg(md.id) })
    const r = unpackDesign(packDesign(d, { motionDesign: md }))
    expect(r.notes).toEqual([])
    expect(r.motionFile).toBeNull()
    expect(r.motionDesign).not.toBeNull()
    expect(r.motionDesign!.id).not.toBe(md.id)
    expect(r.design.background.motion).toBe(r.motionDesign!.id)
    expect({ ...r.motionDesign!, id: '' }).toEqual({ ...md, id: '' })
    expect(isCustomDesign(r.design)).toBe(true)
    expect(validateSetting('motionDesigns', [r.motionDesign]).ok).toBe(true)
  })

  it('an imported loop, alone or under an own design, comes as a file', () => {
    const md = own('a-42')
    const r = unpackDesign(packDesign(newDesign('Loop design', { background: bg(md.id) }), { motionDesign: md, motionFile: { name: 'Glow.svg', base64: b64(SVG) } }))
    expect(r.motionFile?.name).toBe('Glow.svg')
    expect(r.motionDesign?.base).toBe(MOTION_FILE_SLOT)
    const r2 = unpackDesign(packDesign(newDesign('Plain loop', { background: bg('a-42') }), { motionFile: { name: 'Glow.svg', base64: b64(SVG) } }))
    expect(r2.motionDesign).toBeNull()
    expect(r2.design.background.motion).toBe(MOTION_FILE_SLOT)
  })

  it('falls back to a gradient, with a note, when what is needed is not in the file or not right', () => {
    const md = own('a-42')
    const cases = [
      packDesign(newDesign('No file', { background: bg(md.id) }), { motionDesign: md }), // its loop file is missing
      packDesign(newDesign('No design', { background: bg(md.id) })), // the design itself is missing
      packDesign(newDesign('Other id', { background: bg(md.id) }), { motionDesign: { ...md, id: 'u-someoneelse' } }),
      packDesign(newDesign('Bad design', { background: bg(md.id) }), { motionDesign: { ...own('easter-sunrise'), id: md.id, speed: 9999 } }),
      packDesign(newDesign('Bad file', { background: bg('a-42') }), { motionFile: { name: 'Glow.exe', base64: b64(SVG) } })
    ]
    for (const c of cases) {
      const r = unpackDesign(c)
      expect(r.design.background.kind, JSON.parse(c).design.name).toBe('gradient')
      expect(r.motionDesign).toBeNull()
      expect(r.motionFile).toBeNull()
      expect(r.notes[0]).toMatch(/motion background/)
    }
  })

  it('an imported loop goes into the media library as a motion loop, and the design points at it', async () => {
    const root = await mkdtemp(join(tmpdir(), 'cd62-'))
    try {
      const db = testDb()
      const dirs = await ensureDirs(join(root, 'media'))
      const md = own('a-42')
      const file = join(root, 'Loop design.cdcountdown')
      await writeFile(file, packDesign(newDesign('Loop design', { background: bg(md.id) }), { motionDesign: md, motionFile: { name: 'Glow.svg', base64: b64(SVG) } }))
      const r = await readCountdownDesignFile(db, dirs, file)
      expect(r.notes).toEqual([])
      const id = Number(r.motionDesign!.base.slice(2))
      expect(getAsset(db, id)).toMatchObject({ category: 'motion' })
      expect(r.design.background.motion).toBe(r.motionDesign!.id)
      // the plain loop too
      await writeFile(file, packDesign(newDesign('Plain loop', { background: bg('a-42') }), { motionFile: { name: 'Glow.svg', base64: b64(SVG) } }))
      const r2 = await readCountdownDesignFile(db, dirs, file)
      expect(r2.design.background.motion).toBe(`a-${id}`) // the same file is reused
      // a file that is not an SVG or GIF inside is refused by its contents, and the design falls back
      await writeFile(file, packDesign(newDesign('Fake', { background: bg('a-42') }), { motionFile: { name: 'Glow.gif', base64: b64('not a gif at all') } }))
      const r3 = await readCountdownDesignFile(db, dirs, file)
      expect(r3.design.background.kind).toBe('gradient')
      expect(r3.notes[0]).toMatch(/could not be added/)
    } finally { await rm(root, { recursive: true, force: true }) }
  })
})
