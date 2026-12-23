import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import http from 'node:http'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { RemoteAuth } from '../src/main/remoteAuth'
import { WebServer } from '../src/main/webServer'
import { deskPage } from '../src/main/web/deskPage'
import { remotePage, deskManifest } from '../src/main/web/pages'
import { DESK_QUIET_MS, FULL_EVERY_MS, joinParts, memoOf, nextSend, partsOf } from '../src/main/syncDelta'
import { parseCommand } from '../src/shared/validate'
import { buildBrowserOutput } from '../src/shared/browserOutput'
import { initialAudio } from '../src/shared/audioBin'
import { initialStream } from '../src/shared/stream'
import { initialRecord } from '../src/shared/record'
import { DEFAULT_CAMERA } from '../src/shared/camera'
import { buildRemoteState, parseRemoteCommand, DEFAULT_NETWORK, type NetworkSettings, type RemoteState } from '../src/shared/remote'
import { reduceLive } from '../src/shared/liveReducer'
import { buildStagePayload } from '../src/shared/stagePayload'
import { BUILTIN_LAYOUTS, SAMPLE_FEED } from '../src/shared/stage'
import { ChatService } from '../src/main/chatService'
import type { LiveState, OverlayState } from '../src/shared/types'
import { roleOf, type RemoteUser } from '../src/shared/remoteUsers'

const src = (p: string): string => readFileSync(join(__dirname, '..', p), 'utf8')
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const script = (html: string): string => html.slice(html.indexOf('<script nonce'), html.lastIndexOf('</script>'))
const css = (html: string): string => html.slice(html.indexOf('<style'), html.indexOf('</style>'))

