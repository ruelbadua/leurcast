/**
 * Round 63: several designs can share one file (a pack, { format: "cuedeck-countdown-pack", items: [file, …] }), open-licence fonts
 * from LeurCast's font library travel inside, and so does a video used as a motion loop.
 *
 * Round 61: sharing a countdown design with another LeurCast (another church, another computer). The file is JSON:
 * { format: "cuedeck-countdown", version: 1, design, picture? }. The background picture or video comes along inside the file; a motion
 * loop that only exists on this computer (an imported loop or an own design) cannot, so the importing side falls back to a gradient.
 * Everything read from a file is checked as strictly as settings are, and gets new ids.
 */
import { copyDesign, DEFAULT_CD_BACKGROUND, isCustomDesign, type CustomCountdownDesign } from './countdownCustom'
import { isLayerLoopId } from './motionLoops'
import { LATIN_FONTS, SCRIPT_FONTS } from './format'
import { isSystemFont } from './fonts'
import { ASSET_ID, isMotionDesign, SVG_MOTIONS, USER_ID, type MotionDesign } from './motionDesigns'

export const CD_FILE_FORMAT = 'cuedeck-countdown'
export const CD_FILE_EXT = 'cdcountdown'
/** The largest picture or video carried inside a design file (the file holds it as base64, a third bigger). */
export const CD_FILE_MAX_PICTURE = 40 * 1024 * 1024
export const CD_FILE_MAX_BYTES = Math.ceil(CD_FILE_MAX_PICTURE * 1.4) + 20 * 1024 * 1024 // the picture, the design and (Round 63) its fonts

/** Round 63: several designs in one file, and fonts inside the file. */
export const CD_PACK_FORMAT = 'cuedeck-countdown-pack'
export const CD_PACK_MAX_ITEMS = 60
/** Pictures, videos and loops in one pack, all together (later ones are left out, with a note). */
export const CD_PACK_MAX_MEDIA = 150 * 1024 * 1024
export const CD_PACK_MAX_BYTES = Math.ceil(CD_PACK_MAX_MEDIA * 1.4) + 16 * 1024 * 1024
/** A font face (woff2) and all the fonts of one design. */
export const CD_FONT_MAX_FACE = 5 * 1024 * 1024
export const CD_FONT_MAX_TOTAL = 12 * 1024 * 1024

export interface CdFilePicture { name: string; base64: string }
/**
 * Round 63: a font face carried in the file. Only fonts from LeurCast's own font library travel: those come from Google Fonts, whose
 * fonts are under open licences (OFL or Apache) and may be shared. Fonts installed on the computer are never put in a file.
 */
export interface CdFileFont { family: string; weight: number; style: 'normal' | 'italic'; range: string; base64: string }
/**
 * Round 62: a motion background travels too. `motionDesign` is the operator's own motion design (a recipe over a base loop);
 * `motionFile` is an imported loop (an SVG or GIF from the media library), either the background itself or the base of the design.
 */
export interface CdFile {
  format: typeof CD_FILE_FORMAT; version: 1; app: 'LeurCast'; exportedAt: string; design: CustomCountdownDesign; picture?: CdFilePicture
  motionDesign?: MotionDesign; motionFile?: CdFilePicture; fonts?: CdFileFont[]
}
export interface CdFileExtras { picture?: CdFilePicture; motionDesign?: MotionDesign; motionFile?: CdFilePicture; fonts?: CdFileFont[] }
export interface CdPackFile { format: typeof CD_PACK_FORMAT; version: 1; app: 'LeurCast'; exportedAt: string; items: CdFile[] }

/** A motion loop every LeurCast has (layered loops and the built-in motion designs). */
export const isBuiltinMotion = (id: string | null): boolean => id !== null && (isLayerLoopId(id) || SVG_MOTIONS.some((m) => m.id === id))

