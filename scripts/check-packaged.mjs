/**
 * Round 53: checks a packaged LeurCast the way a church's computer would run it. Used by the Windows workflows after the
 * installer is built; the parts that do not need Windows also run on Linux and macOS.
 *
 *   node scripts/check-packaged.mjs [--dist dist] [--signed] [--out reports]
 *
 * 1. The unpacked app is sealed (scripts/verify-package.mjs) and passes its smoke test (`--smoke-test`, see
 *    src/shared/smokeTest.ts): the key store (DPAPI on Windows), the library database, the licence key and machine id, the
 *    built-in designs, and the app archive.
 * 2. Windows only: the installer installs silently for the current user, the installed copy passes the same smoke test, and the
 *    uninstaller removes it.
 * 3. Windows only: a copy whose app.asar was changed by one byte refuses to start (ASAR integrity is enforced on Windows and
 *    macOS).
 * 4. With --signed (Windows only): the installer, LeurCast.exe and the uninstaller carry a valid Authenticode signature.
 *
 * Exits 1 when a check fails. Reports go to --out (default: the system temp folder).
 */
import { execFileSync, spawn } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileProblems } from './release-check.mjs'

const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback }
const dist = resolve(arg('--dist', 'dist'))
const out = resolve(arg('--out', mkdtempSync(join(tmpdir(), 'leurcast-check-'))))
const wantSigned = process.argv.includes('--signed')
const win = process.platform === 'win32'
mkdirSync(out, { recursive: true })

