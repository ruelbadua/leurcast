import type { MediaCommand, MediaRef, MediaReport, MediaState } from './types'

export const initialMedia: MediaState = {
  asset: null, playing: false, volume: 1, muted: false, loop: false, seek: null,
  positionMs: 0, durationMs: 0, status: 'idle', error: null
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))

/** What the operator wants. The audience screen follows and reports back (see applyReport). */
export function reduceMedia(s: MediaState, c: MediaCommand): MediaState {
  switch (c.type) {
    case 'load':
      // Loading always starts from the beginning, even if the same file is already loaded (the seek token moves on so the screen notices).
      return { ...initialMedia, volume: s.volume, muted: s.muted, loop: s.loop, asset: c.asset, playing: c.autoplay, status: 'loading', seek: { ms: 0, token: (s.seek?.token ?? 0) + 1 } }
    case 'stop':
      return { ...initialMedia, volume: s.volume, muted: s.muted, loop: s.loop }
    case 'play':
      if (!s.asset) return s
      // Playing a finished file starts it again from the beginning.
      return s.status === 'ended'
        ? { ...s, playing: true, positionMs: 0, status: 'loading', seek: { ms: 0, token: (s.seek?.token ?? 0) + 1 } }
        : { ...s, playing: true }
    case 'pause':
      return s.asset ? { ...s, playing: false } : s
    case 'seek': {
      if (!s.asset) return s
      const max = s.durationMs > 0 ? s.durationMs : Number.MAX_SAFE_INTEGER
      const ms = clamp(c.ms, 0, max)
      return { ...s, seek: { ms, token: (s.seek?.token ?? 0) + 1 }, positionMs: ms }
    }
    case 'volume': return { ...s, volume: clamp(c.value, 0, 1) }
    case 'mute': return { ...s, muted: c.muted }
    case 'loop': return { ...s, loop: c.loop }
  }
}

/** Round 77: a second in which the audience screen dropped this share of its frames or more counts as struggling. */
export const HEAVY_DROP_RATE = 0.25

export function applyReport(s: MediaState, r: MediaReport): MediaState {
  if (!s.asset) return s
  const failed = r.status === 'error'
  const rate = typeof r.dropRate === 'number' ? r.dropRate : undefined
  const heavy = !!s.heavy || (rate !== undefined && r.status === 'playing' && rate >= HEAVY_DROP_RATE && (s.dropRate ?? 0) >= HEAVY_DROP_RATE)
  return {
    ...s, ...(rate !== undefined ? { dropRate: rate } : {}), ...(heavy ? { heavy: true } : {}), positionMs: r.positionMs, durationMs: r.durationMs > 0 ? r.durationMs : s.durationMs, status: r.status, error: failed ? r.error : null,
    playing: failed || r.status === 'ended' ? false : s.playing
  }
}

/** If the audience screen reloads, media never restarts by itself: it comes back paused at the same place. */
/** Round 80: a video on the audience screen counts as on air (the top bar, End Live, the Live monitor), like a slide. Music does not. */
/** Round 81: a service item whose video is on the audience screen now: it is live (a video item puts no slide up), not "last". */
export function itemShowsVideo(it: { type: string; refId: number | null } | undefined, videoAssetId: number | null): boolean {
  return !!it && videoAssetId != null && it.type === 'media' && it.refId === videoAssetId
}

/**
 * Round 84: which service item reads LIVE. A playing video covers the whole screen, so while one is on air only the video's own
 * item is live: the slide underneath (from an earlier item) is hidden and no longer marked, which showed two LIVE items.
 */
export function itemLive(it: { id: number; type: string; refId: number | null } | undefined, liveSlideId: string | null | undefined, videoAssetId: number | null): boolean {
  if (!it) return false
  if (videoAssetId != null) return itemShowsVideo(it, videoAssetId)
  return !!liveSlideId && liveSlideId.startsWith(`${it.id}:`)
}

export function videoOnAir(m: MediaState | null | undefined): boolean {
  return m?.asset?.kind === 'video'
}

export function pauseForReload(s: MediaState): MediaState {
  // Round 81: the reloaded screen opens the file where it was (a fresh seek), not at an older jump the new page would replay.
  return s.asset ? { ...s, playing: false, status: s.status === 'error' ? 'error' : 'paused', seek: { ms: Math.max(0, s.positionMs || 0), token: (s.seek?.token ?? 0) + 1 } } : s
}

/**
 * Round 81: the audience screen's page crashed and was reloaded by LeurCast (not by someone pressing Ctrl+R). A video that was
 * playing carries on from where it was, instead of leaving the projector black and paused in the middle of a service.
 */
export function resumeAfterCrash(s: MediaState): MediaState {
  if (!s.asset) return s
  if (!s.playing || s.status === 'error' || s.status === 'ended') return pauseForReload(s)
  const ms = Math.max(0, s.positionMs || 0)
  return { ...s, status: 'loading', seek: { ms, token: (s.seek?.token ?? 0) + 1 } }
}

export function parseMediaCommand(x: unknown): MediaCommand | null {
  if (typeof x !== 'object' || x === null) return null
  const c = x as Record<string, unknown>
  const num = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi
  switch (c.type) {
    case 'play': case 'pause': case 'stop': return { type: c.type }
    case 'seek': return num(c.ms, 0, 1e10) ? { type: 'seek', ms: c.ms } : null
    case 'volume': return num(c.value, 0, 1) ? { type: 'volume', value: c.value } : null
    case 'mute': return typeof c.muted === 'boolean' ? { type: 'mute', muted: c.muted } : null
    case 'loop': return typeof c.loop === 'boolean' ? { type: 'loop', loop: c.loop } : null
    case 'load': {
      const a = c.asset as Record<string, unknown> | undefined
      const ok = a && typeof a.id === 'number' && Number.isInteger(a.id) && a.id > 0 && (a.kind === 'video' || a.kind === 'audio')
        && typeof a.title === 'string' && a.title.length <= 200
      return ok && typeof c.autoplay === 'boolean' ? { type: 'load', asset: a as unknown as MediaRef, autoplay: c.autoplay } : null
    }
    default: return null
  }
}

export function parseMediaReport(x: unknown): MediaReport | null {
  if (typeof x !== 'object' || x === null) return null
  const r = x as Record<string, unknown>
  const statuses = ['idle', 'loading', 'playing', 'paused', 'ended', 'error']
  const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 1e10
  if (!num(r.positionMs) || !num(r.durationMs) || typeof r.status !== 'string' || !statuses.includes(r.status)) return null
  if (r.error !== null && !(typeof r.error === 'string' && r.error.length <= 300)) return null
  if (r.dropRate !== undefined && !(typeof r.dropRate === 'number' && Number.isFinite(r.dropRate) && r.dropRate >= 0 && r.dropRate <= 1)) return null
  return r as unknown as MediaReport
}
