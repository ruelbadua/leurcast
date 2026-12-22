/**
 * Round 146: where the app's drawing code finds its files. In LeurCast's own windows they come from the media:// scheme. The
 * stream page's countdown frame (streamCountdown/main.tsx) draws the same components from LeurCast's web server instead, and sets
 * a map from media://… to its own addresses. Everything else keeps the identity.
 */
let map: (url: string) => string = (u) => u

export function setMediaMap(f: (url: string) => string): void { map = f }
export const mapMedia = (url: string): string => map(url)
