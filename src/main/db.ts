import { createRequire } from 'node:module'
import { bundledMigrations, migrate, type SqlDb } from './migrate'

/**
 * Round 52: the library database uses Node's built-in SQLite (node:sqlite, part of the Node that Electron ships) instead of
 * the better-sqlite3 native module. There is nothing to compile or rebuild for each Electron version any more, and the tests
 * already ran on the same engine.
 */
export interface Db extends SqlDb { close(): void }

interface DatabaseSyncCtor { new (path: string, options?: { enableForeignKeyConstraints?: boolean }): Db & { isOpen?: boolean } }

/** Loaded at run time, so bundlers leave the built-in module alone. */
const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as { DatabaseSync: DatabaseSyncCtor }

export function openDb(path: string): Db {
  const db = new DatabaseSync(path, { enableForeignKeyConstraints: true })
  try {
    db.exec('PRAGMA journal_mode = WAL')
    db.exec('PRAGMA foreign_keys = ON')
    // Another LeurCast process (or a backup tool) holding the file briefly waits instead of failing at once.
    db.exec('PRAGMA busy_timeout = 3000')
    db.exec('PRAGMA synchronous = NORMAL') // safe with WAL: a power cut can lose the last moment of work but never corrupts
    migrate(db, bundledMigrations())
    return db
  } catch (e) {
    db.close() // Round 203: Windows does not let anyone rename a file that is still open, and a damaged library has to be put aside
    throw e
  }
}

/** Writes the WAL back into the database file and closes it (on quit), so the library is one tidy file. */
export function closeDb(db: Db): void {
  try { db.exec('PRAGMA wal_checkpoint(TRUNCATE)') } catch { /* closing anyway */ }
  try { db.close() } catch { /* already closed */ }
}
