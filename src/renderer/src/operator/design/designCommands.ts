/**
 * Round 179: everything the slide designer can do to a slide, in one place, so the toolbar, the right-click menu, the panels and the
 * keyboard all do the same thing. Each command is one step to undo.
 */
import { resolveFormat } from '@shared/format'
import type { ElementFx, Fill, ShapeKind } from '@shared/design'
import type { Combo } from '@shared/designLibrary'
import {
  alignElements, allObjects, blankElement, clearPlainBackground, copyElements, coverCrop, distributeElements, groupElements, newShape, orderElements, patchFormat, patchFx, patchMany,
  ungroupElements, withGroups, type AlignTo, type OrderTo
} from '@shared/slideEdit'
import { CUT_SIDE, cutPerson } from '@shared/cutOut'
import { DEFAULT_FORMAT } from '@shared/format'
import { liveSlideOf, newElement, placeBox } from '@shared/slideElements'
import type { MediaAsset, PresentationInput, PresSlide, SlideElement, TextFormat } from '@shared/types'
import { isElement, MAX_SLIDE_ELEMENTS } from '@shared/validate'
import { mediaUrl } from '../../components/OutputView'
import { useMedia } from '../mediaStore'
import { usePresentations } from '../presentationStore'
import { useOperator } from '../store'
import { useDesignUi } from './designUi'

export const uid = (): string => crypto.randomUUID()
export type At = { x: number; y: number }
const say = (t: string, bad?: boolean): void => useDesignUi.getState().say(t, bad)
export const screenAspect = (): number => { const s = useOperator.getState().settings; return s.outputWidth / s.outputHeight }

export interface Now { slide: PresSlide; ids: string[]; picked: SlideElement[]; ro: boolean }
export function now(): Now | null {
  const P = usePresentations.getState()
  const slide = P.pres?.slides.find((s) => s.id === useOperator.getState().selectedId)
  return P.pres && slide ? { slide, ids: P.selectedIds, picked: slide.elements.filter((e) => P.selectedIds.includes(e.id)), ro: P.pres.builtin } : null
}
export function edit(fn: (els: SlideElement[]) => SlideElement[], key: string | null = null, pick?: string[]): void {
  const n = now()
  if (!n) return
  // Round 193: a slide with more could not be saved; said here instead of when saving.
  const after = fn(n.slide.elements).length
  if (after > MAX_SLIDE_ELEMENTS && after > n.slide.elements.length) { say(`A slide holds up to ${MAX_SLIDE_ELEMENTS} objects. Use another slide, or delete some first.`, true); return }
  usePresentations.getState().editElements(n.slide.id, fn, key, pick)
}
/** Changes the picked objects that are not locked. */
const onPicked = (fn: (els: SlideElement[], ids: string[]) => SlideElement[], key: string | null = null): void => {
  const n = now()
  if (!n) return
  const ids = n.picked.filter((e) => !e.locked).map((e) => e.id)
  if (ids.length === 0) { if (n.picked.length) say('That object is locked. Unlock it to change it.'); return }
  edit((els) => fn(els, ids), key ? `${key}:${ids.join()}` : null)
}
export const setPicked = (patch: Partial<SlideElement>): void => onPicked((els, ids) => patchMany(els, ids, patch), `set:${Object.keys(patch).join()}`)
export const setFx = (fx: ElementFx): void => onPicked((els, ids) => patchFx(els, ids, fx), `fx:${Object.keys(fx).join()}`)
export const setFormat = (f: Partial<TextFormat>): void => onPicked((els, ids) => patchFormat(els, ids, f), `fmt:${Object.keys(f).join()}`)
/** Ctrl+B, Ctrl+I and Ctrl+U on whole boxes. */
export function toggleText(k: 'b' | 'i' | 'u'): void {
  const pres = usePresentations.getState().pres, el = now()?.picked.filter((x) => x.kind === 'text').pop()
  if (!pres || !el) return
  const f = resolveFormat(pres.format, el.format), bold = (f.weight ?? (f.bold ? 700 : 400)) >= 600
  setFormat(k === 'b' ? { bold: !bold, weight: bold ? 400 : 700 } : k === 'i' ? { italic: !f.italic } : { underline: !f.underline })
}
export const setFill = (fill: Fill): void => onPicked((els, ids) => els.map((e) => (ids.includes(e.id) && e.kind === 'shape' ? { ...e, fill } : e)), 'fill')
export const setPlace = (p: Partial<Pick<SlideElement, 'x' | 'y' | 'w' | 'h'>>): void => onPicked((els, ids) => els.map((e) => (ids.includes(e.id) ? { ...e, ...placeBox({ x: p.x ?? e.x, y: p.y ?? e.y, w: p.w ?? e.w, h: p.h ?? e.h }) } : e)), `place:${Object.keys(p).join()}`)
export const setText = (text: string): void => onPicked((els, ids) => patchMany(els, ids.slice(-1), { text }), 'text')

