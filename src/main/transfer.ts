import { dialog, type BrowserWindow } from 'electron'
import { promises as fs } from 'fs'
import { basename, extname, join } from 'path'
import type { SqlDb } from './migrate'
import { exportPlaylistNative, exportSongsNative, parsePlaylistNative, parseSongsNative, safeFileName } from '@shared/nativeFormat'
import { DEFAULT_FORMAT } from '@shared/format'
import { guessKey, hasAnyChords } from '@shared/chords'
import { buildSections, parseLyrics, songToText } from '@shared/lyrics'
import { toChordPro } from '@shared/chordpro'
import { parseOpenLyrics, toOpenLyrics } from '@shared/openlyrics'
import { parsePro7 } from '@shared/pro7'
import { isChordPro, isSongSelectText, parseChordPro, parsePro6, parseSongSelectText, parseSongSelectUsr, songWords } from '@shared/foreignSongs'
import { MAX_IMPORT_SONGS, type ImportPreview, type PlaylistImportPreview, type SongFileFormat, type SongInput, type TransferOutcome } from '@shared/types'
import { playlistForExport, previewPlaylistImport, previewSongImport, songsForExport, type ParsedFile } from './transferRepo'

const MAX_FILE_BYTES = 5 * 1024 * 1024
const MAX_LIBRARY_BYTES = 64 * 1024 * 1024 // LeurCast's own file with a whole library in it (about 4 KB for each song)
const MAX_FILES = 5000 // a whole library as one file for each song

async function readLimitedBytes(path: string, max = MAX_FILE_BYTES): Promise<Buffer> {
  const st = await fs.stat(path)
  if (st.size > max) throw new Error(`The file is larger than ${max / 1024 / 1024} MB.`)
  return fs.readFile(path)
}
const readLimited = async (path: string, max?: number): Promise<string> => (await readLimitedBytes(path, max)).toString('utf8')

function songFromText(name: string, text: string, maxLines: number): SongInput {
  let n = 0
  const words = songWords(text).text, key = hasAnyChords(words) ? guessKey(words) : null
  const sections = buildSections(parseLyrics(words, maxLines), () => `imp-${++n}`)
  if (!sections.some((s) => s.slides.some((x) => x.body.trim()))) throw new Error('The file has no lyrics.')
  return {
    title: name.slice(0, 200), author: '', copyright: '', licenseInfo: '', ccliNumber: '', language: 'en', tags: '', ...(key ? { key } : {}),
    background: 'transparent', backgroundMedia: null, format: { ...DEFAULT_FORMAT }, originalImport: text.length <= 200000 ? text : null, sections
  }
}

