import { afterEach, describe, expect, it } from 'vitest'
import {
  areCustomDesigns, cdAlertOn, CD_ANIMS, CD_ENTERS, copyDesign, designFromBuiltin, isCdBackground, isCdElement, isCustomDesign, newElement, STARTER_DESIGNS
} from '../src/shared/countdownCustom'
import { COUNTDOWN_DESIGNS } from '../src/shared/countdownDesigns'
import { validateSetting } from '../src/shared/validate'
import { DEFAULT_OBS, OBS_EVENT_SUBS, identifyMessage, readObsEvent, type ObsSettings } from '../src/shared/obs'
import { ObsLink, type WsFactory, type WsLike } from '../src/main/obs'
import { startObsStandIn, type ObsStandIn } from './fixtures/obsStandIn.mjs'

describe('Round 60: animations in the Countdown designer', () => {
  it('accepts entrances, animations and the last-seconds alert, and refuses bad values', () => {
    const t = newElement('timer', { enter: 'pop', enterDelay: 1.5, enterDuration: 0.6, anim: 'flip', alert: true, alertColor: '#ff0000' })
    expect(isCdElement(t)).toBe(true)
    for (const x of CD_ENTERS) expect(isCdElement({ ...t, enter: x.id }), x.id).toBe(true)
    for (const a of CD_ANIMS) expect(isCdElement({ ...t, anim: a.id }), a.id).toBe(true)
    expect(CD_ANIMS.some((a) => a.id === 'ring')).toBe(false) // the ring is a Progress box here
    expect(isCdElement({ ...t, enter: 'explode' })).toBe(false)
    expect(isCdElement({ ...t, anim: 'ring' })).toBe(false)
    expect(isCdElement({ ...t, enterDelay: 11 })).toBe(false)
    expect(isCdElement({ ...t, enterDuration: 0.1 })).toBe(false)
    expect(isCdElement({ ...t, alertColor: 'red' })).toBe(false)
    // designs saved before Round 60 (no animation fields) still load
    expect(areCustomDesigns(STARTER_DESIGNS)).toBe(true)
  })

  it('the alert is on only in the last ten seconds of a timer box that asks for it', () => {
    const t = newElement('timer', { alert: true })
    expect(cdAlertOn(t, 10_000, false)).toBe(true)
    expect(cdAlertOn(t, 3_000, false)).toBe(true)
    expect(cdAlertOn(t, 10_001, false)).toBe(false)
    expect(cdAlertOn(t, 0, false)).toBe(false)
    expect(cdAlertOn(t, 3_000, true)).toBe(false)
    expect(cdAlertOn({ ...t, alert: false }, 3_000, false)).toBe(false)
    expect(cdAlertOn(newElement('text', { alert: true }), 3_000, false)).toBe(false)
  })
})

describe('Round 60: built-in countdowns made your own', () => {
  it('a design from a built-in keeps its look and takes text boxes', () => {
    for (const b of COUNTDOWN_DESIGNS) {
      const d = designFromBuiltin(b.id)!
      expect(isCustomDesign(d), b.id).toBe(true)
      expect(d.background).toMatchObject({ kind: 'builtin', builtin: b.id, hideDigits: false })
      expect(d.elements).toEqual([])
    }
    const look = { colors: { '#ff1744': '#00ff00' }, words: { 0: 'WE BEGIN SOON' } }
    const ring = designFromBuiltin('ring', look, 'Our ring')!
    expect(ring.name).toBe('Our ring')
    expect(ring.background.look).toEqual(look)
    expect(ring.background.look).not.toBe(look) // a copy: changing the countdown's look later does not change the design
    ring.elements.push(newElement('text', { text: 'Welcome to Grace Church', enter: 'up' }), newElement('text', { text: 'Coffee after the service', y: 80 }))
    expect(isCustomDesign(ring)).toBe(true)
    expect(isCustomDesign(copyDesign(ring))).toBe(true)
    expect(designFromBuiltin('nope')).toBeNull()
  })

  it('refuses a built-in background that names no design or carries a bad look', () => {
    const bg = designFromBuiltin('storm')!.background
    expect(isCdBackground(bg)).toBe(true)
    expect(isCdBackground({ ...bg, builtin: 'nope' })).toBe(false)
    expect(isCdBackground({ ...bg, builtin: null })).toBe(false)
    expect(isCdBackground({ ...bg, look: { colors: { red: '#000000' } } })).toBe(false)
    expect(isCdBackground({ ...bg, hideDigits: 'yes' })).toBe(false)
    // other kinds may keep a remembered built-in choice
    expect(isCdBackground({ ...bg, kind: 'color' })).toBe(true)
  })

  it('settings accept designs over built-ins', () => {
    const d = designFromBuiltin('christmas')!
    d.elements.push(newElement('timer', { anim: 'glow', alert: true }))
    d.background.hideDigits = true
    expect(validateSetting('countdownDesigns', [d]).ok).toBe(true)
    expect(validateSetting('countdownDesigns', [{ ...d, background: { ...d.background, builtin: 'missing' } }]).ok).toBe(false)
  })
})

