/**
 * Round 161: preview copies. The audience screens always play the original video file. The Live monitor, the Preview monitor,
 * slide cards and the stage display show the same video in small boxes; until now each of them opened and decoded the full
 * original (a 1080p or 4K file) again. Measured here (docs/performance-round161.md): every extra 1080p copy cost about as much
 * processor time as the audience screen itself (~30% of a core, ~90–250 MB), while a 640-wide copy of the same video costs about a
 * quarter of that. So each large video gets one small copy (640 wide, same frame rate and timeline, with its sound for the
 * operator's headphones), made once with ffmpeg in the background at low priority, and the preview boxes play that instead.
 *
 * Nothing changes for the audience: they see the original. Until a copy exists, previews play the original as before.
 * Copies are made only while nothing is playing on the audience screen and no stream or recording runs, so making them never
 * competes with a live service; one that is interrupted is made again later.
 */
import { createHash } from 'node:crypto'
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { spawn, type ChildProcess } from 'node:child_process'
import { constants as osConstants, setPriority } from 'node:os'

export const PREVIEW_WIDTH = 640
/** A video narrower than this already plays easily in a small box: its original is used, no copy is made. */
export const PREVIEW_MIN_SOURCE_WIDTH = 960

export const previewArgs = (input: string, output: string): string[] => [
  '-hide_banner', '-loglevel', 'error', '-nostdin', '-y', '-i', input,
  '-map', '0:v:0', '-map', '0:a:0?', '-sn', '-dn',
  // Same frame rate and timeline as the original (no fps filter, timestamps kept), so a copy follows the audience screen exactly.
  '-vf', `scale='min(${PREVIEW_WIDTH},iw)':-2,format=yuv420p`,
  '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '28', '-maxrate', '1500k', '-bufsize', '3000k', '-g', '60',
  '-threads', '2', // at most two cores, so the computer stays free for everything else
  '-c:a', 'aac', '-b:a', '96k', '-ac', '2',
  '-movflags', '+faststart', output
]

/** The copy's file name: the video's id and a short fingerprint of its file, so a replaced or relinked file gets a new copy. */
export const previewName = (id: number, fileName: string): string => `${id}-${createHash('sha1').update(fileName).digest('hex').slice(0, 10)}.mp4`

export interface PreviewAsset { id: number; type: string; fileName: string; width: number | null; deleted?: boolean }
/** Whether this asset gets a preview copy: a video known to be wider than PREVIEW_MIN_SOURCE_WIDTH (or not measured yet). */
export const wantsPreview = (a: PreviewAsset): boolean => a.type === 'video' && !a.deleted && (a.width === null || a.width > PREVIEW_MIN_SOURCE_WIDTH)

export interface PreviewDeps {
  dir: string // where copies live (media/previews; not scanned by the storage cleanup, which removes unknown thumbnails)
  ffmpeg: () => string | null
  asset: (id: number) => PreviewAsset | null
  sourcePath: (a: PreviewAsset) => string
  /** True while making a copy would compete with the live service (a video playing on the audience screen, a stream, a recording). */
  busy: () => boolean
  log?: (level: 'info' | 'warn', msg: string) => void
  spawnFn?: typeof spawn
  now?: () => number
}

export class PreviewCopies {
  private queue: number[] = []
  private job: { id: number; proc: ChildProcess; tmp: string } | null = null
  private failed = new Map<number, number>()
  private timer: ReturnType<typeof setInterval> | null = null
  private ready = new Map<number, string>() // id → path of a copy known to be current
  constructor(private d: PreviewDeps) {}

  /** The copy to play for this video, if one is ready; otherwise null (play the original) and the video is queued. */
  async pathFor(id: number): Promise<string | null> {
    const a = this.d.asset(id)
    if (!a || !wantsPreview(a)) return null
    const p = join(this.d.dir, previewName(a.id, a.fileName))
    const known = this.ready.get(id)
    if (known === p) return p
    const [copy, src] = await Promise.all([fs.stat(p).catch(() => null), fs.stat(this.d.sourcePath(a)).catch(() => null)])
    if (copy && copy.size > 0 && (!src || copy.mtimeMs >= src.mtimeMs)) { this.ready.set(id, p); return p }
    this.want(id)
    return null
  }

  /** Queue videos for a copy (after an import, or when first shown). */
  want(...ids: number[]): void {
    for (const id of ids) if (!this.queue.includes(id) && this.job?.id !== id) this.queue.push(id)
    if (this.queue.length > 500) this.queue.splice(0, this.queue.length - 500)
    this.start()
  }

