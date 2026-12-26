/** Round 188: whole libraries come in again, song files bring arrangements, imports say what was left out, replaced files in the stream's countdown. */
import { mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, describe, expect, it, vi } from 'vitest'
const picked = vi.hoisted(() => ({ files: [] as string[] }))
vi.mock('electron', () => ({ dialog: { showOpenDialog: async () => ({ canceled: false, filePaths: picked.files }) }, app: { getPath: () => '' } }))
import type { BrowserWindow } from 'electron'
import { collectBackup, restoreBackup, writeBackupFile } from '../src/main/backup'
import { importPlaylistPackage } from '../src/main/exchange'
import { ensureDirs } from '../src/main/mediaFiles'
import type { SqlDb } from '../src/main/migrate'
import { addItem, createPlaylist } from '../src/main/playlistRepo'
import { createSong, deleteSong, findDuplicates, findSameSong, getSong, normalize, songIndex } from '../src/main/songRepo'
import { previewSongFiles } from '../src/main/transfer'
import { addFileArrangements, importPlaylist, importSongs, playlistForExport, previewSongImport } from '../src/main/transferRepo'
import { exportSongsNative } from '../src/shared/nativeFormat'
import { frameMediaUrl } from '../src/shared/streamCountdownFrame'
import type { SongInput } from '../src/shared/types'
import { song, testDb } from './helpers'

const clean: string[] = []
afterEach(() => { while (clean.length) rmSync(clean.pop()!, { recursive: true, force: true }) })
const temp = (): string => { const d = mkdtempSync(join(tmpdir(), 'r188-')); clean.push(d); return d }
const arr = (id: string, name: string, ...order: string[]) => ({ id, name, order })
const titled = (title: string, body: string, over: Partial<SongInput> = {}): SongInput => song({ title, sections: [{ id: 'v', kind: 'verse', label: 'Verse 1', slides: [{ id: '1', body, background: null, media: null, format: null }] }], ...over })
/** How often the library is read as a whole while `run` works. */
const reads = (db: SqlDb, run: () => void): number => {
  const real = db.prepare.bind(db)
  let n = 0
  db.prepare = ((q: string) => { if (/AS first_body/.test(q)) n++; return real(q) }) as typeof db.prepare
  try { run() } finally { db.prepare = real }
  return n
}

describe('looking for songs that are already here', () => {
  it('finds what it found before: same title, or the same opening words', () => {
    const db = testDb()
    const a = createSong(db, titled('Grace & Peace', '[G]The long opening words')), b = createSong(db, titled('Other', 'The long opening words!')), c = createSong(db, titled('grace peace', 'Different'))
    deleteSong(db, createSong(db, titled('Grace Peace', 'The long opening words')).id)
    expect(findDuplicates(db, { title: 'GRACE, peace', firstSlide: 'the long opening words' })).toEqual([
      { id: a.id, title: 'Grace & Peace', reason: 'title' }, { id: b.id, title: 'Other', reason: 'lyrics' }, { id: c.id, title: 'grace peace', reason: 'title' }])
    expect(findDuplicates(db, { title: 'Other', firstSlide: 'Different', excludeId: b.id })).toEqual([])
    expect(findSameSong(db, titled('Grace Peace', 'the long opening words'))).toBe(a.id)
    expect(findSameSong(db, titled('Grace Peace', 'the long'))).toBeNull()
    expect(findDuplicates(db, { title: '!!', firstSlide: '' })).toEqual([])
    const index = songIndex(db)
    index.add(99, titled('New one', 'Words'))
    expect(index.same(titled('new ONE', 'words'))).toBe(99)
    expect(normalize('[G]A  b')).toBe('a b')
  })
  it('reads the library once, however many songs come in', async () => {
    const db = testDb(), many = Array.from({ length: 60 }, (_, i) => titled(`Song ${i}`, `Opening words of ${i}`))
    importSongs(db, many.slice(0, 30))
    let items: ReturnType<typeof previewSongImport> = []
    expect(reads(db, () => { items = previewSongImport(db, many.map((s) => ({ name: 'x', song: s, warnings: [] }))) })).toBe(1)
    expect(items.filter((x) => x.duplicates.length)).toHaveLength(30)
    const d = await ensureDirs(join(temp(), 'm')), from = testDb(), file = join(temp(), 'b.shepbackup')
    importSongs(from, [...many, many[59]])
    await writeBackupFile(file, await collectBackup(from, d, ['songs']), d)
    let work: Promise<unknown> = Promise.resolve()
    const real = db.prepare.bind(db)
    let n = 0
    db.prepare = ((q: string) => { if (/AS first_body/.test(q)) n++; return real(q) }) as typeof db.prepare
    work = restoreBackup(db, d, file, ['songs'])
    expect(((await work) as { songs: unknown }).songs).toEqual({ added: 30, existing: 31 }) // the song that is in it twice comes in once
    expect(n).toBe(1)
  })
  it('reads LeurCast’s own file of a whole library, which is larger than one song may be', async () => {
    const db = testDb(), file = join(temp(), 'all.json')
    writeFileSync(file, exportSongsNative(Array.from({ length: 1500 }, (_, i) => titled(`Song ${i}`, `Words ${i} ${'and more words '.repeat(300)}`))))
    picked.files = [file]
    const p = await previewSongFiles(db, {} as BrowserWindow, 4)
    expect([p!.items.length, p!.errors]).toEqual([1500, []])
    const text = join(temp(), 'big.txt')
    writeFileSync(text, 'x '.repeat(3 * 1024 * 1024))
    picked.files = [text]
    expect((await previewSongFiles(db, {} as BrowserWindow, 4))!.errors.join()).toContain('larger than 5 MB')
  })
})

