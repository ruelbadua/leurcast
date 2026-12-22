import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { connect } from 'node:net'
import { RemoteAuth } from '../src/main/remoteAuth'
import { WebServer } from '../src/main/webServer'
import { acceptKey, encodeFrame, FrameReader, OP, WsProtocolError } from '../src/main/controlSocket'
import { parseControlMessage } from '../src/shared/controlApi'
import { buildRemoteState, DEFAULT_NETWORK, type NetworkSettings, type RemoteCommand } from '../src/shared/remote'
import { initialRecord } from '../src/shared/record'
import { initialAudio } from '../src/shared/audioBin'
import { initialStream } from '../src/shared/stream'
import { DEFAULT_CAMERA } from '../src/shared/camera'
import type { OverlayState } from '../src/shared/types'

/** A masked client frame, as a browser sends it. */
function clientFrame(op: number, text: string | Buffer, fin = true): Buffer {
  const body = typeof text === 'string' ? Buffer.from(text) : text
  const mask = Buffer.from([1, 2, 3, 4])
  const len = body.length
  const head = len < 126 ? Buffer.from([(fin ? 0x80 : 0) | op, 0x80 | len]) : Buffer.from([(fin ? 0x80 : 0) | op, 0x80 | 126, len >> 8, len & 255])
  const masked = Buffer.from(body.map((b, i) => b ^ mask[i & 3]))
  return Buffer.concat([head, mask, masked])
}

describe('Round 54: WebSocket frames', () => {
  it('answers the handshake as RFC 6455 says', () => {
    expect(acceptKey('dGhlIHNhbXBsZSBub25jZQ==')).toBe('s3pPLMBiTxaQ9kYGzzhZRbK+xOo=')
    expect(acceptKey('short')).toBeNull()
    expect(acceptKey(undefined)).toBeNull()
  })
  it('reads masked text, split across chunks and fragments; answers pings', () => {
    const r = new FrameReader()
    const f = clientFrame(OP.text, '{"type":"status"}')
    expect(r.push(f.subarray(0, 5))).toEqual([])
    expect(r.push(f.subarray(5))).toEqual([{ kind: 'text', text: '{"type":"status"}' }])
    expect(r.push(Buffer.concat([clientFrame(OP.text, 'hel', false), clientFrame(OP.continuation, 'lo')]))).toEqual([{ kind: 'text', text: 'hello' }])
    expect(r.push(clientFrame(OP.ping, 'x'))[0]).toMatchObject({ kind: 'ping' })
    const long = 'a'.repeat(300)
    expect(r.push(clientFrame(OP.text, long))).toEqual([{ kind: 'text', text: long }])
  })
  it('refuses unmasked, binary, oversized and broken frames', () => {
    const code = (b: Buffer): number => { try { new FrameReader().push(b); return 0 } catch (e) { return (e as WsProtocolError).code } }
    expect(code(encodeFrame(OP.text, 'hi'))).toBe(1002) // servers send unmasked; clients may not
    expect(code(clientFrame(OP.binary, 'x'))).toBe(1003)
    expect(code(clientFrame(OP.continuation, 'x'))).toBe(1002)
    expect(code(clientFrame(OP.text, Buffer.from([0xff, 0xfe])))).toBe(1007)
    expect(code(Buffer.from([0x81, 0xff, 0, 0, 0, 0, 0, 1, 0, 0]))).toBe(1009) // says 64 KiB+
  })
  it('encodes server frames of every length form', () => {
    expect(encodeFrame(OP.text, 'hi')).toEqual(Buffer.from([0x81, 2, 104, 105]))
    expect(encodeFrame(OP.text, 'a'.repeat(200)).subarray(0, 4)).toEqual(Buffer.from([0x81, 126, 0, 200]))
    expect(encodeFrame(OP.text, 'a'.repeat(70000))[1]).toBe(127)
  })
})

