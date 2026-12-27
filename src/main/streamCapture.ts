import { BrowserWindow } from 'electron'
import { join } from 'node:path'
import type { CaptureHandle } from './streamController'
import { HIDE_CURSOR, controlWeb, pageFrames } from './webControl'
import { muteScript } from '@shared/webControl'
import { cleanClock, clockScript } from '@shared/videoClock'

/**
 * Draws the output page in a hidden window and hands every painted frame (raw BGRA) to the encoder.
 * The page is the same one OBS and vMix use, so the stream always matches what those would show.
 */
export function startOffscreenCapture(url: string, width: number, height: number, fps: number, onFrame: (frame: Uint8Array) => void, onAudio?: (samples: Float32Array) => void, onLazyFrame?: (bytes: () => Uint8Array, same?: boolean) => void, onStatus?: (text: string) => void): CaptureHandle {
  // Round 93: the hidden window is laid out at exactly width x height and paints at a scale of 1, whatever the display's scale.
  // Earlier Electron painted offscreen windows at the display's scale, so the window was made smaller by it (round 3x); Electron
  // now paints them at 1 (offscreen.deviceScaleFactor), so at 125% or 150% (most Windows laptops) the page was laid out at
  // 1024x576 or 854x480 and every frame was enlarged on the processor: measured 3 to 4 times the work per frame (9 ms instead of
  // 2.6 ms), a blurry stream, and on a busy PC far fewer pictures a second.
  const win = new BrowserWindow({
    show: false, width, height, useContentSize: true, frame: false, transparent: false, backgroundColor: '#000000',
    webPreferences: {
      offscreen: { deviceScaleFactor: 1 }, sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false, webSecurity: true,
      // Videos play with their sound here (it goes to the stream, not the speakers), without waiting for a click.
      autoplayPolicy: 'no-user-gesture-required', preload: join(__dirname, '../preload/capture.js')
    }
  })
  const wc = win.webContents
  wc.setFrameRate(fps)
  // The page hands its sound over in short pieces; nothing reaches the speakers of this computer from here.
  wc.ipc.on('capture:audio', (_e, samples: unknown) => {
    if (!onAudio || !ArrayBuffer.isView(samples) || samples.byteLength % 4 !== 0 || samples.byteLength > 48_000 * 4) return
    // Copied into a fresh, aligned array whatever form the message arrived in.
    const bytes = new Uint8Array(samples.buffer, samples.byteOffset, samples.byteLength)
    const f = new Float32Array(bytes.byteLength / 4); new Uint8Array(f.buffer).set(bytes)
    onAudio(f)
  })
  wc.ipc.on('capture:status', (_e, text: unknown) => { if (onStatus && typeof text === 'string') onStatus(text.slice(0, text.startsWith('LCLOOP ') ? 1200 : 400)) })
  wc.setAudioMuted(false)
  wc.setWindowOpenHandler(() => ({ action: 'deny' }))
  wc.on('will-navigate', (e) => e.preventDefault())
  // Chromium can paint more often than asked (about 50 times a second was measured for 30). Turning a paint into pixels is the
  // costly part, so a paint that comes much too soon (under 0.6 of a frame after the last one) is kept, and the newest one is used
  // when its turn comes, so the last change is never lost. Paints at about the frame rate go on at once: holding every paint to a
  // fixed slot (round 39) sampled the picture a second time, out of step with the page, which repeated and skipped video frames.
  const slot = (1000 / fps) * 0.6
  let lastAt = 0
  let pending: Electron.NativeImage | null = null
  let timer: ReturnType<typeof setTimeout> | null = null
  let latest: Electron.NativeImage | null = null // Round 175: only kept, for a small picture when the technician desk asks
  const deliver = (image: Electron.NativeImage, same = false) => {
    latest = image
    if (!same) lastAt = Date.now()
    // A high-density display can paint more pixels than asked for; the encoder needs exactly width x height.
    const s = image.getSize()
    // Rounding at an uneven scale leaves a pixel or two over (1281 for 1280 at 150%): those are cut off, which is a plain copy.
    // Only a really different size (the display changed while streaming) is scaled.
    const bytes = (): Uint8Array => {
      const img = s.width === width && s.height === height ? image
        : s.width >= width && s.height >= height && s.width - width <= 8 && s.height - height <= 8 ? image.crop({ x: 0, y: 0, width, height })
          : image.resize({ width, height })
      return img.toBitmap()
    }
    // Round 93: the stream's video clock turns the picture into bytes only when it really sends it (about 43 paints a second
    // were measured for 30 sent: every one was copied out before).
    if (onLazyFrame) onLazyFrame(bytes, same)
    else onFrame(bytes())
  }
  // Round 148: Chromium paints each video picture twice, 2-5 ms apart (measured here with a video whose every picture carries its
  // number: 2 paints for each of 299 pictures). The second one used to wait out the slot above and reach the stream's clock 20 ms
  // later as a picture of its own; the clock's kept picture (FrameClock.keepOne) then gave way to it, so the next real picture was
  // lost and this copy went out instead: the video on the OBS/vMix feed and the stream stepped 0, 2, 0, 2 pictures in waves (up
  // to 2 in 5 frames). A paint within SAME_MS of the one before is the same moment: it only refreshes the picture just handed over.
  const SAME_MS = 8
  let lastPaint = -1e9
  wc.on('paint', (_e, _dirty, image) => {
    const t = performance.now()
    const same = t - lastPaint < SAME_MS
    lastPaint = t
    if (same && onLazyFrame) {
      if (timer) { pending = image; return } // the waiting paint is this moment's: the newer copy waits instead
      deliver(image, true)
      return
    }
    const wait = slot - (Date.now() - lastAt)
    if (wait <= 1 && !timer) { deliver(image); return }
    pending = image
    if (!timer) timer = setTimeout(() => { timer = null; const p = pending; pending = null; if (p && !win.isDestroyed()) deliver(p) }, Math.max(1, wait))
  })
  // If the hidden page's renderer crashes, load it again: otherwise the stream would keep showing the last picture.
  wc.on('render-process-gone', () => { if (!win.isDestroyed()) void win.loadURL(url) })
  // A page that did not load (the built-in server was not ready yet, for one) is tried again: an error page would be streamed instead.
  wc.on('did-fail-load', (_e, code, _desc, _u, mainFrame) => { if (mainFrame && code !== -3 && !win.isDestroyed()) setTimeout(() => { if (!win.isDestroyed()) void win.loadURL(url) }, 1000) })
  // Round 97: a web page on the live slide is the stream's own copy, drawn in a frame. Its sound would come out of this computer's
  // speakers (the page's own sound goes to the stream through its sound processor, which a page from another site cannot join),
  // so it is kept silent, and no mouse pointer is drawn over it.
  wc.on('did-frame-finish-load', (_e, isMain) => {
    if (isMain || win.isDestroyed()) return
    for (const f of pageFrames(wc)) { f.executeJavaScript(muteScript(true)).catch(() => undefined); f.executeJavaScript(HIDE_CURSOR).catch(() => undefined) }
  })
  void win.loadURL(url)
  return {
    picture: () => Promise.resolve(latest && !latest.isEmpty() ? latest.resize({ width: 480, quality: 'good' }).toJPEG(65) : null),
    // Round 198: the pictures of the cameras this page has (see window.lcCams in web/pages.ts), or '' when it has none to say.
    cameras: () => (win.isDestroyed() ? Promise.resolve('') : wc.executeJavaScript('window.lcCams?window.lcCams():""').then((t) => (typeof t === 'string' ? t : ''), () => '')),
    web: (c) => { if (c.type !== 'mute' && !win.isDestroyed()) void controlWeb([win], c).catch(() => undefined) },
    stop: () => { if (timer) clearTimeout(timer); timer = null; pending = null; latest = null; if (!win.isDestroyed()) win.destroy() },
    refresh: () => { if (!win.isDestroyed()) wc.invalidate() },
    videoClock: (c) => { if (!win.isDestroyed()) void wc.executeJavaScript(clockScript(cleanClock(c))).catch(() => undefined) }
  }
}
