import type { BrowserWindow } from 'electron'
import { freshTurnMemory, isFrameLook, judgeTurn, LOOK_SCRIPT, pageLook, pictureDiffers, type FrameLook, type PageLook, type PictureChange, type TurnMemory, type TurnResult } from '@shared/webTurn'
import { frameRect, pageFrames } from './webControl'

const within = <T>(p: Promise<T>, ms: number, other: T): Promise<T> => new Promise((r) => { const t = setTimeout(() => r(other), ms); p.then((v) => { clearTimeout(t); r(v) }, () => { clearTimeout(t); r(other) }) })
const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

async function look(w: BrowserWindow): Promise<PageLook> {
  const all = await Promise.all(pageFrames(w.webContents).slice(0, 12).map((f) => within<unknown>(f.executeJavaScript(LOOK_SCRIPT), 400, null)))
  return pageLook(all.filter((x): x is FrameLook => isFrameLook(x)))
}
/** A small picture of the page's box as the audience sees it. */
async function picture(w: BrowserWindow): Promise<Uint8Array | null> {
  const r = await frameRect(w.webContents)
  if (!r) return null
  try {
    const img = await w.webContents.capturePage({ x: Math.max(0, Math.floor(r.x)), y: Math.max(0, Math.floor(r.y)), width: Math.floor(r.width), height: Math.floor(r.height) })
    return img.isEmpty() ? null : img.resize({ width: 480, quality: 'good' }).toBitmap()
  } catch { return null }
}

/** How long the page has to answer a key before it counts as not turned; and with a counter that says it is the last page. */
export const TURN_MS = 1000
const SURE_MS = 450
const EVERY_MS = 110
const STILL = 3

/** Round 196: turns the live slide-show page and tells whether it did, or has nothing further (see @shared/webTurn). */
export class WebTurner {
  private memory: TurnMemory = freshTurnMemory()
  private since = Date.now()
  private run = 0
  private seen: BrowserWindow | null = null

  constructor(private windows: () => BrowserWindow[], private press: (dir: 1 | -1) => Promise<{ ok: boolean; message?: string }>, private see: { look: typeof look; picture: typeof picture } = { look, picture }) {}

  /** Another slide is live, or the page was reloaded: nothing is known of it. */
  reset(now = Date.now()): void { this.run++; this.page++; this.waiting = null; this.memory = freshTurnMemory(); this.since = now }

  /**
   * Round 223: the last press that nothing is known of yet, with the page as it was before it. A quick next press ends the watching, but
   * the page it finds still tells whether the press before it turned: without this, someone who goes through the pages quickly reached
   * the last one with nothing learned, and had to press Next once more.
   */
  private waiting: { look: PageLook; dir: 1 | -1 } | null = null
  private page = 0
  private learn(now: PageLook, dir: 1 | -1): void {
    const w = this.waiting
    // Only what stands on the page, or its counter, is proof: a picture may move by itself.
    if (w && (w.look.sig !== now.sig || (w.look.at && now.at && w.look.at.n !== now.at.n))) { this.judge(w.look, now, 'changed', w.dir); this.waiting = null }
    if (this.waiting?.dir !== dir) this.waiting = { look: now, dir }
  }

  /** Round 222: the page was put aside, or is on screen again just as it was left: what was learned of it still holds. */
  private left = new Map<string, TurnMemory>()
  leave(slide: string): void {
    if (!this.memory.turned && !this.memory.counter) return
    this.left.delete(slide)
    this.left.set(slide, { ...this.memory, doubt: null })
    if (this.left.size > 4) this.left.delete([...this.left.keys()][0])
  }
  /** `settled`: the page has long been loaded, so a press that changes nothing says something at once. */
  resume(slide: string): void { this.since = 0; const m = this.left.get(slide); if (m) this.memory = m }

  async turn(dir: 1 | -1): Promise<{ result: TurnResult; message?: string }> {
    const page = this.page, run = ++this.run // a press while the last one is still watched takes its place: it was a quick press, the page has it
    const w = this.windows()[0]
    if (this.seen && w !== this.seen) { this.memory = freshTurnMemory(); this.since = Date.now(); this.waiting = null } // the audience screen was opened again: the page is a new one
    this.seen = w ?? null
    const [before, was] = w ? await Promise.all([this.see.look(w), this.see.picture(w)]) : [null, null]
    if (before && page === this.page) this.learn(before, dir)
    const r = await this.press(dir)
    if (run !== this.run) return { result: 'turned' }
    // No page to turn (the audience screen is closed, or the page did not come up): said once, then the next press goes on.
    if (!r.ok || !w || !before || !was) {
      const blank: PageLook = { sig: '', at: null, loading: false }
      return { ...this.judge(blank, blank, 'same', dir, { ...this.memory, turned: false, counter: false }, r.ok ? undefined : Infinity), message: r.message }
    }
    const from = Date.now(), last = this.memory.counter && before.at !== null && (dir === 1 ? before.at.n >= before.at.of : before.at.n <= 1)
    let prev = was, still = 0, differs = false, after = before
    while (Date.now() - from < (last && !differs ? SURE_MS : TURN_MS)) {
      await wait(EVERY_MS)
      const now = await this.see.picture(w)
      if (run !== this.run) return { result: 'turned' }
      if (!now) break // the page left the screen: another slide went live
      still = pictureDiffers(prev, now) ? 0 : still + 1
      prev = now
      if (pictureDiffers(was, now)) differs = true
      if (!differs) continue
      after = await this.see.look(w)
      if (run !== this.run) return { result: 'turned' }
      if (after.sig !== before.sig || (after.at && before.at && after.at.n !== before.at.n) || still >= STILL) break
    }
    after = await this.see.look(w)
    if (run !== this.run) return { result: 'turned' }
    return this.judge(before, after, !differs ? 'same' : still >= STILL ? 'changed' : 'moving', dir)
  }

  private judge(before: PageLook, after: PageLook, picture: PictureChange, dir: 1 | -1, memory = this.memory, liveMs?: number): { result: TurnResult } {
    this.waiting = null
    const now = Date.now(), j = judgeTurn({ before, after, picture, dir, liveMs: liveMs ?? now - this.since, now }, memory)
    this.memory = j.memory
    return { result: j.result }
  }
}
