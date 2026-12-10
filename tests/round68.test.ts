import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { SPEED_TESTS, fpsOf, overall, parseSpeedRun, rateFps, rateVideo, result, skipped, speedAdvice, type SpeedContext } from '../src/shared/speedCheck'
import { QUICK_LOWER_ID, QUICK_SIZES, quickLowerThird, quickTextSlide, remember, type QuickItem } from '../src/renderer/src/operator/QuickShow'
import { isMessageDef } from '../src/shared/validate'
import { parseQuickRequest } from '../src/shared/chat'

const src = (p: string): string => readFileSync(p, 'utf8')
const frames = (ms: number, n = 100): number[] => Array.from({ length: n }, () => ms)
const ctx: SpeedContext = { liveCountdowns: 'auto', livePreviews: true, gpuEnabled: true, gpuAccelerated: true, outputWidth: 1920, outputHeight: 1080 }

describe('Round 68: speed and quality check', () => {
  it('has five tests with sensible targets', () => {
    expect(SPEED_TESTS.map((t) => t.id)).toEqual(['slides', 'scene', 'liveFull', 'liveLight', 'video'])
    expect(SPEED_TESTS.find((t) => t.id === 'liveLight')!.target).toBe(30)
  })
  it('frames a second from frame times, ignoring junk', () => {
    expect(fpsOf(frames(1000 / 60))).toBe(60)
    expect(fpsOf([...frames(20, 10), 0, 5000])).toBe(50)
    expect(fpsOf([])).toBe(0)
  })
  it('rates frame rate and stalls', () => {
    expect(rateFps(58, 60)).toBe('good')
    expect(rateFps(58, 60, 400)).toBe('ok')
    expect(rateFps(35, 60)).toBe('ok')
    expect(rateFps(10, 60)).toBe('slow')
    expect(rateFps(29, 30)).toBe('good')
    expect(rateVideo(1)).toBe('good'); expect(rateVideo(5)).toBe('ok'); expect(rateVideo(20)).toBe('slow')
  })
  it('a video result is the worse of smoothness and dropped frames', () => {
    const r = result('video', frames(1000 / 60), { droppedPct: 12.345, note: 'x.mp4' })
    expect(r.status).toBe('slow'); expect(r.droppedPct).toBe(12.3); expect(r.note).toBe('x.mp4')
    expect(result('liveFull', frames(100), { fps: 59 }).fps).toBe(59)
    expect(skipped('video', 'none').status).toBe('skipped')
  })
  it('overall is the worst test that ran', () => {
    expect(overall([result('slides', frames(16.7)), skipped('video', '')])).toBe('good')
    expect(overall([result('slides', frames(16.7)), result('scene', frames(100))])).toBe('slow')
    expect(overall([skipped('video', '')])).toBeNull()
  })
  it('advises Lighter when Full is slow but Lighter is smooth, with an apply button', () => {
    const a = speedAdvice([result('liveFull', frames(50), { fps: 20 }), result('liveLight', frames(33), { fps: 29 })], ctx)
    const live = a.find((x) => x.id === 'live')!
    expect(live.level).toBe('tip'); expect(live.action?.do).toEqual({ kind: 'liveCountdowns', value: 'light' })
  })
  it('warns about a switched-off graphics card and offers to turn it on', () => {
    const a = speedAdvice([result('slides', frames(40))], { ...ctx, gpuEnabled: false, gpuAccelerated: false })
    expect(a[0].id).toBe('gpu'); expect(a[0].action?.do.kind).toBe('gpu')
  })
  it('offers 1080p only when the output is bigger', () => {
    const slow = [result('slides', frames(200))]
    expect(speedAdvice(slow, { ...ctx, outputWidth: 3840, outputHeight: 2160 }).find((x) => x.id === 'slides')?.action?.do).toEqual({ kind: 'output', width: 1920, height: 1080 })
    expect(speedAdvice(slow, ctx).find((x) => x.id === 'slides')?.action).toBeUndefined()
  })
  it('says all good when everything is smooth', () => {
    const all = (['slides', 'scene', 'liveFull'] as const).map((id) => result(id, frames(16.7)))
    expect(speedAdvice([...all, result('liveLight', frames(33.3))], ctx).some((x) => x.id === 'all')).toBe(true)
  })
  it('reads a stored run safely', () => {
    expect(parseSpeedRun(null)).toBeNull()
    expect(parseSpeedRun({ at: 1, results: [{ id: 'slides', status: 'good', fps: 60 }, { id: 'evil', status: 'good' }], width: 1920, height: 1080 })?.results).toHaveLength(1)
  })
  it('is on Settings › Performance and restores the live countdown quality', () => {
    expect(src('src/renderer/src/operator/SettingsPages.tsx')).toContain('<SpeedCheckCard />')
    const s = src('src/renderer/src/operator/SpeedCheck.tsx')
    expect(s).toMatch(/return \(\) => \{ signal\.stop = true; setLiveCountdownQuality\(quality/)
    expect(s).toContain('getVideoPlaybackQuality')
  })
})

describe('Round 68: Quick show lower third and size', () => {
  it('sizes change the slide font, Normal leaves the default', () => {
    expect(QUICK_SIZES.map((s) => s.scale)).toEqual([75, 100, 140, 190])
    expect(quickTextSlide('Hi', '#000').format).toBeUndefined()
    expect(quickTextSlide('Hi', '#000', 140).format?.fontScale).toBe(140)
  })
  it('a lower third is a valid overlay message that stays until hidden', () => {
    const m = quickLowerThird('Welcome\nto church', '#123456', 140)
    expect(isMessageDef(m)).toBe(true)
    expect(m.id).toBe(QUICK_LOWER_ID); expect(m.position).toBe('lower'); expect(m.autoHideSec).toBe(0)
    expect(m.fontScale).toBe(140); expect(m.background).toBe('#123456')
    const t = quickLowerThird('a\nb', '#000', 999, true)
    expect(t.scroll).toBe(true); expect(t.text).toBe('a  •  b'); expect(t.fontScale).toBe(300)
  })
  it('recent items keep lower thirds apart from slides', () => {
    const lower: QuickItem = { kind: 'text', label: 'Hi', lower: quickLowerThird('Hi', '#000') } as QuickItem
    const slide: QuickItem = { kind: 'text', label: 'Hi', slide: quickTextSlide('Hi', '#000') } as QuickItem
    expect(remember(remember([], slide), lower)).toHaveLength(2)
  })
})

describe('Round 68: Quick show from the phone', () => {
  it('full is only taken when it is exactly true', () => {
    expect(parseQuickRequest({ text: 'Hi', full: true })?.full).toBe(true)
    expect(parseQuickRequest({ text: 'Hi', full: 'yes' })?.full).toBeUndefined()
  })
  it('the phone has the button, the server relays it, the operator puts it live', () => {
    expect(src('src/main/web/pages.ts')).toContain('id="qFull"')
    expect(src('src/main/network.ts')).toMatch(/if \(q\.full\) \{ this\.d\.relay\(\{ type: 'quickShow'/)
    expect(src('src/renderer/src/operator/Operator.tsx')).toMatch(/c\.type === 'quickShow'\) \{ rememberBeforeQuick\(s\.live\.current\); s\.goLiveSlide\(quickTextSlide/)
  })
})
