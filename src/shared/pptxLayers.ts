/**
 * Round 77: an exact PowerPoint import that still builds on click, as in PowerPoint.
 *
 * PowerPoint (or LibreOffice) draws the slides; nothing is rebuilt here. A "layer deck" is made from the file, with these pages:
 * - for every slide, one page without the objects that animate (the still part of the slide), and
 * - for every object that animates (a shape, picture, group, or a few paragraphs of a text box), two pages that show that
 *   object alone, once on black and once on white.
 * The screen then works out each object's see-through picture from its black and white pages (see `matte`), crops it, and the
 * slide becomes the still picture plus one picture per object, each with the entrance or exit PowerPoint gave it.
 *
 * Pure: it is given the unzipped files and returns the files of the layer deck (to zip) and the plan of its pages.
 */
import { parseXml } from './xml'
import { parseTiming, combineEffects, type AnimEntry, type Files } from './pptx'
import type { ElementAnimation } from './animation'

export const MAX_LAYERS_PER_SLIDE = 40
export const MAX_LAYER_PAGES = 1500

/** What the pages of the layer deck hold: for each slide, its still page then two pages per animated object, in this order. */
export interface LayerPlan {
  slides: { units: ElementAnimation[] }[]
  aspect: number // slide width / height
  pages: number
  leftStill: number // objects that animate but stay in the still picture (too many on one slide, or not found)
}

export const pagesOf = (plan: Pick<LayerPlan, 'slides'>): number => plan.slides.reduce((n, s) => n + 1 + 2 * s.units.length, 0)

// ---------- a small reader that remembers where each element sits in the text, so it can be edited in place ----------

export interface RNode { name: string; local: string; start: number; openEnd: number; end: number; selfClose: boolean; children: RNode[] }

const localOf = (n: string) => n.slice(n.indexOf(':') + 1)

export function parseRaw(s: string): RNode {
  const stack: RNode[] = []
  let root: RNode | null = null
  let i = 0
  while (i < s.length) {
    const lt = s.indexOf('<', i)
    if (lt < 0) break
    if (s.startsWith('<!--', lt)) { const e = s.indexOf('-->', lt + 4); if (e < 0) throw new Error('Unterminated comment'); i = e + 3; continue }
    if (s.startsWith('<![CDATA[', lt)) { const e = s.indexOf(']]>', lt + 9); if (e < 0) throw new Error('Unterminated CDATA'); i = e + 3; continue }
    if (s.startsWith('<?', lt) || s.startsWith('<!', lt)) { const e = s.indexOf('>', lt); if (e < 0) throw new Error('Unterminated declaration'); i = e + 1; continue }
    if (s[lt + 1] === '/') {
      const e = s.indexOf('>', lt)
      if (e < 0) throw new Error('Unterminated tag')
      const open = stack.pop()
      if (!open || open.name !== s.slice(lt + 2, e).trim()) throw new Error('Mismatched closing tag')
      open.end = e + 1
      i = e + 1
      continue
    }
    let j = lt + 1, quote = ''
    for (; j < s.length; j++) {
      const c = s[j]
      if (quote) { if (c === quote) quote = '' } else if (c === '"' || c === "'") quote = c
      else if (c === '>') break
    }
    if (j >= s.length) throw new Error('Unterminated tag')
    const selfClose = s[j - 1] === '/'
    const name = /^[^\s/>]+/.exec(s.slice(lt + 1, j))?.[0]
    if (!name) throw new Error('Malformed tag')
    const node: RNode = { name, local: localOf(name), start: lt, openEnd: j + 1, end: j + 1, selfClose, children: [] }
    if (stack.length) stack[stack.length - 1].children.push(node)
    else if (root) throw new Error('More than one root element')
    else root = node
    if (!selfClose) { stack.push(node); if (stack.length > 100) throw new Error('XML is nested too deeply') }
    i = j + 1
  }
  if (stack.length || !root) throw new Error('Incomplete XML')
  return root
}

