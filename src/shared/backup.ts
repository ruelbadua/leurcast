import { parseSermonInput } from './sermonNotes'
/**
 * Backup files: one file that holds songs, presentations, themes, service orders and the media files they use.
 *
 * Layout (all text lines end with \n):
 *   SHEPHERD-BACKUP 1
 *   M <byte length>      then the manifest JSON
 *   B <sha256> <size>    then the file's bytes   (repeated, one per media file)
 *
 * The manifest is read first, so a backup can be previewed without reading the media. Media is matched by content (sha256),
 * so restoring on another computer, or twice, never adds a file the library already has.
 */
import { isBgColor, parseFormat } from './format'
import { CATEGORIES, parseBackgroundMedia } from './media'
import { parsePlaylistMeta, parsePresentationInput, parseSongInput } from './validate'
import type {
  BackgroundMedia, BibleOptions, MediaCategory, PlaylistMeta, PresentationInput, SongInput, ThemeData
} from './types'

export const BACKUP_MAGIC = 'SHEPHERD-BACKUP 1'
/** How a warning ends about a file that was not in a playlist file (the import then opens that window by itself). */
export const LOCATE_HINT = 'use Find missing files… to locate it.'
export const MAX_MANIFEST_BYTES = 64 * 1024 * 1024

import { cleanGroup } from './organize'
import { parseMarkers, type MediaMarker } from './markers'
export type BackupModule = 'songs' | 'presentations' | 'themes' | 'playlists' | 'usage' | 'settings' | 'bibles' | 'media'
export const BACKUP_MODULES: { id: BackupModule; label: string; hint: string }[] = [
  { id: 'songs', label: 'Songs', hint: 'Lyrics, chords, keys and formatting' },
  { id: 'presentations', label: 'Presentations', hint: 'Your own decks and templates' },
  { id: 'themes', label: 'Themes', hint: 'Your saved looks' },
  { id: 'playlists', label: 'Service orders', hint: 'Playlists, with the songs and slides they use' },
  { id: 'usage', label: 'CCLI usage history', hint: 'Which songs were used on which days' },
  { id: 'settings', label: 'Settings and layouts', hint: 'Look, stage and screen layouts, macros, timers, props, camera, stream and schedules (not stream keys)' },
  { id: 'bibles', label: 'Installed Bibles', hint: 'Every translation you added' },
  { id: 'media', label: 'Media files', hint: 'Images, videos and audio (can be large)' }
]
export const isBackupModule = (x: unknown): x is BackupModule => BACKUP_MODULES.some((m) => m.id === x)

/** The parts a backup asks for (from the window): at least one, only known ones, each once. Every part together is allowed. */
export function parseBackupModules(raw: unknown): BackupModule[] {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > BACKUP_MODULES.length * 2 || !raw.every(isBackupModule)) throw new Error('Choose what to include.')
  return [...new Set(raw)]
}

export interface BackupMedia {
  id: number // the id it had on the computer that made the backup
  name: string
  category: MediaCategory
  mime: string
  sha256: string
  sizeBytes: number
  ext: string
  hasFile: boolean // false when the backup holds only the reference, not the file
  /** Round 185: its named points; and `slides`: it belongs to an imported presentation and is not shown in the media library. */
  markers?: MediaMarker[]
  slides?: boolean
}

export type BackupPlaylistItem = (
  | { type: 'song'; song: number; notes: string; transpose: number } // song = index into manifest.songs
  | { type: 'presentation'; presentation: number; notes: string }
  | { type: 'media'; mediaId: number; notes: string }
  | { type: 'slide'; title: string; text: string; background: string; media: BackgroundMedia | null; notes: string }
  | { type: 'bible'; translation: string; reference: string; options: BibleOptions; notes: string }
) & BackupItemExtra