describe('Round 54: Control API messages', () => {
  it('turns commands and short addresses into the same whitelisted commands', () => {
    expect(parseControlMessage('{"type":"command","id":"1","command":{"type":"next"}}')).toEqual({ kind: 'run', id: '1', command: { type: 'next' } })
    expect(parseControlMessage('{"type":"do","id":7,"path":"/black/toggle"}')).toEqual({ kind: 'run', id: '7', command: { type: 'black', state: 'toggle' } })
    expect(parseControlMessage('{"type":"do","path":"scripture?ref=John%203:16&version=KJV"}')).toMatchObject({ kind: 'run', command: { type: 'scripture', reference: 'John 3:16', version: 'KJV' } })
    expect(parseControlMessage('{"type":"command","command":{"type":"deleteSong"}}')).toEqual({ kind: 'run', id: '', command: null })
    expect(parseControlMessage('{"type":"status","id":"s"}')).toEqual({ kind: 'status', id: 's' })
    expect(parseControlMessage('nope').kind).toBe('bad')
    expect(parseControlMessage('{"type":"eval"}').kind).toBe('bad')
    expect((parseControlMessage(`{"type":"status","id":"${'x'.repeat(200)}"}`) as { id: string }).id).toHaveLength(64)
  })
})

// ---------- On the real server ----------
const KEY = 'c'.repeat(32)
let net: NetworkSettings = { ...DEFAULT_NETWORK, pin: '4821' }
let controlKey = KEY
let black = false
const executed: RemoteCommand[] = []
const overlay: OverlayState = { timers: {}, messages: [], props: [], revision: 0 }
const server = new WebServer({
  network: () => net, outputKey: () => 'a'.repeat(32), outputAllowed: () => false, controlKey: () => controlKey, churchName: () => 'Grace',
  state: () => buildRemoteState({
    feed: { hasLive: true, title: 'Song', section: 'Verse', current: 'Hello', next: 'More', nextSection: '', nextItem: '', position: '1 / 4', notes: 'private note', chords: '', key: '', black, frozen: false, textCleared: false },
    macros: [{ id: 'm1', name: 'Start', color: '#336699', actions: [] }], timers: [], messages: [], props: [], overlay, audio: initialAudio, stream: initialStream, record: initialRecord, camera: DEFAULT_CAMERA, allowStream: net.allowStream, allowOverlay: false, liveSlideId: 's1', outlineRev: 3
  }),
  stage: () => { throw new Error('unused') }, outline: () => ({ rev: 0, slides: [] }), output: () => { throw new Error('unused') },
  execute: async (c) => { if (c.type === 'macro' && c.id === 'boom') throw new Error('No such macro.'); executed.push(c); if (c.type === 'black') black = !black },
  chatList: () => ({ messages: [], lastId: 0, epoch: 0 }), chatPost: () => ({ ok: true }) as never, quick: () => {}, media: () => null,
  auth: new RemoteAuth()
})
let port = 0
beforeAll(async () => { port = (await server.start('127.0.0.1', 0)).port })
afterAll(async () => { await server.stop() })

type Msg = { type: string; id?: string; ok?: boolean; error?: string; status?: { live: { black: boolean; current: string } } }
/** Opens a WebSocket with Node's own client and collects what arrives. */
function open(url: string): Promise<{ ws: WebSocket; msgs: Msg[]; next: (pred: (m: Msg) => boolean) => Promise<Msg>; closed: Promise<number> }> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url)
    const msgs: Msg[] = []
    const waiters: { pred: (m: Msg) => boolean; done: (m: Msg) => void }[] = []
    let closedDone: (c: number) => void = () => {}
    const closed = new Promise<number>((r) => { closedDone = r })
    ws.onmessage = (e) => {
      const m = JSON.parse(String(e.data)) as Msg
      msgs.push(m)
      for (const w of [...waiters]) if (w.pred(m)) { waiters.splice(waiters.indexOf(w), 1); w.done(m) }
    }
    ws.onclose = (e) => closedDone(e.code)
    ws.onerror = () => reject(new Error('could not connect'))
    const next = (pred: (m: Msg) => boolean): Promise<Msg> => {
      const have = msgs.find(pred)
      if (have) { msgs.splice(msgs.indexOf(have), 1); return Promise.resolve(have) }
      return new Promise((done, fail) => { waiters.push({ pred, done }); setTimeout(() => fail(new Error('timed out')), 3000) })
    }
    ws.onopen = () => resolve({ ws, msgs, next, closed })
  })
}

