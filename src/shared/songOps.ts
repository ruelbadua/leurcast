import type { SongSection, SongSlide } from './types'

export interface FlatSlide { slide: SongSlide; sectionId: string; sectionLabel: string; indexInSection: number }

export function flatten(sections: SongSection[]): FlatSlide[] {
  return sections.flatMap((sec) =>
    sec.slides.map((slide, indexInSection) => ({ slide, sectionId: sec.id, sectionLabel: sec.label, indexInSection }))
  )
}

const locate = (sections: SongSection[], slideId: string) => {
  for (let s = 0; s < sections.length; s++) {
    const i = sections[s].slides.findIndex((x) => x.id === slideId)
    if (i >= 0) return { s, i }
  }
  return null
}

const withSlides = (sections: SongSection[], s: number, slides: SongSlide[]): SongSection[] =>
  sections.map((sec, k) => (k === s ? { ...sec, slides } : sec))

export function updateSlide(sections: SongSection[], slideId: string, patch: Partial<Omit<SongSlide, 'id'>>): SongSection[] {
  return sections.map((sec) => ({ ...sec, slides: sec.slides.map((x) => (x.id === slideId ? { ...x, ...patch } : x)) }))
}

export function updateSection(sections: SongSection[], sectionId: string, patch: Partial<Pick<SongSection, 'label' | 'kind'>>): SongSection[] {
  return sections.map((sec) => (sec.id === sectionId ? { ...sec, ...patch } : sec))
}

/** Divide one slide into two at a character position (the text caret). Does nothing if either half would be empty. */
export function splitSlide(sections: SongSection[], slideId: string, at: number, newId: () => string): SongSection[] {
  const loc = locate(sections, slideId)
  if (!loc) return sections
  const cur = sections[loc.s].slides[loc.i]
  const a = cur.body.slice(0, at).trim()
  const b = cur.body.slice(at).trim()
  if (!a || !b) return sections
  const slides = [...sections[loc.s].slides]
  // The translation stays on the first half: there is no way to know where to cut it. The operator can move lines by hand.
  slides.splice(loc.i, 1, { ...cur, body: a }, { id: newId(), body: b, background: cur.background, media: cur.media, format: cur.format })
  return withSlides(sections, loc.s, slides)
}

/**
 * Round 221: a slide that is too long becomes two, cut in the middle: at an empty line near it when there is one, else between two lines.
 * A second language with as many lines is cut at the same line. Null when there is nothing to cut (one line).
 */
export function splitInHalf(sections: SongSection[], slideId: string, newId: () => string): SongSection[] | null {
  const loc = locate(sections, slideId)
  if (!loc) return null
  const cur = sections[loc.s].slides[loc.i], lines = cur.body.trim().split('\n'), mid = lines.length / 2
  if (lines.length < 2) return null
  const gaps = lines.flatMap((l, i) => (!l.trim() && i > 0 && Math.abs(i - mid) <= lines.length / 4 ? [i] : []))
  const at = gaps.sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid))[0] ?? Math.ceil(mid)
  const cut = (all: string[]): [string, string] => [all.slice(0, at).join('\n').trim(), all.slice(at).join('\n').trim()]
  const [a, b] = cut(lines), alt = (cur.alt ?? '').trim().split('\n'), [c, d] = alt.length === lines.length ? cut(alt) : [cur.alt ?? '', '']
  if (!a || !b) return null
  const { alt: _old, ...rest } = cur, slides = [...sections[loc.s].slides]
  slides.splice(loc.i, 1, { ...rest, body: a, ...(c ? { alt: c } : {}) }, { ...rest, id: newId(), body: b, ...(d ? { alt: d } : {}) })
  return withSlides(sections, loc.s, slides)
}

/** Merge a slide with the next slide in the same section. */
export function mergeWithNext(sections: SongSection[], slideId: string): SongSection[] {
  const loc = locate(sections, slideId)
  if (!loc) return sections
  const list = sections[loc.s].slides
  if (loc.i >= list.length - 1) return sections
  const alt = [list[loc.i].alt ?? '', list[loc.i + 1].alt ?? ''].filter((x) => x.trim()).join('\n')
  const { alt: _old, ...first } = list[loc.i]
  const merged = { ...first, body: [list[loc.i].body, list[loc.i + 1].body].filter(Boolean).join('\n'), ...(alt ? { alt } : {}) }
  return withSlides(sections, loc.s, [...list.slice(0, loc.i), merged, ...list.slice(loc.i + 2)])
}

