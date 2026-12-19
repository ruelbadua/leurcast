import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { BrowserWindow, NativeImage } from 'electron'
import { outputPage } from '../src/main/web/pages'
import { buildBrowserOutput } from '../src/shared/browserOutput'
import { initialLive, reduceLive } from '../src/shared/liveReducer'
import { designSvg, streamDesign, streamDesignFor } from '../src/shared/streamDesign'
import { effectLayers } from '../src/shared/motionLoops'
import type { MotionDesign } from '../src/shared/motionDesigns'
import { sameCameraPlace, WebMirror } from '../src/main/webMirror'
import { DEFAULT_CAMERA, type CameraSettings } from '../src/shared/camera'
import { RemoteAuth } from '../src/main/remoteAuth'
import { WebServer } from '../src/main/webServer'
import { DEFAULT_NETWORK, type NetworkSettings } from '../src/shared/remote'

/**
 * User (round 124): motion loop backgrounds not showing in the live stream and recording (slides and songs), especially with the
 * camera on; the camera not shown over website slides (YouTube, Canva); and the audience screen and stream using too much.
 */
const design = (over: Partial<MotionDesign> = {}): MotionDesign => ({ id: 'u-abcd1234', name: 'Mine', mood: 'Custom', base: 'sunset-horizon', speed: 100, hue: 0, saturation: 100, brightness: 100, mirror: false, zoom: false, overlay: 'none', ...over })
const page = outputPage('n')

describe('round 124: the camera stays over website slides in the stream', () => {
  it('the slides area is its own stacking context, so the web layer (z-index 1) cannot rise above the camera', () => {
    expect(page).toContain('#slides{position:absolute;left:0;top:0;width:100%;height:100%;overflow:hidden;isolation:isolate}')
    expect(page).toContain("webRoot.style.cssText='position:absolute;inset:0;z-index:1;pointer-events:none';slidesEl.appendChild(webRoot)")
  })
})

describe('round 124: own motion designs in the stream and recording', () => {
  it('a layered base is sent with its new colours and speed, plus filter, mirror, zoom and the extra layer', () => {
    const d = design({ hue: 40, saturation: 120, mirror: true, zoom: true, speed: 200, overlay: 'stars', overlayColor: '#ffffff', colors: { '#1a0b2e': '#ff0000' } })
    const s = streamDesign(d)
    expect(s.filter).toBe('hue-rotate(40deg) saturate(120%)')
    expect(s.mirror).toBe(true)
    expect(s.zoomSec).toBe(12) // 24 s at 100 %, twice as fast
    expect(s.over.length).toBe(effectLayers('stars', '#ffffff').length)
    expect('layers' in s.base!).toBe(true)
  })
  it('a moving-picture base says whether it needs the changed picture, and a deleted design gives nothing', () => {
    expect(streamDesign(design({ base: 'svg-worship-soft' })).base).toEqual({ svg: 'svg-worship-soft', changed: false })
    expect(streamDesign(design({ base: 'svg-worship-soft', speed: 150 })).base).toEqual({ svg: 'svg-worship-soft', changed: true })
    expect(streamDesign(design({ base: 'a-7', colors: { '#000000': '#ffffff' } })).base).toEqual({ asset: 7, changed: true })
    expect(streamDesignFor('u-gone0000', [design()])).toBeNull()
    expect(streamDesignFor('sunset-horizon', [design()])).toBeNull()
  })
  it('the changed SVG has the new colours and timing', () => {
    const out = designSvg(design({ colors: { '#112233': '#aabbcc' }, speed: 200 }), '<svg><rect fill="#112233"><animate dur="4s"/></rect></svg>')
    expect(out).toContain('#aabbcc')
    expect(out).toContain('dur="2s"')
  })
  it('the browser output carries the design of the live slide', () => {
    const live = reduceLive(initialLive, { type: 'goLive', slide: { id: 'a', text: 'x', background: '#000000', media: { assetId: 0, kind: 'motion', motion: 'u-abcd1234', dim: 0, fit: 'cover' } } })
    const o = buildBrowserOutput(live, { timers: {}, messages: [], props: [], revision: 0 } as never, { transitionType: 'cut', transitionMs: 0, width: 1920, height: 1080, motionDesigns: [design({ hue: 20 })] })
    expect(o.design?.id).toBe('u-abcd1234')
    expect(o.design?.filter).toBe('hue-rotate(20deg)')
    const plain = reduceLive(initialLive, { type: 'goLive', slide: { id: 'b', text: 'x', background: '#000000' } })
    expect(buildBrowserOutput(plain, { timers: {}, messages: [], props: [], revision: 0 } as never, { transitionType: 'cut', transitionMs: 0, width: 1920, height: 1080, motionDesigns: [design()] })).not.toHaveProperty('design')
  })
  it('the stream page draws every kind of loop with one function, and own designs from the output', () => {
    expect(page).toContain('function motionInto(L,mid,d)')
    expect(page).toContain("motionInto(L,String(frame.media.motion||''),frame.media.design||null)")
    expect(page).toContain('if(o.design&&o.frame&&o.frame.media)o.frame.media.design=o.design;')
    expect(page).toContain("'/motion-design/'+d.id+'.svg?'")
  })
})

