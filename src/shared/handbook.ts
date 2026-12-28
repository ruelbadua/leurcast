import { blockTexts, guideLines, keyNames, parseBlocks, parseInline, plainText, segText, type Block, type GuideNames } from './guide'
import { HELP_TOPICS, type HelpTopic } from './help'
import { isRtl } from './i18n'

/** Round 211: the Live Event Operator Handbook. Its words are in src/guide/handbook/*.md, one file for each chapter. */
export interface Chapter { id: string; title: string; when: string; blocks: Block[]; file: string }

export function parseChapter(raw: string, file = ''): Chapter {
  const lines = guideLines(raw), title = /^# +(.*)$/.exec(lines[0] ?? '')?.[1] ?? ''
  if (title) lines.shift()
  let id = '', when = ''
  for (let m; (m = /^(id|when): *(.*)$/.exec(lines[0] ?? '')); lines.shift()) { if (m[1] === 'id') id = m[2]; else when = m[2] }
  return { id, title, when, blocks: parseBlocks(lines), file }
}
const files = import.meta.glob<string>('../guide/handbook/*.md', { query: '?raw', import: 'default', eager: true })
export const HANDBOOK: Chapter[] = Object.keys(files).sort().map((f) => parseChapter(files[f], f.replace('../', 'src/')))
export const helpTitle = (id: string): string => HELP_TOPICS.find((t) => t.id === id)?.title ?? ''

/** Every heading of the handbook as something the Help search can find: "chapter#number of the block". */
export function handbookSections(n: GuideNames): (HelpTopic & { chapter: Chapter; block: number })[] {
  const out: (HelpTopic & { chapter: Chapter; block: number })[] = []
  for (const chapter of HANDBOOK) {
    let now: (typeof out)[number] | null = null
    chapter.blocks.forEach((b, i) => {
      if (b.t === 'h3' || b.t === 'h4') { now = { id: `${chapter.id}#${i}`, title: plainText(b.text, n), keywords: chapter.title, body: [], blocks: [], chapter, block: i }; out.push(now) }
      else now?.body.push(...blockTexts(b).map((t) => plainText(t, n, helpTitle)))
    })
  }
  return out.filter((s) => s.body.length > 0)
}

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string)

function inlineHtml(text: string, n: GuideNames): string {
  return parseInline(text).map((s) => {
    const w = esc(segText(s, n, helpTitle))
    return s.t === 'key' ? keyNames(s.id, n.keys).map((k) => `<kbd>${esc(k)}</kbd>`).join(' or ') || w : s.t === 'bold' || s.t === 'ui' || s.t === 'at' ? `<b dir="auto">${w}</b>` : s.t === 'read' ? `<span class="see">(Help: ${w})</span>` : w
  }).join('').trim()
}
function blockHtml(b: Block, n: GuideNames): string {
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
    default: return `<p>${t(b.text)}</p>`
  }
}

export interface HandbookPrint extends GuideNames { church: string; version: string; printedAt?: Date }
/** The handbook as a printable page: a cover with the contents and every chapter on a new sheet, or one chapter alone. No scripts, no outside files. */
export function handbookHtml(only: string | null, p: HandbookPrint): string {
  const chapters = only ? HANDBOOK.filter((c) => c.id === only) : HANDBOOK
  const day = (p.printedAt ?? new Date()).toLocaleDateString('en-US', { dateStyle: 'long' })
  const cover = only ? '' : `<section class="cover"><div class="brand">LeurCast</div><h1>Live Event Operator Handbook</h1>${p.church ? `<div class="church">${esc(p.church)}</div>` : ''}
<p class="lead">From preparing the service to switching everything off.</p>
<ol class="toc">${chapters.map((c) => `<li><b>${esc(c.title)}</b><span>${esc(c.when)}</span></li>`).join('')}</ol>
<p class="foot">LeurCast ${esc(p.version)} · ${esc(day)}. The keys are the ones set on this computer. The same handbook is in LeurCast: press ? and choose Handbook.</p></section>`
  const body = chapters.map((c, i) => `<section class="chapter"><header><h1>${only ? '' : `<span class="num">${i + 1}</span>`}${esc(c.title)}</h1><div class="when">${esc(c.when)}</div></header>${c.blocks.map((b) => blockHtml(b, p)).join('\n')}</section>`).join('\n')
  return `<!doctype html><html lang="en"${isRtl(p.lang) ? ' data-ui="rtl"' : ''}><head><meta charset="utf-8"><title>LeurCast operator handbook</title><style>
*{box-sizing:border-box}
body{font:10.8pt/1.4 "Segoe UI",system-ui,sans-serif;color:#161a22;margin:0}
section+section{break-before:page}
h1{font-size:23pt;line-height:1.15;margin:0}
h2{font-size:14pt;margin:13px 0 4px;color:#14509c;break-after:avoid}
h3{font-size:12pt;margin:14px 0 4px;break-after:avoid}
p{margin:0 0 8px;break-inside:avoid}
.chapter header{border-bottom:3px solid #1f6fd6;padding-bottom:8px;margin-bottom:12px}
.num{display:inline-block;min-width:1.5em;color:#1f6fd6}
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
.cover{padding-top:42mm}
.cover h1{font-size:34pt;margin:4px 0 10px}
.brand{font-size:15pt;font-weight:700;color:#1f6fd6}
.church{font-size:17pt}
.lead{font-size:13pt;color:#525b6b;margin:10px 0 26px}
.toc{font-size:12pt;padding-left:1.5em}
.toc li{margin:7px 0}.toc span{display:block;color:#525b6b;font-size:10.5pt}
.foot{margin-top:26px;color:#525b6b;font-size:9.5pt}
</style></head><body>${cover}${body}</body></html>`
}
/** The line at the foot of each sheet; Chromium fills in the numbers. */
export const HANDBOOK_FOOTER = '<div style="width:100%;font:8pt sans-serif;color:#667;padding:0 14mm;display:flex;justify-content:space-between"><span>LeurCast · Live Event Operator Handbook</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>'
