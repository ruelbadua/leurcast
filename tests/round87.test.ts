import { describe, expect, it } from 'vitest'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { HOST_BLOCKERS, looksLikeVpn, netFindings, phonesBlockedHere, sameSubnet, validIPv4, type NetCheckRaw, type WinProfile } from '../src/shared/netcheck'
import { NetCheck, WIN_SCRIPT, pingAnswered, selfTest, systemPing } from '../src/main/netcheck'
import { allowScript, Firewall, LAN_REMOTE, type Run } from '../src/main/firewall'
import { routeAddress } from '../src/main/lanRoute'
import type { FirewallReport } from '../src/shared/firewall'

const root = join(__dirname, '..')
const read = (f: string): string => readFileSync(join(root, f), 'utf8')

const wifi = { name: 'Wi-Fi', address: '192.168.1.20', netmask: '255.255.255.0', vpn: false }
const fwOk: FirewallReport = { supported: true, status: 'ok', closed: [], networks: ['Public'], checkedAt: 0 }
const prof = (name: string, p: Partial<WinProfile> = {}): WinProfile => ({ name, enabled: 'True', inbound: 'Block', outbound: 'NotConfigured', inboundRules: 'NotConfigured', localRules: 'NotConfigured', ...p })
const base = (p: Partial<NetCheckRaw> = {}): NetCheckRaw => ({
  platform: 'win32', server: { running: true, host: '0.0.0.0', port: 4316 }, selfTest: true, adapters: [wifi], firewall: fwOk,
  win: { profiles: [prof('Domain'), prof('Private'), prof('Public')], nets: [{ alias: 'Wi-Fi', category: 'Public', name: 'Church' }], firewalls: [], neighbor: null }, ...p
})
const ids = (raw: NetCheckRaw): string[] => netFindings(raw).map((f) => f.id)
const finding = (raw: NetCheckRaw, id: string) => netFindings(raw).find((f) => f.id === id)

