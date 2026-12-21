import { describe, expect, it, vi } from 'vitest'
vi.mock('electron', () => ({ net: {} }))
import { copyFileSync, mkdtempSync, readFileSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { BIBLE_CATALOG, BUNDLED_BIBLES, catalogMeta, isBundleManifest } from '../src/shared/bibleCatalog'
import { validateMeta } from '../src/shared/bibleImport'
import { parseReference } from '../src/shared/bibleRef'
import { installBundled, installCatalogBible } from '../src/main/bibleCatalog'
import { getPassage, listTranslations } from '../src/main/bibleRepo'
import { testDb } from './helpers'

const DIR = join(__dirname, '..', 'resources', 'bibles')
const ref = (s: string) => { const r = parseReference(s); if (!r.ok) throw new Error(r.error); return r.ref }
const noNet = async () => { throw new Error('no network in this test') }

describe('Bibles that come with LeurCast', () => {
  const manifest = JSON.parse(readFileSync(join(DIR, 'manifest.json'), 'utf8'))
  it('lists the same Bibles as the catalogue, each with a checked file', () => {
    expect(isBundleManifest(manifest)).toBe(true)
    expect(manifest.bibles.map((b: { id: string }) => b.id).sort()).toEqual(BUNDLED_BIBLES().map((b) => b.id).sort())
    expect(BUNDLED_BIBLES().map((b) => b.abbreviation)).toEqual(['KJV', 'WEB', 'ASV', 'RVR1909', 'LSG'])
    for (const b of BUNDLED_BIBLES()) expect(validateMeta(catalogMeta(b))).toBeNull()
    expect(BIBLE_CATALOG.filter((b) => b.bundledOnly).map((b) => b.id)).toEqual(['web'])
    const builder = readFileSync(join(__dirname, '..', 'electron-builder.yml'), 'utf8')
    expect(builder).toMatch(/from: resources\/bibles\s+to: bibles/)
  })
  it('installs the King James Version and the World English Bible without the internet', async () => {
    const db = testDb()
    const progress: number[] = []
    const kjv = await installCatalogBible(db, 'kjv', (p) => progress.push(p), noNet as never, DIR)
    expect(kjv.abbreviation).toBe('KJV')
    expect(progress).toEqual([1])
    expect(getPassage(db, 'KJV', ref('John 3:16')).verses[0].text).toMatch(/^For God so loved the world/)
    const web = await installCatalogBible(db, 'web', undefined, noNet as never, DIR)
    expect(web.abbreviation).toBe('WEB')
    expect(web.license).toContain('eBible.org')
    expect(getPassage(db, 'WEB', ref('Psalm 23:1')).verses[0].text).toBe('Yahweh is my shepherd: I shall lack nothing.')
    expect(getPassage(db, 'WEB', ref('Revelation 22:21')).verses).toHaveLength(1)
    expect(listTranslations(db).map((t) => t.abbreviation).sort()).toEqual(['KJV', 'WEB'])
    // Asking again gives the installed one.
    expect((await installCatalogBible(db, 'kjv', undefined, noNet as never, DIR)).id).toBe(kjv.id)
  }, 60_000)
  it('installs the Spanish and French Bibles too', async () => {
    const db = testDb()
    await installCatalogBible(db, 'rvr1909', undefined, noNet as never, DIR)
    await installCatalogBible(db, 'lsg', undefined, noNet as never, DIR)
    expect(getPassage(db, 'RVR1909', ref('John 1:1')).verses[0].text).toMatch(/^EN el principio era el Verbo/i)
    expect(getPassage(db, 'LSG', ref('John 1:1')).verses[0].text).toMatch(/^Au commencement était la parole/i)
  }, 60_000)
  it('refuses a damaged copy, and downloads the others instead when it can', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'cuedeck-bibles-'))
    copyFileSync(join(DIR, 'manifest.json'), join(dir, 'manifest.json'))
    const gz = readFileSync(join(DIR, 'asv.gz')); gz[100] ^= 0xff
    writeFileSync(join(dir, 'asv.gz'), gz)
    const asv = BIBLE_CATALOG.find((b) => b.id === 'asv')!
    await expect(installBundled(testDb(), asv, dir)).rejects.toThrow(/damaged/)
    // KJV and ASV fall back to the download; the WEB has no download, so its error is shown.
    await expect(installCatalogBible(testDb(), 'asv', undefined, noNet as never, dir)).rejects.toThrow(/Could not reach the Bible download/)
    await expect(installCatalogBible(testDb(), 'web', undefined, noNet as never, dir)).rejects.toThrow()
    await expect(installCatalogBible(testDb(), 'web', undefined, noNet as never)).rejects.toThrow(/comes only with LeurCast/)
    expect(isBundleManifest({ format: 'cuedeck/bundled-bibles', version: 1, bibles: [{ id: '../x', source: 'a', sha256: '0'.repeat(64), bytes: 5 }] })).toBe(false)
  })
})

