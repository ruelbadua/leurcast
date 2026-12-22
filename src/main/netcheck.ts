import { execFile } from 'node:child_process'
import http from 'node:http'
import os from 'node:os'
export type { NetCheckReport } from '@shared/netcheck'
import { elevateScript, psQuote, runPowerShell, type Firewall, type Run } from './firewall'
import { routeAddress } from './lanRoute'
import { looksLikeVpn, netFindings, parseWifi, validIPv4, type FixId, type NetAdapter, type NetCheckRaw, type NetCheckReport, type WinNet, type WinProfile } from '@shared/netcheck'

/**
 * Round 87: Remote › Check the connection (see shared/netcheck.ts for what it looks for and why). Everything is read on this
 * computer; the phone's address, when given, is only pinged. Values reach PowerShell through environment variables or quoted
 * literals and the ping command gets the address as one argument, after it was checked to be a plain IPv4 address.
 */

export const WIN_SCRIPT = [
  `$ErrorActionPreference = 'SilentlyContinue'`,
  `$profiles = @(Get-NetFirewallProfile -PolicyStore ActiveStore | ForEach-Object { [pscustomobject]@{ name = [string]$_.Name; enabled = [string]$_.Enabled; inbound = [string]$_.DefaultInboundAction; outbound = [string]$_.DefaultOutboundAction; inboundRules = [string]$_.AllowInboundRules; localRules = [string]$_.AllowLocalFirewallRules } })`,
  `$nets = @(Get-NetConnectionProfile | ForEach-Object { [pscustomobject]@{ alias = [string]$_.InterfaceAlias; category = [string]$_.NetworkCategory; name = [string]$_.Name } })`,
  `$fws = @(Get-CimInstance -Namespace root/SecurityCenter2 -ClassName FirewallProduct | ForEach-Object { [string]$_.displayName })`,
  `$ads = @(Get-NetAdapter | Where-Object { [string]$_.Status -eq 'Up' } | ForEach-Object { [pscustomobject]@{ alias = [string]$_.Name; desc = [string]$_.InterfaceDescription } })`,
  // Round 149: the Wi-Fi connection (band, channel); a plain text report, read by parseWifi.
  `$wl = ''; try { $wl = (netsh wlan show interfaces) -join "\`n" } catch { }`,
  `$nb = $null; if ($env:LEURCAST_PHONE) { $n = Get-NetNeighbor -IPAddress $env:LEURCAST_PHONE | Select-Object -First 1; if ($n) { $nb = [string]$n.State } }`,
  `ConvertTo-Json -Compress -Depth 4 -InputObject ([pscustomobject]@{ profiles = $profiles; nets = $nets; firewalls = $fws; adapters = $ads; neighbor = $nb; wlan = [string]$wl })`
].join('\n')

interface WinRaw { wlan?: string; profiles?: WinProfile[] | WinProfile; nets?: WinNet[] | WinNet; firewalls?: string[] | string; adapters?: { alias: string; desc: string }[] | { alias: string; desc: string }; neighbor?: string | null }
const list = <T,>(v: T | T[] | null | undefined): T[] => (v == null ? [] : Array.isArray(v) ? v : [v])

/** Pings once or twice; true only when an answer came back ("TTL=" is in every answer line, in every Windows language). */
export type Ping = (ip: string) => Promise<boolean>
export const systemPing: Ping = (ip) => new Promise((resolve) => {
  if (!validIPv4(ip)) { resolve(false); return }
  const win = process.platform === 'win32'
  execFile(win ? 'ping' : 'ping', win ? ['-n', '2', '-w', '1000', ip] : ['-c', '2', '-W', '1', ip], { windowsHide: true, timeout: 8000 },
    (_e, out) => resolve(pingAnswered(String(out ?? ''))))
})
/**
 * True when ping's output has an answer from the phone. Windows' ping ends with code 0 even for "Destination host unreachable"
 * (an answer from this computer itself), so the exit code says nothing; only real answers carry "TTL=" (every language).
 */
export const pingAnswered = (out: string): boolean => /\bttl[=:]\s*\d+/i.test(out)

/** Asks LeurCast's own server on its network address: any HTTP answer means it listens there. */
export function selfTest(address: string, port: number, timeoutMs = 2000): Promise<boolean> {
  return new Promise((resolve) => {
    const req = http.get({ host: address, port, path: '/', timeout: timeoutMs }, (res) => { res.resume(); resolve(true) })
    req.on('timeout', () => { req.destroy(); resolve(false) })
    req.on('error', () => resolve(false))
  })
}

