import { createHash } from 'crypto'
import { createReadStream, createWriteStream, promises as fs } from 'fs'
import { join } from 'path'
import { pipeline } from 'stream/promises'
import { Transform } from 'stream'
import type { SqlDb } from './migrate'
import { addArrangements, getSong, createSong, songIndex, type SongIndex } from './songRepo'
import { findSlide } from './stableIds'
import { libraryId } from './links'
import { mapSettingsLinks, type LinkMaps } from '@shared/links'
import { createPresentation, getPresentation, listPresentations, setPresentationGroup } from './presentationRepo'
import { createTheme, listThemes } from './themeRepo'
import { addItem, createPlaylist, getPlaylist, listPlaylists, setItemGroup, setPlaylistGroup, updateItem } from './playlistRepo'
import { allLiveAssets, findBySha, getAsset, insertAsset, listAssets, ownerOf, restoreAsset, setMarkers, setOwner } from './mediaRepo'
import { assetPath, type MediaDirs } from './mediaFiles'
import { allUses, importUse } from './usageRepo'
import { getSermon, saveSermon } from './sermonRepo'
import { beginImport, getTranslation, insertChunk } from './bibleRepo'
import { arrangementsLeftNote, parseArrangements } from '@shared/arrangements'
import { DEFAULT_SETTINGS, parseItemPatch, validateSetting } from '@shared/validate'
import { toSongInput } from '@shared/nativeFormat'
import {
  BACKUP_MAGIC, LOCATE_HINT, LOCAL_SETTINGS, MAX_ITEM_REF, MAX_MANIFEST_BYTES, mapPresentationMedia, mapRefMedia, type BackupItemExtra, mapSettingsMedia, mapSongMedia, mapThemeMedia, parseBackupManifest, previewOf,
  type BackupBible, type BackupIds, type BackupManifest, type BackupMedia, type BackupModule, type BackupPlaylistItem, type BackupPreview, type BackupUsage, type RestoreResult
} from '@shared/backup'
import type { BibleOptions, PresentationInput, SongFull, SongInput } from '@shared/types'

const songForBackup = (s: SongFull): SongInput => ({
  ...toSongInput(s), backgroundMedia: s.backgroundMedia, sections: s.sections.map((sec) => ({ ...sec, slides: sec.slides.map((x) => ({ ...x })) }))
})
const presentationInput = (p: PresentationInput): PresentationInput => ({
  title: p.title, category: p.category, isTemplate: p.isTemplate, background: p.background, backgroundMedia: p.backgroundMedia, format: p.format, slides: p.slides
})
const extOfFile = (name: string): string => (/\.([a-z0-9]{1,5})$/i.exec(name)?.[1] ?? 'bin').toLowerCase()

// ---------- Making a backup ----------

export interface Collected { manifest: BackupManifest; files: { sha: string; fileName: string; size: number }[] }

