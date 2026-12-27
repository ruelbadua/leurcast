import { afterEach, describe, expect, it } from 'vitest'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { collectBackup, restoreBackup, writeBackupFile } from '../src/main/backup'
import { adoptFiles, ensureDirs } from '../src/main/mediaFiles'
import { insertAsset, listAssets } from '../src/main/mediaRepo'
import { newestBackup, openChecked, openLibrary, putAside, type Answer } from '../src/main/libraryStart'
import { tx, type SqlDb } from '../src/main/migrate'
import { createSong, listSongs } from '../src/main/songRepo'
import { backupDue, DEFAULT_AUTO_BACKUP } from '../src/shared/autoBackup'
import { plainMessage } from '../src/shared/plainError'
import { song, testDb } from './helpers'

const made: string[] = []
afterEach(() => { while (made.length) rmSync(made.pop()!, { recursive: true, force: true }) })
const folder = (): string => { const d = mkdtempSync(join(tmpdir(), 'lc203-')); made.push(d); return d }
const all = { query: '', type: null, category: null, trashed: false } as const
const addPicture = (db: SqlDb, root: string, name: string, text: string): string => {
  const sha = createHash('sha256').update(text).digest('hex'), fileName = `${sha.slice(0, 16)}.png`
  writeFileSync(join(root, fileName), text)
  insertAsset(db, { category: 'image', name, fileName, sha256: sha, sizeBytes: text.length, mime: 'image/png' })
  return fileName
}

describe('backups end, whatever happens to the drive', () => {
  it('stops with a plain reason and leaves nothing behind', async () => {
    const d = folder(), db = testDb(), dirs = await ensureDirs(join(d, 'media'))
    addPicture(db, dirs.root, 'Sunrise', 'x'.repeat(300_000))
    const c = await collectBackup(db, dirs, ['media'])
    await expect(writeBackupFile(join(d, 'gone', 'a.shepbackup'), c, dirs)).rejects.toThrow(/folder could not be found/)
    c.files[0].size += 1 // the file is not what it was
    await expect(writeBackupFile(join(d, 'b.shepbackup'), c, dirs)).rejects.toThrow(/changed while/)
    expect(readdirSync(d)).toEqual(['media'])
  })
  it('names a full drive', async () => {
    if (!existsSync('/dev/full')) return // Linux only
    const d = folder(), db = testDb(), dirs = await ensureDirs(join(d, 'media'))
    addPicture(db, dirs.root, 'Sunrise', 'x'.repeat(300_000))
    const { symlinkSync } = await import('node:fs')
    symlinkSync('/dev/full', join(d, 'c.shepbackup.partial'))
    await expect(writeBackupFile(join(d, 'c.shepbackup'), await collectBackup(db, dirs, ['media']), dirs)).rejects.toThrow(/not enough free space/)
    expect(existsSync(join(d, 'c.shepbackup'))).toBe(false)
  })
})

describe('errors keep their reason', () => {
  it('a failing ROLLBACK does not hide what went wrong', () => {
    const db = { exec: (s: string) => { if (s === 'ROLLBACK') throw new Error('cannot rollback - no transaction is active') } } as unknown as SqlDb
    expect(() => tx(db, () => { throw new Error('database or disk is full') })).toThrow('database or disk is full')
  })
  it('reads as a sentence', () => {
    expect(plainMessage("Error invoking remote method 'songs:save': Error: database or disk is full")).toMatch(/^There is no space left/)
    expect(plainMessage("Error invoking remote method 'x:y': TypeError: Choose a file: a")).toBe('Choose a file: a')
    expect(plainMessage('Error: kept as it is')).toBe('Error: kept as it is')
  })
  it('every call of the preload goes through it', () => {
    const src = readFileSync(join(__dirname, '../src/preload/index.ts'), 'utf8')
    expect(src.split('ipcRenderer.invoke(').length - 1).toBe(1)
  })
})

describe('a clock that was wrong', () => {
  const now = Date.UTC(2026, 11, 27, 12), s = { ...DEFAULT_AUTO_BACKUP, enabled: true }
  it('does not stop automatic backups', () => {
    expect(backupDue(s, now + 400 * 86_400_000, now + 400 * 86_400_000, now)).toBe(true)
    expect(backupDue(s, now - 60_000, now - 60_000, now)).toBe(false)
  })
  it('file names carry the local day', () => {
    for (const f of ['main/ipc.ts', 'main/exchange.ts', 'main/index.ts', 'renderer/src/operator/PlanningCenterDialog.tsx'])
      expect(readFileSync(join(__dirname, '../src', f), 'utf8')).not.toContain('toISOString().slice(0, 1')
  })
})

