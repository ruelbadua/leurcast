import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { SAME_AS_VIDEOS, SOUND_ROUTES, outputsInUse, routeLabel, routeValue, setRoute, soundSink } from '../src/shared/audioRoutes'
import { isAudioOutput, DEFAULT_SETTINGS } from '../src/shared/validate'
import { COUNTDOWN_DESIGNS, designHasPhoto, designIsScene, filterScene, instantiateDesign } from '../src/shared/countdownDesigns'
import { quickPhotoSlide, quickTextSlide, remember, type QuickItem } from '../src/renderer/src/operator/QuickShow'
import { SCREEN_PARTS } from '../src/shared/uiPrefs'

const src = (p: string): string => readFileSync(p, 'utf8')

describe('Round 67: each sound to its own speakers', () => {
  const old = { media: 'dev-hall', mediaLabel: 'Hall', music: 'dev-foyer', musicLabel: 'Foyer' }

  it('a setup from before Round 67 keeps working: audio files and the camera follow the videos, the preview stays on the default', () => {
    expect(soundSink(old, 'video')).toBe('dev-hall')
    expect(soundSink(old, 'audio')).toBe('dev-hall')
    expect(soundSink(old, 'camera')).toBe('dev-hall')
    expect(soundSink(old, 'music')).toBe('dev-foyer')
    expect(soundSink(old, 'preview')).toBe('')
    expect(soundSink(undefined, 'video')).toBe('')
    expect(isAudioOutput(old)).toBe(true)
    expect(isAudioOutput(DEFAULT_SETTINGS.audioOutput)).toBe(true)
  })

  it('each sound can have its own output, and "same as videos" follows the videos', () => {
    const r = (k: string) => SOUND_ROUTES.find((x) => x.kind === k)!
    let out = setRoute(old, r('audio'), 'dev-usb', 'USB card')
    out = setRoute(out, r('camera'), 'dev-desk', 'Stream desk')
    out = setRoute(out, r('preview'), 'dev-phones', 'Headphones')
    expect(soundSink(out, 'audio')).toBe('dev-usb')
    expect(soundSink(out, 'camera')).toBe('dev-desk')
    expect(soundSink(out, 'preview')).toBe('dev-phones')
    expect(routeLabel(out, r('camera'))).toBe('Stream desk')
    expect(outputsInUse(out)).toBe(5)
    expect(isAudioOutput(out)).toBe(true)
    out = setRoute(out, r('audio'), SAME_AS_VIDEOS, 'ignored')
    expect(soundSink(out, 'audio')).toBe('dev-hall')
    expect(routeLabel(out, r('audio'))).toBe('')
    expect(routeValue(old, r('camera'))).toBe(SAME_AS_VIDEOS)
    expect(routeValue(old, r('preview'))).toBe('')
    expect(outputsInUse(old)).toBe(3)
  })

  it('the routing table lists the five sounds and validation refuses bad values', () => {
    expect(SOUND_ROUTES.map((r) => r.kind)).toEqual(['video', 'audio', 'camera', 'music', 'preview'])
    expect(isAudioOutput({ ...old, camera: 5 })).toBe(false)
    expect(isAudioOutput({ ...old, preview: 'a\u0000b' })).toBe(false)
    expect(isAudioOutput({ ...old, audio: 'x'.repeat(301) })).toBe(false)
  })

  it('the screens, the music player and the preview use their own route', () => {
    const aud = src('src/renderer/src/audience/Audience.tsx')
    expect(aud).toContain("soundSink(settings.audioOutput, mediaKind === 'audio' ? 'audio' : 'video')") // Round 79: the media kind comes from the audience media store
    expect(aud).toContain("soundSink(settings.audioOutput, 'camera')")
    expect(src('src/renderer/src/operator/AudioPlayer.tsx')).toContain("soundSink(s.settings.audioOutput, 'music')")
    expect(src('src/renderer/src/operator/Monitors.tsx')).toContain("soundSink(s.settings.audioOutput, 'preview')")
    expect(src('src/renderer/src/operator/SettingsExtra.tsx')).toContain('SOUND_ROUTES.map(output)')
  })
})

