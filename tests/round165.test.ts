import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { EventEmitter } from 'node:events'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import vm from 'node:vm'
import { RecordController, type RecordDeps } from '../src/main/recordController'
import type { ChildLike } from '../src/main/streamController'
import { concatList, DEFAULT_RECORD, joinedFileName, partFileName, type RecordStatus } from '../src/shared/record'
import { outputPage } from '../src/main/web/pages'
import { streamDesign } from '../src/shared/streamDesign'
import { designVideoSig } from '../src/shared/loopVideo'
import { frameMediaUrl } from '../src/shared/streamCountdownFrame'
import type { MotionDesign } from '../src/shared/motionDesigns'
import { RemoteAuth } from '../src/main/remoteAuth'
import { WebServer } from '../src/main/webServer'
import { DEFAULT_NETWORK, type NetworkSettings } from '../src/shared/remote'
import { micView } from '../src/shared/micInput'

/**
 * Round 165 (user: "apply A5 and B3. Make sure nothing will break, specially the streaming and video quality"):
 *  - A5: the stream page (and the OBS / vMix pages) play the motion loops LeurCast drew once into seamless videos.
 *  - B3: a recording with its own size and quality switches its microphone while it runs, in a new part of its file.
 */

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

describe('round 165 B3: part names and the join list', () => {
  it('names the parts after the recording and quotes paths for ffmpeg', () => {
    expect(partFileName(FILE, 2)).toBe('D:\\Rec\\LeurCast-2026-12-25-0905.part2.mkv')
    expect(joinedFileName(FILE)).toBe('D:\\Rec\\LeurCast-2026-12-25-0905.joined.mkv')
    expect(concatList(['D:\\Rec\\a.mkv', "D:\\Ruel's\\b.mkv"])).toBe("file 'D:\\Rec\\a.mkv'\nfile 'D:\\Ruel'\\''s\\b.mkv'\n")
  })
})