const kid = (n: RNode | undefined, local: string): RNode | undefined => n?.children.find((c) => c.local === local)
const kidsOf = (n: RNode, local: string): RNode[] => n.children.filter((c) => c.local === local)
function findAll(n: RNode, local: string, out: RNode[] = []): RNode[] {
  for (const c of n.children) { if (c.local === local) out.push(c); findAll(c, local, out) }
  return out
}
const attrOf = (s: string, n: RNode, name: string): string | undefined => {
  const m = new RegExp(`\\s${name.replace(':', '\\:')}\\s*=\\s*("([^"]*)"|'([^']*)')`).exec(s.slice(n.start, n.openEnd))
  return m ? (m[2] ?? m[3]) : undefined
}

interface Edit { at: number; to: number; text: string }
function applyEdits(s: string, edits: Edit[]): string {
  const sorted = [...edits].sort((a, b) => b.at - a.at || b.to - a.to)
  let out = s
  let floor = Infinity
  for (const e of sorted) {
    if (e.to > floor) continue // inside something already replaced
    out = out.slice(0, e.at) + e.text + out.slice(e.to)
    floor = e.at
  }
  return out
}

/** The tag that opens `n`, with each attribute set (or removed when its value is null), as one edit. */
function withAttrs(s: string, n: RNode, set: Record<string, string | null>): Edit {
  let open = s.slice(n.start, n.openEnd)
  for (const [attr, value] of Object.entries(set)) {
    open = open.replace(new RegExp(`\\s${attr}\\s*=\\s*("[^"]*"|'[^']*')`), '')
    if (value !== null) open = open.replace(/^(<[^\s/>]+)/, `$1 ${attr}="${value}"`)
  }
  return { at: n.start, to: n.openEnd, text: open }
}

const SHAPE_TAGS = new Set(['sp', 'pic', 'grpSp', 'graphicFrame', 'cxnSp', 'contentPart', 'AlternateContent'])
const shapeId = (s: string, n: RNode): string | undefined => {
  if (n.local === 'AlternateContent') return undefined
  const nv = n.children.find((c) => c.local.startsWith('nv') && c.local.endsWith('Pr'))
  const c = kid(nv, 'cNvPr')
  return c ? attrOf(s, c, 'id') : undefined
}

/** The chain of elements from the shape tree down to the shape with this id (groups first), or null. */
function chainTo(s: string, tree: RNode, id: string): RNode[] | null {
  for (const c of tree.children) {
    if (!SHAPE_TAGS.has(c.local)) continue
    if (shapeId(s, c) === id) return [c]
    if (c.local === 'grpSp') { const inner = chainTo(s, c, id); if (inner) return [c, ...inner] }
    if (c.local === 'AlternateContent') {
      // Newer content in two versions: kept whole when the object is inside it.
      const inside = findAll(c, 'cNvPr').some((p) => attrOf(s, p, 'id') === id)
      if (inside) return [c]
    }
  }
  return null
}

const BLACK = '<p:bg><p:bgPr><a:solidFill><a:srgbClr val="000000"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>'
const WHITE = '<p:bg><p:bgPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>'
const CLEAR_FILL = '<a:solidFill><a:srgbClr val="000000"><a:alpha val="0"/></a:srgbClr></a:solidFill>'
const FILLS = new Set(['noFill', 'solidFill', 'gradFill', 'blipFill', 'pattFill', 'grpFill'])

