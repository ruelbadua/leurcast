import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { BrowserWindow, NativeImage } from 'electron'
import { RemoteAuth } from '../src/main/remoteAuth'
import { WebServer } from '../src/main/webServer'
import { outputPage } from '../src/main/web/pages'
import { DEFAULT_NETWORK, type NetworkSettings } from '../src/shared/remote'
import { cropBox, MIRROR_END_JPEG, WebMirror, type MirrorViewer } from '../src/main/webMirror'

/** User: "Stream can capture the first slide, although I have 10 slides in the canva presentation." */
describe('round 98: the stream shows the web page on the audience screen itself', () => {
  const page = outputPage('n')

  it('the stream page asks for the audience screen’s picture first, and keeps a fallback', () => {
    expect(page).toContain("im.src='/api/output/webmirror?'+cred")
    expect(page).toContain('if(THUMB||!webWant)return false') // a phone’s live screen keeps the card
    expect(page).toContain('if(i===0)webMirror(n);else webFallback(n)')
    // the fallback: LeurCast’s stream window loads its own copy, OBS or vMix show the card
    expect(page).toContain("if(window.cuedeckCapture){var f=document.createElement('iframe')")
    expect(page).toContain('placeholder(c,n.e)')
    // a picture 4 pixels wide means the page has left the audience screen
    expect(page).toContain('im.naturalWidth>0&&im.naturalWidth<=4')
  })

  it('the box is scaled from page pixels to the picture’s pixels (150% display scaling)', () => {
    expect(cropBox({ width: 1920, height: 1080 }, { x: 128, y: 72, width: 1024, height: 576 }, 1280)).toEqual({ x: 192, y: 108, width: 1536, height: 864 })
    // clamped to the picture
    expect(cropBox({ width: 1280, height: 720 }, { x: 1200, y: 0, width: 400, height: 720 }, 1280)).toEqual({ x: 1200, y: 0, width: 80, height: 720 })
    expect(cropBox({ width: 1280, height: 720 }, { x: 1279, y: 0, width: 400, height: 720 }, 1280)).toBeNull()
  })

  function fakeWindow(rect: () => unknown) {
    let paint: ((img: NativeImage) => void) | null = null
    const calls = { invalidate: 0, end: 0, crops: [] as unknown[] }
    const img = (w: number, h: number): NativeImage => ({
      isEmpty: () => false, getSize: () => ({ width: w, height: h }),
      crop: (b: unknown) => { calls.crops.push(b); return img(1, 1) }, resize: () => img(1, 1), toJPEG: () => Buffer.from('jpeg')
    }) as unknown as NativeImage
    const win = {
      isDestroyed: () => false, getContentBounds: () => ({ width: 1280, height: 720 }),
      webContents: {
        executeJavaScript: async () => rect(),
        beginFrameSubscription: (_o: boolean, cb: (i: NativeImage) => void) => { paint = cb },
        endFrameSubscription: () => { calls.end++; paint = null },
        invalidate: () => { calls.invalidate++ }
      }
    } as unknown as BrowserWindow
    return { win, calls, paint: (w = 2560, h = 1440) => paint?.(img(w, h)) }
  }
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

  it('watches the audience window only while someone looks, cut to the page’s box, and says when the page has gone', async () => {
    let rect: unknown = { x: 64, y: 36, width: 1152, height: 648, vw: 1280 }
    const f = fakeWindow(() => rect)
    const m = new WebMirror(() => [f.win], 50)
    const got: string[] = []
    const v: MirrorViewer = { frame: (j) => got.push(j.toString()), end: () => got.push('end') }
    const off = await m.watch(v)
    expect(off).toBeTypeOf('function')
    expect(f.calls.invalidate).toBe(1) // the first picture is asked for
    f.paint()
    await wait(60)
    expect(got).toEqual(['jpeg'])
    expect(f.calls.crops[0]).toEqual({ x: 128, y: 72, width: 2304, height: 1296 }) // a 2× display
    await wait(60)
    expect(got).toEqual(['jpeg']) // a still page sends nothing new
    rect = null // the slide changed: no page on the audience screen
    await wait(2600)
    expect(got[got.length - 1]).toBe('end')
    expect(f.calls.end).toBe(1)
    expect(m.watching).toBe(false)
  })

  it('no audience window with a page: nothing is watched', async () => {
    const f = fakeWindow(() => null)
    const m = new WebMirror(() => [f.win])
    expect(await m.watch({ frame: () => {}, end: () => {} })).toBeNull()
    expect(m.watching).toBe(false)
  })

  it('the last viewer leaving stops the watching', async () => {
    const f = fakeWindow(() => ({ x: 0, y: 0, width: 100, height: 100 }))
    const m = new WebMirror(() => [f.win])
    const a = await m.watch({ frame: () => {}, end: () => {} })
    const b = await m.watch({ frame: () => {}, end: () => {} })
    a!()
    expect(m.watching).toBe(true)
    b!()
    expect(m.watching).toBe(false)
    expect(f.calls.end).toBe(1)
  })
})

describe('round 98: the moving picture address', () => {
  const KEY = 'b'.repeat(32)
  const net: NetworkSettings = { ...DEFAULT_NETWORK, remoteEnabled: true, outputEnabled: true, pin: '4821' }
  let mirror: ((v: MirrorViewer) => Promise<(() => void) | null>) | undefined
  const server = new WebServer({
    network: () => net, outputKey: () => KEY, outputAllowed: () => true, churchName: () => 'X',
    auth: new RemoteAuth(),
    webMirror: (v: MirrorViewer) => (mirror ? mirror(v) : Promise.resolve(null))
  } as unknown as ConstructorParameters<typeof WebServer>[0])
  let base = ''
  beforeAll(async () => { const s = await server.start('127.0.0.1', 0); base = `http://127.0.0.1:${s.port}` })
  afterAll(async () => { await server.stop() })

  it('needs the output key, and is not found while no audience screen shows a page', async () => {
    mirror = undefined
    expect((await fetch(`${base}/api/output/webmirror?key=nope`)).status).toBe(404)
    expect((await fetch(`${base}/api/output/webmirror?key=${KEY}`)).status).toBe(404)
  })

  it('sends each picture as a part of a moving JPEG, the end picture last, and stops watching when the viewer leaves', async () => {
    let viewer: MirrorViewer | null = null
    let left = 0
    mirror = async (v) => { viewer = v; v.frame(Buffer.from('first')); return () => { left++ } }
    const r = await fetch(`${base}/api/output/webmirror?key=${KEY}`)
    expect(r.status).toBe(200)
    expect(r.headers.get('content-type')).toBe('multipart/x-mixed-replace; boundary=cuedeckframe')
    viewer!.frame(Buffer.from('second'))
    viewer!.end()
    const body = Buffer.from(await r.arrayBuffer())
    const text = body.toString('latin1')
    const head = '--cuedeckframe\r\nContent-Type: image/jpeg\r\n\r\n'
    // the next part's boundary and headers come straight after each picture, so a browser shows it at once
    expect(text.startsWith(`${head}first\r\n${head}second\r\n${head}`)).toBe(true)
    expect(text.endsWith('\r\n--cuedeckframe--\r\n')).toBe(true)
    expect(body.includes(MIRROR_END_JPEG)).toBe(true)
    await new Promise((res) => setTimeout(res, 50))
    expect(left).toBe(1)
  })
})
