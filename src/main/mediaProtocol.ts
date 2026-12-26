import { fontMime, isFontFileName } from '@shared/fonts'
import { protocol } from 'electron'
import { promises as fs } from 'fs'
import { basename, join } from 'path'
import type { SqlDb } from './migrate'
import { getAsset, thumbnailPath } from './mediaRepo'
import { assetPath, type MediaDirs } from './mediaFiles'
import { MEDIA_EXTENSIONS, parseRange } from '@shared/media'
import { localFileFor } from './localFiles'
import { builtinDir, isBuiltinFileName } from './builtinFiles'
import { log } from './log'
import { LOOP_VIDEO_FILE } from '@shared/loopVideo'

/** Must run before the app is ready. */
export function registerMediaScheme(): void {
  protocol.registerSchemesAsPrivileged([
    { scheme: 'media', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } },
    // The phone remote designer's preview (see remotePreview.ts)
    { scheme: 'remote-preview', privileges: { standard: true, secure: true } },
    // Round 178: the lip sync check's hidden window (see lipCheck.ts)
    { scheme: 'lips', privileges: { standard: true, secure: true, supportFetchAPI: true } }
  ])
}

const notFound = () => new Response('Not found', { status: 404 })

/**
 * Serves media://asset/<id> and media://thumb/<id> from the managed media folder only (lookups go through the database,
 * so no path from the page is ever used). Supports Range requests so videos can seek.
 */
export function handleMediaProtocol(db: SqlDb, dirs: MediaDirs, localFolders: () => string[] = () => [], poster?: (id: number) => Promise<string | null>, preview?: (id: number) => Promise<string | null>, loopVideoDir?: string): void {
  protocol.handle('media', async (request) => {
    try {
      const url = new URL(request.url)
      // Fonts added for imported presentations: media://font/<file>.woff2
      if (url.host === 'font') {
        const file = url.pathname.replace(/^\//, '')
        if (!isFontFileName(file)) return new Response('Bad request', { status: 400 })
        const bytes = await fs.readFile(join(dirs.root, 'fonts', file))
        return new Response(bytes, { status: 200, headers: { 'Content-Type': fontMime(file), 'Cache-Control': 'max-age=31536000', 'Access-Control-Allow-Origin': '*' } })
      }
      // Round 44: built-in countdown and motion designs: media://countdown/<name>.svg, media://motion/<name>.svg (or .jpg thumbnails)
      if (url.host === 'countdown' || url.host === 'builtin-motion') {
        const file = url.pathname.replace(/^\/(thumbs\/)?/, '')
        const thumb = url.pathname.startsWith('/thumbs/')
        if (!isBuiltinFileName(file)) return new Response('Bad request', { status: 400 })
        const dir = builtinDir(url.host === 'countdown' ? 'countdowns' : 'motion')
        return serveFile(request, thumb ? join(dir, 'thumbs', file) : join(dir, file), file.endsWith('.jpg') ? 'image/jpeg' : 'image/svg+xml')
      }
      // Round 163: a built-in motion loop drawn into a seamless video: media://loop-video/<id>.<hash>.mp4
      if (url.host === 'loop-video') {
        const file = url.pathname.replace(/^\//, '')
        if (!loopVideoDir || !LOOP_VIDEO_FILE.test(file)) return new Response('Bad request', { status: 400 })
        return serveFile(request, join(loopVideoDir, file), 'video/mp4')
      }
      let path: string
      let mime: string
      // A file in a folder on this computer that the operator added to the media library: media://local/?p=<path>
      if (url.host === 'local') {
        const f = localFileFor(localFolders(), url.searchParams.get('p') ?? '')
        if (!f) return notFound()
        return serveFile(request, f.path, MEDIA_EXTENSIONS[f.name.toLowerCase().split('.').pop() ?? '']?.mime ?? 'application/octet-stream')
      }
      const id = Number(url.pathname.replace(/^\//, ''))
      if (!Number.isInteger(id) || id < 1) return new Response('Bad request', { status: 400 })
      if (url.host === 'asset' || url.host === 'preview') {
        const a = getAsset(db, id)
        if (!a) return notFound()
        path = assetPath(dirs, a.fileName)
        mime = a.mime || 'application/octet-stream'
        // Round 161: media://preview/<id> is the video's small preview copy when it has one (videoPreview.ts), else the original.
        const copy = url.host === 'preview' && a.type === 'video' && preview ? await preview(id).catch(() => null) : null
        if (copy) { path = copy; mime = 'video/mp4' }
      } else if (url.host === 'thumb') {
        const rel = thumbnailPath(db, id)
        path = rel ? join(dirs.thumbs, basename(rel)) : ''
        mime = 'image/jpeg'
        // Round 78: a video with no poster yet (or whose file is gone) gets one made with ffmpeg now, so the stage display and
        // the previews show a picture instead of plain black.
        if (!rel || !(await fs.stat(path).catch(() => null))) {
          const a = poster ? getAsset(db, id) : null
          const name = a && a.type === 'video' ? await poster!(id) : null
          if (!name) return notFound()
          path = join(dirs.thumbs, name)
        }
      } else return notFound()
      return serveFile(request, path, mime)
    } catch (e) {
      // Round 82: a file that cannot be served is written to the log (once per kind of failure), not hidden.
      const why = `${new URL(request.url).host}: ${(e as Error)?.message ?? e}`
      if (!logged.has(why) && logged.size < 50) { logged.add(why); log('error', `Media file could not be served (${why})`) }
      return notFound()
    }
  })
}
const logged = new Set<string>()

/** Round 82: files this size or smaller (pictures, fonts, short sounds) are read whole and sent in one piece. */
export const SMALL_FILE = 4 * 1024 * 1024
const CHUNK = 256 * 1024

/**
 * Round 82: a file (or part of one) as a web stream that reads 256 KB at a time only when the player asks for more, and closes
 * the file at once when the player cancels. It replaces Node's stream bridge (`Readable.toWeb`), whose handling of a cancelled
 * answer (a video player cancels and asks again all the time) is the part most likely to leave a video on "Loading" for good.
 */
export function fileStream(path: string, start: number, end: number): ReadableStream<Uint8Array> {
  let fh: Awaited<ReturnType<typeof fs.open>> | null = null
  let pos = start
  const close = async (): Promise<void> => { const h = fh; fh = null; if (h) await h.close().catch(() => undefined) }
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        if (!fh) fh = await fs.open(path, 'r')
        const want = Math.min(CHUNK, end - pos + 1)
        if (want <= 0) { await close(); controller.close(); return }
        const buf = Buffer.alloc(want)
        const { bytesRead } = await fh.read(buf, 0, want, pos)
        if (bytesRead === 0) { await close(); controller.close(); return }
        pos += bytesRead
        controller.enqueue(new Uint8Array(buf.buffer, buf.byteOffset, bytesRead))
        if (pos > end) { await close(); controller.close() }
      } catch (e) { await close(); controller.error(e) }
    },
    async cancel() { await close() }
  }, { highWaterMark: 4 })
}

