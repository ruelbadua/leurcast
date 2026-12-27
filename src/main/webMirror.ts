import type { BrowserWindow, NativeImage } from 'electron'
import { frameRect } from './webControl'
import { sceneUsesCamera, type CameraScene, type CameraSettings } from '../shared/camera'

/** A 4×4 black picture sent last when the page leaves the audience screen: a picture element gets no event when a moving JPEG ends,
 * but the stream page sees the picture's size change and shows its own copy or the card instead (pages.ts webMirror). */
export const MIRROR_END_JPEG = Buffer.from('/9j/4AAQSkZJRgABAgAAAQABAAD//gAQTGF2YzYwLjMxLjEwMgD/2wBDAAg+Pkk+SVVVVVVVVWRdZGhoaGRkZGRoaGhwcHCDg4NwcHBoaHBwfHyDg4+Tj4eHg4eTk5ubm7q6srLZ2eD/////xABLAAEBAAAAAAAAAAAAAAAAAAAACAEBAAAAAAAAAAAAAAAAAAAAABABAAAAAAAAAAAAAAAAAAAAABEBAAAAAAAAAAAAAAAAAAAAAP/AABEIAAQABAMBIgACEQADEQD/2gAMAwEAAhEDEQA/AJ/AB//Z', 'base64')

