import { createContext, useContext, useLayoutEffect, useRef } from 'react'
import { embedUrl, webLabel } from '@shared/web'

/**
 * Round 222: Previous into a web presentation shows the page of it that was left, not its first one.
 * A web page forgets its place when it is loaded again, and most sites have no address for "page 7". So the audience window does not
 * throw the page away when the next slide comes: it puts the frame aside (out of sight, its videos paused, still open) and brings the
 * same one back when the operator goes back to that slide. Only the last web presentation is kept, for a quarter of an hour, and
 * none once live has ended, so the memory it costs is that of one page. Sent live in any other way, the presentation starts afresh.
 */
export interface KeepWeb {
  /** The slide that is live. */
  slide: string
  /** The operator went back to it (LiveState.back). */
  back: boolean
}
/** Given in the audience windows only: everywhere else a web page is loaded and thrown away as before. */
export const KeepWebContext = createContext<KeepWeb | null>(null)

export const KEEP_MS = 15 * 60_000
interface Kept { key: string; frame: HTMLIFrameElement; timer: ReturnType<typeof setTimeout> }
let kept: Kept | null = null
/** Web presentations on the slide now, and on the one still fading out. */
const shown = new Map<string, HTMLIFrameElement>()
let count = 0

const canMove = (): boolean => typeof (Element.prototype as { moveBefore?: unknown }).moveBefore === 'function'
/** Moves the frame without loading it again (Chromium keeps what is in it). False when it cannot. */
function move(f: HTMLIFrameElement, to: HTMLElement): boolean {
  try { (to as HTMLElement & { moveBefore(n: Node, before: Node | null): void }).moveBefore(f, null); return true } catch { return false }
}
const tell = (f: HTMLIFrameElement, aside: boolean): void => { try { window.api.web.aside(f.name, aside) } catch { /* an older window */ } }

/** The place out of sight. A frame there is not drawn, takes no clicks or keys, and keeps its size, so the page does not lay itself out again. */
function shelf(): HTMLElement {
  let el = document.getElementById('leurcast-web-aside')
  if (!el) {
    el = document.createElement('div')
    el.id = 'leurcast-web-aside'
    el.inert = true
    el.setAttribute('aria-hidden', 'true')
    el.style.cssText = 'position:fixed;left:100vw;top:0;visibility:hidden;pointer-events:none;contain:strict'
    document.body.appendChild(el)
  }
  return el
}

/** Lets go of the page put aside. */
export function dropKeptWeb(): void {
  if (!kept) return
  clearTimeout(kept.timer)
  tell(kept.frame, false)
  kept.frame.remove()
  kept = null
}

/** The keys belong to the screen again. Taking the focus from a frame (blur) is not enough: Chromium still sends the next key to it. */
function screenHasKeys(): void {
  const el = document.createElement('div')
  el.tabIndex = -1
  el.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;outline:none'
  document.body.appendChild(el)
  el.focus({ preventScroll: true })
  el.remove()
}

function putAside(key: string, f: HTMLIFrameElement): void {
  if (!f.isConnected || !canMove()) return
  const w = f.offsetWidth, h = f.offsetHeight
  if (w < 2 || h < 2) return
  dropKeptWeb()
  const s = shelf()
  s.style.width = `${w}px`; s.style.height = `${h}px`
  if (document.activeElement === f) screenHasKeys()
  f.removeAttribute('data-shepherd-web') // it is not the live page any more
  if (!move(f, s)) return
  kept = { key, frame: f, timer: setTimeout(dropKeptWeb, KEEP_MS) }
  tell(f, true)
}

function takeBack(key: string, to: HTMLElement): HTMLIFrameElement | null {
  const old = shown.get(key)
  if (old?.isConnected && canMove() && move(old, to)) { tell(old, false); return old } // gone back before it had faded out
  if (kept?.key !== key) return null
  const { frame, timer } = kept
  if (!move(frame, to)) return null
  clearTimeout(timer)
  kept = null
  frame.setAttribute('data-shepherd-web', '')
  tell(frame, false)
  return frame
}

function load(url: string): HTMLIFrameElement {
  const f = document.createElement('iframe')
  f.name = `leurcast-web-${Date.now().toString(36)}-${++count}` // LeurCast knows the frame by its name when it is put aside
  f.setAttribute('data-shepherd-web', '')
  f.title = webLabel(url)
  f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-presentation')
  f.referrerPolicy = 'strict-origin-when-cross-origin'
  f.allow = 'autoplay; fullscreen; encrypted-media; picture-in-picture'
  f.allowFullscreen = true
  f.style.cssText = 'display:block;width:100%;height:100%;border:0;background:#fff'
  f.src = embedUrl(url)
  return f
}

/** The frame of a web presentation in an audience window. */
export function KeptWebFrame({ url, id }: { url: string; id: string }) {
  const host = useRef<HTMLDivElement>(null)
  const keep = useContext(KeepWebContext)
  const at = useRef(keep) // the slide it belongs to: the one that was live when it came
  const own = useRef<HTMLIFrameElement | null>(null)
  useLayoutEffect(() => {
    const el = host.current
    if (!el) return
    const key = `${at.current?.slide ?? ''}|${id}|${url}`
    // `own`: React's development mode takes every part out and puts it back once, as a check.
    let f = at.current?.back || own.current ? takeBack(key, el) : null
    if (!f) { if (kept?.key === key) dropKeptWeb(); f = load(url); el.appendChild(f) } // from the start: the old one is of no use now
    own.current = f
    shown.set(key, f)
    const mine = f
    return () => {
      if (!el.contains(mine)) return // it is on the slide again already
      shown.delete(key)
      if (navigator.onLine) putAside(key, mine) // without a connection the page is loaded again when that is back
      if (el.contains(mine)) mine.remove()
    }
  }, [url, id])
  return <div ref={host} style={{ width: '100%', height: '100%', background: '#fff' }} />
}
