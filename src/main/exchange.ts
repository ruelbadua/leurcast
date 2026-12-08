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
import { tmpdir } from 'os'
import { getAsset } from './mediaRepo'
import { importFiles, type Converter } from './mediaFiles'
import { isCustomDesign, type CustomCountdownDesign } from '@shared/countdownCustom'
import { isBuiltinMotion, CD_FILE_EXT, CD_FILE_MAX_BYTES, CD_FILE_MAX_PICTURE, motionNeeds, MOTION_FILE_SLOT, packDesign, unpackDesign, type CdFileExtras, type CdFilePicture } from '@shared/countdownExchange'
import { importMotionFiles } from './mediaFiles'
import { MOTION_EXTENSIONS } from '@shared/media'
import type { MotionDesign } from '@shared/motionDesigns'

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

/**
 * Round 61: saves one countdown design as a file another CueDeck can import, with its background picture or video inside.
 * Returns where it went, and a note when the background could not come along.
 */
export async function exportCountdownDesign(db: SqlDb, dirs: MediaDirs, win: BrowserWindow, design: unknown, motionDesigns: readonly MotionDesign[] = []): Promise<(TransferOutcome & { note?: string }) | null> {
  if (!isCustomDesign(design)) throw new Error('This design cannot be exported (it did not pass the checks).')
  const d = design as CustomCountdownDesign
  let picture: CdFilePicture | undefined
  let note: string | undefined
  if (d.background.kind === 'image' && d.background.assetId !== null) {
    const a = getAsset(db, d.background.assetId)
    try {
      if (!a) throw new Error('missing')
      const st = await fs.stat(assetPath(dirs, a.fileName))
      if (st.size > CD_FILE_MAX_PICTURE) note = `The background is larger than ${CD_FILE_MAX_PICTURE / 1024 / 1024} MB, so it was left out (the other computer gets a gradient).`
      else picture = { name: `${safeFileName(a.name.replace(/\.[^.]+$/, '')) || 'background'}.${extOf(a.fileName)}`, base64: (await fs.readFile(assetPath(dirs, a.fileName))).toString('base64') }
    } catch { note = note ?? 'The background picture is no longer in the media library, so it was left out (the other computer gets a gradient).' }
  }
  // Round 62: an own motion design travels as its recipe, and an imported loop (SVG or GIF) as its file.
  const extras: CdFileExtras = picture ? { picture } : {}
  if (d.background.kind === 'motion' && !isBuiltinMotion(d.background.motion)) {
    const need = motionNeeds(d.background.motion, motionDesigns)
    if (need.design) extras.motionDesign = need.design
    if (need.assetId !== null) {
      const a = getAsset(db, need.assetId)
      try {
        if (!a) throw new Error('missing')
        const ext = extOf(a.fileName)
        if (!(MOTION_EXTENSIONS as readonly string[]).includes(ext)) throw new Error('not a loop file')
        const st = await fs.stat(assetPath(dirs, a.fileName))
        if (st.size > CD_FILE_MAX_PICTURE) throw new Error('too large')
        extras.motionFile = { name: `${safeFileName(a.name.replace(/\.[^.]+$/, '')) || 'motion loop'}.${ext}`, base64: (await fs.readFile(assetPath(dirs, a.fileName))).toString('base64') }
      } catch { delete extras.motionDesign }
    }
    if (need.missing || (need.assetId !== null && !extras.motionFile)) note = 'The motion background could not be found on this computer, so the other computer gets a gradient.'
  }
  const r = await dialog.showSaveDialog(win, { title: 'Export countdown design', defaultPath: `${safeFileName(d.name) || 'Countdown'}.${CD_FILE_EXT}`, filters: [{ name: 'CueDeck countdown design', extensions: [CD_FILE_EXT] }] })
  if (r.canceled || !r.filePath) return null
  await fs.writeFile(r.filePath, packDesign(d, extras), 'utf8')
  return { count: 1, location: r.filePath, ...(note ? { note } : {}) }
}

