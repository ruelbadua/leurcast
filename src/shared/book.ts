import { blockTexts, guideLines, keyNames, parseBlocks, parseInline, plainText, rowNames, rowTitle, segText, type Block, type GuideNames } from './guide'
import { HELP_TOPICS, type HelpTopic } from './help'
import { findHelp, type HelpFound } from './helpCenter'
import { isRtl } from './i18n'

/**
 * Round 211 / 213: a book of LeurCast, made of the text files of one folder in src/guide: the operator handbook and the user manual.
 * This reads the chapters, gives the Help search something to find, and lays the book out for paper. No words of the books are here.
 */
export type BookId = 'handbook' | 'manual'
export interface Chapter {
  id: string; title: string
  /** The line under the title: when to use the chapter, or what it is about. */
  when: string
  /** The screens whose buttons this chapter explains: source files, for the test that looks for what is missing. */
  covers: string[]
  blocks: Block[]; file: string
}
export interface Book {
  id: BookId; title: string; lead: string
  /** "The same … is in LeurCast": how it is called in a sentence, and its tab in Help. */
  name: string; tab: string
  chapters: Chapter[]
  /** The manual: numbered parts, the parts in the contents, and an index of every button at the end. */
  reference?: boolean
}

export function parseChapter(raw: string, file = ''): Chapter {
  const lines = guideLines(raw), title = /^# +(.*)$/.exec(lines[0] ?? '')?.[1] ?? ''
  if (title) lines.shift()
  const head: Record<string, string> = {}
  for (let m; (m = /^(id|when|about|covers): *(.*)$/.exec(lines[0] ?? '')); lines.shift()) head[m[1]] = m[2]
  return { id: head.id ?? '', title, when: head.when ?? head.about ?? '', covers: (head.covers ?? '').split(/[ ,]+/).filter(Boolean), blocks: parseBlocks(lines), file }
}
export const chaptersOf = (files: Record<string, string>): Chapter[] => Object.keys(files).sort().map((f) => parseChapter(files[f], f.replace('../', 'src/')))
export const helpTitle = (id: string): string => HELP_TOPICS.find((t) => t.id === id)?.title ?? ''

export type BookSection = HelpTopic & { chapter: Chapter; block: number; /** The buttons and settings its tables explain. */ names: string[] }
/** Every heading of a book as something the Help search can find: "chapter#number of the block". */
export function bookSections(book: Book, n: GuideNames): BookSection[] {
  const out: BookSection[] = []
  for (const chapter of book.chapters) {
    let now: BookSection | null = null
    chapter.blocks.forEach((b, i) => {
      if (b.t === 'h3' || b.t === 'h4') { now = { id: `${chapter.id}#${i}`, title: plainText(b.text, n), keywords: chapter.title, body: [], blocks: [], chapter, block: i, names: [] }; out.push(now) }
      else if (now) {
        now.body.push(...blockTexts(b).map((t) => plainText(t, n, helpTitle)))
        if (b.t === 'table') now.names.push(...b.rows.flatMap((r) => rowNames(r[0])).map((x) => bare(plainText(x, n))))
      }
    })
  }
  return out.filter((s) => s.body.length > 0)
}

const bare = (s: string): string => s.toLowerCase().replace(/…|\.\.\.$/g, '').replace(/ ?\([^)]*\)$/, '').replace(/\s+/g, ' ').trim()
/** The Help search in a book; the part that explains the button or setting with exactly this name comes first. */
export function findInBook(sections: BookSection[], query: string): Omit<HelpFound, 'topics'> & { topics: BookSection[] } {
  const found = findHelp(sections, query), q = bare(query), topics = found.topics as BookSection[]
  const named = q.length > 3 ? topics.filter((s) => s.names.includes(q)) : []
  return { ...found, topics: named.length ? [...named, ...topics.filter((s) => !named.includes(s))] : topics }
}

// ---------------------------------------------------------------- on paper

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string)

