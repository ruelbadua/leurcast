import { localDay } from '@shared/ccli'
import { dialog, type BrowserWindow } from 'electron'
import { promises as fs } from 'fs'
import { join } from 'path'
import type { SqlDb } from './migrate'
import { collectBackup, previewBackup, readBackupIndex, restoreBackup, writeBackupFile } from './backup'
import { LOCATE_HINT } from '@shared/backup'
import { assetPath, type MediaDirs } from './mediaFiles'
import { listAssets } from './mediaRepo'
import { MOTION_LOOPS, motionSvg } from '@shared/motionLoops'
import { safeFileName } from '@shared/nativeFormat'
import { extOf } from '@shared/media'
import type { MediaType, PlaylistPackagePreview, TransferOutcome } from '@shared/types'
import { tmpdir } from 'os'
import { getAsset } from './mediaRepo'
import { importFiles, type Converter } from './mediaFiles'
import { isCustomDesign, type CustomCountdownDesign } from '@shared/countdownCustom'
import { isBuiltinMotion, isStandardFont, isVideoLoopName, designFontFamilies, CD_FILE_EXT, CD_FILE_MAX_BYTES, CD_FILE_MAX_PICTURE, CD_FONT_MAX_TOTAL, CD_PACK_MAX_BYTES, CD_PACK_MAX_ITEMS, CD_PACK_MAX_MEDIA, motionNeeds, MOTION_FILE_SLOT, packDesign, packDesigns, unpackFile, type CdFileExtras, type CdFileFont, type CdFilePicture } from '@shared/countdownExchange'
import type { FontLibrary } from './fontLibrary'
import type { MediaAsset, MediaImportResult } from '@shared/types'
/** Loop files that can travel inside a countdown design file: moving pictures and (Round 63) videos. */
const LOOP_EXTENSIONS: readonly string[] = [...MOTION_EXTENSIONS, 'mp4', 'm4v', 'webm']
import { importMotionFiles } from './mediaFiles'
import { MOTION_EXTENSIONS } from '@shared/media'
import type { MotionDesign } from '@shared/motionDesigns'
import { ShrinkCancelled, shrinkFile, shrunkExt, type ShrinkKind } from './shrinkMedia'

/** Round 66: the smaller copy being made now, so Cancel on the progress card can stop it. */
let running: AbortController | null = null
export function cancelShrink(): boolean { if (!running) return false; running.abort(); return true }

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

const today = (): string => localDay(new Date())

/** Every presentation and template, plus the pictures and videos they use, in one file another LeurCast can import. */
export async function exportPresentations(db: SqlDb, dirs: MediaDirs, win: BrowserWindow): Promise<TransferOutcome | null> {
  const r = await dialog.showSaveDialog(win, {
    title: 'Export presentations', defaultPath: `LeurCast presentations ${today()}.shepbackup`,
    filters: [{ name: 'LeurCast presentations', extensions: ['shepbackup'] }]
  })
  if (r.canceled || !r.filePath) return null
  const c = await collectBackup(db, dirs, ['presentations'], new Date(), undefined, { usedFiles: true })
  if (c.manifest.presentations.length === 0) throw new Error('There are no presentations to export.')
  await writeBackupFile(r.filePath, c, dirs)
  return { count: c.manifest.presentations.length, location: r.filePath }
}

/** Round 180: some of the operator's own designs (they are templates), with the pictures, videos and loops they use, in one file. */
export async function exportDesigns(db: SqlDb, dirs: MediaDirs, win: BrowserWindow, ids: number[], name: string): Promise<TransferOutcome | null> {
  const r = await dialog.showSaveDialog(win, { title: 'Save as a file to share', defaultPath: `${safeFileName(name)}.shepbackup`, filters: [{ name: 'LeurCast slide designs', extensions: ['shepbackup'] }] })
  if (r.canceled || !r.filePath) return null
  const c = await collectBackup(db, dirs, ['presentations'], new Date(), undefined, { usedFiles: true, presentationIds: ids })
  if (c.manifest.presentations.length === 0) throw new Error('That design no longer exists.')
  await writeBackupFile(r.filePath, c, dirs)
  return { count: c.manifest.presentations.length, location: r.filePath }
}