export interface NetCheckDeps {
  firewall: Firewall
  server(): { running: boolean; host: string; port: number }
  /** The address the remote's QR code uses first. */
  address(): string | null
  platform?: NodeJS.Platform
  interfaces?(): ReturnType<typeof os.networkInterfaces>
  run?: Run
  ping?: Ping
  route?(target: string): Promise<string | null>
  self?(address: string, port: number): Promise<boolean>
}


export class NetCheck {
  constructor(private d: NetCheckDeps) {}
  private get platform(): NodeJS.Platform { return this.d.platform ?? process.platform }

  async run(phoneIp?: string | null): Promise<NetCheckReport> {
    const ip = phoneIp && validIPv4(phoneIp.trim()) ? phoneIp.trim() : null
    if (phoneIp && phoneIp.trim() && !ip) throw new Error('Type the phone’s address as four numbers with dots, such as 192.168.1.23 (on the phone: Wi-Fi › this network › IP address).')
    const server = this.d.server()
    const addr = this.d.address()
    const ifaces = (this.d.interfaces ?? os.networkInterfaces)()
    // The ping goes first, so Windows' address table (ARP) has the phone's answer, or its absence, when the script reads it.
    const [ping, route, self, firewall] = await Promise.all([
      ip ? (this.d.ping ?? systemPing)(ip) : Promise.resolve(false),
      ip ? (this.d.route ?? ((t) => routeAddress(1000, t)))(ip) : Promise.resolve(null),
      server.running && addr ? (this.d.self ?? selfTest)(addr, server.port) : Promise.resolve(null),
      this.d.firewall.check(true)
    ])
    let win: NetCheckRaw['win']
    let descs: { alias: string; desc: string }[] = []
    if (this.platform === 'win32') {
      const r = await (this.d.run ?? runPowerShell)(WIN_SCRIPT, ip ? { LEURCAST_PHONE: ip } : {}, 30_000)
      try {
        const w = JSON.parse(r.out.trim()) as WinRaw
        descs = list(w.adapters)
        win = { profiles: list(w.profiles), nets: list(w.nets), firewalls: list(w.firewalls).map(String), neighbor: w.neighbor ?? null, wifi: parseWifi(String(w.wlan ?? '')) }
      } catch { win = undefined }
    }
    const adapters: NetAdapter[] = []
    for (const [name, rows] of Object.entries(ifaces)) {
      for (const a of rows ?? []) {
        if (a.internal || !(a.family === 'IPv4' || (a.family as unknown) === 4) || a.address.startsWith('169.254.')) continue
        const desc = descs.find((d) => d.alias === name)?.desc ?? ''
        adapters.push({ name, address: a.address, netmask: a.netmask, vpn: looksLikeVpn(name) || looksLikeVpn(desc) })
      }
    }
    const raw: NetCheckRaw = { platform: this.platform, server, selfTest: self, adapters, firewall, ...(win ? { win } : {}), ...(ip ? { phone: { ip, route, ping } } : {}) }
    return { findings: netFindings(raw), raw, checkedAt: Date.now() }
  }

  /** The fixes the check offers besides the firewall rule. Windows asks for an administrator's permission each time. */
  async fix(id: FixId, report: NetCheckRaw | null): Promise<void> {
    if (this.platform !== 'win32') throw new Error('Only Windows needs this.')
    let script: string
    if (id === 'inboundRules') {
      const names = (report?.win?.profiles ?? []).filter((p) => /^false$/i.test(p.inboundRules)).map((p) => p.name).filter((n) => /^(Domain|Private|Public)$/.test(n))
      if (names.length === 0) return
      script = `try { Set-NetFirewallProfile -Profile ${names.map(psQuote).join(',')} -AllowInboundRules True -ErrorAction Stop; exit 0 } catch { exit 1 }`
    } else if (id === 'private') {
      const aliases = (report?.win?.nets ?? []).filter((n) => /^public$/i.test(n.category)).map((n) => n.alias).filter(Boolean)
      if (aliases.length === 0) return
      script = `try { foreach ($a in @(${aliases.map(psQuote).join(',')})) { Set-NetConnectionProfile -InterfaceAlias $a -NetworkCategory Private -ErrorAction Stop }; exit 0 } catch { exit 1 }`
    } else { await this.d.firewall.allow(); return }
    const r = await (this.d.run ?? runPowerShell)(elevateScript(), { LEURCAST_FIX: Buffer.from(script, 'utf16le').toString('base64') }, 120_000)
    if (r.code === 5) throw new Error('Windows did not get permission (the administrator question was declined). Nothing was changed.')
    if (r.code !== 0) throw new Error('Windows did not allow the change; an organisation policy may control this setting. Ask whoever manages this computer.')
  }
}
