/**
 * Fonts the app adds for imported presentations: when a PowerPoint uses a font this computer does not have (most Canva and
 * SlidesCarnival decks use Google Fonts), the app downloads it once from Google Fonts and uses it on every screen.
 */
export interface FontFile {
  family: string; weight: number; style: 'normal' | 'italic'; file: string; range: string
  /** Round 64: a font file the operator added, and whether they ticked that its licence allows sharing (then it travels in files). */
  own?: boolean
  share?: boolean
}

/** Fonts Windows (and Office) already have: never downloaded. */
export const SYSTEM_FONTS = new Set([
  'arial', 'arial black', 'arial narrow', 'calibri', 'calibri light', 'cambria', 'cambria math', 'candara', 'comic sans ms', 'consolas', 'constantia', 'corbel',
  'courier new', 'ebrima', 'franklin gothic medium', 'gabriola', 'gadugi', 'georgia', 'impact', 'ink free', 'javanese text', 'leelawadee ui', 'lucida console',
  'lucida sans unicode', 'malgun gothic', 'microsoft himalaya', 'microsoft jhenghei', 'microsoft yahei', 'mongolian baiti', 'mv boli', 'myanmar text', 'nirmala ui',
  'palatino linotype', 'segoe print', 'segoe script', 'segoe ui', 'segoe ui black', 'segoe ui light', 'segoe ui semibold', 'segoe ui semilight', 'segoe ui emoji',
  'segoe ui symbol', 'simsun', 'sitka', 'sylfaen', 'symbol', 'tahoma', 'times new roman', 'trebuchet ms', 'verdana', 'webdings', 'wingdings', 'yu gothic',
  'aptos', 'aptos display', 'century gothic', 'garamond', 'book antiqua', 'bookman old style', 'century', 'gill sans mt', 'rockwell', 'tw cen mt', 'bahnschrift',
  'sans-serif', 'serif', 'monospace', 'system-ui'
])
export const isSystemFont = (family: string): boolean => SYSTEM_FONTS.has(family.trim().toLowerCase())

const SUBSETS = new Set(['latin', 'latin-ext'])

/** The woff2 files in a Google Fonts stylesheet (only the Latin subsets), with weight, style and character range. */
export function parseGoogleCss(css: string): { weight: number; style: 'normal' | 'italic'; url: string; range: string; subset: string }[] {
  const out: { weight: number; style: 'normal' | 'italic'; url: string; range: string; subset: string }[] = []
  const re = /\/\*\s*([\w-]+)\s*\*\/\s*@font-face\s*\{([^}]*)\}/g
  for (let m = re.exec(css); m; m = re.exec(css)) {
    const subset = m[1], body = m[2]
    if (!SUBSETS.has(subset)) continue
    const url = /src:\s*url\((https:\/\/fonts\.gstatic\.com\/[^)\s]+\.woff2)\)/.exec(body)?.[1]
    const weight = Number(/font-weight:\s*(\d{3})/.exec(body)?.[1] ?? 400)
    const style = /font-style:\s*italic/.test(body) ? 'italic' : 'normal'
    const range = (/unicode-range:\s*([^;]+);/.exec(body)?.[1] ?? '').trim()
    if (url && /^[U+0-9A-Fa-f, -]*$/.test(range)) out.push({ weight, style, url, range, subset })
  }
  return out
}

/** The address of a family on Google Fonts (regular, or one weight). */
export const googleCssUrl = (family: string, weight?: number): string =>
  `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family).replace(/%20/g, '+')}${weight ? `:wght@${weight}` : ''}&display=swap`

/** A safe file name for one face of a font. */
export const fontFileName = (family: string, weight: number, style: string, subset: string, ext: FontExt = 'woff2'): string =>
  `${family.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50)}-${weight}${style === 'italic' ? 'i' : ''}-${subset}.${ext}`
export const isFontFileName = (f: string): boolean => /^[a-z0-9-]{1,80}\.(woff2|woff|ttf|otf)$/.test(f)

