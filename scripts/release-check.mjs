/**
 * Round 201: looks before `npm run dist` and `npm run release` start, so a problem shows at once and not after the whole build:
 * - every package in package.json is installed, in the version of package-lock.json. electron-builder only notes "file source doesn't
 *   exist" and builds an installer without those files (0.9.7: the lip sync check and Cut out the person were missing);
 * - every file electron-builder.yml puts beside the app exists;
 * - with --publish: a GitHub token is there, GitHub accepts it, and this version is not already published.
 *   Round 202: and that the version's tag was not pushed: GitHub is then building and publishing it already.
 * check-packaged.mjs uses fileProblems to look for the same files in the finished app.
 * The token is only ever sent to api.github.com and never written anywhere.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const json = (p) => JSON.parse(readFileSync(p, 'utf8'))

/** Packages that are missing or in another version than package-lock.json says. */
export function packageProblems(root) {
  const pkg = json(join(root, 'package.json')), lock = json(join(root, 'package-lock.json')).packages ?? {}, out = []
  for (const name of Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })) {
    const want = lock[`node_modules/${name}`]?.version, at = join(root, 'node_modules', name, 'package.json')
    if (!existsSync(at)) out.push(`${name}${want ? ` ${want}` : ''} is not installed`)
    else { const have = json(at).version; if (want && have !== want) out.push(`${name} is ${have}, but this version of LeurCast is built with ${want}`) }
  }
  return out
}

/** The extraResources of electron-builder.yml: what is copied from where to where (only the simple form this project uses). */
export function extraFiles(yml) {
  const part = /^extraResources:\r?\n((?:[ #].*\r?\n|\r?\n)+)/m.exec(yml)?.[1] ?? '', out = []
  for (const line of part.split(/\r?\n/)) {
    let m
    if ((m = /^\s+- from:\s*(\S+)/.exec(line))) out.push({ from: m[1], to: '', filter: [] })
    else if ((m = /^\s+to:\s*(\S+)/.exec(line)) && out.length) out[out.length - 1].to = m[1]
    else if ((m = /^\s+filter:\s*\[(.+)\]/.exec(line)) && out.length) out[out.length - 1].filter = m[1].split(',').map((s) => s.trim())
  }
  return out
}

/** The files that are to be beside the app and are not there: in the project, or in a finished app's resources folder. */
export function fileProblems(root, resources = null) {
  const out = []
  for (const f of extraFiles(readFileSync(join(root, 'electron-builder.yml'), 'utf8'))) {
    const at = resources ? join(resources, f.to) : join(root, f.from)
    for (const p of f.filter.length ? f.filter.map((x) => join(at, x)) : [at]) if (!existsSync(p)) out.push(p)
  }
  return out
}

/** electron-publish reads the same three names in this order. */
export const tokenOf = (env) => (env.GITHUB_RELEASE_TOKEN || env.GH_TOKEN || env.GITHUB_TOKEN || '').trim()

export const releaseRepo = (yml) => {
  const p = yml.slice(yml.search(/^publish:/m)), get = (k) => new RegExp(`^  ${k}:\\s*(\\S+)`, 'm').exec(p)?.[1] ?? ''
  return { owner: get('owner'), repo: get('repo') }
}

/** Whether the tag of this version is on GitHub, in the project's own repository (false when that cannot be asked). */
export function tagPushed(root, version) {
  const r = spawnSync('git', ['ls-remote', '--tags', 'origin', `refs/tags/v${version}`], { cwd: root, encoding: 'utf8', timeout: 20_000, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' } })
  return r.status === 0 && r.stdout.includes(`refs/tags/v${version}`)
}

const HOW = (r) => [
  'To publish from this computer:',
  '  1. On GitHub: Settings › Developer settings › Personal access tokens › Fine-grained tokens › Generate new token.',
  `     Only select repositories: ${r.owner}/${r.repo}. Repository permissions: Contents = Read and write.`,
  '  2. In this PowerShell window (the token is gone when you close it):',
  '       $env:GH_TOKEN = Read-Host "Paste the token"',
  '  3. npm run release',
  'Only the installer, without publishing: npm run dist'
]

/** What is wrong with the token or the release, or null. `ask` is fetch (tests give their own). Without internet: only a note. */
export async function publishProblem({ token, owner, repo, version, ask = fetch, note = () => {} }) {
  const r = { owner, repo }
  if (!token) return ['No GitHub token is set in this window (GH_TOKEN), so the installer could be built but not published.', ...HOW(r)]
  if (!/^[\x21-\x7e]+$/.test(token)) return ['The GitHub token holds a space or another character that does not belong there. Copy it again.', ...HOW(r)]
  const get = (path) => ask(`https://api.github.com/repos/${owner}/${repo}${path}`, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'release-check' }, signal: AbortSignal.timeout(15_000) })
  try {
    const a = await get('')
    if (a.status === 401) return ['GitHub does not accept the token: it is wrong or has expired.', ...HOW(r)]
    if (a.status === 403 || a.status === 404) return [`This token cannot see ${owner}/${repo}.`, ...HOW(r)]
    if (a.ok && (await a.json()).permissions?.push === false) return [`This token may read ${owner}/${repo} but not publish there.`, ...HOW(r)]
    const b = await get(`/releases/tags/v${version}`)
    if (b.ok && ((await b.json()).assets ?? []).some((x) => x.name === 'latest.yml')) return [`LeurCast ${version} is already published. Raise "version" in package.json first.`]
  } catch (e) { note(`GitHub could not be asked now (${e?.name ?? 'error'}); going on without that check.`) }
  return null
}

async function main() {
  const root = process.cwd(), args = process.argv.slice(2)
  const stop = (lines) => { console.error(`\n✗ ${lines.join('\n  ')}\n`); process.exit(1) }
  const old = packageProblems(root)
  if (old.length) stop([`${old.length === 1 ? 'A package is' : `${old.length} packages are`} not as this version of LeurCast needs:`, ...old.map((x) => `- ${x}`), 'Run this once, then try again:', '  npm install'])
  const gone = fileProblems(root)
  if (gone.length) stop(['These files belong beside the app and are not here:', ...gone.map((x) => `- ${x}`)])
  if (args.includes('--publish')) {
    const { version } = json(join(root, 'package.json')), r = releaseRepo(readFileSync(join(root, 'electron-builder.yml'), 'utf8'))
    if (process.env.RELEASE_HERE !== '1' && tagPushed(root, version)) stop([
      `The tag v${version} is already on GitHub, so GitHub builds and publishes LeurCast ${version} by itself. Nothing more to do here.`,
      'See how far it is: the Actions tab of the project on GitHub, workflow "Release" (it can take a while).',
      'Only if that failed, publish from this computer instead: $env:RELEASE_HERE = "1", then npm run release'])
    const bad = await publishProblem({ token: tokenOf(process.env), ...r, version, note: (t) => console.log(`! ${t}`) })
    if (bad) stop(bad)
  }
  console.log('✓ Everything the installer needs is here')
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main()
