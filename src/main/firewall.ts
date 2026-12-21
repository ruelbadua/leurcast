import { execFile } from 'node:child_process'
import { join } from 'node:path'
import { firewallVerdict, type FirewallRaw, type FirewallReport } from '@shared/firewall'

/**
 * Round 85: Windows Firewall rules for LeurCast's own program (see shared/firewall.ts for why phones could not connect on another
 * computer). Both scripts use Windows PowerShell's firewall commands, whose answers do not depend on the language Windows is in,
 * and receive the program's path in an environment variable or as an encoded script, so no path is ever pasted into a command line.
 */

const powershell = (): string => join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
const encode = (script: string): string => Buffer.from(script, 'utf16le').toString('base64')
/** A PowerShell single-quoted string: nothing inside it is expanded; a quote is written twice. */
export const psQuote = (s: string): string => `'${s.replace(/'/g, "''")}'`

/** The rules that belong to this program, wherever Windows wrote its path with %variables% or in other letter case. */
const MINE = `Get-NetFirewallApplicationFilter | Where-Object { [Environment]::ExpandEnvironmentVariables([string]$_.Program) -ieq $p } | Get-NetFirewallRule`

export const CHECK_SCRIPT = [
  `$ErrorActionPreference = 'SilentlyContinue'`,
  `$p = $env:LEURCAST_EXE`,
  `$rules = @(${MINE} | Where-Object { [string]$_.Enabled -eq 'True' -and [string]$_.Direction -eq 'Inbound' } | ForEach-Object { $f = $_ | Get-NetFirewallPortFilter; [pscustomobject]@{ action = [string]$_.Action; profile = [string]$_.Profile; protocol = [string]$f.Protocol; port = [string]($f.LocalPort -join ',') } })`,
  `$nets = @(Get-NetConnectionProfile | ForEach-Object { [string]$_.NetworkCategory })`,
  `$on = @(Get-NetFirewallProfile | Where-Object { [string]$_.Enabled -eq 'True' } | ForEach-Object { [string]$_.Name })`,
  `ConvertTo-Json -Compress -Depth 4 -InputObject ([pscustomobject]@{ rules = $rules; nets = $nets; on = $on })`
].join('\n')

/** Round 87: where phones can be: the local subnet and the private ranges (RFC 1918, link-local, CGNAT, IPv6 unique/link-local). */
export const LAN_REMOTE = ['LocalSubnet', '10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16', '169.254.0.0/16', '100.64.0.0/10', 'fc00::/7', 'fe80::/10']

/** Run as administrator: LeurCast's old inbound rules go (a block rule would win over the new one), then one allow rule for TCP. */
export function allowScript(exe: string): string {
  return [
    `$ErrorActionPreference = 'Stop'`,
    `try {`,
    `  $p = ${psQuote(exe)}`,
    `  ${MINE} | Where-Object { [string]$_.Direction -eq 'Inbound' } | Remove-NetFirewallRule`,
    `  Get-NetFirewallRule -DisplayName 'LeurCast (ping)' -ErrorAction SilentlyContinue | Remove-NetFirewallRule`,
    // Round 99: the ping rule CueDeck (this app's earlier name) made
    `  Get-NetFirewallRule -DisplayName 'CueDeck (ping)' -ErrorAction SilentlyContinue | Remove-NetFirewallRule`,
    `  $d = 'Phone remote, stage tablets and OBS pages from LeurCast'`,
    // Round 87: only devices on the local and private networks (every phone on a church Wi-Fi), never the internet.
    `  try { New-NetFirewallRule -DisplayName 'LeurCast' -Description $d -Direction Inbound -Action Allow -Program $p -Protocol TCP -Profile Any -RemoteAddress ${LAN_REMOTE.map(psQuote).join(',')} -ErrorAction Stop | Out-Null }`,
    `  catch { New-NetFirewallRule -DisplayName 'LeurCast' -Description $d -Direction Inbound -Action Allow -Program $p -Protocol TCP -Profile Any | Out-Null }`,
    // Round 87: answer pings from the same network, so "can the phone reach this computer" can be tested from the phone.
    `  try { New-NetFirewallRule -DisplayName 'LeurCast (ping)' -Description 'Answer pings from the same network (LeurCast connection test)' -Direction Inbound -Action Allow -Protocol ICMPv4 -IcmpType 8 -Profile Any -RemoteAddress LocalSubnet -ErrorAction Stop | Out-Null } catch { }`,
    `  exit 0`,
    `} catch { exit 1 }`
  ].join('\n')
}