describe('Round 67: Quick show', () => {
  it('makes a text slide and a photo slide that go straight live', () => {
    const t = quickTextSlide('  Welcome to the youth camp!  ', '#223344')
    expect(t.text).toBe('Welcome to the youth camp!')
    expect(t.background).toBe('#223344')
    expect(t.id).toMatch(/^quick-/)
    const p = quickPhotoSlide({ id: 7, name: 'camp.jpg' }, 'cover')
    expect(p.media).toEqual({ assetId: 7, kind: 'image', dim: 0, fit: 'cover' })
    expect(p.text).toBe('')
    expect(quickTextSlide('a', '#000000').id).not.toBe(quickTextSlide('a', '#000000').id)
  })

  it('remembers recent items newest first, without repeats, at most six', () => {
    let list: QuickItem[] = []
    for (let i = 1; i <= 8; i++) list = remember(list, { kind: 'photo', label: `p${i}`, asset: { id: i, name: `p${i}` } })
    expect(list.map((x) => x.label)).toEqual(['p8', 'p7', 'p6', 'p5', 'p4', 'p3'])
    list = remember(list, { kind: 'photo', label: 'p5', asset: { id: 5, name: 'p5' } })
    expect(list.map((x) => x.label)).toEqual(['p5', 'p8', 'p7', 'p6', 'p4', 'p3'])
    const s = quickTextSlide('Hi', '#111111')
    list = remember(list, { kind: 'text', label: 'Hi', slide: s })
    list = remember(list, { kind: 'text', label: 'Hi', slide: { ...s, id: 'other' } })
    expect(list.filter((x) => x.kind === 'text')).toHaveLength(1)
  })

  it('has its own button beside Black screen that can be hidden', () => {
    expect(SCREEN_PARTS.some((p) => p.id === 'quick')).toBe(true)
    const ft = src('src/renderer/src/operator/FloatingTools.tsx')
    expect(ft).toContain("FLOATING_STRIPS = ['quick',")
    expect(ft).toContain('<QuickShow />')
  })
})

describe('Round 67: colour for the drawn Scenes', () => {
  const scenes = COUNTDOWN_DESIGNS.filter(designIsScene)

  it('the five original Scenes have it, and none of them is a photo design', () => {
    expect(scenes.map((d) => d.id).sort()).toEqual(['christmas', 'forest', 'night', 'storm', 'sunrise'])
    expect(scenes.some(designHasPhoto)).toBe(false)
  })

  it('wraps everything except the digits, the words and the defs, keeping the order', () => {
    const svg = '<svg viewBox="0 0 10 10"><defs><g id="digits"><text data-cd="s1:0">0</text></g></defs><rect id="a"/><g><path d="M0 0"/></g>' +
      '<use href="#digits"/><g fill="#fff"><text data-cd="s1:1">1</text></g><text data-cdt="0">HELLO</text><rect id="b"/><!-- note --></svg>'
    const out = filterScene(svg, 'hue-rotate(90deg)')
    const groups = out.match(/<g data-scene-filter="1"[^>]*>/g) ?? []
    expect(groups).toHaveLength(2)
    expect(out.indexOf('<rect id="a"/>')).toBeGreaterThan(out.indexOf('data-scene-filter'))
    // the digits, their glow and the words are not inside a filter group
    const inside = [...out.matchAll(/<g data-scene-filter="1"[^>]*>([\s\S]*?)<\/g><(?!\/)/g)].map((m) => m[1]).join('')
    expect(inside).not.toContain('data-cd=')
    expect(inside).not.toContain('#digits')
    expect(inside).not.toContain('data-cdt')
    expect(out.replace(/<g data-scene-filter="1"[^>]*>|<\/g>/g, '')).toBe(svg.replace(/<\/g>/g, ''))
  })

  it('leaves damaged SVG alone', () => {
    expect(filterScene('<svg><g><rect/></svg>', 'brightness(50%)')).toBe('<svg><g><rect/></svg>')
    expect(filterScene('<p>no svg</p>', 'brightness(50%)')).toBe('<p>no svg</p>')
  })

  it('the real Christmas template: every digit stays outside the filter and the result is still one SVG', () => {
    const t = src('resources/countdowns/christmas.svg')
    const plain = instantiateDesign(t, 300, undefined, 'x-', true)
    expect(plain).not.toContain('data-scene-filter') // no change asked for: nothing added
    const out = instantiateDesign(t, 300, { hue: 120, bright: 80 }, 'x-', true)
    expect(out).toContain('style="filter:hue-rotate(120deg) brightness(80%)"')
    const doc = out.split(/(<g data-scene-filter="1"[^>]*>)/)
    expect(doc.length).toBeGreaterThan(1)
    // count opening and closing <g> to make sure the groups are balanced
    const opens = (out.match(/<g\b/g) ?? []).length, closes = (out.match(/<\/g>/g) ?? []).length
    expect(opens).toBe(closes)
    // the old photo way (filter on <image>) is not used for a drawn scene
    expect(out).not.toMatch(/<image style="filter/)
  })

  it('the designers show the scene colour for the drawn Scenes', () => {
    for (const f of ['src/renderer/src/operator/CountdownTemplates.tsx', 'src/renderer/src/operator/CountdownDesigner.tsx']) expect(src(f)).toMatch(/designIsScene\((current|d)\)\) && <SceneHue/)
  })
})

describe('Round 67: several fonts out of one collection', () => {
  it('ticks fonts and keeps the collection open for more than one', () => {
    const dlg = src('src/renderer/src/operator/AddFontDialog.tsx')
    expect(dlg).toContain('data-font-face')
    expect(dlg).toContain('data-font-tick-all')
    expect(dlg).toContain('`Add ${ticked.length} fonts`')
    expect(src('src/main/ipc.ts')).toContain("if (typeof f.index !== 'number') ownFontPicks.delete(token as string)")
  })
})