/** Makes the text of a paragraph invisible (its letters and its bullet) without moving anything. */
function hideParagraph(s: string, p: RNode, edits: Edit[]): void {
  for (const r of p.children) {
    if (r.local !== 'r' && r.local !== 'fld') continue
    const rPr = kid(r, 'rPr')
    if (!rPr) { const first = r.children[0]; edits.push({ at: first ? first.start : r.openEnd, to: first ? first.start : r.openEnd, text: `<a:rPr>${CLEAR_FILL}</a:rPr>` }); continue }
    if (rPr.selfClose) { edits.push({ at: rPr.start, to: rPr.end, text: `${s.slice(rPr.start, rPr.end - 2).trimEnd()}>${CLEAR_FILL}</${rPr.name}>` }); continue }
    // Its own fill, outline, glow and highlight go; the clear fill goes first (where DrawingML expects the fill after the outline).
    for (const c of rPr.children) if (FILLS.has(c.local) || ['ln', 'effectLst', 'effectDag', 'highlight'].includes(c.local)) edits.push({ at: c.start, to: c.end, text: '' })
    edits.push({ at: rPr.openEnd, to: rPr.openEnd, text: CLEAR_FILL })
  }
  // The bullet: no bullet at all keeps the indent and hides the mark.
  const pPr = kid(p, 'pPr')
  const noBullet = '<a:buNone/>'
  if (!pPr) { edits.push({ at: p.openEnd, to: p.openEnd, text: `<a:pPr>${noBullet}</a:pPr>` }); return }
  if (pPr.selfClose) { edits.push({ at: pPr.start, to: pPr.end, text: `${s.slice(pPr.start, pPr.end - 2).trimEnd()}>${noBullet}</${pPr.name}>` }); return }
  const bullets = pPr.children.filter((c) => ['buNone', 'buAutoNum', 'buChar', 'buBlip'].includes(c.local))
  for (const b of bullets) edits.push({ at: b.start, to: b.end, text: '' })
  const after = [...pPr.children].reverse().find((c) => ['lnSpc', 'spcBef', 'spcAft', 'buClrTx', 'buClr', 'buSzTx', 'buSzPct', 'buSzPts', 'buFontTx', 'buFont'].includes(c.local))
  const at = after ? after.end : pPr.openEnd
  edits.push({ at, to: at, text: noBullet })
}

/** Takes the box itself away (its fill, outline and shadow), leaving only its words. */
function clearBox(s: string, sp: RNode, edits: Edit[]): void {
  const spPr = kid(sp, 'spPr')
  if (!spPr) return
  const clear = '<a:noFill/><a:ln><a:noFill/></a:ln><a:effectLst/>'
  if (spPr.selfClose) { edits.push({ at: spPr.start, to: spPr.end, text: `${s.slice(spPr.start, spPr.end - 2).trimEnd()}>${clear}</${spPr.name}>` }); return }
  for (const c of spPr.children) if (FILLS.has(c.local) || ['ln', 'effectLst', 'effectDag', 'scene3d', 'sp3d'].includes(c.local)) edits.push({ at: c.start, to: c.end, text: '' })
  const geom = spPr.children.find((c) => c.local === 'prstGeom' || c.local === 'custGeom') ?? kid(spPr, 'xfrm')
  const at = geom ? geom.end : spPr.openEnd
  edits.push({ at, to: at, text: clear })
}

interface Unit { id: string; para: [number, number] | null; anim: ElementAnimation; order: number }

/** The objects on one slide that build on click, in stacking order (back to front). */
export function unitsOf(xml: string): { units: Unit[]; missing: number } {
  const entries = parseTiming(parseXml(xml))
  if (entries.length === 0) return { units: [], missing: 0 }
  const root = parseRaw(xml)
  const tree = findAll(root, 'spTree')[0]
  if (!tree) return { units: [], missing: 0 }
  const order = new Map<string, number>()
  let n = 0
  const walk = (node: RNode) => { for (const c of node.children) { if (!SHAPE_TAGS.has(c.local)) continue; const id = shapeId(xml, c); if (id && !order.has(id)) order.set(id, n++); if (c.local === 'grpSp') walk(c) } }
  walk(tree)
  const units: Unit[] = []
  let missing = 0
  // Round 78: every effect on one object (entrance, emphasis, motion path, exit) is kept together.
  const groups = new Map<string, { id: string; para: [number, number] | null; order: number; list: AnimEntry[] }>()
  for (const e of entries) {
    const at = order.get(e.shapeId)
    const chain = at === undefined ? null : chainTo(xml, tree, e.shapeId)
    if (!chain) { missing++; continue }
    const target = chain[chain.length - 1]
    const byPara = e.para && target.local === 'sp' && !!kid(target, 'txBody')
    const key = byPara ? `${e.shapeId}:${e.para![0]}-${e.para![1]}` : e.shapeId
    const g = groups.get(key)
    if (g) { g.list.push(e); continue }
    // A box animated as a whole and also paragraph by paragraph: the first way wins.
    if ((!byPara && [...groups.keys()].some((k) => k.startsWith(`${e.shapeId}:`))) || (byPara && groups.has(e.shapeId))) continue
    groups.set(key, { id: e.shapeId, para: byPara ? e.para : null, order: at! + (byPara ? e.para![0] / 1000 : 0), list: [e] })
  }
  for (const g of groups.values()) {
    const anim = combineEffects(g.list)
    if (anim) units.push({ id: g.id, para: g.para, anim, order: g.order })
  }
  units.sort((a, b) => a.order - b.order)
  return { units, missing }
}

