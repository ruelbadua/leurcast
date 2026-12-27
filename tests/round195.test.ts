import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { BrowserWindow } from 'electron'
import { WebMirror } from '../src/main/webMirror'
import { WebPicturePoll, WebPictures, type WebPicture } from '../src/main/webPictures'
import { WebServer } from '../src/main/webServer'
import { RemoteAuth } from '../src/main/remoteAuth'
import { stagePage } from '../src/main/web/pages'
import { buildStagePayload } from '../src/shared/stagePayload'
import { BUILTIN_LAYOUTS, EMPTY_FEED } from '../src/shared/stage'
import { initialOverlay } from '../src/shared/overlays'
import { DEFAULT_NETWORK, type NetworkSettings } from '../src/shared/remote'

const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
type V = { frame(j: Buffer): void; end(): void }
/** A stand-in for the mirror: `page` says whether the page is on the audience screen. */
const fake = () => {
  const m = { page: true, viewers: new Set<V>(), strict: [] as unknown[], async watch(v: V, strict?: boolean) { m.strict.push(strict); if (!m.page) return null; m.viewers.add(v); return () => { m.viewers.delete(v) } } }
  return m
}
const say = (p: WebPicture): string => (typeof p === 'object' ? p.jpeg.toString() : p)

describe('round 195: following the web page on the audience screen', () => {
  it('one capture serves every follower, each gets the picture of the moment, and it stops with the last', async () => {
    const m = fake(), w = new WebPictures(m, () => true, 10), a: string[] = [], b: string[] = []
    const offA = w.follow((p) => a.push(say(p)))
    await wait(5)
    expect(m.strict).toEqual([false]) // the page as the audience sees it, the screen's own camera included
    ;[...m.viewers][0].frame(Buffer.from('page 1'))
    const offB = w.follow((p) => b.push(say(p)))
    ;[...m.viewers][0].frame(Buffer.from('page 2'))
    expect(a).toEqual(['wait', 'page 1', 'page 2']); expect(b).toEqual(['page 1', 'page 2']); expect(m.viewers.size).toBe(1)
    offA(); expect(m.viewers.size).toBe(1); offB(); expect(m.viewers.size).toBe(0)
  })
  it('looks again until the page is there, and says when no audience screen is open', async () => {
    const m = fake(); let open = false; m.page = false
    const w = new WebPictures(m, () => open, 10), got: string[] = [], off = w.follow((p) => got.push(say(p)))
    await wait(30); expect(got).toEqual(['none'])
    open = true; await wait(30); expect(got).toEqual(['none', 'wait']); expect(m.viewers.size).toBe(0)
    m.page = true; await wait(30); [...m.viewers][0].frame(Buffer.from('p')); expect(got).toEqual(['none', 'wait', 'p'])
    open = false; const v = [...m.viewers][0]; m.viewers.clear(); v.end(); expect(got.at(-1)).toBe('none')
    off(); await wait(30); const n = m.strict.length; await wait(30); expect(m.strict.length).toBe(n) // nobody follows: nothing is looked for
  })
  it('a follower that leaves while the page is looked for leaves nothing running', async () => {
    const m = fake(), w = new WebPictures(m, () => true, 10)
    w.follow(() => undefined)(); await wait(20)
    expect(m.viewers.size).toBe(0); expect(w.following).toBe(0)
  })
})

describe('round 195: the shared capture', () => {
  const win = (rect: () => unknown) => {
    let n = 0
    const w = { isDestroyed: () => false, webContents: { executeJavaScript: async () => rect(), capturePage: async () => { n++; return { isEmpty: () => false, getSize: () => ({ width: 100, height: 60 }), toJPEG: () => Buffer.from('still') } } } } as unknown as BrowserWindow
    return { w, captures: () => n }
  }
  it('the stream leaves when the screen’s camera covers the page, the stage stays', async () => {
    let cam = false
    const f = win(() => ({ x: 0, y: 0, width: 100, height: 60, cam })), m = new WebMirror(() => [f.w], 50, 1280, () => false), got: string[] = []
    const stage = await m.watch({ frame: () => undefined, end: () => got.push('stage end') }, false), stream = await m.watch({ frame: () => undefined, end: () => got.push('stream end') })
    expect(stage && stream).toBeTruthy()
    cam = true; await wait(700)
    expect(got).toEqual(['stream end']); expect(m.watching).toBe(true)
    expect(await m.watch({ frame: () => undefined, end: () => undefined })).toBeNull() // and it is not given that picture later either
    stage!(); expect(m.watching).toBe(false)
  })
  it('a still page is looked at less often for the stage alone, at the full rate with the stream', async () => {
    const f = win(() => ({ x: 0, y: 0, width: 100, height: 60 })), m = new WebMirror(() => [f.w], 30), v = (): V => ({ frame: () => undefined, end: () => undefined })
    const a = await m.watch(v(), false); await wait(2150)
    let n = f.captures(); await wait(900); const alone = f.captures() - n
    const b = await m.watch(v()); n = f.captures(); await wait(900); const both = f.captures() - n
    a!(); b!()
    expect(alone).toBeGreaterThan(3); expect(both).toBeGreaterThan(alone * 2)
  })
})

