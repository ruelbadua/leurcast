/**
 * Round 202: puts the finished installer on GitHub (used by `npm run release` and .github/workflows/release.yml).
 *
 * electron-builder's own upload starts the installer and its blockmap at the same moment, and each of the two makes the release: the
 * second one is refused ("422 Published releases must have a valid tag") and the release stays half done. Here one step follows the
 * other: a draft that nobody sees, every file, latest.yml last, and only then is the release shown. So an installed LeurCast never finds
 * a release without its files.
 *
 * The token comes from GH_TOKEN; it goes only to GitHub and is never printed.
 */
import { createHash } from 'node:crypto'
import { createReadStream, existsSync, openAsBlob, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { releaseRepo, tokenOf } from './release-check.mjs'

const sha512 = async (file) => { const h = createHash('sha512'); for await (const b of createReadStream(file)) h.update(b); return h.digest('base64') }
/** What latest.yml says about the installer. */
export const readLatest = (yml) => ({
  version: /^version:\s*(\S+)/m.exec(yml)?.[1] ?? '', name: /^path:\s*(.+?)\s*$/m.exec(yml)?.[1] ?? '',
  sha512: /^sha512:\s*(\S+)/m.exec(yml)?.[1] ?? '', size: Number(/^\s+size:\s*(\d+)/m.exec(yml)?.[1] ?? 0)
})

/** The three files, checked against each other: an installer that is not the one in latest.yml could never be installed as an update. */
export async function releaseFiles(dist, version) {
  const exe = join(dist, `LeurCast Setup ${version}.exe`), yml = join(dist, 'latest.yml')
  for (const f of [exe, `${exe}.blockmap`, yml]) if (!existsSync(f)) throw new Error(`${f} is not there. Build the installer first (npm run dist).`)
  const l = readLatest(readFileSync(yml, 'utf8'))
  if (l.version !== version) throw new Error(`latest.yml is for version ${l.version}, not ${version}. Build the installer again.`)
  if (l.size !== statSync(exe).size || l.sha512 !== await sha512(exe)) throw new Error('The installer is not the one described in latest.yml. Build it again.')
  return { sha512: l.sha512, files: [{ name: l.name, path: exe }, { name: `${l.name}.blockmap`, path: `${exe}.blockmap` }, { name: 'latest.yml', path: yml }] }
}

/** Publishes. Gives 'published', or 'same' when exactly this installer is already out. `ask` is fetch (tests give their own). */
export async function publish({ dist, version, owner, repo, token, notes = '', ask = fetch, wait = (ms) => new Promise((r) => setTimeout(r, ms)), log = console.log }) {
  const { files, sha512: mine } = await releaseFiles(dist, version)
  const base = `https://api.github.com/repos/${owner}/${repo}`, tag = `v${version}`
  const call = async (url, o = {}, ok = []) => {
    for (let tries = 1; ; tries++) {
      let r, why
      try { r = await ask(url, { ...o, headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'publish-release', ...o.headers }, signal: AbortSignal.timeout(20 * 60_000) }) } catch (e) { why = e?.cause?.code ?? e?.name ?? 'no connection' }
      if (r?.ok || (r && ok.includes(r.status))) return r
      if (r) { const j = await r.json().catch(() => ({})); why = `${r.status} ${j.message ?? ''}${(j.errors ?? []).map((x) => ` (${x.message ?? x.code ?? ''})`).join('')}` }
      const again = (!r || r.status >= 500 || r.status === 429) && tries < 4
      if (!again) throw new Error(`GitHub: ${why}${r?.status === 403 || r?.status === 404 ? `. The token needs Contents: Read and write for ${owner}/${repo}.` : ''}`)
      log(`  ${why}; trying again`)
      await wait(tries * 3000)
      if (o.before) await o.before()
    }
  }
  const find = async () => (await (await call(`${base}/releases?per_page=100`)).json()).filter((x) => x.tag_name === tag)
  const found = await find()
  let rel = found.find((x) => !x.draft) ?? found[0]
  if (rel && !rel.draft) {
    const l = rel.assets.find((a) => a.name === 'latest.yml')
    if (l) {
      const out = readLatest(await (await call(l.url, { headers: { Accept: 'application/octet-stream' } })).text())
      if (out.sha512 === mine) return 'same'
      if (rel.assets.some((a) => a.name === out.name && a.size === out.size && a.state === 'uploaded')) throw new Error(`LeurCast ${version} is already published with another installer. Raise "version" in package.json.`)
    }
    log(`Release ${tag} is there but not complete: finishing it`)
  }
  if (!rel) rel = await (await call(`${base}/releases`, { method: 'POST', body: JSON.stringify({ tag_name: tag, name: version, body: notes, draft: true }) })).json()
  const upload = rel.upload_url.replace(/\{.*$/, '')
  for (const f of files) {
    // A file from an earlier try (whole or cut off) goes first: GitHub refuses a second one with the same name.
    const clear = async () => { for (const a of await (await call(`${base}/releases/${rel.id}/assets?per_page=100`)).json()) if (a.name === f.name) await call(`${base}/releases/assets/${a.id}`, { method: 'DELETE' }, [404]) }
    await clear()
    log(`Uploading ${f.name} (${(statSync(f.path).size / 1e6).toFixed(1)} MB)`)
    const a = await (await call(`${upload}?name=${encodeURIComponent(f.name)}`, { method: 'POST', body: await openAsBlob(f.path), headers: { 'Content-Type': 'application/octet-stream' }, before: clear })).json()
    if (a.size !== statSync(f.path).size) throw new Error(`${f.name} did not arrive whole. Run it again.`)
  }
  await call(`${base}/releases/${rel.id}`, { method: 'PATCH', body: JSON.stringify({ tag_name: tag, name: version, ...(notes ? { body: notes } : {}), draft: false, prerelease: false, make_latest: 'true' }) })
  return 'published'
}

async function main() {
  const { version } = JSON.parse(readFileSync('package.json', 'utf8')), r = releaseRepo(readFileSync('electron-builder.yml', 'utf8')), token = tokenOf(process.env)
  if (!token) throw new Error('No GitHub token is set (GH_TOKEN).')
  const notes = existsSync('dist/release-notes.md') ? readFileSync('dist/release-notes.md', 'utf8') : ''
  const how = await publish({ dist: 'dist', version, ...r, token, notes })
  console.log(how === 'same' ? `✓ LeurCast ${version} is already published with exactly this installer` : `✓ LeurCast ${version} is published: https://github.com/${r.owner}/${r.repo}/releases/tag/v${version}`)
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main().catch((e) => { console.error(`\n✗ ${e.message}\n`); process.exit(1) })
