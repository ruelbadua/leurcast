import { afterEach, describe, expect, it } from 'vitest'
import net from 'node:net'
import { networkInterfaces } from 'node:os'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { NetworkManager, lanAddresses, needsSnapshot, PORT_TRIES } from '../src/main/network'
import { MacroRunner } from '../src/main/macroRunner'
import { ChatService } from '../src/main/chatService'
import { initialLive, reduceLive } from '../src/shared/liveReducer'
import { initialOverlay } from '../src/shared/overlays'
import { initialAudio } from '../src/shared/audioBin'
import { initialMedia } from '../src/shared/mediaReducer'
import { initialStream } from '../src/shared/stream'
import { initialRecord } from '../src/shared/record'
import { EMPTY_FEED } from '../src/shared/stage'
import { DEFAULT_SETTINGS } from '../src/shared/validate'
import { DEFAULT_FORMAT } from '../src/shared/format'
import type { LiveCommand, LiveState, MediaState, OutputFrame, Settings, SlideElement } from '../src/shared/types'
import { privateIPv4, rankLanAddresses } from '../src/shared/lanRank'
import { routeAddress } from '../src/main/lanRoute'
import { asList, firewallMessage, firewallVerdict, type FirewallRaw } from '../src/shared/firewall'
import { CHECK_SCRIPT, Firewall, allowScript, elevateScript, psQuote } from '../src/main/firewall'
import { outputPage, remotePage } from '../src/main/web/pages'

// ---------------------------------------------------------------------------------------------------------------------------
// Issue 2: the phone remote on another computer
// ---------------------------------------------------------------------------------------------------------------------------

const v4 = (address: string) => ({ address, family: 'IPv4', internal: false })

describe('round 85: the address in the QR code is the one phones can reach', () => {
  it('puts Wi-Fi and Ethernet before Hyper-V, WSL, VirtualBox, VMware, Docker and VPN adapters, whatever order Windows lists them in', () => {
    const ifaces = {
      'vEthernet (WSL)': [v4('172.24.80.1')],
      'vEthernet (Default Switch)': [v4('172.31.0.1')],
      'VirtualBox Host-Only Network': [v4('192.168.56.1')],
      'VMware Network Adapter VMnet8': [v4('192.168.229.1')],
      'Tailscale': [v4('100.101.2.3')],
      'Radmin VPN': [v4('26.12.3.4')],
      'Bluetooth Network Connection': [v4('192.168.44.1')],
      'Wi-Fi': [v4('192.168.1.23')],
      'Loopback Pseudo-Interface 1': [{ address: '127.0.0.1', family: 'IPv4', internal: true }]
    }
    const r = rankLanAddresses(ifaces)
    expect(r[0]).toEqual({ address: '192.168.1.23', adapter: 'Wi-Fi', virtual: false, route: false })
    expect(r.slice(1).every((a) => a.virtual)).toBe(true)
    expect(lanAddresses(ifaces)[0]).toBe('192.168.1.23')
  })
  it('prefers the adapter the computer uses for its router, so two real adapters are ordered by which one reaches the router', () => {
    const ifaces = { 'Ethernet': [v4('10.0.0.5')], 'Wi-Fi': [v4('192.168.0.40')] }
    expect(lanAddresses(ifaces)).toEqual(['10.0.0.5', '192.168.0.40']) // no route known: as listed
    expect(lanAddresses(ifaces, '192.168.0.40')).toEqual(['192.168.0.40', '10.0.0.5'])
  })
  it('does not put a VPN first even when all traffic goes through it (phones are not on the VPN)', () => {
    const ifaces = { 'OpenVPN TAP-Windows6': [v4('10.8.0.6')], 'Wi-Fi': [v4('192.168.1.9')] }
    expect(lanAddresses(ifaces, '10.8.0.6')[0]).toBe('192.168.1.9')
  })
  it('names adapters on Linux and macOS too (eth0/wlan0/en0 before docker0, virbr0, utun)', () => {
    const r = rankLanAddresses({ docker0: [v4('172.17.0.1')], virbr0: [v4('192.168.122.1')], utun3: [v4('100.80.1.1')], en0: [v4('192.168.8.20')] })
    expect(r.map((a) => a.address)).toEqual(['192.168.8.20', '172.17.0.1', '192.168.122.1', '100.80.1.1'])
  })
  it('drops self-assigned (169.254) and loopback addresses and lists each address once', () => {
    expect(lanAddresses({ a: [v4('169.254.9.9'), v4('127.0.0.2'), v4('192.168.1.5')], b: [v4('192.168.1.5')] })).toEqual(['192.168.1.5'])
    expect(privateIPv4('172.15.0.1')).toBe(false)
    expect(privateIPv4('172.16.0.1')).toBe(true)
  })
  it('finds the router adapter without sending anything, and it is one of this computer’s own addresses', async () => {
    const a = await routeAddress()
    const mine = Object.values(networkInterfaces()).flat().map((i) => i?.address)
    if (a !== null) expect(mine).toContain(a)
  })
})

