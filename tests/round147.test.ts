import { describe, expect, it } from 'vitest'
import { activeLayoutId, applySavedLayout, DEFAULT_STREAM_LAYOUT, isSavedStreamLayouts, isStreamLayout, layoutOf, migrateLayouts, newTextLayer, type SavedStreamLayout, type StreamLayout } from '../src/shared/streamLayout'
import { browserCountdown, countdownFallback, streamCountdownCamera } from '../src/shared/streamCountdown'
import { parseRemoteCommand } from '../src/shared/remote'
import { commandFromPath, CONTROL_EXAMPLES } from '../src/shared/controlApi'
import { commandPermission } from '../src/shared/remoteUsers'
import { DEFAULT_SETTINGS, validateSetting } from '../src/shared/validate'
import { outputPage, remotePage } from '../src/main/web/pages'
import type { CountdownScreen, OverlayState } from '../src/shared/types'

const cd0 = DEFAULT_SETTINGS.countdown as CountdownScreen
const overlay: OverlayState = { timers: {}, messages: [], props: [], revision: 0 }
const saved = (id: string, name: string, x = 4): SavedStreamLayout => ({ id, name, ...layoutOf(DEFAULT_STREAM_LAYOUT), program: { ...DEFAULT_STREAM_LAYOUT.program, x } })
const LIST = [saved('layout-1', 'Sermon', 21), saved('layout-2', 'Before service', 10)]

describe('Round 147: several saved stream layouts', () => {
  it('validates the saved list (names, unique ids, at most 20) and keeps the layout in use valid with its id and name', () => {
    expect(validateSetting('streamLayouts', []).ok).toBe(true)
    expect(validateSetting('streamLayouts', LIST).ok).toBe(true)
    expect(isSavedStreamLayouts([LIST[0], LIST[0]])).toBe(false)
    expect(isSavedStreamLayouts([{ ...LIST[0], name: '  ' }])).toBe(false)
    expect(isSavedStreamLayouts([{ ...LIST[0], id: '../x' }])).toBe(false)
    expect(isSavedStreamLayouts(Array.from({ length: 21 }, (_, i) => saved(`l${i}`, `L${i}`)))).toBe(false)
    expect(isStreamLayout({ ...DEFAULT_STREAM_LAYOUT, id: 'layout-1', name: 'Sermon' })).toBe(true)
    expect(isStreamLayout({ ...DEFAULT_STREAM_LAYOUT })).toBe(true) // a Round 146 layout, with no name
    expect(DEFAULT_SETTINGS.streamLayouts).toEqual([])
  })

  it('switches: a saved layout goes on the stream with its id, Off keeps it but turns it off, an unknown id is refused', () => {
    const on = applySavedLayout(DEFAULT_STREAM_LAYOUT, LIST, 'layout-2') as StreamLayout
    expect(on).toMatchObject({ enabled: true, id: 'layout-2', name: 'Before service' })
    expect(on.program.x).toBe(10)
    expect(activeLayoutId(on, LIST)).toBe('layout-2')
    const off = applySavedLayout(on, LIST, null) as StreamLayout
    expect(off.enabled).toBe(false)
    expect(activeLayoutId(off, LIST)).toBeNull()
    expect(applySavedLayout(on, LIST, 'nope')).toBeInstanceOf(Error)
    // a layout in use that is no longer saved is not "active"
    expect(activeLayoutId(on, [LIST[0]])).toBeNull()
  })

  it('keeps a Round 146 layout as "Layout 1" (in use if it was), and leaves an untouched default alone', () => {
    const r146: StreamLayout = { ...DEFAULT_STREAM_LAYOUT, enabled: true, layers: [newTextLayer('t')] }
    const m = migrateLayouts(r146, [])!
    expect(m.saved).toHaveLength(1)
    expect(m.saved[0]).toMatchObject({ id: 'layout-1', name: 'Layout 1' })
    expect(m.saved[0].layers).toHaveLength(1)
    expect(m.current).toMatchObject({ enabled: true, id: 'layout-1' })
    expect(activeLayoutId(m.current, m.saved)).toBe('layout-1')
    expect(migrateLayouts({ ...r146, enabled: false }, [])?.current.enabled).toBe(false) // kept, not in use
    expect(migrateLayouts(DEFAULT_STREAM_LAYOUT, [])).toBeNull()
    expect(migrateLayouts(r146, LIST)).toBeNull()
  })

  it('from a phone, the Control API and Companion', async () => {
    expect(parseRemoteCommand({ type: 'streamLayout', id: 'layout-1' })).toEqual({ type: 'streamLayout', id: 'layout-1' })
    expect(parseRemoteCommand({ type: 'streamLayout', id: null })).toEqual({ type: 'streamLayout', id: null })
    expect(parseRemoteCommand({ type: 'streamLayout', id: '../x' })).toBeNull()
    expect(parseRemoteCommand({ type: 'streamLayout' })).toBeNull()
    expect(commandPermission({ type: 'streamLayout', id: null })).toBe('screen')
    expect(commandFromPath(['stream-layout', 'layout-1'])).toEqual({ type: 'streamLayout', id: 'layout-1' })
    expect(commandFromPath(['stream-layout', 'off'])).toEqual({ type: 'streamLayout', id: null })
    expect(CONTROL_EXAMPLES.some((e) => e.path.startsWith('stream-layout/'))).toBe(true)
    const lp = '../tools/companion-module/src/logic.js'
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const L: any = await import(/* @vite-ignore */ lp)
    expect(L.ACTIONS.stream_layout.path({ streamLayout: 'layout-1' })).toBe('stream-layout/layout-1')
    expect(L.ACTIONS.stream_layout.path({ streamLayout: '' })).toBe('stream-layout/off')
    const s = { live: {}, audio: {}, streamContent: { mode: 'follow', black: false, label: '', video: null, layouts: [{ id: 'layout-1', name: 'Sermon' }], layout: 'layout-1' } }
    expect(L.FEEDBACKS.stream_layout_on.test(s, { streamLayout: 'layout-1' })).toBe(true)
    expect(L.FEEDBACKS.stream_layout_on.test(s, { streamLayout: 'layout-2' })).toBe(false)
    expect(L.FEEDBACKS.stream_layout_on.test({ streamContent: { ...s.streamContent, layout: null } }, {})).toBe(false)
    expect(L.variableValues(s).stream_layout).toBe('Sermon')
    expect(L.variableValues({ ...s, streamContent: { ...s.streamContent, layout: null } }).stream_layout).toBe('Off')
    expect(L.choices(s).streamLayout).toEqual([{ id: 'layout-1', label: 'Sermon' }])
  })

  it('the phone page has the layout buttons', () => {
    const html = remotePage('n0nce', 'Grace')
    expect(html).toContain("send({type:'streamLayout',id:null})")
    expect(html).toContain("id='scLayouts'")
  })
})

