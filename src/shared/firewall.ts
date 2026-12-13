/**
 * Round 85: does Windows Firewall let phones reach LeurCast?
 *
 * The first time LeurCast listens on the network, Windows asks whether to allow it, and its dialog ticks "Private networks" only.
 * On another computer the Wi-Fi is often marked "Public" (Windows' choice for a network it has not seen before), and if the box
 * was left as it was, or the dialog was closed with Cancel, Windows keeps a rule that BLOCKS LeurCast on that kind of network. A
 * block rule wins over any allow rule, and Windows never asks again, so the phone remote just does not answer, with nothing on
 * the screen to say why. LeurCast now reads its own firewall rules and, with one click (and Windows' administrator prompt),
 * replaces them with one rule that lets phones in on every network type.
 */

/** One inbound firewall rule for LeurCast's own program, as Windows reports it. */
export interface FirewallRule { action: string; profile: string; protocol?: string; port?: string }
/** What the check reads from Windows: LeurCast's rules, the type of each connected network, and the firewall profiles that are on. */
export interface FirewallRaw { rules: FirewallRule[]; nets: string[]; on: string[] }

export type FirewallStatus = 'ok' | 'blocked' | 'noRule' | 'off' | 'unknown'
export interface FirewallReport {
  /** False away from Windows (nothing to check). */
  supported: boolean
  status: FirewallStatus
  /** The network types in use now that phones cannot get through on ("Public", "Private", "Domain"). */
  closed: string[]
  /** The network types in use now. */
  networks: string[]
  /** Set when the check itself could not run. */
  error?: string
  checkedAt: number
}

/** Windows' NetworkCategory names the domain type "DomainAuthenticated"; firewall profiles call it "Domain". */
const profileOf = (category: string): string => (/^domain/i.test(category) ? 'Domain' : /^private/i.test(category) ? 'Private' : /^public/i.test(category) ? 'Public' : category)

/** PowerShell's ConvertTo-Json turns a list of one into the thing itself, and an empty list into nothing. */
export function asList<T>(v: T | T[] | null | undefined): T[] { return v == null ? [] : Array.isArray(v) ? v : [v] }

function covers(rule: FirewallRule, profile: string, port: number): boolean {
  const profiles = String(rule.profile ?? '').split(/\s*,\s*/).map((p) => p.toLowerCase())
  if (!profiles.includes('any') && !profiles.includes(profile.toLowerCase())) return false
  const proto = String(rule.protocol ?? 'Any').toLowerCase()
  if (proto !== 'any' && proto !== 'tcp' && proto !== '6') return false
  const ports = String(rule.port ?? 'Any')
  if (ports.toLowerCase() === 'any' || ports === '') return true
  return ports.split(/\s*,\s*/).some((p) => { const [a, b] = p.split('-').map(Number); return b === undefined ? a === port : port >= a && port <= b })
}

/**
 * The verdict for the networks in use now: blocked when a block rule covers one of them (it wins over everything), noRule when no
 * rule lets LeurCast in on one of them (Windows then blocks it without asking again), ok when every one is covered by an allow
 * rule, off when the firewall is off for all of them.
 */
export function firewallVerdict(raw: FirewallRaw, port: number): Pick<FirewallReport, 'status' | 'closed' | 'networks'> {
  const networks = [...new Set(asList(raw.nets).map(profileOf))]
  if (networks.length === 0) return { status: 'unknown', closed: [], networks }
  const on = new Set(asList(raw.on).map((p) => profileOf(String(p))))
  const guarded = networks.filter((n) => on.has(n))
  if (guarded.length === 0) return { status: 'off', closed: [], networks }
  const rules = asList(raw.rules)
  const blocked = guarded.filter((n) => rules.some((r) => /block/i.test(r.action) && covers(r, n, port)))
  if (blocked.length > 0) return { status: 'blocked', closed: blocked, networks }
  const open = guarded.filter((n) => rules.some((r) => /allow/i.test(r.action) && covers(r, n, port)))
  const closed = guarded.filter((n) => !open.includes(n))
  return closed.length > 0 ? { status: 'noRule', closed, networks } : { status: 'ok', closed: [], networks }
}

/** One plain sentence for the operator. */
export function firewallMessage(r: FirewallReport): string {
  const kinds = r.closed.map((c) => c.toLowerCase()).join(' and ')
  switch (r.status) {
    case 'ok': return 'Windows Firewall lets phones reach LeurCast on this network.'
    case 'off': return 'Windows Firewall is off for this network, so it does not stop phones.'
    case 'blocked': return `Windows Firewall blocks LeurCast on ${kinds} networks (this Wi-Fi is one), so phones cannot connect. This usually happens when the question Windows asked the first time was closed or answered for private networks only.`
    case 'noRule': return `Windows Firewall has not been told to let LeurCast in on ${kinds} networks (this Wi-Fi is one), so phones cannot connect.`
    default: return r.error ? `The Windows Firewall check did not work (${r.error}).` : 'This computer does not seem to be on a network right now.'
  }
}

/**
 * Round 86: true when phones cannot get through on the network in use now, so LeurCast says so by itself (a card on the operator
 * window) instead of waiting for someone to open Remote. A check that could not run says nothing.
 */
export const firewallBlocksPhones = (r: FirewallReport | null | undefined): boolean => !!r && r.supported && (r.status === 'blocked' || r.status === 'noRule')
