// Round 55: Planning Center Services import, against Planning Center's JSON:API shapes and a local stand-in for its server.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createServer, type IncomingMessage, type Server } from 'node:http'
import { song, testDb } from './helpers'
import { createSong, getSong } from '../src/main/songRepo'
import { getPlaylist } from '../src/main/playlistRepo'
import { PlanningCenter, importPlan, librarySongs, planDate, previewRows } from '../src/main/planningCenter'
import {
  importSteps, isPcoCredentials, nextPage, parsePlanItems, parsePlans, parseServiceTypes, pcoLyrics, planName
} from '../src/shared/planningCenter'
import { FEATURES, PLAN_FEATURES } from '../src/shared/license'

const LYRICS = 'VERSE 1\nAmazing grace how sweet the sound\nThat saved a wretch like me\n\nCHORUS\nMy chains are gone\nI\'ve been set free\n\nMisc 1\nOh oh oh'
const ITEMS = {
  data: [
    { type: 'Item', id: '11', attributes: { title: 'Pre-service', item_type: 'header', sequence: 0 }, relationships: { song: { data: null }, arrangement: { data: null } } },
    { type: 'Item', id: '12', attributes: { title: 'Welcome', item_type: 'item', sequence: 1, length: 120, description: 'Pastor John' }, relationships: { song: { data: null }, arrangement: { data: null } } },
    { type: 'Item', id: '13', attributes: { title: 'Amazing Grace (My Chains Are Gone)', item_type: 'song', sequence: 2, key_name: 'G' }, relationships: { song: { data: { type: 'Song', id: '501' } }, arrangement: { data: { type: 'Arrangement', id: '601' } } } },
    { type: 'Item', id: '14', attributes: { title: 'Cornerstone', item_type: 'song', sequence: 3 }, relationships: { song: { data: { type: 'Song', id: '502' } }, arrangement: { data: { type: 'Arrangement', id: '602' } } } },
    { type: 'Item', id: '15', attributes: { title: 'New Song', item_type: 'song', sequence: 4 }, relationships: { song: { data: { type: 'Song', id: '503' } }, arrangement: { data: null } } },
    { type: 'Item', id: '16', attributes: { title: 'Announcements video', item_type: 'media', sequence: 5 }, relationships: { song: { data: null }, arrangement: { data: null } } },
    { type: 'Item', id: '17', attributes: { title: 'Amazing Grace (reprise)', item_type: 'song', sequence: 6 }, relationships: { song: { data: { type: 'Song', id: '501' } }, arrangement: { data: { type: 'Arrangement', id: '601' } } } }
  ],
  included: [
    { type: 'Song', id: '501', attributes: { title: 'Amazing Grace (My Chains Are Gone)', author: 'Chris Tomlin, John Newton', copyright: '2006 sixsteps Music', ccli_number: 4768151 } },
    { type: 'Song', id: '502', attributes: { title: 'Cornerstone', author: 'Hillsong', copyright: '2011 Hillsong', ccli_number: 6158927 } },
    { type: 'Song', id: '503', attributes: { title: 'Brand New Song', author: '', copyright: '', ccli_number: null } },
    { type: 'Arrangement', id: '601', attributes: { name: 'Default', lyrics: LYRICS, sequence: ['Verse 1', 'Chorus'] } },
    { type: 'Arrangement', id: '602', attributes: { name: 'Acoustic', lyrics: 'VERSE 1\nMy hope is built', sequence: [] } }
  ],
  links: { next: null }
}

