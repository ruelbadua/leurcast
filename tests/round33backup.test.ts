import { afterEach, describe, expect, it } from 'vitest'
import { mkdtempSync, promises as fs, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { createHash } from 'crypto'
import { collectBackup, previewBackup, restoreBackup, writeBackupFile } from '../src/main/backup'
import { ensureDirs } from '../src/main/mediaFiles'
import { insertAsset } from '../src/main/mediaRepo'
import { beginImport, getPassage, insertChunk, listTranslations } from '../src/main/bibleRepo'
import { DEFAULT_SETTINGS } from '../src/shared/validate'
import { BACKUP_MODULES } from '../src/shared/backup'
import { testDb } from './helpers'

const clean: string[] = []
afterEach(() => { while (clean.length) rmSync(clean.pop()!, { recursive: true, force: true }) })
const world = async () => { const tmp = mkdtempSync(join(tmpdir(), 'cd-')); clean.push(tmp); return { db: testDb(), dirs: await ensureDirs(join(tmp, 'media')), tmp } }

describe('backup: settings and Bibles', () => {
  it('offers them as sections', () => {
    expect(BACKUP_MODULES.map((m) => m.id)).toEqual(expect.arrayContaining(['settings', 'bibles']))
  })
  it('moves settings and installed Bibles to another computer, re-linking the logo, and leaves out what belongs to the first computer', async () => {
    const a = await world()
    const bytes = Buffer.from('logo picture')
    const sha = createHash('sha256').update(bytes).digest('hex')
    await fs.writeFile(join(a.dirs.root, `${sha.slice(0, 16)}.png`), bytes)
    const logo = insertAsset(a.db, { category: 'logo', name: 'Church logo', fileName: `${sha.slice(0, 16)}.png`, sha256: sha, sizeBytes: bytes.length, mime: 'image/png' }).id
    const id = beginImport(a.db, { abbreviation: 'TST', name: 'Test Bible', language: 'en', copyright: 'PD', license: 'Public domain' })
    insertChunk(a.db, id, [{ book: 43, chapter: 3, verse: 16, text: 'For God so loved the world' }, { book: 1, chapter: 1, verse: 1, text: 'In the beginning' }])
    a.db.prepare('UPDATE bible_translations SET complete = 1 WHERE id = ?').run(id)
    const mine = { ...DEFAULT_SETTINGS, churchName: 'Grace Church', appearance: 'daylight', audienceDisplayId: 42, outputKey: 'secret-output-key', watermark: { ...DEFAULT_SETTINGS.watermark, enabled: true, assetId: logo }, output2: { ...DEFAULT_SETTINGS.output2, displayId: 7 } }
    const c = await collectBackup(a.db, a.dirs, ['settings', 'bibles', 'media'], new Date(), mine as unknown as Record<string, unknown>)
    expect(c.manifest.settings?.churchName).toBe('Grace Church')
    expect(c.manifest.settings).not.toHaveProperty('audienceDisplayId')
    expect(c.manifest.settings).not.toHaveProperty('outputKey')
    expect((c.manifest.settings?.output2 as { displayId: unknown }).displayId).toBeNull()
    expect(c.files).toHaveLength(1) // the logo travels with the media
    const file = join(a.tmp, 'all.shepbackup')
    await writeBackupFile(file, c, a.dirs)
    const pv = await previewBackup(file)
    expect([pv.settings > 10, pv.bibles]).toEqual([true, 1])

    const b = await world()
    insertAsset(b.db, { category: 'image', name: 'Something else', fileName: 'x.png', sha256: 'f'.repeat(64), sizeBytes: 1, mime: 'image/png' }) // ids differ here
    const r = await restoreBackup(b.db, b.dirs, file, ['settings', 'bibles', 'media'])
    expect(r.bibles).toEqual({ added: 1, existing: 0 })
    expect(listTranslations(b.db).map((t) => t.abbreviation)).toContain('TST')
    expect(JSON.stringify(getPassage(b.db, 'TST', { book: 43, ranges: [{ c1: 3, v1: 16, c2: 3, v2: 16 }] } as never))).toContain('For God so loved the world')
    expect(r.settings.values.churchName).toBe('Grace Church')
    expect(r.settings.values.appearance).toBe('daylight')
    expect(r.settings.values).not.toHaveProperty('audienceDisplayId')
    const wm = r.settings.values.watermark as { assetId: number; enabled: boolean }
    expect(wm.assetId).not.toBe(logo) // re-linked to the logo's new id here
    expect(wm.enabled).toBe(true)
    expect(r.media.added).toBe(1)
    // A second restore changes nothing.
    const again = await restoreBackup(b.db, b.dirs, file, ['bibles'])
    expect(again.bibles).toEqual({ added: 0, existing: 1 })
  })
})
