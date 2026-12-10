import { describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'fs'
import { dropExpired, initialOverlay, nextExpiry, reduceOverlay } from '../src/shared/overlays'
import { quickMessage } from '../src/shared/chat'
import { buildBrowserOutput } from '../src/shared/browserOutput'
import { initialLive } from '../src/shared/liveReducer'
import { isPhoneAnnouncement, parseRemoteCommand, quickOnScreen } from '../src/shared/remote'
import { REMOTE_ROLES, commandAllowed, commandPermission } from '../src/shared/remoteUsers'
import { OverlayController } from '../src/main/overlayController'
import { toastBottom, TOAST_BOTTOM } from '../src/renderer/src/operator/Toasts'

const src = (p: string): string => readFileSync(p, 'utf8')
const T0 = 1_000_000
const announce = (now: number) => quickMessage({ text: 'Parking lot B is full', target: 'audience', seconds: 20, position: 'lower' }, now)

describe('Round 74 bug: a phone announcement stayed on the phone screen', () => {
  it('the web output (the phone picture, browser sources) no longer lists it after its time', () => {
    const s = reduceOverlay(initialOverlay, { type: 'showMessage', message: announce(T0) }, T0)
    const opts = { width: 1920, height: 1080, transitionType: 'cut', transitionMs: 0, media: null, camera: null } as never
    expect(buildBrowserOutput(initialLive, s, { ...(opts as object), now: T0 + 5_000 } as never).messages).toHaveLength(1)
    expect(buildBrowserOutput(initialLive, s, { ...(opts as object), now: T0 + 20_001 } as never).messages).toHaveLength(0)
  })
  it('expired messages leave the state (with a new revision, so every output redraws)', () => {
    const s = reduceOverlay(initialOverlay, { type: 'showMessage', message: announce(T0) }, T0)
    expect(nextExpiry(s)).toBe(T0 + 20_000)
    expect(dropExpired(s, T0 + 19_999)).toBe(s)
    const d = dropExpired(s, T0 + 20_000)
    expect(d.messages).toHaveLength(0); expect(d.revision).toBe(s.revision + 1)
    expect(nextExpiry(d)).toBeNull()
  })
  it('the main process removes it at its time and tells everyone', () => {
    vi.useFakeTimers(); vi.setSystemTime(T0)
    try {
      const seen: number[] = []
      const c = new OverlayController((s) => seen.push(s.messages.length))
      c.dispatch({ type: 'showMessage', message: announce(T0) }, T0)
      expect(seen).toEqual([1])
      vi.advanceTimersByTime(19_000); expect(seen).toEqual([1])
      vi.advanceTimersByTime(1_100); expect(seen).toEqual([1, 0])
      expect(c.get().messages).toHaveLength(0)
    } finally { vi.useRealTimers() }
  })
  it('the phone Messages buttons use the clock too', () => {
    expect(src('src/shared/remote.ts')).toContain('showing: activeMessages(i.overlay, i.now ?? Date.now()).some((s) => s.def.id === m.id)')
  })
})

describe('Round 74: take down what Announce on screen put up', () => {
  it('knows what came from the phone', () => {
    const s = reduceOverlay(initialOverlay, { type: 'showMessage', message: announce(T0) }, T0)
    expect(isPhoneAnnouncement('quick-abc-1')).toBe(true); expect(isPhoneAnnouncement('quick-lower')).toBe(false)
    expect(quickOnScreen('quick-x1-1', s, T0 + 1000)).toEqual({ slide: true, announcements: 1 })
    expect(quickOnScreen('12:3', s, T0 + 30_000)).toEqual({ slide: false, announcements: 0 })
  })
  it('a command with the Announce permission (so a Stage Manager can take down its own), not Black', () => {
    expect(parseRemoteCommand({ type: 'quickClear' })).toEqual({ type: 'quickClear' })
    expect(commandPermission({ type: 'quickClear' })).toBe('announce')
    const sm = REMOTE_ROLES.find((r) => r.id === 'stage-manager')!.permissions
    const band = REMOTE_ROLES.find((r) => r.id === 'band')!.permissions
    expect(commandAllowed({ type: 'quickClear' }, sm)).toBe(true)
    expect(commandAllowed({ type: 'quickClear' }, band)).toBe(false)
  })
  it('the server hides the announcements and asks the operator to take down the full screen; the phone has the button', () => {
    const net = src('src/main/network.ts'); const op = src('src/renderer/src/operator/Operator.tsx'); const pages = src('src/main/web/pages.ts')
    expect(net).toContain("if (isPhoneAnnouncement(m.key)) this.d.overlay.dispatch({ type: 'hideMessage', id: m.key })")
    expect(net).toContain("if (q.slide) this.d.relay({ type: 'quickClear' })")
    expect(op).toContain("if (s.returnTo) void returnToFlow(); else if (before) s.goLiveSlide(before); else s.cmd({ type: 'clearAll' })")
    expect(pages).toContain("$('qTake').onclick=function(){send({type:'quickClear'})}")
  })
})

describe('Round 74: toasts stay clear of the media bar', () => {
  it('above the bottom bar, or above the media bar when it is open', () => {
    expect(toastBottom(null, 860)).toBe(TOAST_BOTTOM)
    expect(toastBottom(690, 860)).toBe(178)
    expect(toastBottom(850, 860)).toBe(TOAST_BOTTOM)
  })
})
