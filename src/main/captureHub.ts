import type { CaptureHandle } from './streamController'

type Start = (width: number, height: number, fps: number, onFrame: (frame: Uint8Array) => void, onAudio: (samples: Float32Array) => void) => CaptureHandle

/**
 * Hands the drawn output to everyone who needs it (the stream, the recorder). Two users that want the same size and rate
 * share one hidden window; the window closes when the last of them stops.
 */
export class CaptureHub {
  private feeds = new Map<string, { handle: CaptureHandle; subs: Set<(frame: Uint8Array) => void>; ears: Set<(samples: Float32Array) => void> }>()
  constructor(private start: Start) {}

  get windows(): number { return this.feeds.size }

  /** Asks every hidden window to draw its picture again. */
  refresh(): void { for (const f of this.feeds.values()) f.handle.refresh?.() }

  /** Round 97: a control of the live web page, for every hidden window's own copy of it. */
  web(c: Parameters<NonNullable<CaptureHandle['web']>>[0]): void { for (const f of this.feeds.values()) f.handle.web?.(c) }

  /** Round 169: the clock the pages' muted video picture follows (pages opened without their own video sound). */
  videoClock(c: Parameters<NonNullable<CaptureHandle['videoClock']>>[0]): void { for (const f of this.feeds.values()) f.handle.videoClock?.(c) }

  /** Round 175: a small picture of what the first window drew last. */
  picture(): Promise<Buffer | null> { for (const f of this.feeds.values()) return f.handle.picture?.() ?? Promise.resolve(null); return Promise.resolve(null) }

  /** Round 198: the cameras of every window (see CaptureHandle.cameras). */
  cameras(): Promise<string>[] { return [...this.feeds.values()].map((f) => f.handle.cameras?.() ?? Promise.resolve('')) }

  /** Returns a function that stops this subscription. */
  subscribe(width: number, height: number, fps: number, onFrame: (frame: Uint8Array) => void, onAudio?: (samples: Float32Array) => void): () => void {
    const key = `${width}x${height}@${fps}`
    let feed = this.feeds.get(key)
    if (!feed) {
      const subs = new Set<(frame: Uint8Array) => void>()
      const ears = new Set<(samples: Float32Array) => void>()
      feed = { subs, ears, handle: this.start(width, height, fps, (f) => { for (const s of subs) s(f) }, (a) => { for (const e of ears) e(a) }) }
      this.feeds.set(key, feed)
    }
    feed.subs.add(onFrame)
    if (onAudio) feed.ears.add(onAudio)
    const mine = feed
    return () => {
      mine.subs.delete(onFrame)
      if (onAudio) mine.ears.delete(onAudio)
      if (mine.subs.size === 0 && this.feeds.get(key) === mine) { this.feeds.delete(key); mine.handle.stop() }
    }
  }
}
