import { referenceForVerses } from './bibleRef'
import { COMPARE_AREA, fitVersions, MAX_VERSIONS } from './compareFit'
import { DEFAULT_FORMAT, resolveFormat } from './format'
import { layoutElements } from './slideElements'
import type { BibleOptions, BibleVerse, PlaylistSlide, SlideElement, TextFormat } from './types'

/**
 * The text size (percent) that fits `chars` characters into a box of `boxW` × `boxH` percent of a `aspect` (w/h) screen, never larger
 * than `max`. The renderer draws 100% text at a height of 1/13 of the screen; an average character is about half as wide as it is tall.
 */
export function fitScale(chars: number, breaks: number, lineHeight: number, max: number, boxW = 84, boxH = 64, aspect = 16 / 9): number {
  const h = 1000
  const w = h * aspect
  const W = (w * boxW) / 100
  const H = (h * boxH) / 100 * 0.9 // a little room to spare
  // Lines needed at font size f: chars × 0.52f / W plus the forced line breaks; they must fit in H.
  // Solve (chars × 0.52 f / W + breaks) × lineHeight × f ≤ H for f.
  const a = (chars * 0.52 * lineHeight) / W
  const b = breaks * lineHeight
  const f = (-b + Math.sqrt(b * b + 4 * a * H)) / (2 * a)
  const pct = Math.floor((f / (h / 13)) * 100)
  return Math.max(30, Math.min(max, pct))
}

/** Splits text into pieces no longer than `max`, at sentence, clause or word boundaries. Nothing is ever dropped. */
export function splitText(text: string, max: number): string[] {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (clean.length <= max) return [clean]
  const out: string[] = []
  let rest = clean
  while (rest.length > max) {
    const window = rest.slice(0, max + 1)
    let cut = Math.max(window.lastIndexOf('. '), window.lastIndexOf('? '), window.lastIndexOf('! ')) + 1
    if (cut < max * 0.4) cut = Math.max(window.lastIndexOf('; '), window.lastIndexOf(': '), window.lastIndexOf(', ')) + 1
    if (cut < max * 0.4) cut = window.lastIndexOf(' ')
    if (cut <= 0) cut = max
    out.push(rest.slice(0, cut).trim())
    rest = rest.slice(cut).trim()
  }
  if (rest) out.push(rest)
  return out
}

interface Chunk { verse: BibleVerse; text: string; first: boolean }

/** Round 190: the versions to show with `main`, in order, without repeats. */
export function comparedVersions(o: Pick<BibleOptions, 'parallel' | 'parallelMore'>, main: string): string[] {
  return [...new Set([o.parallel, ...(o.parallelMore ?? [])].filter((v): v is string => !!v && v !== main))].slice(0, MAX_VERSIONS - 1)
}
/** A verse in one of the versions shown with the first. */
export const versionText = (v: BibleVerse, name: string, o: Pick<BibleOptions, 'parallel'>): string => ((name === o.parallel ? v.alt : v.alts?.[name]) ?? '').trim()

/**
 * The boxes of a slide that compares versions: the first version, the reference (when shown), then the other versions, whose ids start
 * with the id prefix and "-alt". With three or more, each version has its short name above it.
 */
export function compareElements(texts: { name: string; text: string }[], main: SlideElement, ref: SlideElement | null, o: BibleOptions, prefix: string, aspect = 16 / 9): SlideElement[] {
  const side = o.parallelLayout !== 'stacked', A = COMPARE_AREA
  const labels = texts.length > 2 && !!ref && o.showTranslation ? 4.5 : 0
  const { scale, boxes } = fitVersions(texts.map((t) => t.text), { x: A.x, y: A.y, w: A.w, h: A.h - (ref ? A.ref : 0) }, side ? 'side' : 'stacked', resolveFormat(o.format, main.format), aspect, labels)
  const fmt = (extra: Partial<TextFormat> = {}): Partial<TextFormat> => ({ ...(main.format ?? {}), fontScale: scale, ...(side ? { align: 'left' as const, vAlign: 'top' as const } : {}), ...extra })
  const [first, ...rest] = texts.map((t, i): SlideElement => ({ ...main, ...boxes[i], text: t.text, ...(i ? { id: `${prefix}-alt${i > 1 ? i + 1 : ''}`, format: fmt({ italic: true }) } : { format: fmt() }) }))
  const names = labels ? texts.map((t, i): SlideElement => ({ ...main, ...boxes[i], y: boxes[i].y - labels, h: labels, id: `${prefix}-name${i + 1}`, text: t.name, format: { ...(main.format ?? {}), fontScale: 38, bold: true, opacity: 70, align: side ? 'left' : o.format.align } })) : []
  return [first, ...(ref ? [{ ...ref, x: A.x, y: A.y + A.h - A.ref + 1, w: A.w, h: A.ref - 1, format: { ...(ref.format ?? {}), fontScale: 50 } }] : []), ...rest, ...names]
}

