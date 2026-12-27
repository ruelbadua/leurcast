/**
 * Round 69: automatic backups. LeurCast writes a backup file by itself (every day or every week), keeps the newest few and
 * deletes older ones it made. Pure rules here; the timer and the files are in src/main/autoBackup.ts.
 */
import type { BackupModule } from './backup'

export interface AutoBackupSettings {
  enabled: boolean
  every: 'day' | 'week'
  keep: number // how many automatic backups to keep (1–60); older ones made by LeurCast are deleted
  media: boolean // also the media files (much larger files)
  folder: string // '' = the "Backups" folder in LeurCast's own data folder
}
export const DEFAULT_AUTO_BACKUP: AutoBackupSettings = { enabled: true, every: 'day', keep: 10, media: false, folder: '' }
export const AUTO_BACKUP_KEEP = [3, 5, 10, 20, 30] as const

export function isAutoBackupSettings(x: unknown): x is AutoBackupSettings {
  if (typeof x !== 'object' || x === null) return false
  const o = x as Record<string, unknown>
  return typeof o.enabled === 'boolean' && (o.every === 'day' || o.every === 'week') &&
    typeof o.keep === 'number' && Number.isInteger(o.keep) && o.keep >= 1 && o.keep <= 60 && typeof o.media === 'boolean' &&
    typeof o.folder === 'string' && o.folder.length <= 400 && !/[\u0000-\u001f\u007f]/.test(o.folder)
}

/** What goes into an automatic backup: everything, with or without the media files. */
export const autoBackupModules = (s: AutoBackupSettings): BackupModule[] =>
  ['songs', 'presentations', 'themes', 'playlists', 'usage', 'settings', 'bibles', ...(s.media ? (['media'] as const) : [])]

const DAY = 24 * 60 * 60 * 1000, HOUR = 60 * 60 * 1000
export const intervalMs = (s: AutoBackupSettings): number => (s.every === 'week' ? 7 * DAY : DAY)

/** Whether a backup is due now. A failed attempt waits an hour before the next try (not a whole day). */
export function backupDue(s: AutoBackupSettings, lastAt: number | null, lastTryAt: number | null, now: number): boolean {
  if (!s.enabled) return false
  // Round 203: a time in the future (the computer's clock was wrong then) does not count, or no backup would be made until that day.
  if (lastAt !== null && lastAt > now + HOUR) lastAt = null
  if (lastTryAt !== null && lastTryAt > now + HOUR) lastTryAt = null
  if (lastTryAt !== null && now - lastTryAt < 60 * 60 * 1000 && (lastAt === null || lastTryAt > lastAt)) return false
  return lastAt === null || now - lastAt >= intervalMs(s) - 5 * 60 * 1000 // a few minutes early is fine: "every day" stays daily
}

const two = (n: number): string => String(n).padStart(2, '0')
/** "LeurCast auto backup 2026-12-09 0930.shepbackup" (local time): sorts by name in the order they were made. */
export const autoBackupName = (d: Date): string =>
  `LeurCast auto backup ${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}${two(d.getMinutes())}.shepbackup`
export const AUTO_BACKUP_RE = /^LeurCast auto backup (\d{4})-(\d{2})-(\d{2}) (\d{2})(\d{2})\.shepbackup$/
export const isAutoBackupName = (n: string): boolean => AUTO_BACKUP_RE.test(n)

/** The automatic backups to delete so that only the newest `keep` stay. Other files in the folder are never touched. */
export function toPrune(names: string[], keep: number): string[] {
  const ours = names.filter(isAutoBackupName).sort().reverse()
  return ours.slice(Math.max(1, keep))
}

export interface AutoBackupFile { name: string; bytes: number; at: number }
export interface AutoBackupStatus {
  folder: string // where they are written now
  lastAt: number | null // the last successful one
  lastError: string | null
  running: boolean
  nextAt: number | null
  files: AutoBackupFile[] // newest first
}

/**
 * Round 70: folders that a cloud drive keeps in step, offered as one-click backup folders. Only candidates here; the main
 * process keeps those that exist. Each suggestion is a "LeurCast Backups" folder inside the cloud folder (made on the first
 * backup), so the backups never mix with the person's own files.
 */
export interface CloudFolder { label: string; path: string }
export const CLOUD_SUBFOLDER = 'LeurCast Backups'
export function cloudCandidates(platform: string, home: string, env: Record<string, string | undefined>, extra: { dropboxPaths?: string[]; macCloudStorage?: string[] } = {}): CloudFolder[] {
  const win = platform === 'win32'
  const sep = win ? '\\' : '/'
  const j = (...p: string[]): string => p.filter(Boolean).map((s, i) => (i === 0 ? s.replace(/[\\/]+$/, '') : s.replace(/^[\\/]+|[\\/]+$/g, ''))).join(sep)
  const out: CloudFolder[] = []
  const add = (label: string, base: string | undefined): void => {
    if (!base || !base.trim()) return
    if (out.some((o) => o.path.toLowerCase() === base.toLowerCase())) return
    out.push({ label, path: base })
  }
  // OneDrive sets these on Windows (personal and work/school).
  add('OneDrive', env.OneDriveConsumer)
  add('OneDrive (work or school)', env.OneDriveCommercial)
  add('OneDrive', env.OneDrive)
  add('OneDrive', j(home, 'OneDrive'))
  for (const p of extra.dropboxPaths ?? []) add('Dropbox', p)
  add('Dropbox', j(home, 'Dropbox'))
  if (win) {
    // Google Drive for desktop shows a drive letter (G: by default) with "My Drive" in it.
    for (const l of 'GHIJKLMNOPQRSTUVWXYZ') add('Google Drive', `${l}:\\My Drive`)
    add('iCloud Drive', j(home, 'iCloudDrive'))
  }
  add('Google Drive', j(home, 'Google Drive', 'My Drive'))
  add('Google Drive', j(home, 'Google Drive'))
  if (platform === 'darwin') {
    for (const c of extra.macCloudStorage ?? []) {
      const name = c.split('/').pop() ?? c
      if (/^GoogleDrive-/i.test(name)) add('Google Drive', j(c, 'My Drive'))
      else if (/^OneDrive/i.test(name)) add('OneDrive', c)
      else if (/^Dropbox/i.test(name)) add('Dropbox', c)
    }
    add('iCloud Drive', j(home, 'Library', 'Mobile Documents', 'com~apple~CloudDocs'))
  }
  return out
}
/** The Dropbox folders written in Dropbox's own info.json (personal and business). */
export function dropboxFromInfo(text: string): string[] {
  try {
    const o = JSON.parse(text) as Record<string, { path?: unknown } | undefined>
    return Object.values(o).map((v) => v?.path).filter((p): p is string => typeof p === 'string' && p.length > 0)
  } catch { return [] }
}