export const align = (to: AlignTo, slide = false): void => onPicked((els, ids) => alignElements(els, ids, to, screenAspect(), slide))
export const distribute = (axis: 'x' | 'y'): void => onPicked((els, ids) => distributeElements(els, ids, axis))
export const order = (to: OrderTo): void => onPicked((els, ids) => orderElements(els, ids, to))
export const group = (): void => onPicked((els, ids) => groupElements(els, ids, uid()))
export const ungroup = (): void => onPicked((els, ids) => ungroupElements(els, ids))
export function lock(ids?: string[]): void {
  const n = now()
  if (!n) return
  const mine = ids ?? n.ids, on = !n.slide.elements.filter((e) => mine.includes(e.id)).every((e) => e.locked)
  edit((els) => els.map((e) => (mine.includes(e.id) ? (on ? { ...e, locked: true } : (({ locked: _l, ...r }) => r)(e)) : e)))
}
export function hide(ids: string[]): void {
  const n = now()
  if (!n) return
  const on = !n.slide.elements.filter((e) => ids.includes(e.id)).every((e) => e.hidden)
  edit((els) => els.map((e) => (ids.includes(e.id) ? (on ? { ...e, hidden: true } : (({ hidden: _h, ...r }) => r)(e)) : e)), null, on ? n.ids.filter((i) => !ids.includes(i)) : undefined)
}
export function remove(): void {
  const n = now()
  if (!n || n.ids.length === 0) return
  if (n.picked.every((e) => e.locked)) { say('That object is locked. Unlock it to delete it.'); return }
  edit((els) => els.filter((e) => !n.ids.includes(e.id) || e.locked), null, [])
}
export function duplicate(): void {
  const n = now()
  if (!n || n.picked.length === 0) return
  const copies = copyElements(n.picked, uid)
  edit((els) => [...els, ...copies], null, copies.map((c) => c.id))
}
/** Everything on the slide, locked objects too (they are shown in amber and keep their place). Hidden ones are left out. */
export function selectAll(): void {
  const n = now()
  if (n) usePresentations.getState().selectElements(allObjects(n.slide.elements))
}