function inlineHtml(text: string, n: GuideNames): string {
  return parseInline(text).map((s) => {
    const w = esc(segText(s, n, helpTitle))
    return s.t === 'key' ? keyNames(s.id, n.keys).map((k) => `<kbd>${esc(k)}</kbd>`).join(' or ') || w : s.t === 'bold' || s.t === 'ui' || s.t === 'at' ? `<b dir="auto">${w}</b>` : s.t === 'read' ? `<span class="see">(Help: ${w})</span>` : w
  }).join('').trim()
}
export const TABLE_HEAD = ['Button or setting', 'What it does', 'At the start'] as const

function blockHtml(b: Block, n: GuideNames, pictures: Record<string, string>): string {
  const t = (s: string): string => inlineHtml(s, n)
  switch (b.t) {
    case 'h3': return `<h2>${t(b.text)}</h2>`
    case 'h4': return `<h3>${t(b.text)}</h3>`
    case 'note': return `<div class="tip">${t(b.text)}</div>`
    case 'copy': return `<pre>${esc(b.text)}</pre>`
    case 'write': return `<div class="write"><span>${t(b.text)}</span><i></i></div>`
    case 'steps': return `<ol>${b.items.map((i) => `<li>${t(i)}</li>`).join('')}</ol>`
    case 'list': return `<ul>${b.items.map((i) => `<li>${t(i)}</li>`).join('')}</ul>`
    case 'checks': return `<ul class="checks">${b.items.map((i) => `<li><span class="box"></span><span>${t(i)}</span></li>`).join('')}</ul>`
    case 'table': {
      const cols = Math.max(...b.rows.map((r) => r.length))
      return `<table><thead><tr>${TABLE_HEAD.slice(0, cols).map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${b.rows.map((r) => `<tr>${Array.from({ length: cols }, (_, i) => (i ? `<td>${t(r[i] ?? '')}</td>` : `<td class="${r[0].startsWith('(') ? 'about' : 'name'}">${t(rowTitle(r[0]))}</td>`)).join('')}</tr>`).join('')}</tbody></table>`
    }
    case 'picture': return pictures[b.file] ? `<figure><img src="${pictures[b.file]}" alt=""><figcaption>${t(b.text)}</figcaption></figure>` : ''
    default: return `<p>${t(b.text)}</p>`
  }
}

export interface BookPrint extends GuideNames {
  church: string; version: string; printedAt?: Date
  /** The pictures, by file name, as data: addresses. */
  pictures?: Record<string, string>
  /** The sheet each part starts on, by its anchor. Only known after the book was laid out once. */
  pages?: ReadonlyMap<string, number>
}
interface Part { anchor: string; num: string; title: string; chapter: number }

/** The parts of the manual with their numbers: chapter 2, part 3 is "2.3". */
export function bookParts(book: Book, n: GuideNames): Part[] {
  return book.chapters.flatMap((c, i) => {
    let k = 0
    return [{ anchor: c.id, num: String(i + 1), title: c.title, chapter: i }, ...c.blocks.flatMap((b, at) => (b.t === 'h3' ? [{ anchor: `${c.id}-${at}`, num: `${i + 1}.${++k}`, title: plainText(b.text, n), chapter: i }] : []))]
  })
}
/** Every button and setting of the tables, A to Z, with the parts that explain it. */
export function bookIndex(book: Book, n: GuideNames): { name: string; at: string[] }[] {
  const all = new Map<string, { name: string; at: string[] }>()
  for (const c of book.chapters) {
    let anchor = c.id
    c.blocks.forEach((b, i) => {
      if (b.t === 'h3') anchor = `${c.id}-${i}`
      if (b.t === 'table') for (const row of b.rows) for (const raw of rowNames(row[0])) {
        const name = plainText(raw, n), key = name.toLowerCase(), e = all.get(key) ?? { name, at: [] }
        if (!e.at.includes(anchor)) e.at.push(anchor)
        all.set(key, e)
      }
    })
  }
  return [...all.values()].sort((a, b) => a.name.localeCompare(b.name, 'en'))
}

