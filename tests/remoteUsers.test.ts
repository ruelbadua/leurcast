import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { RemoteAuth } from '../src/main/remoteAuth'
import { WebServer } from '../src/main/webServer'
import { remotePage } from '../src/main/web/pages'
import { buildBrowserOutput } from '../src/shared/browserOutput'
import { initialAudio } from '../src/shared/audioBin'
import { initialStream } from '../src/shared/stream'
import { initialRecord } from '../src/shared/record'
import { DEFAULT_CAMERA } from '../src/shared/camera'
import { buildRemoteState, DEFAULT_NETWORK, type NetworkSettings, type RemoteCommand } from '../src/shared/remote'
import { reduceLive } from '../src/shared/liveReducer'
import { buildStagePayload } from '../src/shared/stagePayload'
import { BUILTIN_LAYOUTS, SAMPLE_FEED } from '../src/shared/stage'
import { ChatService } from '../src/main/chatService'
import type { QuickRequest } from '../src/shared/chat'
import type { LiveState, OverlayState } from '../src/shared/types'
import { areRemoteUsers, commandPermission, newRemoteUser, roleOf, type RemoteUser } from '../src/shared/remoteUsers'
import { isNetworkSettings } from '../src/shared/remote'

const KEY = 'a'.repeat(32)
const dir = mkdtempSync(join(tmpdir(), 'cuedeck-users-'))
const mediaPath = join(dir, 'clip.bin')
writeFileSync(mediaPath, Buffer.from('0123456789'))

const users: RemoteUser[] = [
  { id: 'tech', name: 'Sam', role: 'media-tech', permissions: [...roleOf('media-tech').permissions], code: '111111', enabled: true },
  { id: 'band', name: 'Jo', role: 'band', permissions: [...roleOf('band').permissions], code: '222222', enabled: true },
  { id: 'off', name: 'Lee', role: 'technical-head', permissions: [...roleOf('technical-head').permissions], code: '333333', enabled: false }
]
let net: NetworkSettings = { ...DEFAULT_NETWORK, remoteEnabled: true, outputEnabled: true, pin: '4821', users }
let live: LiveState = reduceLive({ current: null, black: false, textCleared: false, bgCleared: false, frozen: null, testPattern: false, cut: false, build: 0, zoom: { scale: 1, x: 50, y: 50 }, rehearsal: false, revision: 0 }, { type: 'goLive', slide: { id: 's', text: 'Hello church', background: '#112233', label: 'Verse' } })
const overlay: OverlayState = { timers: {}, messages: [], props: [], revision: 0 }
const executed: RemoteCommand[] = []
let outputAllowed = true
const chat = new ChatService(() => {})
const quickShown: QuickRequest[] = []
const server = new WebServer({
  network: () => net, outputKey: () => KEY, outputAllowed: () => outputAllowed, churchName: () => 'Grace <b>Church</b>',
  state: () => buildRemoteState({
    feed: { hasLive: true, title: 'Song', section: 'Verse', current: 'Hello church', next: 'More', nextSection: '', nextItem: '', position: '1 / 4', notes: '', chords: '', key: '', black: false, frozen: false, textCleared: false },
    macros: [{ id: 'm1', name: 'Start', color: '#336699', actions: [] }], timers: [], messages: [], props: [], overlay, audio: initialAudio, stream: initialStream, record: initialRecord, camera: DEFAULT_CAMERA, allowStream: net.allowStream, allowOverlay: net.allowOverlay, liveSlideId: 's1', outlineRev: 3
  }),
  stage: () => buildStagePayload(SAMPLE_FEED, BUILTIN_LAYOUTS[0], overlay, [], 0),
  outline: () => ({ rev: 3, slides: [{ id: 's1', label: 'Verse 1', group: 'Song', text: 'Hello church' }] }),
  output: () => buildBrowserOutput(live, overlay, { transitionType: 'push', transitionMs: 400, width: 1920, height: 1080 }),
  execute: async (c) => { if (c.type === 'macro' && c.id === 'boom') throw new Error('No such macro.'); executed.push(c) },
  chatList: (since) => chat.list(since), chatPost: (client, name, text) => chat.fromPhone(client, name, text), quick: (q) => { quickShown.push(q) },
  media: (id) => (id === 7 ? { path: mediaPath, mime: 'video/mp4' } : null),
  auth: new RemoteAuth()
})
let base = ''
beforeAll(async () => { const s = await server.start('127.0.0.1', 0); base = `http://127.0.0.1:${s.port}` })
afterAll(async () => { await server.stop() })

const post = (path: string, body: unknown, headers: Record<string, string> = {}) => fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) })
const login = async (pin = '4821'): Promise<string> => { const r = await post('/api/login', { pin }); return ((await r.json()) as { token: string }).token }
const auth = (t: string) => ({ Authorization: `Bearer ${t}` })