// ---- clipboard: objects travel between slides, presentations and the Windows clipboard
const MIME = 'application/x-leurcast-objects'
let clip: { els: SlideElement[]; from: string; times: number } | null = null
export const hasClip = (): boolean => clip !== null
/** Puts the picked objects on the clipboard (from a copy or cut event, or, without one, from a menu). */
export function copy(e?: ClipboardEvent, cut = false): boolean {
  const n = now()
  if (!n || n.picked.length === 0) return false
  clip = { els: n.picked, from: n.slide.id, times: cut ? -1 : 0 }
  if (e?.clipboardData) {
    e.preventDefault()
    e.clipboardData.setData(MIME, JSON.stringify(n.picked))
    e.clipboardData.setData('text/plain', liveSlideOf({ background: '#000000', backgroundMedia: null, format: DEFAULT_FORMAT }, { ...n.slide, elements: n.picked }).text || 'LeurCast objects')
  }
  if (cut && !n.ro) remove()
  return true
}
export function pasteObjects(els: SlideElement[], from = ''): void {
  const n = now()
  if (!n || els.length === 0) return
  const same = from === n.slide.id
  if (clip && same) clip.times++
  const copies = copyElements(els, uid, same ? 2 * Math.max(0, clip?.times ?? 1) : 0)
  edit((cur) => [...cur, ...copies], null, copies.map((c) => c.id))
}
export const pasteClip = (): void => { if (clip) pasteObjects(clip.els, clip.from) }
export function paste(e: ClipboardEvent): void {
  const d = e.clipboardData
  if (!d || !now() || now()!.ro) return
  const own = d.getData(MIME)
  if (own) {
    try {
      const els: unknown = JSON.parse(own)
      if (Array.isArray(els) && els.length <= 200 && els.every(isElement)) { e.preventDefault(); pasteObjects(els, clip && JSON.stringify(clip.els) === own ? clip.from : ''); return }
    } catch { /* not ours after all */ }
  }
  const files = [...d.files].filter((f) => f.type.startsWith('image/') || f.type.startsWith('video/'))
  if (files.length) { e.preventDefault(); void addFiles(files); return }
  const text = d.getData('text/plain').trim()
  if (text) { e.preventDefault(); addText({ text: text.slice(0, 5000) }) }
}

// ---- looks copied from one object to others
let look: { from: SlideElement } | null = null
export const hasLook = (): boolean => look !== null
export function copyLook(): void { const n = now(); const e = n?.picked[n.picked.length - 1]; if (e) { look = { from: e }; say('Look copied. Pick other objects and choose Paste look.') } }
export function pasteLook(): void {
  const f = look?.from
  if (f) onPicked((els, ids) => els.map((e) => {
    if (!ids.includes(e.id)) return e
    const { rotate: _r, flipH: _h, flipV: _v, curve: _c, ...fx } = f.fx ?? {}
    const keep: ElementFx = Object.fromEntries((['rotate', 'flipH', 'flipV', 'curve'] as const).filter((k) => e.fx?.[k] !== undefined).map((k) => [k, e.fx![k]]))
    return { ...e, fx: { ...fx, ...keep }, ...(e.kind === 'text' && f.kind === 'text' ? { format: f.format } : {}), ...(e.kind === 'shape' && f.kind === 'shape' && f.fill ? { fill: f.fill } : {}), ...(e.line && f.line ? { line: { ...f.line, start: e.line.start, end: e.line.end } } : {}) }
  }))
}

