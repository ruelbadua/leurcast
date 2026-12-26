/** Round 189: lists and imports that stopped at a number without saying so. */
import { describe, expect, it, vi } from 'vitest'
vi.mock('electron', () => ({ dialog: {}, app: { getPath: () => '' } }))
import { importFiles, MAX_IMPORT_FILES } from '../src/main/mediaFiles'
import { pictureFor, picturesFor, PICTURES_SHOWN } from '../src/main/mediaRepo'
import { listPresentations } from '../src/main/presentationRepo'
import { batchSongs, createSong, getSong, listSongs } from '../src/main/songRepo'
import { rowsBetween, rowTops } from '../src/renderer/src/operator/rowsInView'
import { song, testDb } from './helpers'

describe('songs', () => {
  it('lists every song, and changes many at once', async () => {
    const db = testDb(), ids = Array.from({ length: 1200 }, (_, i) => createSong(db, song({ title: `Song ${i}` })).id)
    const n = (trashed: boolean) => listSongs(db, { query: '', trashed }).length
    expect(n(false)).toBe(1200)
    // Saving or erasing a song must not read every slide of the library.
    expect(JSON.stringify(db.prepare('EXPLAIN QUERY PLAN SELECT id FROM slides WHERE section_id = ?').all(1))).toContain('idx_slides_section')
    expect(await batchSongs(db, 'purge', ids)).toBe(0) // only from Deleted
    expect(await batchSongs(db, 'delete', [...ids.slice(0, 700), 999999])).toBe(700)
    expect([n(false), n(true)]).toEqual([500, 700])
    expect(await batchSongs(db, 'restore', ids.slice(0, 100))).toBe(100)
    expect(await batchSongs(db, 'purge', ids)).toBe(600)
    expect([n(false), n(true)]).toEqual([600, 0])
    expect(getSong(db, ids[300])).toBeNull()
    expect(db.prepare('SELECT COUNT(*) AS n FROM slides WHERE song_id = ?').get(ids[300])).toEqual({ n: 0 })
  })
})

describe('the rows of a long list', () => {
  const tops = rowTops(Array.from({ length: 5000 }, (_, i) => (i % 3 ? 48 : 70)))
  it('covers what is in view wherever the list stands, with few rows', () => {
    const end = tops[5000]
    for (const top of [0, 1, 700, 5555, end / 2, end - 800, end]) {
      const { from, to } = rowsBetween(tops, top, 800)
      expect(tops[from]).toBeLessThanOrEqual(top)
      expect(tops[to]).toBeGreaterThanOrEqual(Math.min(end, top + 800))
      expect(to - from).toBeLessThan(60)
    }
    expect(rowsBetween(tops, end, 800).to).toBe(5000)
  })
  it('shows rows when the list got shorter while scrolled down', () => {
    const r = rowsBetween(tops, tops[5000] * 3, 800)
    expect(r.to).toBe(5000)
    expect(r.to - r.from).toBeGreaterThan(15)
    expect(rowsBetween([0], 0, 800)).toEqual({ from: 0, to: 0 })
  })
})

it('phone and desk find any photo or video by name', () => {
  const db = testDb()
  const cols = (db.prepare('PRAGMA table_info(media_assets)').all() as { name: string; type: string; notnull: number; dflt_value: unknown; pk: number }[]).filter((c) => c.notnull && c.dflt_value === null && !c.pk)
  const add = (name: string, mime: string, extra: Record<string, unknown> = {}): void => {
    const v: Record<string, unknown> = { ...Object.fromEntries(cols.map((c) => [c.name, /INT|REAL/.test(c.type) ? 0 : `${c.name}-${name}`])), kind: mime.split('/')[0], display_name: name, mime, ...extra }
    db.prepare(`INSERT INTO media_assets (${Object.keys(v).join()}) VALUES (${Object.keys(v).map(() => '?').join()})`).run(...(Object.values(v) as string[]))
  }
  add('Old choir 50% photo', 'image/png'); add('Hidden choir', 'image/png', { owner: 'pptx' }); add('Choir song', 'audio/mpeg')
  for (let i = 0; i < 200; i++) add(`Picture ${i}`, i % 2 ? 'image/png' : 'video/mp4')
  const all = picturesFor(db)
  expect([all.total, all.list.length, all.list[0].name]).toEqual([201, PICTURES_SHOWN, 'Picture 199'])
  const one = picturesFor(db, ' photo CHOIR ')
  expect(one).toMatchObject({ total: 1, list: [{ name: 'Old choir 50% photo', kind: 'image' }] })
  expect(picturesFor(db, '50%').total).toBe(1)
  expect(picturesFor(db, '_').total).toBe(0)
  expect(pictureFor(db, one.list[0].id)?.name).toBe('Old choir 50% photo') // not among the newest, and still allowed
  expect(pictureFor(db, one.list[0].id + 1)).toBeNull()
})

it('presentations are all listed, and an import says what it left out', async () => {
  const db = testDb()
  const put = db.prepare("INSERT INTO presentations (title, created_at, updated_at) VALUES (?, 'x', 'x')")
  for (let i = 0; i < 520; i++) put.run(`Deck ${i}`)
  expect(listPresentations(db, { query: 'Deck', templates: false, trashed: false })).toHaveLength(520)
  const r = await importFiles(db, {} as Parameters<typeof importFiles>[1], Array.from({ length: MAX_IMPORT_FILES + 3 }, (_, i) => `/nowhere/${i}.zzz`))
  expect(r.errors[0]).toBe('Only the first 5000 of 5003 files were brought in. Import the others after this.')
  expect(r.errors).toHaveLength(5001)
})
