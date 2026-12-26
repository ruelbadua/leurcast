/**
 * Round 181: looking for lyrics on the web from the Songs page. The search engine's own page is shown as it is, in a browser view
 * inside LeurCast; nothing is read from it except the words the operator selects or copies there. This file is the part without any
 * screen: search addresses, tidying what was selected, and saying why a page did not load.
 */
import { parseHeader } from './lyrics'

export type SearchEngine = 'google' | 'bing' | 'duckduckgo'
export const SEARCH_ENGINES: { id: SearchEngine; label: string; url: string }[] = [
  { id: 'google', label: 'Google', url: 'https://www.google.com/search?q=' },
  { id: 'bing', label: 'Bing', url: 'https://www.bing.com/search?q=' },
  { id: 'duckduckgo', label: 'DuckDuckGo', url: 'https://duckduckgo.com/?q=' }
]
export const isSearchEngine = (x: unknown): x is SearchEngine => SEARCH_ENGINES.some((e) => e.id === x)
export const MAX_QUERY = 200, MAX_PICKED = 20_000

/** Title, artist or a few words, with "lyrics" added when it is not there. Null when there is nothing to look for. */
export function searchUrl(engine: SearchEngine, query: string, noAds = false): string | null {
  const q = query.replace(/\s+/g, ' ').trim().slice(0, MAX_QUERY)
  if (!q) return null
  return SEARCH_ENGINES.find((e) => e.id === engine)!.url + encodeURIComponent(/\blyrics?\b/i.test(q) ? q : `${q} lyrics`) + (noAds && engine === 'duckduckgo' ? '&k1=-1' : '') // DuckDuckGo's own setting for a page without advertisements
}
/** Only ordinary web pages are opened in the panel. */
export function isWebPage(url: string): boolean {
  try { const u = new URL(url); return (u.protocol === 'https:' || u.protocol === 'http:') && !u.username && !u.password } catch { return false }
}
/** A page of results (or the search engine's own start page), not a page with a song. */
export function isResultsPage(url: string): boolean {
  try { const u = new URL(url); return (/(^|\.)google\.[a-z.]+$/.test(u.hostname) || /(^|\.)(bing|duckduckgo)\.com$/.test(u.hostname)) && !/^(sites|books|docs|drive)\./.test(u.hostname) } catch { return false }
}
export const hostOf = (url: string): string => { try { return new URL(url).hostname.replace(/^www\./, '') } catch { return '' } }

/** Round 190. `ads`: leave advertisements out. `auto`: the song on a result is looked up as soon as the result is opened. */
export interface LyricsOptions { ads: boolean; auto: boolean }
export const isLyricsOptions = (x: unknown): x is LyricsOptions => typeof x === 'object' && x !== null && typeof (x as LyricsOptions).ads === 'boolean' && typeof (x as LyricsOptions).auto === 'boolean'

export interface LyricsPage {
  url: string; title: string; loading: boolean; canBack: boolean; canForward: boolean
  /** A page is there to be shown (it may still be loading the rest). */
  ready: boolean
  /** Why the page did not load, in words; `offline`: there is no internet at all. */
  problem: { text: string; offline: boolean } | null
}
export const NO_PAGE: LyricsPage = { url: '', title: '', loading: false, canBack: false, canForward: false, ready: false, problem: null }

/** What a failed load means (Chromium's error numbers). Null: not a failure, the page was left for another. */
export function loadProblem(code: number, desc: string, url: string): LyricsPage['problem'] {
  if (code === -3) return null
  const host = hostOf(url) || 'The page'
  if (code === -106 || code === -21) return { offline: true, text: 'This computer has no internet connection.' }
  if (code === -105 || code === -137) return { offline: true, text: `${host} was not found. Check the internet connection.` }
  if ([-100, -101, -102, -104, -109, -111, -130, -324].includes(code)) return { offline: false, text: `${host} could not be reached. The internet connection may be weak, or a network filter blocks it.` }
  if (code === -7 || code === -118) return { offline: false, text: `${host} took too long to answer.` }
  if (code <= -200 && code > -300) return { offline: false, text: `The security certificate of ${host} was not accepted, so the page was not opened. A network filter can cause this.` }
  if (code === -20 || code === -27 || code === -30) return { offline: false, text: `${host} refused to be shown here. Open it in your own browser instead.` }
  return { offline: false, text: `${host} did not load (${desc || code}).` }
}

