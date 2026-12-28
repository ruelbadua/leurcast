import { en } from './i18n/en'
import { translate, type Key } from './i18n'
import { ACTION_BY_ID, type ActionId, type Bindings } from './shortcuts'
import { PLACES, type PlaceId } from './helpCenter'

/**
 * Round 211: the plain-text format of everything LeurCast explains: the help topics, the operator handbook and the user manual.
 * The words are in src/guide/*.md, away from the program; src/guide/README.md says how to write them. The same reader serves the
 * screen, the PDF and the tests, and names of keys, buttons and pages are filled in from the app, so they follow every change.
 */

export type Seg =
  | { t: 'text' | 'bold'; text: string }
  | { t: 'key'; id: string } // {key:next}: the key as it is set on this computer
  | { t: 'ui'; key: string } // {ui:ctl.goLive}: a button by its name in the language of the app
  | { t: 'at'; place: string } // {at:settings:audio}: where a page is
  | { t: 'show'; topic: string } // {show:audio-settings}: a Show me button
  | { t: 'read'; topic: string } // {read:lip-sync}: a link to a help topic
  | { t: 'try'; tutorial: string } // {try:first-song}: a button that starts a tutorial
export type Block =
  | { t: 'p' | 'note' | 'h3' | 'h4' | 'write' | 'copy'; text: string }
  | { t: 'steps' | 'list' | 'checks'; items: string[] }
  | { t: 'table'; rows: string[][] } // Round 213: name | what it does | how it starts
  | { t: 'picture'; text: string; file: string } // Round 213: a picture of the app, with its words

const TOKEN = /\*\*(?=\S)(.+?)(?<=\S)\*\*|\{(key|ui|at|show|read|try):([A-Za-z0-9.:-]+)\}/g

export function parseInline(text: string): Seg[] {
  const out: Seg[] = []
  let last = 0
  for (const m of text.matchAll(TOKEN)) {
    if (m.index > last) out.push({ t: 'text', text: text.slice(last, m.index) })
    if (m[1] !== undefined) out.push({ t: 'bold', text: m[1] })
    else if (m[2] === 'key') out.push({ t: 'key', id: m[3] })
    else if (m[2] === 'ui') out.push({ t: 'ui', key: m[3] })
    else if (m[2] === 'at') out.push({ t: 'at', place: m[3] })
    else if (m[2] === 'try') out.push({ t: 'try', tutorial: m[3] })
    else out.push({ t: m[2] as 'show' | 'read', topic: m[3] })
    last = m.index + m[0].length
  }
  if (last < text.length) out.push({ t: 'text', text: text.slice(last) })
  return out
}

/** A file saved on Windows has other line ends, and an editor may put a mark at its start; neither may show. */
export const guideLines = (raw: string): string[] => raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n').map((l) => l.trimEnd())