const PICTURE_NAME = /^[^\\/:*?"<>|\u0000-\u001f]{1,120}\.(png|jpe?g|gif|webp|mp4|webm|mov|m4v)$/i
// Round 63: a video used as a motion loop travels too.
const LOOP_NAME = /^[^\\/:*?"<>|\u0000-\u001f]{1,120}\.(svg|gif|mp4|m4v|webm)$/i
/** A carried loop that is a video goes into the media library as a video, not as a motion picture. */
export const isVideoLoopName = (name: string): boolean => /\.(mp4|m4v|webm)$/i.test(name)
const FONT_FAMILY = /^[\p{L}\p{N} ._\-&()+]{1,80}$/u
const FONT_RANGE = /^[U+0-9A-Fa-f?, -]{0,2000}$/
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/

/**
 * What the background needs to travel: nothing (a built-in loop), the operator's motion design, and/or an imported loop file.
 * `designs` is settings.motionDesigns. Returns which design and which asset (by id) the exporting side should put in the file.
 */
export function motionNeeds(motion: string | null, designs: readonly MotionDesign[]): { design: MotionDesign | null; assetId: number | null; missing: boolean } {
  if (motion === null || isBuiltinMotion(motion)) return { design: null, assetId: null, missing: false }
  const asset = (id: string): number | null => { const m = ASSET_ID.exec(id); return m ? Number(m[1]) : null }
  if (USER_ID.test(motion)) {
    const d = designs.find((x) => x.id === motion)
    if (!d) return { design: null, assetId: null, missing: true }
    return { design: d, assetId: asset(d.base), missing: false }
  }
  const a = asset(motion)
  return { design: null, assetId: a, missing: a === null }
}

/** A font every Windows computer has (or that falls back to one): never carried, never looked for, never mentioned. */
export const isStandardFont = (family: string): boolean =>
  isSystemFont(family) || LATIN_FONTS.some((f) => f.toLowerCase() === family.trim().toLowerCase()) || SCRIPT_FONTS.some((f) => f.name.toLowerCase() === family.trim().toLowerCase())

/** The fonts a design's words and timers use. */
export function designFontFamilies(d: CustomCountdownDesign): string[] {
  const out: string[] = []
  for (const e of d.elements) if ((e.kind === 'text' || e.kind === 'timer') && e.fontFamily && !out.some((f) => f.toLowerCase() === e.fontFamily.toLowerCase())) out.push(e.fontFamily)
  return out
}

export function packDesign(design: CustomCountdownDesign, extras: CdFileExtras | CdFilePicture = {}, now = new Date()): string {
  return JSON.stringify(designFile(design, extras, now))
}

/** Round 63: several designs in one file, each as it would be on its own. */
export function packDesigns(items: readonly { design: CustomCountdownDesign; extras?: CdFileExtras }[], now = new Date()): string {
  const pack: CdPackFile = { format: CD_PACK_FORMAT, version: 1, app: 'LeurCast', exportedAt: now.toISOString(), items: items.slice(0, CD_PACK_MAX_ITEMS).map((i) => designFile(i.design, i.extras ?? {}, now)) }
  return JSON.stringify(pack)
}

function designFile(design: CustomCountdownDesign, extras: CdFileExtras | CdFilePicture, now: Date): CdFile {
  const x: CdFileExtras = 'base64' in extras ? { picture: extras as CdFilePicture } : (extras as CdFileExtras)
  const d = structuredClone(design)
  if (!x.picture && d.background.kind === 'image') d.background = { ...d.background, kind: 'gradient', assetId: null } // nothing to carry
  if (d.background.kind !== 'image') { d.background.assetId = null; delete d.background.assetKind }
  const motion = d.background.kind === 'motion'
  const file: CdFile = {
    format: CD_FILE_FORMAT, version: 1, app: 'LeurCast', exportedAt: now.toISOString(), design: d, ...(x.picture ? { picture: x.picture } : {}),
    ...(motion && x.motionDesign ? { motionDesign: x.motionDesign } : {}), ...(motion && x.motionFile ? { motionFile: x.motionFile } : {}),
    ...(x.fonts?.length ? { fonts: x.fonts } : {})
  }
  return file
}

export interface UnpackedDesign {
  design: CustomCountdownDesign; picture: CdFilePicture | null; notes: string[]
  /** Round 62: the motion design to add to this computer's motion designs (its id is the one the design now points at). */
  motionDesign: MotionDesign | null
  /** An imported loop to add to the media library; then `a-<new asset id>` replaces `MOTION_FILE_SLOT` in the background or the design's base. */
  motionFile: CdFilePicture | null
  /** Round 63: font faces to add to LeurCast's font library (only fonts the design uses, checked; the bytes are checked when added). */
  fonts: CdFileFont[]
}
/** Stands in for the imported loop's id until it is in the media library. */
export const MOTION_FILE_SLOT = 'a-1'
const filePart = (p: unknown, name: RegExp): CdFilePicture | null => {
  const f = p as Partial<CdFilePicture> | null | undefined
  return f && typeof f.name === 'string' && name.test(f.name) && typeof f.base64 === 'string' && f.base64.length <= CD_FILE_MAX_PICTURE * 1.4 && BASE64.test(f.base64) ? { name: f.name, base64: f.base64 } : null
}
function fontsPart(x: unknown, families: readonly string[]): CdFileFont[] {
  if (!Array.isArray(x)) return []
  const used = new Set(families.map((f) => f.toLowerCase()))
  const out: CdFileFont[] = []
  let total = 0
  for (const f of x.slice(0, 40) as Partial<CdFileFont>[]) {
    if (!f || typeof f !== 'object' || typeof f.family !== 'string' || !FONT_FAMILY.test(f.family) || !used.has(f.family.toLowerCase())) continue
    if (typeof f.weight !== 'number' || !Number.isInteger(f.weight) || f.weight < 100 || f.weight > 900 || (f.style !== 'normal' && f.style !== 'italic')) continue
    if (typeof f.range !== 'string' || !FONT_RANGE.test(f.range) || typeof f.base64 !== 'string' || f.base64.length > CD_FONT_MAX_FACE * 1.4 || !BASE64.test(f.base64)) continue
    total += f.base64.length
    if (total > CD_FONT_MAX_TOTAL * 1.4) break
    out.push({ family: f.family, weight: f.weight, style: f.style, range: f.range, base64: f.base64 })
  }
  return out
}
const newMotionId = (): string => `u-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`

/**
 * Reads a design file. The design gets new ids (so importing twice gives two designs) and " (imported)" is not added: the name is
 * kept. A picture background keeps its picture only when the file carries one; the caller adds it to the media library and sets
 * `background.assetId`. Throws a plain-words error for anything that is not a LeurCast countdown design.
 */
export function unpackDesign(text: string): UnpackedDesign {
  const all = unpackFile(text)
  if (all.length !== 1) throw new Error('This file holds several countdown designs.')
  return all[0]
}

/** Round 63: reads a file with one design or a pack of several. Each design is checked on its own; a damaged one in a pack is skipped with a note on the next. */
export function unpackFile(text: string): UnpackedDesign[] {
  let raw: unknown
  try { raw = JSON.parse(text) } catch { throw new Error('This file is not a LeurCast countdown design.') }
  const p = raw as Partial<CdPackFile> | null
  if (p && typeof p === 'object' && p.format === CD_PACK_FORMAT) {
    if (p.version !== 1) throw new Error('These countdown designs were made by a newer LeurCast. Update LeurCast to import them.')
    if (!Array.isArray(p.items) || p.items.length === 0) throw new Error('This file has no countdown designs in it.')
    const out: UnpackedDesign[] = []
    let skipped = 0
    for (const item of p.items.slice(0, CD_PACK_MAX_ITEMS)) {
      try { out.push(unpackObject(item)) } catch { skipped++ }
    }
    if (!out.length) throw new Error('The designs in this file are damaged.')
    if (skipped) out[out.length - 1].notes.push(`${skipped} design${skipped === 1 ? ' in the file was' : 's in the file were'} damaged and left out.`)
    if (p.items.length > CD_PACK_MAX_ITEMS) out[out.length - 1].notes.push(`Only the first ${CD_PACK_MAX_ITEMS} designs were read.`)
    return out
  }
  return [unpackObject(raw)]
}

function unpackObject(raw: unknown): UnpackedDesign {
  const f = raw as Partial<CdFile> | null
  if (!f || typeof f !== 'object' || f.format !== CD_FILE_FORMAT) throw new Error('This file is not a LeurCast countdown design.')
  if (f.version !== 1) throw new Error('This countdown design was made by a newer LeurCast. Update LeurCast to import it.')
  const notes: string[] = []
  const src = f.design as CustomCountdownDesign | undefined
  if (!src || typeof src !== 'object' || !src.background || typeof src.background !== 'object') throw new Error('The design in this file is damaged.')
  const d: CustomCountdownDesign = structuredClone(src)
  d.updatedAt = Date.now()
  let picture: CdFilePicture | null = null
  let motionDesign: MotionDesign | null = null
  let motionFile: CdFilePicture | null = null
  if (d.background.kind === 'image') {
    const p = filePart(f.picture, PICTURE_NAME)
    if (p) {
      picture = p
      d.background.assetId = 1 // a placeholder until the picture is in the library (checked as a positive number)
    } else {
      notes.push('The background picture was not in the file, so the design uses a colour gradient instead.')
      d.background = { ...d.background, kind: 'gradient', assetId: null }
      delete d.background.assetKind
    }
  } else { d.background.assetId = null; delete d.background.assetKind }
  // Round 62: the operator's own motion design, and an imported loop file, come with the design when the file carries them.
  if (d.background.kind === 'motion' && d.background.motion && !isBuiltinMotion(d.background.motion)) {
    const loop = filePart(f.motionFile, LOOP_NAME)
    const m = d.background.motion
    if (USER_ID.test(m) && f.motionDesign && typeof f.motionDesign === 'object' && (f.motionDesign as MotionDesign).id === m) {
      const md = structuredClone(f.motionDesign) as MotionDesign
      const base = md.base
      const baseOk = typeof base === 'string' && (isBuiltinMotion(base) || (ASSET_ID.test(base) && loop !== null))
      if (baseOk) {
        if (ASSET_ID.test(base)) { md.base = MOTION_FILE_SLOT; motionFile = loop }
        md.id = newMotionId()
        if (isMotionDesign(md, (b) => isBuiltinMotion(b) || b === MOTION_FILE_SLOT)) { motionDesign = md; d.background.motion = md.id }
        else motionFile = null
      }
    } else if (ASSET_ID.test(m) && loop) { motionFile = loop; d.background.motion = MOTION_FILE_SLOT }
  }
  if (d.background.kind === 'motion' && !isBuiltinMotion(d.background.motion) && !motionDesign && !motionFile) {
    notes.push('The motion background was made on the other computer and is not here, so the design uses a colour gradient instead.')
    d.background = { ...d.background, kind: 'gradient', motion: null }
  } else if (d.background.kind !== 'motion' && d.background.motion !== null && !isBuiltinMotion(d.background.motion)) d.background.motion = null
  if (!d.background.color) d.background = { ...DEFAULT_CD_BACKGROUND, ...d.background }
  if (!isCustomDesign(d)) throw new Error('The design in this file is damaged or uses something this LeurCast does not know.')
  return { design: copyDesign(d, d.name), picture, notes, motionDesign, motionFile, fonts: fontsPart(f.fonts, designFontFamilies(d)) }
}
