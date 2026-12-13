/**
 * Round 53: checks a packaged LeurCast (or Licence Maker) binary before it is shipped.
 *
 *   node scripts/verify-package.mjs <path to LeurCast.exe | worship-presenter | LeurCast.app/Contents/MacOS/LeurCast>
 *
 * - The Electron fuses are set as electron-builder.yml asks: no ELECTRON_RUN_AS_NODE, no NODE_OPTIONS, no --inspect, ASAR
 *   integrity checking on, and only the app archive may be loaded.
 * - On a Windows .exe, the archive hash embedded in the executable matches resources\app.asar (otherwise Windows refuses to start
 *   it, which is the point: a changed archive does not run).
 * Exits 1 with the reasons when something is wrong. Used by the Windows workflow; also safe to run by hand.
 */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

const require = createRequire(import.meta.url)
const { getCurrentFuseWire, FuseV1Options } = require('@electron/fuses')

const exe = process.argv[2]
if (!exe || !existsSync(exe)) { console.error('Usage: node scripts/verify-package.mjs <packaged executable>'); process.exit(2) }

/** What each fuse must be ('1' on, '0' off). */
const EXPECTED = {
  RunAsNode: false,
  EnableCookieEncryption: true,
  EnableNodeOptionsEnvironmentVariable: false,
  EnableNodeCliInspectArguments: false,
  EnableEmbeddedAsarIntegrityValidation: true,
  OnlyLoadAppFromAsar: true
}

/**
 * The archive's header string, read the way Electron reads it (a Pickle: sizes, then the JSON as text), without parsing the
 * JSON, so a damaged archive gives a different hash instead of an error.
 */
function asarHeader(file) {
  const buf = readFileSync(file)
  const headerSize = buf.readUInt32LE(4)
  const strLen = buf.readUInt32LE(12)
  if (16 + strLen > 8 + headerSize || 16 + strLen > buf.length) throw new Error('app.asar has a damaged header')
  return buf.subarray(16, 16 + strLen).toString('utf8')
}

const problems = []
const wire = await getCurrentFuseWire(exe)
for (const [name, want] of Object.entries(EXPECTED)) {
  const raw = wire[FuseV1Options[name]]
  const on = raw === 49 || raw === '1' // the wire stores ASCII '0' / '1'
  console.log(`${on === want ? 'ok  ' : 'FAIL'} fuse ${name}: ${on ? 'on' : 'off'}`)
  if (on !== want) problems.push(`fuse ${name} should be ${want ? 'on' : 'off'}`)
}

const archive = join(dirname(exe), 'resources', 'app.asar')
if (!existsSync(archive)) problems.push(`no app.asar next to ${exe}`)
else if (/\.exe$/i.test(exe)) {
  const ResEdit = require('resedit')
  const res = ResEdit.NtExecutableResource.from(ResEdit.NtExecutable.from(readFileSync(exe)))
  const entry = res.entries.find((e) => String(e.type).toUpperCase() === 'INTEGRITY' && String(e.id).toUpperCase() === 'ELECTRONASAR')
  if (!entry) problems.push('the executable carries no ASAR integrity hash')
  else {
    const embedded = JSON.parse(Buffer.from(entry.bin).toString('utf8'))
    const actual = createHash('sha256').update(asarHeader(archive)).digest('hex')
    const ok = embedded.some((x) => x.file.toLowerCase() === 'resources\\app.asar' && x.alg === 'SHA256' && x.value === actual)
    console.log(`${ok ? 'ok  ' : 'FAIL'} archive hash in the executable ${ok ? 'matches' : 'does not match'} app.asar`)
    if (!ok) problems.push('the archive hash in the executable does not match app.asar')
  }
}

if (problems.length) { console.error(`\n${problems.length} problem(s):\n- ${problems.join('\n- ')}`); process.exit(1) }
console.log('\nThe package is sealed as expected.')
