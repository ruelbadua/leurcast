import { useMemo } from 'react'

/**
 * Round 146: where the app's drawing code finds its files. In LeurCast's own windows they come from the media:// scheme. The
 * stream page's countdown frame (streamCountdown/main.tsx) draws the same components from LeurCast's web server instead, and sets
 * a map from media://… to its own addresses. Everything else keeps the identity.
 */
let map: (url: string) => string = (u) => u

export function setMediaMap(f: (url: string) => string): void { map = f }

// Round 176: a file replaced while LeurCast runs gets another address. A video player keeps a file's content by its address, and went on
// playing the old video on the audience screen.
let replaced: Record<number, number> = {}
export function setReplacedFiles(all: Record<number, number>): void { replaced = all }
export const mapMedia = (url: string): string => {
  const m = /^media:\/\/(?:asset|preview)\/(\d+)$/.exec(url)
  const n = m ? replaced[Number(m[1])] : 0
  return map(n ? `${url}?v=${n}` : url)
}

/** The address for a player on a live screen: a file replaced while it plays is used the next time, not by starting the present one again. */
// eslint-disable-next-line react-hooks/exhaustive-deps
export const useSteadySrc = (src: string): string => useMemo(() => src, [src.replace(/\?v=\d+$/, '')])
