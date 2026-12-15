import { describe, expect, it } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import { testDb } from './helpers'
import { UPDATE_REPO } from '../src/shared/updates'
import { PROJECT_URL, contactUrl } from '../src/shared/contact'

const root = join(__dirname, '..')
const saved = (db: ReturnType<typeof testDb>): unknown =>
  JSON.parse((db.prepare("SELECT value FROM settings WHERE key = 'updates'").get() as { value: string }).value)
const runMigration = (repo: string): unknown => {
  const db = testDb()
  db.prepare("INSERT INTO settings(key, value, updated_at) VALUES ('updates', ?, datetime('now'))").run(JSON.stringify({ auto: true, repo, prerelease: false }))
  db.exec(readFileSync(join(root, 'migrations/014_update_source_leurcast.sql'), 'utf8'))
  return saved(db)
}

describe('Round 100: LeurCast website, repositories and taskbar icon', () => {
  it('opens leurcast.badua.uk for the website and licences', () => {
    expect(PROJECT_URL).toBe('https://leurcast.badua.uk/')
    expect(contactUrl({ kind: 'site', site: 'project' })).toBe('https://leurcast.badua.uk/')
    expect(contactUrl({ kind: 'site', site: 'buy' })).toBe('https://leurcast.badua.uk/')
  })
  it('takes updates from ruelbadua/leurcast-releases', () => {
    expect(UPDATE_REPO).toBe('ruelbadua/leurcast-releases')
    expect(readFileSync(join(root, 'electron-builder.yml'), 'utf8')).toMatch(/owner: ruelbadua\s*\n\s*repo: leurcast-releases/)
  })
  it('moves a saved old releases repository to the official one, leaving any other alone', () => {
    expect(runMigration('ruelbadua/cuedeck-releases')).toEqual({ auto: true, repo: '', prerelease: false })
    expect(runMigration(' RuelBadua/CueDeck-Releases ')).toEqual({ auto: true, repo: '', prerelease: false })
    expect(runMigration('my-church/our-builds')).toEqual({ auto: true, repo: 'my-church/our-builds', prerelease: false })
  })
  it('names the project repository and website in package.json', () => {
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
    expect(pkg.repository.url).toBe('https://github.com/ruelbadua/leurcast.git')
    expect(pkg.homepage).toBe('https://leurcast.badua.uk/')
  })
  it('the app icon is the Sky Blue mark with the orange dot', () => {
    const svg = readFileSync(join(root, 'build/icon.svg'), 'utf8')
    expect(svg).toContain('stroke="#3AA0EE"')
    expect(svg).toContain('fill="#F08A4B"')
    const ico = readFileSync(join(root, 'build/icon.ico'))
    const n = ico.readUInt16LE(4)
    const sizes = Array.from({ length: n }, (_, i) => ico[6 + 16 * i] || 256)
    expect(sizes).toEqual(expect.arrayContaining([16, 24, 32, 48, 256]))
  })
})