/**
 * Round 112: what makes an item in a service order more than its kind, kept by playlist exports (and newer backups): its saved
 * settings as stored (`ref`: slide order, arrangement, key change, picked slides, service background, countdown look, background
 * music, slide colour…), its planned time and its hotkey. Media in `ref` keep the exporting library's ids and are mapped on import.
 * Missing in older files; those items come back as before.
 */
export interface BackupItemExtra { ref?: Record<string, unknown>; plannedSec?: number | null; hotkey?: string | null }
/** The largest saved settings one item may carry (characters of JSON). */
export const MAX_ITEM_REF = 200_000

export interface BackupManifest {
  format: 'shepherd/backup'
  version: 1
  createdAt: string
  modules: BackupModule[]
  media: BackupMedia[]
  songs: SongInput[]
  presentations: PresentationInput[]
  themes: { name: string; category: string; data: ThemeData }[]
  playlists: { meta: PlaylistMeta; items: BackupPlaylistItem[]; group?: string; itemGroups?: string[]; sermon?: { title: string; body: string }; order?: number }[]
  /** Group name of each presentation, in the same order as `presentations` ('' = not grouped). Missing in older backups. */
  presentationGroups?: string[]
  /** Round 185: each presentation's place in a hand-made order (0: none), like `order` of a service. */
  presentationOrder?: number[]
  /** Round 185: the library this backup came from, and the numbers its things had there, so settings that point at them can follow. */
  library?: string
  ids?: BackupIds
  /** The name of the theme new songs get, when it is one of the app's own. */
  defaultTheme?: string
  /** Song usage for CCLI reports. `song` is an index into `songs`, or null for a song that is no longer in the library. Missing in older backups. */
  usage?: BackupUsage[]
  /** App settings by name (each one is checked again when it is restored). Missing in older backups. */
  settings?: Record<string, unknown>
  /** Installed Bible translations. Missing in older backups. */
  bibles?: BackupBible[]
}

/** In the order of `presentations`, `themes` and `playlists` (with one list of item numbers for each playlist). */
export interface BackupIds { presentations: number[]; themes: number[]; playlists: number[]; items: number[][] }

export interface BackupBible { abbreviation: string; name: string; language: string; copyright: string; license: string; verses: [number, number, number, string][] }

export interface BackupUsage { song: number | null; day: string; at: string; title: string; author: string; copyright: string; ccliNumber: string }

/** Round 112: the extra settings of an item, checked for shape and size (their meaning is checked again where they are used). */
export function parseItemExtra(it: Record<string, unknown>): BackupItemExtra | null {
  const out: BackupItemExtra = {}
  if (it.ref !== undefined) {
    if (it.ref === null || typeof it.ref !== 'object' || Array.isArray(it.ref)) return null
    try { if (JSON.stringify(it.ref).length > MAX_ITEM_REF) return null } catch { return null }
    out.ref = it.ref as Record<string, unknown>
  }
  if (it.plannedSec !== undefined) {
    if (!(it.plannedSec === null || (typeof it.plannedSec === 'number' && Number.isInteger(it.plannedSec) && it.plannedSec >= 0 && it.plannedSec <= 6 * 3600))) return null
    out.plannedSec = it.plannedSec as number | null
  }
  if (it.hotkey !== undefined) {
    if (!(it.hotkey === null || (typeof it.hotkey === 'string' && it.hotkey.length <= 40))) return null
    out.hotkey = it.hotkey as string | null
  }
  return out
}

/**
 * Round 112: every media file named anywhere in an item's saved settings, mapped with `f`. A library file is a key ending in
 * "assetId", a file that plays is { id, kind: 'video' | 'audio' } under `playback` or `asset`, an imported motion loop is "a-<id>".
 * A file that is not available becomes null (or "none" for a loop), which every reader treats as no file.
 */
