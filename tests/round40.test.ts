import { describe, expect, it } from 'vitest'
import { DEFAULT_STREAM, FramePacer, buildEncoderArgs, buildSenderArgs } from '../src/shared/stream'
import { EMPTY_CLOCK, RESUME_MS, currentClock, endService, itemLive, serviceElapsedMs } from '../src/shared/serviceTiming'
import { countdownLeadMs, countdownStartedAt, elapsedText, isRemoteServiceInput, isServiceStarts, serviceStartsAt, startStep } from '../src/shared/serviceStart'
import { COUNTDOWN_TIMER, countdownTimer, initialOverlay, reduceOverlay, timerText } from '../src/shared/overlays'
import { DEFAULT_COUNTDOWN, isStageElement, parseOverlayCommand, validateSetting } from '../src/shared/validate'
import { stageVisual, BUILTIN_LAYOUTS, SAMPLE_FEED } from '../src/shared/stage'
import { buildStagePayload, stageMediaOf } from '../src/shared/stagePayload'
import type { MediaState, OutputFrame, SlideElement } from '../src/shared/types'
import { DEFAULT_FORMAT } from '../src/shared/format'

const at = (h: number, m: number, s = 0) => new Date(2026, 11, 6, h, m, s).getTime() // Sunday 6 December 2026

describe('round 40: streaming pipeline', () => {
  it('the encoder makes an even frame rate from the painted frames, keeps a one-second buffer like OBS and sends each packet at once', () => {
    const a = buildEncoderArgs(DEFAULT_STREAM, 'linux').join(' ')
    expect(a).toMatch(/-r 30 -fps_mode cfr -g 60/)
    expect(a).toContain(`-bufsize ${DEFAULT_STREAM.videoKbps}k`)
    expect(a).toContain('-flush_packets 1')
    // Round 92: frame n has the time n / fps (the video clock sends exactly fps frames a second); no wall-clock stamps.
    expect(a).toMatch(/-thread_queue_size 16 -f rawvideo/)
    expect(a).not.toContain('use_wallclock_as_timestamps')
    expect(buildSenderArgs('rtmp://a.rtmp.youtube.com/live2', 'K').join(' ')).toContain('-c copy -flush_packets 1')
  })
  it('the pacer sends frames as they are painted, never two inside one frame slot, and holds 60 fps evenly', () => {
    let now = 0
    const sent: number[] = []
    const waits: { fn: () => void; due: number }[] = []
    const p = new FramePacer(60, () => { sent.push(now); return true }, () => 1 as never, () => {}, 100, () => now,
      (fn, ms) => { waits.push({ fn, due: now + ms }); return waits.length as never }, () => {})
    p.start()
    // A page that paints every 16.7 ms with up to 4 ms of jitter.
    for (let i = 0; i < 120; i++) {
      now = Math.round(i * (1000 / 60) + (i % 3 === 1 ? 4 : i % 3 === 2 ? -3 : 0))
      while (waits.length && waits[0].due <= now) { const w = waits.shift()!; const t = now; now = w.due; w.fn(); now = t }
      p.push(new Uint8Array([i]))
    }
    const gaps = sent.slice(1).map((t, i) => t - sent[i])
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(10) // 0.6 of a frame at least
    expect(sent.length).toBeGreaterThanOrEqual(118)
  })
})

describe('round 40: the service clock starts, ends and starts again', () => {
  it('End Live stops the time; a Go Live within three minutes carries on, later it is a new service from zero', () => {
    let c = itemLive(EMPTY_CLOCK, 1, at(10, 0))
    c = itemLive(c, 2, at(10, 20))
    c = endService(c, at(11, 15))
    expect(serviceElapsedMs(c, at(11, 40))).toBe(75 * 60_000) // stands still after the end
    expect(c.spentMs[2]).toBe(55 * 60_000)
    const resumed = itemLive(c, 3, at(11, 15) + RESUME_MS - 1000)
    expect(resumed.startedAt).toBe(at(10, 0)) // End Live by mistake: the same service
    expect(resumed.endedAt).toBeNull()
    const next = itemLive(c, 1, at(18, 0)) // the evening service
    expect(next.startedAt).toBe(at(18, 0))
    expect(next.spentMs).toEqual({})
    expect(serviceElapsedMs(next, at(18, 5))).toBe(5 * 60_000)
  })
  it('a clock from another day is not shown or continued, but a service running past midnight is', () => {
    const old = itemLive(EMPTY_CLOCK, 1, at(10, 0))
    expect(currentClock(endService(old, at(11, 0)), at(10, 0) + 86_400_000)).toBe(EMPTY_CLOCK)
    const late = itemLive(EMPTY_CLOCK, 1, at(23, 30))
    expect(currentClock(late, at(23, 30) + 45 * 60_000)).toBe(late)
    expect(endService(EMPTY_CLOCK, at(10, 0))).toBe(EMPTY_CLOCK) // nothing to end before it starts
  })
})