describe('people with their own access code', () => {
  it('signs a person in with their code and tells the page who they are and what they may do', async () => {
    const t = await login('222222')
    const s = await (await fetch(base + '/api/state', { headers: auth(t) })).json()
    expect(s.access).toMatchObject({ who: 'band', name: 'Jo', role: 'Band / Technical Area', permissions: ['stage', 'chat'] })
    expect(s.stream.allowed).toBe(false)
    expect(s.quick.allowed).toBe(false)
  })
  it('refuses what a role does not include, on the server', async () => {
    executed.length = 0
    const band = await login('222222')
    expect((await post('/api/command', { type: 'next' }, auth(band))).status).toBe(403)
    expect((await post('/api/command', { type: 'clear', what: 'all' }, auth(band))).status).toBe(403)
    expect((await post('/api/command', { type: 'stageLayout', id: 'builtin:chords' }, auth(band))).status).toBe(200)
    expect((await post('/api/quick', { text: 'Hi', target: 'stage', seconds: 20, position: 'lower' }, auth(band))).status).toBe(403)
    const tech = await login('111111')
    expect((await post('/api/command', { type: 'next' }, auth(tech))).status).toBe(200)
    expect((await post('/api/command', { type: 'stream', op: 'start' }, auth(tech))).status).toBe(403)
    expect(executed.map((c) => c.type)).toEqual(['stageLayout', 'next'])
  })
  it('lets a person with Announce show a message even when the PIN switch is off, and names them in chat', async () => {
    quickShown.length = 0
    const tech = await login('111111')
    expect((await post('/api/quick', { text: 'Mic 2 is down', target: 'stage', seconds: 20, position: 'lower' }, auth(tech))).status).toBe(200)
    expect(quickShown).toHaveLength(1)
    await post('/api/chat', { name: 'anything', text: 'Ready for the sermon' }, auth(tech))
    const list = await (await fetch(base + '/api/chat?since=0', { headers: auth(tech) })).json()
    expect(list.messages.at(-1)).toMatchObject({ name: 'Sam', text: 'Ready for the sermon' })
  })
  it('does not let a turned-off person in, and signs a person out when they are turned off', async () => {
    expect((await post('/api/login', { pin: '333333' })).status).toBe(401)
    const t = await login('111111')
    net = { ...net, users: users.map((u) => (u.id === 'tech' ? { ...u, enabled: false } : u)) }
    expect((await fetch(base + '/api/state', { headers: auth(t) })).status).toBe(401)
    net = { ...net, users }
  })
  it('the main PIN keeps full access, with the stream behind its own switch', async () => {
    const t = await login()
    const s = await (await fetch(base + '/api/state', { headers: auth(t) })).json()
    expect(s.access.who).toBeNull()
    expect(s.access.permissions).toContain('slides')
    expect(s.access.permissions).not.toContain('stream')
    expect((await post('/api/command', { type: 'stream', op: 'start' }, auth(t))).status).toBe(403)
  })
  it('the page signs in from the QR code and hides what is not allowed', () => {
    const html = remotePage('n', 'Church')
    expect(html).toContain('code=(\\d{6})')
    expect(html).toContain("NEED={controls:'slides'")
    expect(html).toContain('data-sec="stage"')
  })
})

describe('people: rules', () => {
  it('needs unique codes that are not the PIN, and at most eight people', () => {
    expect(areRemoteUsers(users, '4821')).toBe(true)
    expect(areRemoteUsers(users, '111111')).toBe(false)
    expect(areRemoteUsers([users[0], { ...users[1], code: '111111' }], '4821')).toBe(false)
    expect(isNetworkSettings({ ...net, users: [...users, { ...users[0], id: 'x', code: '999999', permissions: ['fly'] }] })).toBe(false)
    expect(isNetworkSettings({ ...DEFAULT_NETWORK })).toBe(true) // older settings without people stay valid
  })
  it('a new person gets the role permissions and a fresh code', () => {
    let n = 0
    const u = newRemoteUser('  ', 'stage-manager', ['500000'], () => [0.4444444, 0.5][n++ % 2])
    expect(u.name).toBe('Stage Manager')
    expect(u.permissions).toEqual(['overlays', 'announce', 'stage', 'chat'])
    expect(u.code).toMatch(/^\d{6}$/)
    expect(u.code).not.toBe('500000')
  })
  it('every phone command needs one permission', () => {
    expect(commandPermission({ type: 'goto', slideId: 'a' })).toBe('slides')
    expect(commandPermission({ type: 'ptz', cmd: { op: 'home' } as never })).toBe('camera')
    expect(commandPermission({ type: 'record', op: 'start' })).toBe('stream')
    expect(commandPermission({ type: 'prop', op: 'toggle', id: 'p' })).toBe('overlays')
  })
})
