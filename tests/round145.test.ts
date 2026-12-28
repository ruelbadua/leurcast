import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { parseRemoteCommand } from '../src/shared/remote'
import { commandFromPath, CONTROL_EXAMPLES } from '../src/shared/controlApi'
import { commandPermission } from '../src/shared/remoteUsers'
import { initialStreamProgram, reduceStreamProgram, remoteStreamContent, streamContentCommand, streamOwnOf } from '../src/shared/streamProgram'
import { browserCountdown, countdownFallback, countdownOnAudience, countdownText } from '../src/shared/streamCountdown'
import { isStreamScene, isStreamScenes, newScene, sceneSteps, videoSlide, type SceneResolver, type StreamScene } from '../src/shared/streamScenes'
import { buildBrowserOutput } from '../src/shared/browserOutput'
import { DEFAULT_COUNTDOWN, validateSetting } from '../src/shared/validate'
import { initialLive } from '../src/shared/liveReducer'
import { COUNTDOWN_PROP, COUNTDOWN_TIMER } from '../src/shared/overlays'
import { StreamProgramEngine, parseStreamProgramCommand, SCENE_VIDEO_UNKNOWN_MS } from '../src/main/streamProgramEngine'
import { outputPage } from '../src/main/web/pages'
import type { OverlayState, Slide } from '../src/shared/types'

const overlay = (timers: OverlayState['timers'] = {}, props: string[] = []): OverlayState => ({ props, timers, messages: [], revision: 1 } as unknown as OverlayState)
const ann = (n: number): Slide => ({ id: `a${n}`, text: `Announcement ${n}`, background: '#102030' })
const web: Slide = { id: 'w', text: '', background: '#000000', elements: [{ id: 'e', kind: 'web', x: 0, y: 0, w: 100, h: 100, text: 'https://example.org' }] } as Slide
const resolver = (over: Partial<SceneResolver> = {}): SceneResolver => ({
  slides: (id) => (id === 7 ? [ann(1), ann(2), web] : null),
  video: (id) => (id === 4 ? { title: 'Promo' } : null),
  problem: (s) => (s.elements?.some((e) => e.kind === 'web') ? 'web' : null),
  ...over
})
const scene: StreamScene = {
  id: 'sc-1', name: 'Welcome', followAtZero: true,
  items: [{ kind: 'countdown', seconds: 10 }, { kind: 'video', assetId: 4, title: 'Promo' }, { kind: 'slides', presentationId: 7, title: 'News', seconds: 5 }]
}