/** `settings`: the app's settings, for the Settings module (the caller owns them). */
/** `usedFiles` (round 43, presentation export): also carry the files the collected things use, without the rest of the library. */
/** `listMedia` (round 203, automatic backups): the names of all media, also when their files are not in the backup. */
/** `playlistIds` (round 112, playlist export): only these playlists (with the songs, presentations and files they use). */
export async function collectBackup(db: SqlDb, dirs: MediaDirs, modules: BackupModule[], now = new Date(), appSettings?: Record<string, unknown>, opts: { usedFiles?: boolean; listMedia?: boolean; playlistIds?: number[]; presentationIds?: number[] } = {}): Promise<Collected> {
  const want = new Set(modules)
  const songs: SongInput[] = []
  const songIdx = new Map<number, number>()
  const presentations: PresentationInput[] = []
  const presIdx = new Map<number, number>()
  const presentationGroups: string[] = []
  const presentationOrder: number[] = []
  const ids: BackupIds = { presentations: [], themes: [], playlists: [], items: [] } // round 185: what settings point at
  const orderOf = (table: 'playlists' | 'presentations', id: number): number => Number((db.prepare(`SELECT sort_order AS n FROM ${table} WHERE id = ?`).get(id) as { n: number } | undefined)?.n ?? 0)
  const addSong = (id: number): number | null => {
    const have = songIdx.get(id)
    if (have !== undefined) return have
    const s = getSong(db, id)
    if (!s) return null
    songs.push(songForBackup(s))
    songIdx.set(id, songs.length - 1)
    return songs.length - 1
  }
  const addPres = (id: number): number | null => {
    const have = presIdx.get(id)
    if (have !== undefined) return have
    const p = getPresentation(db, id)
    if (!p || p.builtin) return null // built-in templates come with the app
    presentations.push(presentationInput(p))
    presentationGroups.push(String((db.prepare('SELECT group_name AS g FROM presentations WHERE id = ?').get(id) as { g: string } | undefined)?.g ?? ''))
    presentationOrder.push(orderOf('presentations', id))
    ids.presentations.push(id)
    presIdx.set(id, presentations.length - 1)
    return presentations.length - 1
  }

  if (want.has('songs')) for (const r of db.prepare('SELECT id FROM songs WHERE deleted_at IS NULL ORDER BY title COLLATE NOCASE').all() as { id: number }[]) addSong(Number(r.id))
  if (opts.presentationIds) opts.presentationIds.forEach(addPres) // round 180: only these (a design to share)
  else if (want.has('presentations')) for (const p of listPresentations(db, { query: '', templates: false, trashed: false }).concat(listPresentations(db, { query: '', templates: true, trashed: false }))) addPres(p.id)

  const themes = want.has('themes') ? listThemes(db).filter((t) => !t.builtin).map((t) => { ids.themes.push(t.id); return t }).map((t) => ({ name: t.name, category: t.category, data: t.data })) : []

  const playlists: BackupManifest['playlists'] = []
  if (want.has('playlists')) {
    const chosen = opts.playlistIds
      ? opts.playlistIds.map((id) => ({ id, group: String((db.prepare('SELECT group_name AS g FROM playlists WHERE id = ?').get(id) as { g: string | null } | undefined)?.g ?? '') }))
      : listPlaylists(db, false)
    for (const sum of chosen) {
      const pl = getPlaylist(db, sum.id)
      if (!pl) continue
      const raw = db.prepare('SELECT id, item_type, ref_text, group_name, planned_sec, hotkey FROM playlist_items WHERE playlist_id = ? ORDER BY position, id').all(sum.id) as { id: number; item_type: string; ref_text: string | null; group_name: string; planned_sec: number | null; hotkey: string | null }[]
      const rowOf = new Map(raw.map((r) => [Number(r.id), r]))
      const specOf = new Map(raw.map((r) => [Number(r.id), r.ref_text]))
      const items: BackupPlaylistItem[] = []
      const itemGroups: string[] = []
      const itemIds: number[] = []
      const groupOf = new Map(raw.map((r) => [Number(r.id), String(r.group_name ?? '')]))
      for (const it of pl.items) {
        const before = items.length
        if (it.type === 'song' && it.refId !== null) {
          const i = addSong(it.refId)
          if (i !== null) items.push({ type: 'song', song: i, notes: it.notes, transpose: it.transpose })
        } else if (it.type === 'presentation' && it.refId !== null) {
          const i = addPres(it.refId)
          if (i !== null) items.push({ type: 'presentation', presentation: i, notes: it.notes })
        } else if (it.type === 'media' && it.refId !== null) {
          if (getAsset(db, it.refId)) items.push({ type: 'media', mediaId: it.refId, notes: it.notes })
        } else if (it.type === 'slide' && it.custom) {
          items.push({ type: 'slide', title: it.custom.title, text: it.custom.text, background: it.custom.background, media: it.custom.media ?? null, notes: it.notes })
        } else if (it.type === 'bible') {
          try {
            const spec = JSON.parse(specOf.get(it.id) ?? '') as { translation?: unknown; reference?: unknown; options?: unknown }
            if (typeof spec.translation === 'string' && typeof spec.reference === 'string' && spec.options && typeof spec.options === 'object') {
              items.push({ type: 'bible', translation: spec.translation, reference: spec.reference, options: spec.options as BibleOptions, notes: it.notes })
            }
          } catch { /* a damaged item is left out */ }
        }
        if (items.length > before) {
          // Round 112: the item's own settings as stored, its planned time and hotkey.
          const row = rowOf.get(it.id)
          let ref: unknown = null
          try { ref = row?.ref_text ? JSON.parse(row.ref_text) : null } catch { ref = null }
          const extra: BackupItemExtra = {}
          if (ref && typeof ref === 'object' && !Array.isArray(ref) && JSON.stringify(ref).length <= MAX_ITEM_REF) extra.ref = ref as Record<string, unknown>
          if (row?.planned_sec != null) extra.plannedSec = Number(row.planned_sec)
          if (row?.hotkey) extra.hotkey = row.hotkey
          Object.assign(items[items.length - 1], extra)
          itemGroups.push(groupOf.get(it.id) ?? '')
          itemIds.push(it.id)
        }
      }
      const notes = getSermon(db, pl.id)
      ids.playlists.push(pl.id)
      ids.items.push(itemIds)
      const order = orderOf('playlists', pl.id)
      playlists.push({ meta: { name: pl.name, eventName: pl.eventName, serviceDate: pl.serviceDate, isTemplate: pl.isTemplate }, items, group: sum.group, itemGroups, ...(notes.body.trim() ? { sermon: { title: notes.title, body: notes.body } } : {}), ...(order > 0 ? { order } : {}) })
    }
  }

  // CCLI usage: a song still in the library travels with it (so the history follows it to the new computer); a deleted one keeps only its details.
  const usage: BackupUsage[] = []
  if (want.has('usage')) {
    for (const u of allUses(db)) {
      const alive = (db.prepare('SELECT deleted_at FROM songs WHERE id = ?').get(u.songId) as { deleted_at: string | null } | undefined)
      const song = alive && alive.deleted_at === null ? addSong(u.songId) : null
      usage.push({ song, day: u.day, at: u.at, title: u.title, author: u.author, copyright: u.copyright, ccliNumber: u.ccliNumber })
    }
  }

  // Settings: everything but what belongs to this computer; the second screen's display choice is reset to automatic.
  let settings: Record<string, unknown> | undefined
  if (want.has('settings') && appSettings) {
    settings = Object.fromEntries(Object.entries(appSettings).filter(([k]) => !(LOCAL_SETTINGS as readonly string[]).includes(k)))
    // Round 185: what is still set for things deleted for good is not worth a warning on the other computer.
    const here = (table: string) => (id: number): number | null => (db.prepare(`SELECT 1 AS x FROM ${table} WHERE id = ?`).get(id) ? id : null)
    settings = mapSettingsLinks(settings, { theme: here('themes'), presentation: here('presentations'), playlist: here('playlists'), item: here('playlist_items'), slide: (id) => (findSlide(db, id) ? id : null) }).settings
    const o2 = settings.output2 as Record<string, unknown> | undefined
    if (o2 && typeof o2 === 'object') settings.output2 = { ...o2, displayId: null }
    if (Array.isArray(settings.extraOutputs)) settings.extraOutputs = (settings.extraOutputs as Record<string, unknown>[]).map((o) => ({ ...o, displayId: null }))
  }
  const ownDefault = settings ? listThemes(db).find((t) => t.builtin && t.id === settings?.defaultThemeId) : undefined
  // Bibles: every complete translation, verse by verse.
  const bibles: BackupBible[] = []
  if (want.has('bibles')) {
    for (const t of db.prepare('SELECT id, abbreviation, name, language, copyright, license FROM bible_translations WHERE complete = 1 ORDER BY abbreviation').all() as { id: number; abbreviation: string; name: string; language: string; copyright: string; license: string }[]) {
      const verses = (db.prepare('SELECT book, chapter, verse, text FROM bible_verses WHERE translation_id = ? ORDER BY book, chapter, verse').all(t.id) as { book: number; chapter: number; verse: number; text: string }[])
        .map((v) => [Number(v.book), Number(v.chapter), Number(v.verse), String(v.text)] as [number, number, number, string])
      bibles.push({ abbreviation: String(t.abbreviation), name: String(t.name), language: String(t.language), copyright: String(t.copyright), license: String(t.license), verses })
    }
  }

  // Which media files do the collected things use? With the Media module, every file goes in; otherwise only references.
  const used = new Set<number>()
  const note = (id: number): number => { used.add(id); return id }
  songs.forEach((s) => mapSongMedia(s, note))
  presentations.forEach((p) => mapPresentationMedia(p, note))
  themes.forEach((t) => mapThemeMedia(t.data, note))
  if (settings) mapSettingsMedia(settings, note)
  playlists.forEach((p) => p.items.forEach((it) => {
    if (it.type === 'media') used.add(it.mediaId)
    if (it.type === 'slide' && it.media && it.media.kind !== 'motion') used.add(it.media.assetId)
    if (it.ref) mapRefMedia(it.ref, note) // countdown looks, background music, service backgrounds, imported loops
  }))
  // The whole library, plus the slide pictures that imported presentations need.
  const assets = want.has('media') || opts.listMedia ? [...listAssets(db, { query: '', type: null, category: null, trashed: false }), ...allLiveAssets(db).filter((a) => used.has(a.id) && ownerOf(db, a.id) === 'slides')] : [...used].map((id) => getAsset(db, id)).filter((a) => a !== null && !a.deleted)
  const media: BackupMedia[] = []
  const files: Collected['files'] = []
  const seen = new Set<string>()
  for (const a of assets) {
    if (!a) continue
    let size = 0
    let has = false
    if ((want.has('media') || opts.usedFiles) && a.sha256) {
      try { size = (await fs.stat(assetPath(dirs, a.fileName))).size; has = true } catch { has = false }
    }
    media.push({ id: a.id, name: a.name, category: a.category, mime: a.mime, sha256: a.sha256, sizeBytes: has ? size : a.sizeBytes, ext: extOfFile(a.fileName), hasFile: has, ...(a.markers?.length ? { markers: a.markers } : {}), ...(ownerOf(db, a.id) === 'slides' ? { slides: true } : {}) })
    if (has && !seen.has(a.sha256)) { seen.add(a.sha256); files.push({ sha: a.sha256, fileName: a.fileName, size }) }
  }
  return { manifest: { format: 'shepherd/backup', version: 1, createdAt: now.toISOString(), modules, media: media.filter((m) => /^[0-9a-f]{64}$/.test(m.sha256)), songs, presentations, presentationGroups, presentationOrder, library: libraryId(db), ids, themes, playlists, usage, ...(settings ? { settings } : {}), ...(settings && ownDefault ? { defaultTheme: ownDefault.name } : {}), ...(want.has('bibles') ? { bibles } : {}) }, files }
}

