import { mkdtemp, rm, writeFile } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { describe, expect, it, vi } from 'vitest'
vi.mock('electron', () => ({ dialog: {}, BrowserWindow: {} }))
import {
  areCustomDesigns, cdVisible, parseTimeLeft, cdWindowLabel, designFromBuiltin, isCdElement, isCustomDesign, newDesign, newElement, STARTER_DESIGNS
} from '../src/shared/countdownCustom'
import { CD_FILE_FORMAT, isBuiltinMotion, packDesign, unpackDesign } from '../src/shared/countdownExchange'
import { readCountdownDesignFile } from '../src/main/exchange'
import { ensureDirs, importFile } from '../src/main/mediaFiles'
import { getAsset, listAssets } from '../src/main/mediaRepo'
import { validateSetting } from '../src/shared/validate'
import { testDb } from './helpers'

const PNG = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64'))

describe('Round 61: text boxes that change during the countdown', () => {
  const early = newElement('text', { text: 'Grab a coffee', leftTo: 120 })
  const late = newElement('text', { text: 'Please take your seats', leftFrom: 120 })
  const middle = newElement('text', { text: 'Five minutes', leftFrom: 300, leftTo: 240 })

  it('shows each box only in its window of time left', () => {
    const at = (s: number) => [early, late, middle].filter((e) => cdVisible(e, false, s)).map((e) => e.text)
    expect(at(600)).toEqual(['Grab a coffee'])
    expect(at(300)).toEqual(['Grab a coffee', 'Five minutes'])
    expect(at(241)).toEqual(['Grab a coffee', 'Five minutes'])
    expect(at(240)).toEqual(['Grab a coffee'])
    expect(at(121)).toEqual(['Grab a coffee'])
    expect(at(120)).toEqual(['Please take your seats']) // the switch happens as the time shows 2:00
    expect(at(1)).toEqual(['Please take your seats'])
    expect(at(-30)).toEqual(['Please take your seats']) // overtime keeps the last message
    // at zero, and on a clock (no time left), the window does not apply; "only at zero" and hidden still do
    expect([early, late].every((e) => cdVisible(e, true, 0))).toBe(true)
    expect(cdVisible(early, false, null)).toBe(true)
    expect(cdVisible({ ...early, hidden: true }, false, 600)).toBe(false)
    expect(cdVisible({ ...late, when: 'ended' }, false, 10)).toBe(false)
  })

  it('checks the window and labels it', () => {
    expect([early, late, middle].every(isCdElement)).toBe(true)
    expect(isCdElement({ ...middle, leftFrom: 200, leftTo: 240 })).toBe(false) // from must have more time left than until
    expect(isCdElement({ ...middle, leftFrom: 240, leftTo: 240 })).toBe(false)
    expect(isCdElement({ ...early, leftTo: -1 })).toBe(false)
    expect(cdWindowLabel(early)).toBe('under 2:00 left')
    expect(cdWindowLabel(late)).toBe('from 2:00 left')
    expect(cdWindowLabel(middle)).toBe('5:00 → 4:00 left')
    expect(cdWindowLabel(newElement('text'))).toBeNull()
    expect([parseTimeLeft('2:00'), parseTimeLeft('10'), parseTimeLeft('90s'), parseTimeLeft(' '), parseTimeLeft('1:5')]).toEqual([120, 600, 90, undefined, 65])
    expect(Number.isNaN(parseTimeLeft('soon') as number)).toBe(true)
  })

  it('the new “Changing message” starter switches its words at 2:00', () => {
    const s = STARTER_DESIGNS.find((d) => d.id === 'starter-changing')!
    expect(isCustomDesign(s)).toBe(true)
    expect(areCustomDesigns(STARTER_DESIGNS)).toBe(true)
    const words = (left: number) => s.elements.filter((e) => e.kind === 'text' && cdVisible(e, false, left)).map((e) => e.text)
    expect(words(300)).toEqual(['Grab a coffee and say hello'])
    expect(words(90)).toEqual(['Please take your seats'])
  })
})

