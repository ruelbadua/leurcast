import { describe, expect, it } from 'vitest'
import { existsSync, promises as fs, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { COUNTDOWN_DESIGNS, countdownDesign, designHasPhoto, instantiateDesign, isDesignLook, liveLook, photoFilter } from '../src/shared/countdownDesigns'
import { extractFromCollection, isFontCollection, readCollectionMeta, readFontMeta } from '../src/main/fontMeta'
import { ShrinkCancelled, shrinkFile } from '../src/main/shrinkMedia'
import { cancelShrink } from '../src/main/exchange'

// ---- tiny fonts made here (name + OS/2 is all the reader needs) ----
function nameTable(family: string, full: string): Buffer {
  const recs: [number, string][] = [[1, family], [4, full]]
  const strings = recs.map(([, t]) => Buffer.from(t, 'utf16le').swap16())
  const head = Buffer.alloc(6 + recs.length * 12)
  head.writeUInt16BE(recs.length, 2); head.writeUInt16BE(head.length, 4)
  let off = 0
  recs.forEach(([id], i) => {
    const r = 6 + i * 12
    head.writeUInt16BE(3, r); head.writeUInt16BE(1, r + 2); head.writeUInt16BE(0x409, r + 4); head.writeUInt16BE(id, r + 6)
    head.writeUInt16BE(strings[i].length, r + 8); head.writeUInt16BE(off, r + 10); off += strings[i].length
  })
  return Buffer.concat([head, ...strings])
}
function os2(weight: number, italic: boolean): Buffer { const b = Buffer.alloc(96); b.writeUInt16BE(weight, 4); b.writeUInt16BE(italic ? 1 : 0, 62); return b }
/** A collection of sfnt fonts, each with its own tables (absolute offsets, as in a real .ttc). */
function ttc(fonts: Record<string, Buffer>[], version = 0x00010000): Buffer {
  const header = Buffer.alloc(12 + fonts.length * 4)
  header.write('ttcf', 0, 'latin1'); header.writeUInt32BE(0x00010000, 4); header.writeUInt32BE(fonts.length, 8)
  const dirs = fonts.map((f) => Buffer.alloc(12 + Object.keys(f).length * 16))
  let off = header.length + dirs.reduce((a, d) => a + d.length, 0)
  let dirAt = header.length
  const bodies: Buffer[] = []
  fonts.forEach((f, i) => {
    header.writeUInt32BE(dirAt, 12 + i * 4); dirAt += dirs[i].length
    const tags = Object.keys(f).sort()
    dirs[i].writeUInt32BE(version, 0); dirs[i].writeUInt16BE(tags.length, 4)
    tags.forEach((t, k) => {
      const body = f[t], pad = Buffer.alloc((4 - (body.length % 4)) % 4), r = 12 + k * 16
      dirs[i].write(t, r, 'latin1'); dirs[i].writeUInt32BE(off, r + 8); dirs[i].writeUInt32BE(body.length, r + 12)
      bodies.push(body, pad); off += body.length + pad.length
    })
  })
  return Buffer.concat([header, ...dirs, ...bodies])
}

describe('Round 66: photo colour and brightness', () => {
  it('a look can carry a brightness (whole percent, 40…160)', () => {
    expect(isDesignLook({ bright: 120 })).toBe(true)
    expect(isDesignLook({ bright: 39 })).toBe(false)
    expect(isDesignLook({ bright: 161 })).toBe(false)
    expect(isDesignLook({ bright: 100.5 })).toBe(false)
    expect(isDesignLook({ hue: 30, bright: 80 })).toBe(true)
  })
  it('the filter is empty for the design as made and lists only what changed', () => {
    expect(photoFilter(undefined)).toBe('')
    expect(photoFilter({ hue: 0, bright: 100 })).toBe('')
    expect(photoFilter({ hue: 45 })).toBe('hue-rotate(45deg)')
    expect(photoFilter({ bright: 70 })).toBe('brightness(70%)')
    expect(photoFilter({ hue: -90, bright: 130 })).toBe('hue-rotate(-90deg) brightness(130%)')
  })
  it('designHasPhoto matches the templates that hold photos, and only their photos are turned', () => {
    for (const d of COUNTDOWN_DESIGNS.filter((x) => !x.live)) {
      const svg = readFileSync(`resources/countdowns/${d.id}.svg`, 'utf8')
      expect(designHasPhoto(d), d.id).toBe(/<image\b(?![^>]*\sdata-flat)/.test(svg)) // Round 162: pre-drawn parts (data-flat) are not photos
    }
    const svg = readFileSync('resources/countdowns/p-aurora.svg', 'utf8')
    const n = (svg.match(/<image\b/g) ?? []).length
    const plain = instantiateDesign(svg, 300, undefined, 'a-')
    expect(plain).not.toContain('hue-rotate')
    const out = instantiateDesign(svg, 300, { hue: 120, bright: 80 }, 'a-')
    expect((out.match(/<image style="filter:hue-rotate\(120deg\) brightness\(80%\)"/g) ?? []).length).toBe(n)
    expect((out.match(/hue-rotate/g) ?? []).length).toBe(n) // nothing else (digits, colours) is filtered
  })
  it('live designs get the brightness too, drawn with the scene', () => {
    expect(liveLook(countdownDesign('live-nebula')!, { bright: 70 }).bright).toBe(70)
    expect(liveLook(countdownDesign('live-nebula')!, undefined).bright).toBe(100)
    const src = readFileSync('src/renderer/src/components/liveCountdowns/engine.ts', 'utf8')
    expect(src).toMatch(/brightness\(\$\{bright\}%\)/)
    expect(src).toContain('ctx.filter = sceneFilter')
    for (const f of ['CountdownTemplates.tsx', 'CountdownDesigner.tsx']) expect(readFileSync(`src/renderer/src/operator/${f}`, 'utf8')).toMatch(/designHasPhoto\(\w+\)( \|\| designIsScene\(\w+\))?\) && <SceneHue photo=/)
  })
})

