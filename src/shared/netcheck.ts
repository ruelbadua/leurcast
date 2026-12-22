import type { FirewallReport } from './firewall'
import { firewallMessage } from './firewall'

/**
 * Round 87: Remote › Check the connection. Why a phone cannot reach LeurCast on one computer while it can on another.
 *
 * The phone's "This site can't be reached" only says that nothing answered. On a computer where even a ping from the computer to
 * the phone gets no answer, the cause is not LeurCast's firewall rule: Windows Firewall lets outgoing pings and their answers through
 * by default. The traffic does not get between the two at all, and the usual reasons are, in order:
 * - the computer and the phone are on different networks (a cable into another network, a guest Wi-Fi, a second router);
 * - the Wi-Fi keeps its devices apart ("client isolation", "AP isolation", guest mode, some mesh systems);
 * - a VPN carries the traffic away (many VPNs block the local network unless "allow LAN access" is on);
 * - a security program with its own firewall (Norton, McAfee, Bitdefender, ESET, Kaspersky…) treats the Wi-Fi as public;
 * - the computer is managed by an organisation whose policy ignores rules added on the computer, or blocks outgoing traffic.
 * The check reads all of these on the computer itself and, when the operator types the phone's address, tests the way to the phone:
 * which adapter the computer would use, whether the phone answers a ping, and (on Windows) whether it answered the network's address
 * lookup (ARP), which tells "the Wi-Fi keeps them apart" from "something on this computer drops the answers".
 */

export interface NetAdapter { name: string; address: string; netmask: string; vpn: boolean }
export interface WinProfile { name: string; enabled: string; inbound: string; outbound: string; inboundRules: string; localRules: string }
export interface WinNet { alias: string; category: string; name: string }
/** Round 149: this computer's Wi-Fi connection as Windows reports it (netsh wlan show interfaces). */
export interface WifiInfo { ssid: string; band: string; channel: number | null; radio: string }

/**
 * Round 149: reads `netsh wlan show interfaces`. The words before the colons are in Windows' language, so only what does not
 * change is used: the SSID line (the same word in every language), a band value such as "5 GHz", a radio type such as "802.11ac",
 * and the channel (a line whose name is Channel, Kanal, Canal…). The band comes from the channel when Windows does not say it
 * (channels 1–14 are 2.4 GHz, 32–177 are 5 GHz). null when there is no Wi-Fi connection.
 */
export function parseWifi(text: string): WifiInfo | null {
  let ssid = ''; let band = ''; let channel: number | null = null; let radio = ''
  for (const line of String(text ?? '').split(/\r?\n/)) {
    const m = /^\s*([^:]+?)\s*:\s*(.*?)\s*$/.exec(line)
    if (!m) continue
    const [, k, v] = m
    if (/^ssid$/i.test(k) && !ssid) ssid = v
    else if (/^\d+(?:[.,]\d+)?\s*GHz$/i.test(v)) band = v.replace(',', '.').replace(/\s*GHz$/i, ' GHz')
    else if (/^802\.11\w+$/i.test(v)) radio = v
    else if (/^(channel|kanal|canal|canale|kanaal|kanava|csatorna|kana[łl]|канал|チャネル|채널|频道|通道|信道)$/i.test(k) && /^\d{1,3}$/.test(v)) channel = Number(v)
  }
  if (!ssid && !radio && channel === null) return null
  if (!band && channel !== null) band = channel >= 1 && channel <= 14 ? '2.4 GHz' : channel >= 32 && channel <= 177 ? '5 GHz' : ''
  return { ssid, band, channel, radio }
}
/** One line for the log and the check: “Name” on 5 GHz (channel 36, 802.11ac). */
export function wifiLine(w: WifiInfo): string {
  const extra = [w.channel !== null ? `channel ${w.channel}` : '', w.radio].filter(Boolean).join(', ')
  return `${w.ssid ? `“${w.ssid}”` : 'Wi-Fi'}${w.band ? ` on ${w.band}` : ''}${extra ? ` (${extra})` : ''}`
}

export interface NetCheckRaw {
  platform: string
  /** LeurCast's web server: running, and the address it listens on (0.0.0.0 = every adapter). */
  server: { running: boolean; host: string; port: number }
  /** True when LeurCast answered on its own network address (its listening socket works on that adapter). */
  selfTest: boolean | null
  adapters: NetAdapter[]
  firewall: FirewallReport | null
  /** Windows only: firewall profiles as they apply now (organisation policy included), connected networks, other security programs. */
  win?: { profiles: WinProfile[]; nets: WinNet[]; firewalls: string[]; neighbor?: string | null; wifi?: WifiInfo | null }
  phone?: { ip: string; route: string | null; ping: boolean }
}

export interface NetCheckReport { findings: Finding[]; raw: NetCheckRaw; checkedAt: number }

export type FixId = 'firewall' | 'inboundRules' | 'private'
export interface Finding { id: string; level: 'ok' | 'info' | 'warn' | 'bad'; text: string; fix?: FixId }

