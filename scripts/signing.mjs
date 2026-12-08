/**
 * Round 53: how the Windows build is code-signed, worked out from the secrets the build machine has. Nothing secret is printed.
 *
 *   node scripts/signing.mjs            prints the electron-builder arguments, one per line (empty when unsigned)
 *   node scripts/signing.mjs --explain  says which way it will sign, or what is missing
 *
 * Two ways are supported (set them as GitHub Actions secrets; see docs/CODE-SIGNING.md):
 *
 * 1. Azure Trusted Signing (recommended: no USB token, about USD 10 a month):
 *      AZURE_TENANT_ID, AZURE_CLIENT_ID, AZURE_CLIENT_SECRET   an app registration with the "Trusted Signing Certificate Profile Signer" role
 *      AZURE_SIGNING_ENDPOINT     e.g. https://eus.codesigning.azure.net
 *      AZURE_SIGNING_ACCOUNT      the Trusted Signing account name
 *      AZURE_SIGNING_PROFILE      the certificate profile name
 *      WIN_PUBLISHER_NAME         the name on the certificate (shown by Windows as the publisher)
 * 2. A code-signing certificate file (.pfx / .p12, OV or a cloud-held EV with export):
 *      CSC_LINK                   base64 of the .pfx (or an https link to it)
 *      CSC_KEY_PASSWORD           its password
 *      WIN_PUBLISHER_NAME         the name on the certificate
 *
 * With WIN_PUBLISHER_NAME set, installed copies also check that every update is signed by the same publisher
 * (electron-updater), so a fake update cannot be installed even if the release page were compromised.
 */

const AZURE = ['AZURE_TENANT_ID', 'AZURE_CLIENT_ID', 'AZURE_CLIENT_SECRET', 'AZURE_SIGNING_ENDPOINT', 'AZURE_SIGNING_ACCOUNT', 'AZURE_SIGNING_PROFILE', 'WIN_PUBLISHER_NAME']
const CERT = ['CSC_LINK', 'CSC_KEY_PASSWORD', 'WIN_PUBLISHER_NAME']

const has = (env, k) => typeof env[k] === 'string' && env[k].trim() !== ''
/** A value placed on the command line: one line, no quotes or shell characters. */
const safe = (v) => /^[\w .,:/()&'-]{1,200}$/.test(v)

/** @returns {{ mode: 'azure' | 'certificate' | 'none', args: string[], missing: string[], problems: string[] }} */
export function signingPlan(env = process.env) {
  const azureSome = AZURE.filter((k) => k !== 'WIN_PUBLISHER_NAME').some((k) => has(env, k))
  const certSome = has(env, 'CSC_LINK') || has(env, 'CSC_KEY_PASSWORD')
  const problems = []
  if (azureSome) {
    const missing = AZURE.filter((k) => !has(env, k))
    if (missing.length) return { mode: 'none', args: [], missing, problems: ['Azure Trusted Signing is partly set up'] }
    const pub = env.WIN_PUBLISHER_NAME.trim()
    const endpoint = env.AZURE_SIGNING_ENDPOINT.trim()
    if (!/^https:\/\/[a-z0-9.-]+\.codesigning\.azure\.net\/?$/i.test(endpoint)) problems.push('AZURE_SIGNING_ENDPOINT is not a Trusted Signing endpoint (https://<region>.codesigning.azure.net)')
    for (const [k, v] of [['WIN_PUBLISHER_NAME', pub], ['AZURE_SIGNING_ACCOUNT', env.AZURE_SIGNING_ACCOUNT.trim()], ['AZURE_SIGNING_PROFILE', env.AZURE_SIGNING_PROFILE.trim()]]) if (!safe(v)) problems.push(`${k} has characters that are not allowed`)
    if (problems.length) return { mode: 'none', args: [], missing: [], problems }
    return {
      mode: 'azure', missing: [], problems,
      args: [
        `-c.win.azureSignOptions.publisherName=${pub}`,
        `-c.win.azureSignOptions.endpoint=${endpoint.replace(/\/$/, '')}`,
        `-c.win.azureSignOptions.codeSigningAccountName=${env.AZURE_SIGNING_ACCOUNT.trim()}`,
        `-c.win.azureSignOptions.certificateProfileName=${env.AZURE_SIGNING_PROFILE.trim()}`,
        '-c.win.verifyUpdateCodeSignature=true'
      ]
    }
  }
  if (certSome) {
    const missing = CERT.filter((k) => !has(env, k))
    if (missing.length) return { mode: 'none', args: [], missing, problems: ['The certificate is partly set up'] }
    const pub = env.WIN_PUBLISHER_NAME.trim()
    if (!safe(pub)) return { mode: 'none', args: [], missing: [], problems: ['WIN_PUBLISHER_NAME has characters that are not allowed'] }
    // electron-builder reads CSC_LINK and CSC_KEY_PASSWORD from the environment itself; they never go on the command line.
    return { mode: 'certificate', missing: [], problems, args: [`-c.win.signtoolOptions.publisherName=${pub}`, '-c.win.verifyUpdateCodeSignature=true'] }
  }
  return { mode: 'none', args: [], missing: [], problems: [] }
}

export function explain(plan) {
  if (plan.mode === 'azure') return 'Signing with Azure Trusted Signing; updates are checked against the same publisher.'
  if (plan.mode === 'certificate') return 'Signing with the code-signing certificate (CSC_LINK); updates are checked against the same publisher.'
  if (plan.problems.length || plan.missing.length) return `Not signing: ${[...plan.problems, ...(plan.missing.length ? [`missing ${plan.missing.join(', ')}`] : [])].join('; ')}.`
  return 'Not signing: no signing secrets are set (Windows SmartScreen will warn when the installer is opened).'
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('signing.mjs')) {
  const plan = signingPlan()
  if (process.argv.includes('--explain')) console.log(explain(plan))
  else if (process.argv.includes('--mode')) console.log(plan.mode)
  else for (const a of plan.args) console.log(a)
  if (process.argv.includes('--require') && plan.mode === 'none') { console.error(explain(plan)); process.exit(1) }
  if (plan.problems.length || plan.missing.length) process.exitCode = process.argv.includes('--explain') ? 0 : 1
}
