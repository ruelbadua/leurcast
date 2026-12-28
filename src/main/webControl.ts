import type { BrowserWindow, WebContents, WebFrameMain } from 'electron'
import { noteInjectedKeys } from './clickerKeys'
import { holdScript, KEY_INFO, mediaScript, muteScript, type WebControlCommand, type WebControlResult, type WebSnapshot } from '@shared/webControl'

/** Where the live web page sits in a window, in window pixels. */
interface Rect { x: number; y: number; width: number; height: number; /** Round 98: the window's width in the same (page) pixels. */ vw?: number; /** Round 124: the screen's camera covers part of the page. */ cam?: boolean }
// Round 124: also whether the screen's own camera picture (CameraBox, data-shepherd-cam) lies over the page: the mirror copies the
// window as painted, so that camera would be in the stream's picture of the page too. Only a camera drawn OVER the page counts (with
// the slides in a corner of the camera, the camera is behind them).
const FIND = `(() => { const f = document.querySelector('iframe[data-shepherd-web]'); if (!f) return null; const r = f.getBoundingClientRect(); let cam = false; for (const c of document.querySelectorAll('[data-shepherd-cam]')) { const b = c.getBoundingClientRect(); const w = Math.min(b.right, r.right) - Math.max(b.left, r.left), h = Math.min(b.bottom, r.bottom) - Math.max(b.top, r.top); if (w > 2 && h > 2 && w * h > 0.01 * r.width * r.height) { const px = Math.max(b.left, r.left) + w / 2, py = Math.max(b.top, r.top) + h / 2; const l = document.elementsFromPoint(px, py); const ci = l.findIndex((e) => c.contains(e)), fi = l.indexOf(f); if (ci >= 0 && (fi < 0 || ci < fi)) cam = true } } return { x: r.left, y: r.top, width: r.width, height: r.height, vw: innerWidth, cam } })()`

const FOCUS = `(() => { const f = document.querySelector('iframe[data-shepherd-web]'); if (f && document.activeElement !== f) f.focus(); return true })()`

export async function frameRect(wc: WebContents): Promise<Rect | null> {
  try {
    const r = (await wc.executeJavaScript(FIND, true)) as Rect | null
    return r && r.width > 2 && r.height > 2 ? r : null
  } catch { return null }
}

/** The web page frames in a window (and the frames inside them, such as a YouTube player inside a page). */
export const pageFrames = (wc: WebContents): WebFrameMain[] => {
  const all = wc.mainFrame.framesInSubtree.filter((f) => f !== wc.mainFrame && !f.isDestroyed?.())
  if (!aside.size) return all
  // Round 222: not the page that is kept open for Previous: it is not on screen, so no key, sound or look is meant for it.
  const off = new Set(all.filter((f) => f.parent === wc.mainFrame && aside.has(f.name)).flatMap((f) => f.framesInSubtree))
  return all.filter((f) => !off.has(f))
}

/** Round 222: the names of the web pages the audience screens keep open out of sight (see renderer keptWeb.tsx). */
const aside = new Set<string>()
/** Its videos and sounds stop while it is out of sight, and those that played go on when it is back. */
export async function webAside(wc: WebContents, name: string, on: boolean): Promise<void> {
  if (on) { aside.add(name); if (aside.size > 20) aside.delete([...aside][0]) } else aside.delete(name)
  const top = wc.mainFrame.frames.find((f) => f.name === name)
  for (const f of top?.framesInSubtree ?? []) await f.executeJavaScript(holdScript(on)).catch(() => undefined)
}

/**
 * Real (trusted) clicks, scrolling and keys go through Chromium's own input protocol, which works while the audience window is not
 * the focused window: the operator keeps the keyboard, and the page reacts as if someone used a mouse and keyboard on that screen.
 */
async function cdp(wc: WebContents, method: string, params: Record<string, unknown>): Promise<void> {
  if (!wc.debugger.isAttached()) wc.debugger.attach('1.3')
  await wc.debugger.sendCommand(method, params)
}

/**
 * Round 223: waits until the web page itself knows that it has the keyboard. Its own process hears of a focus change a moment after the
 * browser, and a key that came in between was lost: the first Next on a second web presentation did nothing, now and then, once the
 * one before it was kept open (Round 222). The page's answer comes after that news. A busy page is not waited for long.
 */
