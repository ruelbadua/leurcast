/**
 * Round 183: chord sheets as they are found on the web and in papers, with the chords in a line of their own above the words. LeurCast
 * keeps chords inside the words (`[G]Amazing`): the musicians see them on the stage screen, the audience never does. A chord line left
 * as it is would stand on the audience screen as if it were sung.
 *
 * Also here: parts that are named again without their words ("[Chorus]", "(Repeat Chorus)").
 */
import { buildLine, hasAnyChords, parseChord, stripChords } from './chords'
import { kindFromLabel, parseHeader } from './lyrics'

/** What may stand between the chords of a chord line: bars, dashes, repeats, "no chord". */
const BETWEEN = /^(\|+:?|:?\|+|[-–—/.%:,*]+|\(?x\d+\)?|\(?\d+x\)?|\(?n\.?c\.?\)?)$/i

// ---------- Chord names of other countries (Round 184) ----------

/** A chord as it is written there, in the letters LeurCast uses; null when it is no chord. */
export type Reader = (token: string) => string | null
const letters: Reader = (t) => (parseChord(t) ? t : null)
const GERMAN: Record<string, string> = { h: 'B', b: 'Bb', cis: 'C#', dis: 'D#', fis: 'F#', gis: 'G#', ais: 'A#', des: 'Db', es: 'Eb', ges: 'Gb', as: 'Ab', his: 'C', ces: 'B' }
const LATIN: Record<string, string> = { do: 'C', re: 'D', ré: 'D', mi: 'E', fa: 'F', sol: 'G', la: 'A', si: 'B' }
const reader = (root: string, name: (r: string) => string): Reader => {
  const re = new RegExp(String.raw`^(${root})([#b]?)([^/]*)(?:/(${root})([#b]?))?$`)
  return (t) => {
    const m = re.exec(t)
    if (!m) return null
    // "a" is A minor in German books; in Do-Re-Mi writing "La-" is.
    const small = m[1] === m[1].toLowerCase() && !/^m(?!aj)/.test(m[3]) ? 'm' : ''
    const out = `${name(m[1])}${m[2]}${small}${m[3].replace(/^-/, 'm')}${m[4] ? `/${name(m[4])}${m[5]}` : ''}`
    return parseChord(out) ? out : null
  }
}
/** H is B, and B is B flat: only in a text where an H (or Fis, Cis…) shows that it is written that way. */
const german = reader('[CDFGA]is|[DG]es|[CDFGA](?!is)|Ces|His|Es|As|[EHB]|[cdfga]is|[acdefgh]', (r) => GERMAN[r.toLowerCase()] ?? r.toUpperCase())
const latin = reader('Do|R[eé]|Mi|Fa|Sol|La|Si', (r) => LATIN[r.toLowerCase()])

interface Placed { at: number; chord: string }
/** The chords of a line that has nothing else in it, and where they stand; null for any other line. */
function chordsOf(line: string, read: Reader): Placed[] | null {
  const found: Placed[] = []
  for (const m of line.matchAll(/\S+/g)) {
    if (BETWEEN.test(m[0])) continue
    // [G] and (G), and chords written against each other or a bar: |G or [G][C]
    for (const b of m[0].matchAll(/[^[\]|]+/g)) {
      const chord = read(b[0].replace(/^\((.+)\)$/, '$1').replace(/[,*]+$/, ''))
      if (!chord) return null
      found.push({ at: m.index + b.index, chord })
    }
  }
  if (!found.length) return null
  // "La la la" and "Do Re Mi" are sung: plain names of notes count only when they stand apart, as chords do.
  if (read === latin && found.every((c) => c.chord.length === 1) && (found.length > 1 && (new Set(found.map((c) => c.chord)).size === 1 || !/\S\s{2,}\S/.test(line)))) return null
  return found
}
/** A single letter may be a word ("A"); two chords, or one with a sign, may not. */
const sure = (c: Placed[]): boolean => c.length > 1 || c[0].chord.length > 1
const MARK = /\[([^[\]\s]{1,12})\]/g
/** How the chords of this text are written. */
export function readerOf(text: string): Reader {
  const lines = text.split('\n'), marks = [...text.matchAll(MARK)].map((m) => m[1])
  const g = (t: string): boolean => /(^|[/[|(\s])(H|h(?=[\s\]|/)]|$)|[CDFGA]is|[cdfga]is)/.test(t)
  if (lines.some((l) => { const c = g(l) ? chordsOf(l, german) : null; return !!c && c.length > 1 && !chordsOf(l, letters) }) || (marks.length > 1 && marks.some((m) => /^(H|[CDFGA]is)/.test(m) && german(m)))) return german
  if (lines.some((l) => { const c = chordsOf(l, latin); return !!c && sure(c) && !(c.length === 1 && !/\d/.test(l)) }) || marks.filter((m) => latin(m)).length > 1) return latin
  return letters
}
/** `read`: how the chords of the whole song are written, when the line is only a part of it. `lone`: a single letter counts too, in a song that has chord lines. */
export const isChordLine = (line: string, read = readerOf(line), lone = false): boolean => { const c = chordsOf(line, read); return !!c && (lone || sure(c)) }
/** Chord lines the audience would see: chords with words below them, or not in square brackets. */
export const hasChordLines = (text: string): boolean => joinChords(text, true).text !== text.replace(/\r\n?/g, '\n')

