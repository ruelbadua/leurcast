import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { frameMediaUrl, isFrameFont } from '../src/shared/streamCountdownFrame'
import { browserCountdown, streamCountdownDesign, countdownFallback } from '../src/shared/streamCountdown'
import { DEFAULT_STREAM_LAYOUT, browserStreamLayout, isStreamLayout, newImageLayer, newTextLayer, programRect, type StreamLayout } from '../src/shared/streamLayout'
import { countdownFrameFiles } from '../src/main/countdownFrame'
import { buildBrowserOutput } from '../src/shared/browserOutput'
import { outputPage } from '../src/main/web/pages'
import { WebServer } from '../src/main/webServer'
import { RemoteAuth } from '../src/main/remoteAuth'
import { DEFAULT_NETWORK, type NetworkSettings } from '../src/shared/remote'
import { DEFAULT_SETTINGS, validateSetting } from '../src/shared/validate'
import { initialLive } from '../src/shared/liveReducer'
import type { CountdownScreen, OverlayState } from '../src/shared/types'
import type { CustomCountdownDesign } from '../src/shared/countdownCustom'
import type { MotionDesign } from '../src/shared/motionDesigns'

const cd0 = DEFAULT_SETTINGS.countdown as CountdownScreen
const overlay = (timers: OverlayState['timers'] = {}): OverlayState => ({ timers, messages: [], props: [], revision: 0 })
const custom: CustomCountdownDesign = {
  id: 'mine1', name: 'Mine', updatedAt: 1, endText: 'Welcome', elements: [],
  background: { kind: 'motion', color: '#000000', color2: '#111111', angle: 0, assetId: null, motion: 'u-abcd1', dim: 0 }
}
const md = (id: string) => ({ id, name: id }) as unknown as MotionDesign

describe('Round 146: countdown designs on the stream page', () => {
  it('maps the drawing code\'s media:// files to the web server with the page\'s key', () => {
    expect(frameMediaUrl('media://asset/12', 'key=K')).toBe('/media/12?key=K')
    expect(frameMediaUrl('media://thumb/12', 'key=K')).toBe('/media/12?thumb=1&key=K')
    expect(frameMediaUrl('media://countdown/ring.svg', 'key=K')).toBe('/countdown/ring.svg?key=K')
    expect(frameMediaUrl('media://countdown/thumbs/ring.jpg', 't=T')).toBe('/countdown/thumbs/ring.jpg?t=T')
    expect(frameMediaUrl('media://builtin-motion/svg-x.svg', 'key=K')).toBe('/builtin-motion/svg-x.svg?key=K')
    expect(frameMediaUrl('media://font/a-b.woff2', 'key=K')).toBe('/fonts/a-b.woff2?key=K')
    expect(frameMediaUrl('media://asset/../x', 'key=K')).toBe('media://asset/../x') // never turned into a server path
    expect(frameMediaUrl('https://example.com/a.png', 'key=K')).toBe('https://example.com/a.png')
    expect(isFrameFont({ family: 'My Font', file: 'my-font.woff2', weight: 400, style: 'normal' })).toBe(true)
    expect(isFrameFont({ family: 'X', file: '../etc/passwd', weight: 400, style: 'normal' })).toBe(false)
  })

  it('sends the design to the frame only when there is one and the frame can be served', () => {
    const rt = { status: 'running' as const, startedAt: 1000, elapsedMs: 0 }
    const ov = overlay({ 'cd:main': rt })
    expect(streamCountdownDesign({ ...cd0, design: null }, ov, 5000, [], { frame: true })).toBeNull()
    expect(streamCountdownDesign({ ...cd0, design: 'ring' }, ov, 5000, [], { frame: false })).toBeNull()
    const d = streamCountdownDesign({ ...cd0, design: 'ring', bgCamera: { kind: 'device' } as never }, ov, 5000, [], { frame: true })!
    expect(d.cd.design).toBe('ring')
    expect(d.cd.bgCamera).toBeNull() // the camera behind a countdown stays on the projector
    expect(d.custom).toBeNull()
    expect(d.timerId).toBe('cd:main')
    expect(d.rt).toEqual(rt)
    expect(d.at).toBe(5000)
    // A design of your own, with only the motion design it uses
    const c = streamCountdownDesign({ ...cd0, design: 'custom:mine1' }, ov, 5000, [md('u-abcd1'), md('u-other1')], { frame: true, designs: [custom] })!
    expect(c.custom?.id).toBe('mine1')
    expect(c.motionDesigns.map((x) => x.id)).toEqual(['u-abcd1'])
    // A deleted design of your own: the plain look
    expect(streamCountdownDesign({ ...cd0, design: 'custom:gone' }, ov, 5000, [], { frame: true, designs: [custom] })).toBeNull()
  })

  it('no longer tells the operator the design is missing from the stream when the frame draws it', () => {
    const b = browserCountdown({ ...cd0, design: 'live-aurora' }, overlay(), 1000, [], undefined, { frame: true })
    expect(b.design?.cd.design).toBe('live-aurora')
    expect(b.fallback).toBeNull()
    const plain = browserCountdown({ ...cd0, design: 'live-aurora' }, overlay(), 1000, [], undefined, { frame: false })
    expect(plain.design).toBeUndefined()
    expect(plain.fallback).toMatch(/plain look/)
    expect(countdownFallback({ ...cd0, design: 'ring' }, true)).toBeNull()
  })

  it('serves only the frame page and the files it loads', () => {
    const dir = mkdtempSync(join(tmpdir(), 'lc146-'))
    try {
      mkdirSync(join(dir, 'assets'))
      writeFileSync(join(dir, 'stream-countdown.html'), '<script type="module" src="./assets/stream-countdown-A1.js"></script><link rel="stylesheet" href="./assets/s-B2.css">')
      writeFileSync(join(dir, 'assets', 'stream-countdown-A1.js'), 'import"./CountdownView-C3.js";')
      writeFileSync(join(dir, 'assets', 'CountdownView-C3.js'), 'export const x=1')
      writeFileSync(join(dir, 'assets', 's-B2.css'), '@font-face{src:url(./inter-D4.woff2)}')
      writeFileSync(join(dir, 'assets', 'inter-D4.woff2'), 'x')
      writeFileSync(join(dir, 'assets', 'Operator-E5.js'), 'secret operator code')
      const f = countdownFrameFiles(dir)!
      expect([...f.keys()].sort()).toEqual(['CountdownView-C3.js', 'inter-D4.woff2', 's-B2.css', 'stream-countdown-A1.js', 'stream-countdown.html'])
      expect(f.get('s-B2.css')?.mime).toMatch(/text\/css/)
      expect(f.has('Operator-E5.js')).toBe(false)
      expect(countdownFrameFiles(join(dir, 'nope'))).toBeNull()
    } finally { rmSync(dir, { recursive: true, force: true }) }
  })
})