const ws: WsFactory = (url) => new (globalThis as unknown as { WebSocket: new (u: string) => WsLike }).WebSocket(url)
const until = async (f: () => boolean, ms = 3000): Promise<void> => {
  const end = Date.now() + ms
  while (!f()) { if (Date.now() > end) throw new Error('timed out'); await new Promise((r) => setTimeout(r, 20)) }
}

describe('Round 60: OBS events', () => {
  let srv: ObsStandIn | null = null
  let link: ObsLink | null = null
  afterEach(async () => { link?.dispose(); link = null; await srv?.close(); srv = null })

  it('asks for the scene, input, output, scene item and studio mode events', () => {
    expect(OBS_EVENT_SUBS).toBe(4 | 8 | 64 | 128 | 1024)
    expect(JSON.parse(identifyMessage()).d.eventSubscriptions).toBe(OBS_EVENT_SUBS)
    expect(readObsEvent({ eventType: 'CurrentProgramSceneChanged', eventData: {} })).toBe('CurrentProgramSceneChanged')
    expect(readObsEvent({ eventType: 'InputVolumeMeters' })).toBeNull()
    expect(readObsEvent({})).toBeNull()
  })

  it('follows a change made in OBS itself at once, without waiting for the next read', async () => {
    srv = await startObsStandIn({ scenes: ['Camera', 'Slides', 'Walk-in'] })
    const settings: ObsSettings = { ...DEFAULT_OBS, enabled: true, port: srv.port }
    const states: { program?: string | null; streaming?: boolean; studioMode?: boolean }[] = []
    link = new ObsLink({
      settings: () => settings, password: () => '', pageUrl: () => null, size: () => ({ width: 1920, height: 1080 }),
      emit: (st) => states.push(st as never), ws, pollMs: 600_000, retryMs: 100
    })
    link.apply()
    await until(() => link!.state().connected)
    expect(srv.subscriptions()).toEqual([OBS_EVENT_SUBS])
    // Someone switches the scene in OBS: OBS sends an event and LeurCast reads it straight away (the regular read is 10 minutes off).
    srv.obs.program = 'Walk-in'
    srv.event('CurrentProgramSceneChanged', { sceneName: 'Walk-in' })
    await until(() => link!.state().program === 'Walk-in', 1500)
    srv.obs.streaming = true
    srv.event('StreamStateChanged', { outputActive: true })
    await until(() => link!.state().streaming === true, 1500)
    srv.obs.studioMode = true
    srv.event('StudioModeStateChanged', { studioModeEnabled: true })
    await until(() => link!.state().studioMode === true, 1500)
    // events LeurCast does not follow change nothing and do not make it read
    const n = states.length
    srv.event('InputVolumeMeters', {})
    await new Promise((r) => setTimeout(r, 200))
    expect(states.length).toBe(n)
  })

  it('a burst of events (a transition) is read once', async () => {
    srv = await startObsStandIn({ scenes: ['Camera', 'Slides'] })
    const settings: ObsSettings = { ...DEFAULT_OBS, enabled: true, port: srv.port }
    link = new ObsLink({ settings: () => settings, password: () => '', pageUrl: () => null, size: () => ({ width: 1920, height: 1080 }), ws, pollMs: 600_000, retryMs: 100 })
    link.apply()
    await until(() => link!.state().connected)
    await new Promise((r) => setTimeout(r, 200))
    const before = srv.reads()
    srv.obs.program = 'Slides'
    for (let i = 0; i < 6; i++) srv.event(i % 2 ? 'CurrentPreviewSceneChanged' : 'CurrentProgramSceneChanged', {})
    await until(() => link!.state().program === 'Slides', 1500)
    await new Promise((r) => setTimeout(r, 300))
    expect(srv.reads() - before).toBeGreaterThanOrEqual(1)
    expect(srv.reads() - before).toBeLessThanOrEqual(2) // one read, or one more if an event came in while it was reading
  })
})
