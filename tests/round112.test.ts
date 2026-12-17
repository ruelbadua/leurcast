import { afterEach, describe, expect, it } from 'vitest'
import { mkdtempSync, promises as fs, readFileSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { collectBackup, restoreBackup, writeBackupFile, readBackupIndex } from '../src/main/backup'
import { ensureDirs, findMissing, importFiles, importMotionFiles, replaceFile } from '../src/main/mediaFiles'
import { allLiveAssets, sourcePathOf } from '../src/main/mediaRepo'
import { addItem, createPlaylist, getPlaylist, setItemGroup, updateItem } from '../src/main/playlistRepo'
import { createSong } from '../src/main/songRepo'
import { mapRefMedia, parseItemExtra, parseBackupManifest } from '../src/shared/backup'
import { song, testDb } from './helpers'

const clean: string[] = []
afterEach(() => { while (clean.length) rmSync(clean.pop()!, { recursive: true, force: true }) })
const world = async () => { const tmp = mkdtempSync(join(tmpdir(), 'r112-')); clean.push(tmp); return { db: testDb(), dirs: await ensureDirs(join(tmp, 'media')), tmp } }
const pad = (head: number[], tail = 40, salt = 0) => Buffer.from([...head, ...Array(tail).fill(salt)])
const ascii = (s: string) => s.split('').map((c) => c.charCodeAt(0))
const PNG = (salt = 1) => pad([0x89, ...ascii('PNG'), 0x0d, 0x0a, 0x1a, 0x0a], 40, salt)
const MP4 = (salt = 1) => pad([0, 0, 0, 0x18, ...ascii('ftyp')], 40, salt)
const MP3 = (salt = 1) => pad([...ascii('ID3'), 3, 0, 0, 0, 0, 0, 0, 0], 40, salt)
const src = (f: string) => readFileSync(join(__dirname, '..', f), 'utf8')

describe('Round 112: media straight from this computer', () => {
  it('brings files in with one step, hands back each one (new or already there) and remembers where it came from', async () => {
    const w = await world()
    const folder = join(w.tmp, 'Pictures'); await fs.mkdir(folder)
    await fs.writeFile(join(folder, 'Sunrise.png'), PNG(1)); await fs.writeFile(join(folder, 'Copy.png'), PNG(1)); await fs.writeFile(join(folder, 'Song.mp3'), MP3(2))
    const r = await importFiles(w.db, w.dirs, [join(folder, 'Sunrise.png'), join(folder, 'Copy.png'), join(folder, 'Song.mp3')])
    expect(r.picked!.map((a) => a.name)).toEqual(['Sunrise', 'Sunrise', 'Song']) // the copy is the same file: used once, never stored twice
    expect(r.added).toHaveLength(2)
    expect(sourcePathOf(w.db, r.picked![0].id)).toBe(join(folder, 'Sunrise.png'))
    expect(sourcePathOf(w.db, r.picked![2].id)).toBe(join(folder, 'Song.mp3'))
    const svg = join(folder, 'loop.svg'); await fs.writeFile(svg, '<svg xmlns="http://www.w3.org/2000/svg"><circle r="4"/></svg>')
    const m = await importMotionFiles(w.db, w.dirs, [svg], ['svg', 'gif'])
    expect(m.picked![0].category).toBe('motion'); expect(sourcePathOf(w.db, m.picked![0].id)).toBe(svg)
  })

  it('a library file keeps working when the original is moved, and a lost copy is relinked from where it came from', async () => {
    const w = await world()
    const p = join(w.tmp, 'clip.mp4'); await fs.writeFile(p, MP4(3))
    const a = (await importFiles(w.db, w.dirs, [p])).picked![0]
    await fs.rename(p, join(w.tmp, 'moved.mp4')) // the original moves: the library copy is still there
    expect(await findMissing(w.dirs, allLiveAssets(w.db))).toEqual([])
    await fs.rm(join(w.dirs.root, a.fileName)) // the library copy is lost
    expect(await findMissing(w.dirs, allLiveAssets(w.db))).toEqual([a.id])
    await replaceFile(w.db, w.dirs, a.id, join(w.tmp, 'moved.mp4')) // Locate… (or Relink, from the original place)
    expect(await findMissing(w.dirs, allLiveAssets(w.db))).toEqual([])
  })

  it('the picker offers the Local Library and this computer, and missing files can be found from playlists and presentations', () => {
    const v = src('src/renderer/src/operator/MediaViews.tsx')
    expect(v).toMatch(/data-picker-tab=\{id\}/); expect(v).toMatch(/pickFromComputer\(picker\.types\)/); expect(v).toMatch(/function LocalPickList/)
    expect(src('src/renderer/src/operator/AddContentBar.tsx')).toMatch(/multi: true/)
    expect(src('src/renderer/src/operator/PlaylistBody.tsx')).toMatch(/<MissingMediaBanner/)
    expect(src('src/renderer/src/operator/PresentationViews.tsx')).toMatch(/<MissingMediaBanner/)
  })
})

describe('Round 112: media named in an item’s settings', () => {
  it('maps every kind of reference and drops what is not available', () => {
    const map = (n: number) => (n === 5 ? 50 : n === 6 ? 60 : null)
    const ref = { music: { assetId: 5, title: 'x' }, countdown: { look: { bgAssetId: 6, bgMotion: 'a-5', design: 'ring' } }, media: { kind: 'motion', motion: 'a-9', assetId: 0 }, bg: { assetId: 7 }, action: { asset: { id: 6, kind: 'video' } }, text: 'a-5' }
    expect(mapRefMedia(ref, map)).toEqual({ music: { assetId: 50, title: 'x' }, countdown: { look: { bgAssetId: 60, bgMotion: 'a-50', design: 'ring' } }, media: { kind: 'motion', motion: null, assetId: 0 }, bg: { assetId: null }, action: { asset: { id: 60, kind: 'video' } }, text: 'a-5' })
  })
  it('checks the extra settings of an item', () => {
    expect(parseItemExtra({ ref: { a: 1 }, plannedSec: 300, hotkey: 'F5' })).toEqual({ ref: { a: 1 }, plannedSec: 300, hotkey: 'F5' })
    expect(parseItemExtra({ ref: [1] })).toBeNull()
    expect(parseItemExtra({ plannedSec: -1 })).toBeNull()
    expect(parseItemExtra({ ref: { big: 'x'.repeat(250_000) } })).toBeNull()
    expect(parseItemExtra({})).toEqual({})
  })
})

describe('Round 112: playlist export and import', () => {
  const build = async () => {
    const a = await world()
    const dir = join(a.tmp, 'files'); await fs.mkdir(dir)
    await fs.writeFile(join(dir, 'Sky.png'), PNG(4)); await fs.writeFile(join(dir, 'Pad.mp3'), MP3(5)); await fs.writeFile(join(dir, 'Intro.mp4'), MP4(6))
    const [pic, pad2, vid] = (await importFiles(a.db, a.dirs, [join(dir, 'Sky.png'), join(dir, 'Pad.mp3'), join(dir, 'Intro.mp4')])).picked!
    await fs.rm(join(a.dirs.root, vid.fileName)) // this video is missing on the exporting computer
    const s = createSong(a.db, song())
    const pl = createPlaylist(a.db, { name: 'Sunday 9am', eventName: 'Easter', serviceDate: '2026-04-05', isTemplate: false })
    addItem(a.db, pl.id, { type: 'song', songId: s.id })
    let full = addItem(a.db, pl.id, { type: 'slide', title: 'Countdown', text: '', background: '#000000', media: { assetId: pic.id, kind: 'image', dim: 10, fit: 'cover' } })
    const cd = full.items[1]
    a.db.prepare('UPDATE playlist_items SET ref_text = ? WHERE id = ?').run(JSON.stringify({ title: 'Countdown', text: '', background: '#000000', media: { assetId: pic.id, kind: 'image', dim: 10, fit: 'cover' }, color: 'red',
      countdown: { mode: 'duration', durationSec: 300, toTime: '10:00', caption: 'Starts in', look: { design: 'ring', bgAssetId: pic.id } }, music: { assetId: pad2.id, title: 'Pad', action: 'play' } }), cd.id)
    full = addItem(a.db, pl.id, { type: 'media', assetId: vid.id })
    updateItem(a.db, pl.id, cd.id, { plannedSec: 300, hotkey: 'Shift+1', notes: 'Start at 8:55' })
    updateItem(a.db, pl.id, full.items[0].id, { transpose: 2 })
    setItemGroup(a.db, pl.id, [full.items[0].id, cd.id], 'Worship')
    createPlaylist(a.db, { name: 'Other service', eventName: '', serviceDate: null, isTemplate: false })
    const file = join(a.tmp, 'Sunday.playlist.shepbackup')
    const c = await collectBackup(a.db, a.dirs, ['playlists'], new Date(), undefined, { usedFiles: true, playlistIds: [pl.id] })
    await writeBackupFile(file, c, a.dirs)
    return { a, file, c, pic, pad2, vid }
  }

  it('exports one playlist with the files it uses (and only that playlist)', async () => {
    const { c, file } = await build()
    expect(c.manifest.playlists.map((p) => p.meta.name)).toEqual(['Sunday 9am'])
    expect(c.manifest.songs).toHaveLength(1)
    expect(c.manifest.media.map((m) => [m.name, m.hasFile]).sort()).toEqual([['Intro', false], ['Pad', true], ['Sky', true]])
    const it1 = c.manifest.playlists[0].items[1]
    expect(it1.plannedSec).toBe(300); expect(it1.hotkey).toBe('Shift+1'); expect((it1.ref as { color?: string }).color).toBe('red')
    const idx = await readBackupIndex(file)
    expect(parseBackupManifest(JSON.parse(JSON.stringify(idx.manifest))).ok).toBe(true)
  })

  it('imports it as a new playlist with the same order, groups, settings and files; a file that was not in it can be located', async () => {
    const { file } = await build()
    const b = await world()
    const r = await restoreBackup(b.db, b.dirs, file, ['playlists'], { asNew: true, placeholders: true })
    expect(r.playlistIds).toHaveLength(1)
    const p = getPlaylist(b.db, r.playlistIds![0])!
    expect(p.name).toBe('Sunday 9am'); expect(p.eventName).toBe('Easter'); expect(p.serviceDate).toBe('2026-04-05')
    expect(p.items.map((i) => i.type)).toEqual(['song', 'slide', 'media'])
    expect(p.items.map((i) => i.group)).toEqual(['Worship', 'Worship', ''])
    expect(p.items[0].transpose).toBe(2)
    const cd = p.items[1]
    expect(cd.plannedSec).toBe(300); expect(cd.hotkey).toBe('Shift+1'); expect(cd.notes).toBe('Start at 8:55')
    const sky = allLiveAssets(b.db).find((x) => x.name === 'Sky')!, padB = allLiveAssets(b.db).find((x) => x.name === 'Pad')!
    expect(cd.custom?.color).toBe('red')
    expect(cd.custom?.music?.assetId).toBe(padB.id)
    expect(cd.custom?.countdown?.look?.bgAssetId).toBe(sky.id)
    expect(cd.custom?.media && cd.custom.media.kind !== 'motion' ? cd.custom.media.assetId : null).toBe(sky.id)
    // The video was not in the export: it is listed as missing (the item stays), and Locate… fixes it.
    const intro = allLiveAssets(b.db).find((x) => x.name === 'Intro')!
    expect(p.items[2].refId).toBe(intro.id)
    expect(await findMissing(b.dirs, allLiveAssets(b.db))).toEqual([intro.id])
    const found = join(b.tmp, 'Intro.mp4'); await fs.writeFile(found, MP4(6))
    await replaceFile(b.db, b.dirs, intro.id, found)
    expect(await findMissing(b.dirs, allLiveAssets(b.db))).toEqual([])
    // Importing again gives a second playlist with its own name and new ids; songs and files are reused, never doubled.
    const again = await restoreBackup(b.db, b.dirs, file, ['playlists'], { asNew: true, placeholders: true })
    const p2 = getPlaylist(b.db, again.playlistIds![0])!
    expect(p2.name).toBe('Sunday 9am (imported)'); expect(p2.id).not.toBe(p.id)
    expect(new Set(p2.items.map((i) => i.id)).size).toBe(3); expect(p2.items.some((i) => p.items.some((x) => x.id === i.id))).toBe(false)
    expect(again.songs.added).toBe(0); expect(again.media.added).toBe(0)
    expect(allLiveAssets(b.db)).toHaveLength(3)
  })

  it('an older backup without the new settings still restores as before', async () => {
    const { c } = await build()
    const old = JSON.parse(JSON.stringify(c.manifest))
    for (const p of old.playlists) for (const it of p.items) { delete it.ref; delete it.plannedSec; delete it.hotkey }
    expect(parseBackupManifest(old).ok).toBe(true)
  })

  it('the transfer dialog exports with files and reads both kinds of playlist file', () => {
    const ipc = src('src/main/ipc.ts')
    expect(ipc).toMatch(/exchange\.exportPlaylistPackage\(db, dirs, win\(\), pid\(v\)\)/)
    expect(ipc).toMatch(/extensions: \['shepbackup', 'json'\]/)
    expect(src('src/renderer/src/operator/TransferDialog.tsx')).toMatch(/commitPlaylistPackage/)
  })
})