describe('a damaged library', () => {
  const setup = async () => {
    const d = folder(), path = join(d, 'library.db'), dirs = await ensureDirs(join(d, 'media')), old = testDb()
    createSong(old, song({ title: 'Kept' }))
    const file = addPicture(old, dirs.root, 'Unused picture', 'picture one')
    mkdirSync(join(d, 'Backups'))
    const good = join(d, 'Backups', 'LeurCast auto backup 2026-12-20 0930.shepbackup')
    await writeBackupFile(good, await collectBackup(old, dirs, ['songs'], new Date(), undefined, { listMedia: true }), dirs)
    writeFileSync(join(d, 'Backups', 'LeurCast auto backup 2026-12-19 0930.shepbackup'), 'not a backup')
    writeFileSync(path, 'not a library '.repeat(500))
    const asked: (string | null)[] = []
    const run = (answers: Answer[]) => openLibrary({
      path, log: () => undefined, backup: () => newestBackup([join(d, 'nowhere'), join(d, 'Backups')]),
      ask: async (_n, problem) => { asked.push(problem); return answers.shift()! },
      restore: async (db, p) => { await restoreBackup(db, dirs, p, ['songs', 'media']) }
    })
    return { d, path, dirs, file, good, asked, run }
  }
  it('is seen: another kind of file, an empty one, a hole in the middle', async () => {
    const { d, path } = await setup()
    expect(openChecked(path)).toBeNull()
    // Not left open: Windows would not let the file be renamed.
    if (existsSync('/proc/self/fd')) expect(readdirSync('/proc/self/fd').filter((f) => { try { return readlinkSync(`/proc/self/fd/${f}`).startsWith(d) } catch { return false } })).toEqual([])
    writeFileSync(join(d, 'e.db'), '')
    expect(openChecked(join(d, 'e.db'))).toBeNull()
    const ok = join(d, 'ok.db'), db = openChecked(ok)!
    for (let i = 0; i < 40; i++) createSong(db, song({ title: `Song ${i}` }))
    db.close()
    openChecked(ok)!.close()
    const b = readFileSync(ok); b.fill(0x55, 8192, 60_000); writeFileSync(ok, b)
    expect(openChecked(ok)).toBeNull()
  })
  it('comes back from the newest backup, with its media, and the damaged file is kept', async () => {
    const w = await setup()
    expect(newestBackup([join(w.d, 'Backups')])?.path).toBe(w.good)
    const r = (await w.run([{ do: 'restore', path: join(w.d, 'Backups', 'LeurCast auto backup 2026-12-19 0930.shepbackup') }, { do: 'restore', path: w.good }]))!
    expect(r.recovered).toBe('backup')
    expect(w.asked).toEqual([null, expect.any(String)]) // the bad backup changed nothing, and the question came again
    expect(listSongs(r.db, { query: '', trashed: false } as never).map((x) => x.title)).toEqual(['Kept'])
    expect(listAssets(r.db, all).map((a) => [a.name, a.fileName])).toEqual([['Unused picture', w.file]])
    r.db.close()
    const kept = readdirSync(w.d).filter((f) => f.startsWith('library damaged '))
    expect(readFileSync(join(w.d, kept[0]), 'utf8')).toMatch(/^not a library/)
  })
  it('an empty library lists the files of the media folder again; quitting changes nothing', async () => {
    const w = await setup()
    expect(await w.run([{ do: 'quit' }])).toBeNull()
    expect(readFileSync(w.path, 'utf8')).toMatch(/^not a library/)
    const r = (await w.run([{ do: 'empty' }]))!
    writeFileSync(join(w.dirs.root, '0123456789abcdef.png'), 'its name does not fit: damaged')
    expect(await adoptFiles(r.db, w.dirs)).toBe(1)
    expect(await adoptFiles(r.db, w.dirs)).toBe(0)
    expect(listAssets(r.db, all).map((a) => a.name)).toEqual(['Recovered picture 1'])
    r.db.close()
  })
  it('putAside keeps what SQLite wrote beside it', () => {
    const d = folder(), p = join(d, 'library.db')
    writeFileSync(p, 'a'); writeFileSync(`${p}-wal`, 'b')
    const n = putAside(p, new Date(2026, 0, 2, 3, 4, 5))
    expect(readdirSync(d).sort()).toEqual([n, `${n}-wal`])
    expect(n).toBe('library damaged 2026-01-02 030405.db')
  })
})
