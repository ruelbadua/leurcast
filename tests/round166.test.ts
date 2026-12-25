import { describe, expect, it } from 'vitest'
import { EventEmitter } from 'node:events'
import { readFileSync } from 'node:fs'
import { RecordController, type RecordDeps } from '../src/main/recordController'
import type { ChildLike } from '../src/main/streamController'
import { DEFAULT_RECORD, partFileName, type RecordStatus } from '../src/shared/record'

/** Round 166 C1: a microphone that stopped during a recording with its own size comes back by itself when it is plugged in again. */

class FakeChild extends EventEmitter {
  ended = false; killed: string[] = []; stdinEvents = new EventEmitter(); stderr = new EventEmitter(); writes = 0
  stdin = { write: () => { this.writes++; return true }, end: () => { this.ended = true }, once: (e: string, cb: () => void) => this.stdinEvents.once(e, cb), on: (e: string, cb: () => void) => this.stdinEvents.on(e, cb) }
  kill(sig?: NodeJS.Signals) { this.killed.push(sig ?? 'SIGTERM'); return true }
  say(t: string) { this.stderr.emit('data', Buffer.from(t)) }
  die(code = 0) { this.emit('exit', code) }
}
const PROGRESS = 'frame=  60 fps= 30 q=23.0 size=   2048KiB time=00:00:02.00 bitrate=5000.0kbits/s speed=1x\r'
const flush = () => new Promise((r) => setTimeout(r, 0))

function make(over: Partial<RecordDeps> = {}, device = { now: 'Mixer', backup: '' }) {
  const children: FakeChild[] = []; const spawned: string[][] = []; const statuses: RecordStatus[] = []; const logs: string[] = []
  const timers: { fn: () => void; ms: number; live: boolean }[] = []
  const fs = { written: new Map<string, string>(), removed: [] as string[], renamed: [] as string[][], sizes: new Map<string, number>() }
  let frame: ((f: Uint8Array) => void) | null = null
  const d: RecordDeps = {
    settings: () => ({ ...DEFAULT_RECORD, source: 'own' }), audioDevice: () => device.now, ffmpegPath: () => '', platform: 'win32', findFfmpeg: () => 'ffmpeg',
    folder: () => 'D:\\Rec', ensureFolder: () => {}, freeBytes: () => 50 * 1024 ** 3, exists: () => false, joinPath: (f, n) => `${f}\\${n}`,
    spawn: (_c, a) => { const c = new FakeChild(); children.push(c); spawned.push(a); return c as unknown as ChildLike },
    startCapture: (_w, _h, _f, on) => { frame = on; return { stop: () => { frame = null } } },
    emit: (s) => statuses.push(s), now: () => new Date(2026, 11, 25, 9, 5).getTime(),
    schedule: (fn, ms) => { const t = { fn, ms, live: true }; timers.push(t); return t }, cancel: (t) => { (t as { live: boolean }).live = false },
    // a pacer that passes every frame straight on, so the test sees which ffmpeg gets the pictures
    pacer: (_fps, write) => ({ push: (f: Uint8Array) => { write(f) }, start() {}, stop() {}, running: true, sent: 0, skipped: 0 }) as never,
    log: (_l, m) => logs.push(m),
    backupAudioDevice: () => device.backup,
    files: { write: (p, t) => { fs.written.set(p, t) }, remove: (p) => { fs.removed.push(p) }, rename: (a, b) => { fs.renamed.push([a, b]) }, size: (p) => fs.sizes.get(p) ?? 1000 },
    ...over
  }
  const fire = (ms?: number) => timers.filter((t) => t.live && (ms === undefined || t.ms === ms)).forEach((t) => { t.live = false; t.fn() })
  const picture = () => frame?.(new Uint8Array(4))
  return { c: new RecordController(d), children, spawned, statuses, timers, fire, fs, logs, picture, device }
}
const FILE = 'D:\\Rec\\LeurCast-2026-12-25-0905.mkv'
const devOf = (args: string[]) => args[args.indexOf('dshow') + 2] ?? ''


