import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { RemoteAuth } from '../src/main/remoteAuth'
import { WebServer } from '../src/main/webServer'
import { commandFromPath, controlKeyFrom, controlStatus, doSegments, isControlKey, KeyGuard } from '../src/shared/controlApi'
import { buildRemoteState, DEFAULT_NETWORK, isNetworkSettings, type NetworkSettings, type RemoteCommand } from '../src/shared/remote'
import { backupStep, DEFAULT_RECORD, initialRecord, isRecordSettings } from '../src/shared/record'
import { initialAudio } from '../src/shared/audioBin'
import { initialStream } from '../src/shared/stream'
import { DEFAULT_CAMERA } from '../src/shared/camera'
import { FEATURES, PLAN_FEATURES } from '../src/shared/license'
import { DEFAULT_SETTINGS, validateSetting } from '../src/shared/validate'
import { LOCAL_SETTINGS } from '../src/shared/backup'
import { rendererErrorLine, ReportLimiter } from '../src/shared/rendererError'
import type { OverlayState } from '../src/shared/types'

const q = (s = ''): URLSearchParams => new URLSearchParams(s)

describe('Round 52: Control API addresses', () => {
  it('turns short addresses into the same commands a phone may send', () => {
    expect(commandFromPath(['next'])).toEqual({ type: 'next' })
    expect(commandFromPath(['previous'])).toEqual({ type: 'previous' })
    expect(commandFromPath(['item', 'next'])).toEqual({ type: 'item', op: 'next' })
    expect(commandFromPath(['black'])).toEqual({ type: 'black', state: 'toggle' })
    expect(commandFromPath(['black', 'on'])).toEqual({ type: 'black', state: 'on' })
    expect(commandFromPath(['freeze', 'off'])).toEqual({ type: 'freeze', state: 'off' })
    expect(commandFromPath(['clear'])).toEqual({ type: 'clear', what: 'all' })
    expect(commandFromPath(['clear', 'text'])).toEqual({ type: 'clear', what: 'text' })
    expect(commandFromPath(['hide-overlays'])).toEqual({ type: 'hideOverlays' })
    expect(commandFromPath(['macro', 'm1'])).toEqual({ type: 'macro', id: 'm1' })
    expect(commandFromPath(['timer', 't1', 'start'])).toEqual({ type: 'timer', op: 'start', id: 't1' })
    expect(commandFromPath(['message', 'x', 'show'])).toEqual({ type: 'message', op: 'show', id: 'x' })
    expect(commandFromPath(['prop', 'p'])).toEqual({ type: 'prop', op: 'toggle', id: 'p' })
    expect(commandFromPath(['stage-layout', 'big-clock'])).toEqual({ type: 'stageLayout', id: 'big-clock' })
    expect(commandFromPath(['zoom', 'in'])).toEqual({ type: 'zoom', step: 'in' })
    expect(commandFromPath(['audio', 'fade-out'])).toEqual({ type: 'audio', request: { type: 'fadeOut' } })
    expect(commandFromPath(['stream', 'start'])).toEqual({ type: 'stream', op: 'start' })
    expect(commandFromPath(['scripture'], q('ref=John 3:16&version=KJV'))).toEqual({ type: 'scripture', version: 'KJV', reference: 'John 3:16' })
  })

  it('refuses anything else, including bad values and extra parts', () => {
    for (const s of [[], ['delete'], ['black', 'maybe'], ['next', 'x'], ['timer', 't1'], ['timer', 't1', 'explode'], ['macro', 'x'.repeat(65)], ['audio', 'playlist'], ['stream', 'now'], ['', 'next'], ['clear', 'everything'], ['a', 'b', 'c', 'd']]) {
      expect(commandFromPath(s)).toBeNull()
    }
    expect(commandFromPath(['scripture'])).toBeNull() // no reference
    expect(commandFromPath(['scripture'], q('ref=John 3:16&version=<script>'))).toBeNull()
  })

  it('splits and decodes the address, and rejects broken encodings', () => {
    expect(doSegments('/api/v1/do/next')).toEqual(['next'])
    expect(doSegments('/api/v1/do/macro/Start%20service')).toEqual(['macro', 'Start service'])
    expect(doSegments('/api/v1/do/black/')).toEqual(['black'])
    expect(doSegments('/api/v1/do/%E0%A4%A')).toBeNull()
    expect(doSegments('/api/v1/status')).toBeNull()
  })

  it('reads the key from a bearer header, X-LeurCast-Key or ?key=, in that order', () => {
    expect(controlKeyFrom({ authorization: 'Bearer abc' }, q('key=zzz'))).toBe('abc')
    expect(controlKeyFrom({ authorization: 'bearer   abc ' }, q())).toBe('abc')
    expect(controlKeyFrom({ 'x-cuedeck-key': 'def' }, q('key=zzz'))).toBe('def')
    expect(controlKeyFrom({}, q('key=ghi'))).toBe('ghi')
    expect(controlKeyFrom({ authorization: 'Basic xyz' }, q())).toBe('')
    expect(controlKeyFrom({}, q(`key=${'k'.repeat(500)}`))).toHaveLength(100)
  })

  it('slows down wrong keys per device and overall', () => {
    const g = new KeyGuard(3, 1000, 5, 10_000)
    g.failure('a', 0); g.failure('a', 1)
    expect(g.blocked('a', 2)).toBe(0)
    g.failure('a', 2)
    expect(g.blocked('a', 3)).toBeGreaterThan(0)
    expect(g.blocked('a', 1003)).toBe(0) // lock is over
    expect(g.blocked('b', 3)).toBe(0) // another device is not locked…
    g.failure('b', 4); g.failure('c', 5)
    expect(g.blocked('d', 6)).toBeGreaterThan(0) // …until too many wrong keys from anywhere
  })

  it('keys and settings are checked, and the key stays on this computer', () => {
    expect(isControlKey('')).toBe(true)
    expect(isControlKey('0123456789abcdef0123456789abcdef')).toBe(true)
    expect(isControlKey('0123')).toBe(false)
    expect(validateSetting('controlKey', 'nope').ok).toBe(false)
    expect(DEFAULT_SETTINGS.controlKey).toBe('')
    expect(LOCAL_SETTINGS).toContain('controlKey') // never copied into a backup
    expect(isNetworkSettings({ ...DEFAULT_NETWORK, controlApi: true })).toBe(true)
    expect(isNetworkSettings({ ...DEFAULT_NETWORK, controlApi: 'yes' })).toBe(false)
    expect(isNetworkSettings(DEFAULT_NETWORK)).toBe(true) // older settings
  })

  it('is Studio (since Round 109), as is the backup recording', () => {
    expect(FEATURES.controlApi.tier).toBe('studio')
    expect(FEATURES.streamBackup.tier).toBe('studio')
    expect(PLAN_FEATURES.pro).not.toContain('controlApi')
    expect(PLAN_FEATURES.studio).toContain('controlApi')
    expect(PLAN_FEATURES.pro).not.toContain('streamBackup')
    expect(PLAN_FEATURES.free).toEqual([])
  })
})