/**
 * Writes to a temporary file first, so a failed backup never replaces a good one. Returns the size in bytes.
 * Round 203: through one pipeline. Before, a drive that became full left the backup waiting forever (and every automatic backup behind
 * it), and one that became full in the very last piece gave a cut-off file that was taken for a good one.
 */
export async function writeBackupFile(path: string, c: Collected, dirs: MediaDirs): Promise<number> {
  const tmp = `${path}.partial`
  async function* parts(): AsyncGenerator<Buffer> {
    const json = Buffer.from(JSON.stringify(c.manifest), 'utf8')
    yield Buffer.from(`${BACKUP_MAGIC}\nM ${json.length}\n`)
    yield json
    yield Buffer.from('\n')
    for (const f of c.files) {
      yield Buffer.from(`B ${f.sha} ${f.size}\n`)
      let sent = 0
      for await (const chunk of createReadStream(assetPath(dirs, f.fileName))) { sent += (chunk as Buffer).length; yield chunk as Buffer }
      if (sent !== f.size) throw new Error('A media file changed while the backup was being written. Try again.')
      yield Buffer.from('\n')
    }
  }
  try {
    await pipeline(parts, createWriteStream(tmp))
    await fs.rename(tmp, path)
    return (await fs.stat(path)).size
  } catch (e) {
    await fs.rm(tmp, { force: true }).catch(() => undefined)
    const code = (e as { code?: string }).code
    throw code === 'ENOSPC' ? new Error('There is not enough free space on that drive.') : code === 'ENOENT' ? new Error('The folder could not be found. Is the drive still connected?') : e
  }
}

