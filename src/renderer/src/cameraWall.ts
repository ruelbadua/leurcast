import { WALL_EVERY_MS, WALL_WIDTH, type WallOpen } from '@shared/cameraWall'
import { openCamera } from './lib/camera'

/**
 * Round 198: the hidden window behind the technician desk's camera pictures. It opens the cameras it is told to and hands over a small
 * picture of each up to 15 times a second (round 208: at the pace main asks for); nothing is drawn here. A camera that fails is tried again every 4 s.
 */
interface Reader { read(): Promise<{ done: boolean; value?: VideoFrame }>; cancel(): Promise<void> }
type Processor = new (o: { track: MediaStreamTrack; maxBufferSize?: number }) => { readable: { getReader(): Reader } }

let every = WALL_EVERY_MS

class Cam {
  private off = false
  private stream: MediaStream | null = null
  private timer: ReturnType<typeof setTimeout> | null = null
  private opening: Promise<void> = Promise.resolve()
  constructor(readonly c: WallOpen) { this.opening = this.open() }

  private again(): void { if (!this.off) this.timer = setTimeout(() => { this.opening = this.open() }, 4000) }
  private async open(): Promise<void> {
    try {
      const s = await openCamera(this.c)
      if (this.off) { s.getTracks().forEach((t) => t.stop()); return }
      this.stream = s
      void this.pump(s)
    } catch (e) { window.api.cameraWall.failed(this.c.key, (e as Error).message); this.again() }
  }

  private async pump(s: MediaStream): Promise<void> {
    const track = s.getVideoTracks()[0]
    let canvas: OffscreenCanvas | null = null, busy = false, last = 0
    const P = (window as unknown as { MediaStreamTrackProcessor: Processor }).MediaStreamTrackProcessor
    const r = new P({ track, maxBufferSize: 1 }).readable.getReader()
    for (;;) {
      const { done, value: f } = await r.read().catch(() => ({ done: true, value: undefined }))
      if (done || !f || this.off) { f?.close(); break }
      const now = performance.now()
      // Half a picture early counts: a camera's pictures never come exactly on time (20, 25 or 30 a second).
      if (busy || now - last < every - 16) { f.close(); continue }
      last = now; busy = true
      const h = Math.max(2, Math.round((WALL_WIDTH * f.displayHeight) / f.displayWidth))
      if (!canvas || canvas.height !== h) canvas = new OffscreenCanvas(WALL_WIDTH, h)
      canvas.getContext('2d', { alpha: false })!.drawImage(f, 0, 0, WALL_WIDTH, h)
      f.close()
      void canvas.convertToBlob({ type: 'image/jpeg', quality: 0.6 }).then((b) => b.arrayBuffer()).then((b) => { if (!this.off) window.api.cameraWall.picture(this.c.key, new Uint8Array(b)) }).catch(() => undefined).finally(() => { busy = false })
    }
    s.getTracks().forEach((t) => t.stop())
    if (this.off || this.stream !== s) return
    this.stream = null
    window.api.cameraWall.failed(this.c.key, 'The camera stopped sending its picture. Check that it is plugged in.')
    this.again()
  }

  /** Lets the camera go; also one that is just opening. */
  async close(): Promise<void> {
    this.off = true
    if (this.timer) clearTimeout(this.timer)
    this.stream?.getTracks().forEach((t) => t.stop())
    this.stream = null
    await this.opening
  }
}

const cams = new Map<string, Cam>()
window.api.cameraWall.onPace((ms) => { every = ms })
window.api.cameraWall.onPlan(async ({ n, cams: want }) => {
  const same = (a: WallOpen, b: WallOpen): boolean => JSON.stringify(a) === JSON.stringify(b)
  const closing = [...cams].filter(([k, c]) => !want.some((w) => w.key === k && same(w, c.c))).map(([k, c]) => { cams.delete(k); return c.close() })
  await Promise.all(closing)
  window.api.cameraWall.done(n)
  for (const w of want) if (!cams.has(w.key)) cams.set(w.key, new Cam(w))
})