const LOST = '[dshow] Error opening input: I/O error\n'
function lostRig(listed: string[][], backup = 'Laptop mic') {
  const calls: { device: string; using: string; back: boolean }[] = []
  let n = 0
  const h = make({ listDevices: async () => listed[Math.min(n++, listed.length - 1)], deviceLost: (device, using, back) => calls.push({ device, using, back }) }, { now: 'Mixer', backup })
  h.c.start(); h.children[0].say(PROGRESS)
  h.children[0].say(LOST); h.children[0].die(1)
  return { ...h, calls }
}

describe('round 166 C1: the recording uses its microphone again when it is plugged back in', () => {
  it('tells the operator, looks every 5 s, and tries the microphone in a new part when it is listed again', async () => {
    const h = lostRig([['Laptop mic'], ['Laptop mic', 'Mixer']])
    expect(devOf(h.spawned[1])).toBe('audio=Laptop mic')
    expect(h.calls).toEqual([{ device: 'Mixer', using: 'Laptop mic', back: false }])
    h.children[1].say(PROGRESS)
    h.fire(5000); await flush()
    expect(h.children).toHaveLength(2) // not listed yet
    h.fire(5000); await flush()
    expect(h.children).toHaveLength(3)
    expect(devOf(h.spawned[2])).toBe('audio=Mixer')
    expect(h.spawned[2].at(-1)).toBe(partFileName(FILE, 3))
    expect(h.children[1].ended).toBe(false) // it goes on until the microphone is open (Round 173)
    h.children[2].say("Input #0, dshow, from 'audio=Mixer':\n")
    expect(h.children[1].ended).toBe(true) // the backup part finishes its file
    h.children[2].say(PROGRESS)
    expect(h.calls.at(-1)).toEqual({ device: 'Mixer', using: 'Mixer', back: true })
    expect(h.logs.some((l) => /"Mixer" is back; the recording uses it again/.test(l))).toBe(true)
    expect(h.timers.filter((t) => t.live && t.ms === 5000)).toHaveLength(0) // no more watching
    expect(h.c.get().state).toBe('recording')
  })
  it('a microphone listed again that still does not open is dropped; the backup goes on and it is tried 15 s later', async () => {
    const h = lostRig([['Laptop mic', 'Mixer']])
    h.children[1].say(PROGRESS)
    h.fire(5000); await flush()
    h.children[2].say('Could not run graph\n'); h.children[2].die(1)
    expect(h.c.get().state).toBe('recording')
    expect(h.fs.removed).toContain(partFileName(FILE, 3))
    expect(devOf(h.spawned[3])).toBe('audio=Laptop mic')
    expect(h.calls).toHaveLength(1) // no second "stopped" notice for a try
    expect(h.timers.some((t) => t.live && t.ms === 15000)).toBe(true)
  })
  it('choosing another microphone ends the waiting', async () => {
    const h = lostRig([['Laptop mic', 'Mixer']])
    h.children[1].say(PROGRESS)
    h.c.deviceChanged('Choir'); h.fire(400)
    expect(devOf(h.spawned[2])).toBe('audio=Choir')
    h.fire(5000); await flush()
    expect(h.children).toHaveLength(3)
  })
  it('stopping ends the waiting', async () => {
    const h = lostRig([['Laptop mic', 'Mixer']])
    h.children[1].say(PROGRESS)
    h.c.stop()
    h.fire(5000); await flush()
    expect(h.children).toHaveLength(2)
  })
  it('a choice that never opened is not watched (it was a wrong choice, not an unplugged microphone)', async () => {
    const calls: unknown[] = []
    const h = make({ listDevices: async () => ['Busy'], deviceLost: (...a) => calls.push(a) })
    h.c.start(); h.children[0].say(PROGRESS)
    h.c.deviceChanged('Busy'); h.fire(400)
    h.children[1].say('Could not find audio only device with name [Busy]\n'); h.children[1].die(1)
    expect(h.c.get().state).toBe('recording')
    expect(h.timers.some((t) => t.live && t.ms === 5000)).toBe(false)
    expect(calls).toEqual([])
  })
  it('without a device list (no ffmpeg listing) the recording goes on with the backup and waits for a choice, as in Round 165', async () => {
    const h = make({}, { now: 'Mixer', backup: 'Laptop mic' }); h.c.start(); h.children[0].say(PROGRESS)
    h.children[0].say(LOST); h.children[0].die(1)
    expect(devOf(h.spawned[1])).toBe('audio=Laptop mic')
    expect(h.timers.some((t) => t.live && t.ms === 5000)).toBe(false)
  })
})

