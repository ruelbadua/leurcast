import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

/**
 * Round 146: the countdown frame (/stream-countdown) is LeurCast's own countdown drawing (CountdownView: built-in, premium, live
 * and your own designs) built as a second page of the renderer (src/renderer/stream-countdown.html). The web server serves that
 * page and exactly the files it loads: they are worked out here once from the built page by following the asset names in it and in
 * each file it loads. Nothing else in the build folder is served. A development run (no build) has no page, and the stream then
 * shows a countdown's plain look as before.
 */
const MIME: Record<string, string> = {
  js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8',
  woff2: 'font/woff2', woff: 'font/woff', png: 'image/png', svg: 'image/svg+xml', jpg: 'image/jpeg'
}
const NAME = /[A-Za-z0-9_-][A-Za-z0-9_.-]{0,118}\.(?:js|mjs|css|woff2|woff|png|svg|jpg)/g
export const FRAME_PAGE = 'stream-countdown.html'

export type FrameFiles = Map<string, { path: string; mime: string }>

export function countdownFrameFiles(rendererDir: string): FrameFiles | null {
  const page = join(rendererDir, FRAME_PAGE)
  const assets = join(rendererDir, 'assets')
  if (!existsSync(page)) return null
  const files: FrameFiles = new Map([[FRAME_PAGE, { path: page, mime: 'text/html; charset=utf-8' }]])
  const queue = [page]
  while (queue.length) {
    const text = readFileSync(queue.shift() as string, 'utf8')
    for (const name of new Set(text.match(NAME) ?? [])) {
      if (files.has(name)) continue
      const p = join(assets, name)
      if (!existsSync(p)) continue
      files.set(name, { path: p, mime: MIME[name.slice(name.lastIndexOf('.') + 1)] })
      if (/\.(m?js|css)$/.test(name)) queue.push(p)
    }
  }
  return files.size > 1 ? files : null
}