/** Brings in the presentations from an export or a full backup. What is already here is never replaced or doubled. */
export async function importPresentations(db: SqlDb, dirs: MediaDirs, win: BrowserWindow): Promise<{ added: number; existing: number; media: number; warnings: string[] } | null> {
  const r = await dialog.showOpenDialog(win, { title: 'Import presentations', properties: ['openFile'], filters: [{ name: 'LeurCast presentations or backup', extensions: ['shepbackup'] }] })
  if (r.canceled || r.filePaths.length === 0) return null
  const p = await previewBackup(r.filePaths[0])
  if (!p.presentations) throw new Error('This file has no presentations in it.')
  const res = await restoreBackup(db, dirs, r.filePaths[0], ['presentations'])
  return { added: res.presentations.added, existing: res.presentations.existing, media: res.media.added, warnings: res.warnings }
}

/**
 * Round 112: one playlist in one file: its items in order with their groups and settings, the songs and presentations it uses,
 * its sermon notes, and the pictures, videos, motion loops and audio files it plays (each file once). Same container as the
 * presentation export, so the backup reader checks it the same way.
 */
export async function exportPlaylistPackage(db: SqlDb, dirs: MediaDirs, win: BrowserWindow, id: number): Promise<(TransferOutcome & { media: number; missing: number }) | null> {
  const name = String((db.prepare('SELECT name FROM playlists WHERE id = ?').get(id) as { name: string } | undefined)?.name ?? '')
  if (!name) throw new Error('That playlist no longer exists.')
  const r = await dialog.showSaveDialog(win, {
    title: 'Export playlist', defaultPath: `${safeFileName(name)}.playlist.shepbackup`,
    filters: [{ name: 'LeurCast playlist', extensions: ['shepbackup'] }]
  })
  if (r.canceled || !r.filePath) return null
  const c = await collectBackup(db, dirs, ['playlists'], new Date(), undefined, { usedFiles: true, playlistIds: [id] })
  const pl = c.manifest.playlists[0]
  if (!pl) throw new Error('That playlist no longer exists.')
  await writeBackupFile(r.filePath, c, dirs)
  return { count: pl.items.length, location: r.filePath, media: c.manifest.media.filter((m) => m.hasFile).length, missing: c.manifest.media.filter((m) => !m.hasFile).length }
}

/** Round 112: what a playlist export holds, for the preview before it is brought in. */
export async function previewPlaylistPackage(path: string): Promise<PlaylistPackagePreview> {
  const { manifest: m } = await readBackupIndex(path)
  if (m.playlists.length === 0) throw new Error('This file has no playlists in it.')
  return {
    kind: 'package', names: m.playlists.map((p) => p.meta.name), items: m.playlists.reduce((n, p) => n + p.items.length, 0), songs: m.songs.length, presentations: m.presentations.length,
    mediaWithFiles: m.media.filter((x) => x.hasFile).length, mediaMissing: m.media.filter((x) => !x.hasFile).length, bytes: m.media.filter((x) => x.hasFile).reduce((n, x) => n + x.sizeBytes, 0)
  }
}

