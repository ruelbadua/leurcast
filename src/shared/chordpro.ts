/**
 * Round 187: a song as a ChordPro file, for the chord apps musicians use. Only standard directives are written, and every part has its
 * name as the label, so reading the file back (foreignSongs.ts, parseChordPro) gives the same parts, slides and chords. The format has
 * no place for a second language, slide looks or arrangements: those stay in LeurCast's own song file.
 */
import { INLINE_CHORD } from './chords'
import type { SongInput, SongSection } from './types'

const oneLine = (s: string): string => s.replace(/\s+/g, ' ').replace(/\{/g, '(').replace(/\}/g, ')').trim()

/** Words in square brackets that are not a chord ("[Softly]") would be read as one, and a "#" at the start as a remark: an unseen character in front of it prevents that. */
function words(line: string): string {
  const kept = new Set([...line.matchAll(INLINE_CHORD)].map((m) => m.index))
  return line.replace(/\[([^\]]*)\]/g, (all, inner: string, at: number) => (kept.has(at) ? all : `(${inner})`))
    .replace(/\{/g, '(').replace(/\}/g, ')').trimEnd().replace(/^\s*#/, '\u200B#')
}

const partOf = (s: SongSection): 'chorus' | 'bridge' | 'verse' => (s.kind === 'chorus' || s.kind === 'bridge' ? s.kind : 'verse')

export function toChordPro(song: SongInput): string {
  const out = [`{title: ${oneLine(song.title)}}`]
  const add = (name: string, value: string | undefined): void => { const v = oneLine(value ?? ''); if (v) out.push(`{${name}: ${v}}`) }
  add('artist', song.author)
  add('key', song.key)
  add('copyright', song.copyright)
  const ccli = oneLine(song.ccliNumber)
  if (ccli) out.push(`{meta: ccli ${ccli}}`)
  for (const t of song.tags.split(',')) { const v = oneLine(t); if (v) out.push(`{meta: tag ${v}}`) }
  for (const s of song.sections) {
    const part = partOf(s), label = oneLine(s.label.replace(/[[\]]/g, '')) || oneLine(s.kind)
    const slides = s.slides.map((x) => x.body.replace(/\r\n?/g, '\n').split('\n').filter((l) => l.trim()).map(words).join('\n')).filter(Boolean)
    out.push('', `{start_of_${part}: ${label}}`, ...(slides.length ? [slides.join('\n\n')] : []), `{end_of_${part}}`)
  }
  return `${out.join('\n')}\n`
}