describe('round 165 B3: a recording with its own size and quality switches its microphone while it runs', () => {
  it('starts a new part on the new device; the pictures go over to it when its device is open (Round 173) and the old part finishes by itself', () => {
    const h = make(); h.c.start()
    expect(h.spawned[0].at(-1)).toBe(FILE)
    expect(devOf(h.spawned[0])).toBe('audio=Mixer')
    h.children[0].say(PROGRESS)
    h.picture(); expect(h.children[0].writes).toBe(1)
    h.device.now = 'Choir'; h.c.deviceChanged('Choir'); h.c.deviceChanged('Choir') // several changes make one part
    expect(h.children).toHaveLength(1)
    h.fire(400)
    expect(h.children).toHaveLength(2)
    expect(h.spawned[1].at(-1)).toBe('D:\\Rec\\LeurCast-2026-12-25-0905.part2.mkv')
    expect(devOf(h.spawned[1])).toBe('audio=Choir')
    h.picture(); expect(h.children[0].writes).toBe(2); expect(h.children[1].writes).toBe(0); expect(h.children[0].ended).toBe(false)
    h.children[1].say("Input #0, dshow, from 'audio=Choir':\n")
    expect(h.children[0].ended).toBe(true) // its picture input closed: it writes the end of its file
    h.picture(); expect(h.children[0].writes).toBe(2); expect(h.children[1].writes).toBe(1)
    h.children[0].die(0) // the old part finishing does not end the recording
    expect(h.c.get().state).toBe('recording')
    h.children[1].say(PROGRESS.replace('2048KiB', '1024KiB'))
    expect(h.c.get().sizeKb).toBe(2048 + 1024) // the size keeps growing across parts
    expect(h.logs.some((l) => /changed from "Mixer" to "Choir"; the recording goes on in a new part/.test(l))).toBe(true)
  })
  it('the same device, a program recording, or a stopping recording start no part', () => {
    const same = make(); same.c.start(); same.children[0].say(PROGRESS); same.c.deviceChanged('Mixer'); same.fire(400)
    expect(same.children).toHaveLength(1)
    const program = make({ settings: () => DEFAULT_RECORD }); program.c.start({ fromStream: () => () => {}, kind: 'program' }); program.c.deviceChanged('Choir'); program.fire(400)
    expect(program.children).toHaveLength(1)
    const stopping = make(); stopping.c.start(); stopping.children[0].say(PROGRESS); stopping.c.deviceChanged('Choir'); stopping.c.stop(); stopping.fire(400)
    expect(stopping.children).toHaveLength(1)
  })
  it('stopping joins the parts into the recording\'s own name with -c copy, then removes the parts', async () => {
    const h = make(); h.c.start(); h.children[0].say(PROGRESS)
    h.c.deviceChanged('Choir'); h.fire(400)
    h.children[0].die(0)
    h.children[1].say(PROGRESS)
    h.c.stop()
    expect(h.children[1].ended).toBe(true)
    h.children[1].die(0)
    expect(h.c.get().state).toBe('idle')
    await flush(); await flush()
    const join = h.spawned[2]
    expect(join).toEqual(['-hide_banner', '-nostdin', '-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', `${FILE}.parts.txt`, '-map', '0', '-c', 'copy', '-f', 'matroska', joinedFileName(FILE)])
    expect(h.fs.written.get(`${FILE}.parts.txt`)).toBe(concatList([FILE, partFileName(FILE, 2)]))
    expect(h.fs.removed).toEqual([])
    h.children[2].die(0)
    await flush(); await flush()
    expect(h.fs.removed).toEqual([`${FILE}.parts.txt`, FILE, partFileName(FILE, 2)])
    expect(h.fs.renamed).toEqual([[joinedFileName(FILE), FILE]])
    expect(h.logs.some((l) => l === `The 2 parts of the recording were joined into ${FILE}`)).toBe(true)
  })
  it('a failed join keeps every part and says where they are', async () => {
    const h = make(); h.c.start(); h.children[0].say(PROGRESS)
    h.c.deviceChanged('Choir'); h.fire(400); h.children[0].die(0); h.children[1].say(PROGRESS)
    h.c.stop(); h.children[1].die(0)
    await flush(); await flush()
    h.children[2].say('Invalid data found'); h.children[2].die(1)
    await flush(); await flush()
    expect(h.fs.renamed).toEqual([])
    expect(h.fs.removed).not.toContain(FILE)
    expect(h.logs.some((l) => /saved in 2 parts \(joining failed: Invalid data found\)/.test(l))).toBe(true)
  })
  it('the join waits for the previous part to finish its file', async () => {
    const h = make(); h.c.start(); h.children[0].say(PROGRESS)
    h.c.deviceChanged('Choir'); h.fire(400); h.children[1].say(PROGRESS)
    h.c.stop(); h.children[1].die(0)
    await flush(); await flush()
    expect(h.spawned).toHaveLength(2) // part 1 is still writing its end
    h.children[0].die(0)
    await flush(); await flush()
    expect(h.spawned[2]).toContain('concat')
  })
  it('a microphone that stops (unplugged) no longer ends the recording: the next part uses the backup', () => {
    const h = make({}, { now: 'Mixer', backup: 'Laptop mic' }); h.c.start(); h.children[0].say(PROGRESS)
    h.children[0].say('[dshow] Error opening input: I/O error\n'); h.children[0].die(1)
    expect(h.c.get().state).toBe('recording')
    expect(devOf(h.spawned[1])).toBe('audio=Laptop mic')
    expect(h.spawned[1].at(-1)).toBe(partFileName(FILE, 2))
    h.picture(); expect(h.children[1].writes).toBe(1)
    expect(h.logs.some((l) => /"Mixer" stopped; the recording goes on with the backup "Laptop mic"/.test(l))).toBe(true)
  })
  it('without a backup it goes on with LeurCast\'s own sound only', () => {
    const h = make(); h.c.start(); h.children[0].say(PROGRESS)
    h.children[0].say('Could not run graph\n'); h.children[0].die(1)
    expect(h.c.get().state).toBe('recording')
    expect(h.spawned[1]).not.toContain('dshow')
  })
  it('a chosen device that will not open is dropped (its empty part removed) and the next part has none', () => {
    const h = make(); h.c.start(); h.children[0].say(PROGRESS)
    h.c.deviceChanged('Busy'); h.fire(400)
    h.children[1].say('Could not find audio only device with name [Busy]\n'); h.children[1].die(1)
    expect(h.c.get().state).toBe('recording')
    expect(h.fs.removed).toEqual([partFileName(FILE, 2)])
    expect(h.spawned[2].at(-1)).toBe(partFileName(FILE, 2))
    expect(h.spawned[2]).not.toContain('dshow')
  })
  it('a device that cannot be opened at the start still fails as before (nothing was recorded)', () => {
    const h = make(); h.c.start()
    h.children[0].say('Could not find audio only device with name [Mixer]\n'); h.children[0].die(1)
    expect(h.c.get().state).toBe('error')
    expect(h.children).toHaveLength(1)
  })
  it('other failures still end the recording with advice', () => {
    const h = make(); h.c.start(); h.children[0].say(PROGRESS)
    h.children[0].say('av_interleaved_write_frame(): No space left on device'); h.children[0].die(1)
    expect(h.c.get().state).toBe('error')
  })
  it('the Mic picker says the change is used at once', () => {
    const v = micView({ device: 'x', inputs: [], listed: true, streamState: 'idle', recordState: 'recording', recordOwnEncoder: true })
    expect(v.waitsForNext).toBe(false)
    expect(v.note).toMatch(/new part/)
  })
})