/**
 * Turns verses into slides: up to `versesPerSlide` verses together while they fit `maxChars`; a longer verse is split
 * into several slides. Every slide carries the reference for exactly the verses on it.
 */
export function buildScriptureSlides(
  verses: BibleVerse[], translationAbbr: string, o: BibleOptions, idPrefix = 'bible', aspect = 16 / 9
): PlaylistSlide[] {
  const chunks: Chunk[] = []
  // Other versions go beside (or under) the first. Verses are then never split, so all of them always show the same verses.
  const others = comparedVersions(o, translationAbbr).filter((n) => verses.some((v) => versionText(v, n, o)))
  const two = others.length > 0
  for (const v of verses) {
    const numberLen = o.showVerseNumbers ? String(v.verse).length + 1 : 0
    const parts = two ? [v.text] : splitText(v.text, Math.max(40, o.maxChars - numberLen))
    parts.forEach((p, i) => chunks.push({ verse: v, text: p, first: i === 0 }))
  }
  const slides: PlaylistSlide[] = []
  let group: Chunk[] = []
  const size = (g: Chunk[]) => g.reduce((n, c) => n + Math.max(c.text.length, ...others.map((n) => versionText(c.verse, n, o).length)) + (o.showVerseNumbers && c.first ? String(c.verse.verse).length + 1 : 0) + 1, 0)
  const flush = () => {
    if (!group.length) return
    const shown = [...new Map(group.map((c) => [c.verse.verse + ':' + c.verse.chapter, c.verse])).values()]
    const body = group.map((c) => (o.showVerseNumbers && c.first ? `${c.verse.verse} ${c.text}` : c.text)).join('\n')
    let ref = referenceForVerses(shown, o.referenceStyle)
    if (o.showTranslation && translationAbbr) ref += two ? ` (${[translationAbbr, ...others].join(' · ')})` : ` (${translationAbbr})`
    const els = layoutElements('scripture', (() => { let n = 0; return () => `${idPrefix}-e${slides.length}-${++n}` })())
    els[0].text = body
    if (o.showReference) els[1].text = ref
    else els.pop()
    let words = body
    if (two) {
      const alts = others.map((n) => ({ name: n, text: group.filter((c) => c.first).map((c) => (o.showVerseNumbers ? `${c.verse.verse} ${versionText(c.verse, n, o)}` : versionText(c.verse, n, o))).join('\n') }))
      // The order the rest of the app expects: the words first, the reference second; the other versions come last.
      const all = compareElements([{ name: translationAbbr, text: body }, ...alts], els[0], o.showReference ? els[1] : null, o, `${idPrefix}-e${slides.length}`, aspect)
      els.splice(0, els.length, ...all)
      words = [body, ...alts.map((a) => a.text)].join('\n\n')
    }
    slides.push({
      id: `${idPrefix}:${slides.length}`, text: o.showReference ? `${words}\n${ref}` : words, background: o.background,
      label: ref, format: o.format ?? DEFAULT_FORMAT, media: o.media, elements: els
    })
    group = []
  }
  for (const c of chunks) {
    const startsNewVerse = c.first
    const distinct = new Set(group.map((g) => `${g.verse.chapter}:${g.verse.verse}`)).size
    if (group.length && (size([...group, c]) > o.maxChars || (startsNewVerse && distinct >= o.versesPerSlide) || (!startsNewVerse && false))) flush()
    group.push(c)
  }
  flush()
  return slides
}

/** The verses with the second translation's words attached (`alt`), matched by book, chapter and verse. Unmatched verses keep none. */
export function attachParallel(verses: BibleVerse[], second: BibleVerse[]): BibleVerse[] {
  const byRef = new Map(second.map((v) => [`${v.book}:${v.chapter}:${v.verse}`, v.text]))
  return verses.map((v) => { const alt = byRef.get(`${v.book}:${v.chapter}:${v.verse}`); return alt ? { ...v, alt } : v })
}

/** The verses with the words of every compared version that could be read: `get` gives a version's verses for the same passage. */
export function attachVersions(verses: BibleVerse[], o: BibleOptions, main: string, get: (name: string) => BibleVerse[]): BibleVerse[] {
  let out = verses
  for (const name of comparedVersions(o, main)) {
    const theirs = get(name)
    if (name === o.parallel) { out = attachParallel(out, theirs); continue }
    const byRef = new Map(theirs.map((v) => [`${v.book}:${v.chapter}:${v.verse}`, v.text]))
    out = out.map((v) => { const t = byRef.get(`${v.book}:${v.chapter}:${v.verse}`); return t ? { ...v, alts: { ...v.alts, [name]: t } } : v })
  }
  return out
}
