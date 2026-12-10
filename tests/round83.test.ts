import { describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'fs'
import { audienceReadyOnce, releaseIfGone } from '../src/renderer/src/lib/mediaLifecycle'
import { MediaController } from '../src/main/mediaController'
import { DEFAULT_SETTINGS } from '../src/shared/validate'

const fakeVideo = (connected: boolean) => {
  const el = { isConnected: connected, src: 'media://asset/1', pause: vi.fn(), load: vi.fn(), removeAttribute: vi.fn(() => { el.src = '' }) }
  return el
}

describe('Round 83: the video plays under npm run dev (React development mode)', () => {
  it('a video still on the page keeps its file when React only checks the clean-up', () => {
    vi.useFakeTimers()
    const still = fakeVideo(true)
    releaseIfGone(still as unknown as HTMLMediaElement)
    vi.runAllTimers()
    expect(still.removeAttribute).not.toHaveBeenCalled()
    expect(still.src).toBe('media://asset/1')
    const gone = fakeVideo(false)
    releaseIfGone(gone as unknown as HTMLMediaElement)
    vi.runAllTimers()
    expect(gone.removeAttribute).toHaveBeenCalledWith('src')
    expect(gone.load).toHaveBeenCalled()
    vi.useRealTimers()
  })
  it('the screen says "ready" once per page load, so it does not pause its own video', async () => {
    const m = new MediaController(() => undefined)
    m.dispatch({ type: 'load', asset: { id: 7, kind: 'video', title: 'Trailer' }, autoplay: true })
    const ready = vi.fn(async () => m.onAudienceReady(12))
    ;(globalThis as unknown as { window: unknown }).window = { api: { media: { audienceReady: ready } } }
    // Development mode: start-up, clean-up, start-up.
    const a = await audienceReadyOnce()
    const b = await audienceReadyOnce()
    expect(ready).toHaveBeenCalledTimes(1)
    expect(a.playing).toBe(true)
    expect(b.playing).toBe(true)
    expect(m.get().playing).toBe(true)
  })
  it('the audience screen uses both', () => {
    const src = readFileSync('src/renderer/src/audience/Audience.tsx', 'utf8')
    expect(src).toContain('releaseIfGone(el)')
    expect(src).toContain('audienceReadyOnce()')
    expect(src).not.toContain("el.removeAttribute('src')")
    expect(src).not.toContain('window.api.media.audienceReady()')
  })
  it('the Live monitor and stage show the playing video moving again by default', () => {
    expect(DEFAULT_SETTINGS.videoCopies).toBe('auto')
    expect(readFileSync('src/main/settings.ts', 'utf8')).toContain("migrated.r83VideoCopies")
  })
})