const VPN_DESC = /vpn|tap-windows|wintun|wireguard|openvpn|forti|anyconnect|cisco|globalprotect|pangp|zscaler|nordlynx|tailscale|zerotier|juniper|pulse secure|ivanti|sonicwall|check ?point|proton|expressvpn|surfshark|hamachi|radmin|cloudflare warp|netskope/i
export const looksLikeVpn = (nameOrDescription: string): boolean => VPN_DESC.test(nameOrDescription)

/** A dotted IPv4 address with every part 0–255, nothing else. */
export function validIPv4(s: string): boolean {
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(s)) return false
  return s.split('.').every((p) => Number(p) <= 255 && String(Number(p)) === p)
}
const toNum = (a: string): number => a.split('.').reduce((n, p) => n * 256 + Number(p), 0)
export function sameSubnet(a: string, b: string, netmask: string): boolean {
  if (!validIPv4(a) || !validIPv4(b) || !validIPv4(netmask)) return false
  const m = toNum(netmask)
  return (toNum(a) & m) >>> 0 === (toNum(b) & m) >>> 0
}
const prefixOf = (netmask: string): number => validIPv4(netmask) ? toNum(netmask).toString(2).replace(/0+$/, '').length : 0
const on = (v: string | undefined): boolean => /^true$/i.test(String(v ?? ''))
const off = (v: string | undefined): boolean => /^false$/i.test(String(v ?? ''))
const profileName = (category: string): string => (/^domain/i.test(category) ? 'Domain' : /^private/i.test(category) ? 'Private' : 'Public')

