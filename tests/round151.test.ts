import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import {
  DEFAULT_TRANSITION_PRESETS, cameraPresetFor, freePresetName, isCameraPresets, isTransitionPresets, newPresetId, sameCameraScene,
  sameTransition, transitionPresetFor, withCameraScene, type CameraPreset
} from '../src/shared/presets'
import { DEFAULT_CAMERA, type CameraScene } from '../src/shared/camera'
import { DEFAULT_SETTINGS, validateSetting } from '../src/shared/validate'
import { buildRemoteState, parseRemoteCommand } from '../src/shared/remote'
import { commandPermission } from '../src/shared/remoteUsers'
import { commandFromPath } from '../src/shared/controlApi'
import { initialOverlay } from '../src/shared/overlays'
import { initialAudio } from '../src/shared/audioBin'
import { initialStream } from '../src/shared/stream'
import { initialRecord } from '../src/shared/record'
import { remotePage } from '../src/main/web/pages'

const src = (p: string): string => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8')
const equal: CameraScene = { ...DEFAULT_CAMERA.stream, layout: 'equal', side: 'right', gap: 4, fill: 90, pos: 60, bg: { kind: 'gradient', color: '#111111', color2: '#222222', angle: 90, assetId: null, motion: null, dim: 20 } } as CameraScene

describe('Round 151: saved transitions', () => {
  it('ships three valid starting presets and validates the setting', () => {
    expect(isTransitionPresets(DEFAULT_TRANSITION_PRESETS)).toBe(true)
    expect(DEFAULT_SETTINGS.transitionPresets).toEqual(DEFAULT_TRANSITION_PRESETS)
    expect(validateSetting('transitionPresets', DEFAULT_TRANSITION_PRESETS)).toEqual({ ok: true })
    expect(validateSetting('transitionPresets', [{ id: 'a', name: 'X', transition: { type: 'fade', ms: 300 } }]).ok).toBe(false)
    expect(validateSetting('transitionPresets', [{ id: 'a', name: '', transition: { type: 'cut', ms: 0 } }]).ok).toBe(false)
    const dup = [{ id: 'a', name: 'A', transition: { type: 'cut', ms: 0 } }, { id: 'a', name: 'B', transition: { type: 'cut', ms: 0 } }]
    expect(isTransitionPresets(dup)).toBe(false)
    expect(isTransitionPresets([{ id: 'a', name: 'A', transition: { type: 'cut', ms: 0 }, extra: 1 }])).toBe(false)
  })
  it('matches the value in use (any two cuts are the same)', () => {
    expect(transitionPresetFor(DEFAULT_TRANSITION_PRESETS, { type: 'move', ms: 750 })?.name).toBe('Glide')
    expect(transitionPresetFor(DEFAULT_TRANSITION_PRESETS, { type: 'move', ms: 700 })).toBeNull()
    expect(sameTransition({ type: 'cut', ms: 0 }, { type: 'cut', ms: 500 })).toBe(true)
    expect(sameTransition(undefined, { type: 'cut', ms: 0 })).toBe(false)
  })
  it('gives free names and ids', () => {
    expect(freePresetName('Soft', DEFAULT_TRANSITION_PRESETS)).toBe('Soft 2')
    expect(freePresetName('New', DEFAULT_TRANSITION_PRESETS)).toBe('New')
    const id = newPresetId('tp', DEFAULT_TRANSITION_PRESETS)
    expect(id).toMatch(/^tp-[a-z0-9]+$/)
  })
  it('is offered in the stream bar, the scene steps and the Streaming layout workspace (as a copy)', () => {
    expect(src('renderer/src/operator/StreamProgramBar.tsx')).toContain('<TransitionPresetPick value={tr} onPick={setTransition} />')
    expect(src('renderer/src/operator/StreamScenes.tsx')).toContain('<TransitionPresetPick value={value} onPick={onChange} />')
    expect(src('renderer/src/operator/StreamingWorkspace.tsx')).toContain('<TransitionPresetsCard')
    expect(src('renderer/src/operator/Presets.tsx')).toContain('onPick({ ...p.transition })')
  })
})