/** The slide without the objects that animate (paragraphs that animate are hidden in place). */
export function stillPage(xml: string, units: readonly Unit[]): string {
  const root = parseRaw(xml)
  const tree = findAll(root, 'spTree')[0]
  const edits: Edit[] = [withAttrs(xml, root, { show: null })]
  if (tree) {
    for (const u of units) {
      const chain = chainTo(xml, tree, u.id)
      if (!chain) continue
      const target = chain[chain.length - 1]
      if (!u.para) { edits.push({ at: target.start, to: target.end, text: '' }); continue }
      const body = kid(target, 'txBody')
      if (body) kidsOf(body, 'p').forEach((p, i) => { if (i >= u.para![0] && i <= u.para![1]) hideParagraph(xml, p, edits) })
    }
  }
  dropTiming(root, edits)
  return applyEdits(xml, edits)
}

/** One animated object alone on a plain black or white slide, with nothing from the layout or master behind it. */
export function layerPage(xml: string, unit: Unit, color: 'black' | 'white'): string {
  const root = parseRaw(xml)
  const cSld = kid(root, 'cSld')
  const tree = cSld ? kid(cSld, 'spTree') : undefined
  if (!cSld || !tree) return xml
  const edits: Edit[] = [withAttrs(xml, root, { show: null, showMasterSp: '0' })]
  const bg = kid(cSld, 'bg')
  if (bg) edits.push({ at: bg.start, to: bg.end, text: color === 'black' ? BLACK : WHITE })
  else edits.push({ at: cSld.openEnd, to: cSld.openEnd, text: color === 'black' ? BLACK : WHITE })
  const chain = chainTo(xml, tree, unit.id) ?? []
  let level: RNode = tree
  for (const keep of chain) {
    for (const c of level.children) if (SHAPE_TAGS.has(c.local) && c !== keep) edits.push({ at: c.start, to: c.end, text: '' })
    level = keep
  }
  if (chain.length === 0) for (const c of tree.children) if (SHAPE_TAGS.has(c.local)) edits.push({ at: c.start, to: c.end, text: '' })
  const target = chain[chain.length - 1]
  if (unit.para && target) {
    const body = kid(target, 'txBody')
    if (body) kidsOf(body, 'p').forEach((p, i) => { if (i < unit.para![0] || i > unit.para![1]) hideParagraph(xml, p, edits) })
    clearBox(xml, target, edits)
  }
  dropTiming(root, edits)
  return applyEdits(xml, edits)
}

/** The copies do not animate, and their animations would point at objects that are no longer there. */
function dropTiming(root: RNode, edits: Edit[]): void {
  for (const c of root.children) if (c.local === 'timing' || c.local === 'build') edits.push({ at: c.start, to: c.end, text: '' })
}

const dec = new TextDecoder('utf-8')
const enc = new TextEncoder()
const SLIDE_TYPE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide'
const SLIDE_CT = 'application/vnd.openxmlformats-officedocument.presentationml.slide+xml'
const resolve = (base: string, target: string): string => {
  if (target.startsWith('/')) return target.slice(1)
  const parts = base.split('/').slice(0, -1)
  for (const p of target.split('/')) { if (p === '..') parts.pop(); else if (p && p !== '.') parts.push(p) }
  return parts.join('/')
}