const design = (over: Partial<MotionDesign> = {}): MotionDesign => ({ id: 'u-abcd1234', name: 'Mine', mood: 'Custom', base: 'svg-worship-soft', speed: 100, hue: 0, saturation: 100, brightness: 100, mirror: false, zoom: false, overlay: 'none', ...over })

describe('round 165 A5: the stream page plays the made loop videos', () => {
  const page = outputPage('n')
  it('asks for the list (never on a phone) and plays a built-in loop or an own design from it, drawing until the video plays', () => {
    expect(page).toContain("fetch('/loop-videos?'+credQ(),{cache:'no-store'})")
    expect(page).toContain('loadLoopVideos();setInterval(loadLoopVideos,60000);')
    expect(page).toContain("drawOrPlay(L,mid,undefined,null,function(){return svgLoop(L,'/builtin-motion/'+mid+'.svg?'+credQ())})")
    expect(page).toContain('if(d.vs)drawOrPlay(box,d.id,d.vs,look,dd)')
    expect(page).toContain("v.src='/loop-video/'+e.file+'?'+credQ();")
  })
  it('the page script still parses', () => {
    const scripts = [...page.matchAll(/<script nonce="n">([\s\S]*?)<\/script>/g)].map((m) => m[1])
    expect(scripts.length).toBeGreaterThan(0)
    for (const s of scripts) expect(() => new vm.Script(s)).not.toThrow()
  })
  it('a design carries its video look, so an edited design never plays its old video', () => {
    expect(streamDesign(design({ speed: 200, hue: 40 })).vs).toBe(designVideoSig(design({ speed: 200, hue: 40 })))
    expect(streamDesign(design({ base: 'sunset-horizon' })).vs).toBeUndefined()
  })
  it('the countdown frame inside the stream page maps loop videos to the web server', () => {
    expect(frameMediaUrl('media://loop-video/svg-worship-soft.f539e9e487b0.mp4', 'key=k')).toBe('/loop-video/svg-worship-soft.f539e9e487b0.mp4?key=k')
    expect(frameMediaUrl('media://loop-video/../x.mp4', 'key=k')).toBe('media://loop-video/../x.mp4')
  })
  // the page logic itself, run on a tiny fake page
  it('draws first, fades the video in once it plays, then stops the drawing; a failing video brings the drawing back', () => {
    const start = page.indexOf('var LOOPV={}'), end = page.indexOf('// An imported loop: a picture')
    const code = page.slice(start, end)
    type N = { parentNode: N | null; children: N[]; style: Record<string, string>; isConnected: boolean; nextSibling: N | null; lastChild: N | null; firstChild: N | null; tag: string; listeners: Record<string, ((...a: unknown[]) => void)[]>; [k: string]: unknown }
    const node = (tag: string): N => {
      const n: N = { tag, parentNode: null, children: [], style: {}, listeners: {}, get isConnected() { return true }, get nextSibling() { const p = n.parentNode; return p ? p.children[p.children.indexOf(n) + 1] ?? null : null }, get lastChild() { return n.children.at(-1) ?? null }, get firstChild() { return n.children[0] ?? null } } as N
      n.addEventListener = (e: string, f: () => void) => { (n.listeners[e] ??= []).push(f) }
      n.setAttribute = () => {}
      n.removeChild = (c: N) => { n.children.splice(n.children.indexOf(c), 1); c.parentNode = null }
      n.insertBefore = (c: N, ref: N | null) => { if (c.parentNode) (c.parentNode.removeChild as (x: N) => void)(c); const i = ref ? n.children.indexOf(ref) : n.children.length; n.children.splice(i, 0, c); c.parentNode = n }
      n.play = () => Promise.resolve()
      return n
    }
    const timeouts: (() => void)[] = []
    const ctx: Record<string, unknown> = {
      THUMB: false, window: { requestAnimationFrame: () => 0 }, performance: { now: () => 1000 }, setTimeout: (f: () => void) => { timeouts.push(f); return 0 },
      credQ: () => 'key=k', FILL: '', lookBox: (p: N) => p, fetch: undefined,
      el: (tag: string, _css: string, parent: N | null) => { const n = node(tag); if (parent) (parent.insertBefore as (c: N, r: N | null) => void)(n, null); return n }
    }
    vm.runInNewContext(code + ';this.drawOrPlay=drawOrPlay;this.setList=function(j){LOOPV=j;upgradeLoops()}', ctx)
    const parent = node('div')
    const draw = () => (ctx.el as (t: string, c: string, p: N) => N)('canvas', '', parent)
    // no video yet: drawn
    ;(ctx.drawOrPlay as (...a: unknown[]) => void)(parent, 'svg-a', undefined, null, draw)
    expect(parent.children.map((c) => c.tag)).toEqual(['canvas'])
    // the list arrives: the video is put over the drawing, hidden until it plays
    ;(ctx.setList as (j: unknown) => void)({ 'svg-a': { file: 'svg-a.0123456789ab.mp4', rate: 1 }, 'svg-b': { file: 'svg-b.0123456789ab.mp4', rate: 1, sig: 'x' } })
    expect(parent.children.map((c) => c.tag)).toEqual(['canvas', 'video'])
    const v = parent.children[1]
    expect(v.src).toBe('/loop-video/svg-a.0123456789ab.mp4?key=k')
    expect(v.style.opacity).toBeUndefined()
    v.listeners.playing[0]()
    expect(v.style.opacity).toBe('1')
    timeouts.forEach((f) => f())
    expect(parent.children.map((c) => c.tag)).toEqual(['video']) // the drawing stopped
    v.listeners.error[0]()
    expect(parent.children.map((c) => c.tag)).toEqual(['canvas']) // never blank
    // a built-in loop's entry with a sig (a design's file under that id) is not used
    const p2 = node('div')
    ;(ctx.drawOrPlay as (...a: unknown[]) => void)(p2, 'svg-b', undefined, null, () => (ctx.el as (t: string, c: string, p: N) => N)('canvas', '', p2))
    expect(p2.children.map((c) => c.tag)).toEqual(['canvas'])
  })
})