// ---------- The API on the real server ----------

const KEY = 'b'.repeat(32)
let net: NetworkSettings = { ...DEFAULT_NETWORK, pin: '4821' } // phone remote and web pages OFF: the API works on its own
let controlKey = KEY
const executed: RemoteCommand[] = []
const overlay: OverlayState = { timers: {}, messages: [], props: [], revision: 0 }
const server = new WebServer({
  network: () => net, outputKey: () => 'a'.repeat(32), outputAllowed: () => false, controlKey: () => controlKey, churchName: () => 'Grace',
  state: () => buildRemoteState({
    feed: { hasLive: true, title: 'Song', section: 'Verse', current: 'Hello church', next: 'More', nextSection: '', nextItem: '', position: '1 / 4', notes: 'private note', chords: '', key: '', black: false, frozen: false, textCleared: false },
    macros: [{ id: 'm1', name: 'Start', color: '#336699', actions: [] }], timers: [], messages: [], props: [], overlay, audio: initialAudio, stream: initialStream, record: initialRecord, camera: DEFAULT_CAMERA, allowStream: net.allowStream, allowOverlay: false, liveSlideId: 's1', outlineRev: 3
  }),
  stage: () => { throw new Error('unused') }, outline: () => ({ rev: 0, slides: [] }), output: () => { throw new Error('unused') },
  execute: async (c) => { if (c.type === 'macro' && c.id === 'boom') throw new Error('No such macro.'); executed.push(c) },
  chatList: () => ({ messages: [], lastId: 0, epoch: 0 }), chatPost: () => ({ ok: true }) as never, quick: () => {}, media: () => null,
  auth: new RemoteAuth()
})
let base = ''
beforeAll(async () => { const s = await server.start('127.0.0.1', 0); base = `http://127.0.0.1:${s.port}` })
afterAll(async () => { await server.stop() })
const auth = { Authorization: `Bearer ${KEY}` }

