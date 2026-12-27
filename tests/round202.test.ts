import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { WHATS_NEW } from '../src/shared/appInfo'
import { plainNotes } from '../src/shared/updates'

const load = (p: string) => import(pathToFileURL(join(process.cwd(), p)).href)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let P: any, N: any, C: any, dir = ''
const yml = (body: string, version = '1.2.3'): string => {
  const h = createHash('sha512').update(body).digest('base64')
  return `version: ${version}\nfiles:\n  - url: LeurCast-Setup-${version}.exe\n    sha512: ${h}\n    size: ${body.length}\npath: LeurCast-Setup-${version}.exe\nsha512: ${h}\nreleaseNotes: |-\n  text\n`
}
beforeAll(async () => {
  P = await load('scripts/publish-release.mjs'); N = await load('scripts/release-notes.mjs'); C = await load('scripts/release-check.mjs')
  dir = mkdtempSync(join(tmpdir(), 'lc202-'))
  writeFileSync(join(dir, 'LeurCast Setup 1.2.3.exe'), 'installer'); writeFileSync(join(dir, 'LeurCast Setup 1.2.3.exe.blockmap'), 'map'); writeFileSync(join(dir, 'latest.yml'), yml('installer'))
})
afterAll(() => rmSync(dir, { recursive: true, force: true }))

interface A { id: number; name: string; size: number; state: string; text: string; url: string }
interface R { id: number; tag_name: string; draft: boolean; assets: A[]; upload_url: string; body?: string }
/** GitHub as far as a release goes. It remembers what anybody could see at each moment. */
function github(start: R[] = [], trouble: { upload?: number } = {}) {
  const rel = start, did: string[] = [], seen: string[][] = []; let id = 100, open = 0, most = 0
  const res = (status: number, body: unknown) => ({ ok: status < 300, status, json: async () => body, text: async () => String(body) })
  const ask = async (url: string, o: { method?: string; body?: unknown; headers: Record<string, string> }) => {
    expect(o.headers.Authorization).toBe('Bearer secret-9'); expect(url).not.toContain('secret-9')
    open++; most = Math.max(most, open); await Promise.resolve(); open--
    const m = o.method ?? 'GET'; if (m !== 'GET') did.push(`${m} ${url.replace(/^https:\/\/\w+\.github\.com\/repos\/me\/out/, '')}`)
    const u = new URL(url), r = rel.find((x) => u.pathname.includes(`/releases/${x.id}`))
    try {
      if (u.hostname === 'uploads.github.com') {
        const name = u.searchParams.get('name')!, text = await (o.body as Blob).text()
        if (r!.assets.some((a) => a.name === name)) return res(422, { message: 'Validation Failed', errors: [{ code: 'already_exists' }] })
        const cut = (trouble.upload ?? 0) > 0; if (cut) trouble.upload!--
        const n = ++id; r!.assets.push({ id: n, name, size: text.length, state: cut ? 'starter' : 'uploaded', text, url: `https://api.github.com/repos/me/out/releases/assets/${n}` })
        return cut ? res(502, { message: 'Server Error' }) : res(201, { size: text.length })
      }
      if (/\/releases\/assets\/\d+$/.test(u.pathname)) {
        const n = Number(u.pathname.split('/').pop()), owner = rel.find((x) => x.assets.some((a) => a.id === n))!
        if (m === 'DELETE') { owner.assets = owner.assets.filter((a) => a.id !== n); return res(204, null) }
        return res(200, owner.assets.find((a) => a.id === n)!.text)
      }
      if (m === 'POST') { const b = JSON.parse(o.body as string); const n: R = { id: ++id, tag_name: b.tag_name, draft: b.draft, body: b.body, assets: [], upload_url: `https://uploads.github.com/repos/me/out/releases/${id}/assets{?name,label}` }; rel.push(n); return res(201, n) }
      if (m === 'PATCH') { Object.assign(r!, JSON.parse(o.body as string)); return res(200, r) }
      return res(200, u.pathname.endsWith('/assets') ? r!.assets : rel)
    } finally { seen.push(rel.filter((x) => !x.draft).flatMap((x) => x.assets.map((a) => a.name))) }
  }
  return { ask, rel, did, seen, most: () => most }
}
const go = (g: ReturnType<typeof github>, o = {}) => P.publish({ dist: dir, version: '1.2.3', owner: 'me', repo: 'out', token: 'secret-9', notes: 'New', ask: g.ask, wait: async () => undefined, log: () => undefined, ...o })
const ALL = ['LeurCast-Setup-1.2.3.exe', 'LeurCast-Setup-1.2.3.exe.blockmap', 'latest.yml']
const old = (names: string[], text: string, draft = false): R => ({ id: 7, tag_name: 'v1.2.3', draft, upload_url: 'https://uploads.github.com/repos/me/out/releases/7/assets{?name}', assets: names.map((name, i) => ({ id: i + 1, name, state: 'uploaded', text: name === 'latest.yml' ? yml(text) : text, size: text.length, url: `https://api.github.com/repos/me/out/releases/assets/${i + 1}` })) })