describe('round 85: Windows Firewall', () => {
  const raw = (o: Partial<FirewallRaw>): FirewallRaw => ({ rules: [], nets: ['Public'], on: ['Domain', 'Private', 'Public'], ...o })
  it('a block rule (left by a closed firewall question) wins over an allow rule on the network in use', () => {
    const r = firewallVerdict(raw({ rules: [{ action: 'Allow', profile: 'Private', protocol: 'TCP', port: 'Any' }, { action: 'Block', profile: 'Public', protocol: 'TCP', port: 'Any' }] }), 8686)
    expect(r).toEqual({ status: 'blocked', closed: ['Public'], networks: ['Public'] })
  })
  it('allowed on private networks only while the Wi-Fi is public: phones cannot connect (the usual case on a new computer)', () => {
    expect(firewallVerdict(raw({ rules: [{ action: 'Allow', profile: 'Private', protocol: 'TCP', port: 'Any' }] }), 8686).status).toBe('noRule')
    expect(firewallVerdict(raw({ nets: ['Private'], rules: [{ action: 'Allow', profile: 'Private', protocol: 'TCP', port: 'Any' }] }), 8686).status).toBe('ok')
  })
  it('no rule at all is not ok; an Any-profile allow rule is; the firewall off is reported as off', () => {
    expect(firewallVerdict(raw({}), 8686).status).toBe('noRule')
    expect(firewallVerdict(raw({ rules: [{ action: 'Allow', profile: 'Any', protocol: 'TCP', port: 'Any' }] }), 8686).status).toBe('ok')
    expect(firewallVerdict(raw({ on: ['Domain', 'Private'] }), 8686).status).toBe('off')
    expect(firewallVerdict(raw({ nets: [] }), 8686).status).toBe('unknown')
  })
  it('reads the rule’s protocol and ports: a UDP block does not matter, an allow for another port does not help', () => {
    expect(firewallVerdict(raw({ rules: [{ action: 'Block', profile: 'Public', protocol: 'UDP', port: 'Any' }, { action: 'Allow', profile: 'Public', protocol: 'TCP', port: 'Any' }] }), 8686).status).toBe('ok')
    expect(firewallVerdict(raw({ rules: [{ action: 'Allow', profile: 'Public', protocol: 'TCP', port: '9000' }] }), 8686).status).toBe('noRule')
    expect(firewallVerdict(raw({ rules: [{ action: 'Allow', profile: 'Public', protocol: 'TCP', port: '8000-8999' }] }), 8686).status).toBe('ok')
  })
  it('understands Windows’ names and PowerShell’s JSON (one rule comes as an object, a domain network as DomainAuthenticated)', () => {
    const one = JSON.parse('{"rules":{"action":"Allow","profile":"Domain, Private, Public","protocol":"Any","port":"Any"},"nets":"DomainAuthenticated","on":["Domain"]}') as FirewallRaw
    expect(firewallVerdict(one, 8686)).toEqual({ status: 'ok', closed: [], networks: ['Domain'] })
    expect(asList(null)).toEqual([])
  })
  it('says what is wrong in plain words', () => {
    expect(firewallMessage({ supported: true, status: 'blocked', closed: ['Public'], networks: ['Public'], checkedAt: 0 })).toMatch(/blocks LeurCast on public networks/)
    expect(firewallMessage({ supported: true, status: 'ok', closed: [], networks: ['Private'], checkedAt: 0 })).toMatch(/lets phones reach/)
  })
  it('the scripts never paste the program path into a command line; a path with a quote stays one PowerShell string', () => {
    expect(CHECK_SCRIPT).toContain('$env:LEURCAST_EXE')
    expect(psQuote("C:\\Users\\O'Neil\\LeurCast.exe")).toBe("'C:\\Users\\O''Neil\\LeurCast.exe'")
    const fix = allowScript("C:\\Users\\O'Neil\\AppData\\Local\\Programs\\cuedeck\\LeurCast.exe")
    expect(fix).toContain("$p = 'C:\\Users\\O''Neil\\AppData\\Local\\Programs\\cuedeck\\LeurCast.exe'")
    expect(fix).toMatch(/Remove-NetFirewallRule[\s\S]*New-NetFirewallRule .*-Direction Inbound -Action Allow -Program \$p -Protocol TCP -Profile Any/)
    expect(elevateScript()).toMatch(/-Verb RunAs .*\$env:LEURCAST_FIX/)
  })
  it('checks once a minute at most, reports declined permission plainly, and does nothing away from Windows', async () => {
    let t = 1000, runs = 0
    const answers = [JSON.stringify(raw({ rules: [{ action: 'Block', profile: 'Public', protocol: 'TCP', port: 'Any' }] })), JSON.stringify(raw({ rules: [{ action: 'Allow', profile: 'Any', protocol: 'TCP', port: 'Any' }] }))]
    let fixCode = 5
    const fw = new Firewall({ exe: 'C:\\x\\LeurCast.exe', port: () => 8686, platform: 'win32', now: () => t, run: async (_script, env) => {
      if (env.LEURCAST_FIX) return { code: fixCode, out: '' }
      expect(env.LEURCAST_EXE).toBe('C:\\x\\LeurCast.exe')
      return { code: 0, out: answers[Math.min(runs++, 1)] }
    } })
    expect((await fw.check()).status).toBe('blocked')
    expect((await fw.check()).status).toBe('blocked'); expect(runs).toBe(1) // cached
    await expect(fw.allow()).rejects.toThrow(/declined/)
    fixCode = 0
    expect((await fw.allow()).status).toBe('ok'); expect(runs).toBe(2)
    t += 61_000
    expect((await fw.check()).status).toBe('ok'); expect(runs).toBe(3)
    const bad = new Firewall({ exe: 'x', port: () => 1, platform: 'win32', run: async () => ({ code: 1, out: '' }) })
    expect(await bad.check()).toMatchObject({ status: 'unknown', error: 'PowerShell ended with code 1' })
    const mac = new Firewall({ exe: 'x', port: () => 1, platform: 'darwin', run: async () => { throw new Error('must not run') } })
    expect((await mac.check()).supported).toBe(false)
  })
})

