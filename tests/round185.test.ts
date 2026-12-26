/** Round 185: what is set stays with its own slide or item, and what is saved comes back complete. */
import { createRequire } from 'module'
import { afterEach, describe, expect, it } from 'vitest'
import { mkdtempSync, promises as fs, readdirSync, readFileSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { createHash, randomUUID } from 'crypto'
import { collectBackup, readBackupIndex, restoreBackup, writeBackupFile } from '../src/main/backup'
import { copyItemLinks, tidyLinks } from '../src/main/links'
import { ensureDirs, type MediaDirs } from '../src/main/mediaFiles'
import { getAsset, insertAsset, listAssets, ownerOf, setMarkers, setOwner } from '../src/main/mediaRepo'
import { migrate, type SqlDb } from '../src/main/migrate'
import { addItem, createPlaylist, deletePlaylist, duplicatePlaylist, getPlaylist, listPlaylists, purgePlaylist, removeItem, reorderPlaylists, updateItem } from '../src/main/playlistRepo'
import { createPresentation, deletePresentation, getPresentation, listPresentations, purgePresentation, reorderPresentations, savePresentation } from '../src/main/presentationRepo'
import { SettingsStore } from '../src/main/settings'
import { createSong, duplicateSong, getSong, listSongs, saveSong } from '../src/main/songRepo'
import { createTheme, ensurePresets, listThemes } from '../src/main/themeRepo'
import { importPlaylist, playlistForExport } from '../src/main/transferRepo'
import { BACKUP_MODULES, parseBackupManifest, type BackupModule } from '../src/shared/backup'
import { DEFAULT_CAMERA } from '../src/shared/camera'
import { STARTER_DESIGNS } from '../src/shared/countdownCustom'
import { DEFAULT_FORMAT } from '../src/shared/format'
import { cueKey } from '../src/shared/macros'
import { exportSongsNative, parseSongsNative } from '../src/shared/nativeFormat'
import { DEFAULT_PROP } from '../src/shared/overlays'
import { newPresSlide } from '../src/shared/slideElements'
import { DEFAULT_STREAM_LAYOUT } from '../src/shared/streamLayout'
import { DEFAULT_SETTINGS, validateSetting } from '../src/shared/validate'
import type { SongFull } from '../src/shared/types'
import { song, testDb } from './helpers'

const clean: string[] = []
afterEach(() => { while (clean.length) rmSync(clean.pop()!, { recursive: true, force: true }) })
const ids = (s: SongFull): string[] => s.sections.flatMap((x) => x.slides.map((y) => y.id))
const inputOf = ({ id: _i, createdAt: _c, updatedAt: _u, ...s }: SongFull) => s
const deck = (title: string, n = 2) => ({
  title, category: 'sermon' as const, isTemplate: false, background: '#101820', backgroundMedia: null, format: { ...DEFAULT_FORMAT },
  slides: Array.from({ length: n }, (_, i) => newPresSlide('title', randomUUID, `${title} ${i + 1}`))
})
const service = (db: SqlDb, name: string) => createPlaylist(db, { name, eventName: '', serviceDate: null, isTemplate: false })
const words = (title: string) => ({ type: 'slide' as const, title, text: title, background: '#112233' })

describe('a slide keeps its name', () => {
  it('when a slide is added before it, it is moved, or the song is saved again', () => {
    const db = testDb(), s = createSong(db, song())
    const before = ids(s), other = ids(createSong(db, song({ title: 'Other' })))
    const added = randomUUID()
    const next = inputOf(getSong(db, s.id)!)
    next.sections[0].slides.unshift({ id: added, body: 'New first', background: null, media: null, format: null })
    saveSong(db, s.id, next)
    expect(ids(getSong(db, s.id)!)).toEqual([added, ...before])
    next.sections.reverse()
    saveSong(db, s.id, next)
    expect(ids(getSong(db, s.id)!)).toEqual([before[1], before[2], added, before[0]])
    expect(new Set([...ids(getSong(db, s.id)!), ...other]).size).toBe(7)
  })
  it('comes back with it after Undo, and is never given to a copy', () => {
    const db = testDb(), s = createSong(db, song())
    const full = inputOf(s), less = { ...full, sections: [full.sections[1]] }
    saveSong(db, s.id, less)
    saveSong(db, s.id, full)
    expect(ids(getSong(db, s.id)!)).toEqual(ids(s))
    expect(ids(duplicateSong(db, s.id)).some((x) => ids(s).includes(x))).toBe(false)
    // The same slide pasted twice, or into another song: one keeps the name.
    const twice = { ...full, sections: [full.sections[0], { ...full.sections[0], id: 'z' }] }
    saveSong(db, s.id, twice)
    expect(new Set(ids(getSong(db, s.id)!)).size).toBe(2)
    const b = createSong(db, song({ title: 'B' }))
    saveSong(db, b.id, { ...inputOf(b), sections: twice.sections })
    expect(ids(getSong(db, b.id)!)).not.toContain(ids(s)[0])
    // Names a file or an import made up are not trusted to be the only ones.
    saveSong(db, b.id, song({ title: 'B' }))
    expect(ids(getSong(db, b.id)!)).not.toContain('a1')
  })
  it('in presentations too', () => {
    const db = testDb(), p = createPresentation(db, deck('Talk'))
    const at = p.slides.map((x) => x.id)
    const extra = newPresSlide('title', randomUUID, 'Before')
    savePresentation(db, p.id, { ...p, slides: [extra, ...p.slides] })
    expect(getPresentation(db, p.id)!.slides.map((x) => x.id)).toEqual([extra.id, ...at])
  })
  it('gives each text, media and Bible slide of a service its own cue', () => {
    expect(cueKey('3:s')).toBe('item:3:s')
    expect(cueKey('4:s')).not.toBe(cueKey('3:s'))
    expect(cueKey('4:m')).toBe('item:4:m')
    expect(cueKey('4:v:0')).toBe('item:4:v:0')
    expect(cueKey('4:17')).toBe('17') // a song's slide: the same in every service
    expect(cueKey('4:s17')).toBe('s17')
  })
})

describe('numbers are never used twice', () => {
  it('for service items, services and presentations', () => {
    const db = testDb(), p = service(db, 'A')
    addItem(db, p.id, words('one'))
    const two = addItem(db, p.id, words('two')).items[1].id
    removeItem(db, p.id, two)
    const three = addItem(db, p.id, words('three')).items[1].id
    expect(three).toBeGreaterThan(two)
    deletePlaylist(db, p.id)
    purgePlaylist(db, p.id)
    const q = service(db, 'B')
    expect(q.id).toBeGreaterThan(p.id)
    expect(addItem(db, q.id, words('four')).items[0].id).toBeGreaterThan(three) // items that went with their service count too
    const d = createPresentation(db, deck('X'))
    deletePresentation(db, d.id)
    expect(purgePresentation(db, d.id)).toBe(true)
    expect(createPresentation(db, deck('Y')).id).toBeGreaterThan(d.id)
  })
  it('and copying a service keeps the order and gives new numbers', () => {
    const db = testDb(), p = service(db, 'A')
    for (const t of ['one', 'two', 'three']) addItem(db, p.id, words(t))
    const c = duplicatePlaylist(db, p.id)
    expect(c.items.map((x) => x.title)).toEqual(['one', 'two', 'three'])
    expect(c.items.map((x) => x.id)).toEqual([4, 5, 6])
  })
  it('copies the timelines and cues of the items with the service', () => {
    const db = testDb(), st = new SettingsStore(db), p = service(db, 'A')
    addItem(db, p.id, words('one'))
    const [a, b] = addItem(db, p.id, words('two')).items.map((x) => x.id)
    const cues = [{ atMs: 1000, do: 'next' as const }]
    st.set('timelines', { [`item:${b}`]: cues })
    st.set('slideCues', { [`item:${a}:s`]: 'mac', song1: 'mac2' })
    const c = duplicatePlaylist(db, p.id)
    copyItemLinks(db, st, p.id, c.id)
    expect(st.get('timelines')).toEqual({ [`item:${b}`]: cues, [`item:${c.items[1].id}`]: cues })
    expect(st.get('slideCues')).toEqual({ [`item:${a}:s`]: 'mac', song1: 'mac2', [`item:${c.items[0].id}:s`]: 'mac' })
  })
})

describe('a library from before this round', () => {
  const all = readdirSync(join(__dirname, '..', 'migrations')).filter((f) => f.endsWith('.sql')).map((f) => ({ version: parseInt(f, 10), name: f, sql: readFileSync(join(__dirname, '..', 'migrations', f), 'utf8') }))
  const old = (): SqlDb => {
    const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite')
    const db = new DatabaseSync(':memory:') as SqlDb
    db.exec('PRAGMA foreign_keys = ON')
    migrate(db, all.filter((m) => m.version < 17))
    return db
  }
  const put = (db: SqlDb, k: string, v: unknown) => db.prepare('INSERT INTO settings(key, value, updated_at) VALUES (?,?,?)').run(k, typeof v === 'string' ? v : JSON.stringify(v), '')
  it('keeps the cues it has, and never gives a number still in use by a setting', () => {
    const db = old()
    db.exec(`INSERT INTO songs(id, title) VALUES (1, 'Old song');
      INSERT INTO song_sections(id, song_id, kind, label, position) VALUES (1, 1, 'verse', 'Verse 1', 0);
      INSERT INTO slides(id, song_id, section_id, position, body) VALUES (7, 1, 1, 0, 'First'), (8, 1, 1, 1, 'Second');
      INSERT INTO playlists(id, name) VALUES (3, 'S');
      INSERT INTO playlist_items(id, playlist_id, position, item_type, ref_text) VALUES (5, 3, 0, 'slide', '{"title":"Hi","text":"Hi","background":"#112233","media":null}');`)
    put(db, 'timelines', { 'item:5': [], 'item:40': [{ atMs: 0, do: 'next' }] })
    put(db, 'serviceStarts', { 9: '10:00' })
    put(db, 'schedule', [{ do: { type: 'goLiveItem', playlistId: 12, itemId: 44 } }, { do: { type: 'music', playlistId: 'abc' } }])
    put(db, 'slideCues', { 8: 'second', 99: 'gone', s: 'text', m: 'media' })
    expect(migrate(db, all)).toEqual([17, 18])
    expect(db.prepare('SELECT name, last FROM id_marks ORDER BY name').all().map((r) => ({ ...(r as object) }))).toEqual([{ name: 'playlist_items', last: 44 }, { name: 'playlists', last: 12 }, { name: 'presentations', last: 0 }])
    const s = getSong(db, 1)!
    expect(ids(s)).toEqual(['7', '8'])
    const st = new SettingsStore(db)
    expect(tidyLinks(db, st)).toBeGreaterThan(0)
    expect(st.get('slideCues')).toEqual({ 8: 'second', 'item:5:s': 'text' }) // the only text slide there is: the cue was meant for it
    expect(st.get('timelines')).toEqual({ 'item:5': [] })
    expect(st.get('serviceStarts')).toEqual({})
    expect(tidyLinks(db, st)).toBe(0)
    const more = inputOf(s)
    more.sections[0].slides.unshift({ id: randomUUID(), body: 'New', background: null, media: null, format: null })
    saveSong(db, 1, more)
    expect(getSong(db, 1)!.sections[0].slides.find((x) => x.id === '8')?.body).toBe('Second')
    expect(service(db, 'T').id).toBe(13)
    expect(addItem(db, 3, words('x')).items[1].id).toBe(45)
  })
  it('is not stopped by a damaged setting', () => {
    const db = old()
    put(db, 'timelines', '{oops')
    put(db, 'schedule', '5')
    put(db, 'serviceStarts', '[1,2]')
    expect(migrate(db, all)).toEqual([17, 18])
  })
  it('drops a cue shared by several text slides', () => {
    const db = testDb(), st = new SettingsStore(db), p = service(db, 'A')
    addItem(db, p.id, words('one'))
    addItem(db, p.id, words('two'))
    st.set('slideCues', { s: 'x' })
    expect(tidyLinks(db, st)).toBe(1)
    expect(st.get('slideCues')).toEqual({})
  })
})

describe('song files', () => {
  const arrangements = [{ id: 'short', name: 'Short', order: ['Chorus', 'Verse 1'] }]
  it('keep arrangements and built-in loops, not pictures or own loops', () => {
    const loop = { assetId: 0, kind: 'motion' as const, motion: 'aurora', dim: 20, fit: 'cover' as const }
    const s = song({ arrangements, backgroundMedia: loop })
    s.sections[0].slides[0].media = 'none'
    s.sections[1].slides[0].media = { ...loop, motion: 'a-3' }
    s.sections[1].slides[1].media = { assetId: 4, kind: 'image', dim: 0, fit: 'cover' }
    const [back] = parseSongsNative(exportSongsNative([s]))
    expect(back.arrangements).toEqual(arrangements)
    expect(back.backgroundMedia).toEqual(loop)
    expect(back.sections.flatMap((x) => x.slides.map((y) => y.media))).toEqual(['none', null, null])
  })
  it('and so do playlist files', () => {
    const db = testDb(), p = service(db, 'A')
    addItem(db, p.id, { type: 'song', songId: createSong(db, song({ arrangements })).id })
    const { meta, items } = playlistForExport(db, p.id)
    const db2 = testDb()
    importPlaylist(db2, { format: 'worship-presenter/playlist', version: 1, exportedAt: '', playlist: meta, items })
    expect(getSong(db2, 1)!.arrangements).toEqual(arrangements)
  })
})

describe('a complete backup', () => {
  const every = BACKUP_MODULES.map((m) => m.id) as BackupModule[]
  async function world() {
    const tmp = mkdtempSync(join(tmpdir(), 'r185-'))
    clean.push(tmp)
    const db = testDb()
    ensurePresets(db)
    return { db, tmp, dirs: await ensureDirs(join(tmp, 'media')) }
  }
  async function file(w: { db: SqlDb; dirs: MediaDirs }, name: string, category: 'image' | 'video' | 'audio', mime: string): Promise<number> {
    const bytes = Buffer.from(name), sha = createHash('sha256').update(bytes).digest('hex'), fileName = `${sha.slice(0, 16)}.bin`
    await fs.writeFile(join(w.dirs.root, fileName), bytes)
    return insertAsset(w.db, { category, name, fileName, sha256: sha, sizeBytes: bytes.length, mime }).id
  }
  async function church() {
    const w = await world()
    const f = { logo: await file(w, 'Logo', 'image', 'image/png'), wall: await file(w, 'Wall', 'image', 'image/png'), film: await file(w, 'Film', 'video', 'video/mp4'), tune: await file(w, 'Tune', 'audio', 'audio/mpeg'), loop: await file(w, 'Loop', 'video', 'video/mp4'), page: await file(w, 'Page 1', 'image', 'image/png') }
    setMarkers(w.db, f.film, [{ id: 'm1', name: 'Testimony', ms: 5000 }])
    setOwner(w.db, f.page, 'slides')
    const s = createSong(w.db, song({ arrangements: [{ id: 'short', name: 'Short', order: ['Chorus'] }] }))
    const ann = createPresentation(w.db, deck('Announcements')), talk = createPresentation(w.db, { ...deck('Talk'), backgroundMedia: { assetId: f.page, kind: 'image', dim: 0, fit: 'cover' } })
    reorderPresentations(w.db, [talk.id, ann.id])
    const theme = createTheme(w.db, 'Warm', 'Custom', { background: '#221100', media: null, format: { ...DEFAULT_FORMAT } })
    const a = service(w.db, 'Alpha'), b = service(w.db, 'Beta')
    reorderPlaylists(w.db, [b.id, a.id])
    addItem(w.db, b.id, words('Welcome'))
    const it = addItem(w.db, b.id, { type: 'song', songId: s.id }).items
    updateItem(w.db, b.id, it[1].id, { arrangement: 'short' })
    const bg = (assetId: number) => ({ ...DEFAULT_STREAM_LAYOUT.background, kind: 'image' as const, assetId })
    const ownLoop = { ...DEFAULT_STREAM_LAYOUT.background, kind: 'motion' as const, motion: `a-${f.loop}` }
    const layout = { ...DEFAULT_STREAM_LAYOUT, background: bg(f.wall), layers: [{ id: 'l1', name: 'Logo', x: 1, y: 1, w: 10, h: 10, opacity: 100, visible: true, kind: 'image' as const, assetId: f.logo, fit: 'contain' as const }] }
    const scene = { ...DEFAULT_CAMERA.stream, bg: bg(f.wall) }
    const settings: Record<string, unknown> = {
      ...DEFAULT_SETTINGS,
      defaultThemeId: theme.id,
      bible: { ...DEFAULT_SETTINGS.bible, options: { ...DEFAULT_SETTINGS.bible.options, media: { assetId: f.wall, kind: 'image', dim: 0, fit: 'cover' } } },
      props: [{ ...DEFAULT_PROP, id: 'p1', name: 'Loop', kind: 'slideshow', presentationId: ann.id }],
      streamLayout: layout,
      streamLayouts: [{ id: 'sl1', name: 'Main', background: ownLoop, program: layout.program, layers: layout.layers }],
      streamScenes: [{ id: 'sc1', name: 'Before', followAtZero: true, items: [{ kind: 'video', assetId: f.film, title: 'Film' }, { kind: 'slides', presentationId: ann.id, title: 'Announcements', seconds: 8 }, { kind: 'picture', assetId: f.wall, title: 'Wall', seconds: 8 }, { kind: 'loop', motion: `a-${f.loop}`, title: 'Loop', seconds: 8 }] }],
      camera: { ...DEFAULT_CAMERA, stream: scene },
      cameraPresets: [{ id: 'cp1', name: 'Equal', scene }],
      countdownDesigns: [{ ...STARTER_DESIGNS[0], id: 'mine', background: { ...STARTER_DESIGNS[0].background, kind: 'image', assetId: f.wall } }],
      audioPlaylists: [{ id: 'pre', name: 'Before', trackIds: [f.tune], loop: 'off', shuffle: false, fadeOutSec: 0 }],
      audioGenres: { [f.tune]: 'Worship' },
      slideCues: { [ids(s)[1]]: 'mac1', [talk.slides[1].id]: 'mac2', [`item:${it[0].id}:s`]: 'mac3', [`${ids(s)[0]}~2`]: 'mac4' },
      timelines: { [`item:${it[1].id}`]: [{ atMs: 2000, do: 'next' }] },
      serviceStarts: { [b.id]: '10:00' },
      schedule: [{ id: 'x1', name: 'Go', enabled: true, time: '09:55', days: [0], date: null, do: { type: 'goLiveItem', playlistId: b.id, itemId: it[1].id } }]
    }
    for (const [k, v] of Object.entries(settings)) expect([k, validateSetting(k, v)]).toEqual([k, { ok: true }])
    const store = new SettingsStore(w.db)
    for (const [k, v] of Object.entries(settings)) store.set(k, v)
    return { ...w, f, s, ann, talk, theme, a, b, it, settings, store }
  }
  const save = async (w: Awaited<ReturnType<typeof church>>, modules = every, change?: (m: Record<string, unknown>) => void): Promise<string> => {
    const c = await collectBackup(w.db, w.dirs, modules, new Date(), w.settings)
    change?.(c.manifest as unknown as Record<string, unknown>)
    const path = join(w.tmp, `${randomUUID()}.bak`)
    await writeBackupFile(path, c, w.dirs)
    return path
  }
  /** Another computer: its own songs, files, services and decks already have the first numbers. */
  async function elsewhere() {
    const w = await world()
    for (let i = 0; i < 9; i++) await file(w, `Theirs ${i}`, 'audio', 'audio/mpeg')
    createSong(w.db, song({ title: 'Theirs' }))
    for (let i = 0; i < 4; i++) { createPresentation(w.db, deck(`Theirs ${i}`)); addItem(w.db, service(w.db, `Theirs ${i}`).id, words('Theirs')); createTheme(w.db, `Theirs ${i}`, 'Custom', { background: '#000000', media: null, format: { ...DEFAULT_FORMAT } }) }
    return w
  }

  it('brings everything back on another computer, pointing at the right things', async () => {
    const w = await church(), n = await elsewhere()
    const r = await restoreBackup(n.db, n.dirs, await save(w), every)
    expect(r.warnings).toEqual([])
    const v = r.settings.values as never as typeof DEFAULT_SETTINGS
    expect(Object.keys(v).sort()).toEqual(Object.keys(w.settings).filter((k) => !['audienceDisplayId', 'stageDisplayId', 'outputKey', 'controlKey'].includes(k)).sort())
    const name = (id: number | null | undefined): string | undefined => (id ? getAsset(n.db, id)?.name : undefined)
    const loop = (m: string | null | undefined) => name(Number(m?.slice(2)))
    const film = listAssets(n.db, { query: 'Film', type: null, category: null, trashed: false })[0]
    expect(film.markers).toEqual([{ id: 'm1', name: 'Testimony', ms: 5000 }])
    const listed = listAssets(n.db, { query: '', type: null, category: null, trashed: false }).map((x) => x.name)
    expect(listed).toContain('Logo')
    expect(listed).not.toContain('Page 1') // a slide's own picture stays out of the media library
    const talk = getPresentation(n.db, listPresentations(n.db, { query: 'Talk', templates: false, trashed: false })[0].id)!
    expect([name((talk.backgroundMedia as { assetId: number }).assetId), ownerOf(n.db, (talk.backgroundMedia as { assetId: number }).assetId)]).toEqual(['Page 1', 'slides'])

    expect(listThemes(n.db).find((t) => t.id === v.defaultThemeId)?.name).toBe('Warm')
    expect(name((v.bible.options.media as { assetId: number }).assetId)).toBe('Wall')
    expect(getPresentation(n.db, v.props[0].presentationId!)?.title).toBe('Announcements')
    expect([name(v.streamLayout.background.assetId), name((v.streamLayout.layers[0] as { assetId: number }).assetId)]).toEqual(['Wall', 'Logo'])
    expect(loop(v.streamLayouts[0].background.motion)).toBe('Loop')
    const [i0, i1, i2, i3] = v.streamScenes[0].items as never as { assetId: number; presentationId: number; motion: string }[]
    expect([name(i0.assetId), getPresentation(n.db, i1.presentationId)?.title, name(i2.assetId), loop(i3.motion)]).toEqual(['Film', 'Announcements', 'Wall', 'Loop'])
    expect([name(v.camera.stream.bg?.assetId), name(v.cameraPresets[0].scene.bg?.assetId), name(v.countdownDesigns[0].background.assetId)]).toEqual(['Wall', 'Wall', 'Wall'])
    expect(name(v.audioPlaylists[0].trackIds[0])).toBe('Tune')
    expect(Object.entries(v.audioGenres).map(([k, g]) => [name(Number(k)), g])).toEqual([['Tune', 'Worship']])

    const s = getSong(n.db, listSongs(n.db, { query: 'Amazing', trashed: false })[0].id)!
    expect(s.arrangements).toEqual(w.s.arrangements)
    const mine = listPlaylists(n.db, false).filter((p) => !p.name.startsWith('Theirs')).map((p) => p.name)
    expect(mine).toEqual(['Beta', 'Alpha']) // the order made by hand
    expect(listPresentations(n.db, { query: '', templates: false, trashed: false }).filter((p) => !p.title.startsWith('Theirs')).map((p) => p.title)).toEqual(['Talk', 'Announcements'])
    const beta = getPlaylist(n.db, listPlaylists(n.db, false).find((p) => p.name === 'Beta')!.id)!
    expect(beta.items[1].arrangement?.name).toBe('Short')
    expect(beta.items[1].slides).toHaveLength(2)
    expect(v.slideCues).toEqual({ [ids(s)[1]]: 'mac1', [talk.slides[1].id]: 'mac2', [`item:${beta.items[0].id}:s`]: 'mac3', [`${ids(s)[0]}~2`]: 'mac4' })
    expect(v.timelines).toEqual({ [`item:${beta.items[1].id}`]: [{ atMs: 2000, do: 'next' }] })
    expect(v.serviceStarts).toEqual({ [beta.id]: '10:00' })
    expect(v.schedule[0].do).toEqual({ type: 'goLiveItem', playlistId: beta.id, itemId: beta.items[1].id })
  })

  it('changes nothing in the library it came from, and keeps what was set since', async () => {
    const w = await church()
    const path = await save(w)
    const c = addItem(w.db, service(w.db, 'Gamma').id, words('New'))
    w.store.set('serviceStarts', { [w.b.id]: '11:00', [c.id]: '18:00' })
    const r = await restoreBackup(w.db, w.dirs, path, every)
    expect(r.warnings).toEqual([])
    expect([r.songs.added, r.presentations.added, r.themes.added, r.playlists.added, r.media.added]).toEqual([0, 0, 0, 0, 0])
    const { audienceDisplayId: _a, stageDisplayId: _s, outputKey: _o, controlKey: _c, serviceStarts: _t, ...same } = w.settings
    const { serviceStarts, ...got } = r.settings.values
    expect(got).toEqual(same)
    expect(serviceStarts).toEqual({ [w.b.id]: '10:00', [c.id]: '18:00' })
    expect(ownerOf(w.db, w.f.page)).toBe('slides')
  })

  it('leaves out settings whose service, slides or files did not come along, and says so', async () => {
    const w = await church(), n = await elsewhere()
    const r = await restoreBackup(n.db, n.dirs, await save(w, ['settings']), ['settings'])
    const v = r.settings.values as never as typeof DEFAULT_SETTINGS
    expect([v.defaultThemeId, v.props[0].presentationId, v.timelines, v.serviceStarts, v.slideCues, v.schedule]).toEqual([null, undefined, {}, {}, {}, []])
    expect([v.streamLayout.background.assetId, v.streamScenes[0].items, v.audioPlaylists[0].trackIds, v.audioGenres, v.bible.options.media]).toEqual([null, [], [], {}, null])
    expect(r.warnings.join(' ')).toMatch(/not in this library/)
    // At home the same settings need nothing else.
    const home = await restoreBackup(w.db, w.dirs, await save(w, ['settings']), ['settings'])
    expect(home.settings.values.schedule).toEqual(w.settings.schedule)
    expect(home.settings.values.slideCues).toEqual(w.settings.slideCues)
  })

  it('does not carry what was set for deleted things', async () => {
    const w = await church(), n = await elsewhere()
    w.settings.timelines = { ...(w.settings.timelines as object), 'item:9999': [] }
    w.settings.slideCues = { ...(w.settings.slideCues as object), gone: 'x', s: 'y' }
    const r = await restoreBackup(n.db, n.dirs, await save(w), every)
    expect(r.warnings).toEqual([])
    expect([Object.keys(r.settings.values.timelines as object), Object.keys(r.settings.values.slideCues as object)].map((x) => x.length)).toEqual([1, 4])
  })

  it('finds one of the app’s own themes by name', async () => {
    const w = await church(), n = await elsewhere()
    const own = listThemes(w.db).find((t) => t.builtin)!
    n.db.prepare('UPDATE themes SET id = id + 500').run()
    w.settings.defaultThemeId = own.id
    const r = await restoreBackup(n.db, n.dirs, await save(w), every)
    expect(listThemes(n.db).find((t) => t.id === r.settings.values.defaultThemeId)?.name).toBe(own.name)
  })

  it('reads a backup made before this round, and leaves timelines and start times here alone', async () => {
    const older = (m: Record<string, unknown>): void => { for (const k of ['ids', 'library', 'presentationOrder', 'defaultTheme']) delete m[k] }
    const w = await church(), n = await elsewhere()
    const path = await save(w, every, older)
    const store = new SettingsStore(n.db)
    const mine = { id: 'here', name: 'Ours', enabled: true, time: '08:00', days: [0], date: null, do: { type: 'goLiveItem' as const, playlistId: 1, itemId: 1 } }
    store.set('schedule', [mine])
    const r = await restoreBackup(n.db, n.dirs, path, every)
    expect(r.settings.values.schedule).toEqual([mine])
    expect('timelines' in r.settings.values || 'serviceStarts' in r.settings.values).toBe(false)
    expect((r.settings.values.props as { presentationId?: number }[])[0].presentationId).toBeUndefined()
    // In its own library the files have the same numbers, so its presentations and themes do too.
    const home = await restoreBackup(w.db, w.dirs, path, every)
    expect([home.settings.values.defaultThemeId, home.settings.values.props]).toEqual([w.theme.id, w.settings.props])
    expect(home.settings.values.schedule).toEqual(w.settings.schedule)
  })

  it('does not trust the numbers in a changed file', async () => {
    const w = await church()
    const m = (await readBackupIndex(await save(w))).manifest as unknown as Record<string, unknown>
    const read = (over: Record<string, unknown>) => { const r = parseBackupManifest(JSON.parse(JSON.stringify({ ...m, ...over }))); if (!r.ok) throw new Error(r.error); return r.manifest }
    expect(read({}).ids).toEqual(m.ids)
    for (const bad of [{ ...(m.ids as object), playlists: [1] }, { ...(m.ids as object), items: [['x']] }, 'no', { presentations: [] }]) expect(read({ ids: bad }).ids).toBeUndefined()
    expect(read({ library: '../../x' }).library).toBeUndefined()
    expect(read({ presentationOrder: [-1] }).presentationOrder).toBeUndefined()
    expect(read({ media: [{ ...(m.media as object[])[0], markers: [{ id: '<', name: 1 }], slides: 'yes' }] }).media[0]).not.toHaveProperty('markers')
  })
})
