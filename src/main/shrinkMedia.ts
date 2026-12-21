import { spawn } from 'child_process'
import { promises as fs } from 'fs'
import { join } from 'path'
import { randomBytes } from 'crypto'

/**
 * Round 64: a smaller copy of a picture or video loop, so a countdown design whose background is over the size that can travel
 * (40 MB) can still take it along. The original in the media library is never touched. Videos become H.264 MP4 without sound (a
 * countdown background plays muted) at up to 1920 wide, then 1280 if that is still too big; pictures become a JPEG at up to
 * 3840 wide, then 1920.
 */
export type ShrinkKind = 'video' | 'picture'

/** The ffmpeg arguments for one attempt (0 = gentle, 1 = stronger). */
export function shrinkArgs(kind: ShrinkKind, input: string, output: string, attempt: 0 | 1): string[] {
  if (kind === 'video') {
    const [w, crf] = attempt === 0 ? [1920, 28] : [1280, 33]
    return ['-hide_banner', '-loglevel', 'error', '-y', '-i', input, '-an', '-vf', `scale='min(${w},iw)':-2,format=yuv420p`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', String(crf), '-movflags', '+faststart', output]
  }
  const [w, q] = attempt === 0 ? [3840, 3] : [1920, 5]
  return ['-hide_banner', '-loglevel', 'error', '-y', '-i', input, '-vf', `scale='min(${w},iw)':-2`, '-frames:v', '1', '-q:v', String(q), output]
}

/** The file type the smaller copy gets. */
export const shrunkExt = (kind: ShrinkKind): string => (kind === 'video' ? 'mp4' : 'jpg')

/** Round 65: a file's length in seconds from ffmpeg's description of it ("Duration: 00:01:02.50"); 0 when it has none. */
export function parseDuration(text: string): number {
  const m = text.match(/Duration:\s*(\d+):(\d{2}):(\d{2}(?:\.\d+)?)/)
  return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : 0
}

/**
 * Round 65: reads ffmpeg's `-progress` output (key=value lines) as it comes, and gives the seconds written so far. `out_time_us`
 * and the older `out_time_ms` are both microseconds; "N/A" (before the first frame) is skipped.
 */
export function progressReader(onSeconds: (sec: number) => void): (chunk: string) => void {
  let rest = ''
  return (chunk) => {
    const lines = (rest + chunk).split(/\r?\n/)
    rest = lines.pop() ?? ''
    for (const l of lines) {
      const m = l.match(/^out_time_(?:us|ms)=(\d+)$/)
      if (m) onSeconds(Number(m[1]) / 1e6)
    }
  }
}

/** How long a video runs, asked of ffmpeg itself (it describes the input and stops); 0 when unknown. */
export function probeDuration(ffmpeg: string, input: string, timeoutMs = 20_000): Promise<number> {
  return new Promise((resolve) => {
    let text = ''
    let p: ReturnType<typeof spawn>
    try { p = spawn(ffmpeg, ['-hide_banner', '-i', input], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] }) } catch { resolve(0); return }
    const t = setTimeout(() => p.kill('SIGKILL'), timeoutMs)
    p.stderr?.on('data', (d: Buffer) => { if (text.length < 20_000) text += d.toString() })
    p.on('error', () => { clearTimeout(t); resolve(0) })
    p.on('close', () => { clearTimeout(t); resolve(parseDuration(text)) })
  })
}

/** Round 65: how far a smaller copy has come: the attempt (0, then 1 when the first was still too big) and its share done (0…1). */
export interface ShrinkProgress { attempt: 0 | 1; fraction: number }

/** Round 66: thrown when the operator cancels the smaller copy. */
export class ShrinkCancelled extends Error { constructor() { super('The smaller copy was cancelled'); this.name = 'ShrinkCancelled' } }

function run(ffmpeg: string, args: string[], timeoutMs: number, onOutSeconds?: (sec: number) => void, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(new ShrinkCancelled()); return }
    const withProgress = onOutSeconds ? ['-progress', 'pipe:1', '-nostats', ...args] : args
    const p = spawn(ffmpeg, withProgress, { windowsHide: true, stdio: ['ignore', onOutSeconds ? 'pipe' : 'ignore', 'pipe'] })
    let err = ''
    if (onOutSeconds) { const read = progressReader(onOutSeconds); p.stdout?.on('data', (d: Buffer) => read(d.toString())) }
    p.stderr?.on('data', (d: Buffer) => { if (err.length < 4000) err += d.toString() })
    const t = setTimeout(() => p.kill('SIGKILL'), timeoutMs)
    // Round 66: Cancel on the progress card stops ffmpeg at once.
    const stop = (): void => { p.kill('SIGKILL') }
    signal?.addEventListener('abort', stop, { once: true })
    p.on('error', (e) => { clearTimeout(t); signal?.removeEventListener('abort', stop); reject(e) })
    p.on('close', (code) => {
      clearTimeout(t); signal?.removeEventListener('abort', stop)
      if (signal?.aborted) reject(new ShrinkCancelled())
      else if (code === 0) resolve(); else reject(new Error(err.trim().split('\n').pop() || `ffmpeg stopped (${code})`))
    })
  })
}

/**
 * Makes the smaller copy in `tmpDir` and returns its bytes, or throws when even the stronger attempt is over `limit`. The copy is
 * deleted afterwards.
 */
export async function shrinkFile(ffmpeg: string, input: string, kind: ShrinkKind, limit: number, tmpDir: string, timeoutMs = 10 * 60_000, onProgress?: (p: ShrinkProgress) => void, signal?: AbortSignal): Promise<Buffer> {
  const out = join(tmpDir, `leurcast-shrink-${randomBytes(6).toString('hex')}.${shrunkExt(kind)}`)
  // Round 65: for a video, how far ffmpeg has come against the loop's length (a picture is done in a moment).
  const length = onProgress && kind === 'video' ? await probeDuration(ffmpeg, input) : 0
  try {
    for (const attempt of [0, 1] as const) {
      onProgress?.({ attempt, fraction: 0 })
      await run(ffmpeg, shrinkArgs(kind, input, out, attempt), timeoutMs, length > 0 ? (sec) => onProgress?.({ attempt, fraction: Math.min(1, Math.max(0, sec / length)) }) : undefined, signal)
      onProgress?.({ attempt, fraction: 1 })
      const st = await fs.stat(out)
      if (st.size <= limit) return await fs.readFile(out)
    }
    throw new Error('Even the smaller copy is too large')
  } finally {
    await fs.rm(out, { force: true })
  }
}