/** Starts the allow script with Windows' administrator prompt; exit code 5 when the prompt was declined. */
export function elevateScript(): string {
  return `try { $x = Start-Process -FilePath ${psQuote(powershell())} -Verb RunAs -WindowStyle Hidden -Wait -PassThru -ArgumentList '-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-EncodedCommand',$env:LEURCAST_FIX; exit $x.ExitCode } catch { exit 5 }`
}

export type Run = (script: string, env: Record<string, string>, timeoutMs: number) => Promise<{ code: number; out: string }>
export const runPowerShell: Run = (script, env, timeoutMs) => new Promise((resolve) => {
  execFile(powershell(), ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encode(script)],
    { windowsHide: true, timeout: timeoutMs, maxBuffer: 1 << 20, env: { ...process.env, ...env } },
    (err, stdout) => resolve({ code: err ? (typeof err.code === 'number' ? err.code : 1) : 0, out: String(stdout ?? '') }))
})

export class Firewall {
  private last: FirewallReport | null = null
  private running: Promise<FirewallReport> | null = null

  constructor(private o: { exe: string; port: () => number; platform?: NodeJS.Platform; run?: Run; now?: () => number } = { exe: process.execPath, port: () => 0 }) {}

  private get supported(): boolean { return (this.o.platform ?? process.platform) === 'win32' }
  private now(): number { return (this.o.now ?? Date.now)() }

  /** The last answer when it is under a minute old; otherwise asks Windows (a few seconds). One check runs at a time. */
  check(fresh = false): Promise<FirewallReport> {
    if (!this.supported) return Promise.resolve({ supported: false, status: 'ok', closed: [], networks: [], checkedAt: this.now() })
    if (!fresh && this.last && this.now() - this.last.checkedAt < 60_000) return Promise.resolve(this.last)
    this.running ??= (async () => {
      const r = await (this.o.run ?? runPowerShell)(CHECK_SCRIPT, { LEURCAST_EXE: this.o.exe }, 30_000)
      let report: FirewallReport
      try {
        const raw = JSON.parse(r.out.trim()) as FirewallRaw
        report = { supported: true, ...firewallVerdict(raw, this.o.port()), checkedAt: this.now() }
      } catch {
        report = { supported: true, status: 'unknown', closed: [], networks: [], error: r.code === 0 ? 'Windows gave no answer' : `PowerShell ended with code ${r.code}`, checkedAt: this.now() }
      }
      this.last = report
      return report
    })().finally(() => { this.running = null })
    return this.running
  }

  /**
   * Lets phones in: Windows shows its administrator prompt, then LeurCast's rules are replaced by one allow rule. Returns the fresh
   * check, or throws with a sentence for the operator.
   */
  async allow(): Promise<FirewallReport> {
    if (!this.supported) throw new Error('Only Windows has this firewall.')
    const r = await (this.o.run ?? runPowerShell)(elevateScript(), { LEURCAST_FIX: encode(allowScript(this.o.exe)) }, 120_000)
    if (r.code === 5) throw new Error('Windows did not get permission (the administrator question was declined). Nothing was changed.')
    if (r.code !== 0) throw new Error('Windows could not change the firewall. Ask whoever looks after this computer to allow LeurCast in Windows Security › Firewall › Allow an app through firewall, for private and public networks.')
    return this.check(true)
  }
}