export interface Joined {
  text: string
  /** Chord lines that had no words below them (an intro, an instrumental) and were left out. */
  alone: number
  /** The spaces that said where the chords stand were lost on the way: they need a look. */
  rough: boolean
}
/**
 * Puts the chords of chord lines into the words below them. Words are never changed; without chord lines the text stays as it is.
 * `keep`: chords without words stay, in brackets, so the musicians still have them.
 */
export function joinChords(text: string, keep = false, read = readerOf(text), lone = false): Joined {
  const asIs = { text, alone: 0, rough: false }
  const spaced = text.replace(/\r\n?/g, '\n').replace(/[\u00a0\u2007\u202f]/g, ' ').replace(/\t/g, '    ')
  const lines = (read === letters ? spaced : spaced.replace(MARK, (m: string, c: string) => { const r = read(c); return r && !(read === latin && c.toLowerCase() === c) ? `[${r}]` : m })).split('\n')
  const at = lines.map((l) => { const c = chordsOf(l, read) ?? (read === letters ? null : chordsOf(l, letters)); return c && !parseHeaderOnly(l) ? c : null })
  if (!at.some((c) => c && (lone || sure(c)))) return read === letters || lines.join('\n') === spaced ? asIs : { ...asIs, text: lines.join('\n') }
  const words = (i: number): boolean => i < lines.length && !!lines[i].trim() && !at[i] && !parseHeader(lines[i])
  const out: string[] = []
  let alone = 0, rough = false
  for (let i = 0; i < lines.length; i++) {
    const c = at[i], below = lines[i + 1]
    if (!c || (!sure(c) && !words(i + 1))) { out.push(lines[i]); continue }
    if (!words(i + 1)) {
      if (keep && c.length > 1) out.push(c.map((x) => `[${x.chord}]`).join(' '))
      else alone++
      continue
    }
    if (!hasAnyChords(below)) {
      if (c.length > 1 && !/\s{2}/.test(lines[i].trim()) && below.trim().length > lines[i].trim().length * 2) rough = true
      out.push(buildLine({ text: below, chords: c }))
    } else out.push(below)
    i++
  }
  return { text: out.join('\n').replace(/\n{3,}/g, '\n\n'), alone, rough }
}
/** `[Verse]` is a name; `[G]` with nothing else is read as one too when it stands alone, but `[Am7]` is a chord. */
const parseHeaderOnly = (l: string): boolean => { const h = parseHeader(l); return !!h && h.kind !== 'custom' }

/** The words alone, as the audience sees them. A line that held only chords goes with them. */
export function wordsOnly(text: string): string {
  if (!hasAnyChords(text)) return text
  return text.split('\n').flatMap((l) => {
    if (parseHeader(l) && !isChordLine(l)) return [l]
    const w = stripChords(l)
    if (w === l) return [l]
    return w.trim() ? [w.replace(/ {2,}/g, ' ').trim()] : []
  }).join('\n')
}