describe('round 40: the countdown starts by itself from the service start time', () => {
  it('works out today\'s start, only on the service\'s date', () => {
    expect(serviceStartsAt('2026-12-06', '10:00', at(8, 0))).toBe(at(10, 0))
    expect(serviceStartsAt(null, '10:00', at(8, 0))).toBe(at(10, 0)) // no date: every day
    expect(serviceStartsAt('2026-12-13', '10:00', at(8, 0))).toBeNull()
    expect(serviceStartsAt('2026-12-06', undefined, at(8, 0))).toBeNull()
    expect(isServiceStarts({ '12': '09:30' })).toBe(true)
    expect(isServiceStarts({ '12': '9:30' })).toBe(false)
    expect(validateSetting('serviceStarts', { '4': '25:00' }).ok).toBe(false)
    expect(validateSetting('autoCountdown', false).ok).toBe(true)
  })
  it('starts the countdown in its lead time, then the clock at the start, each once', () => {
    const start = at(10, 0), lead = countdownLeadMs({ mode: 'duration', durationSec: 300 })
    const none = { countdown: false, clock: false }
    expect(startStep(start, lead, at(9, 54), none, false)).toBeNull()
    expect(startStep(start, lead, at(9, 55), none, false)).toBe('countdown')
    expect(startStep(start, lead, at(9, 58), { countdown: true, clock: false }, false)).toBeNull()
    expect(startStep(start, lead, at(10, 0), { countdown: true, clock: false }, false)).toBe('clock')
    expect(startStep(start, lead, at(10, 0), { countdown: true, clock: false }, true)).toBeNull() // a Go Live already started it
    expect(startStep(start, lead, at(12, 1), none, false)).toBeNull()
    expect(countdownLeadMs({ mode: 'toTime', durationSec: 0 })).toBe(5 * 60_000)
  })
  it('a countdown started late still reaches zero exactly at the start time', () => {
    const start = at(10, 0), cd = { ...DEFAULT_COUNTDOWN, mode: 'duration' as const, durationSec: 300 }
    const startedAt = countdownStartedAt(start, cd)!
    const cmd = parseOverlayCommand({ type: 'timerStart', id: COUNTDOWN_TIMER, startedAt })!
    expect(cmd).toEqual({ type: 'timerStart', id: COUNTDOWN_TIMER, startedAt })
    const ov = reduceOverlay(initialOverlay, cmd, at(9, 57)) // LeurCast was opened at 9:57
    expect(timerText(countdownTimer(cd), ov, at(9, 57))).toBe('3:00')
    expect(timerText(countdownTimer(cd), ov, at(9, 59, 59))).toBe('0:01')
    // Never in the future, so a start time from a wrong clock cannot make the timer show more than its length.
    const ahead = reduceOverlay(initialOverlay, { type: 'timerStart', id: 'x', startedAt: at(11, 0) }, at(10, 0))
    expect(ahead.timers.x.startedAt).toBe(at(10, 0))
  })
  it('the phones get the same clock, and their own clock being off does not matter', () => {
    expect(isRemoteServiceInput({ name: 'Sunday', startsAt: at(10, 0), startedAt: null, endedAt: null })).toBe(true)
    expect(isRemoteServiceInput({ name: 'Sunday', startsAt: 'soon', startedAt: null, endedAt: null })).toBe(false)
    expect(elapsedText({ startedAt: at(10, 0), endedAt: null }, at(11, 5, 9))).toBe('1:05:09')
    expect(elapsedText({ startedAt: at(10, 0), endedAt: at(11, 0) }, at(12, 0))).toBe('1:00:00')
    expect(elapsedText({ startedAt: null, endedAt: null }, at(12, 0))).toBe('')
  })
})