describe('reading Planning Center', () => {
  it('reads service types, plans and items (with songs and arrangements)', () => {
    expect(parseServiceTypes({ data: [{ type: 'ServiceType', id: '7', attributes: { name: 'Sunday Morning' } }, { type: 'Other', id: '8' }, { type: 'ServiceType', id: 'x' }] })).toEqual([{ id: '7', name: 'Sunday Morning' }])
    expect(parsePlans({ data: [{ type: 'Plan', id: '900', attributes: { title: 'Advent 2', dates: 'December 13, 2026', sort_date: '2026-12-13T10:00:00Z', series_title: 'Advent', items_count: 7 } }] }))
      .toEqual([{ id: '900', title: 'Advent 2', dates: 'December 13, 2026', sortDate: '2026-12-13T10:00:00Z', series: 'Advent', items: 7 }])
    const items = parsePlanItems(ITEMS)
    expect(items.map((i) => i.kind)).toEqual(['header', 'item', 'song', 'song', 'song', 'media', 'song'])
    expect(items[2].song).toEqual({ id: '501', title: 'Amazing Grace (My Chains Are Gone)', author: 'Chris Tomlin, John Newton', copyright: '2006 sixsteps Music', ccli: '4768151' })
    expect(items[2].arrangement?.sequence).toEqual(['Verse 1', 'Chorus'])
    expect(items[4].arrangement).toBeNull()
    expect(parsePlanItems({ data: 'nope' })).toEqual([])
    expect(parsePlanItems(null)).toEqual([])
  })
  it('only follows next pages on Planning Center\'s own API', () => {
    expect(nextPage({ links: { next: 'https://api.planningcenteronline.com/services/v2/x?offset=25' } })).toBe('https://api.planningcenteronline.com/services/v2/x?offset=25')
    expect(nextPage({ links: { next: 'https://evil.example/steal' } })).toBeNull()
    expect(nextPage({ links: { next: 'http://api.planningcenteronline.com/x' } })).toBeNull()
    expect(nextPage({ links: { next: 'https://user:pw@api.planningcenteronline.com/x' } })).toBeNull()
    expect(nextPage({})).toBeNull()
  })
  it('turns its section names into headings LeurCast knows', () => {
    expect(pcoLyrics(LYRICS)).toBe('[Verse 1]\nAmazing grace how sweet the sound\nThat saved a wretch like me\n\n[Chorus]\nMy chains are gone\nI\'ve been set free\n\n[Misc 1]\nOh oh oh')
  })
  it('accepts only plausible tokens', () => {
    expect(isPcoCredentials({ appId: 'a'.repeat(64), secret: 'b'.repeat(64) })).toBe(true)
    expect(isPcoCredentials({ appId: 'short', secret: 'b'.repeat(64) })).toBe(false)
    expect(isPcoCredentials({ appId: 'a'.repeat(64) + ' ', secret: 'b'.repeat(64) })).toBe(false)
  })
  it('is a Pro feature', () => {
    expect(FEATURES.planningCenter.tier).toBe('pro')
    expect(PLAN_FEATURES.pro).toContain('planningCenter')
    expect(PLAN_FEATURES.free).not.toContain('planningCenter')
  })
})

describe('what each item becomes', () => {
  const items = parsePlanItems(ITEMS)
  it('uses library songs (by CCLI number, then title), makes the others, and holds the place of the rest', () => {
    const { steps, notes, warnings } = importSteps(items, [{ id: 40, title: 'Cornerstone', ccli: '' }, { id: 41, title: 'Other', ccli: '4768151' }])
    expect(steps.map((s) => s.kind)).toEqual(['placeholder', 'song', 'song', 'placeholder', 'placeholder', 'song'])
    expect(steps[1]).toMatchObject({ songId: 41, how: 'ccli' })
    expect(steps[2]).toMatchObject({ songId: 40, how: 'title' })
    expect(steps[3]).toMatchObject({ kind: 'placeholder', title: 'Brand New Song', reason: 'Song without words' })
    expect(steps[4]).toMatchObject({ kind: 'placeholder', title: 'Announcements video' })
    expect(notes.get('12')).toBe('Section: Pre-service\nPastor John') // the header goes into the next item's notes
    expect(notes.get('13')).toBe('Key: G\nArrangement: Default')
    expect(warnings).toHaveLength(1)
    expect(warnings[0]).toMatch(/Brand New Song.*no words/)
  })
  it('makes a new song once, even when the plan uses it twice', () => {
    const { steps } = importSteps(items, [])
    const newIdx = steps.findIndex((s) => s.kind === 'new-song')
    const songStep = steps[newIdx]
    expect(songStep.kind === 'new-song' && songStep.song).toMatchObject({ title: 'Amazing Grace (My Chains Are Gone)', ccliNumber: '4768151', key: 'G', tags: 'Planning Center' })
    if (songStep.kind === 'new-song') expect(songStep.song.sections.map((s) => s.label)).toEqual(['Verse 1', 'Chorus', 'Misc 1'])
    expect(steps.at(-1)).toMatchObject({ kind: 'repeat', of: newIdx })
    expect(previewRows(steps).map((r) => r.becomes)).toEqual(['placeholder', 'new', 'new', 'placeholder', 'placeholder', 'new'])
  })
  it('names the service after the plan', () => {
    const plan = { id: '900', title: 'Advent 2', dates: 'December 13, 2026', sortDate: '2026-12-13T10:00:00Z', series: '', items: 7 }
    expect(planName('Sunday Morning', plan)).toBe('Sunday Morning – December 13, 2026 – Advent 2')
    expect(planDate(plan)).toBe('2026-12-13')
  })
})