describe('Round 54: live Control API on the server', () => {
  it('greets, sends the status at once, runs commands with replies, and pushes changes', async () => {
    const c = await open(`ws://127.0.0.1:${port}/api/v1/ws?key=${KEY}`)
    expect((await c.next((m) => m.type === 'hello'))).toMatchObject({ app: 'LeurCast', api: 1 })
    const first = await c.next((m) => m.type === 'status')
    expect(first.status?.live.current).toBe('Hello')
    expect(JSON.stringify(first)).not.toContain('private note')
    c.ws.send(JSON.stringify({ type: 'do', id: 'b1', path: 'black/toggle' }))
    expect(await c.next((m) => m.type === 'result' && m.id === 'b1')).toMatchObject({ ok: true })
    expect((await c.next((m) => m.type === 'status')).status?.live.black).toBe(true)
    c.ws.send(JSON.stringify({ type: 'command', id: 'x', command: { type: 'deleteSong', id: 1 } }))
    expect(await c.next((m) => m.id === 'x')).toMatchObject({ ok: false, error: 'That command is not allowed.' })
    c.ws.send(JSON.stringify({ type: 'do', id: 'm', path: 'macro/boom' }))
    expect((await c.next((m) => m.id === 'm')).error).toContain('No such macro')
    c.ws.send(JSON.stringify({ type: 'do', id: 's', path: 'stream/start' }))
    expect((await c.next((m) => m.id === 's')).error).toContain('turned off')
    // A change made elsewhere (the operator pressing Black) reaches the button within a tick.
    black = false
    expect((await c.next((m) => m.type === 'status')).status?.live.black).toBe(false)
    c.ws.close()
    await c.closed
    expect(server.controlClients).toBe(0)
  })

  it('takes the key in a header too, and refuses a wrong key or a turned-off API', async () => {
    const status = (headers: string): Promise<string> => new Promise((resolve) => {
      const s = connect(port, '127.0.0.1', () => s.write(`GET /api/v1/ws HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n${headers}\r\n`))
      s.once('data', (d) => { resolve(String(d).split('\r\n')[0]); s.destroy() })
    })
    expect(await status(`Authorization: Bearer ${KEY}\r\n`)).toBe('HTTP/1.1 101 Switching Protocols')
    expect(await status('Authorization: Bearer wrong\r\n')).toBe('HTTP/1.1 401 Unauthorized')
    controlKey = ''
    expect(await status(`Authorization: Bearer ${KEY}\r\n`)).toBe('HTTP/1.1 404 Not Found')
    controlKey = KEY
  })

  it('hangs up when the key is changed or the API turned off', async () => {
    const c = await open(`ws://127.0.0.1:${port}/api/v1/ws?key=${KEY}`)
    await c.next((m) => m.type === 'status')
    controlKey = 'd'.repeat(32)
    expect(await c.closed).toBe(4001)
    controlKey = KEY
  })

  it('streams the status as server-sent events', async () => {
    const ctrl = new AbortController()
    const r = await fetch(`http://127.0.0.1:${port}/api/v1/events`, { headers: { 'X-LeurCast-Key': KEY }, signal: ctrl.signal })
    expect(r.headers.get('content-type')).toContain('text/event-stream')
    const reader = r.body!.getReader()
    let text = ''
    const until = async (s: string): Promise<void> => { while (!text.includes(s)) text += new TextDecoder().decode((await reader.read()).value) }
    await until('"current":"Hello"')
    expect(text).toContain('event: status')
    black = true
    await until('"black":true')
    ctrl.abort()
    expect((await fetch(`http://127.0.0.1:${port}/api/v1/events`)).status).toBe(401)
    black = false
  })
})

