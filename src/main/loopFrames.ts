import { BrowserWindow } from 'electron'
import { LOOP_VIDEO_H, LOOP_VIDEO_W } from '@shared/loopVideo'

/**
 * Round 163: draws a built-in SVG motion loop at exact times, for its seamless video (loopVideos.ts). The SVG's own clock is
 * paused and set to each frame's time, so every frame is exactly where the screens would have drawn it, whatever the computer's
 * speed. Round 164: an own design's CSS colour filter is drawn in too. The window is offscreen (never shown), has no preload and no Node, and holds only the app's own SVG text.
 */
export async function drawSvgFrames(svg: string, times: number[], write: (frame: Buffer) => Promise<boolean>, filter?: string): Promise<boolean> {
  const win = new BrowserWindow({
    show: false, width: LOOP_VIDEO_W, height: LOOP_VIDEO_H, useContentSize: true, frame: false, skipTaskbar: true,
    webPreferences: { offscreen: { deviceScaleFactor: 1 }, sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false, webSecurity: true, spellcheck: false }
  })
  const wc = win.webContents
  wc.on('will-navigate', (e) => e.preventDefault())
  wc.setWindowOpenHandler(() => ({ action: 'deny' }))
  try {
    const page = '<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#000}svg{display:block;width:100vw;height:100vh}</style></head><body></body></html>'
    await wc.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(page)}`)
    const ok = await wc.executeJavaScript(`(() => {
      document.body.innerHTML = ${JSON.stringify(svg)}
      const s = document.querySelector('svg')
      if (!s || typeof s.pauseAnimations !== 'function') return false
      s.setAttribute('preserveAspectRatio', 'xMidYMid slice')
      // Round 164: an own design's colour look (hue, colourfulness, lightness), drawn in as the screens drew it on top
      s.style.filter = ${JSON.stringify(filter ?? '')}
      s.pauseAnimations()
      // Round 167: CSS animations (Event Motion) follow the same clock: each is paused and set to the frame's moment.
      const css = () => (typeof document.getAnimations === 'function' ? document.getAnimations() : [])
      window.__images = () => Promise.all([...s.querySelectorAll('image')].map((im) => { const h = im.getAttribute('href') || im.getAttributeNS('http://www.w3.org/1999/xlink', 'href'); if (!h) return null; const i = new Image(); i.src = h; return i.decode().catch(() => null) })).then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))))
      window.__at = (t) => { s.setCurrentTime(t); for (const a of css()) { a.pause(); a.currentTime = t * 1000 } return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))) }
      return true
    })()`)
    if (!ok) return false
    const shot = async (t: number): Promise<Buffer> => {
      await wc.executeJavaScript(`window.__at(${t.toFixed(6)})`)
      let img = await wc.capturePage()
      const sz = img.getSize()
      if (sz.width !== LOOP_VIDEO_W || sz.height !== LOOP_VIDEO_H) img = img.resize({ width: LOOP_VIDEO_W, height: LOOP_VIDEO_H, quality: 'best' })
      return img.toBitmap()
    }
    // Round 167: the first picture taken after the page loads could come before the SVG was painted completely (its embedded
    // pictures still decoding): every video made since Round 163 started with a dark frame, a flash once per loop on the screens
    // and the stream. The embedded pictures are decoded first, then the first moment is drawn until two pictures in a row agree.
    await wc.executeJavaScript('window.__images()').catch(() => undefined)
    if (times.length) {
      let prev = await shot(times[0])
      for (let i = 0; i < 20; i++) {
        await new Promise((r) => setTimeout(r, 100))
        const next = await shot(times[0])
        const same = sameFrame(prev, next)
        prev = next
        if (same) break
      }
    }
    let first: Buffer | null = null
    for (const t of times) {
      const f = await shot(t)
      if (!first) first = f
      if (!(await write(f))) return false
    }
    // The loop's first moment drawn again at the end must match the first frame written: a video that would flash is not kept.
    if (first && times.length && !sameFrame(first, await shot(times[0]))) throw new Error('its first picture was not drawn completely')
    return true
  } finally {
    if (!win.isDestroyed()) win.destroy()
  }
}

/**
 * Round 167: whether two captured pictures (BGRA, same size) show the same thing: the mean difference of a sample of their bytes
 * is under 1 level of 255 (a picture drawn twice at the same moment differs by nothing; a half-painted one by tens of levels).
 */
export function sameFrame(a: Buffer, b: Buffer): boolean {
  if (a.length !== b.length || !a.length) return false
  let sum = 0, n = 0
  for (let i = 0; i < a.length; i += 61) { sum += Math.abs(a[i] - b[i]); n++ }
  return sum / n < 1
}
