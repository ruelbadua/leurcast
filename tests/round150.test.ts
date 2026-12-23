import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { isStreamSceneItem, isStreamScene, sceneSteps, type SceneResolver, type StreamScene } from '../src/shared/streamScenes'
import { StreamProgramEngine } from '../src/main/streamProgramEngine'
import { streamOwnOf } from '../src/shared/streamProgram'
import { effectFor, type ProgramKey } from '../src/shared/streamTransition'
import { CAMERA_LAYOUTS, cameraRects, DEFAULT_CAMERA, DEFAULT_EQUAL_BG, equalRects, isCameraScene, type CameraScene } from '../src/shared/camera'
import { browserCameraOf, buildBrowserOutput } from '../src/shared/browserOutput'
import { sameCameraPlace } from '../src/main/webMirror'
import { initialLive } from '../src/shared/liveReducer'
import { validateSetting } from '../src/shared/validate'
import { outputPage } from '../src/main/web/pages'
import type { Slide } from '../src/shared/types'

const src = (p: string): string => readFileSync(join(__dirname, '..', p), 'utf8')
const ann = (n: number): Slide => ({ id: `a${n}`, text: `Announcement ${n}`, background: '#102030' })
const resolver = (): SceneResolver => ({ slides: (id) => (id === 7 ? [ann(1), ann(2)] : null), video: (id) => (id === 4 ? { title: 'Promo' } : null), problem: () => null })
const scene: StreamScene = {
  id: 'sc-1', name: 'Welcome', followAtZero: true,
  items: [
    { kind: 'countdown', seconds: 10, transition: { type: 'crossfade', ms: 750 } },
    { kind: 'video', assetId: 4, title: 'Promo', transition: { type: 'zoom', ms: 1000 } },
    { kind: 'slides', presentationId: 7, title: 'News', seconds: 5, transition: { type: 'slide', ms: 500 } }
  ]
}

describe('Round 150: a transition for each step of a scene', () => {
  it('a step may carry its own transition; a wrong one is refused; old scenes without one still load', () => {
    expect(isStreamSceneItem({ kind: 'countdown', seconds: 10, transition: { type: 'crossfade', ms: 750 } })).toBe(true)
    expect(isStreamSceneItem({ kind: 'countdown', seconds: 10 })).toBe(true)
    expect(isStreamSceneItem({ kind: 'countdown', seconds: 10, transition: { type: 'spin', ms: 750 } })).toBe(false)
    expect(isStreamSceneItem({ kind: 'countdown', seconds: 10, extra: 1 })).toBe(false)
    expect(isStreamScene(scene)).toBe(true)
    expect(validateSetting('streamScenes', [scene])).toEqual({ ok: true })
  })
  it('the steps keep the transition of their item, every slide of a presentation too', () => {
    const st = sceneSteps(scene, resolver()).steps
    expect(st.map((s) => s.transition?.type)).toEqual(['crossfade', 'zoom', 'slide', 'slide'])
  })
  describe('the engine', () => {
    beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(0) })
    afterEach(() => { vi.useRealTimers() })
    it('the step’s transition is in the same change as its content (the page picks it from that change)', () => {
      const seen: { step?: number; tr?: string; text?: string; video?: boolean; cd?: boolean }[] = []
      const e = new StreamProgramEngine({
        onChange: (s) => seen.push({ step: s.scene?.step, tr: s.scene?.transition?.type, text: s.live.current?.text, video: !!s.video, cd: s.countdown }), now: () => Date.now(),
        videoInfo: (id) => (id === 4 ? { durMs: 3_000, title: 'Promo' } : null), scene: (id) => (id === 'sc-1' ? scene : null), resolver: resolver(),
        countdownLeft: () => null, startCountdown: () => {}, log: () => {}
      })
      e.dispatch({ type: 'scene', id: 'sc-1' })
      // The first change that shows the countdown already says "fade".
      expect(seen.find((x) => x.cd)?.tr).toBe('crossfade')
      vi.advanceTimersByTime(10_000)
      expect(seen.find((x) => x.video)?.tr).toBe('zoom')
      vi.advanceTimersByTime(3_100)
      const first = seen.find((x) => x.text === 'Announcement 1')
      expect(first?.tr).toBe('slide')
      expect(e.get().scene?.transition).toEqual({ type: 'slide', ms: 500 })
      e.dispose()
    })
  })
  it('the page sees the step and its transition; a step without one leaves the stream transition', () => {
    const base = { ...initialLiveStream(), scene: { id: 'sc-1', name: 'W', step: 2, steps: 4, label: 'Promo', transition: { type: 'zoom' as const, ms: 1000 } } }
    const own = streamOwnOf(base as never, () => '')
    expect(own).toMatchObject({ step: 'sc-1:2', stepTransition: { type: 'zoom', ms: 1000 } })
    const plain = streamOwnOf({ ...base, scene: { ...base.scene, transition: undefined } } as never, () => '')
    expect(plain?.step).toBe('sc-1:2')
    expect(plain?.stepTransition).toBeUndefined()
  })
  it('a new step is a program change (so slide to slide in a scene uses the step’s transition)', () => {
    const k = (step: string): ProgramKey => ({ camera: '', camStream: '', video: '', layout: '', source: 'own', countdown: '', step })
    expect(effectFor({ type: 'crossfade', ms: 500 }, k('sc-1:3'), k('sc-1:4'))).not.toBeNull()
    expect(effectFor({ type: 'crossfade', ms: 500 }, k('sc-1:3'), k('sc-1:3'))).toBeNull()
  })
  it('the stream page uses the step’s transition only when the step changes', () => {
    const p = outputPage('stream')
    expect(p).toContain('ptStepKey')
    expect(p).toMatch(/so\.stepTransition&&sk!==ptStepKey\)T=so\.stepTransition/)
  })
})

