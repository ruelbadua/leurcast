import { BrowserWindow, screen } from 'electron'
import { join } from 'node:path'
import type { CaptureHandle } from './streamController'

/**
 * Draws the output page in a hidden window and hands every painted frame (raw BGRA) to the encoder.
 * The page is the same one OBS and vMix use, so the stream always matches what those would show.
 */
export function startOffscreenCapture(url: string, width: number, height: number, fps: number, onFrame: (frame: Uint8Array) => void, onAudio?: (samples: Float32Array) => void): CaptureHandle {
  // The hidden window paints at the display's scale (125% or 150% on many Windows laptops), and turning a bigger picture into the
  // stream's size on every frame used a whole processor core (measured: 97% of CueDeck's main process at 150%, 21% at 100%).
  // So the window is made smaller by the scale: it then paints exactly width x height, and no frame needs resizing.
  const sf = (() => { try { return screen.getPrimaryDisplay().scaleFactor || 1 } catch { return 1 } })()
  const win = new BrowserWindow({
    show: false, width: Math.ceil(width / sf), height: Math.ceil(height / sf), useContentSize: true, frame: false, transparent: false, backgroundColor: '#000000',
    webPreferences: {
      offscreen: true, sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false, webSecurity: true,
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
  const deliver = (image: Electron.NativeImage) => {
    lastAt = Date.now()
    // A high-density display can paint more pixels than asked for; the encoder needs exactly width x height.
    const s = image.getSize()
    // Rounding at an uneven scale leaves a pixel or two over (1281 for 1280 at 150%): those are cut off, which is a plain copy.
    // Only a really different size (the display changed while streaming) is scaled.
    const img = s.width === width && s.height === height ? image
      : s.width >= width && s.height >= height && s.width - width <= 8 && s.height - height <= 8 ? image.crop({ x: 0, y: 0, width, height })
        : image.resize({ width, height })
    onFrame(img.toBitmap())
  }
  wc.on('paint', (_e, _dirty, image) => {
    const wait = slot - (Date.now() - lastAt)
    if (wait <= 1 && !timer) { deliver(image); return }
    pending = image
    if (!timer) timer = setTimeout(() => { timer = null; const p = pending; pending = null; if (p && !win.isDestroyed()) deliver(p) }, Math.max(1, wait))
  })
  // If the hidden page's renderer crashes, load it again: otherwise the stream would keep showing the last picture.
  wc.on('render-process-gone', () => { if (!win.isDestroyed()) void win.loadURL(url) })
  // A page that did not load (the built-in server was not ready yet, for one) is tried again: an error page would be streamed instead.
  wc.on('did-fail-load', (_e, code, _desc, _u, mainFrame) => { if (mainFrame && code !== -3 && !win.isDestroyed()) setTimeout(() => { if (!win.isDestroyed()) void win.loadURL(url) }, 1000) })
  void win.loadURL(url)
  return {
    stop: () => { if (timer) clearTimeout(timer); timer = null; pending = null; if (!win.isDestroyed()) win.destroy() },
    refresh: () => { if (!win.isDestroyed()) wc.invalidate() }
  }
}
