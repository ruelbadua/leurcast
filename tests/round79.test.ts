import { describe, expect, it, vi, afterEach } from 'vitest'
import { DEFAULT_SETTINGS } from '../src/shared/validate'
import { profileEffects } from '../src/shared/performance'
import { videoCopyStill } from '../src/shared/mediaFollow'
import { MIN_FRAMES, measureFrames } from '../src/shared/speedCheck'
import { SettingsStore } from '../src/main/settings'
import { testDb } from './helpers'

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

describe('Round 79: the speed check always finishes', () => {
  it('ends on time even when the window never draws a frame', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('requestAnimationFrame', () => 0) // a minimised or covered window: no frames at all
    const p = measureFrames(3500, { stop: false })
    await vi.advanceTimersByTimeAsync(4300)
    const times = await p
    expect(times.length).toBeLessThan(MIN_FRAMES)
  })

  it('collects frame times while the window draws, and stops when asked', async () => {
    vi.useFakeTimers()
    let t = 0
    vi.stubGlobal('requestAnimationFrame', (cb: (now: number) => void) => setTimeout(() => { t += 16; cb(performance.now() + t) }, 16))
    const signal = { stop: false }
    const p = measureFrames(10_000, signal)
    await vi.advanceTimersByTimeAsync(500)
    signal.stop = true
    await vi.advanceTimersByTimeAsync(100)
    const times = await p
    expect(times.length).toBeGreaterThanOrEqual(MIN_FRAMES)
  })
})

describe('Round 79: lighter defaults for the operator screen', () => {
  it('starts with still previews and a still copy of the playing video', () => {
    expect(DEFAULT_SETTINGS.livePreviews).toBe(false)
    expect(DEFAULT_SETTINGS.videoCopies).toBe('auto') // Round 83: plays, and turns to a still if the audience screen struggles
    expect(videoCopyStill('still', { heavy: false })).toBe(true)
    expect(videoCopyStill('always', { heavy: true })).toBe(false)
  })

  it('only Best quality moves the previews', () => {
    expect(profileEffects('quality').livePreviews).toBe(true)
    expect(profileEffects('balanced')).toEqual({ livePreviews: false, reduceMotion: false })
    expect(profileEffects('saver')).toEqual({ livePreviews: false, reduceMotion: true })
  })

  it('moves an older installation over once, and keeps a later choice', () => {
    const db = testDb()
    const put = (k: string, v: unknown) => db.prepare('INSERT OR REPLACE INTO settings(key, value, updated_at) VALUES (?, ?, ?)').run(k, JSON.stringify(v), 'x')
    put('livePreviews', true); put('videoCopies', 'auto')
    const s = new SettingsStore(db)
    expect(s.get('livePreviews')).toBe(false)
    expect(s.get('videoCopies')).toBe('auto') // Round 79 made it a still; Round 83 moves a still back to "auto" once
    s.set('livePreviews', true); s.set('videoCopies', 'still')
    const again = new SettingsStore(db)
    expect(again.get('livePreviews')).toBe(true)
    expect(again.get('videoCopies')).toBe('still') // a choice made afterwards is kept
  })

  it('leaves Best quality and "always" alone', () => {
    const db = testDb()
    const put = (k: string, v: unknown) => db.prepare('INSERT OR REPLACE INTO settings(key, value, updated_at) VALUES (?, ?, ?)').run(k, JSON.stringify(v), 'x')
    put('livePreviews', true); put('videoCopies', 'always'); put('performance', { ...DEFAULT_SETTINGS.performance, profile: 'quality' })
    const s = new SettingsStore(db)
    expect(s.get('livePreviews')).toBe(true)
    expect(s.get('videoCopies')).toBe('always')
  })
})
