import * as pdfjs from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { matte } from '@shared/pptxLayers'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

export const MAX_PDF_PAGES = 300

/**
 * Draws each page of a PDF as a JPEG about `width` pixels wide and hands it over one page at a time, so a long document never
 * sits in memory all at once. (pdf.js 5 and later never use eval, which the window's security rules forbid.)
 */
export async function renderPdfPages(
  data: Uint8Array,
  width: number,
  onPage: (page: number, total: number, jpeg: Uint8Array) => Promise<void>,
  isCancelled: () => boolean = () => false
): Promise<number> {
  const task = pdfjs.getDocument({ data })
  const doc = await task.promise
  try {
    const total = Math.min(doc.numPages, MAX_PDF_PAGES)
    for (let n = 1; n <= total; n++) {
      if (isCancelled()) break
      const page = await doc.getPage(n)
      const base = page.getViewport({ scale: 1 })
      const scale = Math.min(width / base.width, 4000 / base.height) // sharp on the projector, never enormous
      const viewport = page.getViewport({ scale })
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(viewport.width))
      canvas.height = Math.max(1, Math.round(viewport.height))
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('This computer could not draw the PDF page.')
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, canvas.width, canvas.height) // PDF pages are see-through until drawn on
      await page.render({ canvas, canvasContext: ctx, viewport }).promise
      const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', 0.9))
      page.cleanup()
      canvas.width = 0
      if (!blob) throw new Error('A PDF page could not be saved as a picture.')
      await onPage(n, total, new Uint8Array(await blob.arrayBuffer()))
    }
    return doc.numPages
  } finally { await task.destroy() }
}

/**
 * Round 77: draws the layer deck of an animated PowerPoint (see shared/pptxLayers). For each slide the first page is the still
 * picture (saved as a JPEG); then each animated object comes as two pages, on black and on white, which become one see-through PNG
 * cropped to the object, with its place on the slide in percent.
 */
export async function renderLayeredPdf(
  data: Uint8Array,
  width: number,
  layers: readonly number[],
  onStill: (slide: number, jpeg: Uint8Array) => Promise<void>,
  onLayer: (slide: number, unit: number, png: Uint8Array, box: { x: number; y: number; w: number; h: number }) => Promise<void>,
  onProgress: (slide: number, total: number) => void = () => {},
  isCancelled: () => boolean = () => false
): Promise<void> {
  const task = pdfjs.getDocument({ data })
  const doc = await task.promise
  try {
    let page = 1
    const draw = async (n: number, background: string | null): Promise<HTMLCanvasElement> => {
      const pg = await doc.getPage(n)
      const base = pg.getViewport({ scale: 1 })
      const viewport = pg.getViewport({ scale: Math.min(width / base.width, 4000 / base.height) })
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(viewport.width))
      canvas.height = Math.max(1, Math.round(viewport.height))
      const ctx = canvas.getContext('2d', { willReadFrequently: background === null })
      if (!ctx) throw new Error('This computer could not draw the PDF page.')
      if (background) { ctx.fillStyle = background; ctx.fillRect(0, 0, canvas.width, canvas.height) }
      await pg.render({ canvas, canvasContext: ctx, viewport }).promise
      pg.cleanup()
      return canvas
    }
    const blobOf = async (c: HTMLCanvasElement, type: string, q?: number): Promise<Uint8Array> => {
      const blob = await new Promise<Blob | null>((res) => c.toBlob(res, type, q))
      if (!blob) throw new Error('A slide could not be saved as a picture.')
      return new Uint8Array(await blob.arrayBuffer())
    }
    for (const [i, count] of layers.entries()) {
      if (isCancelled() || page > doc.numPages) break
      onProgress(i + 1, layers.length)
      const still = await draw(page++, '#ffffff')
      await onStill(i, await blobOf(still, 'image/jpeg', 0.92))
      still.width = 0
      for (let u = 0; u < count; u++) {
        if (isCancelled() || page + 1 > doc.numPages) break
        const black = await draw(page++, null), white = await draw(page++, null)
        const W = black.width, H = black.height
        const bctx = black.getContext('2d')!, wctx = white.getContext('2d')!
        const b = bctx.getImageData(0, 0, W, H), w = wctx.getImageData(0, 0, W, H)
        // PDF pages are see-through where nothing is drawn: the slide background makes them black or white, and anything left clear
        // counts as that colour.
        flatten(b.data, 0); flatten(w.data, 255)
        const box = matte(b.data, w.data, W, H)
        white.width = 0
        if (!box) { black.width = 0; continue }
        const cut = document.createElement('canvas')
        cut.width = box.w; cut.height = box.h
        const img = new ImageData(box.w, box.h)
        for (let y = 0; y < box.h; y++) img.data.set(b.data.subarray(((box.y + y) * W + box.x) * 4, ((box.y + y) * W + box.x + box.w) * 4), y * box.w * 4)
        cut.getContext('2d')!.putImageData(img, 0, 0)
        black.width = 0
        const png = await blobOf(cut, 'image/png')
        cut.width = 0
        await onLayer(i, u, png, { x: (box.x / W) * 100, y: (box.y / H) * 100, w: (box.w / W) * 100, h: (box.h / H) * 100 })
      }
    }
  } finally { await task.destroy() }
}

/** Puts a page drawn on a see-through canvas onto a plain grey level (0 black, 255 white). */
function flatten(px: Uint8ClampedArray, level: number): void {
  for (let i = 0; i < px.length; i += 4) {
    const a = px[i + 3] / 255
    if (a === 1) continue
    px[i] = Math.round(px[i] * a + level * (1 - a))
    px[i + 1] = Math.round(px[i + 1] * a + level * (1 - a))
    px[i + 2] = Math.round(px[i + 2] * a + level * (1 - a))
    px[i + 3] = 255
  }
}
