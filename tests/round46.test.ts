import { describe, expect, it } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import { createSong, deleteSong, getSong, purgeSong } from '../src/main/songRepo'
import { addItem, createPlaylist, deletePlaylist, getPlaylist, purgePlaylist } from '../src/main/playlistRepo'
import { createPresentation, deletePresentation, getPresentation, purgePresentation } from '../src/main/presentationRepo'
import { addSampleContent } from '../src/main/sampleRepo'
import { DEFAULT_UPDATES, UPDATE_REPO, isUpdateSettings, updateSource } from '../src/shared/updates'
import { SAMPLE_SERVICE_NAME, SAMPLE_TEMPLATE_NAME } from '../src/shared/sampleData'
import { anchorName } from '../src/renderer/src/operator/jumpTo'
import { DEFAULT_FORMAT } from '../src/shared/format'
import { newPresSlide } from '../src/shared/slideElements'
import { song, testDb } from './helpers'
import type { PresentationInput } from '../src/shared/types'

const root = join(__dirname, '..')
let n = 0
const sid = () => `r46-${++n}`
const pres: PresentationInput = { title: 'Talk', category: 'sermon', isTemplate: false, background: '#101820', backgroundMedia: null, format: { ...DEFAULT_FORMAT }, slides: [newPresSlide('title', sid, 'Title')] }

describe('Round 46: delete permanently', () => {
  it('erases a song only once it is in Trash, and keeps CCLI usage rows', () => {
    const db = testDb()
    const s = createSong(db, song({ title: 'Gone for good' }))
    db.prepare("INSERT INTO song_usage(song_id, used_on, first_at, title) VALUES (?, '2026-12-06', '2026-12-06T10:00:00Z', 'Gone for good')").run(s.id)
    expect(purgeSong(db, s.id)).toBe(false) // not deleted yet: refused
    expect(getSong(db, s.id)).not.toBeNull()
    deleteSong(db, s.id)
    expect(purgeSong(db, s.id)).toBe(true)
    expect(getSong(db, s.id)).toBeNull()
    expect(db.prepare('SELECT COUNT(*) AS n FROM song_sections WHERE song_id = ?').get(s.id)).toEqual({ n: 0 })
    expect(Number((db.prepare('SELECT COUNT(*) AS n FROM song_usage WHERE song_id = ?').get(s.id) as { n: number }).n)).toBe(1)
  })
  it('erases a deleted playlist with its items; songs stay', () => {
    const db = testDb()
    const s = createSong(db, song({ title: 'Stays' }))
    const p = createPlaylist(db, { name: 'Old service', eventName: '', serviceDate: null, isTemplate: false })
    addItem(db, p.id, { type: 'song', songId: s.id })
    expect(purgePlaylist(db, p.id)).toBe(false)
    deletePlaylist(db, p.id)
    expect(purgePlaylist(db, p.id)).toBe(true)
    expect(getPlaylist(db, p.id)).toBeNull()
    expect(db.prepare('SELECT COUNT(*) AS n FROM playlist_items WHERE playlist_id = ?').get(p.id)).toEqual({ n: 0 })
    expect(getSong(db, s.id)).not.toBeNull()
  })
  it('erases a deleted presentation, never a built-in one', () => {
    const db = testDb()
    const p = createPresentation(db, pres)
    expect(purgePresentation(db, p.id)).toBe(false)
    deletePresentation(db, p.id)
    expect(purgePresentation(db, p.id)).toBe(true)
    expect(getPresentation(db, p.id)).toBeNull()
    const b = createPresentation(db, { ...pres, title: 'Built in' }, true)
    db.prepare("UPDATE presentations SET deleted_at = datetime('now') WHERE id = ?").run(b.id)
    expect(purgePresentation(db, b.id)).toBe(false)
    expect(getPresentation(db, b.id)).not.toBeNull()
  })
  it('every Deleted view has a Delete permanently button that asks first', () => {
    for (const f of ['SongEditor', 'SongList', 'PlaylistBody', 'PresentationViews', 'MediaViews']) {
      const src = readFileSync(join(root, 'src/renderer/src/operator', `${f}.tsx`), 'utf8')
      expect(src, f).toContain('Delete permanently')
      expect(src, f).toMatch(/confirmAsk\([^)]*permanently|purgeAsk/)
    }
  })
})

describe('Round 46: update source', () => {
  it('uses ruelbadua/leurcast-releases unless another repository is set', () => {
    expect(UPDATE_REPO).toBe('ruelbadua/leurcast-releases')
    expect(updateSource(DEFAULT_UPDATES)).toBe(UPDATE_REPO)
    expect(updateSource({ repo: 'a/b' })).toBe('a/b')
    expect(isUpdateSettings({ ...DEFAULT_UPDATES, repo: UPDATE_REPO })).toBe(true)
    const yml = readFileSync(join(root, 'electron-builder.yml'), 'utf8')
    expect(yml).toMatch(/publish:\s*\n\s*provider: github\s*\n\s*owner: ruelbadua\s*\n\s*repo: leurcast-releases/)
  })
  it('clears an old repository saved in settings once, keeping the other update choices', () => {
    const db = testDb() // all migrations ran on an empty settings table; run the new one against a saved value
    db.prepare("INSERT INTO settings(key, value, updated_at) VALUES ('updates', ?, datetime('now'))").run(JSON.stringify({ auto: false, repo: 'old/place', prerelease: true }))
    db.exec(readFileSync(join(root, 'migrations/013_update_source.sql'), 'utf8'))
    expect(JSON.parse((db.prepare("SELECT value FROM settings WHERE key = 'updates'").get() as { value: string }).value)).toEqual({ auto: false, repo: '', prerelease: true })
  })
})

describe('Round 46: smart navigation, splash and naming', () => {
  it('names link targets from card titles', () => {
    expect(anchorName('Updates')).toBe('updates')
    expect(anchorName('What’s new')).toBe('whats-new')
    expect(anchorName('Song credits & CCLI')).toBe('song-credits-and-ccli')
  })
  it('the Update link opens the Updates card itself', () => {
    const top = readFileSync(join(root, 'src/renderer/src/operator/TopBar.tsx'), 'utf8')
    expect(top).toContain("openSettingsAt('application', 'updates')")
    expect(readFileSync(join(root, 'src/renderer/src/operator/UpdatesCard.tsx'), 'utf8')).toContain('<Card title="Updates" anchor="updates">')
  })
  it('the splash says Developed by (outlined Poppins Light, as before)', () => {
    const html = readFileSync(join(root, 'src/main/splash.html'), 'utf8')
    expect(html).not.toContain('M5.53 -5.66H2.85V0H1.52V-13.28') // the old "P" of POWERED
    expect(html).toContain('transform="translate(781.56 1000)"')
  })
  it('built-in samples say Service, and adding them again does not double the old Sunday ones', () => {
    expect(SAMPLE_SERVICE_NAME).toBe('Sample Service')
    expect(SAMPLE_TEMPLATE_NAME).not.toMatch(/sunday/i)
    const db = testDb()
    createPlaylist(db, { name: 'Sample Sunday service', eventName: '', serviceDate: null, isTemplate: false })
    createPlaylist(db, { name: 'Standard Sunday order (template)', eventName: '', serviceDate: null, isTemplate: true })
    expect(addSampleContent(db).playlistsAdded).toBe(0)
  })
})
