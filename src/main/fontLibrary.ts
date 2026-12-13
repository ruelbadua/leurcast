import { promises as fs } from 'fs'
import { join } from 'path'
import { createHash } from 'crypto'
import { fontFileName, googleCssUrl, isFontFile, isSystemFont, parseGoogleCss, sniffFontExt, type FontFile } from '@shared/fonts'

// Google sends woff2 (the smallest files) to current browsers.
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36'

/**
 * The fonts the app has added for imported presentations: kept in a folder next to the media library, listed in index.json, and
 * served to every window. A font is downloaded once, from Google Fonts only, and only when this computer does not have it.
 */
export class FontLibrary {
  private fonts: FontFile[] = []
  private loaded = false
  constructor(public readonly dir: string, private onChange: (f: FontFile[]) => void = () => {}, private fetchImpl: typeof fetch = fetch, private installed: () => Promise<Set<string>> = async () => new Set()) {}

  /** The list as last read (call list() once at start). */
  cached(): FontFile[] { return this.fonts }

  async list(): Promise<FontFile[]> {
    if (!this.loaded) {
      this.loaded = true
      try { const j = JSON.parse(await fs.readFile(join(this.dir, 'index.json'), 'utf8')) as unknown; this.fonts = Array.isArray(j) ? j.filter(isFontFile) : [] } catch { this.fonts = [] }
    }
    return this.fonts
  }

  /** Round 63: the faces of a family, with their bytes (for a countdown design file). Only fonts this library holds (Google Fonts). */
  async faces(family: string): Promise<{ face: FontFile; bytes: Buffer }[]> {
    const key = family.trim().toLowerCase()
    const out: { face: FontFile; bytes: Buffer }[] = []
    // Round 64: an operator's own font travels only when they ticked that its licence allows sharing.
    for (const f of (await this.list()).filter((x) => x.family.toLowerCase() === key && (!x.own || x.share))) {
      try { out.push({ face: f, bytes: await fs.readFile(join(this.dir, f.file)) }) } catch { /* a missing file is skipped */ }
    }
    return out
  }

  /**
   * Round 63: adds font faces carried in a countdown design file. Each must be a woff2 file (checked by its first bytes) of a sane
   * size; a face already here (same family, weight, style and characters) is skipped. Returns the families that were added.
   */
  async addFaces(faces: readonly { family: string; weight: number; style: 'normal' | 'italic'; range: string; bytes: Buffer }[]): Promise<string[]> {
    const current = await this.list()
    const added: FontFile[] = []
    for (const f of faces.slice(0, 40)) {
      const ext = sniffFontExt(f.bytes)
      if (!/^[\p{L}\p{N} ._\-&()+]{1,80}$/u.test(f.family) || f.bytes.length < 100 || f.bytes.length > 5_000_000 || !ext) continue
      const same = (x: FontFile): boolean => x.family.toLowerCase() === f.family.toLowerCase() && x.weight === f.weight && x.style === f.style && x.range === f.range
      if (current.some(same) || added.some(same)) continue
      const file = fontFileName(f.family, f.weight, f.style, `cd${createHash('sha1').update(f.range).digest('hex').slice(0, 8)}`, ext)
      await fs.mkdir(this.dir, { recursive: true })
      await fs.writeFile(join(this.dir, file), f.bytes)
      added.push({ family: f.family, weight: f.weight, style: f.style, file, range: f.range })
    }
    if (added.length) { this.fonts = [...this.fonts, ...added]; await fs.writeFile(join(this.dir, 'index.json'), JSON.stringify(this.fonts)); this.onChange(this.fonts) }
    return [...new Set(added.map((f) => f.family))]
  }

