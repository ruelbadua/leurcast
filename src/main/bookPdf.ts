import { bookFooter, bookHtml, type Book, type BookPrint } from '@shared/book'

/** The pictures of the manual, read only when a PDF is made. */
const files = import.meta.glob<string>('../guide/manual/pictures/*.webp', { query: '?inline', import: 'default' })
async function picturesOf(book: Book, only: string | null): Promise<Record<string, string>> {
  const used = new Set(book.chapters.filter((c) => !only || c.id === only).flatMap((c) => c.blocks.flatMap((b) => (b.t === 'picture' ? [b.file] : []))))
  const all = await Promise.all(Object.entries(files).map(async ([path, load]) => [path.slice(path.lastIndexOf('/') + 1), used.has(path.slice(path.lastIndexOf('/') + 1)) ? await load() : ''] as const))
  return Object.fromEntries(all.filter(([, data]) => data))
}

/**
 * Round 218: the same pictures as JPEG, drawn by the operator window (`run` runs a line of script there). A PDF holds a JPEG as it is,
 * but any other picture unpacked: the manual was 34 MB. If this fails, the PDF gets the pictures as they were.
 */
export async function asJpeg(pictures: Record<string, string>, run: (script: string) => Promise<unknown>): Promise<Record<string, string>> {
  if (!Object.keys(pictures).length) return pictures
  const draw = `(async (all) => { const out = {}; for (const [name, src] of Object.entries(all)) {
    const i = new Image(); i.src = src; await i.decode(); const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight
    c.getContext('2d').drawImage(i, 0, 0); const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.88))
    out[name] = await new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b) }) } return out })`
  try {
    const got = (await run(`${draw}(${JSON.stringify(pictures)})`)) as Record<string, unknown> | null
    return Object.fromEntries(Object.entries(pictures).map(([name, was]) => { const g = got?.[name]; return [name, typeof g === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(g) ? g : was] }))
  } catch { return pictures }
}

/**
 * The sheet each linked part is on, read from a PDF that Chromium made (its plain "Dests" list and page tree). An empty list when the
 * PDF is written another way: the book then shows the numbers of the parts instead of pages.
 */
export function pdfPages(pdf: Buffer): Map<string, number> {
  const text = pdf.toString('latin1'), objects = new Map<string, string>()
  const data = /[\s>]stream[\r\n]/g // the word on its own: a part of the book may be called “streaming…” (Round 218)
  // Straight through the file, and past the pictures: this runs in the main process, which a service in progress needs too.
  for (let at = text.indexOf(' 0 obj'); at >= 0;) {
    data.lastIndex = at
    const end = text.indexOf('endobj', at), stream = data.exec(text)?.index ?? -1
    if (end < 0) break
    const id = /\d+$/.exec(text.slice(Math.max(0, at - 10), at))?.[0]
    if (id && (stream < 0 || stream > end)) objects.set(id, text.slice(at + 6, end))
    at = text.indexOf(' 0 obj', end)
  }
  const order: string[] = []
  const walk = (id: string, depth: number): void => {
    const o = objects.get(id) ?? ''
    if (/\/Type\s*\/Pages\b/.test(o) && depth < 20) for (const k of (/\/Kids\s*\[([^\]]*)\]/.exec(o)?.[1] ?? '').matchAll(/(\d+) 0 R/g)) walk(k[1], depth + 1)
    else if (/\/Type\s*\/Page\b/.test(o)) order.push(id)
  }
  const root = [...objects].find(([, o]) => /\/Type\s*\/Catalog\b/.test(o))?.[1] ?? ''
  walk(/\/Pages (\d+) 0 R/.exec(root)?.[1] ?? '', 0)
  const list = /\/Dests (\d+) 0 R/.exec(root)?.[1], out = new Map<string, number>()
  for (const m of (objects.get(list ?? '') ?? '').matchAll(/\/([A-Za-z0-9-]+)\s*\[(\d+) 0 R\s*\/XYZ/g)) { const at = order.indexOf(m[2]); if (at >= 0) out.set(m[1], at + 1) }
  return out
}

export async function bookPdf(book: Book, only: string | null, p: BookPrint, toPdf: (html: string, more: Electron.PrintToPDFOptions) => Promise<Buffer>, run?: (script: string) => Promise<unknown>): Promise<Buffer> {
  const found = await picturesOf(book, only), print = { ...p, pictures: run ? await asJpeg(found, run) : found }
  const layout: Electron.PrintToPDFOptions = { displayHeaderFooter: true, headerTemplate: '<span></span>', footerTemplate: bookFooter(book), margins: { top: 0.55, bottom: 0.65, left: 0.6, right: 0.6 }, ...(book.reference ? { generateDocumentOutline: true, generateTaggedPDF: true } : {}) }
  const first = await toPdf(bookHtml(book, only, print), layout)
  if (!book.reference || only) return first
  // Once more with the page numbers in the contents and the index; they take no more room, so the pages stay the same.
  const pages = pdfPages(first)
  return pages.size ? toPdf(bookHtml(book, only, { ...print, pages }), layout) : first
}
