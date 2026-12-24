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
      window.__at = (t) => { s.setCurrentTime(t); return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))) }
      return true
    })()`)
    if (!ok) return false
    for (const t of times) {
      await wc.executeJavaScript(`window.__at(${t.toFixed(6)})`)
      let img = await wc.capturePage()
      const sz = img.getSize()
      if (sz.width !== LOOP_VIDEO_W || sz.height !== LOOP_VIDEO_H) img = img.resize({ width: LOOP_VIDEO_W, height: LOOP_VIDEO_H, quality: 'best' })
      if (!(await write(img.toBitmap()))) return false
    }
    return true
  } finally {
    if (!win.isDestroyed()) win.destroy()
  }
}
