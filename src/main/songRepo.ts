import { slideNamer } from './stableIds'
import { mergeArrangements, parseArrangements, type SongArrangement } from '@shared/arrangements'
import { hasMotion, isTextMotion, type TextMotion } from '@shared/textMotion'
import { isSlideColor } from '@shared/slideColors'
import { tx, type SqlDb } from './migrate'
import { parseKey, stripChords } from '@shared/chords'
import { parseFormatPatch, sanitizeFormat } from '@shared/format'
import { parseBackgroundMedia } from '@shared/media'
import type { BackgroundMedia, DuplicateMatch, DuplicateQuery, SongFull, SongInput, SongListQuery, SongSection, SongSummary, TextFormat } from '@shared/types'
import { isBgColor } from '@shared/format'

const now = () => new Date().toISOString()
const escapeLike = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`)
export const normalize = (s: string) =>
  stripChords(s).toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

interface SongRow {
  id: number; title: string; author: string | null; copyright: string | null; license_info: string | null
  ccli_number: string | null; language: string; tags: string; song_key: string | null; default_format_json: string
  original_import: string | null; created_at: string; updated_at: string
}

const DEFAULT_BG = '#14233f'

/** Stored JSON may be old or damaged: every field falls back to a safe default. */
function parseJson(json: string): Record<string, unknown> {
  try { const o = JSON.parse(json); return typeof o === 'object' && o !== null ? (o as Record<string, unknown>) : {} } catch { return {} }
}
type SongChords = { stageKey: string; chordMode: 'letters' | 'numbers' }
/** Stored keys are checked again on the way out, so a damaged value just means "not set". */
function songChords(o: Record<string, unknown>): SongChords & { jsonKey: string } {
  const k = (v: unknown) => (typeof v === 'string' && parseKey(v) ? v : '')
  return { jsonKey: k(o.key), stageKey: k(o.stageKey), chordMode: o.chordMode === 'numbers' ? 'numbers' : 'letters' }
}
// The key has its own column; the key the band plays in and how the stage shows chords live with the song's other defaults.
const chordFields = (s: SongInput) => ({ ...(s.stageKey ? { stageKey: s.stageKey } : {}), ...(s.chordMode === 'numbers' ? { chordMode: 'numbers' } : {}) })

function songDefaults(json: string): { background: string; backgroundMedia: BackgroundMedia | null; format: TextFormat; arrangements: SongArrangement[] } & SongChords & { jsonKey: string } {
  const o = parseJson(json)
  return {
    ...songChords(o),
    background: isBgColor(o.background) ? o.background : DEFAULT_BG,
    backgroundMedia: parseBackgroundMedia(o.media), format: sanitizeFormat(o.format), arrangements: parseArrangements(o.arrangements)
  }
}
function slideExtras(json: string): { background: string | null; media: BackgroundMedia | 'none' | null; format: Partial<TextFormat> | null; alt?: string; color?: string; motion?: TextMotion; notes?: string } {
  const o = parseJson(json)
  return {
    ...(isTextMotion(o.motion) && hasMotion(o.motion) ? { motion: o.motion } : {}),
    ...(typeof o.notes === 'string' && o.notes.trim() ? { notes: o.notes.slice(0, 2000) } : {}),
    ...(isSlideColor(o.color) ? { color: o.color } : {}),
    ...(typeof o.alt === 'string' && o.alt.trim() ? { alt: o.alt } : {}),
    media: o.media === 'none' ? 'none' : parseBackgroundMedia(o.media),
    background: isBgColor(o.background) ? o.background : null,
    format: o.format === undefined ? null : parseFormatPatch(o.format)
  }
}

export function listSongs(db: SqlDb, q: SongListQuery): SongSummary[] {
  const typed = q.query.trim()
  // Round 207: every word must be somewhere in the song (title, author, tags or lyrics), in any order and on any slide. Songs with
  // the words exactly as typed come first.
  const parts = typed ? [typed, ...(/\s/.test(typed) ? [...new Set(typed.split(/\s+/))].slice(0, 12) : [])] : []
  // Chords sit between the words, so a phrase from the lyrics can only be found after taking them out.
  const needles = parts.map(normalize)
  const chordIds: Set<number>[] = parts.map(() => new Set())
  if (typed) {
    const withChords = db.prepare(`SELECT sl.song_id AS id, sl.body FROM slides sl JOIN songs s ON s.id = sl.song_id
      WHERE (s.deleted_at IS NOT NULL) = ? AND sl.body LIKE '%[%'`).all(q.trashed ? 1 : 0) as { id: number; body: string }[]
    for (const r of withChords) {
      const body = normalize(r.body)
      needles.forEach((n, i) => { if (n && body.includes(n)) chordIds[i].add(Number(r.id)) })
    }
  }
  const has = parts.map((_, i) => `(s.title LIKE ? ESCAPE '\\' OR s.author LIKE ? ESCAPE '\\' OR s.tags LIKE ? ESCAPE '\\'
           OR EXISTS (SELECT 1 FROM slides sl WHERE sl.song_id = s.id AND sl.body LIKE ? ESCAPE '\\')
           ${chordIds[i].size ? `OR s.id IN (${[...chordIds[i]].join(',')})` : ''})`)
  const args = parts.map((p) => Array<string>(4).fill(`%${escapeLike(p)}%`))
  const anyOrder = has.length > 1 ? `OR (${has.slice(1).join(' AND ')})` : ''
  const rows = db.prepare(`
    SELECT s.id, s.title, s.author, s.tags, s.updated_at,
           (SELECT COUNT(*) FROM slides sl WHERE sl.song_id = s.id) AS slide_count${has.length > 1 ? `, ${has[0]} AS exact` : ''}
    FROM songs s
    WHERE (s.deleted_at IS NOT NULL) = ?
      ${has.length ? `AND (${has[0]} ${anyOrder})` : ''}
    ORDER BY ${has.length > 1 ? 'exact DESC, ' : ''}s.title COLLATE NOCASE`).all(...(has.length > 1 ? args[0] : []), q.trashed ? 1 : 0, ...args.flat()) as
    { id: number; title: string; author: string | null; tags: string; updated_at: string; slide_count: number }[]
  return rows.map((r) => ({
    id: Number(r.id), title: r.title, author: r.author ?? '', tags: r.tags,
    updatedAt: r.updated_at, slideCount: Number(r.slide_count)
  }))
}

export function getSong(db: SqlDb, id: number): SongFull | null {
  const s = db.prepare('SELECT * FROM songs WHERE id = ?').get(id) as SongRow | undefined
  if (!s) return null
  const secs = db.prepare('SELECT id, kind, label FROM song_sections WHERE song_id = ? ORDER BY position').all(id) as
    { id: number; kind: string; label: string }[]
  const slides = db.prepare(`
    SELECT sl.id, sl.uid, sl.section_id, sl.body, sl.format_json FROM slides sl
    JOIN song_sections sc ON sc.id = sl.section_id
    WHERE sl.song_id = ? ORDER BY sc.position, sl.position`).all(id) as
    { id: number; uid: string | null; section_id: number; body: string; format_json: string }[]
  const sections: SongSection[] = secs.map((sec) => ({
    id: String(sec.id), kind: sec.kind, label: sec.label,
    slides: slides
      .filter((x) => Number(x.section_id) === Number(sec.id))
      .map((x) => ({ id: x.uid ?? String(x.id), body: x.body, ...slideExtras(x.format_json) }))
  }))
  return {
    id: Number(s.id), title: s.title, author: s.author ?? '', copyright: s.copyright ?? '',
    licenseInfo: s.license_info ?? '', ccliNumber: s.ccli_number ?? '', language: s.language, tags: s.tags,
    ...(({ jsonKey, ...d }) => ({ ...d, key: s.song_key || jsonKey }))(songDefaults(s.default_format_json)), originalImport: s.original_import,
    createdAt: s.created_at, updatedAt: s.updated_at, sections
  }
}

/** `own`: the names its slides had (saving), or null for a new song, whose slides all get new ones. */
function writeSections(db: SqlDb, songId: number, sections: SongSection[], own: ReadonlySet<string> | null): void {
  const nameOf = slideNamer(db, own)
  const insSec = db.prepare('INSERT INTO song_sections(song_id, kind, label, position) VALUES (?, ?, ?, ?)')
  const insSlide = db.prepare('INSERT INTO slides(song_id, section_id, position, uid, body, format_json) VALUES (?, ?, ?, ?, ?, ?)')
  sections.forEach((sec, si) => {
    const secId = Number(insSec.run(songId, sec.kind, sec.label, si).lastInsertRowid)
    sec.slides.forEach((sl, i) =>
      insSlide.run(songId, secId, i, nameOf(sl.id), sl.body, JSON.stringify({
        ...(sl.background ? { background: sl.background } : {}), ...(sl.format ? { format: sl.format } : {}), ...(sl.media ? { media: sl.media } : {}),
        ...(sl.alt?.trim() ? { alt: sl.alt } : {}), ...(isSlideColor(sl.color) ? { color: sl.color } : {}),
        ...(isTextMotion(sl.motion) && hasMotion(sl.motion) ? { motion: sl.motion } : {}), ...(sl.notes?.trim() ? { notes: sl.notes } : {})
      })))
  })
}

/** Creates a song and all its slides atomically. Returns the stored song. */
export function createSong(db: SqlDb, s: SongInput): SongFull {
  const id = tx(db, () => {
    const t = now()
    const r = db.prepare(`INSERT INTO songs(title, author, copyright, license_info, ccli_number, language, tags, song_key,
        default_format_json, original_import, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(s.title.trim(), s.author, s.copyright, s.licenseInfo, s.ccliNumber, s.language, s.tags, s.key ?? '',
        JSON.stringify({ background: s.background, media: s.backgroundMedia, format: s.format, ...chordFields(s), ...(s.arrangements?.length ? { arrangements: parseArrangements(s.arrangements) } : {}) }), s.originalImport, t, t)
    const songId = Number(r.lastInsertRowid)
    writeSections(db, songId, s.sections, null)
    return songId
  })
  return getSong(db, id) as SongFull
}

