/**
 * Web content on a slide is shown in a frame, and many sites (Canva, Google Docs, YouTube watch pages) forbid that with
 * X-Frame-Options or a CSP "frame-ancestors" rule, which leaves a blank white box. For frames only, we drop those two rules.
 * The sandbox on the frame still applies, and only https pages the operator typed in are ever framed.
 */
import { embedUrl } from '@shared/web'

export type Headers = Record<string, string[]>

export function relaxFraming(headers: Headers): Headers {
  const out: Headers = {}
  for (const [name, values] of Object.entries(headers)) {
    const n = name.toLowerCase()
    if (n === 'x-frame-options') continue
    if (n === 'content-security-policy' || n === 'content-security-policy-report-only') {
      const cleaned = values
        .map((v) => v.split(';').map((d) => d.trim()).filter((d) => d && !/^frame-ancestors(\s|$)/i.test(d)).join('; '))
        .filter((v) => v.length > 0)
      if (cleaned.length) out[name] = cleaned
      continue
    }
    out[name] = values
  }
  return out
}

/**
 * Round 101 (user: "YouTube can be added and shown, but playback does not work"): YouTube's player (and Vimeo's, for videos
 * limited to some sites) wants to know which site it is embedded in, from the Referer of the frame's request. The installed
 * LeurCast draws its screens from a file:// page, which sends no Referer at all, so YouTube showed "Video player configuration
 * error" (error 153) instead of playing; under `npm run dev` (an http page) it worked. Such requests now name LeurCast's own
 * website. Requests that already carry an https Referer are left as they are.
 */
export const EMBED_REFERER = 'https://leurcast.badua.uk/'
export const EMBED_URLS = [
  'https://www.youtube.com/*', 'https://youtube.com/*', 'https://m.youtube.com/*', 'https://www.youtube-nocookie.com/*',
  'https://player.vimeo.com/*'
]

export function withEmbedReferer(headers: Record<string, string>): Record<string, string> {
  const key = Object.keys(headers).find((k) => k.toLowerCase() === 'referer')
  const cur = key ? headers[key] : ''
  // Round 103: a frame sent from a YouTube page to the player (see youtubePlayerFor) carries YouTube's own page as the Referer,
  // which the player refuses (error 152-4); that one is replaced too.
  if (cur && /^https:\/\//i.test(cur) && !/^https:\/\/(localhost|127\.|\[::1\])/i.test(cur) && !/^https:\/\/([\w-]+\.)?youtube\.com\//i.test(cur)) return headers
  const out = { ...headers }
  if (key) delete out[key]
  out['Referer'] = EMBED_REFERER
  return out
}

/**
 * Round 102 (user: "YouTube still shows a grey screen"): a web page on a slide that fails to load used to leave an empty box with
 * no word of why. The reason is now logged and shown under the preview. Returns the operator's message, or null to say nothing
 * (the main page itself, a load that was simply replaced by another one, or a page that is not https).
 */
export function frameProblem(code: number, desc: string, url: string, isMainFrame: boolean): string | null {
  if (isMainFrame || code === -3 || !/^https:\/\//i.test(url)) return null // -3: ERR_ABORTED (navigated elsewhere)
  let host = url
  try { host = new URL(url).hostname.replace(/^www\./, '') } catch { /* keep the address */ }
  const why = [-100, -101, -102, -104, -105, -106, -109, -111, -130, -137].includes(code) ? 'this computer cannot reach it (no internet, or the network or a proxy blocks it)'
    : code === -20 || code === -27 ? 'the page or the network refused to show it here'
      : code === -7 || code === -118 ? 'it took too long to answer'
        : code === -200 || code === -201 || code === -202 ? 'its security certificate was not accepted (a school or church network filter can cause this)'
          : desc || 'unknown error'
  return `${host} did not load: ${why} (${desc || 'error'} ${code}).`
}

/**
 * Round 103 (user: "I can see the main page of YouTube, but while playing the video it shows a grey box"): YouTube's full watch
 * page crashes the frame's renderer when it loads inside a frame (reproduced in plain Electron too, so not LeurCast's sandbox),
 * and a crashed frame is drawn as a grey box. YouTube's own embedded player plays fine in a frame (Round 101, with the Referer
 * above). So when a frame is about to open a YouTube video page (a link clicked on the YouTube home page or search results, or
 * the site moving there by itself) it is sent to that video's player instead. Returns the player address, or null to leave
 * the address alone (not a YouTube video page, or already the player).
 */
export const YOUTUBE_PAGE_URLS = ['https://www.youtube.com/watch*', 'https://youtube.com/watch*', 'https://m.youtube.com/watch*',
  'https://www.youtube.com/shorts/*', 'https://youtube.com/shorts/*', 'https://m.youtube.com/shorts/*',
  'https://www.youtube.com/live/*', 'https://youtube.com/live/*', 'https://m.youtube.com/live/*']

export function youtubePlayerFor(url: string): string | null {
  let u: URL
  try { u = new URL(url) } catch { return null }
  if (u.protocol !== 'https:' || !/^(www\.|m\.)?youtube\.com$/.test(u.hostname)) return null
  if (u.pathname !== '/watch' && !/^\/(shorts|live)\/[\w-]+\/?$/.test(u.pathname)) return null
  const next = embedUrl(url)
  return next !== url && next.startsWith('https://www.youtube.com/embed/') ? next : null
}
