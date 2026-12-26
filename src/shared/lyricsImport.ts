/**
 * Round 182: "Import this song". The page the operator has open is read once, when they press the button; this file finds the words of
 * the song among everything else on it, says what looks unsure, and turns the words into slides. No screen and no network in here.
 */
import { cleanLyrics, hostOf, MAX_PICKED } from './lyricsSearch'
import { hasAnyChords, stripChords } from './chords'
import { isChordLine, joinChords, repeatsIn, wordsOnly } from './chordLines'
import { ALT_SPLIT, parseHeader, type ParsedSection } from './lyrics'
import { newPresSlide } from './slideElements'
import type { PresSlide, TextFormat } from './types'

/** One line of the page as it is seen. */
export interface PageLine {
  t: string
  /** Empty space above it, in line heights (-1: the first line). */
  g: number
  /** Everything it is inside of, outermost first, and what kind of block holds it (tag and class). */
  p: number[]; s: string
  /** The same line with its spaces, where they say something (chords above the words). */
  r?: string
  a?: 1 // a link
  h?: 1 // a heading
  u?: 1 // the page does not let it be selected
  x?: 1 // hidden on the page
  b?: 1 // a button
}
export interface RawPage { url: string; title: string; h1: string; og: string; site: string; song: string; artist: string; lines: PageLine[]; /** Blocks the page itself calls lyrics, by class. */ hints: Record<string, number[]>; cut: boolean }

export interface FoundSong {
  text: string; title: string; author: string; copyright: string; ccli: string; url: string
  /** What the operator should look at before importing: the words may not be complete. */
  doubts: string[]
}
export type ReadResult = { ok: true; song: FoundSong } | { ok: false; why: string }

