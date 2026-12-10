/**
 * Round 84: videos that play smoothly on an ordinary church computer. The graphics card decodes MP4 (H.264, 8-bit) up to
 * 1920 × 1080 with almost no effort; a 4K file, an AV1, VP9 or HEVC file, a 10-bit file or one above 60 frames a second is often
 * decoded by the processor instead, which drops most of the frames. Such a file gets a "smooth copy": the same video as 1080p
 * H.264 MP4, made once with ffmpeg.
 */

export interface VideoInfo { codec: string; width: number; height: number; fps: number | null; pixFmt: string; tenBit: boolean }

/** What ffmpeg says about a file's first video stream ("Stream #0:0…: Video: av1 (libdav1d) (av01 / 0x31307661), yuv420p10le(tv), 3840x2160, … 23.98 fps"). */
export function parseVideoInfo(ffmpegText: string): VideoInfo | null {
  const line = ffmpegText.split(/\r?\n/).find((l) => /Stream #\d+:\d+.*: Video: /.test(l) && !/attached pic/.test(l))
  if (!line) return null
  const after = line.slice(line.indexOf('Video: ') + 7)
  const codec = (after.match(/^([a-z0-9_]+)/i)?.[1] ?? '').toLowerCase()
  const size = after.match(/,\s*(\d{2,5})x(\d{2,5})[\s,[]/)
  const fps = after.match(/([\d.]+)\s*fps/) ?? after.match(/([\d.]+)\s*tbr/)
  // The pixel format is the first part after the codec that names one (yuv420p, yuv420p10le, nv12…).
  const pixFmt = (after.match(/\b((?:yuv|yuvj|nv|p0|gbr|rgb|bgr)[a-z0-9]*)/i)?.[1] ?? '').toLowerCase()
  if (!codec || !size) return null
  return { codec, width: Number(size[1]), height: Number(size[2]), fps: fps ? Number(fps[1]) : null, pixFmt, tenBit: /(?:p1[02](?:le|be)?|1[02](?:le|be)|p01[02])$/.test(pixFmt) }
}

export const SMOOTH_MAX = { width: 1920, height: 1080, fps: 60 }

/** Why a video is heavy for the screens, in words for the operator; empty when it plays easily. */
export function smoothReasons(v: VideoInfo): string[] {
  const out: string[] = []
  if (v.codec !== 'h264') out.push(`${codecName(v.codec)} video (the graphics card may not decode it)`)
  // A file a little bigger than the screen in one direction only (1920 × 1088, for example) is fine.
  if (v.width > SMOOTH_MAX.width + 16 || v.height > SMOOTH_MAX.height + 16) out.push(`${v.width} × ${v.height}, bigger than the screen`)
  if (v.tenBit) out.push('10-bit colour')
  if (v.fps !== null && v.fps > SMOOTH_MAX.fps + 1) out.push(`${Math.round(v.fps)} frames a second`)
  return out
}

export function codecName(c: string): string {
  return ({ h264: 'H.264', hevc: 'HEVC (H.265)', av1: 'AV1', vp9: 'VP9', vp8: 'VP8', mpeg4: 'MPEG-4', mpeg2video: 'MPEG-2', prores: 'ProRes', mjpeg: 'Motion JPEG' } as Record<string, string>)[c] ?? c.toUpperCase()
}

/** ffmpeg arguments for the smooth copy: at most 1920 × 1080 (keeping its shape), H.264 8-bit, at most 60 frames a second, AAC sound. */
export function smoothArgs(input: string, output: string, v: VideoInfo | null): string[] {
  const scale = "scale='min(1920,iw)':'min(1080,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2"
  return [
    '-hide_banner', '-nostdin', '-y', '-i', input, '-map', '0:v:0', '-map', '0:a:0?',
    '-vf', scale, ...(v && v.fps !== null && v.fps > SMOOTH_MAX.fps + 1 ? ['-r', String(SMOOTH_MAX.fps)] : []),
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-profile:v', 'high', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', output
  ]
}

/** Whether the Live monitor and stage display should show a still of this video instead of a second playing copy. */
export function heavyBySize(asset: { width?: number | null; height?: number | null } | null | undefined): boolean {
  return !!asset && ((asset.width ?? 0) > SMOOTH_MAX.width + 16 || (asset.height ?? 0) > SMOOTH_MAX.height + 16)
}