// ---------------------------------------------------------------------------------------------------------------------------
// Both: a real web server (NetworkManager), a phone signed in with the PIN
// ---------------------------------------------------------------------------------------------------------------------------

let port = 39200 + Math.floor(Math.random() * 300)
const managers: NetworkManager[] = []
const blockers: net.Server[] = []
afterEach(async () => {
  for (const m of managers.splice(0)) await m.dispose()
  for (const b of blockers.splice(0)) await new Promise<void>((r) => b.close(() => r()))
})

const dir = mkdtempSync(join(tmpdir(), 'cd-r85-'))
const VIDEO = join(dir, 'clip.mp4'), POSTER = join(dir, 'clip.jpg'), PHOTO = join(dir, 'photo.png')
writeFileSync(VIDEO, Buffer.alloc(256 * 1024, 7)); writeFileSync(POSTER, Buffer.from('poster-jpeg')); writeFileSync(PHOTO, Buffer.from('png'))

function make(media: MediaState = initialMedia, route: string | null = null) {
  const settings: Settings = { ...DEFAULT_SETTINGS, network: { ...DEFAULT_SETTINGS.network, remoteEnabled: true, port: (port += 3) } }
  let live: LiveState = initialLive
  const runner = new MacroRunner({
    settings: { get: (k) => settings[k] }, setSetting: () => {},
    live: { get: () => live, dispatch: (c: LiveCommand) => { live = reduceLive(live, c) } },
    overlay: { dispatch: () => {} }, audio: () => {}, stream: () => {}, record: () => {}, setCameraLayout: () => {}
  })
  const m = new NetworkManager({
    settings: { get: (k) => settings[k], set: (k, v) => { (settings as unknown as Record<string, unknown>)[k] = v } },
    live: { get: () => live, output: () => live, dispatch: (c: LiveCommand) => { live = reduceLive(live, c) } }, overlay: { get: () => initialOverlay, forAudience: () => initialOverlay, dispatch: () => {} }, chat: new ChatService(() => {}), media: { get: () => media }, setCameraLayout: () => {}, audio: { get: () => initialAudio, request: () => {} },
    stream: { get: () => initialStream, start: () => {}, stop: () => {} }, record: { get: () => initialRecord, start: () => {}, stop: () => {} },
    macros: runner, feed: () => EMPTY_FEED, relay: () => {},
    mediaFile: (id, thumb) => (id === 9 ? (thumb ? { path: POSTER, mime: 'image/jpeg' } : { path: VIDEO, mime: 'video/mp4' }) : id === 4 ? { path: PHOTO, mime: 'image/png' } : null),
    interfaces: () => ({ 'vEthernet (WSL)': [v4('172.24.80.1')], 'Wi-Fi': [v4('192.168.1.23')] }),
    routeAddress: async () => route
  })
  managers.push(m)
  return { m, settings, setLive: (c: LiveCommand) => { live = reduceLive(live, c) } }
}
async function phone(p: number, pin: string): Promise<string> {
  const r = await fetch(`http://127.0.0.1:${p}/api/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin }) })
  return ((await r.json()) as { token: string }).token
}
const playing: MediaState = { ...initialMedia, asset: { id: 9, kind: 'video', title: 'Welcome' }, playing: true, status: 'playing', positionMs: 5000, durationMs: 60_000 }

describe('round 85: a connected phone no longer slows the room’s video down', () => {
  it('a phone asking for a video file gets its poster picture; OBS (the output key) still gets the video', async () => {
    const h = make(playing); await h.m.apply()
    const p = h.m.info().port, tok = await phone(p, h.settings.network.pin)
    const asPhone = await fetch(`http://127.0.0.1:${p}/media/9?t=${tok}`)
    expect(asPhone.headers.get('content-type')).toBe('image/jpeg')
    expect(Buffer.from(await asPhone.arrayBuffer()).toString()).toBe('poster-jpeg')
    // a phone asking with a range (as a video element does) still gets only the poster
    const ranged = await fetch(`http://127.0.0.1:${p}/media/9?t=${tok}`, { headers: { Range: 'bytes=0-' } })
    expect(ranged.headers.get('content-type')).toBe('image/jpeg')
    // pictures are unchanged for phones
    expect((await fetch(`http://127.0.0.1:${p}/media/4?t=${tok}`)).headers.get('content-type')).toBe('image/png')
    h.settings.network = { ...h.settings.network, outputEnabled: true }
    const obs = await fetch(`http://127.0.0.1:${p}/media/9?key=${h.settings.outputKey}`, { headers: { Range: 'bytes=0-1023' } })
    expect(obs.status).toBe(206)
    expect(obs.headers.get('content-type')).toBe('video/mp4')
    expect((await obs.arrayBuffer()).byteLength).toBe(1024)
  })
  it('the phone’s screen picture is never taken while a video is on the screen, even over a web page', () => {
    const frame = (elements: Partial<SlideElement>[]): OutputFrame => ({ text: '', background: '#000', format: DEFAULT_FORMAT, media: null, elements: elements as SlideElement[], black: false, test: false, build: 0, transition: null })
    expect(needsSnapshot(frame([{ kind: 'web' }]), null)).toBe(true)
    expect(needsSnapshot(frame([{ kind: 'web' }]), null, initialMedia)).toBe(true)
    expect(needsSnapshot(frame([{ kind: 'web' }]), null, playing)).toBe(false)
    expect(needsSnapshot(frame([{ kind: 'web' }]), null, { ...playing, playing: false, status: 'paused' })).toBe(false) // paused: its frame is still up
    expect(needsSnapshot(frame([{ kind: 'web' }]), null, { ...playing, status: 'idle' })).toBe(true) // stopped
  })
  it('the remote state tells the phone to use its own drawing, not pictures, while a video plays over a web page', async () => {
    const h = make(playing); await h.m.apply()
    h.setLive({ type: 'goLive', slide: { id: 'w', text: '', elements: [{ id: 'e', kind: 'web', x: 0, y: 0, w: 100, h: 100, text: 'https://example.com' } as SlideElement] } as never })
    expect(h.m.remoteState().screen?.snap).toBe(false)
  })
  it('the output page a phone opens draws videos as posters; the page OBS opens still plays them', () => {
    const page = outputPage('n')
    expect(page).toContain("phone=!!tok, THUMB=phone;")
    expect(page).toMatch(/if\(phone\)\{[\s\S]{0,600}pi\.src=thumbUrl\(m\.assetId\)/)
    expect(page).toContain('fgVid.src=mediaUrl(m.assetId)') // browser sources (no phone token) are unchanged
    expect(remotePage('n', 'Church')).toContain("fr.src='/output?t='")
  })
})