/** Shows the open dialog, reads and parses the chosen files, and returns a preview. Nothing is saved yet. */
export async function previewSongFiles(db: SqlDb, win: BrowserWindow, maxLines: number): Promise<ImportPreview | null> {
  const r = await dialog.showOpenDialog(win, {
    title: 'Import songs', properties: ['openFile', 'multiSelections'],
    filters: [
      { name: 'Song files (OpenLyrics, LeurCast, plain text, ChordPro, SongSelect, .pro6 and .pro song files)', extensions: ['xml', 'json', 'txt', 'cho', 'chordpro', 'chopro', 'crd', 'usr', 'pro6', 'pro'] },
      { name: 'All files', extensions: ['*'] }
    ]
  })
  if (r.canceled || r.filePaths.length === 0) return null
  const parsed: ParsedFile[] = []
  const errors: string[] = []
  if (r.filePaths.length > MAX_FILES) errors.push(`Only the first ${MAX_FILES} files were read.`)
  for (const path of r.filePaths.slice(0, MAX_FILES)) {
    const file = basename(path)
    try {
      const ext = extname(path).toLowerCase()
      if (ext === '.pro') {
        const bytes = new Uint8Array(await readLimitedBytes(path)), plain = bytes.includes(0) ? '' : new TextDecoder().decode(bytes)
        if (isChordPro(plain)) { // the older name for ChordPro files
          const { song, warnings } = parseChordPro(plain, basename(path, extname(path)), maxLines)
          parsed.push({ name: file, song, warnings: ['From a ChordPro file.', ...warnings] })
          continue
        }
        const { song, warnings } = parsePro7(bytes, basename(path, extname(path)), maxLines)
        parsed.push({ name: file, song, warnings: ['From a .pro song file. Only the words come across, not the slide design.', ...warnings] })
        continue
      }
      const text = await readLimited(path, ext === '.json' ? MAX_LIBRARY_BYTES : undefined)
      if (ext === '.xml') {
        const { song, warnings } = parseOpenLyrics(text, maxLines)
        parsed.push({ name: file, song, warnings })
      } else if (ext === '.json') {
        for (const song of parseSongsNative(text)) parsed.push({ name: file, song, warnings: [] })
      } else if (ext === '.txt' && isSongSelectText(text)) {
        const { song, warnings } = parseSongSelectText(text, maxLines)
        parsed.push({ name: file, song, warnings: ['From SongSelect.', ...warnings] })
      } else if (/^\.(cho|chordpro|chopro|crd)$/.test(ext) || (ext === '.txt' && isChordPro(text))) {
        const { song, warnings } = parseChordPro(text, basename(path, extname(path)), maxLines)
        parsed.push({ name: file, song, warnings: ['From a ChordPro file.', ...warnings] })
      } else if (ext === '.txt') {
        parsed.push({ name: file, song: songFromText(basename(path, extname(path)), text, maxLines), warnings: ['Title taken from the file name. Check it before importing.', ...songWords(text).notes] })
      } else if (ext === '.usr') {
        const { song, warnings } = parseSongSelectUsr(text, maxLines)
        parsed.push({ name: file, song, warnings: ['From SongSelect (.usr).', ...warnings] })
      } else if (ext === '.pro6') {
        const { song, warnings } = parsePro6(text, basename(path, extname(path)), maxLines)
        parsed.push({ name: file, song, warnings: ['From a .pro6 song file. Only the words come across, not the slide design.', ...warnings] })
      } else errors.push(`${file}: unsupported file type (use .xml, .json, .txt, .cho, .usr, .pro6 or .pro).`)
    } catch (e) {
      errors.push(`${file}: ${(e as Error).message}`)
    }
  }
  if (parsed.length > MAX_IMPORT_SONGS) errors.push(`Only the first ${MAX_IMPORT_SONGS} songs are listed. Import these, then the rest.`)
  return { items: previewSongImport(db, parsed.slice(0, MAX_IMPORT_SONGS)), errors }
}

async function uniquePath(dir: string, base: string, ext: string): Promise<string> {
  for (let i = 1; ; i++) {
    const p = join(dir, i === 1 ? `${base}${ext}` : `${base} (${i})${ext}`)
    try { await fs.access(p) } catch { return p } // does not exist yet: safe to use, never overwrites
  }
}