describe('Round 151: saved camera layouts', () => {
  const presets: CameraPreset[] = [{ id: 'cp-a', name: 'Equal wide', scene: equal }, { id: 'cp-b', name: 'Corner', scene: { ...DEFAULT_CAMERA.stream, layout: 'pip' } }]
  it('validates the setting', () => {
    expect(DEFAULT_SETTINGS.cameraPresets).toEqual([])
    expect(validateSetting('cameraPresets', presets)).toEqual({ ok: true })
    expect(isCameraPresets([{ id: 'x', name: 'Bad', scene: { layout: 'nope' } }])).toBe(false)
    expect(isCameraPresets([{ id: '../x', name: 'Bad id', scene: equal }])).toBe(false)
  })
  it('applies the whole layout to the stream, the projector or both, as a copy', () => {
    const s = withCameraScene(DEFAULT_CAMERA, 'stream', equal)
    expect(s.stream).toEqual(equal)
    expect(s.stream).not.toBe(equal)
    expect(s.screen).toBe(DEFAULT_CAMERA.screen)
    const p = withCameraScene(DEFAULT_CAMERA, 'screen', equal)
    expect(p.screen).toEqual(equal); expect(p.stream).toBe(DEFAULT_CAMERA.stream)
    const b = withCameraScene(DEFAULT_CAMERA, 'both', equal)
    expect(b.screen).toEqual(equal); expect(b.stream).toEqual(equal)
    expect(validateSetting('camera', b)).toEqual({ ok: true })
  })
  it('recognises the layout in use whatever the field order', () => {
    const reordered = JSON.parse(JSON.stringify(Object.fromEntries(Object.entries(equal).reverse()))) as CameraScene
    expect(sameCameraScene(equal, reordered)).toBe(true)
    expect(cameraPresetFor(presets, reordered)?.id).toBe('cp-a')
    expect(cameraPresetFor(presets, { ...equal, gap: 5 })).toBeNull()
  })
  it('phone and Control API: a cameraPreset command needs the camera permission', () => {
    expect(parseRemoteCommand({ type: 'cameraPreset', id: 'cp-a' })).toEqual({ type: 'cameraPreset', id: 'cp-a', target: 'stream' })
    expect(parseRemoteCommand({ type: 'cameraPreset', id: 'cp-a', target: 'both' })).toEqual({ type: 'cameraPreset', id: 'cp-a', target: 'both' })
    expect(parseRemoteCommand({ type: 'cameraPreset', id: '../x' })).toBeNull()
    expect(parseRemoteCommand({ type: 'cameraPreset', id: 'cp-a', target: 'moon' })).toBeNull()
    expect(commandPermission({ type: 'cameraPreset', id: 'cp-a', target: 'stream' })).toBe('camera')
    expect(commandFromPath(['camera-preset', 'cp-a'])).toEqual({ type: 'cameraPreset', id: 'cp-a', target: 'stream' })
    expect(commandFromPath(['camera-preset', 'cp-a', 'screen'])).toEqual({ type: 'cameraPreset', id: 'cp-a', target: 'screen' })
  })
  it('phone state lists them and marks the one on the stream', () => {
    const s = buildRemoteState({
      feed: { hasLive: false, title: '', section: '', current: '', next: '', nextSection: '', nextItem: '', position: '', notes: '', chords: '', key: '', black: false, frozen: false, textCleared: false },
      macros: [], timers: [], messages: [], props: [], overlay: initialOverlay, audio: initialAudio, stream: initialStream, record: initialRecord,
      camera: withCameraScene(DEFAULT_CAMERA, 'stream', equal), cameraPresets: presets, allowStream: true, allowOverlay: false, liveSlideId: null, outlineRev: 0
    })
    expect(s.camera.saved).toEqual([{ id: 'cp-a', name: 'Equal wide' }, { id: 'cp-b', name: 'Corner' }])
    expect(s.camera.savedStream).toBe('cp-a')
  })
  it('is wired into main, the phone page, the camera strip and the workspace', () => {
    const net = src('main/network.ts')
    expect(net).toContain("case 'cameraPreset': {")
    expect(net).toContain("s.set('camera', withCameraScene(s.get('camera'), cmd.target, p.scene))")
    expect(net).toContain("cameraPresets: s.get('cameraPresets')")
    const page = src('main/web/pages.ts')
    expect(page).toContain('<div id="camsaved" class="row gap" hidden></div>')
    expect(page).toContain("send({type:'cameraPreset',id:p.id,target:'stream'})")
    expect(src('renderer/src/operator/CameraViews.tsx')).toContain('data-camera-strip-presets')
    expect(src('renderer/src/operator/StreamingWorkspace.tsx')).toContain('<CameraPresetsPanel draft={draft} onLoad={setDraft} />')
  })
  it('the phone page script still parses', () => {
    const page = remotePage('n0nce', 'Church')
    const scripts = [...page.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1])
    expect(scripts.length).toBeGreaterThan(0)
    for (const x of scripts) expect(() => new Function(x)).not.toThrow()
    expect(page).toContain('id="camsaved"')
  })
})
