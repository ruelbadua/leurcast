import type { BrowserWindow, NativeImage } from 'electron'
import { frameRect } from './webControl'

/** A 4×4 black picture sent last when the page leaves the audience screen: a picture element gets no event when a moving JPEG ends,
 * but the stream page sees the picture's size change and shows its own copy or the card instead (pages.ts webMirror). */
export const MIRROR_END_JPEG = Buffer.from('/9j/4AAQSkZJRgABAgAAAQABAAD//gAQTGF2YzYwLjMxLjEwMgD/2wBDAAg+Pkk+SVVVVVVVVWRdZGhoaGRkZGRoaGhwcHCDg4NwcHBoaHBwfHyDg4+Tj4eHg4eTk5ubm7q6srLZ2eD/////xABLAAEBAAAAAAAAAAAAAAAAAAAACAEBAAAAAAAAAAAAAAAAAAAAABABAAAAAAAAAAAAAAAAAAAAABEBAAAAAAAAAAAAAAAAAAAAAP/AABEIAAQABAMBIgACEQADEQD/2gAMAwEAAhEDEQA/AJ/AB//Z', 'base64')

/** Whoever watches the picture: each new JPEG, then `end` once when there is no picture any more. */
export interface MirrorViewer { frame(jpeg: Buffer): void; end(): void }

/**
 * Round 98 (user: "the stream captures only the first slide, although the Canva presentation has 10"): the stream showed its own
 * copy of a live web page (round 97), which followed LeurCast's controls but not everything done on the audience screen, so it
 * stayed on Canva's first slide. Now the stream (and a recording, and an OBS or vMix browser source) shows a live picture of the
 * web page on the audience screen itself: whatever happens there, by any means, is what the viewers see.
 *
 * The audience window reports each picture it paints (a still slide paints nothing new, so this costs nothing then); at most
 * `fps` of them a second are cut to the page's box, made at most `maxWidth` wide and turned into a JPEG. It runs only while
 * someone watches, and only one audience window is watched however many viewers there are.
 */
export class WebMirror {
  private viewers = new Set<MirrorViewer>()
  private win: BrowserWindow | null = null
  private latest: NativeImage | null = null
  private fresh = false
  private rect: { x: number; y: number; width: number; height: number; vw?: number } | null = null
  private lastRectAt = 0
  private missing = 0
  private last: Buffer | null = null
  private timer: ReturnType<typeof setInterval> | null = null
  private busy = false
  /** Pictures sent (for the log and tests). */
  sent = 0

  constructor(private windows: () => BrowserWindow[], private fps = 12, private maxWidth = 1280) {}

  get watching(): boolean { return this.win !== null }

  /** Starts watching; null when no audience window shows a web page now (the caller then shows its own copy or a card). */
  async watch(v: MirrorViewer): Promise<(() => void) | null> {
    if (!this.win) {
      let found: BrowserWindow | null = null
      for (const w of this.windows()) {
        const r = await frameRect(w.webContents)
        if (r) { found = w; this.rect = r; this.lastRectAt = Date.now(); break }
      }
      if (!found) return null
      if (!this.win) this.begin(found)
    }
    this.viewers.add(v)
    if (this.last) v.frame(this.last)
    return () => { if (this.viewers.delete(v) && this.viewers.size === 0) this.stop() }
  }

  private begin(w: BrowserWindow): void {
    this.win = w
    this.missing = 0
    this.latest = null; this.fresh = false; this.last = null
    w.webContents.beginFrameSubscription(false, (image) => { this.latest = image; this.fresh = true; })
    // A still page paints nothing, so the first picture is asked for.
    w.webContents.invalidate()
    this.timer = setInterval(() => { void this.tick() }, Math.round(1000 / this.fps))
  }

  private async tick(): Promise<void> {
    const w = this.win
    if (!w || this.busy) return
    if (w.isDestroyed()) { this.end(); return }
    this.busy = true
    try {
      // Where the page sits is looked up again twice a second (a new slide layout, a window moved to another display).
      if (Date.now() - this.lastRectAt >= 500) {
        this.lastRectAt = Date.now()
        const r = await frameRect(w.webContents)
        if (!r) { if (++this.missing >= 4) { this.end(); return } } // the web page left the screen
        else {
          this.missing = 0
          const moved = !this.rect || Math.abs(r.x - this.rect.x) + Math.abs(r.y - this.rect.y) + Math.abs(r.width - this.rect.width) + Math.abs(r.height - this.rect.height) > 1
          this.rect = r
          if (moved || !this.last) w.webContents.invalidate()
        }
      }
      const img = this.latest
      const r = this.rect
      if (!this.fresh || !img || !r || img.isEmpty()) return
      this.fresh = false
      const jpeg = cut(img, r, r.vw ?? w.getContentBounds().width, this.maxWidth)
      if (!jpeg) return
      if (this.last && jpeg.equals(this.last)) return // the same picture again (the page repainted without changing): nothing to send
      this.last = jpeg
      this.sent++
      for (const v of this.viewers) { try { v.frame(jpeg) } catch { /* that viewer has gone */ } }
    } finally { this.busy = false }
  }

  /** The page is no longer on the audience screen: every viewer is told, and watching stops. */
  private end(): void {
    const vs = [...this.viewers]
    this.viewers.clear()
    this.stop()
    for (const v of vs) { try { v.end() } catch { /* gone */ } }
  }

  private stop(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    const w = this.win
    this.win = null
    this.latest = null; this.last = null; this.rect = null
    if (w && !w.isDestroyed()) { try { w.webContents.endFrameSubscription() } catch { /* closed */ } }
  }
}

/**
 * The page's box out of a picture of the whole window, as a JPEG. The picture is in the display's pixels and the box in the
 * window's (at 150% scaling a 1280-wide window paints 1920 pixels), so the box is scaled first.
 */
export function cropBox(size: { width: number; height: number }, r: { x: number; y: number; width: number; height: number }, windowWidth: number): { x: number; y: number; width: number; height: number } | null {
  const k = windowWidth > 0 ? size.width / windowWidth : 1
  const x = Math.max(0, Math.round(r.x * k)), y = Math.max(0, Math.round(r.y * k))
  const width = Math.min(size.width - x, Math.round(r.width * k)), height = Math.min(size.height - y, Math.round(r.height * k))
  return width < 4 || height < 4 ? null : { x, y, width, height }
}

export function cut(img: NativeImage, r: { x: number; y: number; width: number; height: number }, windowWidth: number, maxWidth: number): Buffer | null {
  const s = img.getSize()
  const b = cropBox(s, r, windowWidth)
  if (!b) return null
  let part = b.x === 0 && b.y === 0 && b.width === s.width && b.height === s.height ? img : img.crop(b)
  if (b.width > maxWidth) part = part.resize({ width: maxWidth, quality: 'good' })
  return part.toJPEG(82)
}
