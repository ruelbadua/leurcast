import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { describeAction, isMacroAction, planMacro, type PlanContext } from '../src/shared/macros'
import { MacroRunner, type MacroDeps } from '../src/main/macroRunner'
import { DEFAULT_SETTINGS, validateSetting } from '../src/shared/validate'
import { initialLive } from '../src/shared/liveReducer'
import { DEFAULT_CAMERA, cameraRects, isCameraScene, secondCameraOf, type CameraScene, type CameraSettings } from '../src/shared/camera'
import { DEFAULT_TRANSITION_PRESETS, type CameraPreset } from '../src/shared/presets'
import { browserCameraOf } from '../src/shared/browserOutput'
import { sameCameraPlace } from '../src/main/webMirror'
import { outputPage } from '../src/main/web/pages'
import { isTwoCameraCheck, twoCameraVerdict, twoCamerasAllowed, type TwoCameraCheck } from '../src/shared/twoCamera'

const src = (p: string): string => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8')
const equal: CameraScene = { ...DEFAULT_CAMERA.stream, layout: 'equal' }
const presets: CameraPreset[] = [{ id: 'cp-a', name: 'Equal', scene: equal }]
const two: CameraSettings = {
  ...DEFAULT_CAMERA, deviceId: 'dev-a', deviceLabel: 'Pulpit cam',
  sources: [{ id: 'c1', name: 'Pulpit', deviceId: 'dev-a', deviceLabel: 'Pulpit cam', mirror: false }, { id: 'c2', name: 'Wide', deviceId: 'dev-b', deviceLabel: 'Wide cam', mirror: true }],
  stream: { ...equal, second: 'c2' }
}

describe('Round 152: saved layouts and transitions in macros', () => {
  const ctx: PlanContext = { looks: [], messages: [], props: [], timerIds: new Set(), stageLayoutIds: new Set(), audioPlaylistIds: new Set(), cameraPresets: presets, transitionPresets: DEFAULT_TRANSITION_PRESETS }
  it('validates the new steps', () => {
    expect(isMacroAction({ type: 'cameraPreset', presetId: 'cp-a', target: 'both' })).toBe(true)
    expect(isMacroAction({ type: 'cameraPreset', presetId: 'cp-a', target: 'moon' })).toBe(false)
    expect(isMacroAction({ type: 'streamTransition', presetId: 'tp-soft' })).toBe(true)
    expect(isMacroAction({ type: 'streamTransition', presetId: '' })).toBe(false)
  })
  it('plans the saved layout and transition as they are when the macro runs, and warns about removed ones', () => {
    const plan = planMacro({ id: 'm', name: 'm', color: '#336699', actions: [
      { type: 'cameraPreset', presetId: 'cp-a', target: 'stream' }, { type: 'streamTransition', presetId: 'tp-glide' },
      { type: 'cameraPreset', presetId: 'gone', target: 'stream' }, { type: 'streamTransition', presetId: 'gone' }
    ] }, ctx)
    expect(plan.steps.map((s) => s.effect)).toEqual([{ kind: 'cameraScene', target: 'stream', scene: equal }, { kind: 'streamTransition', transition: { type: 'move', ms: 750 } }])
    expect(plan.warnings.join(' ')).toContain('saved camera layout')
    expect(plan.warnings.join(' ')).toContain('saved transition')
  })
  it('describes the steps by name', () => {
    expect(describeAction({ type: 'cameraPreset', presetId: 'cp-a', target: 'both' }, { cameraPresets: { 'cp-a': 'Equal' } })).toBe('Saved camera layout “Equal” (stream and projector)')
    expect(describeAction({ type: 'streamTransition', presetId: 'tp-soft' }, { transitionPresets: { 'tp-soft': 'Soft' } })).toBe('Stream transition “Soft”')
  })
  it('the runner asks the app to apply them', () => {
    const calls: unknown[] = []
    const settings = { ...DEFAULT_SETTINGS, cameraPresets: presets, macros: [{ id: 'go', name: 'Go', color: '#336699', actions: [{ type: 'cameraPreset' as const, presetId: 'cp-a', target: 'screen' as const }, { type: 'streamTransition' as const, presetId: 'tp-quick' }] }] }
    const d: MacroDeps = {
      settings: { get: (k) => settings[k] }, setSetting: () => {}, live: { get: () => initialLive, dispatch: () => {} }, overlay: { dispatch: () => {} },
      audio: () => {}, stream: () => {}, record: () => {}, setCameraLayout: () => {},
      setCameraScene: (t, sc) => calls.push([t, sc.layout]), setStreamTransition: (t) => calls.push(t),
      schedule: (fn) => { fn(); return 0 as never }, cancel: () => {}, onError: (m) => calls.push(`error ${m}`)
    }
    new MacroRunner(d).run('go')
    expect(calls).toEqual([['screen', 'equal'], { type: 'crossfade', ms: 300 }])
  })
  it('the macro editor offers them; main wires them', () => {
    const cv = src('renderer/src/operator/ControlViews.tsx')
    expect(cv).toContain("['cameraPreset', 'Saved camera layout']")
    expect(cv).toContain("['streamTransition', 'Stream transition (saved)']")
    const main = src('main/index.ts')
    expect(main).toContain("setCameraScene: (target, scene) => { settings.set('camera', withCameraScene(settings.get('camera'), target, scene)) }")
    expect(main).toContain("setStreamTransition: (t) => { settings.set('streamTransition', t) }")
  })
})

