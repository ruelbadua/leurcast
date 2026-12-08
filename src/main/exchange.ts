import { dialog, type BrowserWindow } from 'electron'
import { promises as fs } from 'fs'
import { join } from 'path'
import type { SqlDb } from './migrate'
import { collectBackup, previewBackup, restoreBackup, writeBackupFile } from './backup'
import { assetPath, type MediaDirs } from './mediaFiles'
import { listAssets } from './mediaRepo'
import { MOTION_LOOPS, motionSvg } from '@shared/motionLoops'
import { safeFileName } from '@shared/nativeFormat'
import { extOf } from '@shared/media'
import type { MediaType, TransferOutcome } from '@shared/types'

/**
 * Round 43, Settings > Backup & import: export and import of presentations (with the pictures they use), presentations as PDF,
 * the media library by kind, and the built-in motion designs as moving SVG pictures. Every file goes where the operator chooses;
 * nothing is ever overwritten (a number is added to the name instead).
 */

async function freePath(dir: string, base: string, ext: string): Promise<string> {
  for (let i = 1; ; i++) {
    const p = join(dir, i === 1 ? `${base}${ext}` : `${base} (${i})${ext}`)
    try { await fs.access(p) } catch { return p }
  }
}

const today = (): string => new Date().toISOString().slice(0, 10)

/** Every presentation and template, plus the pictures and videos they use, in one file another CueDeck can import. */
export async function exportPresentations(db: SqlDb, dirs: MediaDirs, win: BrowserWindow): Promise<TransferOutcome | null> {
  const r = await dialog.showSaveDialog(win, {
    title: 'Export presentations', defaultPath: `CueDeck presentations ${today()}.shepbackup`,
    filters: [{ name: 'CueDeck presentations', extensions: ['shepbackup'] }]
  })
  if (r.canceled || !r.filePath) return null
  const c = await collectBackup(db, dirs, ['presentations'], new Date(), undefined, { usedFiles: true })
  if (c.manifest.presentations.length === 0) throw new Error('There are no presentations to export.')
  await writeBackupFile(r.filePath, c, dirs)
  return { count: c.manifest.presentations.length, location: r.filePath }
}

/** Brings in the presentations from an export or a full backup. What is already here is never replaced or doubled. */
export async function importPresentations(db: SqlDb, dirs: MediaDirs, win: BrowserWindow): Promise<{ added: number; existing: number; media: number; warnings: string[] } | null> {
  const r = await dialog.showOpenDialog(win, { title: 'Import presentations', properties: ['openFile'], filters: [{ name: 'CueDeck presentations or backup', extensions: ['shepbackup'] }] })
  if (r.canceled || r.filePaths.length === 0) return null
  const p = await previewBackup(r.filePaths[0])
  if (!p.presentations) throw new Error('This file has no presentations in it.')
  const res = await restoreBackup(db, dirs, r.filePaths[0], ['presentations'])
  return { added: res.presentations.added, existing: res.presentations.existing, media: res.media.added, warnings: res.warnings }
}

/**
 * Saves what the operator window has laid out for printing (the slides of one presentation, one per page) as a PDF.
 * The page size comes from the slides' own CSS (@page), so the PDF has the shape of the screen.
 */
export async function printSlidesPdf(win: BrowserWindow, title: string): Promise<TransferOutcome | null> {
  const r = await dialog.showSaveDialog(win, { title: 'Save as PDF', defaultPath: `${safeFileName(title || 'Presentation')}.pdf`, filters: [{ name: 'PDF', extensions: ['pdf'] }] })
  if (r.canceled || !r.filePath) return null
  const pdf = await win.webContents.printToPDF({ printBackground: true, preferCSSPageSize: true, margins: { top: 0, bottom: 0, left: 0, right: 0 } })
  await fs.writeFile(r.filePath, pdf)
  return { count: 1, location: r.filePath }
}

/** Copies media files of the chosen kinds out of the library into a folder, under their library names. */
export async function exportMediaFiles(db: SqlDb, dirs: MediaDirs, win: BrowserWindow, types: MediaType[]): Promise<TransferOutcome | null> {
  const assets = listAssets(db, { query: '', type: null, category: null, trashed: false }).filter((a) => types.includes(a.type))
  if (assets.length === 0) throw new Error('There are no files of that kind in the media library.')
  const d = await dialog.showOpenDialog(win, { title: 'Choose a folder for the media files', properties: ['openDirectory', 'createDirectory'] })
  if (d.canceled || d.filePaths.length === 0) return null
  let count = 0
  let missing = 0
  for (const a of assets) {
    const ext = `.${extOf(a.fileName)}`
    const base = safeFileName(a.name.replace(new RegExp(`\\${ext}$`, 'i'), '')) || `media ${a.id}`
    try { await fs.copyFile(assetPath(dirs, a.fileName), await freePath(d.filePaths[0], base, ext)); count++ } catch { missing++ }
  }
  return { count, location: d.filePaths[0], ...(missing ? { skipped: missing } : {}) }
}

/** The built-in motion designs as moving SVG pictures (all of them, or the ones named). */
export async function exportMotionSvgs(win: BrowserWindow, ids: string[] | 'all', w: number, h: number): Promise<TransferOutcome | null> {
  const loops = MOTION_LOOPS.filter((m) => ids === 'all' || ids.includes(m.id))
  if (loops.length === 0) throw new Error('Choose a motion design to export.')
  if (loops.length === 1) {
    const r = await dialog.showSaveDialog(win, { title: 'Export motion design', defaultPath: `${safeFileName(loops[0].name)}.svg`, filters: [{ name: 'SVG picture', extensions: ['svg'] }] })
    if (r.canceled || !r.filePath) return null
    await fs.writeFile(r.filePath, motionSvg(loops[0].id, w, h), 'utf8')
    return { count: 1, location: r.filePath }
  }
  const d = await dialog.showOpenDialog(win, { title: 'Choose a folder for the motion designs', properties: ['openDirectory', 'createDirectory'] })
  if (d.canceled || d.filePaths.length === 0) return null
  for (const m of loops) await fs.writeFile(await freePath(d.filePaths[0], safeFileName(m.name), '.svg'), motionSvg(m.id, w, h), 'utf8')
  return { count: loops.length, location: d.filePaths[0] }
}
