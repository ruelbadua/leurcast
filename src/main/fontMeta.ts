import { brotliDecompressSync, inflateSync } from 'node:zlib'

/**
 * Round 65: a font file's own family name, weight and style, read from its `name` and `OS/2` tables (with `head` as the fallback for
 * the style), so a font added in LeurCast is named as its maker named it instead of being guessed from the file name. TrueType and
 * OpenType files are read directly; WOFF tables are inflated one by one; WOFF2 has its single Brotli stream decompressed and its
 * table directory walked (the name and OS/2 tables are never transformed in WOFF2, so they are read as they come). Collections
 * (.ttc) and anything damaged return null, and the caller keeps the guess from the file name.
 */
export interface FontMeta { family: string; weight: number; style: 'normal' | 'italic'; fullName?: string }

const MAX_TABLES = 512
const MAX_OUT = 32 * 1024 * 1024

/** WOFF2's known-table list (the six-bit tag index in its table directory). */
const WOFF2_TAGS = ['cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm', 'glyf', 'loca', 'prep', 'CFF ', 'VORG', 'EBDT', 'EBLC',
  'gasp', 'hdmx', 'kern', 'LTSH', 'PCLT', 'VDMX', 'vhea', 'vmtx', 'BASE', 'GDEF', 'GPOS', 'GSUB', 'EBSC', 'JSTF', 'MATH', 'CBDT', 'CBLC', 'COLR', 'CPAL',
  'SVG ', 'sbix', 'acnt', 'avar', 'bdat', 'bloc', 'bsln', 'cvar', 'fdsc', 'feat', 'fmtx', 'fvar', 'gvar', 'hsty', 'just', 'lcar', 'mort', 'morx', 'opbd',
  'prop', 'trak', 'Zapf', 'Silf', 'Glat', 'Gloc', 'Feat', 'Sill']

type Tables = Map<string, Buffer>
const WANT = new Set(['name', 'OS/2', 'head'])

function sfntTables(b: Buffer, at = 0): Tables | null {
  if (at + 12 > b.length) return null
  const n = b.readUInt16BE(at + 4)
  if (n > MAX_TABLES || at + 12 + n * 16 > b.length) return null
  const out: Tables = new Map()
  for (let i = 0; i < n; i++) {
    const r = at + 12 + i * 16, tag = b.toString('latin1', r, r + 4), off = b.readUInt32BE(r + 8), len = b.readUInt32BE(r + 12)
    if (WANT.has(tag) && off + len <= b.length) out.set(tag, b.subarray(off, off + len))
  }
  return out
}

function woffTables(b: Buffer): Tables | null {
  if (b.length < 44) return null
  const n = b.readUInt16BE(12)
  if (n > MAX_TABLES || 44 + n * 20 > b.length) return null
  const out: Tables = new Map()
  for (let i = 0; i < n; i++) {
    const r = 44 + i * 20, tag = b.toString('latin1', r, r + 4), off = b.readUInt32BE(r + 4), comp = b.readUInt32BE(r + 8), orig = b.readUInt32BE(r + 12)
    if (!WANT.has(tag) || off + comp > b.length || orig > MAX_OUT) continue
    const raw = b.subarray(off, off + comp)
    out.set(tag, comp < orig ? inflateSync(raw, { maxOutputLength: orig }) : raw)
  }
  return out
}

function base128(b: Buffer, at: { p: number }): number {
  let v = 0
  for (let i = 0; i < 5; i++) {
    if (at.p >= b.length) throw new Error('short')
    const x = b[at.p++]
    if (i === 0 && x === 0x80) throw new Error('leading zero')
    if (v & 0xfe000000) throw new Error('overflow')
    v = (v << 7) | (x & 0x7f)
    if (!(x & 0x80)) return v >>> 0
  }
  throw new Error('too long')
}