/**
 * The layer deck: the original file with its slides replaced by the pages described above. Speaker notes, comments and sections
 * are left out of it (it is only drawn, never kept). Returns null when no slide has an animation worth drawing this way.
 */
export function buildLayerDeck(files: Files, maxPages = MAX_LAYER_PAGES): { files: Map<string, Uint8Array>; plan: LayerPlan } | null {
  const text = (p: string) => { const b = files.get(p); return b ? dec.decode(b) : null }
  const presXml = text('ppt/presentation.xml')
  const presRelsXml = text('ppt/_rels/presentation.xml.rels')
  const typesXml = text('[Content_Types].xml')
  if (!presXml || !presRelsXml || !typesXml) return null
  const relsRoot = parseRaw(presRelsXml)
  const rels = new Map<string, { target: string; type: string; node: RNode }>()
  for (const r of kidsOf(relsRoot, 'Relationship')) {
    const id = attrOf(presRelsXml, r, 'Id'), target = attrOf(presRelsXml, r, 'Target'), type = attrOf(presRelsXml, r, 'Type')
    if (id && target && type) rels.set(id, { target: resolve('ppt/presentation.xml', target), type, node: r })
  }
  const presRoot = parseRaw(presXml)
  const sldIdLst = kid(presRoot, 'sldIdLst')
  if (!sldIdLst) return null
  const order = kidsOf(sldIdLst, 'sldId').map((n) => rels.get(attrOf(presXml, n, 'r:id') ?? '')?.target).filter((t): t is string => !!t && files.has(t))
  const sz = findAll(presRoot, 'sldSz')[0]
  const cx = Number(sz ? attrOf(presXml, sz, 'cx') : 9144000) || 9144000, cy = Number(sz ? attrOf(presXml, sz, 'cy') : 6858000) || 6858000

  // Which objects animate, slide by slide, within the page budget.
  const slides: { file: string; xml: string; units: Unit[] }[] = []
  let leftStill = 0, any = false, pages = 0
  for (const file of order.slice(0, 500)) {
    const xml = text(file)
    if (!xml) continue
    let units: Unit[] = []
    try { const u = unitsOf(xml); units = u.units; leftStill += u.missing } catch { units = [] }
    pages += 1
    if (units.length > MAX_LAYERS_PER_SLIDE) { leftStill += units.length - MAX_LAYERS_PER_SLIDE; units = units.slice(0, MAX_LAYERS_PER_SLIDE) }
    const room = Math.max(0, Math.floor((maxPages - pages - (order.length - slides.length - 1)) / 2))
    if (units.length > room) { leftStill += units.length - room; units = units.slice(0, room) }
    pages += 2 * units.length
    if (units.length) any = true
    slides.push({ file, xml, units })
  }
  if (!any) return null

  const out = new Map<string, Uint8Array>()
  const dropped = new Set<string>()
  for (const [p] of files) if (/^ppt\/(slides|notesSlides|comments)\//.test(p)) dropped.add(p)
  for (const [p, b] of files) if (!dropped.has(p)) out.set(p, b)

  // The pages, as new slide parts that use the original slide's layout and pictures.
  const newRels: string[] = []
  const newIds: string[] = []
  const overrides: string[] = []
  let n = 0
  const addPage = (from: string, xml: string) => {
    n++
    const name = `ppt/slides/slide${n}.xml`
    out.set(name, enc.encode(xml))
    const relsXml = text(from.replace(/([^/]+)$/, '_rels/$1.rels'))
    if (relsXml) {
      const root = parseRaw(relsXml)
      const edits: Edit[] = []
      for (const r of kidsOf(root, 'Relationship')) {
        const type = attrOf(relsXml, r, 'Type') ?? ''
        if (/\/(notesSlide|comments|commentAuthors|slide)$/.test(type) && !/slideLayout$/.test(type)) edits.push({ at: r.start, to: r.end, text: '' })
      }
      out.set(`ppt/slides/_rels/slide${n}.xml.rels`, enc.encode(applyEdits(relsXml, edits)))
    }
    newRels.push(`<Relationship Id="rIdCueLayer${n}" Type="${SLIDE_TYPE}" Target="slides/slide${n}.xml"/>`)
    newIds.push(`<p:sldId id="${255 + n}" r:id="rIdCueLayer${n}"/>`)
    overrides.push(`<Override PartName="/ppt/slides/slide${n}.xml" ContentType="${SLIDE_CT}"/>`)
  }
  for (const s of slides) {
    addPage(s.file, stillPage(s.xml, s.units))
    for (const u of s.units) { addPage(s.file, layerPage(s.xml, u, 'black')); addPage(s.file, layerPage(s.xml, u, 'white')) }
  }

  // presentation.xml: the new slide list; sections and custom shows (which name the old slides) go.
  const presEdits: Edit[] = [{ at: sldIdLst.openEnd, to: sldIdLst.end - `</${sldIdLst.name}>`.length, text: newIds.join('') }]
  if (sldIdLst.selfClose) presEdits[0] = { at: sldIdLst.start, to: sldIdLst.end, text: `<p:sldIdLst>${newIds.join('')}</p:sldIdLst>` }
  for (const c of presRoot.children) if (c.local === 'custShowLst') presEdits.push({ at: c.start, to: c.end, text: '' })
  for (const ext of findAll(presRoot, 'ext')) if (findAll(ext, 'sectionLst').length) presEdits.push({ at: ext.start, to: ext.end, text: '' })
  out.set('ppt/presentation.xml', enc.encode(applyEdits(presXml, presEdits)))

  const relEdits: Edit[] = []
  for (const r of rels.values()) if (r.type.endsWith('/slide')) relEdits.push({ at: r.node.start, to: r.node.end, text: '' })
  relEdits.push({ at: relsRoot.end - `</${relsRoot.name}>`.length, to: relsRoot.end - `</${relsRoot.name}>`.length, text: newRels.join('') })
  out.set('ppt/_rels/presentation.xml.rels', enc.encode(applyEdits(presRelsXml, relEdits)))

  const typesRoot = parseRaw(typesXml)
  const typeEdits: Edit[] = []
  for (const o of kidsOf(typesRoot, 'Override')) {
    const part = (attrOf(typesXml, o, 'PartName') ?? '').replace(/^\//, '')
    if (dropped.has(part)) typeEdits.push({ at: o.start, to: o.end, text: '' })
  }
  typeEdits.push({ at: typesRoot.end - `</${typesRoot.name}>`.length, to: typesRoot.end - `</${typesRoot.name}>`.length, text: overrides.join('') })
  out.set('[Content_Types].xml', enc.encode(applyEdits(typesXml, typeEdits)))

  const plan: LayerPlan = { slides: slides.map((s) => ({ units: s.units.map((u) => u.anim) })), aspect: cx / cy, pages: 0, leftStill }
  plan.pages = pagesOf(plan)

  return { files: out, plan }
}

// ---------- the screen's half: a see-through picture from the black and white pages ----------

/**
 * Works out an object's own colours and see-through-ness from the same object drawn on black and on white.
 * On black a pixel is a·c, on white a·c + (1 − a)·255, so a = 1 − (white − black) / 255 and c = black / a.
 * Writes the result into `black` (as RGBA) and returns the box that holds every visible pixel, or null when nothing shows.
 */
export function matte(black: Uint8ClampedArray, white: Uint8ClampedArray, width: number, height: number): { x: number; y: number; w: number; h: number } | null {
  let x0 = width, y0 = height, x1 = -1, y1 = -1
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      const d = ((white[i] - black[i]) + (white[i + 1] - black[i + 1]) + (white[i + 2] - black[i + 2])) / 3
      let a = 1 - d / 255
      if (a < 4 / 255) a = 0
      else if (a > 1) a = 1
      if (a === 0) { black[i] = black[i + 1] = black[i + 2] = black[i + 3] = 0; continue }
      black[i] = Math.min(255, Math.round(black[i] / a))
      black[i + 1] = Math.min(255, Math.round(black[i + 1] / a))
      black[i + 2] = Math.min(255, Math.round(black[i + 2] / a))
      black[i + 3] = Math.round(a * 255)
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }
}