/** Whoever watches the picture: each new JPEG, then `end` once when there is no picture any more. */
export interface MirrorViewer { frame(jpeg: Buffer): void; end(): void; /** Round 208: true while a few pictures a second are enough. */ calm?(): boolean }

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
  /** Each viewer, and whether it takes the picture only without the screen's own camera in it (the stream: see camSame). */
  private viewers = new Map<MirrorViewer, boolean>()
  private win: BrowserWindow | null = null
  private rect: { x: number; y: number; width: number; height: number; vw?: number; cam?: boolean } | null = null
  private lastRectAt = 0
  private missing = 0
  private last: Buffer | null = null
  private changedAt = 0
  private turn = 0
  private timer: ReturnType<typeof setInterval> | null = null
  private busy = false
  /** Pictures sent (for the log and tests). */
  sent = 0

  /**
   * @param camSame Round 124: whether the stream draws the camera where the audience screen draws its own (the same camera scene).
   *   The picture is a copy of the window as painted, so the screen's camera over the page would be in it too. With the same scene
   *   the stream's own camera lies exactly over it; with a different one (the camera on the screen only, or somewhere else) the
   *   picture is not used and the stream shows its own copy of the page instead, so the stream never shows a second, wrong camera.
   */
  constructor(private windows: () => BrowserWindow[], private fps = 12, private maxWidth = 1280, private camSame: () => boolean = () => true) {}

  get watching(): boolean { return this.win !== null }

  private usable(r: { cam?: boolean } | null, strict = true): boolean { return !!r && (!strict || !r.cam || this.camSame()) }

  /**
   * Starts watching; null when no audience window shows a web page now (the caller then shows its own copy or a card).
   * Round 195: `strict` false (the stage, extra outputs) takes the page as the audience sees it, the screen's own camera included.
   */
  async watch(v: MirrorViewer, strict = true): Promise<(() => void) | null> {
    if (!this.win) {
      let found: BrowserWindow | null = null
      for (const w of this.windows()) {
        const r = await frameRect(w.webContents)
        if (r && this.usable(r, strict)) { found = w; this.rect = r; this.lastRectAt = Date.now(); break }
      }
      if (!found) return null
      if (!this.win) this.begin(found)
    }
    else if (strict && !this.usable(this.rect)) return null
    this.viewers.set(v, strict)
    if (this.last) v.frame(this.last)
    return () => { if (this.viewers.delete(v) && this.viewers.size === 0) this.stop() }
  }

  /**
   * Round 124: the page's box is copied from the window a fixed number of times a second (capturePage with the box). Before, every
   * picture the audience window painted was copied in full (a frame subscription: up to 60 copies of the whole 1920 × 1080 window
   * a second while a video played) and most of them thrown away, which cost processor time and memory bandwidth on both sides
   * exactly while the stream and recording ran. A still page gives the same JPEG again, which is not sent.
   */
  private begin(w: BrowserWindow): void {
    this.win = w
    this.missing = 0
    this.last = null
    this.changedAt = Date.now()
    this.timer = setInterval(() => { void this.tick() }, Math.round(1000 / this.fps))
    void this.tick()
  }

  private async tick(): Promise<void> {
    const w = this.win
    if (!w || this.busy) return
    if (w.isDestroyed()) { this.end(); return }
    // Round 195: with only the stage and extra outputs watching, a page that has stood still for two seconds is looked at four times a
    // second until it moves. The stream keeps its full rate.
    // Round 208: with only technician desks watching, never more than that: a capture competes with a video playing on the page.
    if (++this.turn % 3 && ![...this.viewers.values()].includes(true) && (Date.now() - this.changedAt > 2000 || [...this.viewers.keys()].every((v) => v.calm?.()))) return
    this.busy = true
    try {
      // Where the page sits is looked up again twice a second (a new slide layout, a window moved to another display).
      if (Date.now() - this.lastRectAt >= 500) {
        this.lastRectAt = Date.now()
        const r = await frameRect(w.webContents)
        if (!r) { if (++this.missing >= 4) { this.end(); return } } // the web page left the screen
        else {
          this.missing = 0; this.rect = r
          if (!this.usable(r)) { this.end((strict) => strict); if (this.win !== w) return } // the screen's own camera now lies over the page (see camSame)
        }
      }
      const r = this.rect
      if (!r || this.win !== w) return
      const box = { x: Math.max(0, Math.floor(r.x)), y: Math.max(0, Math.floor(r.y)), width: Math.floor(r.width), height: Math.floor(r.height) }
      if (box.width < 4 || box.height < 4) return
      const img = await w.webContents.capturePage(box)
      if (this.win !== w || !img || img.isEmpty()) return
      const s = img.getSize()
      const jpeg = (s.width > this.maxWidth ? img.resize({ width: this.maxWidth, quality: 'good' }) : img).toJPEG(82)
      if (this.last && jpeg.equals(this.last)) return // the same picture again (the page repainted without changing): nothing to send
      this.last = jpeg
      this.changedAt = Date.now()
      this.sent++
      for (const v of this.viewers.keys()) { try { v.frame(jpeg) } catch { /* that viewer has gone */ } }
    } catch { /* the window closed while copying */ } finally { this.busy = false }
  }

  /** The page is no longer on the audience screen: every viewer is told, and watching stops. */
  private end(which: (strict: boolean) => boolean = () => true): void {
    const vs = [...this.viewers].filter(([, strict]) => which(strict)).map(([v]) => v)
    for (const v of vs) this.viewers.delete(v)
    if (!this.viewers.size) this.stop()
    for (const v of vs) { try { v.end() } catch { /* gone */ } }
  }

  private stop(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    this.win = null
    this.last = null; this.rect = null
  }
}

/** Round 124: whether the stream shows the camera exactly where the audience screen shows its own (or neither shows one). */
export function sameCameraPlace(c: CameraSettings | null | undefined): boolean {
  if (!c) return true
  const on = (x: CameraScene): boolean => sceneUsesCamera(x)
  if (!on(c.screen)) return true // the screen draws no camera, so none is in the picture
  if (!on(c.stream)) return false
  const a = c.screen, b = c.stream
  if (a.layout !== b.layout) return false
  if (a.layout === 'pip' || a.layout === 'slides') return a.corner === b.corner && a.size === b.size
  if (a.layout === 'split') return a.side === b.side && a.ratio === b.ratio
  if (a.layout === 'equal') return a.side === b.side && a.gap === b.gap && a.fill === b.fill && a.pos === b.pos && JSON.stringify(a.bg ?? null) === JSON.stringify(b.bg ?? null) && (a.second ?? '') === (b.second ?? '')
  return true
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
