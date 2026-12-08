/**
 * Round 61: sharing a countdown design with another CueDeck (another church, another computer). The file is JSON:
 * { format: "cuedeck-countdown", version: 1, design, picture? }. The background picture or video comes along inside the file; a motion
 * loop that only exists on this computer (an imported loop or an own design) cannot, so the importing side falls back to a gradient.
 * Everything read from a file is checked as strictly as settings are, and gets new ids.
 */
import { copyDesign, DEFAULT_CD_BACKGROUND, isCustomDesign, type CustomCountdownDesign } from './countdownCustom'
import { isLayerLoopId } from './motionLoops'
import { ASSET_ID, isMotionDesign, SVG_MOTIONS, USER_ID, type MotionDesign } from './motionDesigns'

export const CD_FILE_FORMAT = 'cuedeck-countdown'
export const CD_FILE_EXT = 'cdcountdown'
/** The largest picture or video carried inside a design file (the file holds it as base64, a third bigger). */
export const CD_FILE_MAX_PICTURE = 40 * 1024 * 1024
export const CD_FILE_MAX_BYTES = Math.ceil(CD_FILE_MAX_PICTURE * 1.4) + 2 * 1024 * 1024

export interface CdFilePicture { name: string; base64: string }
/**
 * Round 62: a motion background travels too. `motionDesign` is the operator's own motion design (a recipe over a base loop);
 * `motionFile` is an imported loop (an SVG or GIF from the media library), either the background itself or the base of the design.
 */
export interface CdFile {
  format: typeof CD_FILE_FORMAT; version: 1; app: 'CueDeck'; exportedAt: string; design: CustomCountdownDesign; picture?: CdFilePicture
  motionDesign?: MotionDesign; motionFile?: CdFilePicture
}
export interface CdFileExtras { picture?: CdFilePicture; motionDesign?: MotionDesign; motionFile?: CdFilePicture }

/** A motion loop every CueDeck has (layered loops and the built-in motion designs). */
export const isBuiltinMotion = (id: string | null): boolean => id !== null && (isLayerLoopId(id) || SVG_MOTIONS.some((m) => m.id === id))

const PICTURE_NAME = /^[^\\/:*?"<>|\u0000-\u001f]{1,120}\.(png|jpe?g|gif|webp|mp4|webm|mov|m4v)$/i
const LOOP_NAME = /^[^\\/:*?"<>|\u0000-\u001f]{1,120}\.(svg|gif)$/i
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

export function packDesign(design: CustomCountdownDesign, extras: CdFileExtras | CdFilePicture = {}, now = new Date()): string {
  const x: CdFileExtras = 'base64' in extras ? { picture: extras as CdFilePicture } : (extras as CdFileExtras)
  const d = structuredClone(design)
  if (!x.picture && d.background.kind === 'image') d.background = { ...d.background, kind: 'gradient', assetId: null } // nothing to carry
  if (d.background.kind !== 'image') { d.background.assetId = null; delete d.background.assetKind }
  const motion = d.background.kind === 'motion'
  const file: CdFile = {
    format: CD_FILE_FORMAT, version: 1, app: 'CueDeck', exportedAt: now.toISOString(), design: d, ...(x.picture ? { picture: x.picture } : {}),
    ...(motion && x.motionDesign ? { motionDesign: x.motionDesign } : {}), ...(motion && x.motionFile ? { motionFile: x.motionFile } : {})
  }
  return JSON.stringify(file)
}

export interface UnpackedDesign {
  design: CustomCountdownDesign; picture: CdFilePicture | null; notes: string[]
  /** Round 62: the motion design to add to this computer's motion designs (its id is the one the design now points at). */
  motionDesign: MotionDesign | null
  /** An imported loop to add to the media library; then `a-<new asset id>` replaces `MOTION_FILE_SLOT` in the background or the design's base. */
  motionFile: CdFilePicture | null
}
/** Stands in for the imported loop's id until it is in the media library. */
export const MOTION_FILE_SLOT = 'a-1'
const filePart = (p: unknown, name: RegExp): CdFilePicture | null => {
  const f = p as Partial<CdFilePicture> | null | undefined
  return f && typeof f.name === 'string' && name.test(f.name) && typeof f.base64 === 'string' && f.base64.length <= CD_FILE_MAX_PICTURE * 1.4 && BASE64.test(f.base64) ? { name: f.name, base64: f.base64 } : null
}
const newMotionId = (): string => `u-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`

/**
 * Reads a design file. The design gets new ids (so importing twice gives two designs) and " (imported)" is not added: the name is
 * kept. A picture background keeps its picture only when the file carries one; the caller adds it to the media library and sets
 * `background.assetId`. Throws a plain-words error for anything that is not a CueDeck countdown design.
 */
export function unpackDesign(text: string): UnpackedDesign {
  let raw: unknown
  try { raw = JSON.parse(text) } catch { throw new Error('This file is not a CueDeck countdown design.') }
  const f = raw as Partial<CdFile> | null
  if (!f || typeof f !== 'object' || f.format !== CD_FILE_FORMAT) throw new Error('This file is not a CueDeck countdown design.')
  if (f.version !== 1) throw new Error('This countdown design was made by a newer CueDeck. Update CueDeck to import it.')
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
  if (!isCustomDesign(d)) throw new Error('The design in this file is damaged or uses something this CueDeck does not know.')
  return { design: copyDesign(d, d.name), picture, notes, motionDesign, motionFile }
}