const results = []
const record = (name, ok, detail) => { results.push({ name, ok, detail }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? `: ${detail}` : ''}`) }

/** Runs a program and waits (at most `ms`), killing it if it hangs. Resolves with its exit code, or null when killed. */
function run(file, args, ms = 120_000) {
  return new Promise((done) => {
    const p = spawn(file, args, { stdio: 'ignore', windowsHide: true })
    const t = setTimeout(() => { p.kill('SIGKILL'); done(null) }, ms)
    p.on('error', () => { clearTimeout(t); done(-1) })
    p.on('exit', (code) => { clearTimeout(t); done(code) })
  })
}

const exeIn = (dir) => {
  if (win) return join(dir, 'LeurCast.exe')
  if (process.platform === 'darwin') return join(dir, 'LeurCast.app', 'Contents', 'MacOS', 'LeurCast')
  return join(dir, 'worship-presenter')
}
const unpacked = join(dist, win ? 'win-unpacked' : process.platform === 'darwin' ? 'mac' : 'linux-unpacked')

async function smoke(label, exe) {
  const report = join(out, `smoke-${label}.json`)
  rmSync(report, { force: true })
  const args = [`--smoke-test=${report}`, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])]
  const code = await run(exe, args)
  if (!existsSync(report)) return record(`smoke test (${label})`, false, `no report (exit ${code})`)
  const r = JSON.parse(readFileSync(report, 'utf8'))
  const failed = r.checks.filter((c) => !c.ok && c.required).map((c) => `${c.name}: ${c.detail}`)
  const warned = r.checks.filter((c) => !c.ok && !c.required).map((c) => c.name)
  record(`smoke test (${label})`, r.ok && code === 0, r.ok ? `${r.checks.length} checks${warned.length ? `, warnings: ${warned.join('; ')}` : ''}` : failed.join('; '))
  if (win) {
    // On Windows the key store must be DPAPI, and the machine id must come from Windows itself.
    const store = r.checks.find((c) => c.name.startsWith('Key store'))
    record(`DPAPI key store (${label})`, !!store?.ok && /DPAPI/.test(store.detail), store?.detail ?? 'not checked')
  }
}

function authenticode(file) {
  const ps = `$s = Get-AuthenticodeSignature -LiteralPath $env:CHECK_FILE; Write-Output ("{0}|{1}" -f $s.Status, $s.SignerCertificate.Subject)`
  try {
    const [status, subject] = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { encoding: 'utf8', env: { ...process.env, CHECK_FILE: file } }).trim().split('|')
    record(`signature of ${file.split(/[\\/]/).pop()}`, status === 'Valid', `${status}${subject ? `, ${subject}` : ''}`)
  } catch (e) { record(`signature of ${file}`, false, e.message) }
}

// ---------- 1. The unpacked app
const exe = exeIn(unpacked)
if (!existsSync(exe)) { console.error(`No packaged app at ${exe}. Build it first.`); process.exit(2) }
try {
  execFileSync(process.execPath, [join('scripts', 'verify-package.mjs'), exe], { stdio: 'pipe' })
  record('fuses and archive hash', true, 'sealed')
} catch (e) { record('fuses and archive hash', false, String(e.stdout ?? e.message).trim().split('\n').filter((l) => l.startsWith('FAIL')).join('; ')) }
const lost = fileProblems(process.cwd(), join(dirname(exe), process.platform === 'darwin' ? '../Resources' : 'resources')) // Round 201
record('files beside the app', lost.length === 0, lost.length ? `missing: ${lost.join(', ')}` : 'all there')
await smoke('unpacked', exe)

if (win) {
  // ---------- 2. Install, run the installed copy, uninstall
  const setup = readdirSync(dist).find((f) => /^LeurCast Setup .*\.exe$/i.test(f))
  if (!setup) record('installer', false, 'no "LeurCast Setup *.exe" in dist')
  else {
    if (wantSigned) authenticode(join(dist, setup))
    const target = join(out, 'installed')
    rmSync(target, { recursive: true, force: true })
    // NSIS: /S silent; /D= must be the last argument and is not quoted.
    const code = await run(join(dist, setup), ['/S', `/D=${target}`], 300_000)
    const installedExe = join(target, 'LeurCast.exe')
    record('silent install', code === 0 && existsSync(installedExe), `exit ${code}`)
    if (existsSync(installedExe)) {
      if (wantSigned) authenticode(installedExe)
      await smoke('installed', installedExe)
      const un = readdirSync(target).find((f) => /^Uninstall .*\.exe$/i.test(f))
      if (wantSigned && un) authenticode(join(target, un))
      const ucode = un ? await run(join(target, un), ['/S'], 180_000) : -1
      // The uninstaller copies itself to temp and returns at once; give it a moment to remove the files.
      for (let i = 0; i < 30 && existsSync(installedExe); i++) await new Promise((r) => setTimeout(r, 1000))
      record('silent uninstall', ucode === 0 && !existsSync(installedExe), `exit ${ucode}`)
    }
  }

  // ---------- 3. A changed archive must not start
  const copy = join(out, 'tampered')
  rmSync(copy, { recursive: true, force: true })
  cpSync(unpacked, copy, { recursive: true })
  const asar = join(copy, 'resources', 'app.asar')
  const bytes = readFileSync(asar)
  bytes[40] ^= 1 // one bit inside the archive's header
  writeFileSync(asar, bytes)
  const report = join(out, 'smoke-tampered.json')
  rmSync(report, { force: true })
  const code = await run(join(copy, 'LeurCast.exe'), [`--smoke-test=${report}`], 60_000)
  record('changed archive is refused', !existsSync(report), existsSync(report) ? 'it started and ran' : `did not run (exit ${code})`)
  rmSync(copy, { recursive: true, force: true })

  if (wantSigned) authenticode(exe)
} else {
  console.log('(install, uninstall, tamper and signature checks run on Windows only)')
}

writeFileSync(join(out, 'check-packaged.json'), JSON.stringify({ platform: process.platform, results }, null, 2))
const failed = results.filter((r) => !r.ok)
console.log(`\n${failed.length ? `${failed.length} check(s) failed` : 'All checks passed'}. Reports: ${out}`)
process.exit(failed.length ? 1 : 0)
