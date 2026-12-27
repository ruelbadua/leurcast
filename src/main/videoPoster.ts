/**
 * Round 71: a poster picture for a video that has none (the operator window makes one when it first checks a video, but a
 * video added another way, or one it could not read, has none). Made with ffmpeg on first request, saved next to the other
 * thumbnails and remembered in the library, so the phone's picker shows a picture instead of a grey tile.
 */
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { POSTER_TIMES } from '../shared/plainPicture'
import type { RunResult } from './selfCheck'

export type Run = (command: string, args: string[], timeoutMs: number) => Promise<RunResult>

/** ffmpeg arguments for one small JPEG frame at `at` seconds (320 wide, height even). */
export const posterArgs = (input: string, output: string, at: number): string[] =>
  ['-hide_banner', '-loglevel', 'error', '-y', '-ss', String(at), '-i', input, '-frames:v', '1', '-vf', 'scale=320:-2', '-q:v', '5', output]

/**
 * Makes `<thumbs>/<id>.jpg` from the video. Tries one second in (past a black first frame), then the very start for a short
 * clip. Round 208: a picture that is one plain colour is passed over for a later one, and used only when all of them are. Returns the file name, or null when ffmpeg is missing or the video cannot be read. Never throws.
 */
export async function makePoster(o: { ffmpeg: string | null; input: string; thumbsDir: string; id: number; run: Run; timeoutMs?: number; plain?: (file: string) => Promise<boolean> }): Promise<string | null> {
  if (!o.ffmpeg) return null
  const name = `${o.id}.jpg`
  const out = join(o.thumbsDir, name)
  const tmp = join(o.thumbsDir, `.${o.id}.poster.jpg`)
  const spare = join(o.thumbsDir, `.${o.id}.plain.jpg`)
  let kept = false, ended = false
  try {
    for (const at of POSTER_TIMES) {
      if (at === 0 ? kept : ended) continue // past the end of the video: later times have nothing either
      await fs.rm(tmp, { force: true })
      const r = await o.run(o.ffmpeg, posterArgs(o.input, tmp, at), o.timeoutMs ?? 15000)
      const st = await fs.stat(tmp).catch(() => null)
      if (r.code === 0 && st && st.size > 0) {
        if (at !== 0 && o.plain && (await o.plain(tmp).catch(() => false))) { if (!kept) { await fs.rename(tmp, spare); kept = true } continue }
        await fs.rename(tmp, out); return name
      }
      ended = true
    }
    if (!kept) return null
    await fs.rename(spare, out)
    return name
  } finally { for (const f of [tmp, spare]) await fs.rm(f, { force: true }).catch(() => undefined) }
}

/** One poster at a time per video, and a video that failed is not tried again for 10 minutes. */
export class PosterMaker {
  private busy = new Map<number, Promise<string | null>>()
  private failedAt = new Map<number, number>()
  constructor(private make: (id: number) => Promise<string | null>, private now = () => Date.now()) {}
  get(id: number): Promise<string | null> {
    const f = this.failedAt.get(id)
    if (f !== undefined && this.now() - f < 10 * 60 * 1000) return Promise.resolve(null)
    const running = this.busy.get(id)
    if (running) return running
    const p = this.make(id).catch(() => null).then((r) => { if (!r) this.failedAt.set(id, this.now()); else this.failedAt.delete(id); return r })
      .finally(() => this.busy.delete(id))
    this.busy.set(id, p)
    return p
  }
}

/**
 * Round 78: right after videos are imported, each one that still has no poster a few seconds later (the operator window
 * usually makes one while it reads the video; an HEVC or odd file it cannot read gets none) is given one with ffmpeg, one video
 * at a time. So the stage display and the previews show a picture, not plain black, the first time the video plays.
 * Returns how many videos were queued.
 */
export function postersAfterImport(
  added: readonly { id: number; type: string }[],
  o: { has(id: number): boolean; make(id: number): Promise<unknown>; waitMs?: number; later?: (fn: () => void, ms: number) => void }
): number {
  const ids = added.filter((a) => a.type === 'video').map((a) => a.id).slice(0, 200)
  if (ids.length === 0) return 0
  const later = o.later ?? ((fn, ms) => { setTimeout(fn, ms).unref?.() })
  later(() => {
    void (async () => { for (const id of ids) { if (!o.has(id)) await o.make(id).catch(() => null) } })()
  }, o.waitMs ?? 4000)
  return ids.length
}