describe('round 202: publishing the installer', () => {
  it('makes one release, sends one file after the other, and shows it only when all are there', async () => {
    const g = github()
    expect(await go(g)).toBe('published')
    expect(g.did.filter((x) => x === 'POST /releases')).toHaveLength(1) // 0.9.8: two at the same moment, and GitHub refused the second
    expect(g.most()).toBe(1)
    expect(g.rel[0]).toMatchObject({ draft: false, body: 'New' })
    expect(g.rel[0].assets.map((a) => a.name)).toEqual(ALL)
    for (const names of g.seen) expect(names.length === 0 || names.length === 3).toBe(true)
  })
  it('finishes a release that stayed half done, and a draft from an earlier try', async () => {
    const half = github([old(['LeurCast-Setup-1.2.3.exe.blockmap'], 'x')])
    expect(await go(half)).toBe('published')
    expect(half.rel).toHaveLength(1)
    expect(half.rel[0].assets.map((a) => a.name)).toEqual(ALL)
    const draft = github([old(ALL, 'older', true)])
    expect(await go(draft)).toBe('published')
    expect(draft.rel[0].assets.map((a) => a.text)).toEqual(['installer', 'map', yml('installer')])
  })
  it('tries again when an upload breaks off, without two files of one name', async () => {
    const g = github([], { upload: 2 })
    expect(await go(g)).toBe('published')
    expect(g.rel[0].assets.map((a) => [a.name, a.state])).toEqual(ALL.map((n) => [n, 'uploaded']))
  })
  it('never replaces a release that is out: the same installer is fine, another one is refused', async () => {
    const same = github([old(ALL, 'installer')])
    expect(await go(same)).toBe('same')
    expect(same.did).toEqual([])
    const other = github([old(ALL, 'another')])
    await expect(go(other)).rejects.toThrow('already published')
    expect(other.did).toEqual([])
  })
  it('sends nothing when the installer is not the one in latest.yml', async () => {
    const g = github(), d = mkdtempSync(join(tmpdir(), 'lc202b-'))
    writeFileSync(join(d, 'LeurCast Setup 1.2.3.exe'), 'changed!!'); writeFileSync(join(d, 'LeurCast Setup 1.2.3.exe.blockmap'), 'map'); writeFileSync(join(d, 'latest.yml'), yml('installer'))
    await expect(go(g, { dist: d })).rejects.toThrow('not the one described')
    expect(g.did).toEqual([])
    rmSync(d, { recursive: true, force: true })
  })
  it('is used by both ways to release, with the notes from What’s New', () => {
    const rel = readFileSync('.github/workflows/release.yml', 'utf8'), pkg = JSON.parse(readFileSync('package.json', 'utf8')).scripts.release
    for (const t of [rel, pkg]) { expect(t).toContain('scripts/publish-release.mjs'); expect(t).toContain('scripts/release-notes.mjs'); expect(t).toContain('-c.releaseInfo.releaseNotesFile=dist/release-notes.md'); expect(t).toContain('--publish never'); expect(t).not.toMatch(/-p always|--publish always/) }
  })
  it('writes notes that fit the update card, the newest round whole', () => {
    const t = N.notesFrom(WHATS_NEW)
    expect(t).not.toMatch(/^Round \d/m)
    for (const i of WHATS_NEW[0].items) expect(t).toContain(i)
    expect(plainNotes(t)).toBe(t.trim())
  })
  it('sees whether the tag was pushed', () => {
    const git = (cwd: string, ...a: string[]) => { const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t.invalid', '-c', 'commit.gpgsign=false', ...a], { cwd, encoding: 'utf8' }); expect(r.status, r.stderr).toBe(0) }
    const far = join(dir, 'far.git'), here = join(dir, 'here')
    git(dir, 'init', '-q', '--bare', far); git(dir, 'init', '-q', here); git(here, 'commit', '-q', '--allow-empty', '-m', 'x'); git(here, 'remote', 'add', 'origin', far); git(here, 'tag', 'v1.2.3')
    expect(C.tagPushed(here, '1.2.3')).toBe(false) // only on this computer
    git(here, 'push', '-q', 'origin', 'v1.2.3')
    expect(C.tagPushed(here, '1.2.3')).toBe(true)
    expect(C.tagPushed(here, '1.2.4')).toBe(false)
  })
})