/** Everything the check found, worst first. */
export function netFindings(raw: NetCheckRaw): Finding[] {
  const f: Finding[] = []
  const win = raw.platform === 'win32'

  // 1. LeurCast itself.
  if (!raw.server.running) f.push({ id: 'server', level: 'bad', text: 'The phone remote is not running. Turn on Phone and tablet remote above.' })
  else if (raw.server.host !== '0.0.0.0') f.push({ id: 'server', level: 'bad', text: `LeurCast listens only on ${raw.server.host}, so other devices cannot reach it.` })
  else f.push({ id: 'server', level: 'ok', text: `LeurCast listens on every network adapter, port ${raw.server.port}.` })
  if (raw.selfTest === false) f.push({ id: 'self', level: 'bad', text: 'LeurCast did not answer on its own network address. Restart LeurCast; if it stays, another program (a proxy or security program) is taking the connections.' })

  // 2. This computer's networks.
  const lan = raw.adapters.filter((a) => !a.vpn)
  const vpns = raw.adapters.filter((a) => a.vpn)
  if (raw.adapters.length === 0) f.push({ id: 'nonet', level: 'bad', text: 'This computer is not on any network.' })
  else f.push({ id: 'nets', level: 'info', text: `This computer: ${lan.map((a) => `${a.address}/${prefixOf(a.netmask)} (${a.name})`).join(', ') || 'only VPN adapters'}. The phone’s address (in its Wi-Fi details) must start the same way.` })
  if (vpns.length > 0) f.push({ id: 'vpn', level: 'warn', text: `A VPN is connected (${vpns.map((a) => a.name).join(', ')}). Many VPNs stop the computer from talking to other devices on the Wi-Fi. Turn on its “allow local network (LAN) access” option, or disconnect it during the service.` })

  // 3. Windows: the firewall as it applies now.
  if (win && raw.win) {
    const used = new Set(raw.win.nets.map((n) => profileName(n.category)))
    const active = raw.win.profiles.filter((p) => used.has(profileName(p.name)) && on(p.enabled))
    const managed = active.filter((p) => off(p.localRules))
    if (managed.length > 0) f.push({ id: 'managed', level: 'bad', text: `This computer’s firewall is managed by an organisation policy that ignores rules added on the computer (${managed.map((p) => p.name).join(', ')} networks), so LeurCast’s rule has no effect. Ask whoever manages this computer to allow inbound TCP for LeurCast.exe from the local network.` })
    const shields = active.filter((p) => off(p.inboundRules))
    if (shields.length > 0) f.push({ id: 'inboundRules', level: 'bad', fix: 'inboundRules', text: `“Block all incoming connections, including those in the list of allowed apps” is on for ${shields.map((p) => p.name.toLowerCase()).join(' and ')} networks, so Windows ignores every allowed app, LeurCast included. The button turns that one switch off again (the firewall stays on).` })
    const outBlock = active.filter((p) => /^block$/i.test(p.outbound))
    if (outBlock.length > 0) f.push({ id: 'outbound', level: 'warn', text: 'A policy blocks outgoing traffic by default on this computer, which also stops pings and answers to phones unless the policy allows LeurCast. Ask whoever manages this computer.' })
    const others = raw.win.firewalls.filter((n) => !/windows (defender|firewall)|microsoft defender/i.test(n))
    if (others.length > 0) f.push({ id: 'thirdParty', level: 'warn', text: `${others.join(', ')} has its own firewall here, and Windows’ rules do not apply to it. In ${others[0]}, mark this Wi-Fi as a trusted (home/work, not public) network and allow LeurCast.exe.` })
    const pub = raw.win.nets.filter((n) => profileName(n.category) === 'Public')
    if (pub.length > 0) f.push({ id: 'public', level: 'info', fix: 'private', text: `Windows calls ${pub.map((n) => `“${n.name || n.alias}”`).join(', ')} a public network. LeurCast’s rule covers public networks too; marking it private (only for the church’s own Wi-Fi) also lets other devices ping this computer.` })
  }
  if (raw.firewall?.supported) {
    const bad = raw.firewall.status === 'blocked' || raw.firewall.status === 'noRule'
    f.push({ id: 'firewall', level: bad ? 'bad' : raw.firewall.status === 'unknown' ? 'warn' : 'ok', text: firewallMessage(raw.firewall), ...(bad ? { fix: 'firewall' as const } : {}) })
  }

  // Round 149: the Wi-Fi band. LeurCast uses nothing that depends on it (plain TCP to an IPv4 address, the same on 2.4 and 5 GHz),
  // but routers often give their 5 GHz Wi-Fi its own name and settings: client/AP isolation, guest mode, another address range.
  const wifi = raw.win?.wifi
  if (wifi) f.push({ id: 'wifi', level: 'info', text: `This computer’s Wi-Fi: ${wifiLine(wifi)}. Phones on 2.4 GHz and 5 GHz work the same with LeurCast; what matters is that the router lets the phone and this computer talk to each other.` })

  // 4. The way to the phone.
  const p = raw.phone
  if (p) {
    const net = raw.adapters.find((a) => sameSubnet(a.address, p.ip, a.netmask))
    const via = raw.adapters.find((a) => a.address === p.route)
    if (!net && !p.ping) {
      f.push({ id: 'otherNet', level: 'bad', text: `The phone (${p.ip}) is not on the same network as this computer${lan[0] ? ` (${lan[0].address}/${prefixOf(lan[0].netmask)} on ${lan[0].name})` : ''}. Connect both to the same Wi-Fi name; a guest Wi-Fi, a second router or a cable into another network is a different network. Some routers also give their 5 GHz Wi-Fi (or an “IoT”/“smart home” Wi-Fi) its own address range: in the router, turn that off or let that network reach the main one.` })
    } else if (net && via && via.address !== net.address) {
      f.push({ id: 'vpnRoute', level: 'bad', text: `Traffic to the phone goes out through ${via.name}, not ${net.name}: a VPN or another adapter takes it away. Allow local network access in the VPN or disconnect it.` })
    } else if (p.ping) {
      f.push({ id: 'ping', level: 'ok', text: `The phone (${p.ip}) answers this computer, so the network between them works. If the phone still cannot open LeurCast, the cause is on this computer: see the firewall lines above.` })
    } else {
      const n = String(raw.win?.neighbor ?? '')
      if (/^(reachable|stale|delay|probe|permanent)$/i.test(n)) {
        f.push({ id: 'dropped', level: 'bad', text: `The phone (${p.ip}) is on the Wi-Fi (it answered the network’s address lookup), but this computer gets no answer to its pings: something on this computer drops the traffic — a security program’s firewall, a VPN, or an organisation policy (see above).` })
      } else {
        f.push({ id: 'isolated', level: 'bad', text: `The phone (${p.ip}) does not answer this computer at all. Either the Wi-Fi keeps its devices apart (guest network, “client/AP isolation”, “private Wi-Fi”), this computer is on another part of the network (a different Wi-Fi name, band or cable than the computer that works), or the phone is asleep. Wake the phone, check its address, and connect this computer to the same Wi-Fi as the computer that works; if it already is, turn off client isolation in the Wi-Fi router. Many routers have that setting once per band (2.4 GHz and 5 GHz) and per Wi-Fi name, so a 5 GHz Wi-Fi can keep devices apart while the 2.4 GHz one does not (look for “AP isolation”, “client isolation”, “wireless isolation”, “allow guests to see each other”).` })
      }
    }
  }
  const order = { bad: 0, warn: 1, info: 2, ok: 3 }
  return f.map((x, i) => ({ x, i })).sort((a, b) => order[a.x.level] - order[b.x.level] || a.i - b.i).map((v) => v.x)
}

/**
 * True when the check found, on this computer alone, something that keeps every phone out (the corner card on the operator window
 * shows then). Warnings (a VPN, another security program) and the way to one phone are left to Remote, where the operator asks.
 */
export const HOST_BLOCKERS = ['server', 'self', 'managed', 'inboundRules', 'firewall']
export function phonesBlockedHere(r: NetCheckReport | null | undefined): boolean {
  return !!r && r.raw.server.running && r.findings.some((f) => f.level === 'bad' && HOST_BLOCKERS.includes(f.id))
}
