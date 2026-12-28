import type { Slide } from './types'

/**
 * Round 129: one way to move the live presentation, whatever the operator is looking at, from the keyboard, a wireless clicker,
 * the phone remote, the Control API or MIDI. These are the pure parts (tested in tests/round129.test.ts); the operator's store uses them.
 */

/**
 * Web pages that are slide shows turned with the arrow keys (Canva, Google Slides, PowerPoint Online, Figma slides and prototypes,
 * Pitch, Prezi, Gamma, Slides.com…). On these, Next / Previous turn the page's own slides. Any other page (a YouTube video, where the
 * arrow keys seek, a website) is left alone: Next goes on to the next slide in LeurCast as before.
 */
export function isWebPresentationUrl(raw: string): boolean {
  let u: URL
  try { u = new URL(raw) } catch { return false }
  if (u.protocol !== 'https:') return false
  const host = u.hostname.toLowerCase().replace(/^www\./, '')
  const path = u.pathname.toLowerCase()
  const is = (h: string): boolean => host === h || host.endsWith(`.${h}`)
  if (is('canva.com')) return /^\/design\//.test(path)
  if (host === 'docs.google.com') return /^\/presentation\//.test(path)
  if (is('figma.com')) {
    if (/^\/(slides|proto|deck)\//.test(path)) return true
    const inner = u.searchParams.get('url') // the embed player: figma.com/embed?url=…
    return !!inner && /figma\.com\/(slides|proto|deck)\//i.test(inner)
  }
  if (host === 'express.adobe.com') return /^\/page\//.test(path)
  if (is('pitch.com') || is('prezi.com') || is('slides.com') || is('gamma.app') || is('beautiful.ai') || is('speakerdeck.com') || is('slideshare.net') || is('pres.app')) return true
  // PowerPoint for the web and Sway (shared or embedded decks).
  if (host === 'onedrive.live.com' || host === '1drv.ms') return /embed|redir|view|edit/.test(path) || u.searchParams.has('resid') || u.searchParams.has('cid')
  if (host === 'view.officeapps.live.com' || host === 'powerpoint.office.com' || host === 'powerpoint.cloud.microsoft' || host === 'sway.office.com' || host === 'sway.cloud.microsoft') return true
  if (host.endsWith('.sharepoint.com')) return /\.pptx?\b|powerpoint|\/:p:\//.test(path + u.search.toLowerCase())
  return false
}

/** The address of the slide-show web page on a slide, or null when it has none (see isWebPresentationUrl). */
export function webPresentationOf(slide: Pick<Slide, 'elements'> | null | undefined): string | null {
  for (const e of slide?.elements ?? []) if (e.kind === 'web' && isWebPresentationUrl(e.text)) return e.text
  return null
}

/** The slide `dir` steps from the slide with id `currentId` in `list` (stopping at either end), or null when it is not in the list or cannot move. */
export function stepInList<T extends { id: string }>(list: T[], currentId: string, dir: 1 | -1): T | null {
  const i = list.findIndex((x) => x.id === currentId)
  if (i < 0) return null
  const n = i + dir
  return n >= 0 && n < list.length ? list[n] : null
}

export type ClickerMove = 'next' | 'previous'

/**
 * The keys a wireless presenter (clicker) sends for its Next and Previous buttons: Page Down / Page Up on almost every model
 * (Logitech, Kensington, Targus…), the arrow keys on some. Only plain presses; a key with Ctrl, Alt or the Windows/Command key is
 * someone's shortcut. Used by the main process for keys that land in an embedded web page instead of LeurCast's own page.
 */
export function clickerMove(input: { type?: string; key: string; control?: boolean; alt?: boolean; meta?: boolean; shift?: boolean }): ClickerMove | null {
  if (input.type && input.type !== 'keyDown' && input.type !== 'rawKeyDown') return null
  if (input.control || input.alt || input.meta || input.shift) return null
  switch (input.key) {
    case 'PageDown': case 'ArrowRight': return 'next'
    case 'PageUp': case 'ArrowLeft': return 'previous'
    default: return null
  }
}

/**
 * Round 130: what has the keyboard focus, as far as clicker keys care.
 * - multiline: a text area or editable text (Page Up / Page Down scroll it, the arrows move the cursor);
 * - text: a one-line box (search, title, number…); `empty` when nothing is typed in it;
 * - arrows: a control that uses the arrow keys itself (slider, drop-down list, tabs, menu items, radio buttons, lists, grids);
 * - capture: the shortcut editor is waiting for a key to record;
 * - other: anything else (the page, a button, a dialog's background, a link…).
 */
export type KeyFocus = { kind: 'multiline' | 'text' | 'arrows' | 'capture' | 'other'; empty?: boolean }

const CLICKER_KEYS = new Set(['PageDown', 'PageUp', 'ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'])
/** Round 212: whether a key bound to Next / Previous that no clicker sends (Space, a letter) moves the slides from this focus. */
export const plainStep = (key: string, focus: KeyFocus): boolean => !CLICKER_KEYS.has(key) && focus.kind === 'other'

/**
 * Round 130: whether a clicker key (Page Down / Page Up, and the Right / Left arrows) moves the live presentation, wherever the
 * focus is and whatever menu, pop-up or dialog is open. The safeguards keep typing and the app's own controls working:
 * - a key with Ctrl, Alt or the Windows/Command key is never a clicker (it is somebody's shortcut);
 * - Page Down / Page Up move the slides everywhere except in text being written over several lines (a song's lyrics, notes);
 * - the arrows move the slides except where they already do something: moving the cursor in a box that has text in it, or a
 *   slider, drop-down, tab row, menu or list. In an empty search box they move the slides (there is no cursor to move);
 * - a held-down arrow in a text box never moves the slides (that is someone moving the cursor);
 * - nothing happens while the shortcut editor is recording a key.
 * `move` is what the key is bound to (Next slide / Previous slide, from the customisable shortcuts), or null.
 */
export function clickerAction(e: { key: string; ctrl?: boolean; alt?: boolean; meta?: boolean; repeat?: boolean }, move: ClickerMove | null, focus: KeyFocus): ClickerMove | null {
  if (!move || e.ctrl || e.alt || e.meta) return null
  const page = e.key === 'PageDown' || e.key === 'PageUp'
  const arrow = e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'ArrowDown' || e.key === 'ArrowUp'
  if (!page && !arrow) return null
  switch (focus.kind) {
    case 'capture': case 'multiline': return null
    case 'arrows': return page ? move : null
    case 'text': return page || (focus.empty && !e.repeat) ? move : null
    default: return move
  }
}