function woff2Tables(b: Buffer): Tables | null {
  if (b.length < 48) return null
  if (b.toString('latin1', 4, 8) === 'ttcf') return null // a collection: several fonts in one file
  const n = b.readUInt16BE(12), compressed = b.readUInt32BE(20)
  if (n > MAX_TABLES) return null
  const at = { p: 48 }
  const dir: { tag: string; len: number }[] = []
  for (let i = 0; i < n; i++) {
    if (at.p >= b.length) return null
    const flags = b[at.p++]
    let tag: string
    if ((flags & 0x3f) === 63) { if (at.p + 4 > b.length) return null; tag = b.toString('latin1', at.p, at.p + 4); at.p += 4 } else tag = WOFF2_TAGS[flags & 0x3f]
    const version = (flags >> 6) & 3
    const orig = base128(b, at)
    // glyf and loca are transformed when the version is 0; any other table when it is not.
    const transformed = tag === 'glyf' || tag === 'loca' ? version === 0 : version !== 0
    const len = transformed ? base128(b, at) : orig
    dir.push({ tag, len })
  }
  if (at.p + compressed > b.length) return null
  const total = dir.reduce((a, d) => a + d.len, 0)
  if (total > MAX_OUT) return null
  const data = brotliDecompressSync(b.subarray(at.p, at.p + compressed), { maxOutputLength: Math.max(total, 1) })
  const out: Tables = new Map()
  let off = 0
  for (const d of dir) {
    if (WANT.has(d.tag) && off + d.len <= data.length) out.set(d.tag, data.subarray(off, off + d.len))
    off += d.len
  }
  return out
}

const utf16be = (b: Buffer): string => { let s = ''; for (let i = 0; i + 1 < b.length; i += 2) s += String.fromCharCode(b.readUInt16BE(i)); return s }

/** The best string for a name id: Windows English first, then any Windows or Unicode one, then a Macintosh Roman one. */
function nameString(t: Buffer, id: number): string | undefined {
  if (t.length < 6) return undefined
  const count = t.readUInt16BE(2), store = t.readUInt16BE(4)
  let best: { score: number; s: string } | undefined
  for (let i = 0; i < count; i++) {
    const r = 6 + i * 12
    if (r + 12 > t.length) break
    const platform = t.readUInt16BE(r), enc = t.readUInt16BE(r + 2), lang = t.readUInt16BE(r + 4), nameId = t.readUInt16BE(r + 6), len = t.readUInt16BE(r + 8), off = t.readUInt16BE(r + 10)
    if (nameId !== id || store + off + len > t.length) continue
    const raw = t.subarray(store + off, store + off + len)
    let score = 0, s: string
    if (platform === 3 && (enc === 1 || enc === 10 || enc === 0)) { s = utf16be(raw); score = lang === 0x409 ? 4 : 3 }
    else if (platform === 0) { s = utf16be(raw); score = 2 }
    else if (platform === 1 && enc === 0) { s = raw.toString('latin1'); score = lang === 0 ? 1.5 : 1 }
    else continue
    s = s.replace(/\0/g, '').trim()
    if (s && (!best || score > best.score)) best = { score, s }
  }
  return best?.s
}

const WEIGHT_WORD = /\s+(hairline|thin|extra ?light|ultra ?light|light|regular|book|normal|medium|semi ?bold|demi ?bold|extra ?bold|ultra ?bold|bold|black|heavy|italic|oblique)$/i
/** "Poppins ExtraBold Italic" → "Poppins"; a name that is only such words stays as it is. */
export function stripWeightWords(family: string): string {
  let f = family.trim()
  for (let i = 0; i < 4; i++) { const n = f.replace(WEIGHT_WORD, ''); if (n === f || !n.trim()) break; f = n.trim() }
  return f
}

/** Reads a font file's own name, weight and style; null when it is not a single font this can read. */
export function readFontMeta(b: Buffer): FontMeta | null {
  try {
    if (b.length < 12) return null
    const sig = b.toString('latin1', 0, 4)
    const tables = sig === 'wOFF' ? woffTables(b) : sig === 'wOF2' ? woff2Tables(b)
      : sig === 'OTTO' || sig === 'true' || b.readUInt32BE(0) === 0x00010000 ? sfntTables(b) : null
    return tables ? metaOf(tables) : null
  } catch {
    return null
  }
}

/** Round 66: where each font in a collection (.ttc / .otc) starts; null when the file is not a collection. */
function collectionOffsets(b: Buffer): number[] | null {
  if (b.length < 16 || b.toString('latin1', 0, 4) !== 'ttcf') return null
  const n = b.readUInt32BE(8)
  if (n < 1 || n > 256 || 12 + n * 4 > b.length) return null
  const out: number[] = []
  for (let i = 0; i < n; i++) { const o = b.readUInt32BE(12 + i * 4); if (o + 12 > b.length) return null; out.push(o) }
  return out
}