// ---- adding
/** Puts new objects on the slide, where they were dropped or a little lower than an object already there, and picks them. */
export function add(els: SlideElement[], at?: At): void {
  const n = now()
  if (!n) return
  if (n.ro) { say('Built-in template (read only). Duplicate it to edit a copy.', true); return }
  let dx = 0, dy = 0
  if (at) { const x0 = Math.min(...els.map((e) => e.x)), x1 = Math.max(...els.map((e) => e.x + e.w)), y0 = Math.min(...els.map((e) => e.y)), y1 = Math.max(...els.map((e) => e.y + e.h)); dx = at.x - (x0 + x1) / 2; dy = at.y - (y0 + y1) / 2 }
  else if (els.length > 0) while (dx < 24 && n.slide.elements.some((e) => Math.abs(e.x - els[0].x - dx) < 0.5 && Math.abs(e.y - els[0].y - dy) < 0.5)) { dx += 2; dy += 3 }
  const put = dx || dy ? els.map((e) => ({ ...e, ...placeBox({ x: e.x + dx, y: e.y + dy, w: e.w, h: e.h }) })) : els
  useDesignUi.getState().stop()
  edit((cur) => [...cur, ...put], null, put.map((e) => e.id))
}
export const addText = (p: Partial<SlideElement> = {}, at?: At): void => add([{ ...newElement('text', uid), x: 20, y: 40, w: 60, h: 20, text: 'New text', ...p }], at)
export const addShape = (s: ShapeKind, at?: At, icon?: string): void => add([newShape(uid(), s, screenAspect(), icon)], at)
export const addLine = (line: SlideElement['line'], at?: At): void => add([{ ...newShape(uid(), 'line'), line }], at)
export const addCombo = (c: Combo, at?: At): void => add(c.make(uid), at)
export const addCamera = (at?: At): void => add([newElement('camera', uid)], at)
export const addFrame = (s: ShapeKind, at?: At): void => add([{ ...blankElement(uid(), 'image', { x: 32, y: 18, w: 36, h: 64 }), shape: s, name: 'Picture frame' }], at)
/** A picture in its own proportions (or into the picked empty frame); a video becomes a filled shape that plays on the screens. */
export function addAsset(a: MediaAsset, at?: At): void {
  const n = now()
  if (!n) return
  const frame = !at && n.picked.length === 1 && n.picked[0].kind === 'image' && !n.picked[0].assetId ? n.picked[0] : null
  if (frame && a.type === 'image') { fillFrame(frame.id, a); return }
  const ratio = a.width && a.height ? a.width / a.height : 16 / 9, A = screenAspect()
  let h = 56, w = (h * ratio) / A
  if (w > 70) { w = 70; h = (w * A) / ratio }
  const box = { x: (100 - w) / 2, y: (100 - h) / 2, w, h }
  add([a.type === 'video' ? { ...blankElement(uid(), 'shape', box), ...placeBox(box), shape: 'rect', fill: { type: 'video', assetId: a.id }, name: a.name.slice(0, 60) } : { ...blankElement(uid(), 'image', box), ...placeBox(box), assetId: a.id }], at)
}
export const fillFrame = (id: string, a: MediaAsset): void => edit((els) => patchMany(els, [id], { assetId: a.id, crop: undefined, fit: 'cover' }), null, [id])
/** Another picture in the same place, size, frame and effects. */
export function replacePicture(ids?: string[]): void {
  const n = now()
  const mine = ids ?? n?.ids ?? []
  useMedia.getState().openPicker({ title: 'Choose a picture', types: ['image'], onPick: (a) => edit((els) => els.map((e) => (mine.includes(e.id) && e.kind === 'image' ? { ...e, assetId: a.id, crop: undefined, fit: e.crop ? 'cover' : e.fit } : e))) })
}
/** Pictures and videos from this computer: into the media library and onto the slide. */
export async function addFiles(files: File[], at?: At, into?: SlideElement | null): Promise<void> {
  try {
    say(files.length === 1 ? `Adding “${files[0].name}”…` : `Adding ${files.length} files…`)
    for (const f of files) {
      const asset = await takeFile(f)
      const frame = into?.id
      if (frame && asset.type === 'image') { fillFrame(frame, asset); into = null } else addAsset(asset, at)
    }
    say(files.length === 1 ? 'Added to the slide.' : `${files.length} files added to the slide.`)
  } catch (e) { say((e as Error).message || 'That file could not be added.', true) }
}
async function takeFile(f: File): Promise<MediaAsset> {
  const path = window.api.media.pathsFor([f])[0]
  if (path) {
    const r = await window.api.media.importPaths([path])
    await useMedia.getState().load()
    const a = r.picked?.[0]
    if (!a) throw new Error(r.errors[0] ?? 'That file could not be added.')
    if (a.type === 'audio') throw new Error('A sound cannot be put on a slide. Use Slide › Background music.')
    return a
  }
  // From the clipboard: no file on disk yet.
  if (!f.type.startsWith('image/')) throw new Error('That file could not be added.')
  let bytes: Uint8Array
  if (f.type === 'image/png' || f.type === 'image/jpeg') bytes = new Uint8Array(await f.arrayBuffer())
  else {
    const bmp = await createImageBitmap(f), c = document.createElement('canvas')
    c.width = bmp.width; c.height = bmp.height
    c.getContext('2d')?.drawImage(bmp, 0, 0)
    bytes = await pngOf(c)
  }
  const r = await window.api.slides.savePicture(f.name.replace(/\.[^.]+$/, '').slice(0, 80) || 'Picture', bytes)
  await useMedia.getState().load()
  return r.asset
}
const pngOf = async (c: HTMLCanvasElement): Promise<Uint8Array> => {
  const blob: Blob | null = await new Promise((res) => c.toBlob(res, 'image/png'))
  if (!blob) throw new Error('That picture could not be read.')
  return new Uint8Array(await blob.arrayBuffer())
}

