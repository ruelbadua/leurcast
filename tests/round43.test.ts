import { describe, expect, it } from 'vitest'
import { EventEmitter } from 'node:events'
import { createRequire } from 'node:module'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { migrate } from '../src/main/migrate'
import { StreamController, splitLines, type ChildLike, type StreamDeps } from '../src/main/streamController'
import { DEFAULT_STREAM, classifyFailure, type StreamStatus } from '../src/shared/stream'
import { MAX_WAIT_MS, TsRelay, TS_PACKET } from '../src/shared/tsRelay'
import { parseBibleFile, parseBibleXml } from '../src/shared/bibleImport'
import { isSvgHead, sniff } from '../src/shared/media'
import { MOTION_LOOPS, motionSvg } from '../src/shared/motionLoops'
import { parseLyrics, songToText } from '../src/shared/lyrics'
import { appManifest, remotePage } from '../src/main/web/pages'
import { APP_ICON_PNG } from '../src/main/web/keepAwake'

class FakeChild extends EventEmitter {
  stderr = new EventEmitter(); stdout = new EventEmitter(); stdinEvents = new EventEmitter()
  stdin = { write: () => true, end: () => {}, once: (e: string, cb: () => void) => this.stdinEvents.once(e, cb), on: (e: string, cb: () => void) => this.stdinEvents.on(e, cb), writableLength: 0 }
  killed: string[] = []
  kill(sig?: string) { this.killed.push(sig ?? 'SIGTERM'); return true }
  say(t: string) { this.stderr.emit('data', Buffer.from(t)) }
}

interface Timer { fn: () => void; ms: number; live: boolean; at: number }
function rig(settings = DEFAULT_STREAM) {
  const children: FakeChild[] = []; const statuses: StreamStatus[] = []; const timers: Timer[] = []; const logs: string[] = []
  const pushed: Uint8Array[] = []; let refreshes = 0; let clock = 1000
  const pacer = { push(f: Uint8Array) { pushed.push(f) }, start() {}, stop() {}, pause() {}, running: true, sent: 0, skipped: 0 }
  let onFrame: ((f: Uint8Array) => void) | null = null
  const d: StreamDeps = {
    settings: () => settings, key: () => 'K', platform: 'win32', findFfmpeg: (p) => p || 'ffmpeg',
    spawn: (_c, args) => { const c = new FakeChild(); (c as unknown as { args: string[] }).args = args; children.push(c); return c as unknown as ChildLike },
    startCapture: (_w, _h, _fps, f) => { onFrame = f; return { stop: () => {}, refresh: () => { refreshes++ } } },
    emit: (s) => statuses.push(s), now: () => clock, log: (_l, m) => logs.push(m),
    schedule: (fn, ms) => { const t = { fn, ms, live: true, at: clock + ms }; timers.push(t); return t as never },
    cancel: (t) => { (t as unknown as Timer).live = false },
    pacer: () => pacer as never
  }
  /** Moves the clock on, firing the timers that come due, in order. */
  const advance = (ms: number) => {
    const end = clock + ms
    for (;;) {
      const due = timers.filter((t) => t.live && t.at <= end).sort((a, b) => a.at - b.at)[0]
      if (!due) break
      clock = due.at; due.live = false; due.fn()
    }
    clock = end
  }
  return { d, children, statuses, timers, logs, pushed, pacer, advance, frame: (f: Uint8Array) => onFrame?.(f), refreshes: () => refreshes }
}

describe('round 43: stream output lines and failure messages', () => {
  it('splits ffmpeg output on \\r and \\n and keeps the unfinished line', () => {
    expect(splitLines('frame=1\rframe=2\r\nerror here\npart')).toEqual({ lines: ['frame=1', 'frame=2', 'error here'], rest: 'part' })
    expect(splitLines('\n\n').lines).toEqual([])
  })
  it('the two new stall markers say the internet is not the cause and do not stop the stream', () => {
    for (const m of ['LEURCAST_NOPICTURE', 'LEURCAST_ENCODER_STALLED']) {
      const f = classifyFailure(`something\n${m}\n`)
      expect(f.fatal).toBe(false)
      expect(f.message).toMatch(/internet connection is not the cause/)
    }
    expect(classifyFailure('x\nLEURCAST_STALLED').message).toMatch(/connection to the streaming service/)
  })
})

