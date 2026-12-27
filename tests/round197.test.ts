import { describe, expect, it } from 'vitest'
import { layoutById, buildStageFeed } from '../src/shared/stage'
import { buildStagePayload } from '../src/shared/stagePayload'
import { initialOverlay } from '../src/shared/overlays'
import { DEFAULT_STAGE_AUTO, isStageAuto, slideContent, stageAutoFull, stageKindOf, stageLayoutNow, STAGE_AUTO_KINDS, type StageAuto, type StageFrom } from '../src/shared/stageAuto'
import type { Slide, SlideElement } from '../src/shared/types'
import { SettingsStore } from '../src/main/settings'
import { testDb } from './helpers'

const el = (kind: SlideElement['kind'], w: number, h: number, m: Partial<SlideElement> = {}): SlideElement => ({ id: 'e', kind, x: 0, y: 0, w, h, text: '', format: null, assetId: null, fit: 'contain', ...m })
const slide = (m: Partial<Slide> = {}): Slide => ({ id: 's', text: '', background: '#000000', ...m })
const web = (url: string): Slide => slide({ elements: [el('web', 100, 100, { text: url })] })
const bg = (kind: 'image' | 'video' | 'motion') => ({ assetId: kind === 'motion' ? 0 : 4, kind, ...(kind === 'motion' ? { motion: 'aurora' } : {}), dim: 0, fit: 'cover' as const })
const video = { asset: { id: 9, kind: 'video' as const, title: 'Clip' }, status: 'playing' as const }
const layout = (s: Slide | null, from: StageFrom = 'other', playing: Parameters<typeof stageKindOf>[2] = null) => layoutById([], stageLayoutNow({ stageLayoutId: DEFAULT_STAGE_AUTO.other, stageAuto: { ...DEFAULT_STAGE_AUTO, on: true } }, stageKindOf(s, from, playing))).id.replace('builtin:', '')