describe('round 195: stage tablets', () => {
  const KEY = 'c'.repeat(32), net: NetworkSettings = { ...DEFAULT_NETWORK, outputEnabled: true, pin: '4821' }
  let send: ((p: WebPicture) => void) | null = null, first: WebPicture = 'wait'
  const server = new WebServer({ network: () => net, outputKey: () => KEY, outputAllowed: () => true, churchName: () => 'X', auth: new RemoteAuth(),
    webPictures: { follow: (f: (p: WebPicture) => void) => { send = f; f(first); return () => { send = null } } } } as unknown as ConstructorParameters<typeof WebServer>[0])
  let base = ''
  beforeAll(async () => { const s = await server.start('127.0.0.1', 0); base = `http://127.0.0.1:${s.port}/api/stage/web.jpg` })
  afterAll(async () => { await server.stop() })

  it('needs the key; a request is answered when there is a newer picture, and at once when the tablet is behind', async () => {
    expect((await fetch(`${base}?key=no`)).status).toBe(404); expect(send).toBeNull()
    const asked = fetch(`${base}?key=${KEY}&n=`)
    while (!send) await wait(5)
    send({ jpeg: Buffer.from('one'), seq: 1 })
    const r = await asked; expect([r.status, r.headers.get('x-picture'), await r.text()]).toEqual([200, '1', 'one'])
    let done = false; const next = fetch(`${base}?key=${KEY}&n=1`).then((x) => { done = true; return x })
    await wait(80); expect(done).toBe(false) // the page stands still: nothing is sent
    send!({ jpeg: Buffer.from('two'), seq: 2 }); expect(await (await next).text()).toBe('two')
    expect(await (await fetch(`${base}?key=${KEY}&n=1`)).text()).toBe('two')
  })
  it('says when no audience screen is open', async () => {
    first = 'none'; send?.('none')
    expect((await fetch(`${base}?key=${KEY}&n=2`)).status).toBe(404)
  })
  it('stops following soon after the last tablet stopped asking', async () => {
    let on = 0
    const p = new WebPicturePoll({ follow: (f) => { on++; f('wait'); return () => { on-- } } }, 20, 20)
    expect(await p.next(-1, () => undefined)).toBeNull(); expect(on).toBe(1); await wait(50); expect(on).toBe(0)
    let hang = (): void => undefined
    const q = new WebPicturePoll({ follow: (f) => { on++; f('wait'); return () => { on-- } } }, 5000, 20), left = q.next(-1, (cb) => { hang = cb })
    hang(); expect(await left).toBeNull(); await wait(50); expect(on).toBe(0)
  })
  it('the page asks for that picture, and the live screen box of a layout shows it too', () => {
    const page = stagePage('n'), web = { kind: 'web' as const, url: 'https://pages.example/', label: 'pages.example' }
    expect(page).toContain("fetch('/api/stage/web.jpg?key='"); expect(page).toContain('_stop.abort()')
    const layout = BUILTIN_LAYOUTS.find((l) => l.id === 'builtin:framed-preview')!
    const at = (visual?: Parameters<typeof buildStagePayload>[5]) => buildStagePayload(EMPTY_FEED, layout, initialOverlay, [], 0, visual).items.filter((i) => i.media).map((i) => i.kind)
    expect(at(web).sort()).toEqual(['current', 'livePreview']); expect(at({ kind: 'image', assetId: 1, fit: 'contain' })).toEqual(['current']); expect(at()).toEqual([])
  })
})
