import { describe, expect, it, vi } from 'vitest'
import { lyricsOf } from '../src/shared/browserOutput'
import { initialStreamProgram, reduceStreamProgram, streamOwnOf, streamVideoEndsIn, streamVideoMedia, streamVideoPos, type StreamProgramState } from '../src/shared/streamProgram'
import { parseStreamProgramCommand, StreamProgramEngine } from '../src/main/streamProgramEngine'
import { RoomFollower, clockAt } from '../src/shared/videoClock'
import type { Slide } from '../src/shared/types'

const video: Slide = { id: 'v', text: '', background: '#000000', action: { type: 'playMedia', asset: { id: 4, kind: 'video', title: 'Intro' } } }
const promo: Slide = { id: 'p', text: 'Youth camp', background: '#203040' }
const info = (id: number) => (id === 4 ? { durMs: 10_000, title: 'Church intro' } : null)
const send = (s: StreamProgramState, now: number, slide = video) => reduceStreamProgram(s, { type: 'send', slide }, { now, videoInfo: info })

describe('Round 143: a video on the stream alone', () => {
  it('starts at 0 on a clock kept in main, with its length and name from the library', () => {
    const s = send(initialStreamProgram, 1000)
    expect(s.mode).toBe('own')
    expect(s.video).toMatchObject({ assetId: 4, title: 'Church intro', playing: true, loop: false, positionMs: 0, at: 1000, durMs: 10_000 })
    expect(streamVideoPos(s.video!, 3500)).toBe(2500)
    expect(streamVideoMedia(s.video, 3500)).toEqual({ assetId: 4, playing: true, loop: false, positionMs: 2500, seekToken: 1, at: 3500 })
    // the stream page gets it with the stream's own content; the audience frame is not involved
    expect(streamOwnOf(s, lyricsOf, 3500)!.media?.positionMs).toBe(2500)
  })
  it('pause keeps the place, play goes on from it, from the start seeks, loop wraps', () => {
    let s = send(initialStreamProgram, 0)
    s = reduceStreamProgram(s, { type: 'video', op: 'pause' }, { now: 4000 })
    expect(s.video).toMatchObject({ playing: false, positionMs: 4000 })
    expect(streamVideoPos(s.video!, 9000)).toBe(4000)
    s = reduceStreamProgram(s, { type: 'video', op: 'play' }, { now: 9000 })
    expect(streamVideoPos(s.video!, 10_000)).toBe(5000)
    const tok = s.video!.seekToken
    s = reduceStreamProgram(s, { type: 'video', op: 'restart' }, { now: 10_000 })
    expect(s.video).toMatchObject({ positionMs: 0, playing: true, seekToken: tok + 1 })
    s = reduceStreamProgram(s, { type: 'video', op: 'loop' }, { now: 10_000 })
    expect(streamVideoPos(s.video!, 23_000)).toBe(3000) // 13 s into a 10 s video that loops
    expect(streamVideoEndsIn(s.video, 23_000)).toBeNull()
  })
  it('ends on time and holds its last picture; play then starts it again', () => {
    let s = send(initialStreamProgram, 0)
    expect(streamVideoEndsIn(s.video, 2000)).toBe(8000)
    expect(reduceStreamProgram(s, { type: 'videoEnded' }, { now: 9000 })).toBe(s) // too early: nothing happens
    expect(streamVideoMedia(s.video, 12_000)).toMatchObject({ playing: false, positionMs: 10_000 }) // past the end: not playing
    s = reduceStreamProgram(s, { type: 'videoEnded' }, { now: 10_050 })
    expect(s.video).toMatchObject({ playing: false, positionMs: 10_000 })
    s = reduceStreamProgram(s, { type: 'video', op: 'play' }, { now: 20_000 })
    expect(s.video).toMatchObject({ playing: true, positionMs: 0, at: 20_000 })
  })
  it('a slide, Follow audience or End Live take the video off the stream', () => {
    const s = send(initialStreamProgram, 0)
    expect(send(s, 100, promo).video).toBeNull()
    expect(reduceStreamProgram(s, { type: 'follow' }).video).toBeNull()
    expect(reduceStreamProgram(initialStreamProgram, { type: 'video', op: 'play' })).toBe(initialStreamProgram)
    expect(send(initialStreamProgram, 0, { ...video, action: { type: 'playMedia', asset: { id: 99, kind: 'video', title: 'Gone' } } })).toBe(initialStreamProgram)
  })
  it('the stream sound follows the same clock as the picture (no drift from a clock kept in main)', () => {
    const s = send(initialStreamProgram, 1000)
    const f = new RoomFollower()
    const c = f.update(streamVideoMedia(s.video, 1000), 10, 1000)!
    expect(c).toMatchObject({ id: 4, p: 0, on: true, dur: 10 })
    // reports later in the video change nothing: the clock already is where the video is
    for (const t of [2000, 5000, 8000]) expect(f.update(streamVideoMedia(s.video, t), 10, t)).toBeNull()
    expect(clockAt(c, 8000)).toBeCloseTo(7, 6)
    // a pause starts a new clock at the paused place
    const p = reduceStreamProgram(s, { type: 'video', op: 'pause' }, { now: 6000 })
    expect(f.update(streamVideoMedia(p.video, 6000), 10, 6000)).toMatchObject({ p: 5, on: false })
  })
  it('the engine ends the video by itself and checks commands', () => {
    vi.useFakeTimers({ now: 0 })
    const seen: string[] = []
    const e = new StreamProgramEngine({ onChange: (st) => seen.push(st.video ? (st.video.playing ? 'playing' : 'stopped') : 'none'), videoInfo: info, now: () => Date.now() })
    e.dispatch({ type: 'send', slide: video })
    vi.advanceTimersByTime(9_900)
    expect(e.get().video?.playing).toBe(true)
    vi.advanceTimersByTime(200)
    expect(e.get().video).toMatchObject({ playing: false, positionMs: 10_000 })
    expect(seen).toEqual(['playing', 'stopped'])
    e.dispose(); vi.useRealTimers()
    expect(parseStreamProgramCommand({ type: 'video', op: 'pause' })).toEqual({ type: 'video', op: 'pause' })
    expect(parseStreamProgramCommand({ type: 'video', op: 'seek' })).toBeNull()
    expect(parseStreamProgramCommand({ type: 'videoEnded' })).toBeNull()
  })
})
