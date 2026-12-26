/** Round 185: keeps the settings that point at slides and service items in step with the library (see shared/links.ts). */
import { randomUUID } from 'crypto'
import type { SqlDb } from './migrate'
import type { SettingsStore } from './settings'
import { findSlide } from './stableIds'
import { cueTarget } from '@shared/links'
import { timelineKey } from '@shared/timeline'

const rowExists = (db: SqlDb, table: 'playlists' | 'playlist_items', id: number): boolean => !!db.prepare(`SELECT 1 AS x FROM ${table} WHERE id = ?`).get(id)

/**
 * Once at every start: forgets timelines, start times and cues of items, services and slides that were deleted for good (they only
 * piled up, towards the limit of what these settings hold). Things in Deleted are still there and keep theirs.
 */
export function tidyLinks(db: SqlDb, settings: SettingsStore): number {
  let gone = 0
  const keep = <T>(key: 'timelines' | 'serviceStarts' | 'slideCues', now: Record<string, T>, ok: (k: string) => boolean): Record<string, T> => {
    const left = Object.entries(now).filter(([k]) => ok(k))
    const n = Object.keys(now).length - left.length
    if (n) { settings.set(key, Object.fromEntries(left)); gone += n }
    return Object.fromEntries(left)
  }
  keep('timelines', settings.get('timelines') ?? {}, (k) => rowExists(db, 'playlist_items', Number(k.replace(/^item:/, ''))))
  keep('serviceStarts', settings.get('serviceStarts') ?? {}, (k) => rowExists(db, 'playlists', Number(k)))
  // Until Round 185 the cue of a text slide or media file in a service was kept as just "s" or "m", shared by all of them. With only one
  // it could have been set on, it goes there; otherwise nobody can tell which one was meant.
  const cues = { ...(settings.get('slideCues') ?? {}) }
  for (const [k, type] of [['s', 'slide'], ['m', 'media']] as const) {
    if (!cues[k]) continue
    const at = db.prepare('SELECT i.id FROM playlist_items i JOIN playlists p ON p.id = i.playlist_id WHERE i.item_type = ? AND p.deleted_at IS NULL LIMIT 2').all(type) as { id: number }[]
    if (at.length === 1) cues[`item:${at[0].id}:${k}`] ??= cues[k]
    else gone++
    delete cues[k]
    settings.set('slideCues', { ...cues })
  }
  keep('slideCues', cues, (k) => { const t = cueTarget(k); return !t || ('item' in t ? rowExists(db, 'playlist_items', t.item) : findSlide(db, t.slide)) })
  return gone
}

/** A copied service: its items get the timelines and the cues of the items they were copied from. */
export function copyItemLinks(db: SqlDb, settings: SettingsStore, fromPlaylist: number, toPlaylist: number): void {
  const ids = (p: number): number[] => (db.prepare('SELECT id FROM playlist_items WHERE playlist_id = ? ORDER BY position, id').all(p) as { id: number }[]).map((r) => Number(r.id))
  const to = ids(toPlaylist)
  const at = new Map(ids(fromPlaylist).map((id, i) => [id, to[i]]))
  const timelines = settings.get('timelines') ?? {}, cues = settings.get('slideCues') ?? {}
  const t = Object.fromEntries([...at].flatMap(([a, b]) => (b !== undefined && timelines[timelineKey(a)]?.length ? [[timelineKey(b), timelines[timelineKey(a)]]] : [])))
  const c = Object.fromEntries(Object.entries(cues).flatMap(([k, macro]) => {
    const x = cueTarget(k)
    const b = x && 'item' in x ? at.get(x.item) : undefined
    return x && b !== undefined ? [[`item:${b}:${x.rest}`, macro]] : []
  }))
  // The copy itself is made either way: a full list of timelines or cues is not a reason to refuse it.
  try { if (Object.keys(t).length) settings.set('timelines', { ...timelines, ...t }) } catch { /* the most this setting holds */ }
  try { if (Object.keys(c).length) settings.set('slideCues', { ...cues, ...c }) } catch { /* the most this setting holds */ }
}

/** A name for this library, made once, so a backup knows whether it came from here. It says nothing about the computer or its owner. */
export function libraryId(db: SqlDb): string {
  const have = (db.prepare("SELECT value FROM settings WHERE key = 'library.id'").get() as { value: string } | undefined)?.value
  if (have && /^"[0-9a-f-]{36}"$/.test(have)) return JSON.parse(have) as string
  const id = randomUUID()
  db.prepare("INSERT INTO settings(key, value, updated_at) VALUES ('library.id', ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(JSON.stringify(id), new Date().toISOString())
  return id
}