export async function pageHasKeys(wc: Pick<WebContents, 'focusedFrame' | 'mainFrame' | 'isFocused'>, limitMs = 250): Promise<void> {
  const until = Date.now() + limitMs
  const rest = (ms: number): Promise<null> => new Promise((r) => setTimeout(() => r(null), Math.max(0, ms)))
  while (Date.now() < until) {
    const f = wc.focusedFrame
    if (f && f !== wc.mainFrame) {
      const has = await Promise.race([f.executeJavaScript('document.hasFocus()').catch(() => null), rest(until - Date.now())])
      if (has === true || (typeof has === 'boolean' && !wc.isFocused())) return // in a window without the focus no page says yes
    }
    await rest(5)
  }
}

async function inputOn(win: BrowserWindow, c: WebControlCommand): Promise<boolean> {
  const wc = win.webContents
  if (c.type === 'click' || c.type === 'wheel') {
    const r = await frameRect(wc)
    if (!r) return false
    const x = Math.round(r.x + c.x * r.width), y = Math.round(r.y + c.y * r.height)
    if (c.type === 'wheel') await cdp(wc, 'Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: c.dy })
    else {
      await cdp(wc, 'Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
      await cdp(wc, 'Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 })
      await cdp(wc, 'Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 })
    }
    // Then the (invisible) pointer leaves the page, so players such as Canva, Google Slides and YouTube hide their hover bars and
    // tooltips at once instead of showing them to the congregation.
    if (!c.keepHover) await cdp(wc, 'Input.dispatchMouseEvent', { type: 'mouseMoved', x: -1, y: -1 })
    return true
  }
  if (c.type === 'key') {
    if (!(await frameRect(wc))) return false
    // Round 86: keys go to the focused page, and nothing has focused the web page until someone clicks in it, so a first Next
    // (from the phone, or under Live) was lost. Focus moves into the page first; this does not bring the window forward.
    await wc.executeJavaScript(FOCUS, true).catch(() => undefined)
    await pageHasKeys(wc)
    noteInjectedKeys(wc) // Round 129: these keys are LeurCast's own, not a clicker's (see clickerKeys.ts)
    const k = KEY_INFO[c.key]
    const base = { key: k.key, code: k.code, windowsVirtualKeyCode: k.vk, nativeVirtualKeyCode: k.vk }
    await cdp(wc, 'Input.dispatchKeyEvent', { type: k.text ? 'keyDown' : 'rawKeyDown', ...base, ...(k.text ? { text: k.text, unmodifiedText: k.text } : {}) })
    await cdp(wc, 'Input.dispatchKeyEvent', { type: 'keyUp', ...base })
    return true
  }
  const frames = pageFrames(wc)
  if (!frames.length) return false
  for (const f of frames) {
    try {
      if (c.type === 'reload') { if (f.parent === wc.mainFrame) f.reload() }
      else if (c.type === 'back' || c.type === 'forward') { if (f.parent === wc.mainFrame) await f.executeJavaScript(`history.${c.type}()`) }
      else if (c.type === 'mute') await f.executeJavaScript(muteScript(c.muted))
      else if (c.type === 'media') await f.executeJavaScript(mediaScript(c.action))
    } catch { /* a frame that is gone or still loading */ }
  }
  return true
}

/**
 * Round 86: whether the live web page's sound is off. The operator and the phone remote both control the same page, so the answer is
 * kept here, for the page it was given for (a new page starts with sound on, and so does a reloaded one, whose frames lose the mute),
 * and every change is announced, so the operator's button and the phone's show the same thing.
 */
export class WebMute {
  private state: { url: string; on: boolean } | null = null
  private listeners = new Set<(muted: boolean) => void>()
  mutedFor(url: string | null): boolean { return !!url && this.state?.url === url && this.state.on }
  /** Called after a control reached the page. */
  note(c: WebControlCommand, url: string | null): void {
    if (!url || (c.type !== 'mute' && c.type !== 'reload')) return
    const on = c.type === 'mute' ? c.muted : false
    const was = this.mutedFor(url)
    this.state = { url, on }
    if (was !== on) for (const l of this.listeners) l(on)
  }
  onChange(l: (muted: boolean) => void): () => void { this.listeners.add(l); return () => this.listeners.delete(l) }
}
export const webMute = new WebMute()

/** Sends one control to the live web page on every audience screen that shows it. */
export async function controlWeb(wins: BrowserWindow[], c: WebControlCommand): Promise<WebControlResult> {
  if (!wins.length) return { ok: false, message: 'Open the audience screen first: the controls act on the page the audience sees.' }
  let any = false
  for (const w of wins) { try { if (await inputOn(w, c)) any = true } catch { /* that window could not take it */ } }
  return any ? { ok: true } : { ok: false, message: 'No web page is live right now. Put a web content slide live first.' }
}

/** Round 97: also given every control of the live web page (the stream's own copy of it). */
export const webMirrors = new Set<(c: WebControlCommand) => void>()

/** Round 86: one control from the operator window or a phone; the sound state is kept for both (see WebMute). */
export async function controlLiveWeb(wins: BrowserWindow[], c: WebControlCommand, url: string | null): Promise<WebControlResult> {
  // Round 97: the stream draws its own copy of the live page; it gets the same control, so it shows the same slide.
  for (const m of webMirrors) { try { m(c) } catch { /* the stream is not drawing */ } }
  const r = await controlWeb(wins, c)
  if (r.ok) webMute.note(c, url)
  return r
}

/** A picture of the live web page as the audience sees it, for the operator's control panel. */
export async function snapshotWeb(wins: BrowserWindow[], maxWidth = 960): Promise<WebSnapshot | null> {
  for (const w of wins) {
    const r = await frameRect(w.webContents)
    if (!r) continue
    try {
      const img = await w.webContents.capturePage({ x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) })
      if (img.isEmpty()) continue
      const s = img.getSize()
      const small = s.width > maxWidth ? img.resize({ width: maxWidth }) : img
      return { image: `data:image/jpeg;base64,${small.toJPEG(72).toString('base64')}`, width: s.width, height: s.height }
    } catch { /* try the next screen */ }
  }
  return null
}

/** Never a mouse pointer on the audience screens, even over a web page that asks for one (or if the mouse wanders onto that screen). */
export const HIDE_CURSOR = `(() => { if (document.getElementById('shepherd-no-cursor')) return; const s = document.createElement('style'); s.id = 'shepherd-no-cursor'; s.textContent = '*, *::before, *::after { cursor: none !important; }'; (document.head || document.documentElement).appendChild(s) })()`
export function hideCursorInFrames(win: BrowserWindow): void {
  win.webContents.on('did-frame-finish-load', () => {
    for (const f of pageFrames(win.webContents)) f.executeJavaScript(HIDE_CURSOR).catch(() => undefined)
  })
}

let operatorMuted = true

/**
 * Web pages in the operator's own previews are silent unless the operator turns the sound on for the slide preview (to check a
 * video before it goes live). Pages that load later follow the same choice.
 */
export function muteOperatorFrames(win: BrowserWindow): void {
  win.webContents.on('did-frame-finish-load', (_e, isMain) => {
    if (isMain) return
    for (const f of pageFrames(win.webContents)) f.executeJavaScript(muteScript(operatorMuted)).catch(() => undefined)
  })
}

export async function setOperatorWebSound(win: BrowserWindow | null, on: boolean): Promise<void> {
  operatorMuted = !on
  if (!win || win.isDestroyed()) return
  for (const f of pageFrames(win.webContents)) await f.executeJavaScript(muteScript(operatorMuted)).catch(() => undefined)
}

/**
 * Round 86: the picture for phones' control pads. Several phones may ask at once; one capture of the audience window serves every
 * request within a quarter of a second, so phones never add captures beyond about four a second.
 */
let phonePic: { at: number; jpg: Promise<Buffer | null> } | null = null
export function phoneWebPicture(snap: () => Promise<WebSnapshot | null>, now = Date.now()): Promise<Buffer | null> {
  if (phonePic && now - phonePic.at < 250) return phonePic.jpg
  const jpg = snap().then((s) => (s ? Buffer.from(s.image.slice(s.image.indexOf(',') + 1), 'base64') : null), () => null)
  phonePic = { at: now, jpg }
  return jpg
}