// A server like the app's, with a state that the test can change and a picture of the screen that takes a while.
const users: RemoteUser[] = [{ id: 'band', name: 'Jo', role: 'band', permissions: [...roleOf('band').permissions], code: '222222', enabled: true }]
const net: NetworkSettings = { ...DEFAULT_NETWORK, remoteEnabled: true, outputEnabled: true, pin: '4821', users }
const live: LiveState = reduceLive({ current: null, black: false, textCleared: false, bgCleared: false, frozen: null, testPattern: false, cut: false, build: 0, zoom: { scale: 1, x: 50, y: 50 }, rehearsal: false, revision: 0 }, { type: 'goLive', slide: { id: 's', text: 'Hello church', background: '#112233', label: 'Verse' } })
const overlay: OverlayState = { timers: {}, messages: [], props: [], revision: 0 }
const chat = new ChatService(() => {})
let current = 'Hello church', stateCalls = 0, snapCalls = 0, pos = 0
const server = new WebServer({
  network: () => net, outputKey: () => 'k'.repeat(32), outputAllowed: () => true, churchName: () => 'Grace',
  state: () => {
    stateCalls++
    return buildRemoteState({
      feed: { hasLive: true, title: 'Song', section: 'Verse', current, next: 'More', nextSection: '', nextItem: '', position: '1 / 4', notes: '', chords: '', key: '', black: false, frozen: false, textCleared: false },
      macros: [], timers: [], messages: [], props: [], overlay, audio: { ...initialAudio, positionMs: pos }, stream: initialStream, record: initialRecord, camera: DEFAULT_CAMERA, allowStream: false, allowOverlay: true, liveSlideId: 's1', outlineRev: 3
    })
  },
  stage: () => buildStagePayload(SAMPLE_FEED, BUILTIN_LAYOUTS[0], overlay, [], 0),
  outline: () => ({ rev: 3, slides: [] }),
  output: () => buildBrowserOutput(live, overlay, { transitionType: 'push', transitionMs: 400, width: 1920, height: 1080 }),
  execute: async () => undefined,
  chatList: (since) => chat.list(since), chatPost: (client, name, text) => chat.fromPhone(client, name, text), quick: () => undefined,
  media: () => null,
  snapshot: async () => { snapCalls++; await sleep(300); return Buffer.from([0xff, 0xd8, 0xff, 0xd9]) },
  auth: new RemoteAuth()
})
let port = 0
beforeAll(async () => { port = (await server.start('127.0.0.1', 0)).port })
afterAll(async () => { await server.stop() })
const base = () => `http://127.0.0.1:${port}`
const login = async (pin: string): Promise<string> => ((await (await fetch(base() + '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin }) })).json()) as { token: string }).token

/** An event stream like a phone's: every state it was sent, parsed. */
function listen(token: string, delta = false): { states: RemoteState[]; patches: Record<string, unknown>[]; bytes: () => number; view: () => Record<string, unknown> | null; close: () => void } {
  const states: RemoteState[] = []
  const patches: Record<string, unknown>[] = []
  let buf = '', bytes = 0, view: Record<string, unknown> | null = null
  const req = http.get(`${base()}/api/events?t=${encodeURIComponent(token)}${delta ? '&d=1' : ''}`, (res) => {
    res.setEncoding('utf8')
    res.on('data', (c: string) => {
      bytes += Buffer.byteLength(c); buf += c
      let i: number
      while ((i = buf.indexOf('\n\n')) >= 0) {
        const block = buf.slice(0, i); buf = buf.slice(i + 2)
        const line = block.split('\n').find((l) => l.startsWith('data: '))
        if (line && !block.includes('event: ')) { const s = JSON.parse(line.slice(6)) as RemoteState; states.push(s); view = { ...s } }
        if (line && block.includes('event: patch')) { const p = JSON.parse(line.slice(6)) as Record<string, unknown>; patches.push(p); view = { ...(view ?? {}), ...p } }
      }
    })
  })
  req.on('error', () => undefined)
  return { states, patches, bytes: () => bytes, view: () => view, close: () => req.destroy() }
}


describe('Round 157: the layout check found these', () => {
  it('a song whose title is up to 200 characters can go live (slide labels and groups up to 200)', () => {
    const long = 'The Goodness of God (Live at the Arena with Choir, Strings and the Full Band, Extended Version) ' + 'x'.repeat(100)
    expect(long.length).toBeGreaterThan(120)
    expect(parseCommand({ type: 'goLive', slide: { id: 's', text: 'Line', background: '#000000', label: long, group: long } })).not.toBeNull()
    expect(parseCommand({ type: 'goLive', slide: { id: 's', text: 'Line', background: '#000000', label: 'y'.repeat(201) } })).toBeNull()
  })
  it('a long unbroken word wraps on the phone remote and the desk instead of widening the page', () => {
    expect(css(remotePage('n', 'Grace'))).toContain('body{overflow-wrap:anywhere}')
    expect(css(deskPage('n', 'Grace'))).toContain('body{overflow-wrap:anywhere}')
  })
  it('the chat chips wrap; the Bible bar stops sticking on short screens; the small landscape picture hides its label', () => {
    const c = css(remotePage('n', 'Grace'))
    expect(c).toContain('.chips{display:flex;flex-wrap:wrap')
    expect(c).toMatch(/@media \(max-height:560px\)\{\.bacts\{position:static\}\.pic \.sb\{display:none\}/)
    expect(remotePage('n', 'Grace')).toContain('<span class="nw">Now ·</span><span id="ssec"></span>')
  })
  it('the desk script still has no backslash (it lives in a template string)', () => {
    const f = src('src/main/web/deskPage.ts')
    expect(f.slice(f.indexOf('<script nonce'), f.lastIndexOf('</script>'))).not.toContain(String.fromCharCode(92))
  })
})

describe('Round 157: reconnecting, hold to confirm, Home Screen', () => {
  const remote = remotePage('n', 'Grace'), desk = deskPage('n', 'Grace')
  it('both pages show a Reconnecting banner after two seconds and keep the last picture', () => {
    expect(remote).toContain('<div id="reconn" role="status" hidden><b>Reconnecting…</b>')
    expect(script(remote)).toContain("if(old&&!online){old.classList.add('stale');return}")
    expect(script(remote)).toMatch(/reconnT=setTimeout\(function\(\)\{if\(!online\)\$\('reconn'\)\.hidden=false\},2000\)/)
    expect(desk).toContain('<div id="reconn" class="reconn hidden" role="status">')
    expect(script(desk)).toContain("if(r.status===401){signOut(")
    expect(script(desk)).toContain("Last picture (reconnecting)")
    expect(script(desk)).toContain('es.onerror=function(){online(false);if(es&&es.readyState===2&&token)')
    // the banner has no inline style (the phone page's rules forbid it)
    expect(remote).not.toMatch(/<[^>]+ style="/)
  })
  it('Start stream, Stop stream and Blank need a one-second hold on a phone; a keyboard and a mouse work as before', () => {
    for (const h of [script(remote), script(desk)]) {
      expect(h).toContain('var HOLD_MS=1000')
      expect(h).toContain("b.onclick=function(e){if(holdOn()&&e.detail!==0){if(Date.now()-heldAt>800)say();return}(kb||fn)()}")
    }
    expect(script(remote)).toContain("holdOn(){return !!(window.matchMedia&&window.matchMedia('(pointer: coarse)').matches)}")
    expect(script(remote)).toContain("holdBtn(bk,'blank',function(){send({type:'black',state:'on'})}")
    expect(script(remote)).toContain("live?'streamStop':'streamStart'")
    expect(script(desk)).toContain("holdOn(){return document.documentElement.getAttribute('data-device')==='phone'}")
    expect(script(desk)).toContain("holdBtn($('streamBtn'),'stream'")
    expect(script(desk)).toContain("[$('blackBtn'),$('rblack')].forEach(function(b){holdBtn(b,'blank'")
    expect(parseRemoteCommand({ type: 'black', state: 'on' })).toEqual({ type: 'black', state: 'on' })
  })
  it('the desk has its own Home Screen icon that opens the desk', async () => {
    expect(desk).toContain('<link rel="manifest" href="/desk.webmanifest">')
    expect(desk).toContain('<meta name="apple-mobile-web-app-capable" content="yes">')
    const m = JSON.parse(deskManifest())
    expect(m).toMatchObject({ start_url: '/desk', scope: '/desk', display: 'standalone' })
    // served only while the desk is on (it is off in this server)
    expect((await fetch(base() + '/desk.webmanifest')).status).toBe(404)
  })
})

describe('Round 157: lighter sync (only what changed)', () => {
  it('parts join to the same JSON as before, and only changed parts are sent', () => {
    const obj = { a: 1, b: { c: 'x' }, gone: undefined, s: { serverNow: 5, start: 1 } }
    const cmp = (k: string, v: unknown) => (k === 's' ? JSON.stringify({ ...(v as object), serverNow: 0 }) : null)
    expect(joinParts(partsOf(obj, cmp))).toBe(JSON.stringify(obj))
    const memo = memoOf(0, partsOf(obj, cmp))
    expect(nextSend(memo, 100, partsOf({ ...obj, s: { serverNow: 9, start: 1 } }, cmp))).toBeNull() // the clock alone
    expect(nextSend(memo, 200, partsOf({ ...obj, a: 2 }, cmp))).toEqual({ patch: '{"a":2}' })
    expect(nextSend(memo, 300, partsOf({ a: 2, s: obj.s }, cmp))).toEqual({ patch: '{"b":null}' }) // a part that is gone
    expect(nextSend(memo, FULL_EVERY_MS + 1, partsOf({ a: 3 }, cmp))).toEqual({ full: true })
  })
  it('a desk’s extras alone go at most once a second', () => {
    const memo = memoOf(0, partsOf({ a: 1, desk: { n: 0 } }))
    expect(nextSend(memo, DESK_QUIET_MS - 1, partsOf({ a: 1, desk: { n: 1 } }))).toBeNull()
    expect(nextSend(memo, DESK_QUIET_MS, partsOf({ a: 1, desk: { n: 1 } }))).toEqual({ patch: '{"desk":{"n":1}}' })
    // with another change the extras come along at once
    expect(nextSend(memo, DESK_QUIET_MS + 10, partsOf({ a: 2, desk: { n: 2 } }))).toEqual({ patch: '{"a":2,"desk":{"n":2}}' })
  })
  it('a page on patches ends with the same state as a page on whole states, for far fewer bytes', async () => {
    const tok = await login('4821')
    const full = listen(tok), delta = listen(tok, true)
    await sleep(400)
    const before = [full.bytes(), delta.bytes()]
    for (let i = 0; i < 12; i++) { pos += 250; if (i === 6) current = 'Second slide'; await sleep(260) }
    await sleep(400)
    const fb = full.bytes() - before[0], db = delta.bytes() - before[1]
    full.close(); delta.close()
    const last = full.states[full.states.length - 1]
    expect(delta.view()).toEqual(JSON.parse(JSON.stringify(last)))
    expect(delta.patches.length).toBeGreaterThan(5)
    expect(delta.patches.every((p) => !('access' in p))).toBe(true)
    // eslint-disable-next-line no-console
    console.log(`[round157] whole states ${fb} bytes, patches ${db} bytes (${Math.round((100 * db) / Math.max(1, fb))}%)`)
    expect(db).toBeLessThan(fb / 3)
  })
  it('both pages ask for patches and apply them', () => {
    expect(script(remotePage('n', 'Grace'))).toContain("'/api/events?t='+encodeURIComponent(tok)+'&d=1'")
    expect(script(remotePage('n', 'Grace'))).toContain("es.addEventListener('patch'")
    expect(script(deskPage('n', 'Grace'))).toContain("'/api/events?t='+encodeURIComponent(token)+'&d=1'")
    expect(script(deskPage('n', 'Grace'))).toContain("es.addEventListener('patch'")
  })
})
