import { spawn } from 'node:child_process'
import { promises as fs } from 'fs'
import { basename, extname, join } from 'path'
import { convertArgs, ffmpegProgress, needsConversion } from '@shared/media'
import { parseVideoInfo, smoothArgs, smoothReasons, type VideoInfo } from '@shared/smoothVideo'

/**
 * Converts a video or sound file the screens cannot play (MOV, MKV, AVI, WMV, HEVC…) into MP4 or M4A with ffmpeg, into a private
 * work folder, keeping the original's name. The original file is never changed. Progress is reported from 0 to 1.
 */
export async function convertForLibrary(ffmpeg: string, src: string, workDir: string, onProgress?: (p: number) => void, kind = needsConversion(src) ?? 'video', smooth = false): Promise<string> {
  await fs.mkdir(workDir, { recursive: true })
  const name = basename(src, extname(src)).replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').trim().slice(0, 100) || 'Converted'
  const out = join(workDir, `${name}.${kind === 'audio' ? 'm4a' : 'mp4'}`)
  await fs.rm(out, { force: true })
  // Round 84: a video is also made smooth (at most 1080p, H.264 8-bit, 60 frames a second) when asked; otherwise only made playable.
  const args = kind === 'video' && smooth ? smoothArgs(src, out, await probeVideo(ffmpeg, src).catch(() => null)) : convertArgs(src, out, kind)
  await new Promise<void>((resolve, reject) => {
    const p = spawn(ffmpeg, args, { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] })
    const state = { duration: null as number | null }
    let tail = ''
    p.stderr.on('data', (c: Buffer) => {
      const s = c.toString('utf8')
      tail = (tail + s).slice(-4000)
      const pr = ffmpegProgress(s, state)
      if (pr !== null) onProgress?.(pr)
    })
    p.on('error', (e) => reject(new Error(`ffmpeg could not start: ${e.message}`)))
    p.on('close', (code) => {
      if (code === 0) { onProgress?.(1); resolve(); return }
      const why = tail.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).reverse().find((l) => /error|invalid|unsupported|not/i.test(l)) ?? ''
      reject(new Error(`The file could not be converted${why ? `: ${why.slice(0, 160)}` : '.'}`))
    })
  })
  return out
}

/** Round 84: what ffmpeg says about a file's video (codec, size, frame rate, 10-bit), or null when it has no video. */
export function probeVideo(ffmpeg: string, src: string): Promise<VideoInfo | null> {
  return new Promise((resolve, reject) => {
    const p = spawn(ffmpeg, ['-hide_banner', '-nostdin', '-i', src], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] })
    let text = ''
    p.stderr.on('data', (c: Buffer) => { if (text.length < 64000) text += c.toString('utf8') })
    const guard = setTimeout(() => p.kill(), 20000)
    p.on('error', (e) => { clearTimeout(guard); reject(new Error(`ffmpeg could not start: ${e.message}`)) })
    p.on('close', () => { clearTimeout(guard); resolve(parseVideoInfo(text)) }) // ffmpeg ends with "At least one output file must be specified": expected
  })
}

/** Round 84: a 1080p H.264 copy of a heavy video, or null when the video already plays easily (nothing is made then). */
export async function smoothCopy(ffmpeg: string, src: string, workDir: string, onProgress?: (p: number) => void): Promise<{ out: string; reasons: string[] } | null> {
  const info = await probeVideo(ffmpeg, src)
  if (!info) return null
  const reasons = smoothReasons(info)
  if (!reasons.length) return null
  return { out: await convertForLibrary(ffmpeg, src, workDir, onProgress, 'video', true), reasons }
}
