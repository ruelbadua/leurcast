import { describe, expect, it } from 'vitest'
import { mkdtemp, readdir, rm, writeFile, access } from 'fs/promises'
import { readFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { testDb, song } from './helpers'
import { ensureDirs, importFile } from '../src/main/mediaFiles'
import { trashAsset } from '../src/main/mediaRepo'
import { createPresentation, deletePresentation, purgePresentation } from '../src/main/presentationRepo'
import { createSong } from '../src/main/songRepo'
import { StorageCleanup, usedMediaIds } from '../src/main/storageCleanup'
import { AutoBackup } from '../src/main/autoBackup'
import { readBackupIndex } from '../src/main/backup'
import { collectRefIds, planCleanup, CLEANUP_GRACE_DAYS } from '../src/shared/storageCleanup'
import { autoBackupModules, autoBackupName, backupDue, isAutoBackupSettings, toPrune, DEFAULT_AUTO_BACKUP } from '../src/shared/autoBackup'
import { DEFAULT_SETTINGS, validateSetting } from '../src/shared/validate'
import { DEFAULT_FORMAT } from '../src/shared/format'

const DAY = 86_400_000
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082', 'hex')
const src = (p: string): string => readFileSync(p, 'utf8')

async function setup() {
  const root = await mkdtemp(join(tmpdir(), 'cd-r69-'))
  const db = testDb()
  const dirs = await ensureDirs(join(root, 'media'))
  const pic = async (name: string, salt: number, forSlides = false) => {
    const p = join(root, name)
    await writeFile(p, Buffer.concat([PNG, Buffer.from([salt])]))
    return (await importFile(db, dirs, p, forSlides)).asset
  }
  return { root, db, dirs, pic }
}

describe('Round 69: storage cleanup rules', () => {
  it('finds media ids in any stored JSON, generously', () => {
    const ids = collectRefIds('{"media":{"assetId":5},"bgAssetId":7,"x":{"maskAssetId":9,"mediaId":11},"u":"media://asset/13","n":{"id":99}}')
    expect([...ids].sort((a, b) => a - b)).toEqual([5, 7, 9, 11, 13])
  })
  it('waits 30 days, forgets what is used again, never removes library files', () => {
    const now = 100 * DAY
    const assets = [
      { id: 1, name: 'used', fileName: 'a.png', thumb: null, owner: null, deletedAt: null, bytes: 10 },
      { id: 2, name: 'library, unused', fileName: 'b.png', thumb: null, owner: null, deletedAt: null, bytes: 10 },
      { id: 3, name: 'slide pic', fileName: 'c.png', thumb: 'thumbs/c.jpg', owner: 'slides' as const, deletedAt: null, bytes: 30 },
      { id: 4, name: 'deleted long ago', fileName: 'd.png', thumb: null, owner: null, deletedAt: now - 40 * DAY, bytes: 40 },
      { id: 5, name: 'deleted lately', fileName: 'e.png', thumb: null, owner: null, deletedAt: now - 2 * DAY, bytes: 50 }
    ]
    const files = ['a.png', 'b.png', 'c.png', 'd.png', 'e.png', 'stray.mp4', '.hidden'].map((name) => ({ name, bytes: 1 }))
    const first = planCleanup({ assets, used: new Set([1]), files, thumbs: ['c.jpg', 'old.jpg'], seen: { 'asset:1': now - 90 * DAY }, now })
    expect(first.ready.map((r) => r.key).sort()).toEqual(['asset:4', 'thumb:old.jpg'])
    expect(first.waiting.map((r) => r.key).sort()).toEqual(['asset:3', 'asset:5', 'file:stray.mp4'])
    expect(first.seen['asset:1']).toBeUndefined() // used again: forgotten
    const later = planCleanup({ assets, used: new Set([1]), files, thumbs: ['c.jpg'], seen: first.seen, now: now + CLEANUP_GRACE_DAYS * DAY })
    expect(later.ready.map((r) => r.key).sort()).toEqual(['asset:3', 'asset:4', 'asset:5', 'file:stray.mp4'])
    expect(later.ready.some((r) => r.assetId === 2)).toBe(false)
  })
})

describe('Round 69: storage cleanup on a real library', () => {
  it('removes only unused internal files after 30 days, and keeps everything that is used', async () => {
    const { root, db, dirs, pic } = await setup()
    try {
      const inSong = await pic('song.png', 1)
      const libOnly = await pic('library.png', 2)
      const inDeck = await pic('deck.png', 3, true)
      const orphanSlide = await pic('orphan-slide.png', 4, true)
      const trashed = await pic('trashed.png', 5)
      const fromSettings = await pic('logo.png', 6, true)
      createSong(db, song({ backgroundMedia: { assetId: inSong.id, kind: 'image', dim: 0, fit: 'cover' } as never }))
      createPresentation(db, { title: 'Deck', category: 'general', isTemplate: false, background: '#000', backgroundMedia: null, format: { ...DEFAULT_FORMAT },
        slides: [{ id: 's1', name: '1', background: null, media: { assetId: inDeck.id, kind: 'image', dim: 0, fit: 'cover' } as never, elements: [], playback: null, notes: '' }] } as never)
      db.prepare('INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?, ?, ?)').run('brand', JSON.stringify({ logo: { assetId: fromSettings.id } }), new Date().toISOString())
      trashAsset(db, trashed.id)
      db.prepare('UPDATE media_assets SET deleted_at = ? WHERE id = ?').run(new Date(Date.now() - 31 * DAY).toISOString(), trashed.id)
      await writeFile(join(dirs.root, 'stray-left-over.mp4'), 'x')
      await writeFile(join(dirs.thumbs, 'gone.jpg'), 'x')

      const used = usedMediaIds(db)
      expect([inSong.id, inDeck.id, fromSettings.id].every((id) => used.has(id))).toBe(true)
      expect(used.has(orphanSlide.id) || used.has(libOnly.id)).toBe(false)

      let now = Date.now()
      const c = new StorageCleanup(db, dirs, join(root, 'cleanup.json'), () => ({ auto: true }), undefined, () => now)
      const st = await c.status()
      expect(st.ready.count).toBe(1) // only the file deleted 31 days ago
      expect(st.waiting.count).toBe(2) // the unused slide picture and the stray file
      expect((await c.run()).count).toBe(1)
      await expect(access(join(dirs.thumbs, 'gone.jpg'))).rejects.toThrow()

      now += 31 * DAY // a month later (the "first seen unused" times were kept in the state file)
      const c2 = new StorageCleanup(db, dirs, join(root, 'cleanup.json'), () => ({ auto: true }), undefined, () => now)
      const r = await c2.run()
      expect(r.count).toBe(2)
      const left = (db.prepare('SELECT id FROM media_assets ORDER BY id').all() as { id: number }[]).map((x) => Number(x.id))
      expect(left).toEqual([inSong.id, libOnly.id, inDeck.id, fromSettings.id].sort((a, b) => a - b))
      const files = await readdir(dirs.root)
      expect(files).not.toContain('stray-left-over.mp4')
      expect(files.filter((f) => !f.startsWith('.') && f !== 'thumbs')).toHaveLength(4)

      // A deleted presentation's pictures become unused, and wait their 30 days like the others.
      const p = db.prepare('SELECT id FROM presentations').get() as { id: number }
      deletePresentation(db, Number(p.id)); expect((await c2.status()).waiting.count).toBe(0) // still in Deleted: kept
      expect(purgePresentation(db, Number(p.id))).toBe(true)
      expect((await c2.status()).waiting.count).toBe(1)
    } finally { await rm(root, { recursive: true, force: true }) }
  })
})

describe('Round 69: automatic backups', () => {
  it('settings, names, due times and which files to delete', () => {
    expect(isAutoBackupSettings(DEFAULT_AUTO_BACKUP)).toBe(true)
    expect(DEFAULT_SETTINGS.autoBackup.enabled).toBe(true)
    expect(validateSetting('autoBackup', { ...DEFAULT_AUTO_BACKUP, keep: 0 }).ok).toBe(false)
    expect(validateSetting('storageCleanup', { auto: false }).ok).toBe(true)
    expect(autoBackupModules(DEFAULT_AUTO_BACKUP)).not.toContain('media')
    expect(autoBackupModules({ ...DEFAULT_AUTO_BACKUP, media: true })).toContain('media')
    expect(autoBackupName(new Date(2026, 11, 9, 9, 5))).toBe('LeurCast auto backup 2026-12-09 0905.shepbackup')
    const now = 1000 * DAY
    expect(backupDue(DEFAULT_AUTO_BACKUP, null, null, now)).toBe(true)
    expect(backupDue(DEFAULT_AUTO_BACKUP, now - 23 * 3600_000, null, now)).toBe(false)
    expect(backupDue(DEFAULT_AUTO_BACKUP, now - DAY, null, now)).toBe(true)
    expect(backupDue({ ...DEFAULT_AUTO_BACKUP, every: 'week' }, now - 3 * DAY, null, now)).toBe(false)
    expect(backupDue(DEFAULT_AUTO_BACKUP, now - 2 * DAY, now - 600_000, now)).toBe(false) // failed 10 minutes ago: wait an hour
    expect(backupDue({ ...DEFAULT_AUTO_BACKUP, enabled: false }, null, null, now)).toBe(false)
    const names = ['notes.txt', 'My backup.shepbackup', ...[1, 2, 3, 4, 5].map((d) => autoBackupName(new Date(2026, 0, d, 9, 0)))]
    expect(toPrune(names, 3)).toEqual([autoBackupName(new Date(2026, 0, 2, 9, 0)), autoBackupName(new Date(2026, 0, 1, 9, 0))])
  })
  it('writes real backup files, keeps the newest, never touches other files, and can be read back', async () => {
    const { root, db, dirs } = await setup()
    try {
      createSong(db, song())
      const folder = join(root, 'Backups')
      let now = new Date(2026, 11, 1, 9, 0).getTime()
      const ab = new AutoBackup({ db, dirs, stateFile: join(root, 'ab.json'), defaultFolder: folder, settings: () => ({ ...DEFAULT_AUTO_BACKUP, keep: 2 }), appSettings: () => ({ outputWidth: 1920 }), now: () => now })
      await ab.runNow()
      await writeFile(join(folder, 'mine.shepbackup'), 'x')
      now += DAY; await ab.runNow()
      now += DAY; await ab.runNow()
      const names = (await readdir(folder)).sort()
      expect(names).toEqual(['LeurCast auto backup 2026-12-02 0900.shepbackup', 'LeurCast auto backup 2026-12-03 0900.shepbackup', 'mine.shepbackup'])
      const st = await ab.status()
      expect(st.files.map((f) => f.name)[0]).toBe('LeurCast auto backup 2026-12-03 0900.shepbackup')
      expect(st.lastAt).toBe(now)
      const idx = await readBackupIndex(await ab.pathOf(st.files[0].name))
      expect(idx.manifest.songs[0].title).toBe('Amazing Grace')
      expect(idx.manifest.modules).not.toContain('media')
      await expect(ab.pathOf('../../etc/passwd')).rejects.toThrow()
      await expect(ab.pathOf('mine.shepbackup')).rejects.toThrow()
    } finally { await rm(root, { recursive: true, force: true }) }
  })
  it('a backup that cannot be written says why and leaves no half file', async () => {
    const { root, db, dirs } = await setup()
    try {
      await writeFile(join(root, 'not-a-folder'), 'x')
      const ab = new AutoBackup({ db, dirs, stateFile: join(root, 'ab.json'), defaultFolder: join(root, 'not-a-folder', 'Backups'), settings: () => DEFAULT_AUTO_BACKUP, appSettings: () => ({}) })
      await expect(ab.runNow()).rejects.toThrow(/could not be saved/)
      expect((await ab.status()).lastError).toMatch(/could not be saved/)
    } finally { await rm(root, { recursive: true, force: true }) }
  })
  it('is wired into the app and on Settings › Backup & import', () => {
    expect(src('src/main/index.ts')).toMatch(/autoBackup\.start\(\); cleanup\.start\(\)/)
    const page = src('src/renderer/src/operator/ApplicationPages.tsx')
    expect(page).toContain('<AutoBackupCard />'); expect(page).toContain('<StorageCleanupCard />')
    expect(src('src/main/ipc.ts')).toContain("'autoBackup:preview'")
  })
})

describe('Round 69: Quick show from the phone — line breaks and photos', () => {
  it('full screen keeps line breaks (up to six lines); the strip stays one line', async () => {
    const { parseQuickRequest } = await import('../src/shared/chat')
    expect(parseQuickRequest({ text: 'Parking lot B is full\r\nPlease use lot C', full: true })?.text).toBe('Parking lot B is full\nPlease use lot C')
    expect(parseQuickRequest({ text: 'a\nb', full: false })?.text).toBe('a b')
    expect(parseQuickRequest({ text: '1\n2\n3\n4\n5\n6\n7\n8', full: true })?.text.split('\n')).toHaveLength(6)
    expect(parseQuickRequest({ text: 'x\u0007\ny', full: true })?.text).toBe('x\ny')
  })
  it('a photo id is taken only with full screen and as a whole number', async () => {
    const { parseQuickRequest } = await import('../src/shared/chat')
    expect(parseQuickRequest({ photo: 12, full: true })).toMatchObject({ photo: 12, full: true, target: 'audience' })
    expect(parseQuickRequest({ photo: 12 })).toBeNull()
    expect(parseQuickRequest({ photo: 1.5, full: true })).toBeNull()
    expect(parseQuickRequest({ photo: '12', full: true })).toBeNull()
  })
  it('the phone lists the photos, the server checks the id, and the operator puts the photo live', () => {
    const pages = src('src/main/web/pages.ts')
    expect(pages).toContain('<textarea id="qtext"'); expect(pages).toContain('id="qPhoto"'); expect(pages).toContain("api('/api/photos'+")
    expect(src('src/main/webServer.ts')).toContain("path === '/api/photos'")
    expect(src('src/main/network.ts')).toMatch(/That photo or video is no longer in the media library/)
    expect(src('src/renderer/src/operator/Operator.tsx')).toMatch(/c\.type === 'quickPhoto'\) \{ rememberBeforeQuick\(s\.live\.current\); s\.goLiveSlide\(quickPhotoSlide/)
  })
})