const MORE = /^(\W*)(show|read|see|view|load|unlock|expand)\s+(more|all|full|the full|entire|rest)\b.*/i
const REPEAT = /[([](?:.*\b)?(?:repeat|\d\s?x|x\s?\d|bis)\b.*[)\]]|^\s*repeat\b/im
const EDGE = /^(lyrics?|song lyrics|share|print|print lyrics|download|email|tweet|copy|save|advertisement|sponsored|full lyrics|the lyrics|submit corrections?|report.*|correct these lyrics|rate this.*|comments?.*|\d+(\.\d+)?|by .{2,60})$/i
const verse = (l: PageLine): boolean => l.t.length <= 90
const bare = (s: string): string => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
const isHeader = (t: string): boolean => { const h = parseHeader(t); return !!h && (h.kind !== 'custom' || /^\[/.test(t)) }

/** The words of the song on the page, or why there are none to bring in. */
export function findLyrics(raw: RawPage, query = ''): ReadResult {
  const host = hostOf(raw.url) || 'This page', seen = raw.lines.filter((l) => !l.x && !l.b)
  const groups = new Map<string, { in: (l: PageLine) => boolean; hint: boolean }>()
  const hinted = new Set(Object.values(raw.hints).flat())
  for (const [k, ids] of Object.entries(raw.hints)) { const set = new Set(ids); groups.set(`c${k}`, { in: (l) => l.p.some((i) => set.has(i)), hint: true }) }
  const count = new Map<number, number>()
  for (const l of seen) for (const i of l.p) count.set(i, (count.get(i) ?? 0) + 1)
  for (const [i, n] of count) if (n >= 4) groups.set(`n${i}`, { in: (l) => l.p.includes(i), hint: hinted.has(i) })
  let best: { lines: PageLine[]; score: number; hint: boolean } | null = null
  for (const g of groups.values()) {
    const lines = seen.filter(g.in)
    let score = 0
    lines.forEach((l, i) => {
      if (isHeader(l.t)) score += 1
      else if (l.t.length > 140) score -= 4
      else if (l.h) score -= 1
      else if (l.a && !g.hint) score -= 1.5
      else if (verse(l)) score += (l.g >= 0.75 || l.g < 0) && (lines[i + 1]?.g ?? 9) >= 0.75 ? 0.3 : 1 // a line all by itself counts little
    })
    if (g.hint) score *= 1.25
    // Of two that are as good, the smaller one: it has less around the song.
    if (score > 0 && (!best || score > best.score * 1.02 || (score > best.score * 0.98 && lines.length < best.lines.length))) best = { lines, score: Math.max(score, best && score > best.score * 0.98 ? best.score : 0), hint: g.hint }
  }
  const none = `The words of a song were not found on ${host}. Drag over them and press “Use selected text”, or try another result.`
  if (!best) return { ok: false, why: none }
  let lines = best.lines.filter((l) => isHeader(l.t) || (!l.h && (best.hint || !l.a)))
  if (lines.filter((l) => l.u).length > lines.length / 2) return { ok: false, why: `${host} does not allow its words to be copied, so LeurCast does not take them. Try another result, or type the words yourself.` }

  // Chords the page keeps in blocks of their own belong to the words right below them.
  const taken = new Set(lines), over = seen.filter((l, i) => !taken.has(l) && isChordLine(l.r ?? l.t) && taken.has(seen[i + 1]))
  if (over.length) { const all = new Set([...lines, ...over]); lines = seen.filter((l) => all.has(l)) }

  // Gaps: a page that spaces every line needs a bigger space to be a new verse.
  const gaps = lines.slice(1).map((l) => l.g).sort((a, b) => a - b), usual = gaps.length ? gaps[Math.floor(gaps.length / 2)] : 0
  const gap = (l: PageLine): boolean => l.g > (usual >= 0.6 ? usual * 1.4 + 0.1 : 0.75)
  let blocks: PageLine[][] = []
  lines.forEach((l, i) => { if (i === 0 || gap(l) || isHeader(l.t)) blocks.push([]); blocks[blocks.length - 1].push(l) })
  // What stands around the song: single lines at either end that are not in the kind of block the verses are in.
  const kinds = new Map<string, number>()
  for (const b of blocks) if (b.length > 1) for (const l of b) kinds.set(l.s, (kinds.get(l.s) ?? 0) + 1)
  const names = [raw.title, raw.h1, raw.og, raw.song, raw.artist].map(bare).filter(Boolean)
  const stray = (b: PageLine[] | undefined): boolean => !!b && b.length === 1 && !isHeader(b[0].t) && (EDGE.test(b[0].t) || names.includes(bare(b[0].t)) || (kinds.size > 0 && !kinds.has(b[0].s)))
  while (stray(blocks[0])) blocks = blocks.slice(1)
  while (stray(blocks[blocks.length - 1]) && !/copyright|©|ccli|writ|author|songwriter/i.test(blocks[blocks.length - 1][0].t)) blocks = blocks.slice(0, -1)
  lines = blocks.flat()
  const joined = blocks.map((b) => b.map((l) => l.r ?? l.t).join('\n')).join('\n\n'), chords = joinChords(joined)
  const c = cleanLyrics(chords.text), words = wordsOnly(c.text).split('\n').filter((l) => l && !parseHeader(l))
  if (words.length < 4 || words.join(' ').length < 60) return { ok: false, why: none }

  const doubts: string[] = [], first = lines[0].p
  let inside = 0
  while (inside < first.length && lines.every((l) => l.p[inside] === first[inside])) inside++
  inside = Math.max(0, inside - 1)
  // Looked at: what the page itself calls the lyrics, or what the verses are directly in (there only blocks like theirs count as words).
  const called = first.findIndex((i, k) => k <= inside && hinted.has(i)), at = called >= 0 ? called : Math.max(0, inside - 1), styles = new Set(lines.map((l) => l.s))
  const near = raw.lines.filter((l) => l.p[at] === first[at])
  if (near.filter((l) => l.x && l.t.length > 12 && (called >= 0 || l.p[inside] === first[inside] || styles.has(l.s))).length > 1 || near.some((l) => (l.b || l.a) && MORE.test(l.t))) doubts.push('Part of the song seems to be folded away on the page. Open it there (for example “Show more”), then import again.')
  if (/(…|\.\.\.)$/.test(words[words.length - 1])) doubts.push('The words end with “…”: this may be only a part of the song.')
  else if (words.length < 8) doubts.push(`Only ${words.length} lines were found. Check that the song is complete.`)
  if (raw.cut || joined.length > MAX_PICKED) doubts.push('The page is very long, and not all of it was read. Check the end of the song.')
  if (chords.alone) doubts.push('Chords without words (an intro or an interlude) were left out.')
  if (chords.rough) doubts.push('The page does not say exactly where the chords belong. Check them in the chord editor after importing.')
  if (REPEAT.test(c.text) && !repeatsIn(c.text).fill.length) doubts.push('The page marks parts to be repeated instead of writing them out. LeurCast does not guess: copy those parts where you sing them again.')
  return { ok: true, song: { text: c.text, ...songName(raw, query, c.author), copyright: c.copyright, ccli: c.ccli, url: raw.url, doubts } }
}

/** Title and artist, from what the page says about itself. */
export function songName(raw: Pick<RawPage, 'title' | 'h1' | 'og' | 'site' | 'song' | 'artist'>, query: string, author = ''): { title: string; author: string } {
  const tidy = (s: string): string => s.replace(/\s+/g, ' ').replace(/\s*[|•·].*$/, '').replace(new RegExp(`\\s*[-–—]\\s*${raw.site.replace(/[^\p{L}\p{N}]/gu, '.') || '\\b\\B'}\\s*$`, 'iu'), '').replace(/[([]?\b(song\s+)?lyrics?\b[)\]]?(?!\s+by\b)/gi, ' ').replace(/\s+/g, ' ').replace(/^[\s–—:-]+|[\s–—:-]+$/g, '').trim()
  let title = tidy(raw.song), artist = raw.artist.trim()
  const h1 = tidy(raw.h1)
  for (const s of [h1, tidy(raw.og), tidy(raw.title)]) {
    if (title && artist) break
    const by = /^(.+?)\s+(?:lyrics\s+)?by\s+(.+)$/i.exec(s), cut = by ? null : /^(.+?)\s+[-–—]\s+(.+)$/.exec(s)
    if (by) { title ||= by[1]; artist ||= by[2] }
    else if (cut) {
      // "Artist - Title" is the usual order; the heading or the search says when it is the other way round.
      const q = ` ${bare(query)} `, has = (x: string): boolean => q.includes(` ${bare(x)} `)
      const flip = bare(cut[1]) === bare(title || h1) || bare(cut[2]) === bare(artist) || (has(cut[1]) && !has(cut[2]))
      title ||= flip ? cut[1] : cut[2]; artist ||= flip ? cut[2] : cut[1]
    }
  }
  title ||= h1 || tidy(raw.og) || tidy(raw.title)
  return { title: title.replace(/^["“'‘]|["”'’]$/g, '').slice(0, 200), author: (author || artist).slice(0, 200) }
}

// ---------- Slides ----------

/** What it costs to turn the slide after line `a`: nothing at the end of a sentence, much in the middle of one. */
function breakCost(a: string, b: string): number {
  if (hasAnyChords(a + b)) { a = stripChords(a).trim(); b = stripChords(b).trim() }
  const end = a.replace(/["”'’)\]]+$/, '')
  if (/[.!?]$/.test(end)) return 0
  if (/^\p{Ll}/u.test(b.replace(/^["“'‘(]+/, ''))) return 2.5
  return /[;:—–-]$/.test(end) ? 0.4 : /,$/.test(end) ? 1 : 0.6
}
/** Cuts one verse into slides of at most `max` lines: as few slides as possible, about as full as each other, and no phrase torn apart. */
export function splitVerse(lines: string[], max: number): string[][] {
  const n = lines.length, m = Math.min(12, Math.max(1, Math.floor(max) || 4)), k = Math.ceil(n / m)
  if (k <= 1) return n ? [lines] : []
  const even = n / k, cost: number[][] = Array.from({ length: k + 1 }, () => Array<number>(n + 1).fill(Infinity)), from: number[][] = cost.map(() => Array<number>(n + 1).fill(0))
  cost[0][0] = 0
  for (let s = 1; s <= k; s++) for (let e = 1; e <= n; e++) for (let b = Math.max(0, e - m); b < e; b++) {
    if (cost[s - 1][b] === Infinity) continue
    const len = e - b, c = cost[s - 1][b] + (len - even) ** 2 * 0.5 + (len === 1 && m > 1 ? 3 : 0) + (e < n ? breakCost(lines[e - 1], lines[e]) + (e % 2 ? 0.3 : 0) : 0)
    if (c < cost[s][e]) { cost[s][e] = c; from[s][e] = b }
  }
  const out: string[][] = []
  for (let s = k, e = n; s > 0; s--) { out.unshift(lines.slice(from[s][e], e)); e = from[s][e] }
  return out
}

/** The words as sections and slides. Every line stays, in its order; verses too short for a slide of their own share one. */
export function slidesFromLyrics(text: string, max: number, join = true): ParsedSection[] {
  const parts: { kind: string; label: string; named: boolean; verses: string[][] }[] = []
  let verses: string[] = []
  const flush = (): void => {
    if (!verses.length) return
    let p = parts[parts.length - 1]
    if (!p?.named) { p = { kind: 'verse', label: '', named: false, verses: [] }; parts.push(p) }
    p.verses.push(verses); verses = []
  }
  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    const h = parseHeader(raw)
    if (h) { flush(); parts.push({ ...h, named: true, verses: [] }) } else if (!raw.trim()) flush()
    else verses.push(raw.trimEnd())
  }
  flush()
  const two = (v: string[]): boolean => v.some((l) => ALT_SPLIT.test(l)), small = Math.max(1, Math.floor(max / 2))
  const packed = (vs: string[][]): string[][] => vs.reduce<string[][]>((out, v) => {
    const last = out[out.length - 1]
    if (join && last && !two(last) && !two(v) && last.length + v.length <= max && Math.min(last.length, v.length) <= small) last.push(...v)
    else out.push([...v])
    return out
  }, [])
  const out: ParsedSection[] = []
  const add = (kind: string, label: string, vs: string[][]): void => {
    if (!vs.length) return // named without words: no blank slide; the import window says so
    const slides: string[] = [], alts: string[] = []
    for (const v of vs) {
      const cut = v.findIndex((l) => ALT_SPLIT.test(l))
      if (cut >= 0) { slides.push(v.slice(0, cut).join('\n')); alts.push(v.slice(cut + 1).filter((l) => !ALT_SPLIT.test(l)).join('\n')) }
      else for (const s of splitVerse(v, max)) { slides.push(s.join('\n')); alts.push('') }
    }
    out.push({ kind, label, slides, ...(alts.some(Boolean) ? { alts } : {}) })
  }
  const used = new Set(parts.filter((p) => p.named).map((p) => p.label.toLowerCase()))
  let v = 0
  // Without headings every verse is a section, as when lyrics are pasted.
  for (const p of parts) if (p.named) add(p.kind, p.label, packed(p.verses)); else for (const one of packed(p.verses)) { do v++; while (used.has(`verse ${v}`)); add('verse', `Verse ${v}`, [one]) }
  return out
}
const allLines = (s: string): string[] => s.split('\n').map((l) => l.trim()).filter((l) => l && !ALT_SPLIT.test(l))
/** True when the slides have every line of the text, once each and in its order. */
export function nothingLost(text: string, sections: ParsedSection[]): boolean {
  const a = allLines(text).filter((l) => !parseHeader(l)), b = sections.flatMap((s) => s.slides.flatMap((x, i) => [...allLines(x), ...allLines(s.alts?.[i] ?? '')]))
  return a.length === b.length && a.every((l, i) => l === b[i])
}

/** One text size for the whole song: the largest (up to 100%) at which every slide fits, with whole lines where that stays easy to read. */
export function sizeForSong(sections: ParsedSection[], f: Pick<TextFormat, 'lineHeight' | 'margin'>): number {
  const room = (100 - 2 * f.margin) / 100, unit = 100 * 13 // 100% text is 1/13 of the screen's height
  const texts = sections.flatMap((s) => s.slides.map((x, i) => [...allLines(wordsOnly(x)), ...allLines(s.alts?.[i] ?? '')])).filter((l) => l.length)
  const wide = Math.max(1, ...texts.flat().map((l) => l.length)), across = (unit * (16 / 9) * room * 0.96) / 0.55
  const fits = (pc: number): boolean => texts.every((ls) => ls.reduce((n, l) => n + Math.ceil((l.length * pc) / across), 0) * f.lineHeight * pc <= unit * room * 0.94)
  let size = Math.min(100, Math.floor(across / wide))
  if (size < 70) size = 70 // very long lines: rather turn them over than make the whole song small
  while (size > 30 && !fits(size)) size--
  return size
}

/** The same slides for a presentation: one text box each, grouped by section. `own`: the box carries the text style itself (slides that go into a presentation with another look). */
export function presentationSlides(sections: ParsedSection[], newId: () => string, f: TextFormat, own: boolean, from: string): PresSlide[] {
  let first = true
  const m = Math.min(30, Math.max(0, f.margin)), format = own ? { align: f.align, fontScale: f.fontScale, lineHeight: f.lineHeight, vAlign: f.vAlign } : null
  return sections.flatMap((s) => s.slides.map((body, i) => {
    const slide = newPresSlide('text', newId, s.slides.length > 1 ? `${s.label} (${i + 1})` : s.label), alt = s.alts?.[i]
    slide.elements = [{ ...slide.elements[0], x: m, y: m, w: 100 - 2 * m, h: 100 - 2 * m, text: alt ? `${body}\n\n${alt}` : body, format }]
    slide.group = s.label
    if (first && from) slide.notes = `Words from ${from}`
    first = false
    return slide
  }))
}

/**
 * Runs in the page when "Import this song" is pressed: every line as it is seen, with what it is inside of. It reads only what is drawn
 * (hidden words are only counted), changes nothing and sends nothing anywhere.
 */
export const READ_PAGE = `(() => {
  const SKIP = 'script,style,noscript,template,nav,footer,aside,form,select,textarea,svg,figure,iframe,video,audio,[role=navigation],[role=banner],[role=contentinfo],[role=complementary],[role=dialog],[aria-hidden=true],ins,sup';
  const AWAY = /(^|[-_\\s])(ads?|advert\\w*|sponsor\\w*|share|sharing|social|related|recommend\\w*|comments?|breadcrumbs?|cookies?|consent|newsletter|promo|sidebar|menu|toolbar|player|popup|modal|banner)([-_\\s]|$)/i;
  const LYR = /lyric|songtext|song-text|paroles|letra|liedtext/i;
  const ids = new Map(), hints = {}, lines = []; let next = 0, cut = false, prev = null, cur = null, breaks = 0, empty = 0, lead = '';
  const idOf = (e) => { if (!ids.has(e)) { ids.set(e, next++); const c = (e.getAttribute('class') || '') + ' ' + (e.id || '') + ' ' + (e.getAttribute('itemprop') || '') + ' ' + [...e.attributes].map((a) => a.name).filter((n) => n.startsWith('data-')).join(' '); if (LYR.test(c) && e !== document.body && e !== document.documentElement) (hints[e.tagName + '.' + (e.getAttribute('class') || '')] ||= []).push(ids.get(e)); } return ids.get(e); };
  const css = new Map(), look = (e) => { if (!css.has(e)) css.set(e, getComputedStyle(e)); return css.get(e); };
  const away = new Map(), gone = (e) => { if (!e || e === document.body) return false; if (!away.has(e)) away.set(e, e.matches(SKIP) || AWAY.test((e.getAttribute('class') || '') + ' ' + (e.id || '')) && !LYR.test((e.getAttribute('class') || '') + ' ' + (e.id || '')) || gone(e.parentElement)); return away.get(e); };
  const NAME = /^\\[?[A-G][#b]?(maj|min|dim|aug|sus|add|[mM0-9#b+°ø(),-])*(\\/[A-G][#b]?)?\\]?$/;
  const CH = /(^|[-_\\s])chords?([-_\\s]|$)/i, isCh = (e) => { for (let x = e, i = 0; x && i < 3; x = x.parentElement, i++) if (CH.test(x.getAttribute('class') || '') || x.hasAttribute('data-chord')) return x.textContent.trim().length < 14 ? x : null; return null; };
  // Pages that put every word in a box with its chord on top: the box is not a line, the row it stands in is.
  const sig = (e) => e.tagName + '.' + (e.getAttribute('class') || '').trim(), boxes = new Set(), apart = (e) => { const p = e.parentElement; if (!p || p === document.body || e.textContent.trim().length > 60) return false; const d = look(e).display, f = look(p); return /^inline-(block|flex|grid|table)/.test(d) || f.display.includes('flex') && !f.flexDirection.startsWith('column'); };
  for (const c of [...document.querySelectorAll('[class*=chord i],[data-chord]')].slice(0, 6000)) { if (!NAME.test(c.textContent.trim())) continue; for (let x = c.parentElement, i = 0; x && i < 3; x = x.parentElement, i++) if (apart(x)) { boxes.add(sig(x)); break; } }
  const boxOf = (e) => { if (boxes.size) for (let x = e, i = 0; x && x !== document.body && i < 5; x = x.parentElement, i++) if (boxes.has(sig(x)) && apart(x)) return x; return null; };
  let was = null;
  const push = () => {
    if (cur && cur.t.trim()) {
      const alone = !cur.t.replace(/\\u0001[^\\u0002]*\\u0002/g, '').replace(/[|\\/.:-]/g, '').trim(), marked = cur.t.includes('\\u0001');
      let r = marked ? cur.t.replace(/\\u0001\\s*\\[?([^\\u0002\\]]*)\\]?\\s*\\u0002/g, alone ? '$1' : '[$1]') : cur.t;
      if (!cur.pre) r = r.replace(/[ \\t\\r\\n\\f]+/g, ' ').replace(/^ /, '');
      r = r.replace(/\\s+$/, '').slice(0, 400);
      cur.t = r.replace(/\\s+/g, ' ').trim(); if (r !== cur.t) cur.r = r;
      delete cur.pre; lines.push(cur);
    }
    cur = null;
  };
  const w = document.createTreeWalker(document.body, 5);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    if (lines.length >= 4000) { cut = true; break; }
    if (n.nodeType === 1) { if (n.tagName === 'BR' && !boxOf(n.parentElement)) breaks++; continue; }
    const e = n.parentElement, blank = !n.data.trim(); if (gone(e)) continue;
    const s = look(e), pre = s.whiteSpace.startsWith('pre');
    if (blank && !pre && !cur && !/\\u00a0/.test(n.data)) continue;
    const box = boxOf(e); if (box && blank && (n.data.includes('\\u00a0') || isCh(e))) continue;
    // A chord laid over the words by the page's styles still stands in their line.
    const chord = NAME.test(n.data.trim()) ? isCh(e) : null;
    let b = box ? box.parentElement : chord && chord !== document.body ? chord.parentElement : e; while (b !== document.body && look(b).display.startsWith('inline') && !look(b).display.includes('block')) b = b.parentElement;
    const r = document.createRange(); r.selectNodeContents(n); const q = r.getClientRects(), hid = blank ? !!cur?.x : !q.length || s.visibility === 'hidden' || s.opacity === '0';
    if (blank && !pre) { if (cur && !breaks && prev === b) cur.t += /\\u00a0/.test(n.data) ? n.data : ' '; else if (/\\u00a0/.test(n.data)) { if (cur && (breaks || prev !== b)) { push(); breaks = 0; prev = b; } lead = n.data; } continue; }
    if (box && was && box !== was && prev === b && cur && !breaks && !/\\s$/.test(cur.t)) { const l = was.getBoundingClientRect(), m = box.getBoundingClientRect(), em = parseFloat(s.fontSize) || 16; if (m.left - l.right + (parseFloat(look(was).paddingRight) || 0) + (parseFloat(look(box).paddingLeft) || 0) > em * 0.12) cur.t += ' '; }
    was = box;
    const p = []; for (let x = box ? b : e; x; x = x.parentElement) p.unshift(idOf(x));
    const parts = chord ? ['\\u0001' + n.data + '\\u0002'] : pre ? n.data.split(/\\r?\\n/) : [n.data], top = q.length ? q[0].top : 0, tall = q.length ? q[0].height || 16 : 16;
    if (prev !== b) empty = 0;
    parts.forEach((t, i) => {
      if (i > 0) { if (cur) push(); else empty++; lead = ''; } else if (cur && (breaks || prev !== b || !!cur.x !== hid)) { push(); lead = ''; } else if (!cur && prev !== b) lead = '';
      if (cur) { cur.t += t; if (q.length) cur.z = q[q.length - 1].bottom; return; }
      if (!t.trim()) { lead += t; return; }
      const last = lines[lines.length - 1], space = Math.round(Math.min(50, Math.max(0, (top - (last?.z ?? top)) / tall)) * 100) / 100;
      cur = { t: lead + t, pre, p, s: b.tagName + '.' + (b.getAttribute('class') || '').trim(), g: !last ? -1 : i > 0 ? empty : Math.max(empty, space), z: q.length ? q[q.length - 1].bottom : undefined };
      empty = 0; lead = '';
      if (e.closest('a[href]')) cur.a = 1; if (e.closest('h1,h2,h3,h4,h5,h6')) cur.h = 1; if (e.closest('button,[role=button],summary')) cur.b = 1; if (hid) cur.x = 1;
      if (s.userSelect === 'none' || s.webkitUserSelect === 'none') cur.u = 1;
    });
    prev = b; breaks = 0;
  }
  push(); for (const l of lines) delete l.z;
  const meta = (k) => document.querySelector('meta[property="' + k + '"],meta[name="' + k + '"]')?.content || '';
  let song = '', artist = '';
  for (const s of document.querySelectorAll('script[type="application/ld+json"]')) try { const walk = (o) => { if (!o || typeof o !== 'object') return; if (Array.isArray(o)) return o.slice(0, 50).forEach(walk); if (/^Music(Composition|Recording)$/.test(String(o['@type'])) && typeof o.name === 'string') { song ||= o.name; const a = [o.byArtist, o.composer, o.lyricist, o.author].flat().find((x) => x && (typeof x === 'string' || typeof x.name === 'string')); artist ||= typeof a === 'string' ? a : a?.name || ''; } walk(o['@graph']); walk(o.mainEntity); }; walk(JSON.parse(s.textContent)); } catch {}
  const h1 = document.querySelector('h1');
  return JSON.stringify({ url: location.href, title: document.title, h1: h1 ? h1.innerText : '', og: meta('og:title'), site: meta('og:site_name'), song, artist, lines, hints, cut });
})()`

/** What came back from the page, checked: the page is not to be trusted with the shape of it. */
export function parseRawPage(json: unknown): RawPage | null {
  if (typeof json !== 'string' || json.length > 6_000_000) return null
  try {
    const o = JSON.parse(json) as Record<string, unknown>, str = (k: string, n = 300): string => (typeof o[k] === 'string' ? (o[k] as string).slice(0, n) : '')
    const nums = (x: unknown): number[] => (Array.isArray(x) ? x.filter((n): n is number => typeof n === 'number') : [])
    if (!Array.isArray(o.lines)) return null
    const lines = (o.lines as Record<string, unknown>[]).filter((l) => l && typeof l.t === 'string').slice(0, 4000).map((l): PageLine => ({
      t: (l.t as string).slice(0, 400), ...(typeof l.r === 'string' ? { r: l.r.slice(0, 400) } : {}), g: typeof l.g === 'number' ? l.g : 0, p: nums(l.p).slice(0, 80), s: typeof l.s === 'string' ? l.s.slice(0, 300) : '',
      ...(l.a ? { a: 1 } : {}), ...(l.h ? { h: 1 } : {}), ...(l.u ? { u: 1 } : {}), ...(l.x ? { x: 1 } : {}), ...(l.b ? { b: 1 } : {})
    }))
    const hints = Object.fromEntries(Object.entries((o.hints ?? {}) as Record<string, unknown>).slice(0, 200).map(([k, v]) => [k, nums(v)]))
    return { url: str('url', 2000), title: str('title'), h1: str('h1'), og: str('og'), site: str('site', 80), song: str('song', 200), artist: str('artist', 200), lines, hints, cut: o.cut === true }
  } catch { return null }
}
