import { readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { applyCue, isCountdownCue, lookOf, withLook, LOOK_KEYS, type CountdownCue } from '../src/shared/countdownItem'
import { DEFAULT_SETTINGS } from '../src/shared/validate'
import { addItem, createPlaylist, freezeCountdownLooks, getPlaylist } from '../src/main/playlistRepo'
import { testDb } from './helpers'

const src = (f: string) => readFileSync(join(__dirname, '..', f), 'utf8')
const shared = { ...DEFAULT_SETTINGS.countdown, caption: 'Service starts in', design: 'aurora', color: '#ffffff' }
const cue = (over: Partial<CountdownCue> = {}): CountdownCue => ({ mode: 'duration', durationSec: 300, toTime: '10:00', caption: '', ...over })

describe('Round 110: each countdown item keeps its own look', () => {
  it('an item with a look ignores the shared screen’s look', () => {
    const a = cue({ look: { ...lookOf(shared), design: 'custom:first', color: '#ff0000' } })
    const later = { ...shared, design: 'custom:second', color: '#00ff00', bgMotion: 'svg-x' }
    const shown = applyCue(later, a)
    expect(shown.design).toBe('custom:first')
    expect(shown.color).toBe('#ff0000')
    expect(shown.bgMotion ?? null).toBe(a.look?.bgMotion ?? null) // the item's own, not the shared screen's 'svg-x'
    expect(applyCue(later, cue({ look: { design: 'x' } })).bgMotion).toBeUndefined() // a key the look leaves out stays out
    expect(shown.durationSec).toBe(300)
  })

  it('an item without a look (saved before Round 110) still follows the shared screen', () => {
    expect(applyCue(shared, cue()).design).toBe('aurora')
  })

  it('changing one item’s look leaves another item alone', () => {
    const a = cue({ look: lookOf(shared) }), b = cue({ look: lookOf(shared) })
    const a2 = withLook(a, shared, { design: 'custom:new', animation: 'pulse' })
    expect(a2.look?.design).toBe('custom:new')
    expect(a2.look?.animation).toBe('pulse')
    expect(b.look?.design).toBe('aurora')
    expect(a.look?.design).toBe('aurora') // the original object is not changed either
    expect(withLook(a2, shared, { design: undefined }).look).not.toHaveProperty('design')
  })

  it('looks are checked when saved', () => {
    expect(isCountdownCue(cue({ look: lookOf(shared) }))).toBe(true)
    expect(isCountdownCue(cue({ look: { mode: 'clock' } as never }))).toBe(false) // a timing key is not part of the look
    expect(isCountdownCue(cue({ look: { endText: 'x'.repeat(70_000) } }))).toBe(false)
    expect(isCountdownCue(cue({ look: [] as never }))).toBe(false)
    expect(LOOK_KEYS).not.toContain('caption')
  })

  it('start-up gives old countdown items the look they show today, once, and keeps everything else', () => {
    const db = testDb()
    const p = createPlaylist(db, { name: 'S', eventName: '', serviceDate: null, isTemplate: false })
    addItem(db, p.id, { type: 'slide', title: 'Countdown', text: 'x', background: '#112233', countdown: cue() })
    addItem(db, p.id, { type: 'slide', title: 'Own', text: 'y', background: '#112233', countdown: cue({ caption: 'Mine', look: { design: 'keep' } }) })
    addItem(db, p.id, { type: 'slide', title: 'Plain', text: 'z', background: '#112233' })
    expect(freezeCountdownLooks(db, shared)).toBe(1)
    const items = getPlaylist(db, p.id)!.items
    expect(items[0].custom?.countdown?.look?.design).toBe('aurora')
    expect(items[0].custom?.countdown?.caption).toBe('Service starts in')
    expect(items[0].custom?.title).toBe('Countdown')
    expect(items[1].custom?.countdown?.look).toEqual({ design: 'keep' })
    expect(items[2].custom?.countdown).toBeUndefined()
    expect(freezeCountdownLooks(db, { ...shared, design: 'other' })).toBe(0) // once
    expect(getPlaylist(db, p.id)!.items[0].custom?.countdown?.look?.design).toBe('aurora')
  })

  it('the editor, the designer and new items write to the item, not to the shared countdown', () => {
    const edit = src('src/renderer/src/operator/countdownItemEdit.ts')
    expect(edit).toMatch(/if \(!it\) \{ await op\.saveSetting\('countdown'/)
    expect(edit.match(/saveSetting\('countdown'/g)?.length).toBe(1) // only when no item is being edited
    const designer = src('src/renderer/src/operator/CountdownDesigner.tsx')
    expect(designer).not.toMatch(/saveSetting\('countdown'/)
    expect(src('src/renderer/src/operator/store.ts')).toMatch(/look: cue\.look \?\? lookOf\(shared\)/)
    expect(src('src/main/index.ts')).toMatch(/freezeCountdownLooks\(db, settings\.get\('countdown'\)\)/)
  })

  it('a single web page shows only the live page, not also a card', () => {
    const c = src('src/renderer/src/operator/SlideCollection.tsx')
    expect(c).toMatch(/p\.slides\.length === 1 \? p\.slides\[0\] : null/)
    expect(c).toMatch(/sole=\{\{ inPreview/)
    const w = src('src/renderer/src/operator/WebSlidePreview.tsx')
    expect(w).toMatch(/Put in Preview/)
    expect(w).toMatch(/data-web-status/)
  })

  it('a video item plays in the preview only, and the audience screen is untouched until Play on the audience screen', () => {
    const b = src('src/renderer/src/operator/PlaylistBody.tsx')
    expect(b).toMatch(/aria-label=\{lp\.playing \? 'Pause the preview' : 'Play in preview'\}/)
    expect(b).toMatch(/data-local-preview/)
    // the preview's own buttons never send a media command (only Play on the audience screen / Go Live does)
    const toggle = b.slice(b.indexOf('const toggleLocal'), b.indexOf('\n', b.indexOf('const toggleLocal')))
    expect(toggle).not.toMatch(/command\(/)
    expect(b).toMatch(/if \(localMode\) \{ if \(local\.current\) local\.current\.currentTime = scrub \/ 1000 \}/)
    expect(b).toMatch(/const sendLive = \(\) => \{ local\.current\?\.pause\(\)/)
  })
})
