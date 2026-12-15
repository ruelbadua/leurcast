#!/usr/bin/env node
/**
 * LeurCast licence tool (for the issuer, not shipped in the app). No dependencies; Node 18+.
 *
 *   node tools/license.mjs keygen [--force]                 new signing key: keys/license-private.pem + src/main/licenseKey.ts
 *   node tools/license.mjs trust <folder | key.pem>         Round 103: LeurCast trusts a signing key you already have
 *                                                            (writes its public key into src/main/licenseKey.ts; rebuild after)
 *   node tools/license.mjs issue --request CDREQ1.… --plan pro|studio --name "Grace Church" [--major 1] [--expires 2027-12-31] [--seats 1] [--lid L-XXXX-XXXX]
 *   node tools/license.mjs purchase --plan pro|studio --name "Grace Church" [--seats 1] [--major 1] [--expires 2027-12-31]
 *                                                            Round 57: an activation key (CDKEY-…) for Activate online, for a sale outside the shop
 *   node tools/license.mjs release CDREL1.…                  frees the seat of a computer the licence was removed from
 *   node tools/license.mjs verify <file.cdlic | CDLIC1.…>    shows what a licence says and whether it is genuine
 *   node tools/license.mjs list                              every licence issued, with its computers
 *
 * The private key and the ledger stay in keys/ (git-ignored) or where CUEDECK_LICENSE_DIR points. Keep a safe copy of the key:
 * without it no new licence can be issued for the app versions that carry its public key.
 * The same work, with windows and buttons: npm run license-maker
 */
import { existsSync, readFileSync } from 'fs'
import { fileURLToPath } from 'url'
import { DEFAULT_DIR as dir, check, createPurchase, issue, keygen, list, release, trustKey } from './licenseCore.mjs'

function args(items) {
  const o = { _: [] }
  for (let i = 0; i < items.length; i++) {
    if (items[i].startsWith('--')) { const k = items[i].slice(2); const v = items[i + 1] && !items[i + 1].startsWith('--') ? items[++i] : true; o[k] = v } else o._.push(items[i])
  }
  return o
}

const [cmd, ...rest] = process.argv.slice(2)
const o = args(rest)
try {
  if (cmd === 'keygen') {
    const r = keygen(dir, { force: !!o.force })
    console.log(`Private key: ${r.file} (keep it secret, keep a backup)\nPublic key written to src/main/licenseKey.ts. Build and release the app so it accepts licences from this key.`)
  } else if (cmd === 'trust') {
    const r = trustKey(o._[0])
    console.log(r.changed
      ? `LeurCast now trusts key ${r.keyId} (it trusted ${r.previousKeyId} before).\nPublic key written to src/main/licenseKey.ts; the private key was only read.\nBuild and install LeurCast again (npm run dist) so the app accepts licences signed with ${r.keyId}.\nLicences signed with ${r.previousKeyId} are not accepted by builds made from now on.`
      : `LeurCast already trusts key ${r.keyId}. Nothing changed.`)
  } else if (cmd === 'issue') {
    const r = issue(dir, { request: o.request, device: o.device, plan: o.plan, name: o.name === true ? '' : o.name, major: o.major, expires: o.expires, seats: o.seats, lid: o.lid, allowNewLid: true })
    console.log(`${r.summary}\nFile: ${r.file}\n\n${r.text}\n`)
  } else if (cmd === 'purchase') {
    const r = createPurchase(dir, { plan: o.plan, name: o.name === true ? '' : o.name, seats: o.seats, major: o.major, expires: o.expires, note: o.note })
    console.log(`${r.summary}\nActivation key (shown once, only its hash is kept): ${r.activationKey}`)
  } else if (cmd === 'release') console.log(release(dir, o._[0]).summary)
  else if (cmd === 'verify') {
    const arg = o._[0]
    const r = check(arg && existsSync(arg) ? readFileSync(arg, 'utf8') : arg)
    console.log(JSON.stringify(r.payload, null, 2)); console.log(r.genuine ? 'Genuine: signed with this app\'s key.' : 'NOT genuine for this app\'s key.')
    process.exit(r.genuine ? 0 : 2)
  } else if (cmd === 'list') {
    for (const r of list(dir)) console.log(`${r.lid}  ${r.plan}  ${r.name}  ${r.inUse}/${r.seats}  ${r.devices.map((d) => d.device + (d.releasedAt ? ' (released)' : '')).join(', ')}`)
  } else {
    console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(2, 18).join('\n').replace(/^ \* ?/gm, ''))
    process.exit(cmd ? 1 : 0)
  }
} catch (e) { console.error(`error: ${e.message}`); process.exit(1) }