describe('round 87: why a phone cannot reach this computer (the computer cannot even ping the phone)', () => {
  it('addresses and networks', () => {
    expect(validIPv4('192.168.1.23')).toBe(true)
    for (const bad of ['192.168.1', '256.1.1.1', '01.2.3.4', '1.2.3.4; calc', '', 'fe80::1']) expect(validIPv4(bad)).toBe(false)
    expect(sameSubnet('192.168.1.20', '192.168.1.77', '255.255.255.0')).toBe(true)
    expect(sameSubnet('192.168.1.20', '192.168.0.77', '255.255.255.0')).toBe(false)
    expect(sameSubnet('10.0.1.5', '10.0.7.9', '255.255.0.0')).toBe(true)
    for (const v of ['NordLynx', 'TAP-Windows Adapter V9', 'Cisco AnyConnect Secure Mobility Client', 'PANGP Virtual Ethernet Adapter', 'WireGuard Tunnel', 'FortiClient']) expect(looksLikeVpn(v)).toBe(true)
    for (const v of ['Wi-Fi', 'Intel(R) Wi-Fi 6 AX201 160MHz', 'Realtek PCIe GbE Family Controller']) expect(looksLikeVpn(v)).toBe(false)
  })

  it('the way to the phone: another network, a VPN taking the traffic, Wi-Fi isolation, or this computer dropping the answers', () => {
    // The phone is on a different network (guest Wi-Fi, second router, cable into another network).
    expect(finding(base({ phone: { ip: '192.168.50.9', route: '192.168.1.20', ping: false } }), 'otherNet')).toMatchObject({ level: 'bad' })
    // Same subnet, but the computer would send it through a VPN.
    const vpn = { name: 'NordLynx', address: '10.5.0.2', netmask: '255.255.255.255', vpn: true }
    const r1 = base({ adapters: [wifi, vpn], phone: { ip: '192.168.1.77', route: '10.5.0.2', ping: false } })
    expect(ids(r1)).toContain('vpnRoute')
    expect(ids(r1)).toContain('vpn')
    // No answer at all, not even to the address lookup: the Wi-Fi keeps devices apart (or another part of the network).
    const iso = base({ win: { ...base().win!, neighbor: 'Unreachable' }, phone: { ip: '192.168.1.77', route: '192.168.1.20', ping: false } })
    expect(finding(iso, 'isolated')?.text).toMatch(/keeps its devices apart/)
    // The phone answered the address lookup but not the ping: something on this computer drops the traffic.
    const drop = base({ win: { ...base().win!, neighbor: 'Reachable' }, phone: { ip: '192.168.1.77', route: '192.168.1.20', ping: false } })
    expect(finding(drop, 'dropped')).toMatchObject({ level: 'bad' })
    // The phone answers: the network is fine, so the rest is this computer's firewall.
    expect(finding(base({ phone: { ip: '192.168.1.77', route: '192.168.1.20', ping: true } }), 'ping')).toMatchObject({ level: 'ok' })
  })

  it('this computer: organisation policy, “block all incoming”, outgoing block, another firewall program, a public network', () => {
    const managed = base({ win: { ...base().win!, profiles: [prof('Public', { localRules: 'False' })] } })
    expect(finding(managed, 'managed')).toMatchObject({ level: 'bad' })
    const shields = base({ win: { ...base().win!, profiles: [prof('Public', { inboundRules: 'False' })] } })
    expect(finding(shields, 'inboundRules')).toMatchObject({ level: 'bad', fix: 'inboundRules' })
    // A profile that is not in use does not count.
    expect(ids(base({ win: { ...base().win!, profiles: [prof('Private', { inboundRules: 'False', localRules: 'False' }), prof('Public')] } }))).not.toContain('inboundRules')
    expect(ids(base({ win: { ...base().win!, profiles: [prof('Public', { outbound: 'Block' })] } }))).toContain('outbound')
    const third = finding(base({ win: { ...base().win!, firewalls: ['Windows Defender Firewall', 'Norton Firewall'] } }), 'thirdParty')
    expect(third?.text).toMatch(/^Norton Firewall has its own firewall/)
    expect(ids(base({ win: { ...base().win!, firewalls: ['Windows Firewall'] } }))).not.toContain('thirdParty')
    expect(finding(base(), 'public')).toMatchObject({ level: 'info', fix: 'private' })
    expect(finding(base({ firewall: { ...fwOk, status: 'blocked', closed: ['Public'] } }), 'firewall')).toMatchObject({ level: 'bad', fix: 'firewall' })
    // LeurCast's own server: listening everywhere is fine; only on 127.0.0.1 is not; not answering on its own address is reported.
    expect(finding(base(), 'server')?.level).toBe('ok')
    expect(finding(base({ server: { running: true, host: '127.0.0.1', port: 4316 } }), 'server')?.level).toBe('bad')
    expect(finding(base({ selfTest: false }), 'self')?.level).toBe('bad')
    // Worst first.
    const levels = netFindings(base({ selfTest: false, adapters: [wifi, { name: 'TAP', address: '10.8.0.2', netmask: '255.255.255.0', vpn: true }] })).map((f) => f.level)
    expect(levels).toEqual([...levels].sort((a, b) => ['bad', 'warn', 'info', 'ok'].indexOf(a) - ['bad', 'warn', 'info', 'ok'].indexOf(b)))
  })

  it('the corner card appears by itself only for problems on this computer that keep every phone out', () => {
    const rep = (raw: NetCheckRaw) => ({ findings: netFindings(raw), raw, checkedAt: 0 })
    expect(phonesBlockedHere(rep(base()))).toBe(false)
    expect(phonesBlockedHere(rep(base({ win: { ...base().win!, profiles: [prof('Public', { localRules: 'False' })] } })))).toBe(true)
    expect(phonesBlockedHere(rep(base({ win: { ...base().win!, profiles: [prof('Public', { inboundRules: 'False' })] } })))).toBe(true)
    expect(phonesBlockedHere(rep(base({ firewall: { ...fwOk, status: 'noRule', closed: ['Public'] } })))).toBe(true)
    // A VPN or another firewall program is a warning in Remote, not a card; a phone's own result never raises the card.
    expect(phonesBlockedHere(rep(base({ win: { ...base().win!, firewalls: ['Norton'] } })))).toBe(false)
    expect(phonesBlockedHere(rep(base({ phone: { ip: '192.168.1.77', route: '192.168.1.20', ping: false } })))).toBe(false)
    expect(HOST_BLOCKERS).toEqual(['server', 'self', 'managed', 'inboundRules', 'firewall'])
    const notice = read('src/renderer/src/operator/FirewallNotice.tsx')
    expect(notice).toContain('window.api.network?.check?.()')
    expect(notice).toContain('phonesBlockedHere(r)')
  })

  it('the firewall rules: only the local network, a plain rule if Windows refuses the list, and pings from the same network', () => {
    const s = allowScript('C:\\Users\\a\\AppData\\Local\\Programs\\cuedeck\\LeurCast.exe')
    expect(LAN_REMOTE).toEqual(['LocalSubnet', '10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16', '169.254.0.0/16', '100.64.0.0/10', 'fc00::/7', 'fe80::/10'])
    expect(s).toContain("-RemoteAddress 'LocalSubnet','10.0.0.0/8','172.16.0.0/12','192.168.0.0/16','169.254.0.0/16','100.64.0.0/10','fc00::/7','fe80::/10' -ErrorAction Stop")
    expect(s).toMatch(/catch \{ New-NetFirewallRule -DisplayName 'LeurCast' [^}]*-Protocol TCP -Profile Any \| Out-Null \}/)
    expect(s).toMatch(/-DisplayName 'LeurCast \(ping\)'[^\n]*-Protocol ICMPv4 -IcmpType 8 -Profile Any -RemoteAddress LocalSubnet/)
    // Old rules (a block rule from a cancelled Windows question) go first, the ping rule too, so a second run does not duplicate.
    expect(s.indexOf('Remove-NetFirewallRule')).toBeLessThan(s.indexOf('New-NetFirewallRule'))
    const nsh = read('build/leurcast-installer.nsh')
    expect(nsh).toContain('!define LEURCAST_LAN "remoteip=localsubnet,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16,169.254.0.0/16,100.64.0.0/10,fc00::/7,fe80::/10"')
    expect(nsh).toContain('add rule name="LeurCast (ping)" dir=in action=allow protocol=icmpv4:8,any remoteip=localsubnet profile=any enable=yes')
    const un = nsh.slice(nsh.indexOf('!macro customUnInstall'))
    expect(un).toContain('delete rule name="LeurCast (ping)"')
    expect(un).not.toContain('runas') // never an administrator prompt when uninstalling (or during an update)
  })

  it('the Windows part of the check: what it reads, how it is parsed, and the phone address it is given', async () => {
    for (const k of ['-PolicyStore ActiveStore', 'AllowLocalFirewallRules', 'AllowInboundRules', 'DefaultOutboundAction', 'Get-NetConnectionProfile', 'root/SecurityCenter2 -ClassName FirewallProduct', 'Get-NetNeighbor -IPAddress $env:LEURCAST_PHONE', 'InterfaceDescription']) expect(WIN_SCRIPT).toContain(k)
    const calls: { script: string; env: Record<string, string> }[] = []
    const out = { profiles: prof('Public', { inboundRules: 'False' }), nets: { alias: 'Wi-Fi', category: 'Public', name: 'Church' }, firewalls: 'Windows Defender Firewall', adapters: [{ alias: 'Wi-Fi', desc: 'Intel Wi-Fi' }, { alias: 'Ethernet 3', desc: 'PANGP Virtual Ethernet Adapter' }], neighbor: 'Incomplete' }
    const run: Run = async (script, env) => { calls.push({ script, env }); return script === WIN_SCRIPT ? { code: 0, out: JSON.stringify(out) } : { code: 0, out: JSON.stringify({ rules: [{ action: 'Allow', profile: 'Any', protocol: 'TCP', port: 'Any' }], nets: ['Public'], on: ['Public'] }) } }
    const pinged: string[] = []
    const nc = new NetCheck({
      firewall: new Firewall({ exe: 'C:\\x\\LeurCast.exe', port: () => 4316, platform: 'win32', run }),
      server: () => ({ running: true, host: '0.0.0.0', port: 4316 }), address: () => '192.168.1.20', platform: 'win32', run,
      interfaces: () => ({ 'Wi-Fi': [{ address: '192.168.1.20', netmask: '255.255.255.0', family: 'IPv4', internal: false, mac: '', cidr: null }], 'Ethernet 3': [{ address: '10.20.0.4', netmask: '255.255.255.0', family: 'IPv4', internal: false, mac: '', cidr: null }] }),
      ping: async (ip) => { pinged.push(ip); return false }, route: async () => '192.168.1.20', self: async () => true
    })
    const r = await nc.run(' 192.168.1.77 ')
    expect(pinged).toEqual(['192.168.1.77'])
    expect(calls.find((c) => c.script === WIN_SCRIPT)?.env).toEqual({ LEURCAST_PHONE: '192.168.1.77' })
    expect(r.raw.adapters.find((a) => a.name === 'Ethernet 3')?.vpn).toBe(true) // known by its description, not its name
    expect(r.findings.map((f) => f.id)).toEqual(expect.arrayContaining(['inboundRules', 'isolated', 'vpn', 'public']))
    await expect(nc.run('192.168.1.77 & calc')).rejects.toThrow(/four numbers/)
    expect(pinged).toHaveLength(1)
  })

  it('the fixes change only the setting named, with Windows’ administrator prompt', async () => {
    const seen: string[] = []
    let code = 0
    const run: Run = async (_s, env) => { if (env.LEURCAST_FIX) seen.push(Buffer.from(env.LEURCAST_FIX, 'base64').toString('utf16le')); return { code, out: '' } }
    const nc = new NetCheck({ firewall: new Firewall({ exe: 'x', port: () => 1, platform: 'win32', run }), server: () => ({ running: true, host: '0.0.0.0', port: 1 }), address: () => null, platform: 'win32', run })
    const raw = base({ win: { profiles: [prof('Public', { inboundRules: 'False' }), prof('Private')], nets: [{ alias: "Wi-Fi 'Hall'", category: 'Public', name: 'Church' }, { alias: 'Ethernet', category: 'Private', name: 'Office' }], firewalls: [] } })
    await nc.fix('inboundRules', raw)
    expect(seen[0]).toBe("try { Set-NetFirewallProfile -Profile 'Public' -AllowInboundRules True -ErrorAction Stop; exit 0 } catch { exit 1 }")
    await nc.fix('private', raw)
    expect(seen[1]).toContain("@('Wi-Fi ''Hall''')") // quoted, only the public one
    expect(seen[1]).toContain('-NetworkCategory Private')
    code = 5
    await expect(nc.fix('private', raw)).rejects.toThrow(/declined/)
    code = 1
    await expect(nc.fix('inboundRules', raw)).rejects.toThrow(/organisation policy/)
    await expect(new NetCheck({ firewall: new Firewall(), server: () => ({ running: true, host: '0.0.0.0', port: 1 }), address: () => null, platform: 'linux' }).fix('private', raw)).rejects.toThrow(/Only Windows/)
  })

  it('real network pieces here: ping, the route to an address, and LeurCast answering on its own address', async () => {
    expect(await systemPing('127.0.0.1')).toBe(true)
    // No-answer cases from Windows' own output (this sandbox answers every ping, so it cannot show one for real).
    expect(pingAnswered('Reply from 192.168.1.77: bytes=32 time=5ms TTL=64')).toBe(true)
    expect(pingAnswered('Antwort von 192.168.1.77: Bytes=32 Zeit=5ms TTL=64')).toBe(true)
    expect(pingAnswered('Request timed out.\r\nRequest timed out.\r\nPackets: Sent = 2, Received = 0, Lost = 2 (100% loss)')).toBe(false)
    expect(pingAnswered('Reply from 192.168.1.20: Destination host unreachable.\r\nPackets: Sent = 2, Received = 2, Lost = 0 (0% loss)')).toBe(false)
    expect(pingAnswered('PING 192.168.1.77 (192.168.1.77) 56(84) bytes of data.\n--- 2 packets transmitted, 0 received, 100% packet loss')).toBe(false)
    expect(await systemPing('127.0.0.1 -c 1000')).toBe(false) // never passed on
    expect(await routeAddress(1000, '127.0.0.1')).toBe('127.0.0.1')
    const srv = http.createServer((_q, s) => s.end('ok'))
    await new Promise<void>((r) => srv.listen(0, '0.0.0.0', r))
    const port = (srv.address() as AddressInfo).port
    expect(await selfTest('127.0.0.1', port)).toBe(true)
    srv.close()
    expect(await selfTest('127.0.0.1', port)).toBe(false)
    // The whole check on the computer the tests run on: the Windows part only on Windows (the CI runner reads its real firewall
    // profiles there), none elsewhere; the phone at 127.0.0.1 answers.
    const r = await new NetCheck({ firewall: new Firewall(), server: () => ({ running: true, host: '0.0.0.0', port }), address: () => null }).run('127.0.0.1')
    if (process.platform === 'win32') expect(r.raw.win?.profiles.map((p) => p.name).sort()).toEqual(['Domain', 'Private', 'Public'])
    else expect(r.raw.win).toBeUndefined()
    expect(r.findings.find((f) => f.id === 'ping')?.level).toBe('ok')
  }, 60_000) // about 14 s on GitHub's Windows runner (PowerShell starts twice)

  it('Remote has the check, wired to the main process (operator window only)', () => {
    expect(read('src/renderer/src/operator/StreamViews.tsx')).toContain('<FirewallCheck />\n          <ConnectionCheck />')
    const ipc = read('src/main/ipc.ts')
    expect(ipc).toMatch(/ipcMain\.handle\('network:check', async \(e, phone: unknown\) => \{\s*operatorOnly\(e\)/)
    expect(ipc).toMatch(/ipcMain\.handle\('network:fix', async \(e, id: unknown\) => \{\s*operatorOnly\(e\)\s*if \(id !== 'firewall' && id !== 'inboundRules' && id !== 'private'\)/)
    expect(read('src/preload/index.ts')).toContain("check: (phone?: string): Promise<NetCheckReport> => ipcRenderer.invoke('network:check', phone ?? null)")
  })
})