describe('round 197: Auto picks the stage layout by what is live', () => {
  it('Framed: PowerPoint, web slides, presentations, pictures', () => {
    const words = slide({ elements: [el('text', 90, 30, { text: 'Point one' })] }), pic = slide({ elements: [el('image', 100, 100, { assetId: 4 })] })
    expect([words, pic].map((s) => layout(s, 'powerpoint'))).toEqual(['framed-notes', 'framed-notes']); expect([words, pic].map((s) => layout(s, 'slides'))).toEqual(['framed-notes', 'framed-notes'])
    for (const u of ['https://www.canva.com/design/x/view', 'https://docs.google.com/presentation/d/x/edit', 'https://prezi.com/view/x']) for (const f of ['slides', 'other'] as const) expect(layout(web(u), f)).toBe('framed-notes')
    expect(layout(pic)).toBe('framed-notes'); expect(layout(slide({ media: bg('image') }))).toBe('framed-notes')
    expect(layout(slide({ elements: [el('shape', 100, 100, { fill: { type: 'image', assetId: 4 } as never })] }))).toBe('framed-notes')
  })
  it('Large: videos, websites, motion loops, also inside a presentation', () => {
    for (const f of ['slides', 'other', 'powerpoint'] as const) {
      for (const u of ['https://www.youtube.com/watch?v=x', 'https://youtu.be/x', 'https://vimeo.com/1', 'https://pages.example/', 'https://www.canva.com/']) expect(layout(web(u), f)).toBe('current-large')
      expect(layout(slide({ media: bg('motion') }), f)).toBe('current-large'); expect(layout(slide({ media: bg('video') }), f)).toBe('current-large')
    }
    expect(layout(slide({ action: { type: 'playMedia', asset: video.asset } }))).toBe('current-large')
  })
  it('Lyrics: songs (also without words), Bible, text over anything, countdown, camera, sound', () => {
    expect(layout(slide({ text: 'Morning light', media: bg('motion') }), 'song')).toBe('lyrics-next'); expect(layout(slide({ media: bg('motion') }), 'song')).toBe('lyrics-next')
    for (const k of ['image', 'video', 'motion'] as const) expect(layout(slide({ text: 'Let us pray', media: bg(k) }))).toBe('lyrics-next')
    expect(layout(slide({ elements: [el('camera', 100, 100)] }))).toBe('lyrics-next'); expect(layout(slide())).toBe('lyrics-next'); expect(layout(null)).toBe('lyrics-next')
    expect(slideContent(slide({ action: { type: 'playMedia', asset: { id: 3, kind: 'audio', title: 'Song' } } }))).toBeNull()
  })
  it('a picture beside words counts when it covers half of the slide; a hidden one never', () => {
    const t = el('text', 40, 30, { text: 'Lunch' })
    expect(slideContent(slide({ elements: [el('image', 20, 20, { assetId: 4 }), t] }))).toBeNull(); expect(slideContent(slide({ elements: [el('image', 100, 60, { assetId: 4 }), t] }))).toBe('image')
    expect(slideContent(slide({ elements: [el('image', 400, 60, { x: 90, assetId: 4 }), t] }))).toBeNull() // mostly outside the slide
    expect(slideContent(slide({ elements: [el('image', 100, 100, { assetId: 4, hidden: true })] }))).toBeNull()
  })
  it('a playing video wins until it ends', () => {
    expect(layout(web('https://www.canva.com/design/x/view'), 'slides', video)).toBe('current-large'); expect(layout(null, 'other', { ...video, status: 'paused' })).toBe('current-large')
    for (const status of ['ended', 'idle', 'error'] as const) expect(layout(web('https://www.canva.com/design/x/view'), 'slides', { ...video, status })).toBe('framed-notes')
    expect(layout(slide({ text: 'Hi' }), 'other', { ...video, asset: { id: 1, kind: 'audio', title: 'x' } })).toBe('lyrics-next')
  })
  it('keeps choices saved before, in the settings and in a backup, except the old standard for decks', () => {
    const old = { on: true, song: 'builtin:chords', slides: 'builtin:slides', powerpoint: 'mine', other: 'builtin:band' } as unknown as StageAuto
    expect(isStageAuto(old)).toBe(true); expect(isStageAuto({ ...DEFAULT_STAGE_AUTO, web: 5 })).toBe(false); expect(isStageAuto({ on: true, song: 'x' })).toBe(false)
    expect(stageAutoFull(old)).toEqual({ ...DEFAULT_STAGE_AUTO, on: true, song: 'builtin:chords', powerpoint: 'mine', other: 'builtin:band' })
    const chosen = { ...DEFAULT_STAGE_AUTO, powerpoint: 'builtin:slides' }; expect(stageAutoFull(chosen)).toEqual(chosen) // chosen since: stays
    const s = new SettingsStore(testDb()); s.set('stageAuto', old); s.set('stageLayoutId', 'builtin:sermon')
    expect(s.get('stageAuto')).toMatchObject({ on: false, slides: 'builtin:framed-notes', powerpoint: 'mine', webslides: 'builtin:framed-notes' }); s.set('stageLayoutId', 'auto'); expect(s.get('stageAuto').on).toBe(true)
    for (const k of STAGE_AUTO_KINDS) expect(layoutById([], DEFAULT_STAGE_AUTO[k.id]).id).toBe(DEFAULT_STAGE_AUTO[k.id])
  })
  it('a tablet names a loop, and what comes next when it cannot draw it', () => {
    const live = { current: slide({ id: 'a', media: bg('motion'), group: 'Hexagon' }), black: false, frozen: null, textCleared: false, zoom: { scale: 1, x: 50, y: 50 } } as never
    const f = buildStageFeed(live, [slide({ id: 'a', media: bg('motion'), group: 'Hexagon' }), { ...web('https://www.youtube.com/watch?v=x'), id: 'b', label: 'Sermon clip', group: 'Web' }], 'loop')
    expect(f.next).toBe('Sermon clip')
    expect(buildStagePayload(f, layoutById([], 'builtin:current-large'), initialOverlay, [], 0).items.find((i) => i.kind === 'current')!.text).toBe('Hexagon')
  })
})