describe('Round 152: Equal with two cameras', () => {
  it('stores the second camera as a named camera id', () => {
    expect(isCameraScene({ ...equal, second: 'c2' })).toBe(true)
    expect(isCameraScene({ ...equal, second: 'webcam' })).toBe(false)
    expect(validateSetting('camera', two)).toEqual({ ok: true })
  })
  it('puts the second camera in the slides picture', () => {
    const r = cameraRects(two.stream, 16 / 9)
    expect(r.secondCamera).toEqual(r.slides)
    expect(cameraRects(equal, 16 / 9).secondCamera).toBeUndefined()
    expect(cameraRects({ ...DEFAULT_CAMERA.stream, layout: 'pip', second: 'c2' }, 16 / 9).secondCamera).toBeUndefined()
  })
  it('never uses the camera in use, a removed camera, or another layout', () => {
    expect(secondCameraOf(two, two.stream)?.name).toBe('Wide')
    expect(secondCameraOf(two, { ...two.stream, second: 'c1' })).toBeNull()
    expect(secondCameraOf(two, { ...two.stream, second: 'c3' })).toBeNull()
    expect(secondCameraOf(two, { ...two.stream, layout: 'split' })).toBeNull()
    expect(secondCameraOf({ ...two, deviceId: 'other', deviceLabel: 'Wide cam' }, two.stream)).toBeNull() // same camera by name
  })
  it('sends it to the stream page and the page shows it only once it plays', () => {
    const c = browserCameraOf(two, 1920, 1080)
    expect(c?.second).toMatchObject({ deviceId: 'dev-b', deviceLabel: 'Wide cam', mirror: true, rect: cameraRects(two.stream, 16 / 9).slides })
    expect(browserCameraOf({ ...two, stream: equal }, 1920, 1080)?.second).toBeUndefined()
    const page = outputPage('stream')
    expect(page).toContain('<div id="cam"></div><div id="cam2"></div>')
    expect(page).toContain("var two=!!(c2&&cam2State==='ok');")
    expect(page).toContain("((!r||r.slidesVisible)&&!two?'visible':'hidden')")
    expect(page).toContain("c.second&&cam2State==='ok'?'2:'")
    const scripts = [...page.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1])
    for (const x of scripts) expect(() => new Function(x)).not.toThrow()
  })
  it('the projector and the web mirror know it', () => {
    const cl = src('renderer/src/components/CameraLayer.tsx')
    expect(cl).toContain('const src2 = secondCameraOf(cam, cam.screen)')
    expect(cl).toContain('slidesVisible: rects.slidesVisible && !two')
    expect(sameCameraPlace({ ...two, screen: two.stream })).toBe(true)
    expect(sameCameraPlace({ ...two, screen: equal })).toBe(false)
  })
})

describe('Round 152: the two-camera check', () => {
  const base: TwoCameraCheck = { at: 1, cameras: ['Pulpit', 'Wide'], asked: 30, fpsOne: 30, fps1: 29.5, fps2: 29.8, cpuOne: 8, cpuTwo: 14, sysTwo: 40, verdict: 'ok' }
  it('judges from the frame rates and the processor', () => {
    expect(twoCameraVerdict({ asked: 30, fps1: 29, fps2: 28, sysTwo: 50 })).toBe('ok')
    expect(twoCameraVerdict({ asked: 30, fps1: 29, fps2: 20, sysTwo: 50 })).toBe('warn')
    expect(twoCameraVerdict({ asked: 30, fps1: 29, fps2: 29, sysTwo: 85 })).toBe('warn')
    expect(twoCameraVerdict({ asked: 30, fps1: 29, fps2: 12, sysTwo: 50 })).toBe('bad')
    expect(twoCameraVerdict({ asked: 30, fps1: 29, fps2: 29, sysTwo: 95 })).toBe('bad')
    // a camera that only sends 20 a second even alone is judged against that, not against the 30 asked
    expect(twoCameraVerdict({ asked: 30, fpsOne: 19.8, fps1: 19.9, fps2: 19.9, sysTwo: 8 })).toBe('ok')
    expect(twoCameraVerdict({ asked: 30, fpsOne: 19.8, fps1: 10, fps2: 19.9, sysTwo: 8 })).toBe('bad')
  })
  it('is stored and gates the choice', () => {
    expect(DEFAULT_SETTINGS.twoCameraCheck).toBeNull()
    expect(isTwoCameraCheck(base)).toBe(true)
    expect(validateSetting('twoCameraCheck', base)).toEqual({ ok: true })
    expect(validateSetting('twoCameraCheck', { ...base, verdict: 'great' }).ok).toBe(false)
    expect(twoCamerasAllowed(null)).toBe(false)
    expect(twoCamerasAllowed(base)).toBe(true)
    expect(twoCamerasAllowed({ ...base, verdict: 'warn' })).toBe(true)
    expect(twoCamerasAllowed({ ...base, verdict: 'bad' })).toBe(false)
    const cv = src('renderer/src/operator/CameraViews.tsx')
    expect(cv).toContain('<TwoCameraCheckBox cam={cam} />')
    expect(cv).toContain('disabled={!allowed && !scene.second} data-equal-second')
  })
})

describe('Round 152: the draft layout drawn live', () => {
  it('Streaming layout draws the draft with the real camera and slide', () => {
    const w = src('renderer/src/operator/StreamingWorkspace.tsx')
    expect(w).toContain('<DraftMonitor scene={draft} changed={changed} />')
    expect(w).toContain("useCameraPlacement({ ...settings.camera, screen: scene }, real && camOk, w, h, lyricsOf(view))")
  })
})