/** Round 112: brings in the playlists from a playlist export (or a backup) as new playlists; nothing here is replaced. */
export async function importPlaylistPackage(db: SqlDb, dirs: MediaDirs, path: string): Promise<{ playlistIds: number[]; songs: number; presentations: number; media: number; missing: number; warnings: string[] }> {
  const p = await previewBackup(path)
  if (!p.playlists) throw new Error('This file has no playlists in it.')
  const res = await restoreBackup(db, dirs, path, ['playlists'], { asNew: true, placeholders: true })
  return { playlistIds: res.playlistIds ?? [], songs: res.songs.added, presentations: res.presentations.added, media: res.media.added, missing: res.media.missing, warnings: res.warnings.filter((w) => !w.endsWith(LOCATE_HINT)) }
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

/** What one design needs in its file, and why something was left out. `budget` is shared by the designs of one pack. */
interface Budget { media: number; fonts: Set<string>; shrink?: Shrinker }
/**
 * Round 64: makes a smaller copy of a picture or loop that is too large to travel, after asking once per export. Returns null when
 * the operator said no (or ffmpeg is not there), so the file goes without it as before.
 */
export type Shrinker = (path: string, label: string, kind: ShrinkKind, size: number, limit: number) => Promise<Buffer | null>

/** The Shrinker for an export from the operator window: asks once, then shrinks every file that needs it. */
export function askingShrinker(win: BrowserWindow, ffmpeg: string | null): Shrinker | undefined {
  if (!ffmpeg) return undefined
  let answer: Promise<boolean> | null = null
  return async (path, label, kind, size, limit) => {
    answer ??= dialog.showMessageBox(win, {
      type: 'question', buttons: ['Make a smaller copy', 'Leave it out'], defaultId: 0, cancelId: 1, title: 'Too large to travel',
      message: `The ${label} is ${Math.round(size / 1024 / 1024)} MB; up to ${Math.round(limit / 1024 / 1024)} MB can go in a countdown design file.`,
      detail: kind === 'video' ? 'LeurCast can put a smaller copy in the file instead (MP4, up to 1920 wide, no sound). The original stays as it is. This can take a minute.'
        : 'LeurCast can put a smaller copy in the file instead (JPEG, up to 3840 wide). The original stays as it is.'
    }).then((r) => r.response === 0)
    if (!(await answer)) return null
    // Round 65: the operator window shows a progress bar while the copy is made (at most about five updates a second).
    const send = (p: { label: string; attempt: number; percent: number; done: boolean }): void => { if (!win.isDestroyed()) win.webContents.send('export:shrinkProgress', p) }
    let lastAt = 0
    const ac = new AbortController()
    running = ac
    try {
      return await shrinkFile(ffmpeg, path, kind, limit, tmpdir(), undefined, ({ attempt, fraction }) => {
        const now = Date.now()
        if (fraction > 0 && fraction < 1 && now - lastAt < 200) return
        lastAt = now
        send({ label, attempt, percent: Math.round(fraction * 100), done: false })
      }, ac.signal)
    } catch (e) {
      // Round 66: cancelled: this file goes without its background, and the rest of this export makes no more smaller copies.
      if (e instanceof ShrinkCancelled) answer = Promise.resolve(false)
      throw e
    } finally {
      if (running === ac) running = null
      send({ label, attempt: 0, percent: 100, done: true })
    }
  }
}
async function designExtras(db: SqlDb, dirs: MediaDirs, d: CustomCountdownDesign, motionDesigns: readonly MotionDesign[], fonts: FontLibrary | undefined, budget: Budget): Promise<{ extras: CdFileExtras; notes: string[] }> {
  const notes: string[] = []
  const extras: CdFileExtras = {}
  const take = async (fileName: string, label: string, kind: ShrinkKind): Promise<{ base64: string; ext: string }> => {
    const path = assetPath(dirs, fileName)
    const st = await fs.stat(path)
    const limit = Math.min(CD_FILE_MAX_PICTURE, budget.media)
    if (st.size > limit) {
      // Round 64: offer a smaller copy before leaving it out.
      const small = budget.shrink ? await budget.shrink(path, label, kind, st.size, limit).catch((e: Error) => {
        throw new Error(e instanceof ShrinkCancelled ? `The smaller copy of the ${label} was cancelled` : `The ${label} could not be made smaller (${e.message})`)
      }) : null
      if (small) { budget.media -= small.length; return { base64: small.toString('base64'), ext: shrunkExt(kind) } }
      if (st.size > CD_FILE_MAX_PICTURE) throw new Error(`The ${label} is larger than ${CD_FILE_MAX_PICTURE / 1024 / 1024} MB`)
      throw new Error(`The ${label} did not fit in the file with the other designs`)
    }
    budget.media -= st.size
    return { base64: (await fs.readFile(path)).toString('base64'), ext: extOf(fileName) }
  }
  if (d.background.kind === 'image' && d.background.assetId !== null) {
    const a = getAsset(db, d.background.assetId)
    try {
      if (!a) throw new Error('The background picture is no longer in the media library')
      const t = await take(a.fileName, 'background', isVideoLoopName(a.fileName) || a.type === 'video' ? 'video' : 'picture')
      extras.picture = { name: `${safeFileName(a.name.replace(/\.[^.]+$/, '')) || 'background'}.${t.ext}`, base64: t.base64 }
    } catch (e) { notes.push(`${(e as Error).message}, so it was left out (the other computer gets a gradient).`) }
  }
  // Round 62: an own motion design travels as its recipe, and an imported loop as its file. Round 63: a video loop too.
  if (d.background.kind === 'motion' && !isBuiltinMotion(d.background.motion)) {
    const need = motionNeeds(d.background.motion, motionDesigns)
    if (need.design) extras.motionDesign = need.design
    let why = need.missing ? 'The motion background could not be found on this computer' : ''
    if (need.assetId !== null) {
      const a = getAsset(db, need.assetId)
      try {
        if (!a) throw new Error('The motion background could not be found on this computer')
        const ext = extOf(a.fileName)
        if (!LOOP_EXTENSIONS.includes(ext)) throw new Error('The motion background is not a loop file that can travel')
        const t = await take(a.fileName, 'motion loop', ['mp4', 'm4v', 'webm'].includes(ext) ? 'video' : 'picture')
        extras.motionFile = { name: `${safeFileName(a.name.replace(/\.[^.]+$/, '')) || 'motion loop'}.${t.ext}`, base64: t.base64 }
      } catch (e) { delete extras.motionDesign; why = (e as Error).message }
    }
    if (why) notes.push(`${why}, so the other computer gets a gradient.`)
  }
  // Round 63: fonts from LeurCast's font library (Google Fonts, open licences) go inside; fonts installed on this computer do not.
  const installedOnly: string[] = []
  const carried: CdFileFont[] = []
  let size = 0
  for (const family of designFontFamilies(d)) {
    const faces = fonts ? await fonts.faces(family) : []
    if (!faces.length) { if (!isStandardFont(family)) installedOnly.push(family); continue }
    for (const { face, bytes } of faces) {
      const key = `${face.family.toLowerCase()}|${face.weight}|${face.style}|${face.range}`
      if (budget.fonts.has(key) || size + bytes.length > CD_FONT_MAX_TOTAL) continue // already in this pack, or too much
      budget.fonts.add(key); size += bytes.length
      carried.push({ family: face.family, weight: face.weight, style: face.style, range: face.range, base64: bytes.toString('base64') })
    }
  }
  if (carried.length) extras.fonts = carried
  if (installedOnly.length) {
    const many = installedOnly.length > 1
    notes.push(`The font${many ? 's' : ''} ${installedOnly.map((f) => `“${f}”`).join(', ')} ${many ? 'are' : 'is'} not in the file: only fonts LeurCast added from Google Fonts, and font files added in LeurCast with the tick that their licence allows sharing, travel, because a font installed on a computer may not be licensed for sharing. Install ${many ? 'them' : 'it'} on the other computer too.`)
  }
  return { extras, notes }
}

/**
 * Round 61: saves one countdown design as a file another LeurCast can import, with its background picture or video inside.
 * Returns where it went, and a note when something could not come along.
 */
export async function exportCountdownDesign(db: SqlDb, dirs: MediaDirs, win: BrowserWindow, design: unknown, motionDesigns: readonly MotionDesign[] = [], fonts?: FontLibrary, shrink?: Shrinker): Promise<(TransferOutcome & { note?: string }) | null> {
  if (!isCustomDesign(design)) throw new Error('This design cannot be exported (it did not pass the checks).')
  const d = design as CustomCountdownDesign
  const { extras, notes } = await designExtras(db, dirs, d, motionDesigns, fonts, { media: CD_FILE_MAX_PICTURE, fonts: new Set(), shrink })
  const r = await dialog.showSaveDialog(win, { title: 'Export countdown design', defaultPath: `${safeFileName(d.name) || 'Countdown'}.${CD_FILE_EXT}`, filters: [{ name: 'LeurCast countdown design', extensions: [CD_FILE_EXT] }] })
  if (r.canceled || !r.filePath) return null
  await fs.writeFile(r.filePath, packDesign(d, extras), 'utf8')
  return { count: 1, location: r.filePath, ...(notes.length ? { note: notes.join(' ') } : {}) }
}

/** Round 63: several designs in one file (a pack), each with what it needs; a font or file two designs share goes in once. */
export async function packCountdownDesigns(db: SqlDb, dirs: MediaDirs, designs: readonly unknown[], motionDesigns: readonly MotionDesign[] = [], fonts?: FontLibrary, shrink?: Shrinker): Promise<{ text: string; count: number; notes: string[] }> {
  const ok = designs.filter(isCustomDesign) as CustomCountdownDesign[]
  if (!ok.length) throw new Error('Pick at least one design to export.')
  if (ok.length > CD_PACK_MAX_ITEMS) throw new Error(`Up to ${CD_PACK_MAX_ITEMS} designs fit in one file.`)
  const budget: Budget = { media: CD_PACK_MAX_MEDIA, fonts: new Set(), shrink }
  const items: { design: CustomCountdownDesign; extras: CdFileExtras }[] = []
  const notes: string[] = []
  for (const d of ok) {
    const r = await designExtras(db, dirs, d, motionDesigns, fonts, budget)
    items.push({ design: d, extras: r.extras })
    for (const n of r.notes) notes.push(`“${d.name}”: ${n}`)
  }
  return { text: packDesigns(items), count: items.length, notes }
}

export async function exportCountdownPack(db: SqlDb, dirs: MediaDirs, win: BrowserWindow, designs: readonly unknown[], motionDesigns: readonly MotionDesign[] = [], fonts?: FontLibrary, shrink?: Shrinker): Promise<(TransferOutcome & { note?: string }) | null> {
  const pack = await packCountdownDesigns(db, dirs, designs, motionDesigns, fonts, shrink)
  const r = await dialog.showSaveDialog(win, { title: `Export ${pack.count} countdown designs`, defaultPath: `Countdown designs.${CD_FILE_EXT}`, filters: [{ name: 'LeurCast countdown designs', extensions: [CD_FILE_EXT] }] })
  if (r.canceled || !r.filePath) return null
  await fs.writeFile(r.filePath, pack.text, 'utf8')
  return { count: pack.count, location: r.filePath, ...(pack.notes.length ? { note: pack.notes.join(' ') } : {}) }
}

/** Reads a design file chosen by the operator; its picture or video goes into the media library. The caller saves the design. */
export interface ImportedCountdown { design: CustomCountdownDesign; notes: string[]; motionDesign: MotionDesign | null }

export async function importCountdownDesign(db: SqlDb, dirs: MediaDirs, win: BrowserWindow, convert?: Converter, fonts?: FontLibrary): Promise<ImportedCountdown[] | null> {
  const r = await dialog.showOpenDialog(win, { title: 'Import countdown designs', properties: ['openFile'], filters: [{ name: 'LeurCast countdown design', extensions: [CD_FILE_EXT, 'json'] }] })
  if (r.canceled || r.filePaths.length === 0) return null
  return readCountdownFile(db, dirs, r.filePaths[0], convert, fonts)
}

/** One design (the first, for a pack): kept for callers that read a single design. */
export async function readCountdownDesignFile(db: SqlDb, dirs: MediaDirs, path: string, convert?: Converter, fonts?: FontLibrary): Promise<ImportedCountdown> {
  return (await readCountdownFile(db, dirs, path, convert, fonts))[0]
}

/** Puts a file carried inside a design file into the media library (checked by its contents, like any import); returns its asset. */
async function addCarried(db: SqlDb, part: CdFilePicture, how: (tmp: string) => Promise<MediaImportResult>, what: string): Promise<MediaAsset> {
  const tmp = join(tmpdir(), `leurcast-cd-${process.pid}-${Date.now()}-${part.name}`)
  try {
    await fs.writeFile(tmp, Buffer.from(part.base64, 'base64'))
    const res = await how(tmp)
    const asset = res.added[0] ?? (res.duplicates[0] ? listAssets(db, { query: '', type: null, category: null, trashed: false }).find((a) => a.name === res.duplicates[0].existing) : undefined)
    if (!asset) throw new Error(res.errors[0] ?? `the ${what} could not be added`)
    return asset
  } catch (e) {
    throw new Error((e as Error).message.replace(/^[^:]*leurcast-cd-[^:]*: /, ''))
  } finally { await fs.rm(tmp, { force: true }) }
}

/**
 * Reads a design file or a pack. Pictures and loops go into the media library; an own motion design is returned for the caller to
 * add (with the loop's new id as its base); fonts carried in the file go into the font library, and a font that is still missing is
 * looked for on Google Fonts. The caller saves the designs.
 */
export async function readCountdownFile(db: SqlDb, dirs: MediaDirs, path: string, convert?: Converter, fonts?: FontLibrary): Promise<ImportedCountdown[]> {
  const st = await fs.stat(path)
  if (st.size > CD_PACK_MAX_BYTES) throw new Error('This file is too large to be a LeurCast countdown design.')
  const all = unpackFile(await fs.readFile(path, 'utf8'))
  if (all.length === 1 && st.size > CD_FILE_MAX_BYTES) throw new Error('This file is too large to be a LeurCast countdown design.')
  const out: ImportedCountdown[] = []
  for (const { design, picture, notes, motionDesign, motionFile, fonts: faces } of all) {
    let md = motionDesign
    if (motionFile) {
      try {
        const asset = await addCarried(db, motionFile, (tmp) => isVideoLoopName(motionFile.name) ? importFiles(db, dirs, [tmp], convert) : importMotionFiles(db, dirs, [tmp], MOTION_EXTENSIONS), 'loop')
        if (isVideoLoopName(motionFile.name) && asset.type !== 'video') throw new Error('it is not a video')
        const id = `a-${asset.id}`
        if (md && md.base === MOTION_FILE_SLOT) md = { ...md, base: id }
        if (design.background.motion === MOTION_FILE_SLOT) design.background.motion = id
      } catch (e) {
        notes.push(`The motion background could not be added (${(e as Error).message}), so the design uses a colour gradient instead.`)
        design.background = { ...design.background, kind: 'gradient', motion: null }
        md = null
      }
    }
    if (picture) {
      try {
        const asset = await addCarried(db, picture, (tmp) => importFiles(db, dirs, [tmp], convert), 'picture')
        design.background.assetId = asset.id
        design.background.assetKind = asset.type === 'video' ? 'video' : 'image'
      } catch (e) {
        notes.push(`The background picture could not be added (${(e as Error).message}), so the design uses a colour gradient instead.`)
        design.background = { ...design.background, kind: 'gradient', assetId: null }
        delete design.background.assetKind
      }
    }
    // Round 63: fonts. Those in the file are added; any other font the design uses that this computer does not have is looked for on
    // Google Fonts (as for PowerPoint imports); what is still missing is named, and shows in a standard font until it is installed.
    if (fonts) {
      if (faces.length) await fonts.addFaces(faces.map((f) => ({ family: f.family, weight: f.weight, style: f.style, range: f.range, bytes: Buffer.from(f.base64, 'base64') }))).catch(() => [])
      const r = await fonts.ensure(designFontFamilies(design).filter((f) => !isStandardFont(f))).catch(() => ({ added: [], missing: [] as string[] }))
      if (r.missing.length) {
        const many = r.missing.length > 1
        notes.push(`The font${many ? 's' : ''} ${r.missing.map((f) => `“${f}”`).join(', ')} ${many ? 'are' : 'is'} not on this computer, so ${many ? 'they show' : 'it shows'} in a standard font until ${many ? 'they are' : 'it is'} installed.`)
      }
    }
    out.push({ design, notes, motionDesign: md })
  }
  return out
}