export function duplicateSlide(sections: SongSection[], slideId: string, newId: () => string): SongSection[] {
  const loc = locate(sections, slideId)
  if (!loc) return sections
  const list = sections[loc.s].slides
  return withSlides(sections, loc.s, [...list.slice(0, loc.i + 1), { ...list[loc.i], id: newId() }, ...list.slice(loc.i + 1)])
}

/** Round 221: the picked slides once more. In every section the copies come after its last picked slide, in the same order. */
export function duplicateSlides(sections: SongSection[], ids: readonly string[], newId: () => string): { sections: SongSection[]; added: string[] } {
  const want = new Set(ids), added: string[] = []
  return { added, sections: sections.map((sec) => {
    const last = sec.slides.reduce((n, x, i) => (want.has(x.id) ? i : n), -1)
    if (last < 0) return sec
    const copies = sec.slides.filter((x) => want.has(x.id)).map((x) => ({ ...x, id: newId() }))
    added.push(...copies.map((x) => x.id))
    return { ...sec, slides: [...sec.slides.slice(0, last + 1), ...copies, ...sec.slides.slice(last + 1)] }
  }) }
}

/** Removes several slides at once; sections left with no slides are removed too. */
export function deleteSlides(sections: SongSection[], ids: readonly string[]): SongSection[] {
  const want = new Set(ids)
  return sections.flatMap((sec) => {
    if (!sec.slides.some((x) => want.has(x.id))) return [sec]
    const slides = sec.slides.filter((x) => !want.has(x.id))
    return slides.length ? [{ ...sec, slides }] : []
  })
}

/** Remove a slide; a section left with no slides is removed too. */
export function deleteSlide(sections: SongSection[], slideId: string): SongSection[] {
  const loc = locate(sections, slideId)
  if (!loc) return sections
  const slides = sections[loc.s].slides.filter((x) => x.id !== slideId)
  return slides.length ? withSlides(sections, loc.s, slides) : sections.filter((_, k) => k !== loc.s)
}

/** Move a slide one step earlier/later; at a section edge it crosses into the neighbouring section. */
export function moveSlide(sections: SongSection[], slideId: string, dir: 1 | -1): SongSection[] {
  const loc = locate(sections, slideId)
  if (!loc) return sections
  const { s, i } = loc
  const list = sections[s].slides
  const j = i + dir
  if (j >= 0 && j < list.length) {
    const next = [...list]
    ;[next[i], next[j]] = [next[j], next[i]]
    return withSlides(sections, s, next)
  }
  const t = s + dir
  if (t < 0 || t >= sections.length) return sections
  const moving = list[i]
  const rest = list.filter((x) => x.id !== slideId)
  const target = dir === 1 ? [moving, ...sections[t].slides] : [...sections[t].slides, moving]
  const out = sections.map((sec, k) => (k === s ? { ...sec, slides: rest } : k === t ? { ...sec, slides: target } : sec))
  return out.filter((sec) => sec.slides.length > 0)
}

export function moveSection(sections: SongSection[], sectionId: string, dir: 1 | -1): SongSection[] {
  const i = sections.findIndex((x) => x.id === sectionId)
  const j = i + dir
  if (i < 0 || j < 0 || j >= sections.length) return sections
  const next = [...sections]
  ;[next[i], next[j]] = [next[j], next[i]]
  return next
}

export function deleteSection(sections: SongSection[], sectionId: string): SongSection[] {
  return sections.filter((x) => x.id !== sectionId)
}

/** Copy one slide's background (color and image/video) to the rest of its section, or to every slide in the song. */
export function applyBackground(sections: SongSection[], slideId: string, scope: 'section' | 'song'): SongSection[] {
  const found = flatten(sections).find((f) => f.slide.id === slideId)
  if (!found) return sections
  const { background, media } = found.slide
  return sections.map((sec) =>
    scope === 'song' || sec.id === found.sectionId ? { ...sec, slides: sec.slides.map((x) => ({ ...x, background, media })) } : sec
  )
}

