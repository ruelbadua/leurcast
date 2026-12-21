import { app, ipcMain, shell } from 'electron'
import { promises as fs } from 'fs'
import { join } from 'path'
import type { AppInfo, StorageUse } from '@shared/appInfo'
import { contactUrl } from '@shared/contact'
import { logFile } from './log'

declare const __LEURCAST_BUILD__: { commit: string; date: string } | undefined

/** Total size of a folder (and everything in it). A missing folder is 0. */
export async function folderSize(dir: string): Promise<number> {
  let total = 0
  let entries: import('fs').Dirent[]
  try { entries = await fs.readdir(dir, { withFileTypes: true }) } catch { return 0 }
  for (const e of entries) {
    const p = join(dir, e.name)
    try {
      if (e.isDirectory()) total += await folderSize(p)
      else if (e.isFile()) total += (await fs.stat(p)).size
    } catch { /* gone meanwhile */ }
  }
  return total
}

export function appInfo(): AppInfo {
  const build = typeof __LEURCAST_BUILD__ !== 'undefined' ? __LEURCAST_BUILD__ : { commit: '', date: '' }
  return {
    version: app.getVersion(), build, electron: process.versions.electron ?? '', chrome: process.versions.chrome ?? '', node: process.versions.node,
    platform: process.platform, arch: process.arch, dataFolder: app.getPath('userData')
  }
}

/** How much of the disk LeurCast uses: the library (database), the media, the logs, and everything else in its folder. */
export async function storageUse(): Promise<StorageUse> {
  const root = app.getPath('userData')
  const total = await folderSize(root)
  let library = 0
  for (const f of ['library.db', 'library.db-wal', 'library.db-shm']) { try { library += (await fs.stat(join(root, f))).size } catch { /* none */ } }
  const media = await folderSize(join(root, 'media'))
  const logs = await folderSize(join(root, 'logs'))
  return { library, media, logs, other: Math.max(0, total - library - media - logs), total }
}

/** Settings > Application: version and build, storage used, the log, the data folder, and the project's page. */
export function registerAppInfo(isOperator: (e: Electron.IpcMainInvokeEvent) => boolean): void {
  const guard = (e: Electron.IpcMainInvokeEvent) => { if (!isOperator(e)) throw new Error('Not permitted') }
  ipcMain.handle('app:info', () => appInfo())
  ipcMain.handle('app:storage', (e) => { guard(e); return storageUse() })
  ipcMain.handle('app:openLog', async (e) => { guard(e); const r = await shell.openPath(logFile()); if (r) throw new Error(r) })
  ipcMain.handle('app:openDataFolder', async (e) => { guard(e); const r = await shell.openPath(app.getPath('userData')); if (r) throw new Error(r) })
  // Only the project's own GitHub pages (the repository set for updates): nothing else can be opened from here.
  ipcMain.handle('app:openProject', async (e, repo: unknown, page: unknown) => {
    guard(e)
    if (typeof repo !== 'string' || !/^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}$/.test(repo)) throw new Error('No project page is set.')
    const path = page === 'issues' ? '/issues/new' : page === 'releases' ? '/releases' : ''
    await shell.openExternal(`https://github.com/${repo}${path}`)
  })
  // Round 48: ordering a licence and supporting the project. Main builds the link (the developer's address, leurcast.badua.uk or ruel.badua.uk), so nothing else can be opened here.
  ipcMain.handle('app:contact', async (e, req: unknown) => {
    guard(e)
    const url = contactUrl(req)
    if (!url) throw new Error('Not permitted')
    await shell.openExternal(url)
  })
}