// ---- pictures
/** Opens the crop frame on a picture, starting from the part that shows now. */
export function startCrop(id: string): void {
  const n = now(), e = n?.slide.elements.find((x) => x.id === id)
  if (!n || n.ro || !e || e.kind !== 'image' || !e.assetId || e.locked) return
  if (!e.crop) {
    const img = document.querySelector<HTMLImageElement>(`[data-design-canvas] [data-el="${CSS.escape(id)}"] img`)
    if (!img?.naturalWidth) { say('The picture is still loading. Try again in a moment.'); return }
    const ratio = img.naturalWidth / img.naturalHeight, A = screenAspect(), box = (e.w * A) / e.h
    if (e.fit === 'cover') edit((els) => patchMany(els, [id], { crop: coverCrop(ratio, box) }))
    else { // the whole picture shows inside its box: the box shrinks to the picture first
      const w = ratio > box ? e.w : (e.h * ratio) / A, h = ratio > box ? (e.w * A) / ratio : e.h
      edit((els) => patchMany(els, [id], { crop: { l: 0, t: 0, r: 0, b: 0 }, x: e.x + (e.w - w) / 2, y: e.y + (e.h - h) / 2, w, h }))
    }
  }
  useDesignUi.getState().setCrop(id)
}
export function uncrop(id: string): void {
  edit((els) => els.map((e) => {
    if (e.id !== id || !e.crop) return e
    const W = e.w / (1 - e.crop.l - e.crop.r), H = e.h / (1 - e.crop.t - e.crop.b)
    return { ...e, ...placeBox({ x: e.x - e.crop.l * W, y: e.y - e.crop.t * H, w: W, h: H }), crop: undefined, fit: 'contain' }
  }))
}
/** `how`: the strength for one plain colour around the subject, or 'person' (Round 180) to cut a person out of any picture. */
export async function removeBackground(how: number | 'person'): Promise<void> {
  const e = now()?.picked.find((x) => x.kind === 'image' && x.assetId)
  if (!e) return
  try {
    say(how === 'person' ? 'Looking for the person…' : 'Removing the background…')
    const r = await fetch(mediaUrl('asset', e.assetId!))
    if (!r.ok) throw new Error('That picture could not be read.')
    const bmp = await createImageBitmap(await r.blob()), k = Math.min(1, 2560 / Math.max(bmp.width, bmp.height))
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k)
    const ctx = c.getContext('2d', { willReadFrequently: true })
    if (!ctx) throw new Error('That picture could not be read.')
    ctx.drawImage(bmp, 0, 0, c.width, c.height); bmp.close()
    const px = ctx.getImageData(0, 0, c.width, c.height)
    let share: number
    if (how === 'person') {
      const q = Math.min(1, CUT_SIDE / Math.max(c.width, c.height)), s = document.createElement('canvas')
      s.width = Math.max(8, Math.round(c.width * q)); s.height = Math.max(8, Math.round(c.height * q))
      const sx = s.getContext('2d', { willReadFrequently: true })!
      sx.drawImage(c, 0, 0, s.width, s.height)
      const small = sx.getImageData(0, 0, s.width, s.height).data
      const mask = await window.api.slides.personMask(new Uint8Array(small), s.width, s.height)
      const stays = cutPerson(px.data, c.width, c.height, small, s.width, s.height, mask)
      if (stays === 0) throw new Error('No person was found in this picture.')
      share = 1 - stays
    } else share = clearPlainBackground(px.data, c.width, c.height, how)
    if (share < 0.01 && how !== 'person') throw new Error('No plain background was found around this picture.')
    if (share > 0.985 && how !== 'person') throw new Error('That would remove nearly the whole picture. Try a lower strength.')
    ctx.putImageData(px, 0, 0)
    const name = useMedia.getState().library.find((a) => a.id === e.assetId)?.name ?? 'Picture'
    const saved = await window.api.slides.savePicture(`${name.slice(0, 60)} (${how === 'person' ? 'cut out' : 'no background'})`, await pngOf(c))
    await useMedia.getState().load()
    edit((els) => patchMany(els, [e.id], { assetId: saved.asset.id }))
    say(`${how === 'person' ? 'Person cut out' : 'Background removed'} (${Math.round(share * 100)}% of the picture taken away). Undo brings the first picture back.`)
  } catch (err) { say((err as Error).message, true) }
}