describe('against a stand-in Planning Center server', () => {
  const APP = 'a1'.repeat(16), SECRET = 'b2'.repeat(16)
  const seen: { url: string; auth: string }[] = []
  let server: Server
  let base = ''
  beforeAll(async () => {
    server = createServer((req: IncomingMessage, res) => {
      seen.push({ url: req.url ?? '', auth: req.headers.authorization ?? '' })
      const ok = req.headers.authorization === `Basic ${Buffer.from(`${APP}:${SECRET}`).toString('base64')}`
      if (!ok) { res.writeHead(401); res.end('{"errors":[{"status":"401"}]}'); return }
      const u = new URL(req.url ?? '/', 'http://x')
      const send = (o: unknown) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)) }
      if (u.pathname === '/services/v2') return send({ data: { type: 'Organization', id: '1', attributes: { name: 'Grace Church' } } })
      if (u.pathname === '/services/v2/service_types') {
        // Two pages: the second is only reachable through links.next (on the real host, so this stand-in is never asked for it).
        return send({ data: [{ type: 'ServiceType', id: '7', attributes: { name: 'Sunday Morning' } }], links: { next: 'https://evil.example/page2' } })
      }
      if (u.pathname === '/services/v2/service_types/7/plans') {
        const future = u.searchParams.get('filter') === 'future'
        return send({ data: [{ type: 'Plan', id: future ? '900' : '899', attributes: { title: future ? 'Advent 2' : 'Advent 1', dates: future ? 'December 13, 2026' : 'December 6, 2026', sort_date: future ? '2026-12-13T10:00:00Z' : '2026-12-06T10:00:00Z' } }] })
      }
      if (u.pathname === '/services/v2/service_types/7/plans/900/items') return send(ITEMS)
      if (u.pathname === '/redirect') { res.writeHead(302, { Location: 'https://evil.example/' }); res.end(); return }
      res.writeHead(404); res.end()
    })
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()))
    base = `http://127.0.0.1:${(server.address() as { port: number }).port}`
  })
  afterAll(() => { server.close() })

  it('reads with the token, and never follows a page off Planning Center\'s host', async () => {
    const pco = new PlanningCenter(() => ({ appId: APP, secret: SECRET }), fetch, base)
    expect(await pco.check()).toBe('Grace Church')
    expect(await pco.serviceTypes()).toEqual([{ id: '7', name: 'Sunday Morning' }])
    const plans = await pco.plans('7')
    expect(plans.map((p) => p.title)).toEqual(['Advent 2', 'Advent 1'])
    const items = await pco.items('7', '900')
    expect(items).toHaveLength(7)
    expect(seen.find((s) => s.url.includes('/items'))?.url).toContain('include=song,arrangement')
    expect(seen.every((s) => !s.url.includes('evil'))).toBe(true)
  })
  it('says plainly when the token is wrong, a plan is gone, or there is no token', async () => {
    await expect(new PlanningCenter(() => ({ appId: APP, secret: 'c3'.repeat(16) }), fetch, base).check()).rejects.toThrow(/did not accept the Personal Access Token/)
    await expect(new PlanningCenter(() => ({ appId: APP, secret: SECRET }), fetch, base).items('7', '12345')).rejects.toThrow(/could not find/)
    await expect(new PlanningCenter(() => null, fetch, base).check()).rejects.toThrow(/Personal Access Token first/)
    await expect(new PlanningCenter(() => ({ appId: APP, secret: SECRET }), fetch, base).plans('7/../../x')).rejects.toThrow(/service type/)
  })
  it('does not follow redirects', async () => {
    const pco = new PlanningCenter(() => ({ appId: APP, secret: SECRET }), fetch, base) as unknown as { get(p: string): Promise<unknown> }
    await expect(pco.get('/redirect')).rejects.toThrow(/error \(302\)/)
  })
  it('imports a plan as a new service in one go', async () => {
    const db = testDb()
    const existing = createSong(db, song({ title: 'Cornerstone', ccliNumber: '6158927' }))
    const pco = new PlanningCenter(() => ({ appId: APP, secret: SECRET }), fetch, base)
    const items = await pco.items('7', '900')
    const r = importPlan(db, 'Sunday Morning – December 13, 2026 – Advent 2', '2026-12-13', items, 4)
    expect(r.songsAdded).toBe(1)
    expect(r.blanks).toBe(3)
    const pl = getPlaylist(db, r.playlistId)!
    expect(pl).toMatchObject({ name: 'Sunday Morning – December 13, 2026 – Advent 2', serviceDate: '2026-12-13' })
    expect(pl.items.map((i) => i.type)).toEqual(['slide', 'song', 'song', 'slide', 'slide', 'song'])
    expect(pl.items.map((i) => i.title)).toEqual(['Welcome', 'Amazing Grace (My Chains Are Gone)', 'Cornerstone', 'Brand New Song', 'Announcements video', 'Amazing Grace (My Chains Are Gone)'])
    expect(pl.items[2].refId).toBe(existing.id) // the library's own copy, by CCLI number
    expect(pl.items[1].refId).toBe(pl.items[5].refId) // the same new song twice
    expect(pl.items[0].notes).toBe('Section: Pre-service\nPastor John')
    const made = getSong(db, pl.items[1].refId!)!
    expect(made.sections.map((s) => s.label)).toEqual(['Verse 1', 'Chorus', 'Misc 1'])
    expect(librarySongs(db)).toHaveLength(2)
  })
})
