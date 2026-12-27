/**
 * Round 69: automatic backups. Every day or week (while LeurCast runs, and at the next start when it was closed) a backup
 * file is written to the backups folder; only the newest few made this way are kept. Rules: src/shared/autoBackup.ts.
 */
import { promises as fs } from 'node:fs'
import { isAbsolute, join } from 'node:path'
import type { SqlDb } from './migrate'
import type { MediaDirs } from './mediaFiles'
import { collectBackup, writeBackupFile } from './backup'
import { log } from './log'
import {
  autoBackupModules, autoBackupName, backupDue, intervalMs, isAutoBackupName, toPrune, AUTO_BACKUP_RE,
  type AutoBackupFile, type AutoBackupSettings, type AutoBackupStatus
} from '@shared/autoBackup'

interface State { lastAt: number | null; lastTryAt: number | null; lastError: string | null; folder?: string } // folder: where to look when the library is damaged (libraryStart.ts)

export class AutoBackup {
  private state: State = { lastAt: null, lastTryAt: null, lastError: null }
  private loaded = false
  private timer: NodeJS.Timeout | null = null
  private job: Promise<AutoBackupFile | null> | null = null

  constructor(private o: {
    db: SqlDb; dirs: MediaDirs; stateFile: string; defaultFolder: string
    settings: () => AutoBackupSettings; appSettings: () => Record<string, unknown>
    busy?: () => boolean // streaming or recording: a backup with media waits
    onChange?: () => void; now?: () => number
  }) {}

  private now(): number { return this.o.now?.() ?? Date.now() }
  /** The chosen folder when it is a full path, otherwise LeurCast's own Backups folder. */
  folder(): string { const f = this.o.settings().folder; return f && isAbsolute(f) ? f : this.o.defaultFolder }

  private async load(): Promise<void> {
    if (this.loaded) return
    this.loaded = true
    try {
      const s = JSON.parse(await fs.readFile(this.o.stateFile, 'utf8')) as Partial<State>
      const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
      this.state = { lastAt: num(s.lastAt), lastTryAt: num(s.lastTryAt), lastError: typeof s.lastError === 'string' ? s.lastError.slice(0, 300) : null }
    } catch { /* first run */ }
  }
  private async save(): Promise<void> {
    const tmp = `${this.o.stateFile}.tmp`
    await fs.writeFile(tmp, JSON.stringify(this.state))
    await fs.rename(tmp, this.o.stateFile)
  }

  async list(): Promise<AutoBackupFile[]> {
    const dir = this.folder()
    const names = (await fs.readdir(dir).catch(() => [] as string[])).filter(isAutoBackupName).sort().reverse()
    const out: AutoBackupFile[] = []
    for (const n of names) {
      const st = await fs.stat(join(dir, n)).catch(() => null)
      const m = AUTO_BACKUP_RE.exec(n)!
      if (st) out.push({ name: n, bytes: st.size, at: new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]).getTime() })
    }
    return out
  }

  /** The full path of one automatic backup in the folder, only by its exact name (for Restore). */
  async pathOf(name: string): Promise<string> {
    if (typeof name !== 'string' || !isAutoBackupName(name)) throw new Error('That is not an automatic backup.')
    const p = join(this.folder(), name)
    await fs.access(p)
    return p
  }

  async status(): Promise<AutoBackupStatus> {
    await this.load()
    const s = this.o.settings()
    return {
      folder: this.folder(), lastAt: this.state.lastAt, lastError: this.state.lastError, running: !!this.job,
      nextAt: s.enabled ? (this.state.lastAt === null ? this.now() : this.state.lastAt + intervalMs(s)) : null,
      files: await this.list()
    }
  }

  /** Writes one backup now (also when automatic backups are off: "Back up now"). */
  async runNow(): Promise<AutoBackupFile | null> {
    if (this.job) return this.job
    this.job = (async () => {
      await this.load()
      const s = this.o.settings()
      const dir = this.folder()
      this.state.lastTryAt = this.now()
      this.o.onChange?.()
      try {
        await fs.mkdir(dir, { recursive: true })
        let name = autoBackupName(new Date(this.now()))
        const existing = await fs.readdir(dir).catch(() => [] as string[])
        if (existing.includes(name)) name = autoBackupName(new Date(this.now() + 60_000)) // two in the same minute
        const c = await collectBackup(this.o.db, this.o.dirs, autoBackupModules(s), new Date(this.now()), this.o.appSettings(), { listMedia: true })
        const part = join(dir, `.${name}.part`)
        const bytes = await writeBackupFile(part, c, this.o.dirs)
        await fs.rename(part, join(dir, name))
        this.state.lastAt = this.now()
        this.state.lastError = null
        this.state.folder = dir
        for (const old of toPrune(await fs.readdir(dir), s.keep)) await fs.rm(join(dir, old), { force: true }).catch(() => undefined)
        log('info', `Automatic backup saved: ${name} (${Math.round(bytes / 1024)} KB)`)
        return { name, bytes, at: this.state.lastAt }
      } catch (e) {
        this.state.lastError = `The automatic backup could not be saved: ${(e as Error).message}`
        log('warn', this.state.lastError)
        for (const n of await fs.readdir(dir).catch(() => [] as string[])) if (/\.part(\.partial)?$/.test(n) && n.startsWith('.LeurCast auto backup')) await fs.rm(join(dir, n), { force: true }).catch(() => undefined)
        throw new Error(this.state.lastError)
      } finally {
        await this.save().catch(() => undefined)
      }
    })()
    try { return await this.job } finally { this.job = null; this.o.onChange?.() }
  }

  private tick = (): void => {
    const s = this.o.settings()
    if (!backupDue(s, this.state.lastAt, this.state.lastTryAt, this.now())) return
    if (s.media && this.o.busy?.()) return // a large backup waits until the stream or recording ends
    void this.runNow().catch(() => undefined)
  }

  /** The first check 3 minutes after LeurCast starts, then every 15 minutes. */
  start(): void {
    void this.load().then(() => { setTimeout(this.tick, 3 * 60 * 1000).unref?.() })
    this.timer = setInterval(this.tick, 15 * 60 * 1000)
    this.timer.unref?.()
  }
  dispose(): void { if (this.timer) clearInterval(this.timer) }
}