/** Round 64: the font file types LeurCast keeps (Google's are woff2; an operator's own file can be any of these). */
export type FontExt = 'woff2' | 'woff' | 'ttf' | 'otf'
const FORMAT: Record<FontExt, string> = { woff2: 'woff2', woff: 'woff', ttf: 'truetype', otf: 'opentype' }
const MIME: Record<FontExt, string> = { woff2: 'font/woff2', woff: 'font/woff', ttf: 'font/ttf', otf: 'font/otf' }
const extOfFont = (file: string): FontExt => (file.match(/\.(woff2|woff|ttf|otf)$/)?.[1] ?? 'woff2') as FontExt
export const fontMime = (file: string): string => MIME[extOfFont(file)]

/** What a font file really is, from its first bytes (never from its name). */
export function sniffFontExt(b: Uint8Array): FontExt | null {
  if (b.length < 12) return null
  const tag = String.fromCharCode(b[0], b[1], b[2], b[3])
  if (tag === 'wOF2') return 'woff2'
  if (tag === 'wOFF') return 'woff'
  if (tag === 'OTTO') return 'otf'
  if (tag === 'true' || (b[0] === 0 && b[1] === 1 && b[2] === 0 && b[3] === 0)) return 'ttf'
  return null
}

/**
 * Round 64: a first guess at a font file's family, weight and style from its name ("Montserrat-SemiBoldItalic.ttf" → Montserrat,
 * 600, italic), for the operator to check before adding it.
 */
export function guessFontFace(fileName: string): { family: string; weight: number; style: 'normal' | 'italic' } {
  let base = fileName.replace(/\.[^.]+$/, '').replace(/\[[^\]]*\]/g, '').replace(/[_]+/g, ' ').trim()
  const italic = /italic|oblique/i.test(base)
  const WEIGHTS: [RegExp, number][] = [[/hairline|thin/i, 100], [/extra ?light|ultra ?light/i, 200], [/light/i, 300], [/medium/i, 500], [/semi ?bold|demi ?bold/i, 600],
    [/extra ?bold|ultra ?bold/i, 800], [/black|heavy/i, 900], [/bold/i, 700]]
  let weight = 400
  const parts = base.split('-')
  const tail = parts.length > 1 ? parts.slice(1).join(' ') : ''
  const scan = tail || base
  for (const [re, w] of WEIGHTS) if (re.test(scan)) { weight = w; break }
  if (parts.length > 1) base = parts[0]
  else base = base.replace(/\s*(hairline|thin|extra ?light|ultra ?light|light|regular|book|medium|semi ?bold|demi ?bold|extra ?bold|ultra ?bold|bold|black|heavy|italic|oblique)\b/gi, '')
  const family = base.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[^\p{L}\p{N} ._\-&()+]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 80) || 'My font'
  return { family, weight, style: italic ? 'italic' : 'normal' }
}

/** The @font-face rules for the added fonts; `url` turns a file name into an address this page can load. */
export function fontFaceCss(fonts: readonly FontFile[], url: (file: string) => string): string {
  return fonts.filter((f) => isFontFileName(f.file) && /^[\p{L}\p{N} ._\-&()+]+$/u.test(f.family)).map((f) =>
    `@font-face{font-family:"${f.family}";font-style:${f.style};font-weight:${f.weight};font-display:swap;src:url("${url(f.file)}") format("${FORMAT[extOfFont(f.file)]}");${f.range ? `unicode-range:${f.range};` : ''}}`).join('\n')
}

export function isFontFile(x: unknown): x is FontFile {
  if (typeof x !== 'object' || x === null) return false
  const f = x as Record<string, unknown>
  return typeof f.family === 'string' && f.family.length <= 80 && typeof f.weight === 'number' && (f.style === 'normal' || f.style === 'italic') &&
    typeof f.file === 'string' && isFontFileName(f.file) && typeof f.range === 'string' && f.range.length <= 2000
}
