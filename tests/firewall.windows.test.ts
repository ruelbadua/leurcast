import { describe, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { allowScript, Firewall, psQuote, runPowerShell } from '../src/main/firewall'
import { NetCheck } from '../src/main/netcheck'

/**
 * Round 86: the Windows Firewall scripts run for real on Windows (GitHub Actions' windows-latest runs `npm test`). Elsewhere these
 * tests are skipped. The program path is made up, so no real program's rules are touched, and every rule made here is removed.
 */
const win = process.platform === 'win32'
const admin = win && (() => { try { execFileSync('net', ['session'], { stdio: 'ignore' }); return true } catch { return false } })()
const FAKE = 'C:\\LeurCast CI test\\LeurCast.exe'
const removeAll = `Get-NetFirewallApplicationFilter | Where-Object { [Environment]::ExpandEnvironmentVariables([string]$_.Program) -ieq ${psQuote(FAKE)} } | Get-NetFirewallRule | Remove-NetFirewallRule`

describe.runIf(win)('Windows Firewall check on real Windows', () => {
  const fw = new Firewall({ exe: FAKE, port: () => 7123 })

  it('reads the rules, the network type and the profiles without an error', async () => {
    const r = await fw.check(true)
    expect(r.supported).toBe(true)
    expect(r.error).toBeUndefined()
    expect(['noRule', 'off', 'unknown']).toContain(r.status) // a program with no rules is never "ok" or "blocked"
  }, 180_000)

  it.runIf(admin)('a block rule is seen, and the allow script replaces it with one allow rule', async () => {
    try {
      const block = await runPowerShell(`New-NetFirewallRule -DisplayName 'LeurCast CI block' -Direction Inbound -Action Block -Program ${psQuote(FAKE)} -Protocol TCP -Profile Any | Out-Null`, {}, 60_000)
      expect(block.code).toBe(0)
      const before = await fw.check(true)
      if (before.status !== 'off' && before.status !== 'unknown') expect(before.status).toBe('blocked')
      const fix = await runPowerShell(allowScript(FAKE), {}, 120_000)
      expect(fix.code).toBe(0)
      const after = await fw.check(true)
      if (after.status !== 'off' && after.status !== 'unknown') expect(after.status).toBe('ok')
    } finally { await runPowerShell(removeAll, {}, 120_000) }
  }, 600_000)

  // Round 87: the connection check's Windows script on real Windows: it parses, finds the network and the profiles, pings for real.
  it('runs the connection check (profiles, networks, security programs, ping, address lookup) without an error', async () => {
    const nc = new NetCheck({ firewall: fw, server: () => ({ running: true, host: '0.0.0.0', port: 7123 }), address: () => null })
    const r = await nc.run('127.0.0.1')
    expect(r.raw.win).toBeDefined()
    expect(r.raw.win!.profiles.map((p) => p.name).sort()).toEqual(['Domain', 'Private', 'Public'])
    expect(r.raw.phone?.ping).toBe(true)
    expect(r.findings.length).toBeGreaterThan(0)
  }, 120_000)
})
