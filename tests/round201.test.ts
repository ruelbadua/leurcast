import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const read = (p: string): string => readFileSync(p, 'utf8')
type Ask = (url: string, o: { headers: Record<string, string> }) => Promise<unknown>
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let m: any, dir = ''
beforeAll(async () => { m = await import(pathToFileURL(join(process.cwd(), 'scripts/release-check.mjs')).href); dir = mkdtempSync(join(tmpdir(), 'lc201-')) })
afterAll(() => rmSync(dir, { recursive: true, force: true }))

const project = (name: string, installed: string | null): string => {
  const p = join(dir, name); mkdirSync(join(p, 'resources'), { recursive: true })
  writeFileSync(join(p, 'package.json'), JSON.stringify({ version: '1.0.0', devDependencies: { '@a/b': '1.5.0' } }))
  writeFileSync(join(p, 'package-lock.json'), JSON.stringify({ packages: { 'node_modules/@a/b': { version: '1.5.0' } } }))
  writeFileSync(join(p, 'electron-builder.yml'), 'extraResources:\r\n  # a note\r\n  - from: resources\r\n    to: r\r\n  - from: node_modules/@a/b\r\n    to: lips\r\n    filter: [x.mjs, wasm/y.wasm]\r\npublish:\r\n  provider: github\r\n  owner: me\r\n  repo: out\r\nwin:\r\n  icon: i\r\n')
  if (installed) { const at = join(p, 'node_modules/@a/b/wasm'); mkdirSync(at, { recursive: true }); writeFileSync(join(at, '../package.json'), JSON.stringify({ version: installed })); writeFileSync(join(at, '../x.mjs'), ''); writeFileSync(join(at, 'y.wasm'), '') }
  return p
}
const run = (cwd: string, args: string[] = [], env: Record<string, string> = {}) => {
  const clean = { ...process.env }; for (const k of ['GH_TOKEN', 'GITHUB_TOKEN', 'GITHUB_RELEASE_TOKEN']) delete clean[k]
  return spawnSync(process.execPath, [join(process.cwd(), 'scripts/release-check.mjs'), ...args], { cwd, env: { ...clean, ...env }, encoding: 'utf8' })
}

describe('round 201: looking before an installer is built', () => {
  it('stops when a package is not installed (0.9.7 was built without the lip sync files)', () => {
    const r = run(project('missing', null))
    expect(r.status).toBe(1)
    expect(r.stderr).toContain('@a/b 1.5.0 is not installed')
    expect(r.stderr).toContain('npm install')
  })
  it('stops when an older version is installed; goes on when all is there', () => {
    expect(m.packageProblems(project('old', '1.4.0'))).toEqual(['@a/b is 1.4.0, but this version of LeurCast is built with 1.5.0'])
    expect(run(project('good', '1.5.0')).status).toBe(0)
  })
  it('without a token, stops before the build and says what to do; the plain installer needs none', () => {
    const r = run(project('token', '1.5.0'), ['--publish'])
    expect(r.status).toBe(1)
    expect(r.stderr).toContain('GH_TOKEN')
    expect(r.stderr).toContain('me/out')
    expect(r.stderr).toContain('npm run dist')
  })
  it('knows this project’s own files, and looks for them in the finished app', () => {
    const lips = m.extraFiles(read('electron-builder.yml')).filter((f: { to: string }) => f.to === 'lips')
    expect(lips).toHaveLength(2)
    expect(lips[1].filter).toContain('wasm/vision_wasm_internal.wasm')
    expect(m.fileProblems(process.cwd())).toEqual([])
    expect(m.packageProblems(process.cwd())).toEqual([])
    expect(m.fileProblems(process.cwd(), dir).some((p: string) => p.endsWith('vision_bundle.mjs'))).toBe(true)
    expect(m.releaseRepo(read('electron-builder.yml'))).toEqual({ owner: 'ruelbadua', repo: 'leurcast-releases' })
    expect(read('package.json')).toContain('"release": "node scripts/release-check.mjs --publish && npm run build')
  })
  it('asks GitHub about the token and the version, and never repeats the token', async () => {
    const say = async (answers: unknown[], token = 'secret-1'): Promise<string> => {
      const ask: Ask = async (url, o) => { expect(url.startsWith('https://api.github.com/repos/me/out')).toBe(true); expect(url).not.toContain(token); expect(o.headers.Authorization).toBe(`Bearer ${token}`); const a = answers.shift(); if (a instanceof Error) throw a; return a }
      const r = await m.publishProblem({ token, owner: 'me', repo: 'out', version: '1.0.0', ask }); const t = r ? r.join('\n') : ''
      expect(t).not.toContain(token); return t
    }
    const ok = (body: unknown): unknown => ({ ok: true, status: 200, json: async () => body }), no = (status: number): unknown => ({ ok: false, status, json: async () => ({}) })
    expect(await say([no(401)])).toContain('does not accept')
    expect(await say([no(404)])).toContain('cannot see me/out')
    expect(await say([ok({ permissions: { push: false } })])).toContain('not publish')
    expect(await say([ok({ permissions: { push: true } }), ok({ assets: [{ name: 'latest.yml' }] })])).toContain('already published')
    expect(await say([ok({ permissions: { push: true } }), no(404)])).toBe('')
    expect(await say([new Error('offline')])).toBe('')
    expect(await say([], 'two words')).toContain('does not belong')
  })
})

describe('round 201: camera pictures on the phone remote', () => {
  it('asks only while the camera part is in view, and signs in with a header', () => {
    const p = read('src/main/web/pages.ts')
    expect(p).toContain("fetch('/api/cameras?n='+n,{headers:{Authorization:'Bearer '+tok}")
    expect(p).toContain("tab!=='actions'||document.hidden)return false")
  })
})
it('round 201: a copy without the face files says so', () => {
  for (const f of ['lipCheck', 'cutOut']) expect(read(`src/main/${f}.ts`)).toContain('needVisionFiles(Object.values(FILES)')
})