export function mapRefMedia(v: unknown, f: MediaMapper, depth = 0): unknown {
  if (depth > 16 || v === null || typeof v !== 'object') return v
  if (Array.isArray(v)) return v.map((x) => mapRefMedia(x, f, depth + 1))
  const out: Record<string, unknown> = {}
  for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
    if (/assetId$/i.test(k) && typeof x === 'number' && Number.isInteger(x) && x > 0) out[k] = f(x)
    else if ((k === 'playback' || k === 'asset') && x && typeof x === 'object' && typeof (x as { id?: unknown }).id === 'number' && ['video', 'audio'].includes(String((x as { kind?: unknown }).kind))) {
      const id = f((x as { id: number }).id)
      out[k] = id === null ? null : { ...(x as Record<string, unknown>), id }
    } else if (typeof x === 'string' && /^a-\d{1,12}$/.test(x) && /motion$/i.test(k)) {
      const id = f(Number(x.slice(2)))
      out[k] = id === null ? null : `a-${id}`
    } else out[k] = mapRefMedia(x, f, depth + 1)
  }
  return out
}

// ---------- Moving media references between libraries ----------

/** Gives the new id for an old one, or null when that file is not available here. */
export type MediaMapper = (oldId: number) => number | null

const bg = (m: BackgroundMedia | null, f: MediaMapper): BackgroundMedia | null => {
  if (!m) return null
  if (m.kind === 'motion') { // built in, or (round 44) an imported loop a-<id>: that file is carried and its id mapped
    if (!m.motion?.startsWith('a-')) return m
    const id = f(Number(m.motion.slice(2)))
    return id === null ? null : { ...m, motion: `a-${id}` }
  }
  const id = f(m.assetId)
  return id === null ? null : { ...m, assetId: id }
}
const slideBg = (m: BackgroundMedia | 'none' | null, f: MediaMapper): BackgroundMedia | 'none' | null => (m === 'none' || m === null ? m : bg(m, f))

/** Applies `f` to every media reference in a song. Also used with a recording function to list what a song uses. */
export function mapSongMedia(s: SongInput, f: MediaMapper): SongInput {
  return {
    ...s,
    backgroundMedia: bg(s.backgroundMedia, f),
    sections: s.sections.map((sec) => ({ ...sec, slides: sec.slides.map((x) => ({ ...x, media: slideBg(x.media, f) })) }))
  }
}

export function mapPresentationMedia(p: PresentationInput, f: MediaMapper): PresentationInput {
  return {
    ...p,
    backgroundMedia: bg(p.backgroundMedia, f),
    slides: p.slides.map((s) => ({
      ...s,
      media: slideBg(s.media, f),
      // Round 179: a picture or video inside a shape is a file too. It used to keep the number it had on the other computer.
      elements: s.elements.map((e) => {
        if (e.kind === 'image' && e.assetId !== null) return { ...e, assetId: f(e.assetId) }
        if (e.fill?.type !== 'image' && e.fill?.type !== 'video') return e
        const id = f(e.fill.assetId)
        return { ...e, fill: id === null ? { type: 'solid' as const, color: '#475569' } : { ...e.fill, assetId: id } }
      }),
      playback: s.playback ? (f(s.playback.id) === null ? null : { ...s.playback, id: f(s.playback.id) as number }) : null,
      ...(s.music ? (f(s.music.assetId) === null ? { music: undefined } : { music: { ...s.music, assetId: f(s.music.assetId) as number } }) : {})
    }))
  }
}

export const mapThemeMedia = (d: ThemeData, f: MediaMapper): ThemeData => ({ ...d, media: bg(d.media, f) })

/** Settings that only make sense on the computer they were made on: never backed up, never restored. */
export const LOCAL_SETTINGS = ['audienceDisplayId', 'stageDisplayId', 'outputKey', 'controlKey'] as const

