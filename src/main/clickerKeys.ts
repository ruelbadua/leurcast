import type { BrowserWindow, WebContents } from 'electron'
import { clickerMove, type ClickerMove } from '@shared/liveNav'

/**
 * Round 129: a wireless clicker works wherever the keyboard focus is. Its Page Down / Page Up (or arrow) keys normally reach LeurCast's
 * own page, which moves the live presentation. But when the focus is inside an embedded web page (the operator clicked into the web
 * preview, or the audience screen focused its live Canva page so it can be controlled), the key went to that page instead: the
 * operator's own copy of Canva moved, or nothing happened, and the audience never changed. Such keys are taken here, before the page
 * gets them, and handled as Next / Previous: the live presentation moves (and a live web slide show turns its slides on every screen).
 */

/** Keys LeurCast itself sends into a web page (webControl) are not a clicker: for a moment after sending, keys are left alone. */
const injected = new Map<number, number>()
const QUIET_MS = 400
export function noteInjectedKeys(wc: WebContents, now = Date.now()): void { injected.set(wc.id, now + QUIET_MS) }
export function injectedRecently(id: number, now = Date.now()): boolean { const t = injected.get(id); return t !== undefined && now < t }

/** Whether a key in this window should be handled as the clicker's Next / Previous (and kept from the page). */
export function clickerKeyFor(
  input: { type?: string; key: string; control?: boolean; alt?: boolean; meta?: boolean; shift?: boolean; isAutoRepeat?: boolean },
  focusInEmbeddedPage: boolean,
  injectedNow: boolean
): ClickerMove | null {
  if (!focusInEmbeddedPage || injectedNow || input.isAutoRepeat) return null
  return clickerMove(input)
}

export function catchClickerKeys(win: BrowserWindow, move: (m: ClickerMove) => void): void {
  const wc = win.webContents
  wc.on('before-input-event', (e, input) => {
    let inPage = false
    try { const f = wc.focusedFrame; inPage = !!f && f !== wc.mainFrame } catch { inPage = false }
    const m = clickerKeyFor(input, inPage, injectedRecently(wc.id))
    if (!m) return
    e.preventDefault()
    move(m)
  })
}