function initialLiveStream() {
  return { mode: 'own', live: { ...initialLive, current: ann(1) }, revision: 1, countdown: false, video: null, scene: null }
}

describe('Round 150: two equal pictures on a background', () => {
  const eq = (o: Partial<CameraScene> = {}): CameraScene => ({ ...DEFAULT_CAMERA.stream, layout: 'equal', side: 'right', ...o })
  it('is a layout like the others (camera strip, phone, presets)', () => {
    expect(CAMERA_LAYOUTS.map((l) => l.layout)).toContain('equal')
    expect(src('src/main/web/pages.ts')).toContain("['equal','Equal']")
  })
  it('both boxes are the same size and 16:9 on a 16:9 output, centred, with the gap between them', () => {
    const r = equalRects(eq(), 16 / 9)
    expect(r.camera.w).toBe(r.slides.w)
    expect(r.camera.h).toBe(r.slides.h)
    expect(r.slides.h).toBeCloseTo(r.slides.w, 1) // same share of width and height = 16:9 on a 16:9 screen
    expect(r.slides.x).toBeCloseTo(3, 1) // (100 - 94) / 2
    expect(r.camera.x - (r.slides.x + r.slides.w)).toBeCloseTo(3, 1) // the gap
    expect(r.slides.y + r.slides.h / 2).toBeCloseTo(50, 1) // in the middle
  })
  it('keeps the 16:9 shape on a 4:3 output too (no stretching)', () => {
    const r = equalRects(eq(), 4 / 3)
    // In pixels: w% * 1440 / (h% * 1080) = 16 / 9
    expect((r.slides.w * 1440) / (r.slides.h * 1080)).toBeCloseTo(16 / 9, 2)
  })
  it('the camera side, the size, the gap and up/down move them', () => {
    const left = equalRects(eq({ side: 'left' }), 16 / 9)
    expect(left.camera.x).toBeLessThan(left.slides.x)
    const small = equalRects(eq({ fill: 60 }), 16 / 9)
    expect(small.camera.w).toBeLessThan(equalRects(eq(), 16 / 9).camera.w)
    const top = equalRects(eq({ pos: 0 }), 16 / 9), bottom = equalRects(eq({ pos: 100 }), 16 / 9)
    expect(top.slides.y).toBe(0)
    expect(bottom.slides.y + bottom.slides.h).toBeCloseTo(100, 1)
    const wide = equalRects(eq({ gap: 10 }), 16 / 9)
    expect(wide.camera.x - (wide.slides.x + wide.slides.w)).toBeCloseTo(10, 1)
  })
  it('a very tall output makes both smaller together rather than taller than the screen', () => {
    const r = equalRects(eq({ fill: 100, gap: 0 }), 16 / 3) // an odd, very wide... and then a narrow one
    expect(r.slides.h).toBeLessThanOrEqual(100)
    const n = equalRects(eq({ fill: 100, gap: 0 }), 9 / 16)
    expect(n.slides.h).toBeLessThanOrEqual(100.01)
    expect(n.slides.w).toBe(n.camera.w)
  })
  it('the rects say to draw the background and round both pictures', () => {
    const r = cameraRects(eq(), 16 / 9)
    expect(r).toMatchObject({ backdrop: true, slidesVisible: true, fit: 'cover', rounded: true })
    expect(cameraRects({ ...eq(), layout: 'split' }, 16 / 9).backdrop).toBeUndefined()
  })
  it('the new settings are optional and checked; old camera settings still load', () => {
    expect(isCameraScene(DEFAULT_CAMERA.stream)).toBe(true)
    expect(isCameraScene(eq({ gap: 4, fill: 80, pos: 30, bg: DEFAULT_EQUAL_BG }))).toBe(true)
    expect(isCameraScene(eq({ gap: 11 }))).toBe(false)
    expect(isCameraScene(eq({ fill: 40 }))).toBe(false)
    expect(isCameraScene(eq({ pos: 101 }))).toBe(false)
    expect(isCameraScene(eq({ bg: { ...DEFAULT_EQUAL_BG, color: 'red' } }))).toBe(false)
    expect(validateSetting('camera', { ...DEFAULT_CAMERA, stream: eq({ bg: { ...DEFAULT_EQUAL_BG, kind: 'image', assetId: 3 } }) })).toEqual({ ok: true })
  })
  it('the stream page gets the background (default when none is set) only for this layout', () => {
    const on = browserCameraOf({ ...DEFAULT_CAMERA, stream: eq() }, 1920, 1080)
    expect(on?.bg).toMatchObject({ kind: 'gradient', color: DEFAULT_EQUAL_BG.color })
    const pic = browserCameraOf({ ...DEFAULT_CAMERA, stream: eq({ bg: { ...DEFAULT_EQUAL_BG, kind: 'image', assetId: 12 } }) }, 1920, 1080)
    expect(pic?.bg).toMatchObject({ kind: 'image', assetId: 12 })
    expect(browserCameraOf({ ...DEFAULT_CAMERA, stream: { ...eq(), layout: 'pip' } }, 1920, 1080)?.bg).toBeUndefined()
    const o = buildBrowserOutput(initialLive, { timers: {}, messages: [], props: [], revision: 0 } as never, { transitionType: 'cut', transitionMs: 0, width: 1920, height: 1080, camera: { ...DEFAULT_CAMERA, stream: eq() } } as never)
    expect(o.camera?.bg?.kind).toBe('gradient')
  })
  it('the stream page draws it behind the slides and the camera, and a change of background is a camera change (transition)', () => {
    const p = outputPage('stream')
    expect(p).toContain('<div id="cbg"></div><div id="stage">')
    expect(p).toContain('function paintBg(box,b)')
    expect(p).toContain('drawCamBg(bd?c.bg:null)')
    expect(p).toMatch(/c\.bg\?JSON\.stringify\(c\.bg\)/)
  })
  it('the audience screen shares the layout through the camera placement (backdrop, rounded slides)', () => {
    expect(src('src/renderer/src/components/CameraLayer.tsx')).toContain('backdrop = rects.backdrop ? <BackgroundView b={equalBg(cam.screen)}')
    expect(src('src/renderer/src/components/OutputView.tsx')).toContain('{camera?.backdrop}')
  })
  it('the web mirror only reuses the projector picture when the two equal layouts match', () => {
    const c = { ...DEFAULT_CAMERA, screen: eq(), stream: eq() }
    expect(sameCameraPlace(c)).toBe(true)
    expect(sameCameraPlace({ ...c, stream: eq({ gap: 5 }) })).toBe(false)
    expect(sameCameraPlace({ ...c, stream: eq({ bg: { ...DEFAULT_EQUAL_BG, color: '#ffffff' } }) })).toBe(false)
  })
})