describe('Round 66: cancel the smaller copy', () => {
  it('nothing to cancel when no copy is being made', () => { expect(cancelShrink()).toBe(false) })
  const ffmpeg = '/usr/bin/ffmpeg'
  it.skipIf(!existsSync(ffmpeg))('stops ffmpeg at once and leaves no temporary file', async () => {
    const dir = await fs.mkdtemp(join(tmpdir(), 'r66-'))
    try {
      const src = join(dir, 'in.mp4')
      execFileSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=1920x1080:rate=30:duration=20', '-c:v', 'libx264', '-preset', 'ultrafast', src])
      const ac = new AbortController()
      const t0 = Date.now()
      let seen = 0
      const p = shrinkFile(ffmpeg, src, 'video', 50_000_000, dir, 60_000, (x) => { if (x.fraction > 0 && ++seen === 1) ac.abort() }, ac.signal)
      await expect(p).rejects.toBeInstanceOf(ShrinkCancelled)
      expect(Date.now() - t0).toBeLessThan(15_000)
      expect((await fs.readdir(dir)).filter((f) => f.startsWith('leurcast-shrink-'))).toEqual([])
      // Already cancelled: nothing starts.
      await expect(shrinkFile(ffmpeg, src, 'video', 50_000_000, dir, 60_000, undefined, ac.signal)).rejects.toBeInstanceOf(ShrinkCancelled)
    } finally { await fs.rm(dir, { recursive: true, force: true }) }
  }, 90_000)
  it('the card has a Cancel button, the export lets the rest go without smaller copies', () => {
    expect(readFileSync('src/renderer/src/operator/ShrinkProgress.tsx', 'utf8')).toContain('data-shrink-cancel')
    const ex = readFileSync('src/main/exchange.ts', 'utf8')
    expect(ex).toMatch(/if \(e instanceof ShrinkCancelled\) answer = Promise\.resolve\(false\)/)
    expect(ex).toContain('The smaller copy of the ${label} was cancelled')
    expect(readFileSync('src/main/ipc.ts', 'utf8')).toContain("'export:cancelShrink', (e) => { operatorOnly(e)")
  })
})

describe('Round 66: font collections', () => {
  const col = ttc([
    { name: nameTable('Hope Serif', 'Hope Serif Regular'), 'OS/2': os2(400, false) },
    { name: nameTable('Hope Serif Bold', 'Hope Serif Bold'), 'OS/2': os2(700, false) },
    { name: nameTable('Hope Serif', 'Hope Serif Italic'), 'OS/2': os2(400, true) }
  ])
  it('lists every font in the file', () => {
    expect(isFontCollection(col)).toBe(true)
    expect(readFontMeta(col)).toBeNull() // not a single font
    expect(readCollectionMeta(col)).toEqual([
      { index: 0, family: 'Hope Serif', weight: 400, style: 'normal', fullName: 'Hope Serif Regular' },
      { index: 1, family: 'Hope Serif', weight: 700, style: 'normal', fullName: 'Hope Serif Bold' },
      { index: 2, family: 'Hope Serif', weight: 400, style: 'italic', fullName: 'Hope Serif Italic' }
    ])
  })
  it('takes one font out as a font file of its own', () => {
    const one = extractFromCollection(col, 1)!
    expect(one.ext).toBe('ttf')
    expect(one.bytes.readUInt32BE(0)).toBe(0x00010000)
    expect(readFontMeta(one.bytes)).toMatchObject({ family: 'Hope Serif', weight: 700, style: 'normal' })
    expect(extractFromCollection(ttc([{ name: nameTable('Cff One', 'Cff One') }], 0x4f54544f), 0)?.ext).toBe('otf')
  })
  it('refuses a missing index, a damaged file and anything that is not a collection', () => {
    expect(extractFromCollection(col, 3)).toBeNull()
    expect(extractFromCollection(col.subarray(0, 60), 0)).toBeNull()
    expect(readCollectionMeta(Buffer.from('ttcf' + '\0'.repeat(12)))).toEqual([])
    expect(readCollectionMeta(Buffer.from('not a font'))).toEqual([])
  })
  it('works on real collections on this computer when there are any', () => {
    const f = '/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc'
    if (!existsSync(f)) return
    const b = readFileSync(f)
    const faces = readCollectionMeta(b)
    expect(faces.length).toBeGreaterThan(1)
    const one = extractFromCollection(b, faces[1].index)!
    expect(readFontMeta(one.bytes)?.family).toBe(faces[1].family)
  })
  it('the picker offers collections and adds the chosen font', () => {
    const ipc = readFileSync('src/main/ipc.ts', 'utf8')
    expect(ipc).toContain("'ttc', 'otc'")
    expect(ipc).toContain('extractFromCollection(await fs.readFile(path), f.index)')
    expect(readFileSync('src/renderer/src/operator/AddFontDialog.tsx', 'utf8')).toContain('data-font-collection')
  })
})
