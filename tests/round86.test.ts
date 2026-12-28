import { afterEach, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { NetworkManager } from '../src/main/network'
import { MacroRunner } from '../src/main/macroRunner'
import { ChatService } from '../src/main/chatService'
import { initialLive, reduceLive } from '../src/shared/liveReducer'
import { initialOverlay } from '../src/shared/overlays'
import { initialMedia } from '../src/shared/mediaReducer'
import { initialAudio } from '../src/shared/audioBin'
import { initialStream } from '../src/shared/stream'
import { initialRecord } from '../src/shared/record'
import { EMPTY_FEED } from '../src/shared/stage'
import { DEFAULT_SETTINGS } from '../src/shared/validate'
import type { LiveCommand, LiveState, Settings, Slide } from '../src/shared/types'
import { firewallBlocksPhones, type FirewallReport } from '../src/shared/firewall'
import { liveWebUrl, remoteWebOf, type WebControlCommand, type WebControlResult } from '../src/shared/webControl'
import { WebMute, phoneWebPicture } from '../src/main/webControl'
import { remotePage } from '../src/main/web/pages'

const root = join(__dirname, '..')
const read = (f: string): string => readFileSync(join(root, f), 'utf8')

// ---------------------------------------------------------------------------------------------------------------------------
// 1. The phone remote on another computer: the firewall rule is really made
// ---------------------------------------------------------------------------------------------------------------------------

describe('round 86: Windows Firewall on a computer where LeurCast was just installed', () => {
  const nsh = read('build/leurcast-installer.nsh')
  it('the per-user installer asks Windows for permission when netsh alone cannot add the rule (Round 85 silently failed there)', () => {
    expect(read('electron-builder.yml')).toMatch(/perMachine: false[\s\S]*include: build\/leurcast-installer\.nsh/)
    const install = nsh.slice(nsh.indexOf('!macro customInstall'), nsh.indexOf('!macroend'))
    // First the direct way (works as administrator), and only when it failed: never during a silent (automatic) update.
    // (Round 87: with the local-network address list, then a plain rule as the fallback, before asking.)
    expect(install).toMatch(/protocol=TCP \$\{LEURCAST_LAN\}'\s*\n\s*Pop \$0\s*\n\s*StrCmp \$0 "0" leurcast_fw_ping\s*\n\s*nsExec::Exec '[^']*protocol=TCP'\s*\n\s*Pop \$0\s*\n\s*StrCmp \$0 "0" leurcast_fw_ping\s*\n\s*IfSilent leurcast_fw_done/)
    expect(install).toMatch(/MessageBox MB_YESNO[^\n]*\/SD IDNO IDNO leurcast_fw_done/)
    // Then the same two commands with Windows' administrator prompt: old (block) rules out first, then one allow rule.
    expect(install).toMatch(/ExecShellWait "runas" "\$SYSDIR\\cmd\.exe" '\/c netsh advfirewall firewall delete rule name=all dir=in program="[^"]+" & \(netsh advfirewall firewall add rule name="LeurCast" dir=in action=allow [^']*profile=any protocol=TCP[^']*\)[^']*' SW_HIDE/)
    expect(install).toMatch(/leurcast_fw_done:\s*$/)
  })
  it('LeurCast itself says when phones are shut out, without anyone opening Remote', () => {
    const r = (status: FirewallReport['status'], supported = true): FirewallReport => ({ supported, status, closed: [], networks: [], checkedAt: 0 })
    expect(firewallBlocksPhones(r('blocked'))).toBe(true)
    expect(firewallBlocksPhones(r('noRule'))).toBe(true)
    for (const s of ['ok', 'off', 'unknown'] as const) expect(firewallBlocksPhones(r(s))).toBe(false)
    expect(firewallBlocksPhones(r('blocked', false))).toBe(false)
    expect(firewallBlocksPhones(null)).toBe(false)
    const notice = read('src/renderer/src/operator/FirewallNotice.tsx')
    expect(notice).toMatch(/remoteEnabled \|\| s\.settings\.network\.outputEnabled/)
    expect(notice).toContain('<ConnectionCheck initial={report} onFixed=') // Round 87: the whole connection check, not only the rule
    expect(read('src/renderer/src/operator/Operator.tsx')).toContain('<FirewallNotice />')
  })
  it('the real PowerShell check and fix run on Windows in CI (tests/firewall.windows.test.ts)', () => {
    const t = read('tests/firewall.windows.test.ts')
    expect(t).toMatch(/describe\.runIf\(win\)/)
    expect(t).toContain('allowScript(FAKE)')
    expect(read('.github/workflows/windows.yml')).toMatch(/runs-on: windows-latest[\s\S]*npm test/)
  })
})

// ---------------------------------------------------------------------------------------------------------------------------
// 2. Control the audience screen from the phone
// ---------------------------------------------------------------------------------------------------------------------------

const CANVA = 'https://www.canva.com/design/DAF1/view'
const webSlide = { id: 's-web', text: '', background: '#000000', elements: [{ id: 'w', kind: 'web', text: CANVA, x: 0, y: 0, w: 100, h: 100 }] } as unknown as Slide

describe('round 86: the live web page, shared by the operator and the phone', () => {
  it('knows the page the audience sees, and nothing while the screen is black', () => {
    expect(liveWebUrl({ black: false, elements: webSlide.elements! })).toBe(CANVA)
    expect(liveWebUrl({ black: true, elements: webSlide.elements! })).toBeNull()
    expect(liveWebUrl({ black: false, elements: null })).toBeNull()
    expect(remoteWebOf(CANVA, true)).toEqual({ label: 'canva.com', muted: true })
    expect(remoteWebOf(null, true)).toBeNull()
  })
  it('keeps the sound state for the page it was set on and tells the operator window when a phone changes it', () => {
    const m = new WebMute(), heard: boolean[] = []
    m.onChange((x) => heard.push(x))
    m.note({ type: 'mute', muted: true }, CANVA)
    expect(m.mutedFor(CANVA)).toBe(true)
    expect(m.mutedFor('https://other.example/')).toBe(false) // a new page starts with sound
    m.note({ type: 'key', key: 'ArrowRight' }, CANVA) // other controls change nothing
    m.note({ type: 'mute', muted: true }, CANVA) // no change, no message
    m.note({ type: 'reload' }, CANVA) // a reloaded page has its sound again
    expect(m.mutedFor(CANVA)).toBe(false)
    expect(heard).toEqual([true, false])
  })
  it('one picture of the audience window serves every phone asking within a quarter of a second', async () => {
    let shots = 0
    const snap = async () => { shots++; return { image: 'data:image/jpeg;base64,' + Buffer.from('jpg').toString('base64'), width: 1, height: 1 } }
    const a = await phoneWebPicture(snap, 10_000), b = await phoneWebPicture(snap, 10_100), c = await phoneWebPicture(snap, 10_400)
    expect(a?.toString()).toBe('jpg'); expect(b).toBe(a); expect(c?.toString()).toBe('jpg')
    expect(shots).toBe(2)
    expect(await phoneWebPicture(async () => null, 20_000)).toBeNull()
  })
})

let port = 40100 + Math.floor(Math.random() * 300)
const managers: NetworkManager[] = []
afterEach(async () => { for (const m of managers.splice(0)) await m.dispose() })

function make() {
  const settings: Settings = { ...DEFAULT_SETTINGS, network: { ...DEFAULT_SETTINGS.network, remoteEnabled: true, port: (port += 3),
    users: [{ id: 'u1', name: 'Band', role: 'band', permissions: ['stage', 'chat'], code: '482913', enabled: true }] } }
  let live: LiveState = initialLive
  const sent: WebControlCommand[] = []
  const mute = new WebMute()
  const runner = new MacroRunner({
    settings: { get: (k) => settings[k] }, setSetting: () => {},
    live: { get: () => live, dispatch: (c: LiveCommand) => { live = reduceLive(live, c) } },
    overlay: { dispatch: () => {} }, audio: () => {}, stream: () => {}, record: () => {}, setCameraLayout: () => {}
  })
  const url = (): string | null => liveWebUrl({ black: live.black, elements: live.current?.elements ?? null })
  const m = new NetworkManager({
    settings: { get: (k) => settings[k], set: (k, v) => { (settings as unknown as Record<string, unknown>)[k] = v } },
    live: { get: () => live, output: () => live, dispatch: (c: LiveCommand) => { live = reduceLive(live, c) } }, overlay: { get: () => initialOverlay, forAudience: () => initialOverlay, dispatch: () => {} }, chat: new ChatService(() => {}), media: { get: () => initialMedia }, setCameraLayout: () => {},
    audio: { get: () => initialAudio, request: () => {} },
    stream: { get: () => initialStream, start: () => {}, stop: () => {} }, record: { get: () => initialRecord, start: () => {}, stop: () => {} },
    macros: runner, feed: () => EMPTY_FEED, relay: () => {}, mediaFile: () => null,
    interfaces: () => ({}),
    web: {
      control: async (c): Promise<WebControlResult> => { if (!url()) return { ok: false, message: 'No web page is live right now.' }; sent.push(c); mute.note(c, url()); return { ok: true } },
      snapshot: async () => (url() ? Buffer.from('page-jpeg') : null),
      muted: (u) => mute.mutedFor(u)
    }
  })
  managers.push(m)
  return { m, settings, sent, setLive: (c: LiveCommand) => { live = reduceLive(live, c) } }
}
async function login(p: number, pin: string): Promise<string> {
  const r = await fetch(`http://127.0.0.1:${p}/api/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin }) })
  return ((await r.json()) as { token: string }).token
}
const post = (p: number, tok: string, body: unknown) => fetch(`http://127.0.0.1:${p}/api/web`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` }, body: JSON.stringify(body) })

describe('round 86: Control the audience screen from the phone', () => {
  it('the phone is told a web page is live (and its sound), and its controls reach the page on the audience screen', async () => {
    const h = make(); await h.m.apply()
    const p = h.m.info().port, tok = await login(p, h.settings.network.pin)
    expect(h.m.remoteState().web).toBeNull()
    expect((await (await post(p, tok, { type: 'key', key: 'ArrowRight' })).json())).toEqual({ ok: false, message: 'No web page is live right now.' })
    h.setLive({ type: 'goLive', slide: webSlide })
    expect(h.m.remoteState().web).toEqual({ label: 'canva.com', muted: false })
    for (const c of [{ type: 'key', key: 'ArrowRight' }, { type: 'click', x: 0.25, y: 0.75 }, { type: 'wheel', x: 0.5, y: 0.5, dy: 500 }, { type: 'media', action: 'pause' }, { type: 'mute', muted: true }]) {
      const r = await post(p, tok, c)
      expect(r.status).toBe(200)
      expect(await r.json()).toEqual({ ok: true })
    }
    expect(h.sent.map((c) => c.type)).toEqual(['key', 'click', 'wheel', 'media', 'mute'])
    expect(h.m.remoteState().web).toEqual({ label: 'canva.com', muted: true }) // the operator's button follows through WebMute
    const pic = await fetch(`http://127.0.0.1:${p}/api/web.jpg?t=${tok}`)
    expect(pic.headers.get('content-type')).toBe('image/jpeg')
    expect(Buffer.from(await pic.arrayBuffer()).toString()).toBe('page-jpeg')
    h.setLive({ type: 'black', state: 'on' } as LiveCommand)
    expect(h.m.remoteState().web).toBeNull()
    expect((await fetch(`http://127.0.0.1:${p}/api/web.jpg?t=${tok}`)).status).toBe(204)
  })
  it('refuses what the operator window refuses: anything but the known controls, no sign-in, and people who may not change slides', async () => {
    const h = make(); await h.m.apply()
    h.setLive({ type: 'goLive', slide: webSlide })
    const p = h.m.info().port, tok = await login(p, h.settings.network.pin)
    for (const bad of [{ type: 'key', key: 'F12' }, { type: 'click', x: 2, y: 0 }, { type: 'eval', code: 'x' }, { type: 'wheel', x: 0.5, y: 0.5, dy: 99999 }]) expect((await post(p, tok, bad)).status).toBe(400)
    expect((await post(p, 'nope', { type: 'reload' })).status).toBe(401)
    expect((await fetch(`http://127.0.0.1:${p}/api/web.jpg?t=nope`)).status).toBe(401)
    const band = await login(p, '482913') // the Band role: stage and chat only
    expect((await post(p, band, { type: 'key', key: 'ArrowRight' })).status).toBe(403)
    expect((await fetch(`http://127.0.0.1:${p}/api/web.jpg?t=${band}`)).status).toBe(403)
    expect(h.sent).toEqual([])
  })
  it('the phone page has the web card in the Previous/Next section, and its script runs', () => {
    const html = remotePage('n0nce', 'Grace Church')
    expect(html).toMatch(/data-sec="controls">[\s\S]*?<div id="webSec" class="gap" hidden>[\s\S]*?<div class="card" id="web"><\/div><\/div><\/div>/)
    const js = html.slice(html.lastIndexOf('<script nonce="n0nce">') + '<script nonce="n0nce">'.length, html.lastIndexOf('</script>'))
    expect(() => new Function(js)).not.toThrow()
    for (const s of ["drawWeb(s.web)", "api('/api/web',c)", "'/api/web.jpg?t='", 'Control the audience screen', "{type:'key',key:'ArrowRight'}", "{type:'mute',muted:!webUi.m}"]) expect(js).toContain(s)
  })
  it('the operator window keeps the same sound state as the phone', () => {
    const src = read('src/renderer/src/operator/WebControls.tsx')
    expect(src).toContain('window.api.web.muted?.()')
    expect(src).toContain('window.api.web.onMuted?.(')
    expect(read('src/main/ipc.ts')).toMatch(/controlLiveWeb\(windows\.outputWindows\(\), c, liveWebUrl\(computeView\(engine\.output\(\)\)\)\)/)
  })
})
