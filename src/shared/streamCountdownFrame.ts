import { LOOP_VIDEO_FILE } from './loopVideo'
/**
 * Round 146: addresses for the countdown frame (renderer streamCountdown/main.tsx). The app's drawing code asks for media://…
 * files; inside the stream page they come from LeurCast's web server with the page's key (or a phone's token).
 */
export function frameMediaUrl(u: string, cred: string): string {
  const m = /^media:\/\/([a-z-]+)\/(.*)$/.exec(u)
  if (!m) return u
  const [, host, rest] = m
  const q = cred ? `?${cred}` : ''
  // Round 188: ?v= is on a file replaced while LeurCast runs (mediaScheme.ts); the stream page asks for it with &r=
  const file = host === 'asset' ? /^(\d{1,12})(?:\?v=(\d{1,9}))?$/.exec(rest) : null
  if (file) return `/media/${file[1]}${q}${file[2] ? `${q ? '&' : '?'}r=${file[2]}` : ''}`
  if (host === 'thumb' && /^\d{1,12}$/.test(rest)) return `/media/${rest}?thumb=1${cred ? `&${cred}` : ''}`
  if (host === 'countdown') return `/countdown/${rest}${q}`
  if (host === 'builtin-motion') return `/builtin-motion/${rest}${q}`
  if (host === 'font') return `/fonts/${rest}${q}`
  // Round 165: a motion loop's seamless video (the countdown frame plays it as the room's screens do)
  if (host === 'loop-video' && LOOP_VIDEO_FILE.test(rest)) return `/loop-video/${rest}${q}`
  return u
}

export interface FrameFont { family: string; file: string; weight: number | string; style: string; range?: string }

export const isFrameFont = (f: unknown): f is FrameFont => {
  const x = f as FrameFont
  return !!x && typeof x.family === 'string' && x.family.length <= 120 && typeof x.file === 'string' && /^[a-z0-9-]{1,80}\.(woff2|woff|ttf|otf)$/.test(x.file) &&
    (typeof x.weight === 'number' || typeof x.weight === 'string') && (x.style === 'normal' || x.style === 'italic' || x.style === 'oblique')
}