const frame = (o: Partial<OutputFrame>): OutputFrame => ({ text: '', background: '#000000', format: DEFAULT_FORMAT, media: null, elements: null, black: false, test: false, build: 0, transition: null, ...o })
const elem = (o: Partial<SlideElement>): SlideElement => ({ id: 'e', kind: 'text', x: 0, y: 0, w: 100, h: 100, text: '', ...o } as SlideElement)
const playing: MediaState = { asset: { id: 9, kind: 'video', title: 'Welcome' }, playing: true, volume: 1, muted: false, loop: false, seek: null, positionMs: 12_400, durationMs: 60_000, status: 'playing', error: null }

describe('round 40: pictures, videos and web pages on the stage display', () => {
  it('knows when the slide on air is a picture, a video or a web page, and keeps words for lyrics', () => {
    expect(stageVisual(frame({ text: 'Amazing grace' }), null)).toBe('text')
    expect(stageVisual(frame({ text: 'Amazing grace', media: { assetId: 3, kind: 'image', dim: 30, fit: 'cover' } }), null)).toBe('text') // lyrics over a picture
    expect(stageVisual(frame({ media: { assetId: 3, kind: 'image', dim: 0, fit: 'cover' } }), null)).toBe('slide')
    expect(stageVisual(frame({ media: { assetId: 0, kind: 'motion', motion: 'aurora', dim: 0, fit: 'cover' } }), null)).toBe('slide') // round 197: a still of the loop
    expect(stageVisual(frame({ text: 'Amazing grace', media: { assetId: 0, kind: 'motion', motion: 'aurora', dim: 0, fit: 'cover' } }), null)).toBe('text')
    expect(stageVisual(frame({ elements: [elem({ kind: 'web', text: 'https://www.canva.com/design/x/view' })] }), null)).toBe('slide')
    expect(stageVisual(frame({ elements: [elem({ kind: 'image', assetId: 4 })] }), null)).toBe('slide')
    expect(stageVisual(frame({ text: 'x' }), playing)).toBe('video')
    expect(stageVisual(frame({ media: { assetId: 3, kind: 'image', dim: 0, fit: 'cover' }, black: true }), null)).toBe('text')
    expect(stageVisual(frame({}), { ...playing, status: 'ended' })).toBe('text')
  })
  it('a tablet stage gets the main picture, video (with its position) or web page in every layout\'s Current or Chords box', () => {
    expect(stageMediaOf(frame({}), playing)).toEqual({ kind: 'video', assetId: 9, loop: false, playing: true, positionSec: 12 })
    const web = stageMediaOf(frame({ elements: [elem({ kind: 'image', assetId: 4 }), elem({ kind: 'web', text: 'https://example.com/page' })] }), null)
    expect(web).toMatchObject({ kind: 'web', url: 'https://example.com/page' })
    expect(stageMediaOf(frame({ media: { assetId: 7, kind: 'video', dim: 0, fit: 'cover' } }), null)).toMatchObject({ kind: 'video', assetId: 7, loop: true })
    expect(stageMediaOf(frame({ text: 'words' }), null)).toBeUndefined()
    const visual = stageMediaOf(frame({ media: { assetId: 3, kind: 'image', dim: 0, fit: 'cover' } }), null)!
    for (const l of BUILTIN_LAYOUTS) {
      const p = buildStagePayload({ ...SAMPLE_FEED, chords: '' }, l, initialOverlay, [], at(10, 0), visual) // a picture slide has no chords
      const boxes = p.items.filter((i) => i.media)
      expect(boxes.length, l.name).toBeGreaterThanOrEqual(1)
      expect(boxes.every((b) => b.kind === 'current' || b.kind === 'chords' || b.kind === 'fullSong')).toBe(true)
    }
    // A song's chords stay chords (musicians need them); a box set to words only keeps the words.
    expect(buildStagePayload(SAMPLE_FEED, BUILTIN_LAYOUTS.find((l) => l.id === 'builtin:chords')!, initialOverlay, [], at(10, 0), visual).items.find((i) => i.kind === 'chords')?.mono).toBe(true)
    const own = { ...BUILTIN_LAYOUTS[0], elements: BUILTIN_LAYOUTS[0].elements.map((e) => (e.kind === 'current' ? { ...e, media: false } : e)) }
    expect(buildStagePayload(SAMPLE_FEED, own, initialOverlay, [], at(10, 0), visual).items.some((i) => i.media)).toBe(false)
    expect(isStageElement({ ...BUILTIN_LAYOUTS[0].elements[3], media: false })).toBe(true)
    expect(isStageElement({ ...BUILTIN_LAYOUTS[0].elements[3], media: 'yes' })).toBe(false)
  })
})
