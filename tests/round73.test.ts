import { describe, expect, it } from 'vitest'
import { readFileSync } from 'fs'
import { parseRemoteCommand, videoCommands, videoNote, type RemoteCommand } from '../src/shared/remote'
import { REMOTE_ROLES, commandAllowed, commandPermission } from '../src/shared/remoteUsers'
import { DEFAULT_REMOTE_DESIGN, fullDesign } from '../src/shared/remoteDesign'
import { initialMedia } from '../src/shared/mediaReducer'
import type { MediaState } from '../src/shared/types'

const src = (p: string): string => readFileSync(p, 'utf8')
const video = { id: 4, kind: 'video' as const, title: 'Youth camp' }
const st = (p: Partial<MediaState>): MediaState => ({ ...initialMedia, ...p }) as MediaState

describe('Round 73: jump to a place in the screen video from the phone', () => {
  it('a position in milliseconds is accepted (rounded), nothing else', () => {
    expect(parseRemoteCommand({ type: 'video', op: 'seek', value: 12_345.6 })).toEqual({ type: 'video', op: 'seek', value: 12_346 })
    for (const value of [-1, 90_000_000, '5', NaN, undefined]) expect(parseRemoteCommand({ type: 'video', op: 'seek', value })).toBeNull()
  })
  it('the player seeks there, kept just inside the end', () => {
    const m = st({ asset: video, status: 'playing', playing: true, durationMs: 60_000 })
    expect(videoCommands('seek', m, 30_000)).toEqual([{ type: 'seek', ms: 30_000 }])
    expect(videoCommands('seek', m, 99_000)).toEqual([{ type: 'seek', ms: 59_750 }])
    expect(videoCommands('seek', { ...m, durationMs: 0 }, 5_000)).toEqual([{ type: 'seek', ms: 5_000 }])
    expect(() => videoCommands('seek', m)).toThrow(/position is missing/)
  })
})

describe('Round 73: the operator is told who changed the video', () => {
  it('says who and what in one line', () => {
    expect(videoNote('volume', 'Anna', st({}), 0.35)).toBe('Anna set the video volume to 35%.')
    expect(videoNote('mute', 'Anna', st({ muted: true }))).toBe('Anna turned the video sound off.')
    expect(videoNote('mute', 'Anna', st({ muted: false }))).toBe('Anna turned the video sound on.')
    expect(videoNote('seek', 'Media desk', st({}), 75_000)).toBe('Media desk moved the video to 1:15.')
    expect(videoNote('stop', '', st({}))).toBe('A phone stopped the video.')
  })
  it('the server passes the person (or the Control API) and the operator shows it as a toast', () => {
    const web = src('src/main/webServer.ts'); const net = src('src/main/network.ts'); const op = src('src/renderer/src/operator/Operator.tsx')
    // Round 154: a technician desk is named with its computer; a phone keeps the person (or the main PIN, or the role).
    expect(web).toContain("a.name || (a.who === null ? 'A phone with the main PIN' : a.role)")
    expect(web).toContain('await this.deps.execute(cmd, by)')
    expect(web).toContain("this.deps.execute(cmd, 'The Control API')")
    expect(net).toContain("this.d.relay({ type: 'note', text: videoNote(cmd.op, by, this.d.media.get(), cmd.value) })")
    expect(op).toContain("if (c.type === 'note') { toast(c.text, 'info', { key: 'phone-note' }); return }")
  })
})

describe('Round 73: phone roles and the screen video', () => {
  const vid: RemoteCommand = { type: 'video', op: 'stop' }
  const role = (id: string) => REMOTE_ROLES.find((r) => r.id === id)!.permissions
  it('each role: who may control the video', () => {
    expect(commandPermission(vid)).toBe('screen')
    expect(commandAllowed(vid, role('technical-head'))).toBe(true)
    expect(commandAllowed(vid, role('media-tech'))).toBe(true)
    // The Stage Manager can start a video with Announce (Quick show on the phone), so can also pause and stop it.
    expect(commandAllowed(vid, role('stage-manager'))).toBe(true)
    expect(commandAllowed(vid, role('presenter'))).toBe(false)
    expect(commandAllowed(vid, role('band'))).toBe(false)
    expect(commandAllowed(vid, role('custom'))).toBe(false)
    // Announce does not open the rest of the Screen permission.
    expect(commandAllowed({ type: 'black', state: 'toggle' } as RemoteCommand, role('stage-manager'))).toBe(false)
  })
  it('the server checks with commandAllowed; the phone shows the card with Screen or Announce', () => {
    expect(src('src/main/webServer.ts')).toContain('if (!commandAllowed(cmd, a.permissions)) {')
    const pages = src('src/main/web/pages.ts')
    expect(pages).toContain("video:['screen','announce']")
    expect(pages).toContain('<div data-sec="video"><div id="videoSec" hidden>')
    expect(pages).toContain("send({type:'video',op:'seek',value:Math.round(Number(pos.value)/1000*vidUi.dur)})")
  })
  it('the Video card is a design section under Screen, also for designs saved before it existed', () => {
    const ids = DEFAULT_REMOTE_DESIGN.sections.map((s) => s.id)
    expect(ids.indexOf('video')).toBe(ids.indexOf('screen') + 1)
    const old = { ...DEFAULT_REMOTE_DESIGN, sections: DEFAULT_REMOTE_DESIGN.sections.filter((s) => s.id !== 'video').reverse() }
    const got = fullDesign(old).sections.map((s) => s.id)
    expect(got.indexOf('video')).toBe(got.indexOf('screen') + 1)
    expect(got).toHaveLength(ids.length)
  })
})
