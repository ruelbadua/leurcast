import { bookFooter, bookHtml, type Book, type BookPrint } from '@shared/book'

/** The pictures of the manual, read only when a PDF is made. */
const files = import.meta.glob<string>('../guide/manual/pictures/*.webp', { query: '?inline', import: 'default' })
async function picturesOf(book: Book, only: string | null): Promise<Record<string, string>> {
  const used = new Set(book.chapters.filter((c) => !only || c.id === only).flatMap((c) => c.blocks.flatMap((b) => (b.t === 'picture' ? [b.file] : []))))
  const all = await Promise.all(Object.entries(files).map(async ([path, load]) => [path.slice(path.lastIndexOf('/') + 1), used.has(path.slice(path.lastIndexOf('/') + 1)) ? await load() : ''] as const))
  return Object.fromEntries(all.filter(([, data]) => data))
}

/**
 * The sheet each linked part is on, read from a PDF that Chromium made (its plain "Dests" list and page tree). An empty list when the
 * PDF is written another way: the book then shows the numbers of the parts instead of pages.
 */
export function pdfPages(pdf: Buffer): Map<string, number> {
  const text = pdf.toString('latin1'), objects = new Map<string, string>()
  // Straight through the file, and past the pictures: this runs in the main process, which a service in progress needs too.
  for (let at = text.indexOf(' 0 obj'); at >= 0;) {
    const end = text.indexOf('endobj', at), stream = text.indexOf('stream', at)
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

export async function bookPdf(book: Book, only: string | null, p: BookPrint, toPdf: (html: string, more: Electron.PrintToPDFOptions) => Promise<Buffer>): Promise<Buffer> {
  const print = { ...p, pictures: await picturesOf(book, only) }
  const layout: Electron.PrintToPDFOptions = { displayHeaderFooter: true, headerTemplate: '<span></span>', footerTemplate: bookFooter(book), margins: { top: 0.55, bottom: 0.65, left: 0.6, right: 0.6 }, ...(book.reference ? { generateDocumentOutline: true, generateTaggedPDF: true } : {}) }
  const first = await toPdf(bookHtml(book, only, print), layout)
  if (!book.reference || only) return first
  // Once more with the page numbers in the contents and the index; they take no more room, so the pages stay the same.
  const pages = pdfPages(first)
  return pages.size ? toPdf(bookHtml(book, only, { ...print, pages }), layout) : first
}