describe('round 165 A5: the loop videos on the web server', () => {
  const KEY = 'c'.repeat(32)
  const net: NetworkSettings = { ...DEFAULT_NETWORK, remoteEnabled: true, outputEnabled: true, pin: '4821' }
  const dir = mkdtempSync(join(tmpdir(), 'lc165-'))
  const name = 'svg-worship-soft.f539e9e487b0.mp4'
  writeFileSync(join(dir, name), Buffer.alloc(1000, 7))
  const server = new WebServer({
    network: () => net, outputKey: () => KEY, outputAllowed: () => true, churchName: () => 'X', auth: new RemoteAuth(),
    loopVideos: () => ({ 'svg-worship-soft': { file: name, small: 'x.small.mp4', rate: 1 } }),
    loopVideoPath: (f: string) => (f === name ? join(dir, f) : null)
  } as unknown as ConstructorParameters<typeof WebServer>[0])
  let base = ''
  beforeAll(async () => { const s = await server.start('127.0.0.1', 0); base = `http://127.0.0.1:${s.port}` })
  afterAll(async () => { await server.stop(); rmSync(dir, { recursive: true, force: true }) })
  it('the list and the files need the stream page key (a phone gets nothing)', async () => {
    expect((await fetch(`${base}/loop-videos?key=nope`)).status).toBe(404)
    expect((await fetch(`${base}/loop-videos?t=phone`)).status).toBe(404)
    const r = await fetch(`${base}/loop-videos?key=${KEY}`)
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ 'svg-worship-soft': { file: name, small: 'x.small.mp4', rate: 1 } })
    expect((await fetch(`${base}/loop-video/${name}?t=phone`)).status).toBe(404)
    expect((await fetch(`${base}/loop-video/other.mp4?key=${KEY}`)).status).toBe(404)
    expect((await fetch(`${base}/loop-video/..%2F${name}?key=${KEY}`)).status).toBe(404)
  })
  it('serves the file with ranges (a video element asks for parts of it)', async () => {
    const all = await fetch(`${base}/loop-video/${name}?key=${KEY}`)
    expect(all.status).toBe(200)
    expect(all.headers.get('content-type')).toBe('video/mp4')
    expect((await all.arrayBuffer()).byteLength).toBe(1000)
    const part = await fetch(`${base}/loop-video/${name}?key=${KEY}`, { headers: { Range: 'bytes=100-199' } })
    expect(part.status).toBe(206)
    expect(part.headers.get('content-range')).toBe('bytes 100-199/1000')
    expect((await part.arrayBuffer()).byteLength).toBe(100)
  })
})