describe('Round 52: Control API on the server', () => {
  it('answers the status with the key, without private notes', async () => {
    const r = await fetch(`${base}/api/v1/status`, { headers: auth })
    expect(r.status).toBe(200)
    const s = await r.json() as ReturnType<typeof controlStatus>
    expect(s.app).toBe('LeurCast')
    expect(s.live.title).toBe('Song')
    expect(s.macros).toEqual([{ id: 'm1', name: 'Start' }])
    expect(JSON.stringify(s)).not.toContain('private note')
  })

  it('runs short addresses and JSON commands', async () => {
    executed.length = 0
    expect((await fetch(`${base}/api/v1/do/next`, { headers: { 'X-LeurCast-Key': KEY } })).status).toBe(200)
    expect((await fetch(`${base}/api/v1/do/black/toggle?key=${KEY}`, { method: 'POST' })).status).toBe(200)
    expect((await fetch(`${base}/api/v1/command`, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'macro', id: 'm1' }) })).status).toBe(200)
    expect(executed).toEqual([{ type: 'next' }, { type: 'black', state: 'toggle' }, { type: 'macro', id: 'm1' }])
    const r = await fetch(`${base}/api/v1/do/macro/boom`, { headers: auth })
    expect(r.status).toBe(409)
    expect(((await r.json()) as { error: string }).error).toContain('No such macro')
  })

  it('refuses commands outside the whitelist, and the stream unless it is allowed', async () => {
    expect((await fetch(`${base}/api/v1/do/delete/everything`, { headers: auth })).status).toBe(400)
    expect((await fetch(`${base}/api/v1/command`, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'deleteSong', id: 1 }) })).status).toBe(400)
    expect((await fetch(`${base}/api/v1/command`, { method: 'POST', headers: { ...auth, 'Content-Type': 'text/plain' }, body: '{"type":"next"}' })).status).toBe(400)
    expect((await fetch(`${base}/api/v1/do/stream/start`, { headers: auth })).status).toBe(403)
    net = { ...net, allowStream: true }
    expect((await fetch(`${base}/api/v1/do/stream/start`, { headers: auth })).status).toBe(200)
    net = { ...net, allowStream: false }
  })

  it('needs the right key, locks out guessing, and does not exist while it is off', async () => {
    const bad = await fetch(`${base}/api/v1/do/next`, { headers: { Authorization: 'Bearer wrong' } })
    expect(bad.status).toBe(401)
    expect(bad.headers.get('www-authenticate')).toContain('Bearer')
    expect((await fetch(`${base}/api/v1/status`)).status).toBe(401)
    let last = 0
    for (let i = 0; i < 12; i++) last = (await fetch(`${base}/api/v1/status`, { headers: { Authorization: 'Bearer nope' } })).status
    expect(last).toBe(429)
    expect((await fetch(`${base}/api/v1/status`, { headers: auth })).status).toBe(429) // even the right key waits out the lock
    controlKey = ''
    expect((await fetch(`${base}/api/v1/status`, { headers: auth })).status).toBe(404)
    controlKey = KEY
    // the phone remote is still off: the API does not open it
    expect((await fetch(`${base}/`)).status).toBe(404)
  })
})

describe('Round 52: backup recording with the stream', () => {
  const on = { enabled: true, licensed: true, recording: false, ours: false }
  it('starts with the stream when switched on and licensed, and never starts a second recording', () => {
    expect(backupStep(false, true, on)).toBe('start')
    expect(backupStep(false, true, { ...on, enabled: false })).toBeNull()
    expect(backupStep(false, true, { ...on, licensed: false })).toBeNull()
    expect(backupStep(false, true, { ...on, recording: true })).toBeNull()
    expect(backupStep(true, true, on)).toBeNull() // reconnecting is still the same stream
  })
  it('stops only the recording it started', () => {
    expect(backupStep(true, false, { ...on, recording: true, ours: true })).toBe('stop')
    expect(backupStep(true, false, { ...on, recording: true, ours: false })).toBeNull()
    expect(backupStep(true, false, { ...on, recording: false, ours: true })).toBeNull()
  })
  it('older recording settings stay valid', () => {
    expect(isRecordSettings(DEFAULT_RECORD)).toBe(true)
    expect(isRecordSettings({ ...DEFAULT_RECORD, withStream: true })).toBe(true)
    expect(isRecordSettings({ ...DEFAULT_RECORD, withStream: 1 })).toBe(false)
  })
})

describe('Round 52: errors from windows go to the log', () => {
  it('makes one tidy line and refuses what is not a report', () => {
    expect(rendererErrorLine('operator', null)).toBeNull()
    expect(rendererErrorLine('operator', { message: '' })).toBeNull()
    expect(rendererErrorLine('stage', { where: 'stage', message: 'Boom', stack: 'at a\n  at b' })).toBe('Window stage (stage): Boom | at a at b')
    const forged = rendererErrorLine('audience', { where: '../../etc', message: 'x\n[INFO] fake entry\u0007' })!
    expect(forged).not.toContain('\n')
    expect(forged).toContain('(page)')
    expect(rendererErrorLine('operator', { message: 'm'.repeat(5000) })!.length).toBeLessThan(600)
  })
  it('lets a few reports through per minute and window', () => {
    const l = new ReportLimiter(2)
    expect([l.allow('a', 0), l.allow('a', 1), l.allow('a', 2), l.allow('b', 3), l.allow('a', 60_001)]).toEqual([true, true, false, true, true])
  })
})