const bodyOf = (b: Buffer): ArrayBuffer => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer

async function readPart(path: string, start: number, end: number): Promise<Buffer> {
  const fh = await fs.open(path, 'r')
  try {
    const buf = Buffer.alloc(end - start + 1)
    let got = 0
    while (got < buf.length) {
      const { bytesRead } = await fh.read(buf, got, buf.length - got, start + got)
      if (bytesRead === 0) break
      got += bytesRead
    }
    return got === buf.length ? buf : buf.subarray(0, got)
  } finally { await fh.close() }
}

async function serveFile(request: Request, path: string, mime: string): Promise<Response> {
  const st = await fs.stat(path)
  const range = parseRange(request.headers.get('range'), st.size)
  // The CORS header lets the operator window read pixels back to make thumbnails (the page is a different origin).
  const base: Record<string, string> = { 'Content-Type': mime, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' }
  // An SVG is shown as a picture; should it ever be opened as a page, nothing in it may run or load from elsewhere.
  if (mime === 'image/svg+xml') base['Content-Security-Policy'] = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:"

  if (range === 'invalid') return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${st.size}` } })
  if (range) {
    return new Response(fileStream(path, range.start, range.end), {
      status: 206,
      headers: { ...base, 'Content-Range': `bytes ${range.start}-${range.end}/${st.size}`, 'Content-Length': String(range.end - range.start + 1) }
    })
  }
  // A small file (a picture, a font, a short sound) is read whole; a large one is streamed.
  if (st.size <= SMALL_FILE) {
    const body = await readPart(path, 0, Math.max(0, st.size - 1))
    return new Response(st.size ? bodyOf(body) : null, { status: 200, headers: { ...base, 'Content-Length': String(st.size) } })
  }
  return new Response(fileStream(path, 0, st.size - 1), { status: 200, headers: { ...base, 'Content-Length': String(st.size) } })
}