export const isFontCollection = (b: Buffer): boolean => collectionOffsets(b) !== null

/** Round 66: the fonts in a collection file, each with its place in the file; [] when it is not one (or none can be read). */
export function readCollectionMeta(b: Buffer): (FontMeta & { index: number })[] {
  const offs = collectionOffsets(b)
  if (!offs) return []
  const out: (FontMeta & { index: number })[] = []
  offs.forEach((o, index) => {
    try { const t = sfntTables(b, o); const m = t ? metaOf(t) : null; if (m) out.push({ ...m, index }) } catch { /* skip that one */ }
  })
  return out
}

/**
 * Round 66: one font of a collection as a font file of its own (its tables copied after a fresh table directory), so it can be
 * added and served like any TrueType or OpenType file. Returns the bytes and 'ttf' or 'otf'; null when that font cannot be read.
 */
export function extractFromCollection(b: Buffer, index: number): { bytes: Buffer; ext: 'ttf' | 'otf' } | null {
  const offs = collectionOffsets(b)
  const at = offs?.[index]
  if (at === undefined) return null
  const version = b.readUInt32BE(at), n = b.readUInt16BE(at + 4)
  if (n < 1 || n > MAX_TABLES || at + 12 + n * 16 > b.length) return null
  const recs: { tag: Buffer; sum: number; off: number; len: number }[] = []
  for (let i = 0; i < n; i++) {
    const r = at + 12 + i * 16, off = b.readUInt32BE(r + 8), len = b.readUInt32BE(r + 12)
    if (off + len > b.length) return null
    recs.push({ tag: b.subarray(r, r + 4), sum: b.readUInt32BE(r + 4), off, len })
  }
  const head = Buffer.alloc(12 + n * 16)
  head.writeUInt32BE(version, 0); head.writeUInt16BE(n, 4)
  let p2 = 1, log = 0; while (p2 * 2 <= n) { p2 *= 2; log++ }
  head.writeUInt16BE(p2 * 16, 6); head.writeUInt16BE(log, 8); head.writeUInt16BE(n * 16 - p2 * 16, 10)
  const bodies: Buffer[] = []
  let off = head.length
  recs.forEach((r, i) => {
    const o = 12 + i * 16
    r.tag.copy(head, o); head.writeUInt32BE(r.sum, o + 4); head.writeUInt32BE(off, o + 8); head.writeUInt32BE(r.len, o + 12)
    const body = b.subarray(r.off, r.off + r.len), pad = (4 - (r.len % 4)) % 4
    bodies.push(body, Buffer.alloc(pad)); off += r.len + pad
  })
  return { bytes: Buffer.concat([head, ...bodies]), ext: version === 0x4f54544f ? 'otf' : 'ttf' }
}

function metaOf(tables: Tables): FontMeta | null {
  {
    const name = tables.get('name')
    if (!name) return null
    // The typographic family (16) is the family as a whole; the older family name (1) often carries the weight ("Poppins
    // ExtraBold"), which LeurCast keeps separately, so those words come off its end.
    const typo = nameString(name, 16)
    const family = (typo ?? stripWeightWords(nameString(name, 1) ?? '')).slice(0, 80)
    if (!family) return null
    const os2 = tables.get('OS/2'), head = tables.get('head')
    let weight = 400, italic = false
    if (os2 && os2.length >= 64) {
      const w = os2.readUInt16BE(4)
      if (w >= 1 && w <= 1000) weight = w
      const sel = os2.readUInt16BE(62)
      italic = (sel & 1) !== 0 || (sel & (1 << 9)) !== 0
    } else if (head && head.length >= 46) {
      const mac = head.readUInt16BE(44)
      if (mac & 1) weight = 700
      italic = (mac & 2) !== 0
    }
    const sub = nameString(name, 17) ?? nameString(name, 2) ?? ''
    if (!italic && /italic|oblique/i.test(sub)) italic = true
    weight = Math.min(900, Math.max(100, Math.round(weight / 100) * 100))
    return { family, weight, style: italic ? 'italic' : 'normal', fullName: nameString(name, 4)?.slice(0, 120) }
  }
}