/** Media files settings point at (logo, countdown background, pictures in props, output mask pictures). A missing one is removed. */
export function mapSettingsMedia(st: Record<string, unknown>, f: MediaMapper): Record<string, unknown> {
  const out: Record<string, unknown> = { ...st }
  const obj = (k: string) => (typeof out[k] === 'object' && out[k] !== null ? (out[k] as Record<string, unknown>) : null)
  const wm = obj('watermark')
  if (wm && typeof wm.assetId === 'number') { const id = f(wm.assetId); out.watermark = { ...wm, assetId: id, ...(id === null ? { enabled: false } : {}) } }
  const cd = obj('countdown')
  if (cd && typeof cd.bgAssetId === 'number') out.countdown = { ...cd, bgAssetId: f(cd.bgAssetId) }
  // Round 44: imported motion loops behind the countdown and under the operator's own motion designs.
  const motionRef = (id: unknown): string | null | undefined => {
    if (typeof id !== 'string' || !id.startsWith('a-')) return id as string | null | undefined
    const n = f(Number(id.slice(2)))
    return n === null ? null : `a-${n}`
  }
  const cd2 = obj('countdown')
  if (cd2 && typeof cd2.bgMotion === 'string' && cd2.bgMotion.startsWith('a-')) out.countdown = { ...cd2, bgMotion: motionRef(cd2.bgMotion) }
  if (Array.isArray(out.motionDesigns)) {
    out.motionDesigns = (out.motionDesigns as Record<string, unknown>[]).flatMap((d) => {
      const base = motionRef(d?.base)
      return base === null ? [] : [{ ...d, base }]
    })
  }
  if (Array.isArray(out.props)) out.props = (out.props as Record<string, unknown>[]).map((p) => (typeof p?.assetId === 'number' ? { ...p, assetId: f(p.assetId) } : p))
  // Round 185: the rest of the settings that name files. They kept the numbers of the computer the backup came from.
  for (const k of ['countdownDesigns', 'streamLayout', 'streamLayouts', 'streamScenes', 'camera', 'cameraPresets', 'scratchSlides', 'extraOutputs']) if (k in out) out[k] = mapRefMedia(out[k], f)
  if (Array.isArray(out.streamScenes)) { // a step without its file is no step
    out.streamScenes = (out.streamScenes as Record<string, unknown>[]).map((s) => (Array.isArray(s?.items)
      ? { ...s, items: (s.items as Record<string, unknown>[]).filter((i) => !(i && ((['video', 'picture'].includes(String(i.kind)) && i.assetId === null) || (i.kind === 'loop' && i.motion === null)))) } : s))
  }
  const bible = obj('bible')
  const opts = bible && typeof bible.options === 'object' ? (bible.options as { media?: BackgroundMedia | null } | null) : null
  if (bible && opts?.media) out.bible = { ...bible, options: { ...opts, media: bg(opts.media, f) } }
  if (Array.isArray(out.audioPlaylists)) {
    out.audioPlaylists = (out.audioPlaylists as Record<string, unknown>[]).map((p) => (Array.isArray(p?.trackIds)
      ? { ...p, trackIds: [...new Set((p.trackIds as number[]).map(f).filter((x): x is number => x !== null))] } : p))
  }
  const genres = obj('audioGenres')
  if (genres) out.audioGenres = Object.fromEntries(Object.entries(genres).flatMap(([k, g]) => { const id = f(Number(k)); return id === null ? [] : [[String(id), g]] }))
  const om = obj('outputMapping')
  if (om) {
    const screen = (x: unknown) => { const m = x as Record<string, unknown> | null; return m && typeof m.maskAssetId === 'number' ? { ...m, maskAssetId: f(m.maskAssetId) } : x }
    out.outputMapping = { ...om, audience: screen(om.audience), screen2: screen(om.screen2) }
  }
  return out
}

// ---------- Reading a manifest from an untrusted file ----------

type Parsed = { ok: true; manifest: BackupManifest } | { ok: false; error: string }
const bad = (error: string): Parsed => ({ ok: false, error })
const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const isStr = (x: unknown, max: number): x is string => typeof x === 'string' && x.length <= max
const isInt = (x: unknown, lo: number, hi: number): x is number => typeof x === 'number' && Number.isInteger(x) && x >= lo && x <= hi
const HEX = /^#[0-9a-fA-F]{6}$/

