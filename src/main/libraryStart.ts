/**
 * Round 203: opening the library when LeurCast starts. With a damaged file (a power cut, a failing drive, a sync program that wrote
 * half of it) LeurCast used to run on without any window and without a word. Now the operator is asked: the newest automatic backup,
 * another backup, or an empty library. The damaged file is only ever put aside, never deleted.
 */
import { existsSync, readdirSync, readFileSync, renameSync, rmSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { AUTO_BACKUP_RE, isAutoBackupName } from '@shared/autoBackup'
import { openDb, type Db } from './db'

const isDamage = (e: unknown): boolean => /malformed|not a database|corrupt/i.test((e as Error)?.message ?? '')

/** Opens the library, or null when the file is damaged. The check reads the whole file (about 30 ms for 30 MB). */
export function openChecked(path: string): Db | null {
  if (existsSync(path) && statSync(path).size === 0) return null // a library is never empty: the drive lost its contents
  let db: Db | null = null
  try {
    db = openDb(path)
    const r = db.prepare('PRAGMA quick_check(1)').get() as Record<string, unknown> | undefined
    if (r && Object.values(r)[0] !== 'ok') throw new Error('database disk image is malformed')
    return db
  } catch (e) {
    try { db?.close() } catch { /* not usable anyway */ }
    if (isDamage(e)) return null
    throw e
  }
}

export interface FoundBackup { path: string; at: Date }
/** The newest automatic backup in these folders. */
export function newestBackup(folders: string[]): FoundBackup | null {
  let best: FoundBackup | null = null
  for (const f of folders) {
    let names: string[] = []
    try { names = readdirSync(f).filter(isAutoBackupName) } catch { continue }
    for (const n of names) {
      const m = AUTO_BACKUP_RE.exec(n)!, at = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5])
      if (!best || at > best.at) best = { path: join(f, n), at }
    }
  }
  return best
}
/** The folder the last automatic backup went to (its setting is inside the library, which cannot be read now). */
export function lastBackupFolder(stateFile: string): string[] {
  try { const f = (JSON.parse(readFileSync(stateFile, 'utf8')) as { folder?: unknown }).folder; return typeof f === 'string' && f ? [f] : [] } catch { return [] }
}

/** Puts the damaged file, and what SQLite keeps beside it, under another name. */
export function putAside(path: string, now: Date): string {
  const two = (n: number): string => String(n).padStart(2, '0')
  const name = `library damaged ${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())} ${two(now.getHours())}${two(now.getMinutes())}${two(now.getSeconds())}.db`
  const to = join(dirname(path), name)
  for (const x of ['', '-wal', '-shm']) if (existsSync(path + x)) renameSync(path + x, to + x)
  return name
}

export type Answer = { do: 'restore'; path: string } | { do: 'empty' } | { do: 'quit' }
/**
 * Opens the library; asks when it is damaged. `restore` brings a backup into the new library. When that fails, the question comes
 * again with the reason. Null: the operator chose to quit (the damaged file is back in its place).
 */
export async function openLibrary(o: {
  path: string; now?: () => Date; backup: () => FoundBackup | null
  ask(newest: FoundBackup | null, problem: string | null): Promise<Answer>
  restore(db: Db, path: string): Promise<void>
  log(level: 'info' | 'warn', text: string): void
}): Promise<{ db: Db; recovered: 'backup' | 'empty' | null } | null> {
  const ready = openChecked(o.path)
  if (ready) return { db: ready, recovered: null }
  o.log('warn', 'The library file is damaged')
  let problem: string | null = null
  for (;;) {
    const a = await o.ask(o.backup(), problem)
    if (a.do === 'quit') return null
    const fresh = `${o.path}.new`
    if (a.do === 'restore') {
      // First into a file beside it: a backup that turns out to be damaged too changes nothing.
      let db: Db | null = null
      try {
        for (const x of ['', '-wal', '-shm']) rmSync(fresh + x, { force: true }) // left by an earlier try
        db = openDb(fresh)
        await o.restore(db, a.path)
        db.exec('PRAGMA wal_checkpoint(TRUNCATE)')
        db.close()
      } catch (e) {
        try { db?.close() } catch { /* not used */ }
        problem = (e as Error).message
        o.log('warn', `That backup could not be used: ${problem}`)
        continue
      }
    }
    const kept = putAside(o.path, o.now?.() ?? new Date())
    if (a.do === 'restore') renameSync(fresh, o.path)
    o.log('info', `${a.do === 'restore' ? 'Library restored from a backup' : 'Started with an empty library'}; the damaged file is kept as "${kept}"`)
    return { db: openDb(o.path), recovered: a.do === 'restore' ? 'backup' : 'empty' }
  }
}
