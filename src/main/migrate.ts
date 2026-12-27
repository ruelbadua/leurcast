/** Minimal SQL interface satisfied by node:sqlite (app and tests). Positional params only. */
export interface Stmt {
  run(...p: unknown[]): { changes: number | bigint; lastInsertRowid: number | bigint }
  get(...p: unknown[]): unknown
  all(...p: unknown[]): unknown[]
}
export interface SqlDb {
  exec(sql: string): unknown
  prepare(sql: string): Stmt
}

/** Runs fn inside one atomic transaction (not re-entrant). */
export function tx<T>(db: SqlDb, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE')
  try {
    const r = fn()
    db.exec('COMMIT')
    return r
  } catch (e) {
    try { db.exec('ROLLBACK') } catch { /* Round 203: on a full drive SQLite has undone it already; this error would hide the real one */ }
    throw e
  }
}

export interface Migration { version: number; name: string; sql: string }

/** Migrations are bundled into the main process at build time (no loose files at runtime). */
export function bundledMigrations(): Migration[] {
  const files = import.meta.glob('../../migrations/*.sql', {
    query: '?raw',
    import: 'default',
    eager: true
  }) as Record<string, string>
  return Object.entries(files)
    .map(([path, sql]) => {
      const base = path.split('/').pop() as string
      const version = parseInt(base.split('_')[0], 10)
      if (!Number.isInteger(version)) throw new Error(`Bad migration file name: ${base}`)
      return { version, name: base.replace(/\.sql$/, ''), sql }
    })
    .sort((a, b) => a.version - b.version)
}

/** Applies pending migrations in order. Each one is atomic. Returns the versions that ran. */
export function migrate(db: SqlDb, migrations: Migration[]): number[] {
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL)`)
  const applied = new Set(
    (db.prepare('SELECT version FROM schema_migrations').all() as { version: number }[]).map((r) => r.version)
  )
  const ran: number[] = []
  for (const m of [...migrations].sort((a, b) => a.version - b.version)) {
    if (applied.has(m.version)) continue
    // A migration that rebuilds a table others point at asks for foreign keys off (SQLite's documented way: it can only be
    // switched outside a transaction). The keys are checked before the commit and switched back on afterwards.
    const fkOff = /^--\s*cuedeck:\s*foreign-keys-off/m.test(m.sql)
    const fkWas = fkOff ? Number((db.prepare('PRAGMA foreign_keys').get() as { foreign_keys: number } | undefined)?.foreign_keys ?? 0) : 0
    if (fkOff) db.exec('PRAGMA foreign_keys = OFF')
    try {
      tx(db, () => {
        db.exec(m.sql)
        if (fkOff && (db.prepare('PRAGMA foreign_key_check').all() as unknown[]).length) throw new Error(`Migration ${m.name} would break links between records.`)
        db.prepare('INSERT INTO schema_migrations(version, name, applied_at) VALUES (?, ?, ?)').run(
          m.version, m.name, new Date().toISOString()
        )
      })
    } finally {
      if (fkOff && fkWas) db.exec('PRAGMA foreign_keys = ON')
    }
    ran.push(m.version)
  }
  return ran
}
