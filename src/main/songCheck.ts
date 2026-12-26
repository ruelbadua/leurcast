import { randomUUID } from 'node:crypto'
import { guessKey } from '@shared/chords'
import { checkSong, type SongCheckItem, type SongCheckResult, type SongFixResult } from '@shared/songCheck'
import type { SongInput } from '@shared/types'
import { parseSongInput } from '@shared/validate'
import type { SqlDb } from './migrate'
import { getSong, saveSong } from './songRepo'

/** The songs as they were before the check changed them, until LeurCast closes. `at`: when it saved them, to notice later edits. */
const before = new Map<number, { song: SongInput; at: string }>()
const breathe = (): Promise<void> => new Promise((r) => setImmediate(r))
const ids = (db: SqlDb): number[] => (db.prepare('SELECT id FROM songs WHERE deleted_at IS NULL ORDER BY title COLLATE NOCASE').all() as { id: number }[]).map((r) => Number(r.id))

/** Reads every song and says what would change. Nothing is written. */
export async function checkSongs(db: SqlDb): Promise<SongCheckResult> {
  const items: SongCheckItem[] = [], all = ids(db)
  for (let i = 0; i < all.length; i++) {
    const s = getSong(db, all[i]), fix = s && checkSong(s, randomUUID)
    if (s && fix) items.push({ id: s.id, title: s.title, author: s.author, updatedAt: s.updatedAt, faults: fix.faults, rough: fix.rough, changes: fix.changes.slice(0, 40) })
    if (i % 10 === 9) await breathe() // a large library must not hold up the screens
  }
  return { songs: all.length, items, undo: before.size }
}

/** Corrects the songs that were ticked. One that was edited since it was looked at is left alone. */
export async function fixSongs(db: SqlDb, picked: { id: number; updatedAt: string }[]): Promise<SongFixResult> {
  const skipped: string[] = []; let fixed = 0
  for (const p of picked) {
    const s = getSong(db, p.id), fix = s && s.updatedAt === p.updatedAt ? checkSong(s, randomUUID) : null
    if (!s || !fix) { skipped.push(s?.title ?? 'A deleted song'); continue }
    // Everything else of the song stays: backgrounds, text style, arrangements, tags.
    const { id: _id, createdAt: _c, updatedAt: _u, ...song } = s, key = s.key || (fix.faults.chords ? guessKey(fix.sections.flatMap((x) => x.slides.map((y) => y.body)).join('\n')) : null)
    const ok = parseSongInput({ ...song, ...(key ? { key } : {}), sections: fix.sections })
    if (!ok.ok) { skipped.push(s.title); continue }
    const at = saveSong(db, s.id, ok.song)
    before.set(s.id, { song, at }); fixed++
    if (fixed % 5 === 0) await breathe()
  }
  return { fixed, skipped, undo: before.size }
}

/** Puts them back as they were; a song that was edited after the correction keeps that work. */
export function unfixSongs(db: SqlDb): SongFixResult {
  const skipped: string[] = []; let fixed = 0
  for (const [id, b] of before) {
    const s = getSong(db, id)
    if (s && s.updatedAt === b.at) { saveSong(db, id, b.song); fixed++ } else skipped.push(b.song.title)
  }
  before.clear()
  return { fixed, skipped, undo: 0 }
}
