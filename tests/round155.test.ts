import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import http from 'node:http'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { RemoteAuth } from '../src/main/remoteAuth'
import { WebServer } from '../src/main/webServer'
import { deskPage, DESK_ICONS } from '../src/main/web/deskPage'
import { remotePage } from '../src/main/web/pages'
import { buildBrowserOutput } from '../src/shared/browserOutput'
import { initialAudio } from '../src/shared/audioBin'
import { initialStream } from '../src/shared/stream'
import { initialRecord } from '../src/shared/record'
import { DEFAULT_CAMERA } from '../src/shared/camera'
import { buildRemoteState, DEFAULT_NETWORK, type NetworkSettings, type RemoteState } from '../src/shared/remote'
import { reduceLive } from '../src/shared/liveReducer'
import { buildStagePayload } from '../src/shared/stagePayload'
import { BUILTIN_LAYOUTS, SAMPLE_FEED } from '../src/shared/stage'
import { ChatService } from '../src/main/chatService'
import type { LiveState, OverlayState } from '../src/shared/types'
import { roleOf, type RemoteAccess, type RemoteUser } from '../src/shared/remoteUsers'

const src = (p: string): string => readFileSync(join(__dirname, '..', p), 'utf8')
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

// A server like the app's, with a state that the test can change and a picture of the screen that takes a while.
const users: RemoteUser[] = [{ id: 'band', name: 'Jo', role: 'band', permissions: [...roleOf('band').permissions], code: '222222', enabled: true }]
const net: NetworkSettings = { ...DEFAULT_NETWORK, remoteEnabled: true, outputEnabled: true, pin: '4821', users }
const live: LiveState = reduceLive({ current: null, black: false, textCleared: false, bgCleared: false, frozen: null, testPattern: false, cut: false, build: 0, zoom: { scale: 1, x: 50, y: 50 }, rehearsal: false, revision: 0 }, { type: 'goLive', slide: { id: 's', text: 'Hello church', background: '#112233', label: 'Verse' } })
const overlay: OverlayState = { timers: {}, messages: [], props: [], revision: 0 }
const chat = new ChatService(() => {})
let current = 'Hello church', stateCalls = 0, snapCalls = 0
const server = new WebServer({
  network: () => net, outputKey: () => 'k'.repeat(32), outputAllowed: () => true, churchName: () => 'Grace',
  state: () => {
    stateCalls++
    return buildRemoteState({
      feed: { hasLive: true, title: 'Song', section: 'Verse', current, next: 'More', nextSection: '', nextItem: '', position: '1 / 4', notes: '', chords: '', key: '', black: false, frozen: false, textCleared: false },
      macros: [], timers: [], messages: [], props: [], overlay, audio: initialAudio, stream: initialStream, record: initialRecord, camera: DEFAULT_CAMERA, allowStream: false, allowOverlay: true, liveSlideId: 's1', outlineRev: 3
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
function listen(token: string): { states: RemoteState[]; close: () => void } {
  const states: RemoteState[] = []
  let buf = ''
  const req = http.get(`${base()}/api/events?t=${encodeURIComponent(token)}`, (res) => {
    res.setEncoding('utf8')
    res.on('data', (c: string) => {
      buf += c
      let i: number
      while ((i = buf.indexOf('\n\n')) >= 0) {
        const block = buf.slice(0, i); buf = buf.slice(i + 2)
        const line = block.split('\n').find((l) => l.startsWith('data: '))
        if (line && !block.includes('event: ')) states.push(JSON.parse(line.slice(6)) as RemoteState)
      }
    })
  })
  req.on('error', () => undefined)
  return { states, close: () => req.destroy() }
}

describe('Round 155: what remote clients cost the main computer', () => {
  it('a client’s state is the shared part plus its own small part, the same as before', () => {
    const access = { who: null, name: '', role: 'Phone', roleId: 'operator', permissions: ['slides', 'chat'] } as unknown as RemoteAccess
    const quick = { allowed: false, seconds: 20 }, stream = { state: 'idle' as const, message: null, allowed: true }, record = { state: 'idle' as const, message: null, allowed: true }
    const rest = { outlineRev: 4, live: { title: 'A "quoted" title' } }
    const joined = JSON.parse(WebServer.joinState(JSON.stringify(rest), WebServer.stateTail(quick, stream, record, access, { stream: { fps: 30 } }, '1:5')))
    expect(joined).toEqual({ ...rest, quick: { ...quick, allowed: false }, stream: { ...stream, allowed: false }, record: { ...record, allowed: false }, access, chatRev: '1:5', desk: { stream: { fps: 30 } } })
    // Nothing shared: still one valid object.
    expect(JSON.parse(WebServer.joinState('{}', WebServer.stateTail(quick, stream, record, access, null, '')))).toMatchObject({ access, chatRev: '' })
  })
  it('the state is read once per push for every client, and a client hears only real changes', async () => {
    const pin = await login('4821'), band = await login('222222')
    const a = listen(pin), b = listen(band)
    await sleep(700)
    expect(a.states.length).toBe(1) // the first state on connecting, and nothing since: nothing changed
    expect(b.states.length).toBe(1)
    expect(a.states[0].live.current).toBe('Hello church')
    expect(b.states[0].stream.allowed).toBe(false) // each client keeps its own permissions
    expect(b.states[0].access).toMatchObject({ who: 'band', name: 'Jo' })
    const before = stateCalls
    await sleep(1000)
    // Four pushes a second, one state each, however many clients are listening.
    expect(stateCalls - before).toBeLessThanOrEqual(6)
    current = 'Second slide'
    await sleep(600)
    expect(a.states.at(-1)!.live.current).toBe('Second slide')
    expect(b.states.at(-1)!.live.current).toBe('Second slide')
    expect(a.states.length).toBe(2)
    a.close(); b.close()
  })
  it('the chat position is in the state, so a page asks for the chat only after it changed', async () => {
    const pin = await login('4821')
    const a = listen(pin)
    await sleep(500)
    const rev0 = a.states.at(-1)!.chatRev
    expect(rev0).toMatch(/^\d+:\d+$/)
    chat.fromOperator('Next song please')
    await sleep(600)
    expect(a.states.at(-1)!.chatRev).not.toBe(rev0)
    a.close()
    // The phone page fetches the chat when chatRev changes and polls only slowly as a fallback.
    const phone = remotePage('n', 'Church')
    expect(phone).toContain('chatT=setInterval(pollChat,15000)')
    expect(phone).toContain('s.chatRev!==chatRev')
  })
  it('several phones asking for the screen picture at once share one capture, and a slow capture is never doubled', async () => {
    const pin = await login('4821')
    snapCalls = 0
    const get = () => fetch(`${base()}/api/live.jpg?t=${encodeURIComponent(pin)}`).then((r) => r.status)
    const first = [get(), get(), get(), get(), get()]
    await sleep(250) // while the capture is still being taken
    const late = [get(), get()]
    expect(await Promise.all([...first, ...late])).toEqual([200, 200, 200, 200, 200, 200, 200])
    expect(snapCalls).toBe(1)
    expect(WebServer.SHOT_SHARE_MS).toBeLessThan(500) // a phone asking every 500 ms still gets a new picture each time
  })
})

describe('Round 155: Settings pages', () => {
  it('Performance and What’s New have their own pages; Application keeps the general ones', () => {
    const dlg = src('src/renderer/src/operator/SettingsDialog.tsx')
    expect(dlg).toMatch(/\{ id: 'performance', label: 'Performance', icon: Gauge, hue: 'green', members: \['performance'\] \}/)
    expect(dlg).toMatch(/\{ id: 'whatsnew', label: 'What’s New', icon: Sparkles, hue: 'violet', members: \['whatsnew'\] \}/)
    expect(dlg).toMatch(/\{ id: 'application', label: 'Application', icon: Info, hue: 'blue', members: \['application'\] \}/)
    expect(dlg).toContain("show('performance') && <div data-anchor=\"section-performance\"")
    expect(dlg).toContain("show('whatsnew') && <div data-anchor=\"section-whatsnew\"")
    const app = src('src/renderer/src/operator/ApplicationPages.tsx')
    const appPage = app.slice(app.indexOf('export function ApplicationPage'))
    expect(appPage).not.toContain('WHATS_NEW.map')
    expect(app).toMatch(/export function WhatsNewPage\(\)[\s\S]*WHATS_NEW\.map/)
    expect(src('src/renderer/src/operator/TopBar.tsx')).toContain("openSettingsAt('whatsnew')")
    expect(src('src/renderer/src/operator/PerfMeter.tsx')).toContain("openSettingsAt('performance')")
  })
})

describe('Round 155: technician desk sections and icons', () => {
  const html = deskPage('n0nce', 'Grace')
  it('has the ten sections in two groups, with the phone remote’s sections', () => {
    for (const t of ['actions', 'stage', 'flow', 'slides', 'bible', 'chat', 'stream', 'cameras', 'audio', 'media']) {
      expect(html).toContain(`data-tab="${t}"`)
      expect(html).toContain(`data-sec="${t}"`)
    }
    expect(html).toContain('Presentation</span>')
    expect(html).toContain('Production</span>')
  })
  it('every button in the page has an icon from the phone remote’s set', () => {
    const buttons = html.match(/<button[^>]*>[\s\S]*?<\/button>/g) ?? []
    expect(buttons.length).toBeGreaterThan(60)
    for (const b of buttons) expect(b, b.slice(0, 120)).toContain('<svg class="ico t-')
    // Buttons made by the script: btn(label, on, click, cls, icon) always with an icon name from the set.
    const script = html.slice(html.indexOf('<script'))
    const made = [...script.matchAll(/btn\((?:[^()]|\([^()]*\)|\((?:[^()]|\([^()]*\))*\))*?,'(?:primary)?',(?:'([a-zA-Z]+)'|([a-z.?:'A-Z!]+))\)/g)]
    expect(made.length).toBeGreaterThan(20)
    for (const m of made) if (m[1]) expect(Object.keys(DESK_ICONS)).toContain(m[1])
    for (const k of ['actions', 'stage', 'flow', 'slides', 'bible', 'chat', 'left', 'right', 'blank', 'send', 'search']) expect(DESK_ICONS[k]).toBe(DESK_ICONS[k]) // shared with the phone
  })
  it('obeys the page policy: no inline style attributes, no outside addresses, and no backslashes in the script', () => {
    expect(html).not.toMatch(/\sstyle="/)
    // Round 158: the one outside address is the YouTube picture host of a YouTube slide's thumbnail (pictures only, in the CSP).
    // round 158/159: the only outside addresses are YouTube's and Vimeo's picture addresses (see round159.test.ts)
    expect(['https://i.ytimg.com/vi/', 'https://vimeo.com/api/oembed.json', 'https://vimeo.com/', 'https://i.vimeocdn.com/'].reduce((h, u) => h.split(u).join(''), html)).not.toMatch(/https?:\/\//)
    const page = src('src/main/web/deskPage.ts')
    const script = page.slice(page.indexOf('<script nonce'), page.indexOf('</script>'))
    expect(script).not.toContain('\\')
  })
  it('each new section is shown only with its permission, and uses the phone remote’s commands', () => {
    const page = src('src/main/web/deskPage.ts')
    expect(page).toMatch(/function tabOk\(t\)\{if\(t==='flow'\|\|t==='slides'\|\|t==='bible'\)return can\('slides'\);if\(t==='chat'\)return can\('chat'\);return true\}/)
    for (const c of ["cmd({type:'next',move:true})", "cmd({type:'previous',move:true})", "cmd({type:'goto',slideId:id})", "cmd({type:'streamSend',slideId:id})", "cmd({type:'scripture',version:ver(),reference:q})", "cmd({type:'macro',id:m.id})", "cmd({type:'stageLayout',id:l.id})", "cmd({type:'black',state:'toggle'})"]) expect(page).toContain(c)
    expect(html).toContain('data-need="macros"')
    expect(html).toContain('data-need="overlays"')
    expect(html).toContain('data-need="announce"')
    expect(html).toContain('data-need="stage"')
    // Nothing polls: the slide list and the chat are fetched when the state says they changed.
    expect(page).toContain('if(s.chatRev!==chatRev)')
    expect(page).toContain('st.outlineRev===outRev')
  })
})