/** Replaces a song's metadata, sections and slides atomically. Throws if the song does not exist. */
export function saveSong(db: SqlDb, id: number, s: SongInput): string {
  return tx(db, () => {
    const t = now()
    const r = db.prepare(`UPDATE songs SET title=?, author=?, copyright=?, license_info=?, ccli_number=?, language=?,
        tags=?, song_key=?, default_format_json=?, updated_at=? WHERE id=?`)
      .run(s.title.trim(), s.author, s.copyright, s.licenseInfo, s.ccliNumber, s.language, s.tags, s.key ?? '',
        JSON.stringify({ background: s.background, media: s.backgroundMedia, format: s.format, ...chordFields(s), ...(s.arrangements?.length ? { arrangements: parseArrangements(s.arrangements) } : {}) }), t, id)
    if (Number(r.changes) !== 1) throw new Error('That song no longer exists.')
    const own = new Set((db.prepare('SELECT id, uid FROM slides WHERE song_id = ?').all(id) as { id: number; uid: string | null }[]).map((x) => x.uid ?? String(x.id)))
    db.prepare('DELETE FROM slides WHERE song_id = ?').run(id)
    db.prepare('DELETE FROM song_sections WHERE song_id = ?').run(id)
    writeSections(db, id, s.sections, own)
    return t
  })
}

