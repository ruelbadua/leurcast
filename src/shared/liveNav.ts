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