describe('round 166 C2: the videos already made are used from the moment LeurCast opens', () => {
  it('scan() lists the made videos at once without making anything; making still waits for start()', async () => {
    const { mkdtempSync, writeFileSync, readdirSync } = await import('node:fs')
    const { tmpdir } = await import('node:os')
    const { join } = await import('node:path')
    const { LoopVideos, loopHash } = await import('../src/main/loopVideos')
    const { loopVideoFile } = await import('../src/shared/loopVideo')
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle r="1"><animate attributeName="r" values="1;2;1" dur="2s" repeatCount="indefinite"/></circle></svg>'
    const dir = mkdtempSync(join(tmpdir(), 'lv166-'))
    const file = loopVideoFile('svg-test', loopHash(svg))
    writeFileSync(join(dir, file), Buffer.alloc(100, 1))
    let drew = 0
    const lv = new LoopVideos({ dir, ffmpeg: () => 'ffmpeg', busy: () => false, loops: async () => [{ id: 'svg-test', svg }], draw: async () => { drew++; return true } })
    expect(lv.list()).toEqual({})
    await lv.scan()
    expect(lv.list()['svg-test']?.file).toBe(file)
    expect(drew).toBe(0)
    expect(readdirSync(dir)).toContain(file)
  })
  it('the main process scans at launch, before the maker starts', () => {
    const main = readFileSync('src/main/index.ts', 'utf8')
    const scan = main.indexOf('void loopVideos.scan()'), start = main.indexOf('void loopVideos.start()')
    expect(scan).toBeGreaterThan(0)
    expect(scan).toBeLessThan(start)
  })
})

describe('round 166 UI: the tour card stays inside the window', () => {
  const W = 380, H = 210, vw = 1366, vh = 768
  const inside = (p: { left: number; top: number }) => p.left >= 0 && p.top >= 0 && p.left + W <= vw && p.top + H <= vh
  it('a tall area under the top bar (the old clipped case) no longer puts the card above the window', async () => {
    const { tourCardPlace } = await import('../src/shared/tourPlace')
    // the preview column: from just under the top bar to the bottom bar; no room above or below
    const box = { top: 96, left: 300, width: 760, height: 640 }
    const p = tourCardPlace(box, W, H, vw, vh)
    expect(inside(p)).toBe(true)
    // the old rule: bottom = vh - box.top + 14 → the card's top was at 96 - 14 - 210 = -128 (cut off)
    expect(box.top - 14 - H).toBeLessThan(0)
  })
  it('below when there is room, above when not, beside when neither, centred with nothing to point at', async () => {
    const { tourCardPlace } = await import('../src/shared/tourPlace')
    expect(tourCardPlace({ top: 10, left: 600, width: 40, height: 30 }, W, H, vw, vh).top).toBe(10 + 30 + 14)
    expect(tourCardPlace({ top: 700, left: 600, width: 300, height: 50 }, W, H, vw, vh).top).toBe(700 - 14 - H)
    const side = tourCardPlace({ top: 50, left: 10, width: 300, height: 700 }, W, H, vw, vh)
    expect(side.left).toBe(10 + 300 + 14)
    expect(inside(side)).toBe(true)
    const mid = tourCardPlace(null, W, H, vw, vh)
    expect(mid).toEqual({ left: (vw - W) / 2, top: (vh - H) / 2 })
    // a window too small for anything: still kept on screen from the top-left margin
    expect(tourCardPlace({ top: 0, left: 0, width: 400, height: 300 }, W, H, 420, 320).top).toBeGreaterThanOrEqual(12)
  })
  it('the tour measures its card and uses the placement', () => {
    const t = readFileSync('src/renderer/src/operator/Tour.tsx', 'utf8')
    expect(t).toContain("import { tourCardPlace, type TourBox as Box } from '@shared/tourPlace'")
    expect(t).toContain('const at = tourCardPlace(box, W, size.h, size.vw, size.vh)')
    expect(t).toContain('ref={card} data-tour-card')
    expect(t).not.toContain('bottom: vh - box.top + 14')
  })
})