// ---------- Reading a backup ----------

export interface BackupIndex { manifest: BackupManifest; blobs: Map<string, { start: number; size: number }> }

async function readLine(fh: fs.FileHandle, pos: number): Promise<{ line: string; next: number }> {
  const buf = Buffer.alloc(200)
  const { bytesRead } = await fh.read(buf, 0, 200, pos)
  const nl = buf.subarray(0, bytesRead).indexOf(10)
  if (nl < 0) throw new Error('This file is not a valid backup, or it is damaged.')
  return { line: buf.subarray(0, nl).toString('utf8'), next: pos + nl + 1 }
}

export async function readBackupIndex(path: string): Promise<BackupIndex> {
  const fh = await fs.open(path, 'r')
  try {
    const size = (await fh.stat()).size
    const head = await readLine(fh, 0)
    if (head.line !== BACKUP_MAGIC) throw new Error('This is not a LeurCast backup file.')
    const m = await readLine(fh, head.next)
    const len = /^M (\d+)$/.exec(m.line)
    if (!len || Number(len[1]) > MAX_MANIFEST_BYTES || m.next + Number(len[1]) > size) throw new Error('This backup is damaged.')
    const json = Buffer.alloc(Number(len[1]))
    await fh.read(json, 0, json.length, m.next)
    let raw: unknown
    try { raw = JSON.parse(json.toString('utf8')) } catch { throw new Error('This backup is damaged.') }
    const parsed = parseBackupManifest(raw)
    if (!parsed.ok) throw new Error(parsed.error)
    const blobs = new Map<string, { start: number; size: number }>()
    let pos = m.next + json.length + 1
    while (pos < size) {
      const h = await readLine(fh, pos)
      const b = /^B ([0-9a-f]{64}) (\d+)$/.exec(h.line)
      if (!b) throw new Error('This backup is damaged.')
      const n = Number(b[2])
      if (h.next + n > size) throw new Error('This backup is incomplete (the file was cut short).')
      blobs.set(b[1], { start: h.next, size: n })
      pos = h.next + n + 1
    }
    return { manifest: parsed.manifest, blobs }
  } finally { await fh.close() }
}

export const previewBackup = async (path: string): Promise<BackupPreview> => previewOf((await readBackupIndex(path)).manifest)

// ---------- Restoring ----------

/** Copies one stored file into the library, checking its content matches. Nothing is kept if it does not. */
async function restoreBlob(dirs: MediaDirs, path: string, at: { start: number; size: number }, sha: string, ext: string): Promise<{ fileName: string }> {
  const tmp = join(dirs.root, `.restore-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}.partial`)
  const hash = createHash('sha256')
  try {
    await pipeline(
      createReadStream(path, { start: at.start, end: at.start + at.size - 1 }),
      new Transform({ transform(chunk, _enc, cb) { hash.update(chunk); cb(null, chunk) } }),
      createWriteStream(tmp)
    )
    if (hash.digest('hex') !== sha) throw new Error('A media file in the backup is damaged.')
    const fileName = `${sha.slice(0, 16)}.${ext}`
    await fs.rename(tmp, assetPath(dirs, fileName))
    return { fileName }
  } catch (e) {
    await fs.rm(tmp, { force: true })
    throw e
  }
}

const stable = (p: PresentationInput): string => JSON.stringify({ ...presentationInput(p), slides: p.slides.map(({ id: _id, ...rest }) => rest) })

function findSamePresentation(db: SqlDb, p: PresentationInput): number | null {
  for (const r of db.prepare('SELECT id FROM presentations WHERE title = ? AND deleted_at IS NULL AND builtin = 0').all(p.title.trim()) as { id: number }[]) {
    const have = getPresentation(db, Number(r.id))
    if (have && stable(have) === stable(p)) return have.id
  }
  return null
}