const ITEM: [RegExp, 'steps' | 'list' | 'checks'][] = [[/^\d+\. +/, 'steps'], [/^\[ ?\] +/, 'checks'], [/^- +/, 'list']]
const PICTURE = /^!\[(.+)\]\(([a-z0-9-]+\.webp)\)$/
const cells = (s: string): string[] => s.split(/ +\| +/).map((c) => c.trim())
const LINE: [RegExp, 'h4' | 'h3' | 'note' | 'write'][] = [[/^### +/, 'h4'], [/^## +/, 'h3'], [/^> +/, 'note'], [/^_{3} +/, 'write']]

export function parseBlocks(lines: string[]): Block[] {
  const out: Block[] = []
  let open: Block | null = null // the paragraph or list the next line belongs to
  for (const line of lines) {
    if (!line.trim()) { open = null; continue }
    const item = ITEM.find(([re]) => re.test(line)), one = LINE.find(([re]) => re.test(line))
    const picture = PICTURE.exec(line)
    if (picture) { out.push({ t: 'picture', text: picture[1], file: picture[2] }); open = null }
    else if (/^= +/.test(line)) { // a line of a table of buttons and settings
      const row = cells(line.replace(/^= +/, ''))
      if (open?.t === 'table') open.rows.push(row)
      else { open = { t: 'table', rows: [row] }; out.push(open) }
    } else if (/^\| ?/.test(line)) { // words to copy keep their lines
      const text = line.replace(/^\| ?/, '')
      if (open?.t === 'copy') open.text += `\n${text}`
      else { open = { t: 'copy', text }; out.push(open) }
    } else if (item) {
      const text = line.replace(item[0], '')
      if (open && open.t === item[1]) (open as { items: string[] }).items.push(text)
      else { open = { t: item[1], items: [text] }; out.push(open) }
    } else if (one) { out.push({ t: one[1], text: line.replace(one[0], '') }); open = null }
    else if (open?.t === 'table') { const row = open.rows[open.rows.length - 1], more = cells(line); row[row.length - 1] += ` ${more[0]}`; row.push(...more.slice(1)) }
    else if (open && 'items' in open) open.items[open.items.length - 1] += ` ${line.trim()}`
    else if (open) open.text += ` ${line.trim()}`
    else { open = { t: 'p', text: line.trim() }; out.push(open) }
  }
  return out
}
export const blockTexts = (b: Block): string[] => ('items' in b ? b.items : b.t === 'table' ? b.rows.flat() : [b.text])

/** The names in the first column of a table: "Undo / Redo" are two. One in round brackets, "(green tick)", describes something without a name. */
export const rowNames = (cell: string): string[] => (cell.startsWith('(') ? [] : cell.split(' / ').map((x) => x.trim()))
export const rowTitle = (cell: string): string => cell.replace(/^\((.*)\)$/, '$1')

// ---------------------------------------------------------------- names filled in by the app

export interface GuideNames { lang: string; keys: Bindings }
const KEY_NAMES: Record<string, string> = { ArrowRight: 'Right arrow', ArrowLeft: 'Left arrow', ArrowUp: 'Up arrow', ArrowDown: 'Down arrow', PageDown: 'Page Down', PageUp: 'Page Up', Period: 'Period (.)' }
export const keyName = (combo: string): string => combo.split('+').map((k) => KEY_NAMES[k] ?? k).join('+')
/** The keys of an action as they are now: "Space, Right arrow or Page Down". */
export const keyNames = (id: string, keys: Bindings): string[] => (keys[id as ActionId] ?? []).map(keyName)
export function keysText(id: string, keys: Bindings): string {
  const all = keyNames(id, keys)
  return all.length === 0 ? 'no key' : all.length === 1 ? all[0] : `${all.slice(0, -1).join(', ')} or ${all[all.length - 1]}`
}
export const placeText = (place: string, lang: string): string => (PLACES[place as PlaceId] ?? []).map((n) => ('key' in n ? translate(lang, n.key) : n.text)).join(' › ')

/** A piece as plain words: for the PDF, the search and the tests. `titleOf` gives the title of a help topic. */
export function segText(s: Seg, n: GuideNames, titleOf: (id: string) => string = () => ''): string {
  switch (s.t) {
    case 'text': case 'bold': return s.text
    case 'key': return keysText(s.id, n.keys)
    case 'ui': return translate(n.lang, s.key as Key)
    case 'at': return placeText(s.place, n.lang)
    case 'read': { const w = titleOf(s.topic); return w ? `“${w}”` : '' }
    case 'show': case 'try': return ''
  }
}
export const plainText = (text: string, n: GuideNames, titleOf?: (id: string) => string): string => parseInline(text).map((s) => segText(s, n, titleOf)).join('').replace(/ {2,}/g, ' ').trim()

/** What is wrong in a text, in words that say what to correct. The tests print these with the name of the file. */
export function guideProblems(texts: string[], isTopic: (id: string) => boolean, canShow: (id: string) => boolean, isTutorial: (id: string) => boolean = () => true): string[] {
  const out: string[] = []
  for (const text of texts) {
    for (const s of parseInline(text)) {
      if (s.t === 'key' && !(s.id in ACTION_BY_ID)) out.push(`{key:${s.id}} is not a key action (see src/shared/shortcuts.ts)`)
      if (s.t === 'ui' && !(s.key in en)) out.push(`{ui:${s.key}} is not a name in src/shared/i18n/en.ts`)
      if (s.t === 'at' && !(s.place in PLACES)) out.push(`{at:${s.place}} is not a place (see PLACES in src/shared/helpCenter.ts)`)
      if (s.t === 'read' && !isTopic(s.topic)) out.push(`{read:${s.topic}} is not a help topic`)
      if (s.t === 'try' && !isTutorial(s.tutorial)) out.push(`{try:${s.tutorial}} is not a tutorial`)
      if (s.t === 'show' && !canShow(s.topic)) out.push(`{show:${s.topic}} is not a help topic with a place to point at`)
    }
    const rest = text.replace(TOKEN, '')
    if (/\{(key|ui|at|show|read|try)\b|\*\*/.test(rest)) out.push(`a { } or ** is not closed in: ${text.slice(0, 80)}`)
  }
  return out
}