describe('round 43: the relay starts a joining sender within a few seconds, whatever the bitrate', () => {
  it('without a recognised keyframe, a sender gets the stream after MAX_WAIT_MS (not after 25 000 packets)', () => {
    let t = 0
    const relay = new TsRelay(() => t)
    const got: number[] = []
    relay.add({ write: (c) => got.push(c.length) })
    const pkt = new Uint8Array(TS_PACKET * 10); for (let i = 0; i < 10; i++) { pkt[i * TS_PACKET] = 0x47; pkt[i * TS_PACKET + 1] = 0x01; pkt[i * TS_PACKET + 2] = 0x00 }
    relay.push(pkt)
    expect(got.length).toBe(0)
    t = MAX_WAIT_MS + 1
    relay.push(pkt)
    expect(got.reduce((a, b) => a + b, 0)).toBeGreaterThan(0)
    expect(relay.bytesIn).toBe(pkt.length * 2)
  })
})

describe('round 43: a stream whose page sends no picture keeps going', () => {
  it('sends a black picture and asks the page to draw again when no frame came', () => {
    const r = rig()
    const c = new StreamController(r.d)
    c.start()
    expect(r.pushed.length).toBe(0)
    r.advance(1600)
    expect(r.pushed.length).toBe(1)
    const black = r.pushed[0]
    expect(black[3]).toBe(255) // opaque
    expect(black[0] + black[1] + black[2]).toBe(0)
    expect(r.refreshes()).toBeGreaterThanOrEqual(1)
    r.advance(2100)
    expect(r.refreshes()).toBeGreaterThanOrEqual(2)
    c.stop()
  })
  it('a frame from the page stops the black-picture watch', () => {
    const r = rig()
    const c = new StreamController(r.d)
    c.start()
    r.frame(new Uint8Array(16))
    r.advance(5000)
    expect(r.pushed.length).toBe(1) // only the page's own frame
    c.stop()
  })
})

describe('round 43: an audio device that sends no sound no longer holds the stream up', () => {
  it('pictures go in but nothing comes out: the encoder restarts without the device and says why', () => {
    const r = rig({ ...DEFAULT_STREAM, audioDevice: 'Mixer (USB Audio)' })
    const c = new StreamController(r.d)
    c.start()
    const first = r.children[0] as unknown as { args: string[] }
    expect(first.args.join(' ')).toContain('Mixer (USB Audio)')
    for (let i = 0; i < 40; i++) { r.frame(new Uint8Array(16)); r.pacer.push(new Uint8Array(16)); (r.pacer as { skipped: number }).skipped++ }
    r.advance(10_500)
    expect(r.children[0].killed).toContain('SIGKILL')
    const warn = r.statuses.map((s) => JSON.stringify(s)).find((s) => /sent no sound/.test(s))
    expect(warn).toBeTruthy()
    expect(warn).toMatch(/internet connection is not the cause/)
    r.children[0].emit('exit', null, 'SIGKILL'); r.children[0].emit('close', null, 'SIGKILL')
    r.advance(5000)
    const again = r.children.slice(1).find((ch) => (ch as unknown as { args: string[] }).args.includes('-f') && (ch as unknown as { args: string[] }).args.includes('rawvideo'))
    expect(again).toBeTruthy()
    expect((again as unknown as { args: string[] }).args.join(' ')).not.toContain('Mixer (USB Audio)')
    c.stop()
  })
})