const savedSetting = (db: SqlDb, key: string): unknown => {
  const r = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined
  try { return r ? JSON.parse(r.value) : undefined } catch { return undefined }
}

const goesLive = (a: unknown): boolean => (a as { do?: { type?: string } } | null)?.do?.type === 'goLiveItem'
/** A backup made before Round 185 does not say which service or item its settings mean: those stay as they are here. */
const named = (m: BackupManifest): boolean => !!m.library && !!m.ids
function linkedSettings(m: BackupManifest): Record<string, unknown> {
  const st = { ...m.settings }
  if (named(m)) return st
  delete st.timelines
  delete st.serviceStarts
  if (Array.isArray(st.schedule)) st.schedule = st.schedule.filter((a) => !goesLive(a))
  return st
}

/**
 * Round 185: where the things settings point at are now. In the library the backup came from, whatever is still there kept its number
 * (numbers are never used twice); anything else is what this restore made or found for it.
 */
function linkMaps(db: SqlDb, m: BackupManifest, r: { ids: Map<number, number>; songIds: Map<number, number>; presIds: Map<number, number>; themeIds: Map<number, number>; playlistIds: Map<number, number>; itemIds: Map<number, number> }): LinkMaps {
  // An older backup does not name its library: it is this one when its media files have the same numbers here (two at least).
  const home = m.library ? m.library === libraryId(db) : r.ids.size >= 2 && [...r.ids].every(([a, b]) => a === b)
  const alive = (table: string, id: number): number | null => (home && db.prepare(`SELECT 1 AS x FROM ${table} WHERE id = ?`).get(id) ? id : null)
  const listed = (list: number[] | undefined, made: Map<number, number>) => (id: number): number | null => { const i = list?.indexOf(id) ?? -1; return i < 0 ? null : made.get(i) ?? null }
  const pres = listed(m.ids?.presentations, r.presIds), theme = listed(m.ids?.themes, r.themeIds)
  // Slides by their place in the same song or presentation, when it has as many slides here.
  const slides = new Map<string, string>()
  const pair = (from: { id: string }[], to: { id: string }[] | undefined): void => { if (to && to.length === from.length) from.forEach((s, i) => slides.set(s.id, to[i].id)) }
  for (const [i, id] of r.songIds) pair(m.songs[i].sections.flatMap((s) => s.slides), getSong(db, id)?.sections.flatMap((s) => s.slides))
  for (const [i, id] of r.presIds) pair(m.presentations[i].slides, getPresentation(db, id)?.slides)
  // The app's own themes have no entry in a backup: the default one is known by its name.
  return {
    theme: (id) => alive('themes', id) ?? theme(id) ?? (m.defaultTheme ? listThemes(db).find((t) => t.builtin && t.name === m.defaultTheme)?.id ?? null : null),
    presentation: (id) => alive('presentations', id) ?? pres(id),
    playlist: (id) => alive('playlists', id) ?? r.playlistIds.get(id) ?? null,
    item: (id) => alive('playlist_items', id) ?? r.itemIds.get(id) ?? null,
    slide: (id) => (home && m.library && findSlide(db, id) ? id : slides.get(id) ?? null)
  }
}

/**
 * `asNew` (round 112, playlist import): every playlist in the file comes in as a new one, even when the same one is already here.
 * `placeholders`: a file that is neither in the package nor in this library still gets a library entry (shown as missing), so the
 * items that use it stay in place and Find missing files… can relink it.
 */