// ---- designs
/** The design's objects and background on this slide. What was there is replaced (one Undo brings it back). */
export function applyDesign(d: { make: (newId: () => string) => PresSlide }, asNew: boolean): void {
  const n = now(), P = usePresentations.getState()
  if (!P.pres) return
  if (P.pres.builtin) { say('Built-in template (read only). Duplicate it to edit a copy.', true); return }
  const made = d.make(uid)
  if (asNew || !n) P.addSlides([made])
  else P.editSlide(n.slide.id, (s) => ({ ...s, background: made.background, media: made.media, elements: made.elements }))
  P.selectElements([])
}
export const MY_DESIGNS = 'My designs', MY_ELEMENTS = 'My elements'
const template = async (title: string, groupName: string, slide: PresSlide): Promise<void> => {
  const input: PresentationInput = { title: title.slice(0, 120), category: 'other', isTemplate: true, background: slide.background ?? '#0b1530', backgroundMedia: null, format: usePresentations.getState().pres?.format ?? { ...DEFAULT_FORMAT }, slides: [slide] }
  const made = await window.api.presentations.create(input)
  await window.api.presentations.setGroup(made.id, groupName)
  await usePresentations.getState().load()
}
export async function saveDesign(name: string): Promise<void> {
  const n = now(), pres = usePresentations.getState().pres
  if (!n || !pres) return
  try {
    await template(name, MY_DESIGNS, { ...n.slide, id: uid(), background: n.slide.background ?? pres.background, media: n.slide.media === null ? pres.backgroundMedia : n.slide.media, elements: copyElements(n.slide.elements, uid, 0), notes: '', playback: null, hotkey: undefined, group: undefined })
    say(`Saved “${name}” in Designs › My designs.`)
  } catch (e) { say((e as Error).message, true) }
}
export async function saveElements(name: string): Promise<void> {
  const n = now()
  if (!n || n.picked.length === 0) return
  try {
    await template(name, MY_ELEMENTS, { id: uid(), name, background: '#1c2333', media: null, playback: null, notes: '', elements: copyElements(n.picked, uid, 0) })
    say(`Saved “${name}” in Elements › My elements.`)
  } catch (e) { say((e as Error).message, true) }
}
export const withPickedGroups = (ids: string[]): string[] => { const n = now(); return n ? withGroups(n.slide.elements, ids) : ids }

// ---- dragging from the panels onto the slide (the same window, so the thing itself can be handed over)
let carried: ((at: At, on: SlideElement | null) => void) | null = null
export const carry = (e: React.DragEvent, drop: (at: At, on: SlideElement | null) => void): void => { carried = drop; e.dataTransfer.effectAllowed = 'copy'; e.dataTransfer.setData('application/x-leurcast-carry', '1') }
export function dropCarried(e: React.DragEvent, at: At, on: SlideElement | null): boolean {
  const c = e.dataTransfer.types.includes('application/x-leurcast-carry') ? carried : null
  carried = null
  if (!c) return false
  c(at, on)
  return true
}
