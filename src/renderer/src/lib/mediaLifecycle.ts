import type { MediaState } from '@shared/types'

// Round 83: the audience screen's video lifecycle, safe under React's development mode (npm run dev). StrictMode runs each
// component's start-up, clean-up and start-up again on purpose; both helpers below must give the same result either way.

/**
 * Round 83: the main screen says "ready" once per page load. A second "ready" from the same page means it reloaded, which pauses the
 * video; React's development mode (npm run dev) runs this start-up twice, so the screen paused its own video as it opened.
 */
let readyOnce: Promise<MediaState> | null = null
export function audienceReadyOnce(): Promise<MediaState> {
  if (!readyOnce) readyOnce = window.api.media.audienceReady()
  return readyOnce
}

/** Round 83: frees a video's decoder and buffered frames, but only once it is no longer on the page. */
export function releaseIfGone(el: HTMLMediaElement): void {
  setTimeout(() => {
    if (el.isConnected) return // still on screen: React only checked the clean-up (development mode)
    try { el.pause(); el.removeAttribute('src'); el.load() } catch { /* already gone */ }
  }, 0)
}