const NOISE = /^(\d*\s*embed|you might also like|see .{1,60} live|get tickets as low as .*|source:\s.*|lyrics (provided|licensed|powered) by.*|\d+ contributors?.*|translations)$/i
const CREDIT = /^(?:songwriters?|written by|writers?|authors?|composers?)\s*:?\s+(.{2,150})$/i
/** Tidies selected words without changing any of them: line breaks and gaps stay, "(Chorus)" and "[Verse 1: Name]" become headings. */
const RIGHTS = /^(?:copyright\b|©|\(c\)\s*\d{4}|℗).{3,300}$/i
export function cleanLyrics(raw: string): { text: string; author: string; copyright: string; ccli: string } {
  let author = '', copyright = '', ccli = ''
  const lines = raw.slice(0, MAX_PICKED).replace(/\r\n?|\u2028|\u2029/g, '\n').replace(/[\u00a0\u2007\u202f]/g, ' ').replace(/[\u200b-\u200d\u2060\ufeff]/g, '').split('\n').map((l) => l.replace(/[ \t]+/g, ' ').trim())
  const full = lines.filter(Boolean).length
  let seen = 0
  const out = lines.flatMap((l) => {
    if (!l) return ['']
    seen++
    const no = /\bccli\s*(?:song)?\s*(?:#|no\.?|number)?\s*:?\s*(\d{3,9})\b/i.exec(l)
    if (no && !/licen[cs]e/i.test(l)) { ccli ||= no[1]; if (!RIGHTS.test(l)) return [] }
    if (RIGHTS.test(l)) { copyright ||= l; return [] }
    if (/^ccli\b/i.test(l) || /^all rights reserved\.?$/i.test(l)) return []
    if (NOISE.test(l)) return []
    const c = seen > full - 4 || seen <= 3 ? CREDIT.exec(l) : null
    if (c) { author ||= c[1].replace(/\s*\/\s*/g, ', ').trim(); return [] }
    // "Chorus x2": the name of a part, with how often it is sung
    const times = /^[[({]?((?:pre[\s-]?chorus|chorus|refrain|verse|bridge|tag|ending|outro)(?:\s*\d+)?)\s*[([]?(x\s?\d+|\d+\s?x)[)\]]?[)\]}]?:?$/i.exec(l)
    if (times && parseHeader(times[1])) return ['', `[${parseHeader(times[1])!.label} ${times[2].replace(/\s/g, '')}]`]
    const inner = /^[[({](.{1,60})[\])}]:?$/.exec(l)?.[1] ?? l, h = parseHeader(inner.split(/\s*[:–—|-]\s+/)[0].replace(/:$/, ''))
    return h && (inner !== l || !/\s[:–—|-]\s/.test(l)) && h.kind !== 'custom' ? ['', `[${h.label}]`] : [l]
  })
  return { text: out.join('\n').replace(/\n{3,}/g, '\n\n').replace(/(\[[^\]\n]+\])\n\n/g, '$1\n').trim(), author, copyright, ccli }
}
export const hasHeadings = (text: string): boolean => text.split('\n').some((l) => parseHeader(l))
/** For words without headings: the part that comes back is the chorus, the others are Verse 1, 2, … */
export function markSections(text: string): string {
  if (hasHeadings(text)) return text
  const parts = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean), key = (p: string): string => p.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
  const times = new Map<string, number>()
  for (const p of parts) times.set(key(p), (times.get(key(p)) ?? 0) + 1)
  const most = Math.max(0, ...times.values()), chorus = most > 1 ? [...times].find(([, n]) => n === most)![0] : null
  let v = 0
  const named = new Map<string, string>()
  return parts.map((p) => {
    const k = key(p), name = named.get(k) ?? (k === chorus ? 'Chorus' : `Verse ${++v}`)
    named.set(k, name)
    return `[${name}]\n${p}`
  }).join('\n\n')
}
/** A title to start from: what was searched for, without "lyrics". */
export function titleFrom(query: string): string {
  const t = query.replace(/\b(song\s+)?lyrics?\b/gi, ' ').replace(/["“”]/g, '').replace(/\s+/g, ' ').trim()
  return t && t === t.toLowerCase() ? t.replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase()) : t
}

/**
 * Runs in the page when "Use selected text" is pressed: the selected words with the line breaks and the gaps between verses as they
 * are seen (many pages make the gap with spacing alone, which copying loses). Words a page does not let people select are left out.
 */
export const READ_SELECTION = `(() => {
  const s = getSelection(); if (!s || !s.rangeCount || s.isCollapsed) return '';
  const out = []; let prev = null, breaks = 0;
  const block = (n) => { let e = n.parentElement; while (e && getComputedStyle(e).display.startsWith('inline')) e = e.parentElement; return e; };
  for (let i = 0; i < s.rangeCount; i++) {
    const r = s.getRangeAt(i), root = r.commonAncestorContainer;
    const w = document.createTreeWalker(root.nodeType === 3 ? root.parentNode : root, 5);
    for (let n = w.nextNode(); n && out.length < 5000; n = w.nextNode()) {
      if (!r.intersectsNode(n)) continue;
      if (n.nodeType === 1) { if (n.tagName === 'BR') breaks++; continue; }
      let t = n.data;
      if (n === r.endContainer) t = t.slice(0, r.endOffset);
      if (n === r.startContainer) t = t.slice(r.startOffset);
      const css = getComputedStyle(n.parentElement);
      if (css.userSelect === 'none' || css.visibility === 'hidden') continue;
      const pre = css.whiteSpace.startsWith('pre'); if (!pre) t = t.replace(/[ \\t\\r\\n\\f]+/g, ' ');
      if (!t.trim() && !/\\n/.test(t)) { if (out.length && breaks === 0 && t) out.push(pre ? t : ' '); continue; }
      const q = document.createRange(); q.selectNodeContents(n); const rects = q.getClientRects(); if (!rects.length) continue;
      const b = block(n), a = rects[0], z = rects[rects.length - 1];
      if (prev) {
        if (b !== prev.b) breaks = Math.max(1, breaks);
        if (breaks) out.push(breaks > 1 || a.top - prev.bottom > a.height * 0.75 ? '\\n\\n' : '\\n');
      }
      out.push(!pre && (breaks || !prev) ? t.replace(/^ +/, '') : t); prev = { b, bottom: z.bottom }; breaks = 0;
    }
  }
  return out.join('').slice(0, ${MAX_PICKED});
})()`