export function parseBackupManifest(raw: unknown): Parsed {
  if (!isObj(raw) || raw.format !== 'shepherd/backup') return bad('This is not a LeurCast backup file.')
  if (raw.version !== 1) return bad('This backup was made by a newer version of the app. Update the app and try again.')
  if (!Array.isArray(raw.modules) || !raw.modules.every(isBackupModule)) return bad('The backup is damaged (modules).')
  if (!isStr(raw.createdAt, 40)) return bad('The backup is damaged (date).')

  const media: BackupMedia[] = []
  if (!Array.isArray(raw.media) || raw.media.length > 50000) return bad('The backup is damaged (media).')
  for (const m of raw.media as unknown[]) {
    if (!isObj(m) || !isInt(m.id, 1, Number.MAX_SAFE_INTEGER) || !isStr(m.name, 200) || !(CATEGORIES as readonly string[]).includes(m.category as string) ||
      !isStr(m.mime, 100) || typeof m.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(m.sha256) || !isInt(m.sizeBytes, 0, 4 * 1024 ** 3) ||
      typeof m.ext !== 'string' || !/^[a-z0-9]{1,5}$/.test(m.ext) || typeof m.hasFile !== 'boolean') return bad('The backup is damaged (a media entry).')
    media.push({ id: m.id, name: m.name, category: m.category as MediaCategory, mime: m.mime, sha256: m.sha256, sizeBytes: m.sizeBytes, ext: m.ext, hasFile: m.hasFile, ...(parseMarkers(m.markers).length ? { markers: parseMarkers(m.markers) } : {}), ...(m.slides === true ? { slides: true } : {}) })
  }

  if (!Array.isArray(raw.songs) || raw.songs.length > 50000) return bad('The backup is damaged (songs).')
  const songs: SongInput[] = []
  for (const s of raw.songs as unknown[]) {
    const r = parseSongInput(s)
    if (!r.ok) return bad(`A song in the backup is not valid: ${r.error}`)
    songs.push(r.song)
  }

  if (!Array.isArray(raw.presentations) || raw.presentations.length > 20000) return bad('The backup is damaged (presentations).')
  const presentations: PresentationInput[] = []
  for (const p of raw.presentations as unknown[]) {
    const r = parsePresentationInput(p)
    if (!r.ok) return bad(`A presentation in the backup is not valid: ${r.error}`)
    presentations.push(r.value)
  }

  if (!Array.isArray(raw.themes) || raw.themes.length > 5000) return bad('The backup is damaged (themes).')
  const themes: BackupManifest['themes'] = []
  for (const t of raw.themes as unknown[]) {
    if (!isObj(t) || !isStr(t.name, 80) || !t.name.trim() || !isStr(t.category, 60) || !isObj(t.data)) return bad('A theme in the backup is not valid.')
    const d = t.data
    if (typeof d.background !== 'string' || !HEX.test(d.background) || parseFormat(d.format) === null || (d.media !== null && parseBackgroundMedia(d.media) === null)) return bad('A theme in the backup is not valid.')
    themes.push({ name: t.name, category: t.category, data: { background: d.background, media: d.media as BackgroundMedia | null, format: parseFormat(d.format)! } })
  }

  if (!Array.isArray(raw.playlists) || raw.playlists.length > 20000) return bad('The backup is damaged (service orders).')
  const playlists: BackupManifest['playlists'] = []
  for (const p of raw.playlists as unknown[]) {
    if (!isObj(p) || !Array.isArray(p.items) || p.items.length > 500) return bad('A service order in the backup is not valid.')
    const meta = parsePlaylistMeta(p.meta)
    if (!meta.ok) return bad(`A service order in the backup is not valid: ${meta.error}`)
    const items: BackupPlaylistItem[] = []
    const itemGroups: string[] = []
    const rawGroups = Array.isArray(p.itemGroups) ? p.itemGroups : []
    let at = -1
    for (const it of p.items as unknown[]) {
      at++
      const before = items.length
      if (!isObj(it) || !isStr(it.notes, 2000)) return bad('A service order item in the backup is not valid.')
      const notes = it.notes
      if (it.type === 'song' && isInt(it.song, 0, songs.length - 1) && isInt(it.transpose, -11, 11)) items.push({ type: 'song', song: it.song, notes, transpose: it.transpose })
      else if (it.type === 'presentation' && isInt(it.presentation, 0, presentations.length - 1)) items.push({ type: 'presentation', presentation: it.presentation, notes })
      else if (it.type === 'media' && isInt(it.mediaId, 1, Number.MAX_SAFE_INTEGER)) items.push({ type: 'media', mediaId: it.mediaId, notes })
      else if (it.type === 'slide' && isStr(it.title, 200) && isStr(it.text, 20000) && isBgColor(it.background) && (it.media === null || parseBackgroundMedia(it.media) !== null)) {
        items.push({ type: 'slide', title: it.title, text: it.text, background: it.background as string, media: it.media as BackgroundMedia | null, notes })
      } else if (it.type === 'bible' && isStr(it.translation, 40) && isStr(it.reference, 120) && isObj(it.options)) {
        items.push({ type: 'bible', translation: it.translation, reference: it.reference, options: it.options as unknown as BibleOptions, notes })
      } else return bad('A service order item in the backup is not valid.')
      if (items.length > before) {
        const extra = parseItemExtra(it)
        if (extra === null) return bad('A service order item in the backup is not valid.')
        Object.assign(items[items.length - 1], extra)
        itemGroups.push(cleanGroup(rawGroups[at]))
      }
    }
    const sermon = parseSermonInput(p.sermon)
    playlists.push({ meta: meta.value, items, group: cleanGroup(p.group), itemGroups, ...(sermon && sermon.body.trim() ? { sermon } : {}), ...(isInt(p.order, 1, 1e6) ? { order: p.order } : {}) })
  }
  const usage: BackupUsage[] = []
  if (raw.usage !== undefined) {
    if (!Array.isArray(raw.usage) || raw.usage.length > 500000) return bad('The backup is damaged (usage history).')
    for (const u of raw.usage as unknown[]) {
      if (!isObj(u) || !(u.song === null || isInt(u.song, 0, songs.length - 1)) || typeof u.day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(u.day) || !isStr(u.at, 40) ||
        !isStr(u.title, 200) || !u.title.trim() || !isStr(u.author, 500) || !isStr(u.copyright, 500) || !isStr(u.ccliNumber, 40)) return bad('The backup is damaged (a usage entry).')
      usage.push({ song: u.song as number | null, day: u.day, at: u.at, title: u.title, author: u.author, copyright: u.copyright, ccliNumber: u.ccliNumber })
    }
  }
  let settings: Record<string, unknown> | undefined
  if (raw.settings !== undefined) {
    if (!isObj(raw.settings) || Object.keys(raw.settings).length > 500) return bad('The backup is damaged (settings).')
    settings = raw.settings // each one is validated again before it is used
  }
  let bibles: BackupBible[] | undefined
  if (raw.bibles !== undefined) {
    if (!Array.isArray(raw.bibles) || raw.bibles.length > 200) return bad('The backup is damaged (Bibles).')
    bibles = []
    for (const b of raw.bibles as unknown[]) {
      if (!isObj(b) || typeof b.abbreviation !== 'string' || !/^[A-Za-z0-9._-]{1,12}$/.test(b.abbreviation) || !isStr(b.name, 200) || !isStr(b.language, 20) ||
        !isStr(b.copyright, 2000) || !isStr(b.license, 2000) || !Array.isArray(b.verses) || b.verses.length > 40000) return bad('The backup is damaged (a Bible).')
      for (const v of b.verses as unknown[]) {
        if (!Array.isArray(v) || v.length !== 4 || !isInt(v[0], 1, 66) || !isInt(v[1], 1, 200) || !isInt(v[2], 0, 200) || !isStr(v[3], 5000)) return bad('The backup is damaged (a Bible verse).')
      }
      bibles.push({ abbreviation: b.abbreviation, name: b.name, language: b.language, copyright: b.copyright, license: b.license, verses: b.verses as BackupBible['verses'] })
    }
  }
  // Numbers are only used when every list has one for each thing; without them those settings are left out of a restore.
  let ids: BackupIds | undefined
  if (isObj(raw.ids)) {
    const list = (x: unknown, n: number): x is number[] => Array.isArray(x) && x.length === n && x.every((v) => isInt(v, 1, Number.MAX_SAFE_INTEGER))
    const r = raw.ids
    if (list(r.presentations, presentations.length) && list(r.themes, themes.length) && list(r.playlists, playlists.length) &&
      Array.isArray(r.items) && r.items.length === playlists.length && r.items.every((x, i) => list(x, playlists[i].items.length))) {
      ids = { presentations: r.presentations, themes: r.themes, playlists: r.playlists, items: r.items as number[][] }
    }
  }
  const library = typeof raw.library === 'string' && /^[0-9a-f-]{36}$/.test(raw.library) ? raw.library : undefined
  const order = raw.presentationOrder
  const presentationOrder = Array.isArray(order) && order.length === presentations.length && order.every((x) => isInt(x, 0, 1e6)) ? (order as number[]) : undefined
  return { ok: true, manifest: { ...(ids ? { ids } : {}), ...(library ? { library } : {}), ...(isStr(raw.defaultTheme, 80) ? { defaultTheme: raw.defaultTheme } : {}), ...(presentationOrder ? { presentationOrder } : {}), format: 'shepherd/backup', version: 1, createdAt: raw.createdAt, modules: raw.modules as BackupModule[], media, songs, presentations, themes, playlists, usage, ...(settings ? { settings } : {}), ...(bibles ? { bibles } : {}), presentationGroups: presentations.map((_p, i) => cleanGroup(Array.isArray(raw.presentationGroups) ? raw.presentationGroups[i] : '')) } }
}