export async function restoreBackup(db: SqlDb, dirs: MediaDirs, path: string, modules: BackupModule[], opts: { asNew?: boolean; placeholders?: boolean } = {}): Promise<RestoreResult> {
  const { manifest: m, blobs } = await readBackupIndex(path)
  const want = new Set(modules.filter((x) => m.modules.includes(x) || x === 'media'))
  const res: RestoreResult = {
    songs: { added: 0, existing: 0 }, presentations: { added: 0, existing: 0 }, themes: { added: 0, existing: 0 },
    playlists: { added: 0, existing: 0 }, usage: { added: 0, existing: 0, skipped: 0 }, settings: { applied: 0, values: {} }, bibles: { added: 0, existing: 0 }, media: { added: 0, existing: 0, missing: 0 }, warnings: []
  }

  // Which media does what we are restoring need? (Everything, when the Media module is selected.)
  const needed = new Set<number>()
  const note = (id: number): number => { needed.add(id); return id }
  if (want.has('songs') || want.has('playlists')) m.songs.forEach((s) => mapSongMedia(s, note))
  if (want.has('presentations') || want.has('playlists')) m.presentations.forEach((p) => mapPresentationMedia(p, note))
  if (want.has('themes')) m.themes.forEach((t) => mapThemeMedia(t.data, note))
  if (want.has('playlists')) m.playlists.forEach((p) => p.items.forEach((it) => { if (it.type === 'media') needed.add(it.mediaId); if (it.type === 'slide' && it.media && it.media.kind !== 'motion') needed.add(it.media.assetId); if (it.ref) mapRefMedia(it.ref, note) }))
  if (want.has('settings') && m.settings) mapSettingsMedia(m.settings, note)

  const ids = new Map<number, number>()
  // Round 185: named points in a video, and the mark of a slide picture (without it, it would turn up in the media library).
  const details = (a: BackupMedia, id: number, isNew: boolean): void => {
    if (a.markers?.length && !getAsset(db, id)?.markers?.length) setMarkers(db, id, a.markers)
    if (isNew && a.slides) setOwner(db, id, 'slides')
    if (!isNew && !a.slides && want.has('media') && ownerOf(db, id) === 'slides' && m.ids) setOwner(db, id, null)
  }
  for (const a of m.media) {
    if (!want.has('media') && !needed.has(a.id)) continue
    const have = findBySha(db, a.sha256)
    if (have) {
      if (have.deleted) restoreAsset(db, have.id)
      ids.set(a.id, have.id)
      details(a, have.id, false)
      res.media.existing++
      continue
    }
    const at = blobs.get(a.sha256)
    // Round 203: a backup without media files, on the computer it was made on: the file is still in the media folder.
    const own = /^[0-9a-f]{64}$/.test(a.sha256) && /^[a-z0-9]{1,5}$/.test(a.ext) ? `${a.sha256.slice(0, 16)}.${a.ext}` : ''
    if (!at && own && (await fs.stat(assetPath(dirs, own)).catch(() => null))?.size === a.sizeBytes) {
      ids.set(a.id, insertAsset(db, { category: a.category, name: a.name, fileName: own, sha256: a.sha256, sizeBytes: a.sizeBytes, mime: a.mime }).id)
      details(a, ids.get(a.id) as number, true)
      res.media.added++
      continue
    }
    if (!a.hasFile || !at) {
      res.media.missing++
      if (opts.placeholders && /^[0-9a-f]{64}$/.test(a.sha256) && /^[a-z0-9]{1,5}$/.test(a.ext)) {
        ids.set(a.id, insertAsset(db, { category: a.category, name: a.name, fileName: `${a.sha256.slice(0, 16)}.${a.ext}`, sha256: a.sha256, sizeBytes: a.sizeBytes, mime: a.mime }).id)
        details(a, ids.get(a.id) as number, true)
        res.warnings.push(`“${a.name}” was not in the file. It is listed as missing: ${LOCATE_HINT}`)
      }
      continue
    }
    try {
      const { fileName } = await restoreBlob(dirs, path, at, a.sha256, a.ext)
      ids.set(a.id, insertAsset(db, { category: a.category, name: a.name, fileName, sha256: a.sha256, sizeBytes: a.sizeBytes, mime: a.mime }).id)
      details(a, ids.get(a.id) as number, true)
      res.media.added++
    } catch (e) {
      res.media.missing++
      res.warnings.push(`“${a.name}” could not be restored: ${(e as Error).message}`)
    }
  }
  const mapper = (old: number): number | null => ids.get(old) ?? null
  let lost = 0
  const counting = (old: number): number | null => { const n = mapper(old); if (n === null) lost++; return n }
  if (res.media.missing && !opts.placeholders) res.warnings.push(`${res.media.missing} media file${res.media.missing === 1 ? ' was' : 's were'} not in the backup and not in this library. Backgrounds that used them were left plain.`)

  const songIds = new Map<number, number>()
  let index: SongIndex | undefined // read when the first song is looked for
  const songArrs = new Map<number, Map<string, string>>() // a song that was already here: where its arrangements in the backup are now
  const ensureSong = (i: number): number => {
    const have = songIds.get(i)
    if (have !== undefined) return have
    const s = mapSongMedia(m.songs[i], counting)
    const same = (index ??= songIndex(db)).same(s)
    if (same !== null) {
      songIds.set(i, same)
      // Round 187: arrangements the song here does not have are added to it, except when only the usage history is restored.
      if (want.has('songs') || want.has('playlists')) {
        const theirs = parseArrangements(s.arrangements), r = addArrangements(db, same, theirs)
        songArrs.set(i, r.ids)
        if (r.added) res.arrangements = (res.arrangements ?? 0) + r.added
        if (r.left.length) res.warnings.push(arrangementsLeftNote(s.title, r.left))
      }
      return same
    }
    const made = createSong(db, s).id
    index.add(made, s)
    songIds.set(i, made)
    res.songs.added++
    return made
  }
  const presIds = new Map<number, number>()
  const ensurePres = (i: number): number => {
    const have = presIds.get(i)
    if (have !== undefined) return have
    const p = mapPresentationMedia(m.presentations[i], counting)
    const same = findSamePresentation(db, p)
    if (same !== null) { presIds.set(i, same); return same }
    const made = createPresentation(db, p).id
    const g = m.presentationGroups?.[i]
    if (g) setPresentationGroup(db, made, g)
    const order = m.presentationOrder?.[i]
    if (order) db.prepare('UPDATE presentations SET sort_order = ? WHERE id = ?').run(order, made)
    presIds.set(i, made)
    res.presentations.added++
    return made
  }

  if (want.has('songs')) m.songs.forEach((_s, i) => { const before = res.songs.added; ensureSong(i); if (res.songs.added === before) res.songs.existing++ })
  if (want.has('presentations')) m.presentations.forEach((_p, i) => { const before = res.presentations.added; ensurePres(i); if (res.presentations.added === before) res.presentations.existing++ })

  const themeIds = new Map<number, number>() // the theme's place in the backup → its number here
  if (want.has('themes')) {
    for (const [at, t] of m.themes.entries()) {
      const data = mapThemeMedia(t.data, counting)
      const same = (db.prepare('SELECT id, format_json FROM themes WHERE name = ? AND deleted_at IS NULL').get(t.name.trim()) as { id: number; format_json: string } | undefined)
      if (same && JSON.stringify(JSON.parse(same.format_json)) === JSON.stringify(data)) { themeIds.set(at, Number(same.id)); res.themes.existing++; continue }
      let name = t.name.trim()
      for (let n = 1; db.prepare('SELECT 1 AS x FROM themes WHERE name = ?').get(name); n++) name = `${t.name.trim()} (restored${n > 1 ? ` ${n}` : ''})`
      themeIds.set(at, createTheme(db, name, t.category, data).id)
      res.themes.added++
    }
  }

  const playlistIds = new Map<number, number>() // the number a service or an item had there → its number here
  const itemIds = new Map<number, number>()
  if (want.has('playlists')) {
    const signature = (name: string, date: string | null, titles: string[]): string => JSON.stringify([name, date, titles])
    const existing = new Map<string, number[]>()
    for (const sum of listPlaylists(db, false)) {
      const pl = getPlaylist(db, sum.id)
      if (pl) existing.set(signature(pl.name, pl.serviceDate, pl.items.map((x) => `${x.type}:${x.title}`)), [pl.id, ...pl.items.map((x) => x.id)])
    }
    for (const [pi, p] of m.playlists.entries()) {
      const titleOf = (it: BackupPlaylistItem): string =>
        it.type === 'song' ? `song:${m.songs[it.song].title}` : it.type === 'presentation' ? `presentation:${m.presentations[it.presentation].title}` :
        it.type === 'slide' ? `slide:${it.title}` : it.type === 'media' ? `media:${m.media.find((x) => x.id === it.mediaId)?.name ?? ''}` : `bible:${it.reference}`
      const have = opts.asNew ? undefined : existing.get(signature(p.meta.name, p.meta.serviceDate, p.items.map(titleOf)))
      if (have) {
        if (m.ids) { playlistIds.set(m.ids.playlists[pi], have[0]); m.ids.items[pi].forEach((id, i) => itemIds.set(id, have[i + 1])) }
        res.playlists.existing++
        continue
      }
      let name = p.meta.name
      const word = opts.asNew ? 'imported' : 'restored'
      for (let n = 1; db.prepare('SELECT 1 AS x FROM playlists WHERE name = ? AND deleted_at IS NULL').get(name); n++) name = `${p.meta.name} (${word}${n > 1 ? ` ${n}` : ''})`.slice(0, 200)
      const pl = createPlaylist(db, { ...p.meta, name })
      if (p.group) setPlaylistGroup(db, pl.id, p.group)
      if (m.ids) playlistIds.set(m.ids.playlists[pi], pl.id)
      if (p.order && !opts.asNew) db.prepare('UPDATE playlists SET sort_order = ? WHERE id = ?').run(p.order, pl.id)
      if (p.sermon) saveSermon(db, pl.id, p.sermon.title, p.sermon.body)
      p.items.forEach((it, at) => {
        let after = null as ReturnType<typeof addItem> | null
        if (it.type === 'song') after = addItem(db, pl.id, { type: 'song', songId: ensureSong(it.song) })
        else if (it.type === 'presentation') after = addItem(db, pl.id, { type: 'presentation', presentationId: ensurePres(it.presentation) })
        else if (it.type === 'media') {
          const id = mapper(it.mediaId)
          if (id === null) { res.warnings.push(`A media item in “${name}” was left out: its file is not available.`); return }
          after = addItem(db, pl.id, { type: 'media', assetId: id })
        } else if (it.type === 'slide') after = addItem(db, pl.id, { type: 'slide', title: it.title, text: it.text, background: it.background, media: it.media && it.media.kind === 'motion' ? it.media : it.media && mapper(it.media.assetId) !== null ? { ...it.media, assetId: mapper(it.media.assetId) as number } : null })
        else after = addItem(db, pl.id, { type: 'bible', translation: it.translation, reference: it.reference, options: it.options })
        const added = after.items[after.items.length - 1]
        if (m.ids) itemIds.set(m.ids.items[pi][at], added.id)
        const patch: { notes?: string; transpose?: number } = {}
        if (it.notes) patch.notes = it.notes
        if (it.type === 'song' && it.transpose) patch.transpose = it.transpose
        if (Object.keys(patch).length) updateItem(db, pl.id, added.id, patch)
        // Round 112: the item's own settings (slide order, arrangement, countdown look, music, colour…) with its files mapped here.
        if (it.ref && it.type !== 'media') {
          const ref = { ...(mapRefMedia(it.ref, counting) as Record<string, unknown>) }, arrs = it.type === 'song' ? songArrs.get(it.song) : undefined
          if (arrs && typeof ref.arr === 'string') { const now = arrs.get(ref.arr); if (now) ref.arr = now; else delete ref.arr }
          db.prepare('UPDATE playlist_items SET ref_text = ? WHERE id = ? AND playlist_id = ?').run(JSON.stringify(ref), added.id, pl.id)
        }
        // Each is checked on its own, so a hotkey this computer keeps for itself does not cost the planned time.
        for (const part of [it.plannedSec !== undefined ? { plannedSec: it.plannedSec } : null, it.hotkey ? { hotkey: it.hotkey } : null]) {
          const ok = part ? parseItemPatch(part) : null
          if (ok?.ok && Object.keys(ok.value).length) updateItem(db, pl.id, added.id, ok.value)
        }
        const g = p.itemGroups?.[at]
        if (g) setItemGroup(db, pl.id, [added.id], g)
      })
      ;(res.playlistIds ??= []).push(pl.id)
      res.playlists.added++
    }
  }
  if (want.has('usage') && m.usage?.length) {
    // A song no longer in the library is matched by title (and CCLI number when there is one) to a song you have.
    const byTitle = (u: BackupUsage): number | null => {
      const r = db.prepare(`SELECT id FROM songs WHERE title = ? COLLATE NOCASE AND (? = '' OR ccli_number = ?) ORDER BY deleted_at IS NOT NULL, id LIMIT 1`).get(u.title, u.ccliNumber, u.ccliNumber) as { id: number } | undefined
      return r ? Number(r.id) : null
    }
    for (const u of m.usage) {
      const songId = u.song !== null ? ensureSong(u.song) : byTitle(u)
      if (songId === null) { res.usage.skipped++; continue }
      if (importUse(db, { songId, day: u.day, at: u.at, title: u.title, author: u.author, copyright: u.copyright, ccliNumber: u.ccliNumber })) res.usage.added++
      else res.usage.existing++
    }
    if (res.usage.skipped) res.warnings.push(`${res.usage.skipped} use${res.usage.skipped === 1 ? '' : 's'} of songs that are not in this library ${res.usage.skipped === 1 ? 'was' : 'were'} left out of the usage history.`)
  }
  // Settings: each one is checked as if it were changed in Settings; one that does not pass is kept as it is here.
  if (want.has('settings') && m.settings) {
    const linked = mapSettingsLinks(linkedSettings(m), linkMaps(db, m, { ids, songIds, presIds, themeIds, playlistIds, itemIds }))
    const mapped = mapSettingsMedia(linked.settings, mapper)
    // What is set here for other services, items and slides stays; what the backup has for the same ones takes its place.
    for (const k of ['timelines', 'serviceStarts', 'slideCues'] as const) {
      if (!(k in mapped)) continue
      const both = { ...(savedSetting(db, k) as Record<string, unknown> | undefined), ...(mapped[k] as Record<string, unknown>) }
      if (validateSetting(k, both).ok) mapped[k] = both
    }
    if (!named(m) && Array.isArray(mapped.schedule)) {
      const mine = savedSetting(db, 'schedule'), rest = mapped.schedule as { id?: string }[]
      mapped.schedule = [...rest, ...(Array.isArray(mine) ? (mine as { id?: string }[]).filter((a) => goesLive(a) && !rest.some((r) => r?.id === a.id)) : [])]
    }
    if (linked.lost) res.warnings.push(`${linked.lost} setting${linked.lost === 1 ? '' : 's'} (a cue, timeline, start time, slideshow or default theme) belonged to something that is not in this library and ${linked.lost === 1 ? 'was' : 'were'} left out.`)
    for (const [k, v] of Object.entries(mapped)) {
      if ((LOCAL_SETTINGS as readonly string[]).includes(k) || !(k in DEFAULT_SETTINGS) || !validateSetting(k, v).ok) continue
      res.settings.values[k] = v
      res.settings.applied++
    }
  }
  // Bibles: a translation already installed (same abbreviation) is kept as it is.
  if (want.has('bibles') && m.bibles) {
    for (const b of m.bibles) {
      if (getTranslation(db, b.abbreviation)) { res.bibles.existing++; continue }
      const id = beginImport(db, { abbreviation: b.abbreviation, name: b.name, language: b.language, copyright: b.copyright, license: b.license })
      for (let i = 0; i < b.verses.length; i += 2000) insertChunk(db, id, b.verses.slice(i, i + 2000).map(([book, chapter, verse, text]) => ({ book, chapter, verse, text })))
      db.prepare('UPDATE bible_translations SET complete = 1 WHERE id = ?').run(id)
      res.bibles.added++
    }
  }
  if (lost > 0) res.warnings.push(`${lost} background${lost === 1 ? '' : 's'} used a media file that is not in this library and ${lost === 1 ? 'was' : 'were'} left plain.`)
  return res
}
