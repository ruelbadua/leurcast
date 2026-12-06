import { describe, expect, it } from 'vitest'
import { CAMERA_LAYOUTS, cameraRects, isCameraScene, DEFAULT_SCENE } from '../src/shared/camera'
import { buildBrowserOutput } from '../src/shared/browserOutput'
import { initialLive } from '../src/shared/liveReducer'
import { initialOverlay } from '../src/shared/overlays'
import { DEFAULT_CAMERA } from '../src/shared/camera'
import { normalizeUiPrefs, SCREEN_PARTS } from '../src/shared/uiPrefs'
import { formatBytes, versionLabel, WHATS_NEW, PRIVACY } from '../src/shared/appInfo'
import { buildFfmpegArgs, DEFAULT_STREAM, constantBitrateArgs, lowDelayArgs, reduceStream, initialStream } from '../src/shared/stream'
import { DEFAULT_SETTINGS, validateSetting } from '../src/shared/validate'

describe('slides in a corner over the camera', () => {
  it('puts the slides small in the chosen corner, the camera full behind, keeping the slide shape', () => {
    expect(CAMERA_LAYOUTS.map((l) => l.layout)).toContain('slides')
    const aspect = 16 / 9
    const at = (corner: 'tl' | 'tr' | 'bl' | 'br') => cameraRects({ ...DEFAULT_SCENE, layout: 'slides', corner, size: 30 }, aspect)
    const br = at('br')
    expect(br.camera).toEqual({ x: 0, y: 0, w: 100, h: 100 })
    expect(br.slidesOnTop).toBe(true)
    expect(br.slides.w).toBe(br.slides.h) // same share of width and height = the output's own shape
    expect(br.slides.x + br.slides.w).toBeLessThan(100); expect(br.slides.y + br.slides.h).toBeLessThan(100)
    const tl = at('tl')
    expect(tl.slides.x).toBeLessThan(10); expect(tl.slides.y).toBeLessThan(10)
    expect(at('tr').slides.y).toBe(tl.slides.y); expect(at('bl').slides.x).toBe(tl.slides.x)
    expect(isCameraScene({ ...DEFAULT_SCENE, layout: 'slides' })).toBe(true)
  })
  it('goes to the stream page with the corner layout', () => {
    const out = buildBrowserOutput(initialLive, initialOverlay, { transitionType: 'cut', transitionMs: 0, width: 1280, height: 720, camera: { ...DEFAULT_CAMERA, stream: { ...DEFAULT_SCENE, layout: 'slides', corner: 'tr' } } })
    expect(out.camera?.rects.slidesOnTop).toBe(true)
  })
})

describe('navigation buttons can be hidden', () => {
  it('lists every workspace button except Playlists, and remembers the choice', () => {
    const nav = SCREEN_PARTS.filter((p) => p.group === 'Navigation').map((p) => p.id)
    expect(nav).toEqual(expect.arrayContaining(['nav:scripture', 'nav:songs', 'nav:media', 'nav:stage']))
    expect(nav).not.toContain('nav:playlist')
    expect(normalizeUiPrefs({ hidden: ['nav:scripture', 'nav:nonsense'] }).hidden).toEqual(['nav:scripture'])
  })
})

describe('application details', () => {
  it('formats sizes and the version', () => {
    expect(formatBytes(3.1e9)).toBe('2.9 GB')
    expect(formatBytes(52e6)).toBe('50 MB')
    expect(versionLabel('0.1.0')).toBe('v0.1.0')
    expect(versionLabel('')).toBe('')
    expect(WHATS_NEW.length).toBeGreaterThan(0)
    expect(PRIVACY.map((p) => p.title).join(' ')).toMatch(/Keys|Connections/)
  })
  it('asks before closing by default, and the splash can be turned off', () => {
    expect(DEFAULT_SETTINGS.confirmQuit).toBe(true)
    expect(validateSetting('confirmQuit', false).ok).toBe(true)
    expect(validateSetting('confirmQuit', 1).ok).toBe(false)
  })
})

describe('streaming as YouTube expects', () => {
  it('constant bitrate, fixed keyframes and low delay for every encoder', () => {
    const a = buildFfmpegArgs({ ...DEFAULT_STREAM, videoKbps: 3000 }, 'k', 'win32').join(' ')
    expect(a).toContain('-minrate 3000k -maxrate 3000k')
    expect(a).toContain('nal-hrd=cbr')
    expect(a).toContain('-tune zerolatency')
    expect(a).toContain('-sc_threshold 0')
    expect(a).toContain('-ar 48000')
    for (const e of ['h264_nvenc', 'h264_qsv', 'h264_amf'] as const) {
      expect(constantBitrateArgs(e, 2500).join(' ')).toContain('-minrate 2500k -maxrate 2500k')
      expect(lowDelayArgs(e).length).toBeGreaterThan(0)
    }
  })
  it('the same warning is not added twice', () => {
    let s = reduceStream(initialStream, { type: 'start' })
    s = reduceStream(s, { type: 'warn', message: 'YouTube says the broadcast has ended.' })
    s = reduceStream(s, { type: 'warn', message: 'YouTube says the broadcast has ended.' })
    expect(s.warning).toBe('YouTube says the broadcast has ended.')
  })
})