  /**
   * Round 64: adds a font file the operator chose (woff2, woff, TrueType or OpenType, checked by its first bytes, up to 5 MB) under
   * the family, weight and style they gave. `share` is their tick that the font's licence allows sharing: only then does it go
   * inside exported countdown designs. Adding the same face again replaces it.
   */
  async addOwn(f: { family: string; weight: number; style: 'normal' | 'italic'; bytes: Buffer; share: boolean }): Promise<FontFile> {
    const family = f.family.trim()
    if (!/^[\p{L}\p{N} ._\-&()+]{1,80}$/u.test(family)) throw new Error('Give the font a name of letters, digits and spaces (up to 80).')
    if (!Number.isInteger(f.weight) || f.weight < 100 || f.weight > 900 || f.weight % 100 !== 0) throw new Error('The weight must be 100 to 900.')
    if (f.bytes.length > 5_000_000) throw new Error('This font file is larger than 5 MB.')
    const ext = f.bytes.length >= 100 ? sniffFontExt(f.bytes) : null
    if (!ext) throw new Error('This is not a font file LeurCast can use (TTF, OTF, WOFF or WOFF2).')
    const current = await this.list()
    const same = (x: FontFile): boolean => x.family.toLowerCase() === family.toLowerCase() && x.weight === f.weight && x.style === f.style && x.range === ''
    const old = current.filter(same)
    const file = fontFileName(family, f.weight, f.style, `own${createHash('sha1').update(f.bytes).digest('hex').slice(0, 8)}`, ext)
    await fs.mkdir(this.dir, { recursive: true })
    await fs.writeFile(join(this.dir, file), f.bytes)
    for (const o of old) if (o.file !== file) await fs.rm(join(this.dir, o.file), { force: true })
    const face: FontFile = { family, weight: f.weight, style: f.style, file, range: '', own: true, share: !!f.share }
    this.fonts = [...current.filter((x) => !same(x)), face]
    await fs.writeFile(join(this.dir, 'index.json'), JSON.stringify(this.fonts))
    this.onChange(this.fonts)
    return face
  }

  /** Round 64: removes a font the operator added (never the ones fetched for presentations). */
  async removeOwn(file: string): Promise<boolean> {
    const current = await this.list()
    const f = current.find((x) => x.file === file && x.own)
    if (!f) return false
    await fs.rm(join(this.dir, f.file), { force: true })
    this.fonts = current.filter((x) => x !== f)
    await fs.writeFile(join(this.dir, 'index.json'), JSON.stringify(this.fonts))
    this.onChange(this.fonts)
    return true
  }

  /**
   * Makes sure each family can be shown: already here, installed, or downloaded now. A name may carry a weight ("Raleway:300",
   * from "Raleway Light" in the deck); regular and bold are always fetched too. Returns what could not be found.
   */
  async ensure(names: readonly string[]): Promise<{ added: string[]; missing: string[] }> {
    const wanted = new Map<string, Set<number>>()
    for (const n of names) {
      const [fam, w] = n.split(':')
      const set = wanted.get(fam) ?? new Set<number>()
      if (Number(w) >= 100 && Number(w) <= 900) set.add(Number(w))
      wanted.set(fam, set)
    }
    const current = await this.list()
    const installed = await this.installed().catch(() => new Set<string>())
    const added: string[] = [], missing: string[] = []
    for (const [family, extra] of [...wanted].slice(0, 20)) {
      const key = family.toLowerCase()
      const haveWeights = new Set(current.filter((f) => f.family.toLowerCase() === key).map((f) => f.weight))
      const need = [...extra].filter((w) => !haveWeights.has(w))
      if (isSystemFont(family) || installed.has(key) || (haveWeights.size && !need.length)) continue
      try {
        const faces: FontFile[] = []
        for (const weight of [...(haveWeights.size ? [] : [undefined, 700]), ...need.filter((w) => w !== 700 || haveWeights.size)] as (number | undefined)[]) {
          const r = await this.fetchImpl(googleCssUrl(family, weight), { headers: { 'User-Agent': UA } })
          if (!r.ok) continue // not on Google Fonts, or no bold
          for (const f of parseGoogleCss(await r.text())) {
            const file = fontFileName(family, f.weight, f.style, f.subset)
            if (faces.some((x) => x.file === file)) continue
            const bin = await this.fetchImpl(f.url, { headers: { 'User-Agent': UA } })
            if (!bin.ok) continue
            const bytes = Buffer.from(await bin.arrayBuffer())
            if (bytes.length < 100 || bytes.length > 5_000_000 || bytes.toString('latin1', 0, 4) !== 'wOF2') continue
            await fs.mkdir(this.dir, { recursive: true })
            await fs.writeFile(join(this.dir, file), bytes)
            faces.push({ family, weight: f.weight, style: f.style, file, range: f.range })
          }
        }
        if (faces.length) { this.fonts = [...this.fonts, ...faces]; added.push(family) } else missing.push(family)
      } catch { missing.push(family) }
    }
    if (added.length) { await fs.writeFile(join(this.dir, 'index.json'), JSON.stringify(this.fonts)); this.onChange(this.fonts) }
    return { added, missing }
  }
}
