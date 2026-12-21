import { describe, expect, it } from 'vitest'
import { existsSync, promises as fs, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { brotliCompressSync, deflateSync } from 'node:zlib'
import { countdownDesign, isDesignLook, liveLook } from '../src/shared/countdownDesigns'
import { DEFAULT_SETTINGS, validateSetting } from '../src/shared/validate'
import { tooSlow } from '../src/renderer/src/components/liveCountdowns/engine'
import { readFontMeta, stripWeightWords } from '../src/main/fontMeta'
import { parseDuration, progressReader, shrinkFile } from '../src/main/shrinkMedia'

// ---- a tiny font made here: a name table and an OS/2 table are all the reader needs ----
function nameTable(records: [number, number, number, number, string][]): Buffer {
  const strings: Buffer[] = []
  const recs = Buffer.alloc(records.length * 12)
  let off = 0
  records.forEach(([platform, enc, lang, id, text], i) => {
    const b = platform === 1 ? Buffer.from(text, 'latin1') : Buffer.from(text, 'utf16le').swap16()
    recs.writeUInt16BE(platform, i * 12); recs.writeUInt16BE(enc, i * 12 + 2); recs.writeUInt16BE(lang, i * 12 + 4); recs.writeUInt16BE(id, i * 12 + 6)
    recs.writeUInt16BE(b.length, i * 12 + 8); recs.writeUInt16BE(off, i * 12 + 10)
    strings.push(b); off += b.length
  })
  const head = Buffer.alloc(6); head.writeUInt16BE(0, 0); head.writeUInt16BE(records.length, 2); head.writeUInt16BE(6 + recs.length, 4)
  return Buffer.concat([head, recs, ...strings])
}
function os2(weight: number, fsSelection: number): Buffer { const b = Buffer.alloc(96); b.writeUInt16BE(4, 0); b.writeUInt16BE(weight, 4); b.writeUInt16BE(fsSelection, 62); return b }
function sfnt(tables: Record<string, Buffer>): Buffer {
  const tags = Object.keys(tables).sort()
  const dir = Buffer.alloc(12 + tags.length * 16)
  dir.writeUInt32BE(0x00010000, 0); dir.writeUInt16BE(tags.length, 4)
  let off = dir.length
  const bodies: Buffer[] = []
  tags.forEach((t, i) => {
    const body = tables[t], pad = Buffer.alloc((4 - (body.length % 4)) % 4)
    dir.write(t, 12 + i * 16, 'latin1'); dir.writeUInt32BE(off, 12 + i * 16 + 8); dir.writeUInt32BE(body.length, 12 + i * 16 + 12)
    bodies.push(body, pad); off += body.length + pad.length
  })
  return Buffer.concat([dir, ...bodies])
}
function woff(tables: Record<string, Buffer>): Buffer {
  const tags = Object.keys(tables).sort()
  const head = Buffer.alloc(44 + tags.length * 20)
  head.write('wOFF', 0, 'latin1'); head.writeUInt32BE(0x00010000, 4); head.writeUInt16BE(tags.length, 12)
  let off = head.length
  const bodies: Buffer[] = []
  tags.forEach((t, i) => {
    const z = deflateSync(tables[t]), r = 44 + i * 20
    head.write(t, r, 'latin1'); head.writeUInt32BE(off, r + 4); head.writeUInt32BE(z.length, r + 8); head.writeUInt32BE(tables[t].length, r + 12)
    bodies.push(z); off += z.length
  })
  return Buffer.concat([head, ...bodies])
}
const b128 = (n: number): Buffer => { const out: number[] = []; do { out.unshift(n & 0x7f); n >>>= 7 } while (n); return Buffer.from(out.map((x, i) => (i < out.length - 1 ? x | 0x80 : x))) }
function woff2(tables: [string, Buffer][]): Buffer {
  const KNOWN: Record<string, number> = { head: 1, name: 5, 'OS/2': 6, post: 7 }
  const dir: Buffer[] = []
  for (const [t, body] of tables) {
    const idx = KNOWN[t]
    dir.push(idx !== undefined ? Buffer.from([idx]) : Buffer.concat([Buffer.from([63]), Buffer.from(t, 'latin1')]), b128(body.length))
  }
  const data = brotliCompressSync(Buffer.concat(tables.map((x) => x[1])))
  const head = Buffer.alloc(48)
  head.write('wOF2', 0, 'latin1'); head.writeUInt32BE(0x00010000, 4); head.writeUInt16BE(tables.length, 12); head.writeUInt32BE(data.length, 20)
  return Buffer.concat([head, ...dir, data])
}

const NAMES = nameTable([[1, 0, 0, 1, 'Mac Family'], [3, 1, 0x409, 1, 'Grace Sans ExtraBold'], [3, 1, 0x409, 2, 'Italic'], [3, 1, 0x409, 4, 'Grace Sans ExtraBold Italic']])
const TYPO = nameTable([[3, 1, 0x409, 1, 'Grace Sans Light'], [3, 1, 0x409, 16, 'Grace Sans'], [3, 1, 0x409, 17, 'Light']])

describe('Round 65: font name, weight and style read from the file', () => {
  it('reads a TrueType file: the family without its weight words, the weight from OS/2, italic from fsSelection', () => {
    expect(readFontMeta(sfnt({ name: NAMES, 'OS/2': os2(800, 1) }))).toMatchObject({ family: 'Grace Sans', weight: 800, style: 'italic', fullName: 'Grace Sans ExtraBold Italic' })
  })
  it('prefers the typographic family (name 16) as it is', () => {
    expect(readFontMeta(sfnt({ name: TYPO, 'OS/2': os2(300, 0) }))).toMatchObject({ family: 'Grace Sans', weight: 300, style: 'normal' })
  })
  it('reads WOFF (each table inflated) and WOFF2 (one Brotli stream, walking the table directory)', () => {
    expect(readFontMeta(woff({ name: NAMES, 'OS/2': os2(800, 1) }))).toMatchObject({ family: 'Grace Sans', weight: 800, style: 'italic' })
    const post = Buffer.alloc(32)
    expect(readFontMeta(woff2([['post', post], ['zzzz', Buffer.alloc(10)], ['name', TYPO], ['OS/2', os2(600, 1 << 9)]]))).toMatchObject({ family: 'Grace Sans', weight: 600, style: 'italic' })
  })
  it('falls back to head.macStyle without OS/2, rounds odd weights, and returns null for anything it cannot read', () => {
    const head = Buffer.alloc(54); head.writeUInt16BE(3, 44)
    expect(readFontMeta(sfnt({ name: TYPO, head }))).toMatchObject({ weight: 700, style: 'italic' })
    expect(readFontMeta(sfnt({ name: TYPO, 'OS/2': os2(350, 0) }))?.weight).toBe(400)
    expect(readFontMeta(Buffer.from('not a font at all, really'))).toBeNull()
    expect(readFontMeta(sfnt({ 'OS/2': os2(400, 0) }))).toBeNull()
    const ttc = woff2([['name', TYPO]]); ttc.write('ttcf', 4, 'latin1')
    expect(readFontMeta(ttc)).toBeNull()
    const cut = woff2([['name', TYPO], ['OS/2', os2(400, 0)]])
    expect(readFontMeta(cut.subarray(0, cut.length - 6))).toBeNull()
  })
  it('stripWeightWords leaves a name that is only weight words alone', () => {
    expect(stripWeightWords('Poppins ExtraBold Italic')).toBe('Poppins')
    expect(stripWeightWords('Black')).toBe('Black')
    expect(stripWeightWords('Black Ops One')).toBe('Black Ops One')
  })
  it('reads the fonts on this computer when there are any', () => {
    const f = '/usr/share/fonts/truetype/crosextra/Caladea-BoldItalic.ttf'
    if (!existsSync(f)) return
    expect(readFontMeta(readFileSync(f))).toMatchObject({ family: 'Caladea', weight: 700, style: 'italic' })
  })
  it('the font file picker uses it, keeping the file-name guess as the fallback', () => {
    const ipc = readFileSync('src/main/ipc.ts', 'utf8')
    expect(ipc).toMatch(/readFontMeta\(bytes\)/)
    expect(ipc).toMatch(/: guessFontFace\(basename\(path\)\)/)
    expect(readFileSync('src/renderer/src/operator/AddFontDialog.tsx', 'utf8')).toContain('data-font-from')
  })
})

describe('Round 65: live countdowns: lighter mode and scene colour', () => {
  it('the setting is checked and starts on Automatic', () => {
    expect(DEFAULT_SETTINGS.liveCountdowns).toBe('auto')
    for (const v of ['auto', 'full', 'light']) expect(validateSetting('liveCountdowns', v).ok).toBe(true)
    expect(validateSetting('liveCountdowns', 'fast').ok).toBe(false)
  })
  it('Auto turns light only after enough slow frames', () => {
    expect(tooSlow(Array(89).fill(40))).toBe(false)
    expect(tooSlow(Array(90).fill(16.7))).toBe(false)
    expect(tooSlow(Array(90).fill(33))).toBe(true)
  })
  it('a look can carry a hue (whole degrees, −180…180), and liveLook passes it on', () => {
    expect(isDesignLook({ hue: 45 })).toBe(true)
    expect(isDesignLook({ hue: -180 })).toBe(true)
    expect(isDesignLook({ hue: 181 })).toBe(false)
    expect(isDesignLook({ hue: 1.5 })).toBe(false)
    expect(isDesignLook({ hue: '30' })).toBe(false)
    const live = countdownDesign('live-aurora')
    expect(live?.live).toBe('aurora')
    expect(liveLook(live!, { hue: -60 }).hue).toBe(-60)
    expect(liveLook(live!, undefined).hue).toBe(0)
  })
  it('the engine draws the scene once on its own canvas and turns it, and skips grain and every other frame when light', () => {
    const src = readFileSync('src/renderer/src/components/liveCountdowns/engine.ts', 'utf8')
    expect(src).toMatch(/hue-rotate\(\$\{hue\}deg\)/)
    expect(src).toMatch(/TH\.draw\(sctx, T, dt\)/)
    expect(src).toMatch(/if \(lite && now - last < 1000 \/ 30 - 4\) return/)
    expect(src).toMatch(/if \(!lite\) \{\s*ctx\.globalCompositeOperation = 'overlay'/)
    expect(src).toContain("cv.dataset.fps")
    const ui = readFileSync('src/renderer/src/operator/SettingsDialog.tsx', 'utf8')
    expect(ui).toContain('data-live-countdowns')
    for (const f of ['CountdownTemplates.tsx', 'CountdownDesigner.tsx']) expect(readFileSync(`src/renderer/src/operator/${f}`, 'utf8')).toContain('<SceneHue')
  })
})

describe('Round 65: progress while a large loop is made smaller', () => {
  it('reads the length and the -progress lines', () => {
    expect(parseDuration('  Duration: 00:01:02.50, start: 0.000000, bitrate: 900 kb/s')).toBeCloseTo(62.5)
    expect(parseDuration('no length here')).toBe(0)
    const got: number[] = []
    const read = progressReader((s) => got.push(s))
    read('frame=10\nout_time_us=1500000\nout_ti'); read('me_ms=2000000\nout_time_us=N/A\nprogress=continue\n')
    expect(got).toEqual([1.5, 2])
  })
  const ffmpeg = '/usr/bin/ffmpeg'
  it.skipIf(!existsSync(ffmpeg))('reports how far ffmpeg has come, ending at 100%', async () => {
    const dir = await fs.mkdtemp(join(tmpdir(), 'r65-'))
    try {
      const src = join(dir, 'in.mp4')
      execFileSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=30:duration=4', '-c:v', 'libx264', '-preset', 'ultrafast', src])
      const seen: { attempt: number; fraction: number }[] = []
      const out = await shrinkFile(ffmpeg, src, 'video', 50_000_000, dir, 60_000, (p) => seen.push(p))
      expect(out.length).toBeGreaterThan(1000)
      expect(seen[0]).toEqual({ attempt: 0, fraction: 0 })
      expect(seen[seen.length - 1]).toEqual({ attempt: 0, fraction: 1 })
      expect(seen.some((p) => p.fraction > 0 && p.fraction < 1 || p.fraction === 1)).toBe(true)
      for (let i = 1; i < seen.length; i++) expect(seen[i].fraction).toBeGreaterThanOrEqual(seen[i - 1].fraction)
      expect((await fs.readdir(dir)).filter((f) => f.startsWith('leurcast-shrink-'))).toEqual([])
    } finally { await fs.rm(dir, { recursive: true, force: true }) }
  }, 60_000)
  it('the export sends it to the operator window, which shows a progress bar', () => {
    expect(readFileSync('src/main/exchange.ts', 'utf8')).toContain("'export:shrinkProgress'")
    expect(readFileSync('src/renderer/src/operator/Operator.tsx', 'utf8')).toContain('<ShrinkProgress />')
  })
})
