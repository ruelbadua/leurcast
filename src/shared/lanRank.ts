/**
 * Round 85: which of this computer's addresses a phone on the same Wi-Fi can reach, best first.
 *
 * A church computer often has more network adapters than the Wi-Fi or Ethernet one: Hyper-V and WSL ("vEthernet"), VirtualBox,
 * VMware, Docker, VPNs (Tailscale, ZeroTier, Hamachi, Radmin, WireGuard, OpenVPN), Bluetooth. Windows lists them in no useful
 * order, and the phone remote used to put the first one in its QR code, so on some computers the code pointed at a virtual
 * adapter no phone can reach. The address the computer itself uses for its default route (its way to the router) comes first,
 * then ordinary private-network adapters, and virtual or VPN adapters last, marked so the operator knows not to use them.
 */

export interface IfaceAddress { address: string; family: string | number; internal: boolean }
export type Ifaces = Record<string, IfaceAddress[] | undefined>

export interface LanAddress {
  address: string
  /** The adapter's name as the computer calls it ("Wi-Fi", "Ethernet 2", "vEthernet (WSL)"). */
  adapter: string
  /** A virtual machine, container, VPN or Bluetooth adapter: phones on the Wi-Fi normally cannot reach it. */
  virtual: boolean
  /** The adapter this computer uses to reach its router. */
  route: boolean
}

const VIRTUAL_NAME = /vethernet|hyper-?v|\bwsl\b|virtualbox|vbox|vmware|vmnet|docker|^br-|^veth|^virbr|loopback|npcap|tailscale|zerotier|hamachi|radmin|wireguard|openvpn|nordlynx|proton|\bvpn\b|^tap|^tun|^utun|^wg\d|bluetooth|isatap|teredo|default switch|\bvirtual\b|^awdl|^llw|^anpi|^bridge\d/i
const REAL_NAME = /wi-?fi|wlan|wireless|ethernet|^eth\d|^en\d|^enp|^eno|^wlp|local area connection|lan\b/i

/** True for the address ranges home and church networks hand out (RFC 1918). */
export function privateIPv4(a: string): boolean {
  const p = a.split('.').map(Number)
  if (p.length !== 4 || p.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false
  return p[0] === 10 || (p[0] === 192 && p[1] === 168) || (p[0] === 172 && p[1] >= 16 && p[1] <= 31)
}

/** Ranges VPNs use that look like ordinary addresses: CGNAT (Tailscale), Hamachi (25.x) and Radmin (26.x). */
function vpnRange(a: string): boolean {
  const p = a.split('.').map(Number)
  return (p[0] === 100 && p[1] >= 64 && p[1] <= 127) || p[0] === 25 || p[0] === 26
}

const isV4 = (i: IfaceAddress): boolean => i.family === 'IPv4' || i.family === 4

/**
 * This computer's IPv4 addresses that another device could reach, best first. `routeAddress` is the address the computer uses for
 * its default route (see lanRoute.ts in the main process), or null when it is not known.
 */
export function rankLanAddresses(ifaces: Ifaces, routeAddress?: string | null): LanAddress[] {
  const seen = new Set<string>()
  const out: (LanAddress & { score: number; n: number })[] = []
  let n = 0
  for (const [adapter, list] of Object.entries(ifaces)) {
    for (const i of list ?? []) {
      if (!isV4(i) || i.internal || i.address.startsWith('169.254.') || i.address.startsWith('127.') || seen.has(i.address)) continue
      seen.add(i.address)
      const virtual = VIRTUAL_NAME.test(adapter) || vpnRange(i.address)
      const route = !!routeAddress && i.address === routeAddress
      // The default route wins unless it is a VPN (a VPN that carries all traffic is the route, yet phones are not on it).
      const score = (virtual ? 0 : 100) + (route ? 50 : 0) + (privateIPv4(i.address) ? 20 : 0) + (REAL_NAME.test(adapter) ? 10 : 0)
      out.push({ address: i.address, adapter, virtual, route, score, n: n++ })
    }
  }
  return out.sort((a, b) => b.score - a.score || a.n - b.n).map(({ address, adapter, virtual, route }) => ({ address, adapter, virtual, route }))
}