// ---------- Parts that come again ----------

const PART = String.raw`(?:pre[\s-]?chorus|chorus|refrain|verse|bridge|tag|ending|outro)(?:\s*\d+)?`
const TIMES = String.raw`(?:\s*[([]?(?:x\s?\d+|\d+\s?x|(?:two|three|\d+) times|twice)[)\]]?)?`
const AGAIN = new RegExp(String.raw`^[([{]?\s*(?:(?:repeat|back to|sing)\s+(?:the\s+)?(${PART})(?:\s+again)?|(${PART})\s+(?:again|repeats?))${TIMES}\s*[)\]}]?[.:]?$`, 'i')
const plain = (label: string): string => label.toLowerCase().replace(new RegExp(`${TIMES}$`, 'i'), '').replace(/^refrain/, 'chorus').replace(/[\s-]+/g, ' ').trim()

/** The words of the latest part of that name; "Chorus" alone also means "Chorus 1" when there is only one kind of it. */
export function partNamed<T>(label: string, parts: { label: string; body: T }[]): T | null {
  const want = plain(label), same = parts.filter((p) => plain(p.label) === want)
  if (same.length) return same[same.length - 1].body
  if (/\d/.test(want)) return null
  const kind = kindFromLabel(want), like = parts.filter((p) => kindFromLabel(plain(p.label)) === kind)
  return kind !== 'custom' && kind !== 'verse' && new Set(like.map((p) => plain(p.label))).size === 1 ? like[0].body : null
}
/** "(Repeat Chorus)": the name of the part, or null for any other line. */
export function againIn(line: string): string | null { const m = AGAIN.exec(line.trim()); return m ? (m[1] ?? m[2]).replace(/\b([a-z])/g, (c) => c.toUpperCase()) : null }

interface Part { head: number; end: number; label: string; body: string[] }
/** Every place where a part is named without its words, and the words that belong there (null: they are nowhere above). */
function named(lines: string[]): { at: number; label: string; body: string[] | null; header: boolean }[] {
  const parts: Part[] = [], out: { at: number; label: string; body: string[] | null; header: boolean }[] = []
  let cur: Part | null = null
  const close = (end: number): void => {
    if (!cur) return
    cur.end = end
    cur.body = lines.slice(cur.head + 1, end)
    while (cur.body.length && !cur.body[cur.body.length - 1].trim()) cur.body.pop()
    while (cur.body.length && !cur.body[0].trim()) cur.body.shift()
    if (cur.body.length) parts.push(cur)
    else out.push({ at: cur.head, label: cur.label, body: find(cur.label), header: true })
    cur = null
  }
  const find = (label: string): string[] | null => partNamed(label, parts)
  lines.forEach((l, i) => {
    const label = againIn(l)
    if (label) { close(i); out.push({ at: i, label, body: find(label), header: false }); return }
    const h = parseHeader(l)
    if (h) { close(i); cur = { head: i, end: i, label: h.label, body: [] } }
  })
  close(lines.length)
  return out
}
/** Parts named again without words: how many can be written out, and the names of those that cannot. */
export function repeatsIn(text: string): { fill: string[]; empty: string[] } {
  const all = named(text.split('\n'))
  return { fill: all.filter((r) => r.body).map((r) => r.label), empty: all.filter((r) => !r.body).map((r) => r.label) }
}
/** Writes the words of those parts where they are sung again. Once each: how often a part is repeated is up to the operator. */
export function writeRepeats(text: string): string {
  const lines = text.split('\n')
  for (const r of named(lines).filter((x) => x.body).sort((a, b) => b.at - a.at)) {
    const before = r.at > 0 && lines[r.at - 1].trim() ? [''] : [], next = lines[r.at + 1], after = next !== undefined && next.trim() ? [''] : []
    lines.splice(r.at, 1, ...before, r.header ? lines[r.at] : `[${r.label}]`, ...r.body!, ...after)
  }
  return lines.join('\n')
}
