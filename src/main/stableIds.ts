/**
 * Round 185: numbers and names that stay with what they were given to.
 *
 * Settings point at slides (macro cues), service items (timelines), services (start times, scheduled actions) and presentations
 * (slideshow props, stream scenes). None of these may ever turn into another one's.
 */
import { randomUUID } from 'crypto'
import type { SqlDb } from './migrate'

/** The number for a new row: one never used before, not even by a row that is gone (migration 017 keeps the highest). */
export function nextId(db: SqlDb, table: 'playlists' | 'playlist_items' | 'presentations'): number {
  const top = Number((db.prepare(`SELECT MAX(id) AS n FROM ${table}`).get() as { n: number | null }).n ?? 0)
  const mark = Number((db.prepare('SELECT last FROM id_marks WHERE name = ?').get(table) as { last: number } | undefined)?.last ?? 0)
  return Math.max(top, mark) + 1
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** The slide with this name: its own, or for a slide not saved since migration 017 its row number (presentations: "s" and the number). */
export function findSlide(db: SqlDb, name: string): boolean {
  if (db.prepare('SELECT 1 AS x FROM slides WHERE uid = ? LIMIT 1').get(name)) return true
  const old = /^(s?)(\d{1,15})$/.exec(name)
  return !!old && !!db.prepare(`SELECT 1 AS x FROM slides WHERE id = ? AND uid IS NULL AND ${old[1] ? 'presentation_id' : 'song_id'} IS NOT NULL`).get(Number(old[2]))
}

/**
 * Names for the slides being written, one call per slide. `own`: the names this song or presentation had until now (its rows are already
 * deleted). A name is kept when it was its own, or is one no other slide has (a new slide's, or one that comes back with Undo). Anything
 * else, such as a copy or a slide from a file, gets a new name.
 */
export function slideNamer(db: SqlDb, own: ReadonlySet<string> | null): (given: string) => string {
  const seen = new Set<string>()
  return (given) => {
    const keep = own !== null && !seen.has(given) && (own.has(given) || ((UUID.test(given) || /^s?\d{1,15}$/.test(given)) && !findSlide(db, given)))
    const name = keep ? given : randomUUID()
    seen.add(name)
    return name
  }
}