export function duplicateSong(db: SqlDb, id: number): SongFull {
  const src = getSong(db, id)
  if (!src) throw new Error('That song no longer exists.')
  const { id: _id, createdAt: _c, updatedAt: _u, ...input } = src
  return createSong(db, { ...input, title: `${src.title} (copy)` })
}

/** Soft delete: the song moves to Trash and can be restored. Nothing is erased. */
export function deleteSong(db: SqlDb, id: number): void {
  db.prepare('UPDATE songs SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL').run(now(), id)
}
export function restoreSong(db: SqlDb, id: number): void {
  db.prepare('UPDATE songs SET deleted_at = NULL WHERE id = ?').run(id)
}
/** Erases a song that is already in Trash (its sections go with it). Usage rows stay for CCLI reports. */
export function purgeSong(db: SqlDb, id: number): boolean {
  return db.prepare('DELETE FROM songs WHERE id = ? AND deleted_at IS NOT NULL').run(id).changes > 0
}

export const SONG_BATCH = ['delete', 'restore', 'purge'] as const
export type SongBatch = (typeof SONG_BATCH)[number]
/** Round 189: the same for many songs. In parts, so a whole library does not hold up the live controls. */
export async function batchSongs(db: SqlDb, op: SongBatch, ids: number[]): Promise<number> {
  const at = now(), run = db.prepare({
    delete: 'UPDATE songs SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL',
    restore: 'UPDATE songs SET deleted_at = NULL WHERE id = ? AND deleted_at IS NOT NULL',
    purge: 'DELETE FROM songs WHERE id = ? AND deleted_at IS NOT NULL'
  }[op])
  let done = 0
  for (let i = 0; i < ids.length; i += 50) {
    done += tx(db, () => ids.slice(i, i + 50).reduce((n, id) => n + Number((op === 'delete' ? run.run(at, id) : run.run(id)).changes), 0))
    await new Promise<void>((r) => setImmediate(r))
  }
  return done
}

