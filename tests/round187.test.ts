/** Round 187: songs saved as ChordPro, and arrangements that travel to another computer. */
import { afterEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { collectBackup, restoreBackup, writeBackupFile } from '../src/main/backup'
import { ensureDirs, type MediaDirs } from '../src/main/mediaFiles'
import type { SqlDb } from '../src/main/migrate'
import { addItem, createPlaylist, getPlaylist, listPlaylists, updateItem } from '../src/main/playlistRepo'
import { createSong, getSong, listSongs } from '../src/main/songRepo'
import { importPlaylist, playlistForExport } from '../src/main/transferRepo'
import { MAX_ARRANGEMENTS, mergeArrangements } from '../src/shared/arrangements'
import type { BackupModule } from '../src/shared/backup'
import { toChordPro } from '../src/shared/chordpro'
import { isChordPro, parseChordPro } from '../src/shared/foreignSongs'
import type { SongInput } from '../src/shared/types'
import { song, testDb } from './helpers'

const clean: string[] = []
afterEach(() => { while (clean.length) rmSync(clean.pop()!, { recursive: true, force: true }) })
const temp = (): string => { const d = mkdtempSync(join(tmpdir(), 'r187-')); clean.push(d); return d }
const dirs = (): Promise<MediaDirs> => ensureDirs(join(temp(), 'media'))
const slide = (id: string, body: string) => ({ id, body, background: null, media: null, format: null })
const sec = (label: string, kind: string, ...bodies: string[]) => ({ id: label, kind, label, slides: bodies.map((b, i) => slide(`${label}${i}`, b)) })
const shape = (s: SongInput) => s.sections.map((x) => [x.kind, x.label, x.slides.map((y) => y.body)])

describe('ChordPro files', () => {
  const full = (): SongInput => song({
    title: 'Test {Song}', author: 'A. Writer, B. Writer', copyright: '© 2020 Nobody', ccliNumber: '1234567', key: 'Bb', tags: 'slow, praise',
    sections: [
      sec('Intro', 'intro', '[Bb] [Eb/G]'), sec('Verse 1', 'verse', '[Bb]Words in the [F]first line\nand a second', 'the next slide'),
      sec('Pre-Chorus', 'pre-chorus', 'getting [Gm7]near'), sec('Chorus 2', 'chorus', 'All [Eb]sing'), sec('Bridge', 'bridge', 'one\ntwo'),
      sec('Choir only', 'custom', '#1 of many\nsofter'), sec('Ending', 'ending', 'last [Bb]words')
    ]
  })
  it('come back with the same parts, slides, chords and details', () => {
    const text = toChordPro(full())
    expect(isChordPro(text)).toBe(true)
    const back = parseChordPro(text, 'file')
    expect(shape(back.song)).toEqual(shape(full()))
    expect(back.song).toMatchObject({ title: 'Test (Song)', author: 'A. Writer, B. Writer', copyright: '© 2020 Nobody', ccliNumber: '1234567', key: 'Bb', tags: 'slow, praise' })
    expect(back.warnings).toEqual([])
  })
  it('use only standard directives, one for each line, whatever the words are', () => {
    const text = toChordPro({ ...full(), title: 'Two\nlines}', author: '', key: undefined, copyright: '', ccliNumber: '', tags: '', sections: [sec('Verse [1]', 'verse', '{soc}\n[Softly] sing [G]on\n\n# not a remark'), sec('', 'custom', '')] })
    expect(text).toBe('{title: Two lines)}\n\n{start_of_verse: Verse 1}\n(soc)\n(Softly) sing [G]on\n\u200B# not a remark\n{end_of_verse}\n\n{start_of_verse: custom}\n{end_of_verse}\n')
  })
})

describe('arrangements of a song that is already here', () => {
  const S = { sections: [{ kind: 'verse', label: 'Verse 1' }, { kind: 'chorus', label: 'Chorus' }] }
  const a = (id: string, name: string, ...order: string[]) => ({ id, name, order })
  it('are added; its own are never changed or doubled', () => {
    const mine = [a('x', 'Short', 'Chorus')]
    const r = mergeArrangements({ ...S, arrangements: mine }, [a('x', 'Changed there', 'Verse 1'), a('y', 'short', 'chorus'), a('z', 'Short', 'Verse 1', 'Chorus'), a('w', 'Other parts', 'Bridge')])
    expect(r.list).toEqual([a('x', 'Short', 'Chorus'), a('z', 'Short (2)', 'Verse 1', 'Chorus')])
    expect([...r.ids]).toEqual([['x', 'x'], ['y', 'x'], ['z', 'z']])
    expect([r.added, r.left]).toEqual([1, ['Other parts']])
    expect(mine).toHaveLength(1)
    expect(mergeArrangements({ ...S, arrangements: r.list }, [a('z', 'Short', 'Verse 1', 'Chorus')]).added).toBe(0)
    const many = Array.from({ length: MAX_ARRANGEMENTS }, (_, i) => a(`m${i}`, `N${i}`, 'Chorus'))
    expect(mergeArrangements({ ...S, arrangements: many }, [a('q', 'One more', 'Verse 1')])).toMatchObject({ added: 0, left: ['One more'] })
  })
  const theirs = (db: SqlDb, over: Partial<SongInput> = {}) => {
    const s = createSong(db, song({ arrangements: [a('t1', 'Short', song().sections[0].label), a('t2', 'Twice', song().sections[1].label, song().sections[1].label)], ...over }))
    const p = createPlaylist(db, { name: 'Service', eventName: '', serviceDate: null, isTemplate: false })
    const full = addItem(db, p.id, { type: 'song', songId: s.id })
    updateItem(db, p.id, full.items[0].id, { arrangement: 't1' })
    return { s, p }
  }
  const carry = async (from: SqlDb, to: SqlDb, mods: BackupModule[]) => {
    const d = await dirs(), file = join(temp(), 'b.shepbackup')
    await writeBackupFile(file, await collectBackup(from, d, mods), d)
    return restoreBackup(to, await dirs(), file, mods)
  }
  it('come with a backup, and the service uses the right one', async () => {
    const A = testDb(), B = testDb()
    theirs(A)
    const here = createSong(B, song({ author: 'Mine', arrangements: [a('m1', 'Short', song().sections[0].label), a('t2', 'Mine', song().sections[0].label)] }))
    const r = await carry(A, B, ['songs', 'playlists'])
    expect(r.songs).toEqual({ added: 0, existing: 1 })
    expect(r.arrangements).toBeUndefined() // Short is the same, t2 is known here
    expect(getSong(B, here.id)).toEqual(here)
    expect(getPlaylist(B, listPlaylists(B, false)[0].id)!.items[0].arrangement?.id).toBe('m1')
    const C = testDb(), plain = createSong(C, song({ author: 'Mine' }))
    const r2 = await carry(A, C, ['songs', 'playlists'])
    expect(r2.arrangements).toBe(2)
    const now = getSong(C, plain.id)!
    expect({ ...now, updatedAt: '', arrangements: [] }).toEqual({ ...plain, updatedAt: '', arrangements: [] })
    expect(now.arrangements!.map((x) => x.name)).toEqual(['Short', 'Twice'])
    expect(getPlaylist(C, listPlaylists(C, false)[0].id)!.items[0].arrangement?.name).toBe('Short')
    expect((await carry(A, C, ['songs', 'playlists'])).arrangements).toBeUndefined()
  })
  it('say so when they do not fit, and stay out of a restore of the usage history alone', async () => {
    const A = testDb(), B = testDb()
    theirs(A)
    const here = createSong(B, song({ sections: [song().sections[0]] }))
    const r = await carry(A, B, ['songs', 'playlists'])
    expect(r.arrangements).toBe(1)
    expect(r.warnings.join()).toContain('“Twice” was not added')
    expect(getSong(B, here.id)!.sections).toHaveLength(1)
    const C = testDb(), c = createSong(C, song())
    await carry(A, C, ['usage'])
    expect(getSong(C, c.id)!.arrangements ?? []).toEqual([])
  })
  it('come with a playlist file too', () => {
    const A = testDb(), B = testDb(), { p } = theirs(A), x = playlistForExport(A, p.id), here = createSong(B, song())
    const r = importPlaylist(B, { playlist: x.meta, items: x.items } as Parameters<typeof importPlaylist>[1])
    expect(r).toMatchObject({ songsCreated: 0, songsReused: 1 })
    expect(getSong(B, here.id)!.arrangements).toHaveLength(2)
    expect(listSongs(B, { query: '', trashed: false } as Parameters<typeof listSongs>[1])).toHaveLength(1)
  })
})