/**
 * Round 101: drag and drop in the song's slides. Moves `ids` (in the song's order) to just before `beforeId` in its section, or to
 * the end of section `toSectionId` when `beforeId` is null. A section left with no slides goes away (as with the move buttons).
 * Dropping slides on one of themselves puts them together where that slide stands.
 */
export function placeSlides(sections: SongSection[], ids: readonly string[], toSectionId: string, beforeId: string | null): SongSection[] {
  const want = new Set(ids)
  const moving = sections.flatMap((sec) => sec.slides.filter((x) => want.has(x.id)))
  const target = sections.find((sec) => sec.id === toSectionId)
  if (!moving.length || !target) return sections
  if (beforeId !== null) {
    const i = target.slides.findIndex((x) => x.id === beforeId)
    if (i < 0) return sections
    // Dropped on one of the moving slides: the group goes where that slide stands (before the next slide that stays).
    if (want.has(beforeId)) beforeId = target.slides.slice(i).find((x) => !want.has(x.id))?.id ?? null
  }
  const out = sections.map((sec) => {
    const rest = sec.slides.filter((x) => !want.has(x.id))
    if (sec.id !== toSectionId) return { ...sec, slides: rest }
    const at = beforeId === null ? rest.length : rest.findIndex((x) => x.id === beforeId)
    return { ...sec, slides: [...rest.slice(0, at), ...moving, ...rest.slice(at)] }
  })
  const next = out.filter((sec) => sec.slides.length > 0)
  const same = next.length === sections.length && next.every((sec, k) => sec.id === sections[k].id && sec.slides.length === sections[k].slides.length && sec.slides.every((x, j) => x === sections[k].slides[j]))
  return same ? sections : next
}

/**
 * Round 208: the song editor's list, one row a slide. Where the slides `ids` belong that are let go between the rows `at - 1` and `at`:
 * `after` says they were nearer to the row above (then they follow that row, in that row's section), else they go before the row below,
 * in that one's section. So slides can go to the end of one section or to the start of the next. Null: everything stays where it is.
 */
export function placeAt(sections: SongSection[], ids: readonly string[], at: number, after: boolean): { sectionId: string; beforeId: string | null } | null {
  const flat = sections.flatMap((s) => s.slides.map((x) => ({ s: s.id, id: x.id })))
  const above = flat[at - 1], below = flat[at]
  const row = (after || !below) && above ? above : below
  if (!row) return null
  // Let go on itself: slides that already stand together stay, also when they reach over the border of a section.
  if (ids.includes(row.id)) {
    const first = flat.findIndex((f) => ids.includes(f.id))
    if (ids.every((_, i) => ids.includes(flat[first + i]?.id))) return null
  }
  const to = { sectionId: row.s, beforeId: row === below ? row.id : below?.s === row.s ? below.id : null }
  return placeSlides(sections, ids, to.sectionId, to.beforeId) === sections ? null : to
}

/** One step up or down in that list (the arrow keys on the grip): past the section's end the slides go into the next section. Several slides come together. */
export function stepSlide(sections: readonly SongSection[], ids: readonly string[], dir: 1 | -1): { sectionId: string; beforeId: string | null } | null {
  const flat = sections.flatMap((s, k) => s.slides.map((x, i) => ({ k, i, id: x.id }))).filter((x) => ids.includes(x.id))
  const f = dir === -1 ? flat[0] : flat[flat.length - 1]
  if (!f) return null
  const { k, i } = f, own = sections[k].slides
  if (dir === -1) {
    if (i > 0) return { sectionId: sections[k].id, beforeId: own[i - 1].id }
    return k > 0 ? { sectionId: sections[k - 1].id, beforeId: null } : null
  }
  if (i < own.length - 1) return { sectionId: sections[k].id, beforeId: own[i + 2]?.id ?? null }
  return k < sections.length - 1 ? { sectionId: sections[k + 1].id, beforeId: sections[k + 1].slides[0]?.id ?? null } : null
}