describe('round 43: Bible import reads Zefania and any XML Bible', () => {
  it('Zefania still works through the general entry', () => {
    const z = '<?xml version="1.0"?><XMLBIBLE biblename="Test"><BIBLEBOOK bnumber="43"><CHAPTER cnumber="3"><VERS vnumber="16">For God so loved</VERS></CHAPTER></BIBLEBOOK></XMLBIBLE>'
    expect(parseBibleXml(z).verses).toEqual([{ book: 43, chapter: 3, verse: 16, text: 'For God so loved' }])
  })
  it('an unknown layout with book names and chapter/verse numbers', () => {
    const x = '<scripture name="My Bible" abbr="MB"><libro nombre="x" id="Genesis"><capitulo n="1"><versiculo n="1">In the beginning</versiculo><versiculo n="2">And the earth</versiculo></capitulo></libro><libro id="John"><capitulo n="3"><versiculo n="16">For God so loved</versiculo></capitulo></libro></scripture>'
    const p = parseBibleXml(x)
    expect(p.verses.map((v) => `${v.book}:${v.chapter}:${v.verse}`)).toEqual(['1:1:1', '1:1:2', '43:3:16'])
    expect(p.needsMeta).toBe(true)
  })
  it('verses that carry their whole reference, in an XML file with another extension', () => {
    const x = '<data><verse osisID="Gen.1.1">In the beginning</verse><verse ref="John 3:16">For God so loved</verse><verse book="Ps" chapter="23" number="1">The LORD is my shepherd</verse></data>'
    const p = parseBibleFile('bible.zef', x)
    expect(p.verses.map((v) => `${v.book}:${v.chapter}:${v.verse}`)).toEqual(['1:1:1', '19:23:1', '43:3:16'])
  })
  it('XML with no verses gives a clear message', () => {
    expect(() => parseBibleXml('<root><item>x</item></root>')).toThrow(/No Bible verses could be found/)
  })
})

describe('round 43: media and songs export/import formats', () => {
  it('SVG pictures are recognised by their content', () => {
    const enc = (s: string) => new TextEncoder().encode(s)
    expect(isSvgHead(enc('<svg xmlns="http://www.w3.org/2000/svg">'))).toBe(true)
    expect(isSvgHead(enc('﻿<?xml version="1.0"?>\n<!-- made by x -->\n<svg width="10">'))).toBe(true)
    expect(sniff(enc('<?xml version="1.0"?><svg width="10" height="10"></svg>'), 'svg')?.mime).toBe('image/svg+xml')
    expect(sniff(enc('<html><body>not a picture</body></html>'), 'svg')).toBeNull()
  })
  it('every motion design exports as a self-contained moving SVG', () => {
    for (const m of MOTION_LOOPS) {
      const svg = motionSvg(m.id, 1920, 1080)
      expect(svg.startsWith('<?xml')).toBe(true)
      expect(svg).toContain('<foreignObject')
      expect(svg).toContain('@keyframes ml-drift1')
      expect(svg).not.toMatch(/<script/i)
      expect(isSvgHead(new TextEncoder().encode(svg.slice(0, 1024)))).toBe(true)
      expect(svg.match(/style="[^"]*"/g)?.every((a) => !a.slice(7, -1).includes('"'))).toBe(true)
    }
    expect(motionSvg('nope')).toBe('')
  })
  it('a song exported as text imports back with the same sections and slides', () => {
    const sections = [
      { id: 'a', kind: 'verse', label: 'Verse 1', slides: [{ id: '1', body: 'Amazing grace\nhow sweet the sound', background: null, media: null, format: null }, { id: '2', body: 'That saved a wretch\nlike me', background: null, media: null, format: null }] },
      { id: 'b', kind: 'chorus', label: 'Chorus', slides: [{ id: '3', body: 'My chains are gone', background: null, media: null, format: null, alt: 'Mis cadenas' }] }
    ]
    const back = parseLyrics(songToText(sections), 4)
    expect(back.map((s) => s.label)).toEqual(['Verse 1', 'Chorus'])
    expect(back[0].slides).toEqual(['Amazing grace\nhow sweet the sound', 'That saved a wretch\nlike me'])
    expect(back[1].alts?.[0]).toBe('Mis cadenas')
  })
})

describe('round 43: phone remote as a full-screen app', () => {
  it('the remote can go full screen as a whole, and installs as a full-screen app', () => {
    const r = remotePage('n0nce', 'Grace Church')
    expect(r).toContain('function toggleFull()')
    expect(r).toContain('rel="manifest" href="/app.webmanifest"')
    expect(r).toContain('id="fullbtn"')
    expect(r).not.toContain('maxpic')
    const m = JSON.parse(appManifest())
    expect(m.display).toBe('fullscreen')
    expect(APP_ICON_PNG.subarray(1, 4).toString('latin1')).toBe('PNG')
  })
})

describe('round 43b: a separate import for motion loops (SVG, GIF)', () => {
  it('files SVG and GIF loops under Motion loops, refuses other files, and the filter also keeps video backgrounds', async () => {
    const { mkdtemp, writeFile, rm } = await import('fs/promises')
    const { tmpdir } = await import('os')
    const { testDb } = await import('./helpers')
    const { ensureDirs, importFiles, importMotionFiles } = await import('../src/main/mediaFiles')
    const { listAssets, setCategory } = await import('../src/main/mediaRepo')
    const { MOTION_EXTENSIONS } = await import('../src/shared/media')
    const root = await mkdtemp(join(tmpdir(), 'cd-motion-'))
    try {
      const dirs = await ensureDirs(join(root, 'media'))
      const put = async (n: string, b: Uint8Array | string) => { const p = join(root, n); await writeFile(p, b); return p }
      const db = testDb()
      const svg = await put('Glow.svg', motionSvg('aurora', 640, 360))
      const gif = await put('Sparkle.gif', Buffer.from('GIF89a\x01\x00\x01\x00\x00\x00\x00;', 'latin1'))
      const png = await put('still.png', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0, 0, 0, 0]))
      const r = await importMotionFiles(db, dirs, [svg, gif, png], MOTION_EXTENSIONS)
      expect(r.added.map((a) => [a.name, a.category, a.type])).toEqual([['Glow', 'motion', 'image'], ['Sparkle', 'motion', 'image']])
      expect(r.errors[0]).toMatch(/still.png: a motion loop must be an SVG or GIF/)
      // A video background also belongs to the Motion loops group; Import media (unchanged) keeps its own category.
      const mp4 = await put('Waves.mp4', Buffer.from([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d, 0, 0, 0, 0]))
      const v = await importFiles(db, dirs, [mp4])
      expect(v.added[0].category).toBe('video')
      setCategory(db, v.added[0].id, 'background')
      const names = listAssets(db, { query: '', type: null, category: 'motion', trashed: false }).map((a) => a.name).sort()
      expect(names).toEqual(['Glow', 'Sparkle', 'Waves'])
      // Importing the same file again through Import media, then as a motion loop, moves it rather than doubling it.
      const again = await importMotionFiles(db, dirs, [gif], MOTION_EXTENSIONS)
      expect(again.duplicates.length).toBe(1)
      expect(listAssets(db, { query: 'Sparkle', type: null, category: null, trashed: false }).length).toBe(1)
    } finally { await rm(root, { recursive: true, force: true }) }
  })
})