import { DEFAULT_MIX, gainOf, isStreamMix, mixOf, pageSoundWanted } from '../src/shared/streamMix'
import { allowPermission } from '../src/main/permissions'
import { outputPage } from '../src/main/web/pages'
const outputPageHtml = () => outputPage('n')

describe('camera sound in the stream mixer', () => {
  it('is a fourth channel, off by default, and older settings still read', () => {
    expect(DEFAULT_MIX.camera).toEqual({ db: 0, muted: true })
    const old = { mic: { db: 0, muted: false }, video: { db: 0, muted: false }, music: { db: -6, muted: true } }
    expect(isStreamMix(old)).toBe(true)
    expect(mixOf({ mix: old }).camera).toEqual({ db: 0, muted: true })
    expect(isStreamMix({ ...old, camera: { db: 3, muted: false } })).toBe(true)
    expect(isStreamMix({ ...old, camera: { db: 40, muted: false } })).toBe(false)
    expect(gainOf(mixOf({ mix: { ...old, camera: { db: -6, muted: false } } }).camera)).toBeCloseTo(0.5012, 3)
    expect(pageSoundWanted({ ...old, video: { db: 0, muted: true }, camera: { db: 0, muted: false } })).toBe(true)
  })
  it('only the stream’s own page may open a microphone (the camera’s), never the operator windows', () => {
    const trust = { devOrigin: null, serverPort: 8686 }
    expect(allowPermission({ permission: 'media', url: 'http://127.0.0.1:8686/output', mediaTypes: ['audio'] }, trust)).toBe(true)
    expect(allowPermission({ permission: 'media', url: 'http://127.0.0.1:8686/output?key=k', mediaTypes: ['video', 'audio'] }, trust)).toBe(true)
    expect(allowPermission({ permission: 'media', url: 'http://127.0.0.1:8686/remote', mediaTypes: ['audio'] }, trust)).toBe(false)
    expect(allowPermission({ permission: 'media', url: 'http://127.0.0.1:9999/output', mediaTypes: ['audio'] }, trust)).toBe(false)
    expect(allowPermission({ permission: 'media', url: 'file:///app/index.html', mediaTypes: ['audio'] }, trust)).toBe(false)
  })
  it('the stream page opens the camera’s microphone only while that camera is shown, and closes it with the camera', () => {
    const page = outputPageHtml()
    expect(page).toContain('syncCamSound(o.streamSound)')
    expect(page).toMatch(/function stopCam\(\)\{\s*stopCamSound\(\);/)
    expect(page).toContain("d.kind==='audioinput'&&gid&&d.groupId===gid")
    expect(page).toContain('echoCancellation:false')
    expect(page).toMatch(/if\(!window\.leurcastCapture\|\|!ss\)return;\s*try\{\s*if\(!soundOn\(\)\)return;\s*cgain/)
  })
})