describe('Round 147: the camera behind the countdown on the stream', () => {
  const cam = { deviceId: '', deviceLabel: 'HD Webcam', label: 'Camera', audio: false, mirror: true }
  it('sends the camera for the plain look, at the camera settings\' size, and no longer warns about it', () => {
    const cd = { ...cd0, design: null, bgCamera: cam, bgDim: 25 }
    expect(streamCountdownCamera(cd, { width: 1920, height: 1080, fps: 30 })).toEqual({ deviceId: '', deviceLabel: 'HD Webcam', width: 1920, height: 1080, fps: 30, mirror: true })
    const b = browserCountdown(cd, overlay, 1000, [], undefined, { camera: { width: 1280, height: 720, fps: 25 } })
    expect(b.camera).toMatchObject({ deviceLabel: 'HD Webcam', width: 1280, fps: 25 })
    expect(b.dim).toBe(25) // darkened over the camera, as on the projector
    expect(b.fallback).toBeNull()
    expect(countdownFallback(cd)).toBeNull()
  })
  it('a design draws its own background (on the projector too): no camera', () => {
    const cd = { ...cd0, design: 'ring', bgCamera: cam }
    expect(streamCountdownCamera(cd)).toBeNull()
    expect(browserCountdown(cd, overlay, 1000, [], undefined, { frame: true }).camera).toBeUndefined()
    expect(browserCountdown({ ...cd0, bgCamera: null }, overlay, 1000).camera).toBeUndefined()
  })
  it('the stream page opens it with its own camera code, never its microphone; the script parses', () => {
    const html = outputPage('n0nce')
    const script = /<script nonce="n0nce">([\s\S]*)<\/script>/.exec(html)?.[1] ?? ''
    expect(script).toContain('function cdCamOf(')
    expect(script).toContain("camState==='ok'&&!cdCam")
    expect(script).toContain('var c=cdCam||(')
    expect(() => new Function(script)).not.toThrow()
  })
})