describe('Round 54: Companion module against the real server', () => {
  // Plain JavaScript (it runs inside Companion), loaded without types.
  const load = async (): Promise<{ client: any; logic: any }> => {
    const c = '../tools/companion-module/src/client.js', l = '../tools/companion-module/src/logic.js'
    return { client: await import(/* @vite-ignore */ c), logic: await import(/* @vite-ignore */ l) }
  }

  it('builds every action into a command LeurCast accepts', async () => {
    const { logic } = await load()
    const o = { streamScene: 'sc-1', state: 'on', what: 'all', macro: 'm1', timer: 't 1', timerOp: 'reset', message: 'x', messageOp: 'hide', prop: 'p', propOp: 'show', layout: 'L', audioOp: 'fade-out', reference: 'John 3:16', version: 'KJV', onOff: 'stop', obsScene: 'Camera 1' }
    for (const [id, a] of Object.entries(logic.ACTIONS) as [string, { path: (o: object) => string }][]) {
      const path = a.path(o)
      expect(parseControlMessage(JSON.stringify({ type: 'do', path })).kind, id).toBe('run')
      expect((parseControlMessage(JSON.stringify({ type: 'do', path })) as { command: unknown }).command, `${id}: ${path}`).not.toBeNull()
    }
    expect(logic.ACTIONS.macro.path({})).toBeNull()
    expect(logic.checkConfig({ host: '10.0.0.5', port: 8080, key: KEY })).toBeNull()
    expect(logic.checkConfig({ host: '10.0.0.5', port: 8080, key: 'x' })).toContain('key')
  })

  it('connects, lights up feedback and fills variables as LeurCast changes, and runs buttons', async () => {
    const { client, logic } = await load()
    const states: string[] = []
    const seen: { live: { black: boolean } }[] = []
    const c = new client.LeurCastClient({ host: '127.0.0.1', port, key: KEY, onState: (s: string) => states.push(s), onStatus: (s: { live: { black: boolean } }) => seen.push(s) })
    c.start()
    const until = async (f: () => boolean): Promise<void> => { for (let i = 0; i < 100 && !f(); i++) await new Promise((r) => setTimeout(r, 30)) ; expect(f()).toBe(true) }
    await until(() => seen.length > 0)
    expect(states).toContain('ok')
    expect(logic.FEEDBACKS.black.test(c.status)).toBe(false)
    expect(logic.variableValues(c.status)).toMatchObject({ title: 'Song', section: 'Verse', position: '1 / 4' })
    expect(logic.choices(c.status).macro).toEqual([{ id: 'm1', label: 'Start' }])
    expect(await c.do(logic.ACTIONS.black.path({ state: 'toggle' }))).toEqual({ ok: true, error: undefined })
    await until(() => logic.FEEDBACKS.black.test(c.status) === true)
    expect((await c.do('macro/boom')).error).toContain('No such macro')
    // LeurCast changes the key: the module says so instead of retrying silently.
    controlKey = 'e'.repeat(32)
    await until(() => states.includes('bad-key'))
    controlKey = KEY
    c.stop()
    black = false
  })

  it('reports a wrong key or an unreachable computer and keeps trying', async () => {
    const { client } = await load()
    const states: [string, string?][] = []
    const c = new client.LeurCastClient({ host: '127.0.0.1', port, key: 'f'.repeat(32), onState: (s: string, d?: string) => states.push([s, d]), onStatus: () => {} })
    c.start()
    for (let i = 0; i < 100 && !states.some(([s]) => s === 'disconnected'); i++) await new Promise((r) => setTimeout(r, 30))
    expect(states.find(([s]) => s === 'disconnected')?.[1]).toContain('key')
    c.stop()
    expect((await c.do('next')).ok).toBe(false)
  })
})

