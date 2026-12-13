/**
 * Round 53: `LeurCast --smoke-test=<file.json>` checks, on the computer it runs on, the parts that depend on the operating system
 * and on how the app was packaged: the key store (DPAPI on Windows, Keychain on macOS, the keyring on Linux), the library
 * database, the licence key and machine id, and the built-in designs. It writes a report and quits, without opening a window or
 * touching the user's library. Release builds run it on Windows in CI. This file is the pure part (the verdict), so it can be tested.
 */

export interface SmokeCheck { name: string; ok: boolean; detail: string; required: boolean }
export interface SmokeReport {
  ok: boolean
  app: { version: string; packaged: boolean; platform: string; arch: string; electron: string; node: string; sqlite: string }
  checks: SmokeCheck[]
}

/** The run passes when every required check passed. Optional ones (a key store a headless test machine lacks) are reported only. */
export function smokeVerdict(app: SmokeReport['app'], checks: SmokeCheck[]): SmokeReport {
  return { ok: checks.length > 0 && checks.every((c) => c.ok || !c.required), app, checks }
}

/** Where the report may be written: a .json file named on the command line, nothing else. */
export function smokeTarget(argv: readonly string[]): string | null {
  const a = argv.find((x) => x.startsWith('--smoke-test='))
  if (!a) return null
  const file = a.slice('--smoke-test='.length).replace(/^"(.*)"$/, '$1')
  return /\.json$/i.test(file) && !/[\u0000-\u001f]/.test(file) ? file : null
}

/** One line per check for the console (CI logs). */
export function smokeText(r: SmokeReport): string {
  const head = `LeurCast ${r.app.version} smoke test on ${r.app.platform}/${r.app.arch} (Electron ${r.app.electron}, SQLite ${r.app.sqlite}${r.app.packaged ? ', packaged' : ''}): ${r.ok ? 'PASS' : 'FAIL'}`
  return [head, ...r.checks.map((c) => `  ${c.ok ? 'ok  ' : c.required ? 'FAIL' : 'warn'} ${c.name}: ${c.detail}`)].join('\n')
}

/**
 * Round 54: `--profile-dir=<absolute folder>` runs LeurCast with a separate library and settings (automated tests in CI, a
 * training copy next to the real one). Only an absolute path without control characters is used.
 */
export function profileTarget(argv: readonly string[]): string | null {
  const a = argv.find((x) => x.startsWith('--profile-dir='))
  if (!a) return null
  const dir = a.slice('--profile-dir='.length).replace(/^"(.*)"$/, '$1')
  if (/[\u0000-\u001f]/.test(dir) || dir.length > 400) return null
  return /^(\/|[A-Za-z]:[\\/]|\\\\)/.test(dir) ? dir : null
}