describe('Round 61: sharing countdown designs as files', () => {
  it('a design goes out and comes back with new ids and the same look', () => {
    const d = designFromBuiltin('storm', { colors: { '#ff1744': '#00ff00' } }, 'Storm for Easter')!
    d.elements.push(newElement('text', { text: 'He is risen', enter: 'zoom', leftTo: 60 }), newElement('timer', { alert: true }))
    const text = packDesign(d)
    expect(JSON.parse(text)).toMatchObject({ format: CD_FILE_FORMAT, version: 1, app: 'LeurCast' })
    const { design, picture, notes } = unpackDesign(text)
    expect(picture).toBeNull(); expect(notes).toEqual([])
    expect(isCustomDesign(design)).toBe(true)
    expect(design.id).not.toBe(d.id)
    expect(design.elements.map((e) => e.id)).not.toEqual(d.elements.map((e) => e.id))
    expect(design.name).toBe('Storm for Easter')
    expect(design.background).toMatchObject({ kind: 'builtin', builtin: 'storm', look: { colors: { '#ff1744': '#00ff00' } } })
    expect(design.elements.map((e) => [e.kind, e.text, e.enter, e.leftTo])).toEqual(d.elements.map((e) => [e.kind, e.text, e.enter, e.leftTo]))
    expect(validateSetting('countdownDesigns', [design]).ok).toBe(true)
  })

  it('refuses files that are not designs, from a newer LeurCast, or damaged', () => {
    expect(() => unpackDesign('hello')).toThrow(/not a LeurCast countdown design/)
    expect(() => unpackDesign(JSON.stringify({ format: 'something-else' }))).toThrow(/not a LeurCast countdown design/)
    expect(() => unpackDesign(JSON.stringify({ format: CD_FILE_FORMAT, version: 2 }))).toThrow(/newer LeurCast/)
    const bad = JSON.parse(packDesign(newDesign('X')))
    bad.design.elements[0].size = 900
    expect(() => unpackDesign(JSON.stringify(bad))).toThrow(/damaged/)
    bad.design = null
    expect(() => unpackDesign(JSON.stringify(bad))).toThrow(/damaged/)
    const script = JSON.parse(packDesign(newDesign('X')))
    script.design.elements[0].fontFamily = '"><script>alert(1)</script>'
    expect(() => unpackDesign(JSON.stringify(script))).toThrow(/damaged/)
  })

  it('a picture or motion background that cannot travel becomes a gradient, with a note', () => {
    const pic = newDesign('Pic', { background: { kind: 'image', color: '#000000', color2: '#111111', angle: 0, assetId: 7, assetKind: 'image', motion: null, dim: 20 } })
    const out = JSON.parse(packDesign(pic)) // no picture given: nothing to carry
    expect(out.design.background.kind).toBe('gradient')
    const forced = JSON.parse(packDesign(newDesign('Pic2')))
    forced.design.background = { ...pic.background }
    const r = unpackDesign(JSON.stringify(forced))
    expect(r.design.background).toMatchObject({ kind: 'gradient', assetId: null })
    expect(r.notes[0]).toMatch(/picture was not in the file/)
    const mine = newDesign('Mine', { background: { kind: 'motion', color: '#000000', color2: '#111111', angle: 0, assetId: null, motion: 'u-abc123', dim: 20 } })
    expect(isCustomDesign(mine)).toBe(true)
    const m = unpackDesign(packDesign(mine))
    expect(m.design.background.kind).toBe('gradient')
    expect(m.notes[0]).toMatch(/motion background was made on the other computer/)
    expect(isBuiltinMotion('u-abc123')).toBe(false)
    expect(isBuiltinMotion(null)).toBe(false)
  })

  it('a picture inside the file goes into the media library and the design uses it', async () => {
    const root = await mkdtemp(join(tmpdir(), 'cd61-'))
    try {
      const db = testDb()
      const dirs = await ensureDirs(join(root, 'media'))
      const pic = newDesign('With picture', { background: { kind: 'image', color: '#000000', color2: '#111111', angle: 0, assetId: 99, assetKind: 'image', motion: null, dim: 25 } })
      const file = join(root, 'With picture.cdcountdown')
      await writeFile(file, packDesign(pic, { name: 'Sunrise.png', base64: Buffer.from(PNG).toString('base64') }))
      const r = await readCountdownDesignFile(db, dirs, file)
      expect(r.notes).toEqual([])
      const a = getAsset(db, r.design.background.assetId!)
      expect(a).toMatchObject({ type: 'image' })
      expect(r.design.background).toMatchObject({ kind: 'image', assetKind: 'image', dim: 25 })
      expect(isCustomDesign(r.design)).toBe(true)
      // importing the same file again reuses the picture already in the library
      const again = await readCountdownDesignFile(db, dirs, file)
      expect(again.design.background.assetId).toBe(r.design.background.assetId)
      expect(listAssets(db, { query: '', type: null, category: null, trashed: false })).toHaveLength(1)
      // something that is not a picture, named like one, is refused by its contents and the design falls back
      await writeFile(file, packDesign(pic, { name: 'evil.png', base64: Buffer.from('<html>not a picture</html>').toString('base64') }))
      const bad = await readCountdownDesignFile(db, dirs, file)
      expect(bad.design.background.kind).toBe('gradient')
      expect(bad.notes[0]).toMatch(/could not be added/)
      void importFile
    } finally { await rm(root, { recursive: true, force: true }) }
  })
})