/** What a backup holds, for the preview before restoring. */
export interface BackupPreview {
  createdAt: string
  modules: BackupModule[]
  songs: number
  presentations: number
  themes: number
  playlists: number
  usage: number
  settings: number
  bibles: number
  media: number
  mediaWithFiles: number
  mediaBytes: number
}
export interface BackupResult {
  location: string
  bytes: number
  counts: { songs: number; presentations: number; themes: number; playlists: number; media: number; settings?: number; bibles?: number }
}
export interface RestoreResult {
  songs: { added: number; existing: number }
  arrangements?: number // round 187: added to songs that were already here
  presentations: { added: number; existing: number }
  themes: { added: number; existing: number }
  playlists: { added: number; existing: number }
  usage: { added: number; existing: number; skipped: number }
  settings: { applied: number; values: Record<string, unknown> } // applied by the caller, who owns the settings
  bibles: { added: number; existing: number }
  media: { added: number; existing: number; missing: number }
  warnings: string[]
  /** Round 112: the playlists made by this restore or import, in file order. */
  playlistIds?: number[]
}

export const previewOf = (m: BackupManifest): BackupPreview => ({
  createdAt: m.createdAt, modules: m.modules, songs: m.songs.length, presentations: m.presentations.length, themes: m.themes.length,
  playlists: m.playlists.length, usage: m.usage?.length ?? 0, settings: Object.keys(m.settings ?? {}).length, bibles: m.bibles?.length ?? 0, media: m.media.length, mediaWithFiles: m.media.filter((x) => x.hasFile).length,
  mediaBytes: m.media.filter((x) => x.hasFile).reduce((n, x) => n + x.sizeBytes, 0)
})