export async function exportSongFiles(
  db: SqlDb, win: BrowserWindow, ids: number[] | 'all', format: SongFileFormat
): Promise<TransferOutcome | null> {
  const songs = songsForExport(db, ids)
  if (songs.length === 0) throw new Error('There are no songs to export.')
  if (format === 'text') { // round 43: plain text, one file per song, named after the song (which is how an import reads the title back)
    if (songs.length === 1) {
      const r = await dialog.showSaveDialog(win, { title: 'Export as text', defaultPath: `${safeFileName(songs[0].title)}.txt`, filters: [{ name: 'Text', extensions: ['txt'] }] })
      if (r.canceled || !r.filePath) return null
      await fs.writeFile(r.filePath, `${songToText(songs[0].sections)}\n`, 'utf8')
      return { count: 1, location: r.filePath }
    }
    const d = await dialog.showOpenDialog(win, { title: 'Choose a folder for the song text files', properties: ['openDirectory', 'createDirectory'] })
    if (d.canceled || d.filePaths.length === 0) return null
    for (const s of songs) await fs.writeFile(await uniquePath(d.filePaths[0], safeFileName(s.title), '.txt'), `${songToText(s.sections)}\n`, 'utf8')
    return { count: songs.length, location: d.filePaths[0] }
  }
  if (format === 'chordpro') { // round 187
    const left = songs.filter((s) => s.sections.some((x) => x.slides.some((y) => y.alt?.trim()))).length // the format has no second language
    const done = (location: string): TransferOutcome => ({ count: songs.length, location, ...(left ? { oneLanguage: left } : {}) })
    if (songs.length === 1) {
      const r = await dialog.showSaveDialog(win, { title: 'Export as ChordPro', defaultPath: `${safeFileName(songs[0].title)}.cho`, filters: [{ name: 'ChordPro', extensions: ['cho'] }] })
      if (r.canceled || !r.filePath) return null
      await fs.writeFile(r.filePath, toChordPro(songs[0]), 'utf8')
      return done(r.filePath)
    }
    const d = await dialog.showOpenDialog(win, { title: 'Choose a folder for the ChordPro files', properties: ['openDirectory', 'createDirectory'] })
    if (d.canceled || d.filePaths.length === 0) return null
    for (const s of songs) await fs.writeFile(await uniquePath(d.filePaths[0], safeFileName(s.title), '.cho'), toChordPro(s), 'utf8')
    return done(d.filePaths[0])
  }
  if (format === 'native') {
    const r = await dialog.showSaveDialog(win, {
      title: 'Export songs', defaultPath: songs.length === 1 ? `${safeFileName(songs[0].title)}.songs.json` : 'LeurCast songs.json',
      filters: [{ name: 'LeurCast songs', extensions: ['json'] }]
    })
    if (r.canceled || !r.filePath) return null
    await fs.writeFile(r.filePath, exportSongsNative(songs), 'utf8')
    return { count: songs.length, location: r.filePath }
  }
  if (songs.length === 1) {
    const r = await dialog.showSaveDialog(win, {
      title: 'Export as OpenLyrics', defaultPath: `${safeFileName(songs[0].title)}.xml`, filters: [{ name: 'OpenLyrics', extensions: ['xml'] }]
    })
    if (r.canceled || !r.filePath) return null
    await fs.writeFile(r.filePath, toOpenLyrics(songs[0]), 'utf8')
    return { count: 1, location: r.filePath }
  }
  const d = await dialog.showOpenDialog(win, { title: 'Choose a folder for the OpenLyrics files', properties: ['openDirectory', 'createDirectory'] })
  if (d.canceled || d.filePaths.length === 0) return null
  for (const s of songs) await fs.writeFile(await uniquePath(d.filePaths[0], safeFileName(s.title), '.xml'), toOpenLyrics(s), 'utf8')
  return { count: songs.length, location: d.filePaths[0] }
}

export async function exportPlaylistFile(db: SqlDb, win: BrowserWindow, id: number): Promise<TransferOutcome | null> {
  const { meta, items, skipped } = playlistForExport(db, id)
  const r = await dialog.showSaveDialog(win, {
    title: 'Export playlist', defaultPath: `${safeFileName(meta.name)}.playlist.json`,
    filters: [{ name: 'LeurCast playlist', extensions: ['json'] }]
  })
  if (r.canceled || !r.filePath) return null
  await fs.writeFile(r.filePath, exportPlaylistNative(meta, items), 'utf8')
  return { count: items.length, location: r.filePath, skipped }
}

export async function previewPlaylistFile(db: SqlDb, win: BrowserWindow): Promise<PlaylistImportPreview | null> {
  const r = await dialog.showOpenDialog(win, { title: 'Import playlist', properties: ['openFile'], filters: [{ name: 'LeurCast playlist', extensions: ['json'] }] })
  if (r.canceled || r.filePaths.length === 0) return null
  return previewPlaylistImport(db, parsePlaylistNative(await readLimited(r.filePaths[0])))
}

/** Round 112: an older playlist file (.json: songs and text slides), already chosen in the dialog. */
export async function previewPlaylistPath(db: SqlDb, path: string): Promise<PlaylistImportPreview> {
  return previewPlaylistImport(db, parsePlaylistNative(await readLimited(path)))
}