  /** Checks the queue every few seconds; stops a running copy at once when the live service gets busy. */
  start(): void {
    if (this.timer) return
    this.timer = setInterval(() => this.tick(), 3000)
    this.timer.unref?.()
    this.tick()
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    this.cancel()
  }

  /** What is happening, for the log and tests. */
  status(): { queued: number; making: number | null } { return { queued: this.queue.length, making: this.job?.id ?? null } }

  /** Removes copies of videos that are gone or whose file changed. */
  async sweep(): Promise<number> {
    const names = await fs.readdir(this.d.dir).catch(() => [] as string[])
    let removed = 0
    for (const n of names) {
      const m = /^(\d+)-[0-9a-f]{10}\.mp4$/.exec(n)
      const a = m ? this.d.asset(Number(m[1])) : null
      if (m && a && wantsPreview(a) && previewName(a.id, a.fileName) === n) continue
      if (!m && !/^\.\d+\.partial\.mp4$/.test(n)) continue // not ours
      if (this.job && n === this.job.tmp.split(/[\\/]/).pop()) continue
      await fs.rm(join(this.d.dir, n), { force: true }).catch(() => undefined)
      removed++
    }
    return removed
  }

  private cancel(): void {
    const j = this.job
    if (!j) return
    this.job = null
    try { j.proc.kill() } catch { /* already gone */ }
    void fs.rm(j.tmp, { force: true }).catch(() => undefined)
    if (!this.queue.includes(j.id)) this.queue.unshift(j.id) // made again later
  }

  private tick(): void {
    const busy = this.d.busy()
    if (busy) { if (this.job) { this.d.log?.('info', 'Preview copy paused: the audience screen, a stream or a recording needs the computer'); this.cancel() } return }
    if (this.job || this.queue.length === 0) { if (!this.job && this.queue.length === 0 && this.timer) { clearInterval(this.timer); this.timer = null } return }
    const ff = this.d.ffmpeg()
    if (!ff) { this.queue = []; return }
    const now = (this.d.now ?? Date.now)()
    const id = this.queue.shift()!
    const f = this.failed.get(id)
    if (f !== undefined && now - f < 60 * 60 * 1000) return
    const a = this.d.asset(id)
    if (!a || !wantsPreview(a)) return
    void this.make(ff, a)
  }

  private async make(ff: string, a: PreviewAsset): Promise<void> {
    const out = join(this.d.dir, previewName(a.id, a.fileName))
    if ((await fs.stat(out).catch(() => null))?.size) { this.ready.delete(a.id); return } // made already (pathFor checks it is current)
    await fs.mkdir(this.d.dir, { recursive: true })
    const tmp = join(this.d.dir, `.${a.id}.partial.mp4`)
    const proc = (this.d.spawnFn ?? spawn)(ff, previewArgs(this.d.sourcePath(a), tmp), { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] })
    // The lowest priority the system offers: the copy uses only time nothing else wants.
    try { if (proc.pid) setPriority(proc.pid, osConstants.priority.PRIORITY_LOW) } catch { /* not allowed here: two threads keep it small anyway */ }
    const job = { id: a.id, proc, tmp }
    this.job = job
    let err = ''
    proc.stderr?.on('data', (b: Buffer) => { if (err.length < 2000) err += b.toString() })
    const t0 = (this.d.now ?? Date.now)()
    const code = await new Promise<number | null>((res) => { proc.on('error', () => res(-1)); proc.on('close', (c) => res(c)) })
    if (this.job !== job) return // cancelled (busy): queued again
    this.job = null
    const st = await fs.stat(tmp).catch(() => null)
    if (code === 0 && st && st.size > 0) {
      await fs.rename(tmp, out)
      this.ready.set(a.id, out)
      this.d.log?.('info', `Preview copy made for video ${a.id} in ${Math.round(((this.d.now ?? Date.now)() - t0) / 1000)} s (${Math.round(st.size / 1024)} KB)`)
    } else {
      await fs.rm(tmp, { force: true }).catch(() => undefined)
      this.failed.set(a.id, (this.d.now ?? Date.now)())
      this.d.log?.('warn', `Could not make a preview copy of video ${a.id}; its previews play the original. ${err.trim().split('\n').pop() ?? ''}`)
    }
    this.tick()
  }
}