// A stand-in for Companion: records what the module defines and reports, so the module's own class can run here.
vi.mock('@companion-module/base', () => {
  class InstanceBase {
    calls: Record<string, unknown[]> = {}
    rec(name: string, v: unknown): void { (this.calls[name] ??= []).push(v) }
    setActionDefinitions(v: unknown): void { this.rec('actions', v) }
    setFeedbackDefinitions(v: unknown): void { this.rec('feedbacks', v) }
    setVariableDefinitions(v: unknown): void { this.rec('variableDefs', v) }
    setVariableValues(v: unknown): void { this.rec('values', v) }
    setPresetDefinitions(s: unknown, p: unknown): void { this.rec('presets', { s, p }) }
    checkAllFeedbacks(): void { this.rec('check', 1) }
    updateStatus(s: string, m?: string): void { this.rec('status', [s, m]) }
    log(l: string, m: string): void { this.rec('log', [l, m]) }
  }
  return { InstanceBase, combineRgb: (r: number, g: number, b: number) => (r << 16) | (g << 8) | b, InstanceStatus: { Ok: 'ok', Connecting: 'connecting', Disconnected: 'disconnected', ConnectionFailure: 'connection_failure', BadConfig: 'bad_config', AuthenticationFailure: 'authentication_failure' } }
})

describe('Round 54: the Companion module class', () => {
  it('asks for settings, connects, defines buttons from LeurCast lists, and runs a button press', async () => {
    const m = '../tools/companion-module/src/main.js'
    const Mod = (await import(/* @vite-ignore */ m)).default
    const inst = new Mod()
    const calls = inst.calls as Record<string, any[]>
    await inst.init({ host: '', port: 1 }, true, { key: '' })
    expect(calls.status.at(-1)[0]).toBe('bad_config')
    expect(inst.getConfigFields().map((f: { id: string }) => f.id)).toEqual(['info', 'host', 'port', 'key'])
    await inst.configUpdated({ host: '127.0.0.1', port }, { key: KEY })
    for (let i = 0; i < 100 && !calls.values?.length; i++) await new Promise((r) => setTimeout(r, 30))
    expect(calls.status.map((s) => s[0])).toContain('ok')
    expect(calls.values.at(-1)).toMatchObject({ title: 'Song', position: '1 / 4' })
    const actions = calls.actions.at(-1)
    expect(actions.macro.options[0].choices).toEqual([{ id: 'm1', label: 'Start' }])
    const { p, s } = calls.presets.at(-1)
    expect(Object.keys(p)).toEqual(expect.arrayContaining(['next', 'black', 'macro_m1', 'stream_start']))
    expect(s.map((x: { id: string }) => x.id)).toEqual(['slides', 'stream', 'macros'])
    executed.length = 0
    await actions.macro.callback({ options: { macro: 'm1' } })
    await actions.black.callback({ options: { state: 'on' } })
    expect(executed).toEqual([{ type: 'macro', id: 'm1' }, { type: 'black', state: 'on' }])
    for (let i = 0; i < 100 && !calls.feedbacks.at(-1).black.callback({ options: {} }); i++) await new Promise((r) => setTimeout(r, 30))
    expect(calls.feedbacks.at(-1).black.callback({ options: {} })).toBe(true)
    await inst.destroy()
    black = false
  })
})

describe('Round 54: end-to-end tests and test profiles', async () => {
  const { profileTarget } = await import('../src/shared/smokeTest')
  const { readFileSync } = await import('node:fs')
  it('takes a separate profile folder only as an absolute path', () => {
    expect(profileTarget(['x'])).toBeNull()
    expect(profileTarget(['x', '--profile-dir=/tmp/p'])).toBe('/tmp/p')
    expect(profileTarget(['x', '--profile-dir="C:\\\\Temp\\\\cd test"'])).toBe('C:\\\\Temp\\\\cd test')
    expect(profileTarget(['x', '--profile-dir=relative/dir'])).toBeNull()
    expect(profileTarget(['x', '--profile-dir=/tmp/\nevil'])).toBeNull()
  })
  it('runs the end-to-end tests on Windows and on Linux in CI', () => {
    const ci = readFileSync('.github/workflows/windows.yml', 'utf8')
    expect(ci.match(/npm run e2e/g)?.length).toBe(2)
    expect(JSON.parse(readFileSync('package.json', 'utf8')).scripts.e2e).toContain('e2e/app.e2e.mjs')
  })
})