describe('round 124: patterns in the page survive the template (a lost backslash broke imported loops)', () => {
  it('the served page keeps the backslashes', () => {
    // Before: /^a-(d+)$/ in the page, so imported loops (a-N) never showed in the stream.
    expect(page).toContain('ma=/^a-(\\d+)$/.exec(mid)')
    // Round 123's camera matching by name: /s+/ replaced letters s instead of spaces.
    expect(page).toContain(".replace(/\\s+/g,' ')")
    expect(page).toContain('/\\s*\\([0-9a-f]{4}:[0-9a-f]{4}\\)$/')
    expect(page).toContain('/^[a-z0-9-]{1,80}\\.(woff2|woff|ttf|otf)$/')
    // and they work as meant
    const ma = /^a-(\d+)$/.exec('a-12')
    expect(ma?.[1]).toBe('12')
  })
  it('the page script still parses', () => {
    const scripts = [...page.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1])
    expect(scripts.length).toBeGreaterThan(0)
    for (const s of scripts) expect(() => new Function(s)).not.toThrow()
  })
})

describe('round 124: lighter drawing of moving pictures', () => {
  it('the stream page paints moving SVGs into a half-size canvas at 30 a second, with the design look painted in', () => {
    expect(page).toContain('function svgLoop(parent,src,onFail,look)')
    expect(page).toContain('*0.5))')
    expect(page).toContain('now-last<1000/30-2')
    expect(page).toContain("g.filter=look.filter||'none'")
    // full size wherever it sits (not only as a direct child of the layer)
    expect(page).toContain("var FILL='position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover'")
  })
  it('snow has no blur filters on its moving layers', () => {
    expect(effectLayers('snow', '#ffffff').join(';')).not.toContain('blur(')
  })
})

describe('round 124: the web page picture and the screen’s own camera', () => {
  const cam = (screen: Partial<CameraSettings['screen']>, stream: Partial<CameraSettings['stream']>): CameraSettings => ({ ...DEFAULT_CAMERA, screen: { ...DEFAULT_CAMERA.screen, ...screen }, stream: { ...DEFAULT_CAMERA.stream, ...stream } })
  it('knows when the stream draws the camera where the screen does', () => {
    expect(sameCameraPlace(cam({ layout: 'off' }, { layout: 'pip' }))).toBe(true) // the screen shows none, so none is copied
    expect(sameCameraPlace(cam({ layout: 'pip', corner: 'br', size: 28 }, { layout: 'pip', corner: 'br', size: 28 }))).toBe(true)
    expect(sameCameraPlace(cam({ layout: 'pip', corner: 'br', size: 28 }, { layout: 'pip', corner: 'tl', size: 28 }))).toBe(false)
    expect(sameCameraPlace(cam({ layout: 'pip' }, { layout: 'off' }))).toBe(false)
  })

  function fakeWindow(rect: () => unknown) {
    const img = { isEmpty: () => false, getSize: () => ({ width: 100, height: 100 }), resize: () => img, toJPEG: () => Buffer.from('j') } as unknown as NativeImage
    return { isDestroyed: () => false, getContentBounds: () => ({ width: 1280, height: 720 }), webContents: { executeJavaScript: async () => rect(), capturePage: async () => img } } as unknown as BrowserWindow
  }
  it('does not copy the page while the screen’s camera covers it somewhere else, so the stream shows its own copy', async () => {
    let rect = { x: 0, y: 0, width: 1280, height: 720, vw: 1280, cam: true }
    let same = false
    const m = new WebMirror(() => [fakeWindow(() => rect)], 50, 1280, () => same)
    expect(await m.watch({ frame: () => {}, end: () => {} })).toBeNull()
    same = true
    const ended: string[] = []
    expect(await m.watch({ frame: () => {}, end: () => ended.push('end') })).toBeTypeOf('function')
    same = false // the camera moved elsewhere on the screen only
    rect = { ...rect }
    await new Promise((r) => setTimeout(r, 700))
    expect(ended).toEqual(['end'])
    expect(m.watching).toBe(false)
  })
})

describe('round 124: the changed picture address', () => {
  const KEY = 'c'.repeat(32)
  const net: NetworkSettings = { ...DEFAULT_NETWORK, remoteEnabled: true, outputEnabled: true, pin: '4821' }
  const server = new WebServer({
    network: () => net, outputKey: () => KEY, outputAllowed: () => true, churchName: () => 'X', auth: new RemoteAuth(),
    motionDesignSvg: async (id: string) => (id === 'u-abcd1234' ? '<svg xmlns="http://www.w3.org/2000/svg"/>' : null)
  } as unknown as ConstructorParameters<typeof WebServer>[0])
  let base = ''
  beforeAll(async () => { const s = await server.start('127.0.0.1', 0); base = `http://127.0.0.1:${s.port}` })
  afterAll(async () => { await server.stop() })
  it('needs the key, serves the SVG with a locked-down policy, and 404 for anything else', async () => {
    expect((await fetch(`${base}/motion-design/u-abcd1234.svg?key=nope`)).status).toBe(404)
    const r = await fetch(`${base}/motion-design/u-abcd1234.svg?key=${KEY}`)
    expect(r.status).toBe(200)
    expect(r.headers.get('content-type')).toBe('image/svg+xml')
    expect(r.headers.get('content-security-policy')).toContain("default-src 'none'")
    expect((await fetch(`${base}/motion-design/u-zzzz9999.svg?key=${KEY}`)).status).toBe(404)
    expect((await fetch(`${base}/motion-design/..%2Fx.svg?key=${KEY}`)).status).toBe(404)
  })
})