describe('round 43b: the migration that adds the motion category', () => {
  it('keeps every media row and every slide that points at one, and leaves foreign keys on', async () => {
    const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite')
    const db = new DatabaseSync(':memory:')
    db.exec('PRAGMA foreign_keys = ON')
    const dir = join(__dirname, '..', 'migrations')
    const all = readdirSync(dir).filter((f: string) => f.endsWith('.sql')).map((f: string) => ({ version: parseInt(f.split('_')[0], 10), name: f, sql: readFileSync(join(dir, f), 'utf8') }))
    migrate(db, all.filter((m) => m.version < 12))
    db.exec("INSERT INTO media_assets(id, kind, display_name, relative_path, sha256, mime, owner, markers_json) VALUES (7, 'background', 'Waves', 'aa.mp4', 'aa', 'video/mp4', NULL, '[]')")
    db.exec("INSERT INTO presentations(id, title) VALUES (1, 'Deck')")
    db.exec("INSERT INTO slides(presentation_id, position, background_asset_id) VALUES (1, 0, 7)")
    expect(migrate(db, all)).toContain(12)
    expect(db.prepare('SELECT background_asset_id AS a FROM slides').get().a).toBe(7)
    expect(db.prepare('SELECT display_name AS n, mime AS m, markers_json AS k FROM media_assets WHERE id = 7').get()).toEqual({ n: 'Waves', m: 'video/mp4', k: '[]' })
    expect(db.prepare('PRAGMA foreign_keys').get().foreign_keys).toBe(1)
    db.exec("INSERT INTO media_assets(kind, display_name, relative_path) VALUES ('motion', 'Glow', 'bb.svg')")
    expect(() => db.exec("INSERT INTO media_assets(kind, display_name, relative_path) VALUES ('nonsense', 'x', 'cc.svg')")).toThrow(/CHECK/)
    db.exec('DELETE FROM media_assets WHERE id = 7') // the ON DELETE SET NULL link still works after the rebuild
    expect(db.prepare('SELECT background_asset_id AS a FROM slides').get().a).toBeNull()
  })
})