describe('Round 145: the countdown screen on the stream page', () => {
  it('reads the countdown screen and its timer as the page draws it', () => {
    const cd = { ...DEFAULT_COUNTDOWN, mode: 'duration' as const, durationSec: 300, caption: 'Starting soon', bgColor: '#e01010', bgColor2: null, bgAssetId: null, bgMotion: null, design: null }
    const stopped = browserCountdown(cd, overlay(), 1_000)
    expect(stopped).toMatchObject({ mode: 'duration', ms: 300_000, running: false, started: false, caption: 'Starting soon', bg: '#e01010', assetId: null, motion: null, fallback: null })
    const run = browserCountdown(cd, overlay({ [COUNTDOWN_TIMER]: { status: 'running', startedAt: 0, elapsedMs: 0 } }), 61_000)
    expect(run).toMatchObject({ ms: 239_000, running: true, started: true })
    expect(countdownText(run, run.ms)).toBe('3:59')
    expect(countdownText(run, 1)).toBe('0:01') // rounds up: 0:00 only at the end
    expect(countdownText(run, -12_000)).toBe('-0:12')
    expect(countdownText(run, 3_725_000)).toBe('1:02:05')
    expect(countdownText({ mode: 'clock', clock: '9:58 AM' }, 0)).toBe('9:58 AM')
  })
  it('a blend, a picture or a loop behind it; a design or a camera falls back to the plain look, and says so', () => {
    const base = { ...DEFAULT_COUNTDOWN, design: null, bgCamera: null, bgMotion: null }
    expect(browserCountdown({ ...base, bgColor: '#000000', bgColor2: '#ffffff', bgGradient: { type: 'linear', angle: 90, color3: null, animate: true } }, overlay(), 0)).toMatchObject({ bg: 'linear-gradient(90deg, #000000, #ffffff)', animateBlend: true })
    expect(browserCountdown({ ...base, bgAssetId: 12, bgKind: 'video', bgDim: 40 }, overlay(), 0)).toMatchObject({ assetId: 12, assetKind: 'video', dim: 40 })
    expect(browserCountdown({ ...base, bgAssetId: 12, bgDim: 40, bgMotion: 'aurora' }, overlay(), 0)).toMatchObject({ motion: 'aurora', assetId: null })
    expect(countdownFallback({ ...base, design: 'neon' })).toMatch(/plain look/)
    expect(countdownFallback({ ...base, bgCamera: { kind: 'camera' } as never })).toBeNull() // Round 147: the stream draws the camera too
    expect(browserCountdown({ ...base, bgCamera: { kind: 'camera' } as never, bgAssetId: 3 }, overlay(), 0).assetId).toBeNull()
    expect(browserCountdown({ ...base, fontFamily: 'Inter"<x>' }, overlay(), 0).font).toBe('Interx')
  })
  it('is on the audience screen while it shows it, and not for the stage only', () => {
    expect(countdownOnAudience(overlay({}, [COUNTDOWN_PROP]), { ...DEFAULT_COUNTDOWN, showOn: 'both' })).toBe(true)
    expect(countdownOnAudience(overlay({}, [COUNTDOWN_PROP]), { ...DEFAULT_COUNTDOWN, showOn: 'stage' })).toBe(false)
    expect(countdownOnAudience(overlay({}, []), DEFAULT_COUNTDOWN)).toBe(false)
  })
  it('goes to the pages: for the audience while it shows it, and inside the stream\'s own content when the stream shows its own', () => {
    const cd = browserCountdown(DEFAULT_COUNTDOWN, overlay(), 0)
    const o = { transitionType: 'cut' as const, transitionMs: 0, width: 1920, height: 1080 }
    expect(buildBrowserOutput(initialLive, overlay(), { ...o, countdown: cd, countdownOnAudience: true }).countdown).toEqual(cd)
    expect(buildBrowserOutput(initialLive, overlay(), { ...o, countdown: cd, countdownOnAudience: false }).countdown).toBeUndefined()
    const own = streamOwnOf(reduceStreamProgram(initialStreamProgram, { type: 'countdown' }), () => '')!
    expect(own.countdown).toBe(true)
    const b = buildBrowserOutput(initialLive, overlay(), { ...o, countdown: cd, countdownOnAudience: false, streamOwn: own })
    expect(b.streamOwn?.countdown).toEqual(cd)
    expect(b.countdown).toBeUndefined()
    const plain = buildBrowserOutput(initialLive, overlay(), { ...o, countdown: cd, streamOwn: streamOwnOf(reduceStreamProgram(initialStreamProgram, { type: 'send', slide: ann(1) }), () => '')! })
    expect(plain.streamOwn && 'countdown' in plain.streamOwn).toBe(false)
  })
  it('the page has the countdown layer, its keyframes and no inline style attributes', () => {
    const html = outputPage('n0nce')
    expect(html).toContain('<div id="cd"></div></div><div id="lay"></div><div id="props"></div>') // Round 146: inside the program box, under the layout layers
    expect(html).toContain('@keyframes cd-pulse')
    expect(html).toContain('function drawCountdown(c)')
    expect(html).toContain("drawCountdown(o.frame.black||transparent?null:(o.countdown||null))")
    expect(html).not.toMatch(/<[^>]+ style="/)
  })
})

describe('Round 145: the countdown screen as the stream\'s own content', () => {
  it('switches to own, with nothing behind it; a slide or Follow audience replaces it', () => {
    const s = reduceStreamProgram(initialStreamProgram, { type: 'countdown' })
    expect(s).toMatchObject({ mode: 'own', countdown: true, video: null })
    expect(s.live.current).toBeNull()
    expect(reduceStreamProgram(s, { type: 'countdown' })).toBe(s)
    expect(reduceStreamProgram(s, { type: 'send', slide: ann(1) }).countdown).toBe(false)
    expect(reduceStreamProgram(s, { type: 'follow' })).toMatchObject({ mode: 'follow', countdown: false, scene: null })
    const black = reduceStreamProgram(s, { type: 'black' })
    expect(black.live.black).toBe(true)
    expect(reduceStreamProgram(black, { type: 'countdown' })).toBe(black) // already the countdown: black stays until lifted
    expect(remoteStreamContent(s, 0)).toMatchObject({ mode: 'own', countdown: true, label: 'Countdown screen' })
  })
  it('phones, the Control API and Companion: countdown, stop scene, play a scene', () => {
    for (const op of ['countdown', 'stopScene']) expect(parseRemoteCommand({ type: 'streamContent', op })).toEqual({ type: 'streamContent', op })
    expect(parseRemoteCommand({ type: 'streamScene', id: 'sc-1' })).toEqual({ type: 'streamScene', id: 'sc-1' })
    expect(parseRemoteCommand({ type: 'streamScene', id: '../x' })).toBeNull()
    expect(commandFromPath(['stream-content', 'stop-scene'])).toEqual({ type: 'streamContent', op: 'stopScene' })
    expect(commandFromPath(['stream-scene', 'sc-1'])).toEqual({ type: 'streamScene', id: 'sc-1' })
    expect(commandPermission({ type: 'streamScene', id: 'sc-1' })).toBe('screen')
    expect(streamContentCommand('countdown', initialStreamProgram)).toEqual({ type: 'countdown' })
    expect(streamContentCommand('stopScene', initialStreamProgram)).toBeInstanceOf(Error)
    expect(CONTROL_EXAMPLES.some((e) => e.path.startsWith('stream-scene/'))).toBe(true)
    expect(parseStreamProgramCommand({ type: 'scene', id: 'sc-1' })).toEqual({ type: 'scene', id: 'sc-1' })
    expect(parseStreamProgramCommand({ type: 'countdown' })).toEqual({ type: 'countdown' })
    expect(parseStreamProgramCommand({ type: 'sceneInfo', scene: null })).toBeNull() // only the engine says where its scene is
  })
})

describe('Round 145: saved scenes', () => {
  it('checks scenes as settings', () => {
    expect(isStreamScene(scene)).toBe(true)
    expect(isStreamScene({ ...scene, name: '  ' })).toBe(false)
    expect(isStreamScene({ ...scene, items: [{ kind: 'countdown', seconds: 1 }] })).toBe(false)
    expect(isStreamScene({ ...scene, items: [{ kind: 'video', assetId: 4, title: 'x', extra: 1 }] })).toBe(false)
    expect(isStreamScenes([scene, scene])).toBe(false) // the same id twice
    expect(validateSetting('streamScenes', [scene]).ok).toBe(true)
    expect(validateSetting('streamScenes', [{ ...scene, id: 'a b' }]).ok).toBe(false)
    const n = newScene([scene, { ...scene, id: 'x', name: 'Pre-service 3' }], () => 'new-1')
    expect(n).toMatchObject({ id: 'new-1', name: 'Pre-service 4', followAtZero: true })
  })
  it('steps: the countdown, the video to its end, each slide; deleted things and web pages are left out and named', () => {
    const { steps, skipped } = sceneSteps(scene, resolver())
    expect(steps.map((s) => s.kind)).toEqual(['countdown', 'video', 'slide', 'slide'])
    expect(steps[1]).toMatchObject({ kind: 'video', label: 'Promo', slide: videoSlide(4, 'Promo') })
    expect(steps[2]).toMatchObject({ ms: 5000, label: 'News 1/3' })
    expect(skipped).toEqual(['1 slide(s) of "News" with a web page'])
    const gone = sceneSteps(scene, resolver({ slides: () => null, video: () => null }))
    expect(gone.steps.map((s) => s.kind)).toEqual(['countdown'])
    expect(gone.skipped).toHaveLength(2)
  })
})

describe('Round 145: the engine plays a scene on the stream', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(0) })
  afterEach(() => { vi.useRealTimers() })
  const make = (left: { v: number | null } = { v: null }, sc: StreamScene = scene) => {
    const started: string[] = []
    const logs: string[] = []
    const e = new StreamProgramEngine({
      onChange: () => {}, now: () => Date.now(),
      videoInfo: (id) => (id === 4 ? { durMs: 3_000, title: 'Promo' } : null),
      scene: (id) => (id === sc.id ? sc : null), resolver: resolver(),
      countdownLeft: () => left.v, startCountdown: () => { started.push('cd') }, log: (_l, m) => { logs.push(m) }
    })
    return { e, started, logs, left }
  }
  it('countdown, then the video until it ends, then each slide, then round again', () => {
    const { e, started } = make()
    e.dispatch({ type: 'scene', id: 'sc-1' })
    expect(started).toEqual(['cd'])
    expect(e.get()).toMatchObject({ mode: 'own', countdown: true, scene: { name: 'Welcome', step: 1, steps: 4, label: 'Countdown' } })
    vi.advanceTimersByTime(10_000)
    expect(e.get().video).toMatchObject({ assetId: 4, playing: true })
    expect(e.get().scene?.step).toBe(2)
    vi.advanceTimersByTime(3_100) // the video ends: on to the slides
    expect(e.get().video).toBeNull()
    expect(e.get().live.current?.text).toBe('Announcement 1')
    vi.advanceTimersByTime(5_000)
    expect(e.get().live.current?.text).toBe('Announcement 2')
    vi.advanceTimersByTime(5_000)
    expect(e.get()).toMatchObject({ countdown: true, scene: { step: 1 } }) // round again
    e.dispose()
  })
  it('stops when the operator sends something else, follows the audience, or presses Stop scene; black does not stop it', () => {
    const { e } = make()
    e.dispatch({ type: 'scene', id: 'sc-1' })
    e.dispatch({ type: 'black' })
    expect(e.get().scene).not.toBeNull()
    e.dispatch({ type: 'send', slide: ann(9) })
    expect(e.get()).toMatchObject({ scene: null, mode: 'own' })
    vi.advanceTimersByTime(60_000)
    expect(e.get().live.current?.text).toBe('Announcement 9') // the scene no longer moves the stream
    e.dispatch({ type: 'scene', id: 'sc-1' })
    e.dispatch({ type: 'stopScene' })
    expect(e.get()).toMatchObject({ scene: null, countdown: true }) // keeps what it shows
    e.dispatch({ type: 'scene', id: 'sc-1' })
    e.dispatch({ type: 'follow' })
    expect(e.get()).toMatchObject({ scene: null, mode: 'follow' })
    e.dispose()
  })
  it('follows the audience screen when the countdown reaches zero (once, not when a countdown to a time goes on to the next day)', () => {
    const t = make({ v: 2_000 })
    t.e.dispatch({ type: 'scene', id: 'sc-1' })
    vi.advanceTimersByTime(300)
    t.left.v = 0
    vi.advanceTimersByTime(300)
    expect(t.e.get()).toMatchObject({ mode: 'follow', scene: null })
    expect(t.logs.some((m) => /reached zero/.test(m))).toBe(true)
    t.e.dispose()
    const u = make({ v: 900 })
    u.e.dispatch({ type: 'scene', id: 'sc-1' })
    vi.advanceTimersByTime(300)
    u.left.v = 0
    vi.advanceTimersByTime(300)
    expect(u.e.get().mode).toBe('follow')
    u.e.dispatch({ type: 'scene', id: 'sc-1' }) // played again while it stands at zero, and six hours later
    vi.advanceTimersByTime(300)
    u.left.v = 64_800_000
    vi.advanceTimersByTime(300)
    expect(u.e.get().scene).not.toBeNull()
    u.e.dispose()
    const v = make({ v: 2_000 }, { ...scene, followAtZero: false })
    v.e.dispatch({ type: 'scene', id: 'sc-1' })
    vi.advanceTimersByTime(300)
    v.left.v = 0
    vi.advanceTimersByTime(300)
    expect(v.e.get().scene).not.toBeNull()
    v.e.dispose()
  })
  it('refuses a scene that is gone or has nothing to play, and moves on from a video of unknown length', () => {
    const { e } = make()
    expect(() => e.dispatch({ type: 'scene', id: 'nope' })).toThrow(/not saved/)
    const empty = make({ v: null }, { ...scene, items: [] })
    expect(() => empty.e.dispatch({ type: 'scene', id: 'sc-1' })).toThrow(/empty/)
    const only = new StreamProgramEngine({
      onChange: () => {}, now: () => Date.now(), videoInfo: () => ({ durMs: 0, title: 'Promo' }),
      scene: () => ({ ...scene, items: [{ kind: 'video', assetId: 4, title: 'Promo' }, { kind: 'countdown', seconds: 10 }] }), resolver: resolver()
    })
    only.dispatch({ type: 'scene', id: 'sc-1' })
    expect(only.get().video?.assetId).toBe(4)
    vi.advanceTimersByTime(SCENE_VIDEO_UNKNOWN_MS + 10)
    expect(only.get().countdown).toBe(true)
    only.dispose()
  })
})
