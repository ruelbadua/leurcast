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

interface Placed { at: number; chord: string }
/** The chords of a line that has nothing else in it, and where they stand; null for any other line. */
function chordsOf(line: string): Placed[] | null {
  const found: Placed[] = []
  for (const m of line.matchAll(/\S+/g)) {
    if (BETWEEN.test(m[0])) continue
    // [G] and (G), and chords written against each other or a bar: |G or [G][C]
    const bits = [...m[0].matchAll(/[^[\]|]+/g)]
    for (const b of bits) {
      const chord = b[0].replace(/^\((.+)\)$/, '$1').replace(/[,*]+$/, '')
      if (!parseChord(chord)) return null
      found.push({ at: m.index + b.index, chord })
    }
  }
  return found.length ? found : null
}
/** A single letter may be a word ("A"); two chords, or one with a sign, may not. */
const sure = (c: Placed[]): boolean => c.length > 1 || c[0].chord.length > 1
export const isChordLine = (line: string): boolean => { const c = chordsOf(line); return !!c && sure(c) }
export const hasChordLines = (text: string): boolean => text.split('\n').some((l) => isChordLine(l))

export interface Joined {
  text: string
  /** Chord lines that had no words below them (an intro, an instrumental): they are left out. */
  alone: number
  /** The spaces that said where the chords stand were lost on the way: they need a look. */
  rough: boolean
}
/** Puts the chords of chord lines into the words below them. Words are never changed; without chord lines the text stays as it is. */
export function joinChords(text: string): Joined {
  const lines = text.replace(/\r\n?/g, '\n').replace(/[\u00a0\u2007\u202f]/g, ' ').replace(/\t/g, '    ').split('\n')
  if (!lines.some((l) => isChordLine(l))) return { text, alone: 0, rough: false }
  const words = (l: string | undefined): boolean => l !== undefined && !!l.trim() && !chordsOf(l) && !parseHeader(l)
  const out: string[] = []
  let alone = 0, rough = false
  for (let i = 0; i < lines.length; i++) {
    const c = chordsOf(lines[i]), below = lines[i + 1]
    if (!c || (!sure(c) && !words(below))) { out.push(lines[i]); continue }
    if (!words(below)) { alone++; continue }
    if (!hasAnyChords(below)) {
      if (c.length > 1 && !/\s{2}/.test(lines[i].trim()) && below.trim().length > lines[i].trim().length * 2) rough = true
      out.push(buildLine({ text: below, chords: c }))
    } else out.push(below)
    i++
  }
  return { text: out.join('\n').replace(/\n{3,}/g, '\n\n'), alone, rough }
}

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
  // The latest part of that name; "Chorus" alone also means "Chorus 1" when there is only one kind of it.
  const find = (label: string): string[] | null => {
    const want = plain(label), same = parts.filter((p) => plain(p.label) === want)
    if (same.length) return same[same.length - 1].body
    if (/\d/.test(want)) return null
    const kind = kindFromLabel(want), like = parts.filter((p) => kindFromLabel(plain(p.label)) === kind)
    return kind !== 'custom' && kind !== 'verse' && new Set(like.map((p) => plain(p.label))).size === 1 ? like[0].body : null
  }
  lines.forEach((l, i) => {
    const again = AGAIN.exec(l.trim())
    if (again) { close(i); const label = (again[1] ?? again[2]).replace(/\b([a-z])/g, (c) => c.toUpperCase()); out.push({ at: i, label, body: find(label), header: false }); return }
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