describe('Round 146: the stream layout', () => {
  it('validates the layout and keeps the default off', () => {
    expect(DEFAULT_STREAM_LAYOUT.enabled).toBe(false)
    expect(isStreamLayout(DEFAULT_STREAM_LAYOUT)).toBe(true)
    expect(validateSetting('streamLayout', DEFAULT_STREAM_LAYOUT).ok).toBe(true)
    const withLayers: StreamLayout = { ...DEFAULT_STREAM_LAYOUT, enabled: true, layers: [newTextLayer('a'), newImageLayer('b', 4)] }
    expect(isStreamLayout(withLayers)).toBe(true)
    expect(isStreamLayout({ ...withLayers, layers: [newTextLayer('a'), newTextLayer('a')] })).toBe(false) // ids are unique
    expect(isStreamLayout({ ...withLayers, program: { ...withLayers.program, size: 5 } })).toBe(false)
    expect(isStreamLayout({ ...withLayers, background: { ...withLayers.background, color: 'red' } })).toBe(false)
    expect(isStreamLayout({ ...withLayers, background: { ...withLayers.background, kind: 'motion', motion: 'nope' } })).toBe(false)
    expect(isStreamLayout({ ...withLayers, layers: [{ ...newTextLayer('a'), font: '"><script>' }] })).toBe(false)
    expect(isStreamLayout({ ...withLayers, layers: Array.from({ length: 13 }, (_, i) => newTextLayer(`l${i}`)) })).toBe(false)
  })

  it('keeps the program box inside the canvas', () => {
    expect(programRect({ ...DEFAULT_STREAM_LAYOUT.program, x: 90, y: 90, size: 50 })).toEqual({ x: 50, y: 50, w: 50, h: 50 })
    expect(programRect({ ...DEFAULT_STREAM_LAYOUT.program, x: 10, y: 10, size: 100 })).toEqual({ x: 0, y: 0, w: 100, h: 100 })
  })

  it('gives the page the layout only when it is on, with the church\'s name filled in and hidden layers left out', () => {
    expect(browserStreamLayout(DEFAULT_STREAM_LAYOUT, 'Grace')).toBeNull()
    const hidden = { ...newImageLayer('h', 3), visible: false }
    const b = browserStreamLayout({ ...DEFAULT_STREAM_LAYOUT, enabled: true, layers: [{ ...newTextLayer('t'), text: '{church} · {time}' }, hidden] }, 'Grace Church')!
    expect(b.layers).toHaveLength(1)
    expect(b.layers[0].kind === 'text' && b.layers[0].text).toBe('Grace Church · {time}')
    const out = buildBrowserOutput(initialLive, overlay(), { transitionType: 'cut', transitionMs: 0, width: 1920, height: 1080, streamLayout: b })
    expect(out.streamLayout?.program.size).toBe(DEFAULT_STREAM_LAYOUT.program.size)
    expect(buildBrowserOutput(initialLive, overlay(), { transitionType: 'cut', transitionMs: 0, width: 1920, height: 1080, streamLayout: null }).streamLayout).toBeUndefined()
  })

  it('puts the program (slides, camera, countdown) in one box, with the background under it and the layers over it; the script parses', () => {
    const html = outputPage('n0nce')
    expect(html).toContain('<div id="bgl"></div><div id="prog"><div id="cbg"></div><div id="stage">')
    expect(html).toContain('<div id="cd"></div></div><div id="lay"></div><div id="props"></div>')
    expect(html).not.toMatch(/<[^>]+\sstyle="/) // the page's policy forbids inline style attributes
    const script = /<script nonce="n0nce">([\s\S]*)<\/script>/.exec(html)?.[1] ?? ''
    expect(script).toContain('function drawLayout(')
    expect(script).toContain('function frameCountdown(')
    expect(() => new Function(script)).not.toThrow()
  })
})

describe('Round 146: the countdown frame on the web server', () => {
  const KEY = 'k'.repeat(32)
  const net: NetworkSettings = { ...DEFAULT_NETWORK, outputEnabled: true }
  const dir = mkdtempSync(join(tmpdir(), 'lc146s-'))
  writeFileSync(join(dir, 'page.html'), '<p>frame</p>')
  writeFileSync(join(dir, 'a.js'), 'export{}')
  writeFileSync(join(dir, 'ring.svg'), '<svg/>')
  const files: Record<string, { path: string; mime: string }> = {
    'stream-countdown.html': { path: join(dir, 'page.html'), mime: 'text/html; charset=utf-8' },
    'stream-countdown-A1.js': { path: join(dir, 'a.js'), mime: 'text/javascript; charset=utf-8' }
  }
  const server = new WebServer({
    network: () => net, outputKey: () => KEY, outputAllowed: () => true, churchName: () => 'X', auth: new RemoteAuth(),
    frameFile: (n: string) => files[n] ?? null,
    countdownPath: (f: string) => (f === 'ring.svg' ? join(dir, 'ring.svg') : null)
  } as unknown as ConstructorParameters<typeof WebServer>[0])
  let base = ''
  beforeAll(async () => { base = `http://127.0.0.1:${(await server.start('127.0.0.1', 0)).port}` })
  afterAll(async () => { await server.stop(); rmSync(dir, { recursive: true, force: true }) })

  it('needs the key for the frame page and the designs, and allows it only inside LeurCast\'s own pages', async () => {
    expect((await fetch(`${base}/stream-countdown`)).status).toBe(404)
    const r = await fetch(`${base}/stream-countdown?key=${KEY}`)
    expect(r.status).toBe(200)
    expect(await r.text()).toBe('<p>frame</p>')
    const csp = r.headers.get('content-security-policy') ?? ''
    expect(csp).toContain("frame-ancestors 'self'")
    expect(csp).toContain("script-src 'self'")
    expect((await fetch(`${base}/countdown/ring.svg`)).status).toBe(404)
    expect((await fetch(`${base}/countdown/ring.svg?key=${KEY}`)).status).toBe(200)
    expect((await fetch(`${base}/countdown/other.svg?key=${KEY}`)).status).toBe(404)
  })

  it('serves the frame\'s own files and nothing else from the build', async () => {
    const r = await fetch(`${base}/assets/stream-countdown-A1.js`)
    expect(r.status).toBe(200)
    expect(r.headers.get('content-type')).toMatch(/javascript/)
    expect((await fetch(`${base}/assets/Operator-E5.js`)).status).toBe(404)
    expect((await fetch(`${base}/assets/..%2Fpage.html`)).status).toBe(404)
  })

  it('lets the stream page hold the frame (frame-src \'self\')', async () => {
    const r = await fetch(`${base}/output?key=${KEY}`)
    expect(r.headers.get('content-security-policy') ?? '').toContain("frame-src https: 'self'")
  })
})