describe('round 85: the server comes up on another computer', () => {
  it('lists the Wi-Fi address first in the phone addresses, and marks the virtual adapter', async () => {
    const h = make(initialMedia, '192.168.1.23'); await h.m.apply()
    h.m.info(); await new Promise((r) => setTimeout(r, 20)) // the router adapter is looked up in the background
    const info = h.m.info()
    expect(info.remoteUrls[0]).toBe(`http://192.168.1.23:${info.port}/`)
    expect(info.adapters).toEqual([{ address: '192.168.1.23', adapter: 'Wi-Fi', virtual: false }, { address: '172.24.80.1', adapter: 'vEthernet (WSL)', virtual: true }])
  })
  it('uses the next free port when another program has the chosen one, says so, and keeps working after a change', async () => {
    const h = make(); const want = h.settings.network.port
    const blocker = net.createServer(); blockers.push(blocker)
    await new Promise<void>((r) => blocker.listen(want, '0.0.0.0', () => r()))
    await h.m.apply()
    const info = h.m.info()
    expect(info.running).toBe(true)
    expect(info.port).toBeGreaterThan(want); expect(info.port).toBeLessThanOrEqual(want + PORT_TRIES)
    expect(info.portNote).toMatch(new RegExp(`Port ${want} is used by another program`))
    expect(info.remoteUrls[0]).toBe(`http://192.168.1.23:${info.port}/`)
    // a phone signs in on the port in the QR code; applying the same settings again does not restart the server
    const tok = await phone(info.port, h.settings.network.pin)
    await h.m.apply()
    expect(h.m.info().port).toBe(info.port)
    expect((await fetch(`http://127.0.0.1:${info.port}/api/state?t=${tok}`, { headers: { Authorization: `Bearer ${tok}` } })).status).toBe(200)
  })
  it('a phone stays signed in when the server restarts (another port chosen) and reconnects to the new address', async () => {
    const h = make(); await h.m.apply()
    const first = h.m.info().port, tok = await phone(first, h.settings.network.pin)
    h.settings.network = { ...h.settings.network, port: first + 1 }
    await h.m.apply()
    const second = h.m.info().port
    expect(second).toBe(first + 1)
    await expect(fetch(`http://127.0.0.1:${first}/api/state`)).rejects.toThrow()
    expect((await fetch(`http://127.0.0.1:${second}/api/state`, { headers: { Authorization: `Bearer ${tok}` } })).status).toBe(200)
  })

  it('full-window dialog backdrops have no blur (it cost the audience video its frames)', () => {
    for (const f of ['src/renderer/src/operator/Panels.tsx', 'src/renderer/src/operator/confirm.tsx', 'src/renderer/src/operator/EditorShell.tsx']) {
      const src = readFileSync(join(__dirname, '..', f), 'utf8')
      expect(src).toMatch(/fixed inset-0 z-\d+/)
      for (const line of src.split('\n').filter((l) => /fixed inset-0/.test(l))) expect(line).not.toMatch(/backdrop-blur/)
    }
  })
})
