/**
 * Round 184: looks through a song for what the audience should not see: chord lines standing among the words, "(Repeat Chorus)" as if it
 * were sung, a Chorus with nothing in it although its words are in the song. Says what would change and makes the changed sections; it
 * saves nothing. Slides keep their id, background, format, notes and second language.
 */
import { againIn, isChordLine, joinChords, partNamed, readerOf } from './chordLines'
import type { SongInput, SongSection, SongSlide } from './types'

export type SongFault = 'chords' | 'repeat' | 'empty'
export interface SongChange { label: string; before: string; after: string }
export interface SongFix { faults: Record<SongFault, number>; changes: SongChange[]; rough: boolean; sections: SongSection[] }

const lastLine = (body: string): number => { const l = body.split('\n'); let i = l.length - 1; while (i >= 0 && !l[i].trim()) i--; return i }

export function checkSong(song: Pick<SongInput, 'sections' | 'arrangements'>, newId: () => string): SongFix | null {
  const faults: Record<SongFault, number> = { chords: 0, repeat: 0, empty: 0 }, changes: SongChange[] = []
  const read = readerOf(song.sections.flatMap((s) => s.slides.map((x) => x.body)).join('\n\n'))
  const chart = song.sections.some((s) => s.slides.some((x) => x.body.split('\n').some((l) => !/[[\]]/.test(l) && isChordLine(l, read))))
  let rough = false

  // 1. Chords go into the words. A chord line at the end of a slide belongs to the words the next slide starts with.
  const chorded = song.sections.map((sec): SongSection => {
    const bodies = sec.slides.map((s) => s.body), moved = new Set<number>()
    for (let i = 0; i + 1 < bodies.length; i++) {
      const lines = bodies[i].split('\n'), at = lastLine(bodies[i]), next = bodies[i + 1].split('\n').find((l) => l.trim())
      if (at < 0 || !next || !isChordLine(lines[at], read, chart) || /[[\]]/.test(lines[at]) || isChordLine(next, read) || againIn(next)) continue
      bodies[i + 1] = `${lines[at]}\n${bodies[i + 1].replace(/^\s*\n/, '')}`; bodies[i] = lines.slice(0, at).join('\n').trimEnd(); moved.add(i)
    }
    const slides = sec.slides.flatMap((s, i): SongSlide[] => {
      const j = joinChords(bodies[i], true, read, chart), a = s.alt ? joinChords(s.alt, true, read) : null, body = j.text, alt = a ? a.text : s.alt
      if (body === s.body.replace(/\r\n?/g, '\n') && alt === s.alt) return [s]
      faults.chords++; rough ||= j.rough || !!a?.rough
      changes.push({ label: sec.label, before: s.body, after: body })
      // It held nothing but the chords of the next slide.
      if (moved.has(i) && !body.trim() && !alt?.trim()) return []
      return [{ ...s, body, ...(alt === undefined ? {} : { alt }) }]
    })
    return slides.length ? { ...sec, slides } : sec
  })

  // 2. Parts that are only named get their words. Read from the parts as they are now, before any is filled.
  const sung = (s: SongSlide): boolean => !!s.body.trim() && !againIn(s.body)
  const parts = chorded.map((s) => ({ label: s.label, body: s.slides.filter(sung) })).filter((p) => p.body.length)
  const copy = (of: SongSlide[]): SongSlide[] => of.map((s) => ({ ...s, id: newId() }))
  const out: SongSection[] = []
  for (const sec of chorded) {
    if (sec.slides.every((s) => !s.body.trim() && !s.alt?.trim())) {
      const words = partNamed(sec.label, parts)
      if (!words) { out.push(sec); continue }
      faults.empty++; changes.push({ label: sec.label, before: '', after: words.map((s) => s.body).join('\n\n') })

      out.push({ ...sec, slides: copy(words).map((s, i) => (i ? s : { ...s, id: sec.slides[0]?.id ?? s.id })) })
      continue
    }
    const slides: SongSlide[] = []; let after: SongSection | null = null
    sec.slides.forEach((s, i) => {
      const at = lastLine(s.body), lines = s.body.split('\n'), label = at >= 0 ? againIn(lines[at]) : null
      const words = label && !s.alt?.trim() ? partNamed(label, parts.filter((p) => p.body[0] !== s)) : null
      if (!label || !words) { slides.push(s); return }
      const left = lines.slice(0, at).join('\n').trimEnd()
      faults.repeat++; changes.push({ label: sec.label, before: s.body, after: [left, ...words.map((x) => x.body)].filter(Boolean).join('\n\n') })
      if (left) slides.push({ ...s, body: left })
      const more = copy(words)
      // At the end of a part it becomes a part of its own. In the middle, or when arrangements call the parts by name, it stays inside,
      // so that no arrangement loses words.
      if (i === sec.slides.length - 1 && slides.length && !song.arrangements?.length) after = { id: newId(), kind: chorded.find((x) => x.slides.includes(words[0]))?.kind ?? 'chorus', label, slides: more }
      else slides.push(...more)
    })
    out.push({ ...sec, slides })
    if (after) out.push(after)
  }
  return changes.length ? { faults, changes, rough, sections: out } : null
}

/** What was found, in a few words. */
export function faultsText(f: Record<SongFault, number>): string {
  const n = (c: number, one: string, many: string): string[] => (c ? [c === 1 ? one : `${c} ${many}`] : [])
  return [
    ...n(f.chords, 'chords shown as words on 1 slide', 'slides show chords as words'),
    ...n(f.repeat, '1 “repeat” note shown as words', '“repeat” notes shown as words'),
    ...n(f.empty, '1 part without its words', 'parts without their words')
  ].join(' · ')
}

export interface SongCheckItem { id: number; title: string; author: string; updatedAt: string; faults: Record<SongFault, number>; rough: boolean; changes: SongChange[] }
export interface SongCheckResult { songs: number; items: SongCheckItem[]; undo: number }
export interface SongFixResult { fixed: number; skipped: string[]; undo: number }