describe('round 166 UI: Settings page list fits, help picture, Songs background', () => {
  it('the page list rows share the height instead of overflowing', () => {
    const s = readFileSync('src/renderer/src/operator/SettingsDialog.tsx', 'utf8')
    expect(s).toContain("style={{ flex: '0 1 46px', minHeight: 30 }}")
    expect(s).toContain('h-[min(640px,calc(100vh-8rem))]')
    expect(s).not.toContain('px-2 py-2 text-left text-sm')
    // 12 rows of the smallest size (30 px) and the gaps fit a 1280×720 window's dialog (720 - 8rem = 592 px)
    expect(12 * 30 + 11 * 2 + 16).toBeLessThan(592)
  })
  it('the help button shows the angel picture for dark and light window styles', () => {
    const t = readFileSync('src/renderer/src/operator/TopBar.tsx', 'utf8')
    expect(t).toContain("import angelHelpDark from '../assets/help/angel-help-dark.svg'")
    expect(t).toContain("import angelHelpLight from '../assets/help/angel-help-light.svg'")
    expect(t).toContain('src={dark ? angelHelpDark : angelHelpLight}')
    expect(t).toContain('onClick={(e) => setAnchor(anchor ? null : { rect: e.currentTarget.getBoundingClientRect() })}><HelpAngel /></button>')
    for (const f of ['dark', 'light']) {
      const svg = readFileSync(`src/renderer/src/assets/help/angel-help-${f}.svg`, 'utf8')
      expect(svg).toContain('viewBox="0 24 512 464"')
      expect(svg).toContain('@media (prefers-reduced-motion: reduce)')
      expect(svg).not.toMatch(/<script|\son[a-z]+=|href="http/i)
    }
  })
  it('counts the slides whose own background covers the song background', async () => {
    const { ownBackgroundSlides } = await import('../src/shared/songBackground')
    const m = { assetId: 0, kind: 'motion', motion: 'svg-worship-soft', dim: 0, fit: 'cover' }
    const song = (media: unknown[]) => ({ sections: [{ slides: media.map((x) => ({ media: x })) }] }) as never
    expect(ownBackgroundSlides([song([null, null])])).toEqual({ own: 0, total: 2 })
    expect(ownBackgroundSlides([song([m, m])])).toEqual({ own: 2, total: 2 })
    expect(ownBackgroundSlides([song([m, 'none', null]), song([undefined])])).toEqual({ own: 2, total: 4 })
  })
  it('Songs › Background… saves waiting edits first, starts on the current background and can cover the slides too', () => {
    const b = readFileSync('src/renderer/src/operator/bulkBackground.tsx', 'utf8')
    expect(b).toContain('await s.saveSongNow()')
    expect(b).toContain('initial: many ? null : songs[0].backgroundMedia')
    expect(b).toContain('on: own === total')
    expect(b).toContain('cleared++; return { ...sl, media: null }')
    expect(b).toContain('data-bg-all-slides')
    expect(readFileSync('src/renderer/src/operator/store.ts', 'utf8')).toContain('saveSongNow: () => flushSong(),')
  })
})