/** A book as a printable page: a cover with the contents and every chapter on a new sheet, or one chapter alone. No scripts, no outside files. */
export function bookHtml(book: Book, only: string | null, p: BookPrint): string {
  const chapters = only ? book.chapters.filter((c) => c.id === only) : book.chapters
  const day = (p.printedAt ?? new Date()).toLocaleDateString('en-US', { dateStyle: 'long' })
  const parts = book.reference ? bookParts(book, p) : [], partOf = new Map(parts.map((x) => [x.anchor, x]))
  const sheet = (a: string): string => (p.pages?.get(a) ? String(p.pages.get(a)) : '')
  const to = (a: string, text: string, cls = ''): string => `<a href="#${a}"${cls ? ` class="${cls}"` : ''}>${text}</a>`
  const contents = book.reference
    ? `</section><section class="contents"><h1>Contents</h1>${parts.map((x) => to(x.anchor, `<span class="n">${x.num}</span><span class="t">${esc(x.title)}</span><i></i><span class="g">${sheet(x.anchor)}</span>`, x.num.includes('.') ? 'part' : 'whole')).join('')}`
    : `<ol class="toc">${chapters.map((c) => `<li><b>${esc(c.title)}</b><span>${esc(c.when)}</span></li>`).join('')}</ol>`
  const foot = `<p class="foot">LeurCast ${esc(p.version)} · ${esc(day)}. The keys are the ones set on this computer. The same ${book.name} is in LeurCast: press ? and choose ${book.tab}.</p>`
  const cover = only ? '' : `<section class="cover"><div class="brand">LeurCast</div><h1>${esc(book.title)}</h1>${p.church ? `<div class="church">${esc(p.church)}</div>` : ''}
<p class="lead">${esc(book.lead)}</p>
${book.reference ? foot + contents : contents + foot}</section>`
  const body = chapters.map((c, i) => `<section class="chapter"${book.reference ? ` id="${c.id}"` : ''}><header><h1>${only ? '' : `<span class="num">${i + 1}</span>`}${esc(c.title)}</h1><div class="when">${esc(c.when)}</div></header>${c.blocks.map((b, at) => {
    const part = b.t === 'h3' ? partOf.get(`${c.id}-${at}`) : undefined
    return part ? `<h2 id="${part.anchor}"><span class="num">${part.num}</span>${inlineHtml((b as { text: string }).text, p)}</h2>` : blockHtml(b, p, p.pictures ?? {})
  }).join('\n')}</section>`).join('\n')
  const seen = (at: string[]): string => {
    const used = new Set<string>()
    return at.map((a) => { const w = sheet(a) || partOf.get(a)?.num || ''; if (used.has(w)) return ''; used.add(w); return to(a, w) }).filter(Boolean).join(', ')
  }
  const index = book.reference && !only ? `<section class="index"><h1>Index</h1><p>Every button and setting in the tables${p.pages ? ', with its page' : ', with the number of its part'}.</p><div>${bookIndex(book, p).map((e) => `<p>${esc(e.name)} <span>${seen(e.at)}</span></p>`).join('')}</div></section>` : ''
  return `<!doctype html><html lang="en"${isRtl(p.lang) ? ' data-ui="rtl"' : ''}><head><meta charset="utf-8"><title>LeurCast ${esc(book.title.toLowerCase())}</title><style>${CSS}</style></head><body>${cover}${body}${index}</body></html>`
}
const CSS = `
*{box-sizing:border-box}
body{font:10.8pt/1.4 "Segoe UI",system-ui,sans-serif;color:#161a22;margin:0}
section+section{break-before:page}
h1{font-size:23pt;line-height:1.15;margin:0}
h2{font-size:14pt;margin:13px 0 4px;color:#14509c;break-after:avoid}
h3{font-size:12pt;margin:14px 0 4px;break-after:avoid}
p{margin:0 0 8px;break-inside:avoid}
a{color:inherit;text-decoration:none}
.chapter header{border-bottom:3px solid #1f6fd6;padding-bottom:8px;margin-bottom:12px}
.num{display:inline-block;min-width:1.5em;padding-right:.35em;color:#1f6fd6}
h2 .num{min-width:2.4em}
.when{margin-top:4px;color:#525b6b;font-size:11pt}
ol,ul{margin:0 0 7px;padding-left:1.7em;break-inside:avoid}
.toc,.toc li{break-inside:auto}
li{margin:2px 0;break-inside:avoid}
kbd{font:600 10pt "Segoe UI",system-ui,sans-serif;border:1px solid #8a94a6;border-radius:4px;padding:0 5px;background:#f3f5f9;white-space:nowrap}
.see{color:#525b6b;font-size:10pt}
.tip{border-left:4px solid #e0a100;background:#fff8e1;padding:7px 11px;margin:9px 0;break-inside:avoid}
.checks{list-style:none;padding:0}
.checks li{display:flex;gap:10px;align-items:flex-start;margin:3px 0}
.box{flex:none;width:14px;height:14px;border:1.6px solid #161a22;border-radius:3px;margin-top:3px}
.write{display:flex;align-items:flex-end;gap:10px;margin:11px 0;break-inside:avoid}
.write i{flex:1;border-bottom:1px solid #525b6b}
table{width:100%;border-collapse:collapse;margin:6px 0 12px;font-size:10pt}
thead{display:table-header-group}
tr{break-inside:avoid}
th{text-align:left;background:#e8f0fb;color:#14509c;font-weight:600}
th,td{border:1px solid #c9d1de;padding:4px 8px;vertical-align:top}
td.name{width:27%;font-weight:600}
td.about{width:27%;color:#525b6b}
td:nth-child(3),th:nth-child(3){width:17%}
table kbd{font-size:9pt}
figure{margin:10px 0 12px;break-inside:avoid;text-align:center}
figure img{max-width:100%;max-height:118mm;border:1px solid #c9d1de;border-radius:6px}
figcaption{margin-top:3px;font-size:9.5pt;color:#525b6b}
.contents h1,.index h1{border-bottom:3px solid #1f6fd6;padding-bottom:8px;margin-bottom:12px}
.contents a{display:flex;align-items:baseline;gap:8px;margin:3px 0;break-inside:avoid}
.contents .whole{font-weight:700;margin-top:12px;font-size:12pt;break-after:avoid}
.contents .part{padding-left:1.6em}
.contents .n{min-width:2.2em;color:#1f6fd6}
.contents i{flex:1;border-bottom:1px dotted #8a94a6}
.contents .g{min-width:1.6em;text-align:right}
.index>div{columns:3;column-gap:22px;font-size:9.5pt}
.index>div p{margin:0 0 3px;padding-left:1em;text-indent:-1em}
.index span{color:#14509c}
.cover{padding-top:42mm}
.cover h1{font-size:34pt;margin:4px 0 10px}
.brand{font-size:15pt;font-weight:700;color:#1f6fd6}
.church{font-size:17pt}
.lead{font-size:13pt;color:#525b6b;margin:10px 0 26px}
.toc{font-size:12pt;padding-left:1.5em}
.toc li{margin:7px 0}.toc span{display:block;color:#525b6b;font-size:10.5pt}
.foot{margin-top:26px;color:#525b6b;font-size:9.5pt}
`
/** The line at the foot of each sheet; Chromium fills in the numbers. */
export const bookFooter = (book: Book): string => `<div style="width:100%;font:8pt sans-serif;color:#667;padding:0 14mm;display:flex;justify-content:space-between"><span>LeurCast · ${book.title}</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`
