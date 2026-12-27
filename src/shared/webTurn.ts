/**
 * Round 196: whether a slide-show web page (see isWebPresentationUrl) turned after Next / Previous, or is at its last (first) page, so
 * LeurCast can go on to its own next slide. The page is another company's, so nothing it says is taken for granted: its picture on
 * the audience screen, what stands on it, and its own page counter are read before and after the key. These are the pure parts; the
 * main process (webTurn.ts there) takes the pictures.
 */

/** What stands on the page: `sig` its address, visible words and pictures; `at` its own counter ("3 / 10"); `loading` a visible picture still loads. */
export interface PageLook { sig: string; at: { n: number; of: number } | null; loading: boolean }
/** The picture of the page after the key: the same, another one that then stood still, or one that keeps moving (a video, an animation). */
export type PictureChange = 'same' | 'changed' | 'moving'
/** 'turned': the page has it. 'end': nothing further on the page. 'maybe': it looks like the end; said to the operator, and one more press goes on. */
export type TurnResult = 'turned' | 'end' | 'maybe'

/** What is known of the page since its slide went live. */
export interface TurnMemory {
  turned: boolean // it has turned before, so it is loaded and listens to the keys
  counter: boolean // its counter has moved with a turn, so it can be believed
  sigMoves: boolean // what stands on it has changed with a turn
  doubt: { dir: 1 | -1; times: number; at: number } | null
}
export const freshTurnMemory = (): TurnMemory => ({ turned: false, counter: false, sigMoves: false, doubt: null })
/** A press this long after the last doubtful one starts over. */
export const DOUBT_MS = 20_000
/** In this time after going live the page may still be loading or fading in, so a change proves nothing. */
export const SETTLE_MS = 3000

const counterAtEnd = (at: { n: number; of: number }, dir: 1 | -1): boolean => (dir === 1 ? at.n >= at.of : at.n <= 1)

export function judgeTurn(o: { before: PageLook; after: PageLook; picture: PictureChange; dir: 1 | -1; liveMs: number; now: number }, was: TurnMemory): { result: TurnResult; memory: TurnMemory } {
  const { before, after, picture, dir } = o
  const m = { ...was }
  const sigNew = before.sig !== after.sig
  const settled = o.liveMs >= SETTLE_MS
  const turned = (): { result: TurnResult; memory: TurnMemory } => ({ result: 'turned', memory: { ...m, doubt: null } })
  const end = (): { result: TurnResult; memory: TurnMemory } => ({ result: 'end', memory: { ...m, doubt: null } })
  const doubt = (need: number): { result: TurnResult; memory: TurnMemory } => {
    const d = was.doubt && was.doubt.dir === dir && o.now - was.doubt.at < DOUBT_MS ? was.doubt.times + 1 : 1
    return d >= need ? end() : { result: 'maybe', memory: { ...m, doubt: { dir, times: d, at: o.now } } }
  }
  const step = before.at && after.at && before.at.of === after.at.of ? after.at.n - before.at.n : null
  if (step === dir) { m.counter = true; if (settled) { m.turned = true; if (sigNew) m.sigMoves = true } return turned() }
  if (was.counter && before.at) {
    // Its own counter has proved right: before the last page it never ends here, however slowly the next one comes.
    if (!counterAtEnd(before.at, dir)) return turned()
    if (step !== null && step !== 0) return end() // it started over
    if (picture === 'changed' || sigNew) return turned() // an animation of the last page
    return end()
  }
  if (after.loading) return turned()
  if (picture === 'same') {
    if (sigNew) return turned() // two pages that look the same
    return !settled ? turned() : was.turned ? end() : doubt(2)
  }
  if (picture === 'changed' || sigNew) { if (settled) { m.turned = true; if (sigNew) m.sigMoves = true } return turned() }
  // It moves all the time and nothing on it changed: the last page with a video or a loop, or an animation this cannot see.
  return settled ? doubt(was.sigMoves ? 2 : 3) : turned()
}

/** Runs in each frame of the page: what stands on it now (at most a few thousand objects are looked at). */
export const LOOK_SCRIPT = `(() => {
  const W = innerWidth, H = innerHeight, out = [], at = []
  let left = 6000, loading = false
  const seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && r.right > 1 && r.bottom > 1 && r.left < W - 1 && r.top < H - 1 && (!e.checkVisibility || e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) }
  const count = (t) => { const m = /^(?:page|slide)?\\s*(\\d{1,3})\\s*(?:\\/|of)\\s*(\\d{1,3})$/i.exec((t || '').trim()); if (m && +m[1] >= 1 && +m[1] <= +m[2]) at.push({ n: +m[1], of: +m[2] }) }
  const walk = (root) => {
    const w = document.createTreeWalker(root, 5)
    for (let n = w.nextNode(); n && left > 0; n = w.nextNode()) {
      left--
      if (n.nodeType === 3) { const t = n.nodeValue.trim(), p = n.parentElement; if (t && p && !/^(SCRIPT|STYLE|NOSCRIPT)$/.test(p.tagName) && seen(p)) out.push(t.slice(0, 200)); continue }
      if (n.shadowRoot) walk(n.shadowRoot)
      count(n.getAttribute('aria-label'))
      if (n.childElementCount < 6 && (n.textContent || '').length < 16) count(n.textContent)
      if (/^(IMG|VIDEO|IMAGE)$/i.test(n.tagName) && seen(n)) { out.push(String(n.currentSrc || n.src || n.getAttribute('href') || '').slice(-120)); if (n.tagName === 'IMG' && !n.complete) loading = true }
    }
  }
  try { if (document.body) walk(document.body) } catch { /* a page that will not be read */ }
  return { sig: location.href + '|' + out.join('|').slice(0, 20000), at: at.slice(0, 40), loading: loading || document.readyState === 'loading' }
})()`

export interface FrameLook { sig: string; at: { n: number; of: number }[]; loading: boolean }
export function isFrameLook(x: unknown): x is FrameLook {
  const o = x as FrameLook | null
  return typeof o === 'object' && o !== null && typeof o.sig === 'string' && typeof o.loading === 'boolean' && Array.isArray(o.at) && o.at.every((a) => Number.isInteger(a?.n) && Number.isInteger(a?.of))
}
/** The frames together. The counter counts only when the page shows one, not several different ones. */
export function pageLook(frames: FrameLook[]): PageLook {
  const all = frames.flatMap((f) => f.at), one = all.length > 0 && all.every((a) => a.n === all[0].n && a.of === all[0].of)
  // The counter's own number is left out of the words (it may come and go with the page's toolbar).
  const sig = frames.map((f) => f.sig.split('|').filter((t) => !/^(?:page|slide)?\s*\d{1,3}\s*(?:\/|of)\s*\d{1,3}$/i.test(t)).join('|')).join('||')
  return { sig, at: one ? all[0] : null, loading: frames.some((f) => f.loading) }
}

/** Whether two small pictures of the page (4 bytes a pixel) differ in more than a stray pixel. */
export function pictureDiffers(a: Uint8Array | null, b: Uint8Array | null): boolean {
  if (!a || !b || a.length !== b.length) return a !== b
  let n = 0
  for (let i = 0; i < a.length; i += 4) {
    if (Math.abs(a[i] - b[i]) > 10 || Math.abs(a[i + 1] - b[i + 1]) > 10 || Math.abs(a[i + 2] - b[i + 2]) > 10) { if (++n > 3) return true }
  }
  return false
}