/**
 * Round 188: which songs are here, read once for a whole import. Reading the library again for every song held up everything else
 * (12 ms for each of 200 songs with 2,000 in the library). `add` is for songs made while it is used.
 */
export interface SongIndex {
  duplicates(q: DuplicateQuery): DuplicateMatch[]
  /** The exact same song (same normalized title and opening slide), if any. */
  same(s: Pick<SongInput, 'title' | 'sections'>): number | null
  add(id: number, s: Pick<SongInput, 'title' | 'sections'>): void
}
export function songIndex(db: SqlDb): SongIndex {
  const all: { id: number; title: string }[] = []
  const byTitle = new Map<string, number[]>(), byFirst = new Map<string, number[]>(), bySame = new Map<string, number>()
  const put = (m: Map<string, number[]>, k: string, at: number): void => { const l = m.get(k); if (l) l.push(at); else m.set(k, [at]) }
  const both = (t: string, f: string): string => `${t}\n${f}`
  const note = (id: number, title: string, first: string): void => {
    const t = normalize(title), f = normalize(first), at = all.push({ id, title }) - 1
    put(byTitle, t, at)
    if (f) put(byFirst, f, at)
    if (!bySame.has(both(t, f))) bySame.set(both(t, f), id)
  }
  const opening = (s: Pick<SongInput, 'sections'>): string => s.sections[0]?.slides[0]?.body ?? ''
  for (const r of db.prepare(`
    SELECT s.id, s.title,
      (SELECT sl.body FROM slides sl JOIN song_sections sc ON sc.id = sl.section_id
        WHERE sl.song_id = s.id ORDER BY sc.position, sl.position LIMIT 1) AS first_body
    FROM songs s WHERE s.deleted_at IS NULL`).all() as { id: number; title: string; first_body: string | null }[]) note(Number(r.id), r.title, r.first_body ?? '')
  return {
    duplicates: (q) => {
      const t = normalize(q.title), f = normalize(q.firstSlide)
      const titles = new Set(t ? byTitle.get(t) : []), words = f.length >= 12 ? byFirst.get(f) ?? [] : []
      return [...new Set([...titles, ...words])].sort((a, b) => a - b).filter((at) => all[at].id !== q.excludeId)
        .map((at) => ({ ...all[at], reason: titles.has(at) ? 'title' as const : 'lyrics' as const }))
    },
    same: (s) => bySame.get(both(normalize(s.title), normalize(opening(s)))) ?? null,
    add: (id, s) => note(id, s.title, opening(s))
  }
}
export const findDuplicates = (db: SqlDb, q: DuplicateQuery): DuplicateMatch[] => songIndex(db).duplicates(q)
export const findSameSong = (db: SqlDb, s: Pick<SongInput, 'title' | 'sections'>): number | null => songIndex(db).same(s)

/** Round 187: adds the arrangements a song already here does not have (see mergeArrangements). Its words and everything else stay. */
export function addArrangements(db: SqlDb, id: number, other: readonly SongArrangement[] | undefined): Omit<ReturnType<typeof mergeArrangements>, 'list'> {
  const song = other?.length ? getSong(db, id) : null
  if (!song || !other) return { ids: new Map(), added: 0, left: [] }
  const { list, ...r } = mergeArrangements(song, other)
  if (r.added) {
    const row = db.prepare('SELECT default_format_json AS j FROM songs WHERE id = ?').get(id) as { j: string }
    db.prepare('UPDATE songs SET default_format_json = ?, updated_at = ? WHERE id = ?').run(JSON.stringify({ ...JSON.parse(row.j), arrangements: list }), now(), id)
  }
  return r
}