describe('arrangements that come with files', () => {
  const file = () => song({ arrangements: [arr('a', 'Short', 'Chorus'), arr('b', 'Odd', 'Bridge')] })
  it('a song file gives them to a song that is already here, and only those', () => {
    const db = testDb(), mine = createSong(db, song({ author: 'Mine' })), other = titled('Not here', 'Words', { arrangements: [arr('c', 'One', 'Verse 1')] })
    const [x, y] = previewSongImport(db, [file(), other].map((s) => ({ name: 'f', song: s, warnings: [] })))
    expect([x.adds, y.adds]).toEqual([1, undefined])
    const r = addFileArrangements(db, [file(), other])
    expect(r.added).toBe(1)
    expect(r.notes.join()).toMatch(/“Odd” was not added/)
    expect(getSong(db, mine.id)!.arrangements!.map((z) => z.name)).toEqual(['Short'])
    expect(getSong(db, mine.id)!.author).toBe('Mine')
    expect(findSameSong(db, other)).toBeNull()
    expect(previewSongImport(db, [{ name: 'f', song: file(), warnings: [] }])[0].adds).toBeUndefined()
  })
  it('a playlist import says what was left out, in both kinds of file', async () => {
    const from = testDb(), s = createSong(from, file()), p = createPlaylist(from, { name: 'P', eventName: '', serviceDate: null, isTemplate: false })
    addItem(from, p.id, { type: 'song', songId: s.id })
    const here = testDb(); createSong(here, song())
    const x = playlistForExport(from, p.id)
    expect(importPlaylist(here, { playlist: x.meta, items: x.items } as Parameters<typeof importPlaylist>[1]).notes!.join()).toContain('“Odd”')
    const d = await ensureDirs(join(temp(), 'm')), path = join(temp(), 'p.shepbackup'), again = testDb()
    createSong(again, song())
    await writeBackupFile(path, await collectBackup(from, d, ['playlists'], new Date(), undefined, { playlistIds: [p.id], usedFiles: true }), d)
    expect((await importPlaylistPackage(again, d, path)).warnings.join()).toContain('“Odd”')
  })
})

it('a file replaced while LeurCast runs has another address in the stream’s countdown too', () => {
  expect(frameMediaUrl('media://asset/12?v=2', 'key=K')).toBe('/media/12?key=K&r=2')
  expect(frameMediaUrl('media://asset/12?v=2', '')).toBe('/media/12?r=2')
  expect(frameMediaUrl('media://asset/12', 'key=K')).toBe('/media/12?key=K')
  expect(frameMediaUrl('media://asset/12?v=../x', 'key=K')).toBe('media://asset/12?v=../x')
})