/** Reads a design file chosen by the operator; its picture or video goes into the media library. The caller saves the design. */
export interface ImportedCountdown { design: CustomCountdownDesign; notes: string[]; motionDesign: MotionDesign | null }

export async function importCountdownDesign(db: SqlDb, dirs: MediaDirs, win: BrowserWindow, convert?: Converter): Promise<ImportedCountdown | null> {
  const r = await dialog.showOpenDialog(win, { title: 'Import countdown design', properties: ['openFile'], filters: [{ name: 'CueDeck countdown design', extensions: [CD_FILE_EXT, 'json'] }] })
  if (r.canceled || r.filePaths.length === 0) return null
  return readCountdownDesignFile(db, dirs, r.filePaths[0], convert)
}

/**
 * Reads a design file. A picture goes into the media library; an imported loop too (as a motion loop); an own motion design is
 * returned for the caller to add to the motion designs (with the loop's new id as its base). The caller saves the design.
 */
export async function readCountdownDesignFile(db: SqlDb, dirs: MediaDirs, path: string, convert?: Converter): Promise<ImportedCountdown> {
  const st = await fs.stat(path)
  if (st.size > CD_FILE_MAX_BYTES) throw new Error('This file is too large to be a CueDeck countdown design.')
  const { design, picture, notes, motionDesign, motionFile } = unpackDesign(await fs.readFile(path, 'utf8'))
  let md = motionDesign
  if (motionFile) {
    const tmp = join(tmpdir(), `cuedeck-cd-${process.pid}-${Date.now()}-${motionFile.name}`)
    try {
      await fs.writeFile(tmp, Buffer.from(motionFile.base64, 'base64'))
      const res = await importMotionFiles(db, dirs, [tmp], MOTION_EXTENSIONS)
      const asset = res.added[0] ?? (res.duplicates[0] ? listAssets(db, { query: '', type: null, category: null, trashed: false }).find((a) => a.name === res.duplicates[0].existing) : undefined)
      if (!asset) throw new Error(res.errors[0] ?? 'the loop could not be added')
      const id = `a-${asset.id}`
      if (md && md.base === MOTION_FILE_SLOT) md = { ...md, base: id }
      if (design.background.motion === MOTION_FILE_SLOT) design.background.motion = id
    } catch (e) {
      notes.push(`The motion background could not be added (${(e as Error).message.replace(/^[^:]*cuedeck-cd-[^:]*: /, '')}), so the design uses a colour gradient instead.`)
      design.background = { ...design.background, kind: 'gradient', motion: null }
      md = null
    } finally { await fs.rm(tmp, { force: true }) }
  }
  if (picture) {
    // The picture is checked by its contents like any other import (a file that is not a picture or video is refused).
    const tmp = join(tmpdir(), `cuedeck-cd-${process.pid}-${Date.now()}-${picture.name}`)
    try {
      await fs.writeFile(tmp, Buffer.from(picture.base64, 'base64'))
      const res = await importFiles(db, dirs, [tmp], convert)
      const asset = res.added[0] ?? (res.duplicates[0] ? listAssets(db, { query: '', type: null, category: null, trashed: false }).find((a) => a.name === res.duplicates[0].existing) : undefined)
      if (!asset) throw new Error(res.errors[0] ?? 'the picture could not be added')
      design.background.assetId = asset.id
      design.background.assetKind = asset.type === 'video' ? 'video' : 'image'
    } catch (e) {
      notes.push(`The background picture could not be added (${(e as Error).message.replace(/^[^:]*cuedeck-cd-[^:]*: /, '')}), so the design uses a colour gradient instead.`)
      design.background = { ...design.background, kind: 'gradient', assetId: null }
      delete design.background.assetKind
    } finally { await fs.rm(tmp, { force: true }) }
  }
  return { design, notes, motionDesign: md }
}
