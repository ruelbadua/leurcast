import { Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { createHash } from 'crypto'
import { createReadStream, createWriteStream, promises as fs } from 'fs'
import { basename, extname, join } from 'path'
import type { SqlDb } from './migrate'
import { extOf, MAX_MEDIA_BYTES, MEDIA_EXTENSIONS, needsConversion, sniff } from '@shared/media'
import { findBySha, getAsset, insertAsset, purgeRows, replaceFileRow, ownerOf, restoreAsset, setCategory, setMeta, setOwner, setSourcePath, sourcePathOf, thumbnailPath, unusedAssets } from './mediaRepo'
import type { MediaAsset, MediaImportResult, MediaMeta } from '@shared/types'

export interface MediaDirs { root: string; thumbs: string }

export async function ensureDirs(root: string): Promise<MediaDirs> {
  const dirs = { root, thumbs: join(root, 'thumbs') }
  await fs.mkdir(dirs.thumbs, { recursive: true })
  return dirs
}

/** The only way to turn a stored file name into a path: it can never leave the media folder. */
export function assetPath(dirs: MediaDirs, fileName: string): string {
  if (/[\\/]/.test(fileName) || basename(fileName) !== fileName || fileName === '' || fileName.startsWith('.')) throw new Error('Invalid media file name.')
  return join(dirs.root, fileName)
}

const FRIENDLY: Record<string, string> = {
  ENOENT: 'The file could not be found.', EACCES: 'Windows would not let the app read the file.', EPERM: 'Windows would not let the app read the file.',
  EBUSY: 'The file is in use by another program.', ENOSPC: 'There is not enough free disk space.'
}
const friendly = (e: unknown): string => FRIENDLY[(e as { code?: string }).code ?? ''] ?? (e as Error).message

async function copyWithHash(src: string, dest: string): Promise<string> {
  const hash = createHash('sha256')
  // Round 203: one pipeline. A drive that became full in the last piece gave a cut-off file that was taken for a whole one.
  await pipeline(createReadStream(src), new Transform({ transform(chunk, _enc, done) { hash.update(chunk); done(null, chunk) } }), createWriteStream(dest))
  return hash.digest('hex')
}

async function readHead(path: string): Promise<Uint8Array> {
  const fh = await fs.open(path, 'r')
  try {
    const buf = Buffer.alloc(1024) // 64 bytes tell every binary format; an SVG may start with a long XML declaration or comment
    const { bytesRead } = await fh.read(buf, 0, 1024, 0)
    return buf.subarray(0, bytesRead)
  } finally { await fh.close() }
}

/** Validates a file and copies it into the library. Returns the asset and, if the same content was already there, which one. */
async function stage(dirs: MediaDirs, src: string): Promise<{ tmp: string; sha: string; ext: string; type: string; mime: string; size: number }> {
  const ext = extOf(src)
  const st = await fs.stat(src).catch((e) => { throw new Error(friendly(e)) })
  if (!st.isFile()) throw new Error('That is not a file.')
  if (st.size === 0) throw new Error('The file is empty.')
  if (st.size > MAX_MEDIA_BYTES) throw new Error('The file is larger than 4 GB.')
  const kind = sniff(await readHead(src).catch((e) => { throw new Error(friendly(e)) }), ext)
  if (!kind) throw new Error(`Not a supported media file. Use JPG, PNG, WebP, GIF, MP4, M4V, WebM, MP3, WAV, OGG, M4A or FLAC (the contents did not match “.${ext}”).`)
  const tmp = join(dirs.root, `.import-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}.partial`)
  try {
    const sha = await copyWithHash(src, tmp)
    return { tmp, sha, ext, type: kind.type, mime: kind.mime, size: st.size }
  } catch (e) {
    await fs.rm(tmp, { force: true })
    throw new Error(friendly(e))
  }
}

/**
 * Copies a file into the media folder (once: the same file is never stored twice). `forSlides`: a picture of a slide from an imported
 * PowerPoint or PDF, kept with its presentation and not listed in the media library. A file you import yourself always shows in the
 * library, even when the same picture was first brought in with a presentation.
 */
export async function importFile(db: SqlDb, dirs: MediaDirs, src: string, forSlides = false): Promise<{ asset: MediaAsset; duplicateOf: MediaAsset | null }> {
  const s = await stage(dirs, src)
  try {
    const existing = findBySha(db, s.sha)
    if (existing) {
      await fs.rm(s.tmp, { force: true })
      if (existing.deleted) restoreAsset(db, existing.id)
      if (!forSlides && ownerOf(db, existing.id) === 'slides') setOwner(db, existing.id, null)
      return { asset: getAsset(db, existing.id) as MediaAsset, duplicateOf: existing }
    }
    const fileName = `${s.sha.slice(0, 16)}.${s.ext}`
    await fs.rename(s.tmp, assetPath(dirs, fileName))
    const name = basename(src).replace(/\.[^.]+$/, '').slice(0, 120) || 'Untitled'
    const asset = insertAsset(db, { category: s.type as MediaAsset['category'], name, fileName, sha256: s.sha, sizeBytes: s.size, mime: s.mime })
    if (forSlides) setOwner(db, asset.id, 'slides')
    return { asset, duplicateOf: null }
  } catch (e) {
    await fs.rm(s.tmp, { force: true })
    throw e
  }
}

/** The most files one import takes (Round 189; it was 500, and the others were left out without a word). */
export const MAX_IMPORT_FILES = 5000
const tooMany = (n: number): string => `Only the first ${MAX_IMPORT_FILES} of ${n} files were brought in. Import the others after this.`

/** Turns a file the screens cannot play (MOV, MKV, WMA…) into one they can; returns the converted copy's path. */
export type Converter = (src: string) => Promise<string>
/** Round 84: makes a heavy video's smooth copy (1080p H.264); null when the video already plays easily. */
export type Smoother = (src: string) => Promise<string | null>

export async function importFiles(db: SqlDb, dirs: MediaDirs, paths: string[], convert?: Converter, smooth?: Smoother): Promise<MediaImportResult> {
  const out: MediaImportResult = { added: [], duplicates: [], errors: [], picked: [] }
  if (paths.length > MAX_IMPORT_FILES) out.errors.push(tooMany(paths.length))
  for (const p of paths.slice(0, MAX_IMPORT_FILES)) {
    let converted: string | null = null
    try {
      if (needsConversion(p)) {
        if (!convert) throw new Error('this kind of file has to be converted to MP4 first, which needs ffmpeg (see the Streaming tab, under Advanced, or the README).')
        converted = await convert(p)
      } else if (smooth && MEDIA_EXTENSIONS[extOf(p)]?.type === 'video') {
        // Round 84: a heavy video (4K, AV1, VP9, HEVC, 10-bit, above 60 frames a second) goes in as its 1080p H.264 copy.
        converted = await smooth(p).catch(() => null) // if the copy cannot be made, the original goes in as before
      }
      const r = await importFile(db, dirs, converted ?? p)
      // Round 112: remember where it came from (the operator's own file, not a converted copy), for finding it again if it goes missing.
      if (!r.duplicateOf || !sourcePathOf(db, r.asset.id)) setSourcePath(db, r.asset.id, p)
      if (r.duplicateOf) out.duplicates.push({ name: basename(p), existing: r.duplicateOf.name })
      else out.added.push(r.asset)
      out.picked!.push(getAsset(db, r.asset.id) ?? r.asset)
    } catch (e) { out.errors.push(`${basename(p)}: ${(e as Error).message}`) } finally { if (converted) await fs.rm(converted, { force: true }) }
  }
  return out
}

/**
 * Round 43b: motion loop files (moving SVG designs, animated GIFs). Each goes into the library under Motion loops, also when the
 * same file was already there (it is moved to Motion loops rather than doubled). Other kinds of file are refused with a reason.
 */
export async function importMotionFiles(db: SqlDb, dirs: MediaDirs, paths: string[], allowed: readonly string[]): Promise<MediaImportResult> {
  const out: MediaImportResult = { added: [], duplicates: [], errors: [], picked: [] }
  if (paths.length > MAX_IMPORT_FILES) out.errors.push(tooMany(paths.length))
  for (const p of paths.slice(0, MAX_IMPORT_FILES)) {
    const ext = extname(p).slice(1).toLowerCase()
    if (!allowed.includes(ext)) { out.errors.push(`${basename(p)}: a motion loop must be an SVG or GIF file.`); continue }
    try {
      const r = await importFile(db, dirs, p)
      const id = r.duplicateOf ? r.duplicateOf.id : r.asset.id
      setCategory(db, id, 'motion')
      if (!r.duplicateOf || !sourcePathOf(db, id)) setSourcePath(db, id, p)
      out.picked!.push(getAsset(db, id) ?? r.asset)
      if (r.duplicateOf) out.duplicates.push({ name: basename(p), existing: r.duplicateOf.name })
      else out.added.push(getAsset(db, id) ?? r.asset)
    } catch (e) { out.errors.push(`${basename(p)}: ${(e as Error).message}`) }
  }
  return out
}

/** Points an existing asset at a new file, so every song, theme and playlist that uses it keeps working. */
export async function replaceFile(db: SqlDb, dirs: MediaDirs, id: number, src: string): Promise<MediaAsset> {
  const asset = getAsset(db, id)
  if (!asset) throw new Error('That media file no longer exists.')
  const s = await stage(dirs, src)
  try {
    if (s.type !== asset.type) throw new Error(`The replacement must be ${asset.type === 'image' ? 'an image' : `a ${asset.type} file`}.`)
    const other = findBySha(db, s.sha)
    if (other && other.id !== id) throw new Error(`That file is already in your library as “${other.name}”. Use that one instead.`)
    const fileName = `${s.sha.slice(0, 16)}.${s.ext}`
    await fs.rename(s.tmp, assetPath(dirs, fileName))
    const oldThumb = thumbnailPath(db, id)
    replaceFileRow(db, id, { fileName, sha256: s.sha, sizeBytes: s.size, mime: s.mime })
    if (oldThumb) await fs.rm(join(dirs.root, oldThumb), { force: true })
    if (asset.fileName !== fileName) await fs.rm(assetPath(dirs, asset.fileName), { force: true })
    return getAsset(db, id) as MediaAsset
  } catch (e) {
    await fs.rm(s.tmp, { force: true })
    throw e
  }
}

/** Ids of library files that are no longer on disk (moved, deleted, or a backup restored without media). */
export async function findMissing(dirs: MediaDirs, assets: MediaAsset[]): Promise<number[]> {
  const out: number[] = []
  for (const a of assets) {
    try { await fs.access(assetPath(dirs, a.fileName)) } catch { out.push(a.id) }
  }
  return out
}

export function previewUnused(db: SqlDb): MediaAsset[] { return unusedAssets(db) }

export async function purgeAssets(db: SqlDb, dirs: MediaDirs, ids: number[]): Promise<number> {
  const { files, thumbs } = purgeRows(db, ids)
  for (const f of files) await fs.rm(assetPath(dirs, f), { force: true })
  for (const t of thumbs) await fs.rm(join(dirs.root, basename(t) === t ? t : join('thumbs', basename(t))), { force: true })
  return files.length
}

/** Saves the thumbnail and details the operator window measured, or records why the file would not play. */
export async function saveMeta(db: SqlDb, dirs: MediaDirs, id: number, m: MediaMeta): Promise<MediaAsset> {
  let thumbRel: string | null = null
  if (m.thumbnail) {
    const prefix = 'data:image/jpeg;base64,'
    if (!m.thumbnail.startsWith(prefix) || m.thumbnail.length > 400_000) throw new Error('Invalid thumbnail.')
    thumbRel = `thumbs/${id}.jpg`
    await fs.writeFile(join(dirs.thumbs, `${id}.jpg`), Buffer.from(m.thumbnail.slice(prefix.length), 'base64'))
  }
  // Round 78: a poster made earlier with ffmpeg is kept when the operator window could not make one itself.
  if (!thumbRel) { const had = thumbnailPath(db, id); if (had && await fs.stat(join(dirs.thumbs, basename(had))).catch(() => null)) thumbRel = had }
  setMeta(db, id, { width: m.width, height: m.height, durationMs: m.durationMs, thumbnailPath: thumbRel, probeError: m.probeError })
  return getAsset(db, id) as MediaAsset
}

/**
 * Round 203: after the library was started anew, lists the files of the media folder it does not know (their names were in the old
 * library, so they get a plain one). A file whose contents do not match its name is damaged and left alone. Returns how many.
 */
export async function adoptFiles(db: SqlDb, dirs: MediaDirs): Promise<number> {
  let n = 0
  for (const file of (await fs.readdir(dirs.root)).sort()) {
    const m = /^([0-9a-f]{16})\.([a-z0-9]{1,5})$/.exec(file), info = m ? MEDIA_EXTENSIONS[m[2]] : undefined
    if (!m || !info || db.prepare('SELECT 1 FROM media_assets WHERE relative_path = ?').get(file)) continue
    const hash = createHash('sha256')
    let size = 0
    try { for await (const chunk of createReadStream(assetPath(dirs, file))) { hash.update(chunk as Buffer); size += (chunk as Buffer).length } } catch { continue }
    const sha = hash.digest('hex')
    if (!sha.startsWith(m[1]) || findBySha(db, sha)) continue
    n++
    insertAsset(db, { category: info.type, name: `Recovered ${info.type === 'image' ? 'picture' : info.type === 'audio' ? 'sound' : 'video'} ${n}`, fileName: file, sha256: sha, sizeBytes: size, mime: info.mime })
  }
  return n
}
