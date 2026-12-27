/**
 * Round 69: storage cleanup. Once a day (and on request) it looks for LeurCast's own copies of pictures and videos that nothing
 * uses any more, and removes those unused for 30 days. Rules: src/shared/storageCleanup.ts.
 */
import { promises as fs } from 'node:fs'
import { basename, join } from 'node:path'
import type { SqlDb } from './migrate'
import { assetPath, type MediaDirs } from './mediaFiles'
import { log } from './log'
import {
  collectRefIds, diskUsage, planCleanup, summarize, type DiskUsage, type CleanupAsset, type CleanupItem, type CleanupPlan, type CleanupStatus, type CleanupSettings, type CleanupSummary
} from '@shared/storageCleanup'

interface State { seen: Record<string, number>; lastRunAt: number | null; lastRemoved: CleanupSummary | null }

/** Every media id that anything stored in the library mentions (all tables except the media list itself), plus service order media items. */
export function usedMediaIds(db: SqlDb): Set<number> {
  const used = new Set<number>()
  const tables = (db.prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`).all() as { name: string }[]).map((t) => t.name)
  for (const t of tables) {
    if (t === 'media_assets' || t === 'schema_migrations' || !/^[A-Za-z0-9_]+$/.test(t)) continue
    const cols = (db.prepare(`PRAGMA table_info("${t}")`).all() as { name: string; type: string }[])
      .filter((c) => /^[A-Za-z0-9_]+$/.test(c.name) && (c.type === '' || /TEXT|CHAR|CLOB|JSON/i.test(c.type)))
    for (const c of cols) {
      // Only text that can hold a reference is read (bible verses and lyrics are skipped by the LIKE).
      const rows = db.prepare(`SELECT "${c.name}" AS v FROM "${t}" WHERE "${c.name}" LIKE '%Id"%' OR "${c.name}" LIKE '%media://%' OR "${c.name}" LIKE '%"a-%'`).all() as { v: unknown }[]
      for (const r of rows) if (typeof r.v === 'string') collectRefIds(r.v, used)
    }
  }
  try {
    for (const r of db.prepare(`SELECT ref_id AS id FROM playlist_items WHERE item_type = 'media' AND ref_id IS NOT NULL`).all() as { id: number }[]) used.add(Number(r.id))
  } catch { /* an older library without service orders */ }
  return used
}

export class StorageCleanup {
  private state: State = { seen: {}, lastRunAt: null, lastRemoved: null }
  private loaded = false
  private timer: NodeJS.Timeout | null = null
  private running: Promise<unknown> | null = null

  constructor(private db: SqlDb, private dirs: MediaDirs, private stateFile: string, private settings: () => CleanupSettings, private onChange?: () => void, private now = () => Date.now()) {}

  private async load(): Promise<void> {
    if (this.loaded) return
    this.loaded = true
    try {
      const o = JSON.parse(await fs.readFile(this.stateFile, 'utf8')) as Partial<State>
      if (o && typeof o === 'object') {
        if (o.seen && typeof o.seen === 'object') for (const [k, v] of Object.entries(o.seen)) if (typeof v === 'number' && Number.isFinite(v)) this.state.seen[k] = v
        this.state.lastRunAt = typeof o.lastRunAt === 'number' ? o.lastRunAt : null
        this.state.lastRemoved = o.lastRemoved && typeof o.lastRemoved.count === 'number' && typeof o.lastRemoved.bytes === 'number' ? { count: o.lastRemoved.count, bytes: o.lastRemoved.bytes } : null
      }
    } catch { /* first run */ }
  }
  private async save(): Promise<void> {
    const tmp = `${this.stateFile}.tmp`
    await fs.writeFile(tmp, JSON.stringify(this.state))
    await fs.rename(tmp, this.stateFile)
  }

  private lastUsage: DiskUsage | null = null

  /** Looks at the library and the media folder, and remembers what has become unused (nothing is removed). */
  async scan(): Promise<CleanupPlan> {
    await this.load()
    const rows = this.db.prepare('SELECT id, display_name, relative_path, thumbnail_path, owner, deleted_at, size_bytes FROM media_assets').all() as
      { id: number; display_name: string; relative_path: string; thumbnail_path: string | null; owner: string | null; deleted_at: string | null; size_bytes: number | null }[]
    const assets: CleanupAsset[] = rows.map((r) => ({
      id: Number(r.id), name: r.display_name, fileName: r.relative_path, thumb: r.thumbnail_path, owner: r.owner === 'slides' ? 'slides' : null,
      deletedAt: r.deleted_at ? Date.parse(r.deleted_at) || this.now() : null, bytes: Number(r.size_bytes ?? 0)
    }))
    const files: { name: string; bytes: number }[] = []
    for (const e of await fs.readdir(this.dirs.root, { withFileTypes: true }).catch(() => [])) {
      if (!e.isFile()) continue
      const st = await fs.stat(join(this.dirs.root, e.name)).catch(() => null)
      if (st) files.push({ name: e.name, bytes: st.size })
    }
    const thumbs = (await fs.readdir(this.dirs.thumbs, { withFileTypes: true }).catch(() => [])).filter((e) => e.isFile()).map((e) => e.name)
    let thumbBytes = 0
    for (const t of thumbs) thumbBytes += (await fs.stat(join(this.dirs.thumbs, t)).catch(() => null))?.size ?? 0
    let free: number | null = null
    try { const st = await fs.statfs(this.dirs.root); free = Number(st.bavail) * Number(st.bsize) } catch { /* not every system tells */ }
    this.lastUsage = diskUsage({ assets, files, thumbBytes, free })
    const plan = planCleanup({ assets, used: usedMediaIds(this.db), files, thumbs, seen: this.state.seen, now: this.now() })
    this.state.seen = plan.seen
    await this.save().catch(() => undefined)
    return plan
  }

  /** Removes what has been unused for 30 days. Returns what went. */
  async run(): Promise<CleanupSummary> {
    if (this.running) await this.running
    const job = (async () => {
      const plan = await this.scan()
      const gone: CleanupItem[] = []
      const ids = plan.ready.filter((i) => i.assetId !== undefined).map((i) => i.assetId!)
      // Checked again right before: something put back in use since the scan stays.
      const usedNow = usedMediaIds(this.db)
      for (const it of plan.ready) {
        try {
          if (it.assetId !== undefined) {
            if (usedNow.has(it.assetId) || !ids.includes(it.assetId)) continue
            const r = this.db.prepare('SELECT relative_path, thumbnail_path, owner, deleted_at FROM media_assets WHERE id = ?').get(it.assetId) as { relative_path: string; thumbnail_path: string | null; owner: string | null; deleted_at: string | null } | undefined
            if (!r || (r.owner !== 'slides' && r.deleted_at === null)) continue // a library file is never removed
            this.db.prepare('DELETE FROM media_assets WHERE id = ?').run(it.assetId)
            await fs.rm(assetPath(this.dirs, r.relative_path), { force: true })
            if (r.thumbnail_path) await fs.rm(join(this.dirs.thumbs, basename(r.thumbnail_path)), { force: true })
          } else if (it.kind === 'thumb') {
            await fs.rm(join(this.dirs.thumbs, basename(it.file!)), { force: true })
          } else {
            const known = this.db.prepare('SELECT 1 FROM media_assets WHERE relative_path = ?').get(it.file!)
            if (known) continue
            await fs.rm(join(this.dirs.root, basename(it.file!)), { force: true })
          }
          delete this.state.seen[it.key]
          gone.push(it)
        } catch (e) { log('warn', `Storage cleanup could not remove ${it.label}: ${(e as Error).message}`) }
      }
      const s = summarize(gone)
      this.state.lastRunAt = this.now()
      this.state.lastRemoved = s
      await this.save().catch(() => undefined)
      if (s.count) log('info', `Storage cleanup removed ${s.count} unused files (${Math.round(s.bytes / 1024 / 1024)} MB)`)
      this.onChange?.()
      return s
    })()
    this.running = job
    try { return await job } finally { this.running = null }
  }

  async status(): Promise<CleanupStatus> {
    const plan = await this.scan()
    const items = [...plan.ready, ...plan.waiting.sort((a, b) => a.readyAt - b.readyAt)].filter((i) => i.kind !== 'thumb').slice(0, 200)
    return {
      auto: this.settings().auto, lastRunAt: this.state.lastRunAt, lastRemoved: this.state.lastRemoved,
      ready: summarize(plan.ready), waiting: summarize(plan.waiting),
      nextReadyAt: plan.waiting.length ? Math.min(...plan.waiting.map((w) => w.readyAt)) : null,
      items: items.map((i) => ({ kind: i.kind, label: i.label, bytes: i.bytes, readyAt: i.readyAt })),
      usage: this.lastUsage ?? undefined
    }
  }

  /** Once a day while LeurCast runs (the first check 10 minutes after it starts), when automatic cleanup is on. */
  start(): void {
    const tick = (): void => {
      if (!this.settings().auto) return
      const last = this.state.lastRunAt
      if (last !== null && last <= this.now() && this.now() - last < 23 * 60 * 60 * 1000) return
      void this.run().catch((e: Error) => log('warn', `Storage cleanup failed: ${e.message}`))
    }
    void this.load().then(() => { setTimeout(tick, 10 * 60 * 1000).unref?.() })
    this.timer = setInterval(tick, 60 * 60 * 1000)
    this.timer.unref?.()
  }
  dispose(): void { if (this.timer) clearInterval(this.timer) }
}