describe('Round 150: the Streaming layout workspace', () => {
  it('sits next to Stage layout in the module bar and has a name in every language', () => {
    const bar = src('src/renderer/src/operator/ModuleBar.tsx')
    expect(bar).toMatch(/id: 'stage', key: 'mod\.stageLayout'[^\n]*\n[^\n]*\n\s*\{ id: 'streaming', key: 'mod\.streamLayout'/)
    for (const l of ['en', 'es', 'fr', 'pt', 'it', 'ru', 'uk', 'zh', 'ko', 'hi', 'id', 'ta', 'tl', 'ar']) expect(src(`src/shared/i18n/${l}.ts`)).toContain("'mod.streamLayout'")
    expect(src('src/shared/uiPrefs.ts')).toContain("'nav:streaming'")
  })
  it('changes only the stream: the camera layout it applies is camera.stream, never the projector', () => {
    const w = src('src/renderer/src/operator/StreamingWorkspace.tsx')
    expect(w).toContain("save('camera', { ...cam, stream: s })")
    // Round 152: the draft monitor draws the draft with the audience-screen drawing code (screen: scene), only on the operator's screen
    expect(w.replace('{ ...settings.camera, screen: scene }', '')).not.toMatch(/screen:/)
    expect(w).not.toMatch(/audienceLayout|stageLayouts|'stage'/)
  })
  it('a layout is previewed first and only goes on the stream with Apply', () => {
    const w = src('src/renderer/src/operator/StreamingWorkspace.tsx')
    expect(w).toContain('onChange={setDraft}')
    expect(w).toContain('data-streaming-apply')
    expect(w).toContain('onClick={() => apply(draft)}')
  })
  it('reuses the stream bar, the stream layout editor and the scenes editor (no second copy)', () => {
    const w = src('src/renderer/src/operator/StreamingWorkspace.tsx')
    expect(w).toContain('<StreamProgramBar />')
    expect(w).toContain('<StreamLayoutDialog')
    expect(w).toContain('<StreamScenesDialog')
    expect(src('src/renderer/src/operator/StreamLayout.tsx')).toContain('<BackgroundFields')
  })
  it('scenes can be copied', () => {
    expect(src('src/renderer/src/operator/StreamScenes.tsx')).toContain('data-scene-copy')
  })
})
