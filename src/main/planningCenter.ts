import type { SqlDb } from './migrate'
import { createSong, deleteSong, purgeSong } from './songRepo'
import { addItem, createPlaylist, deletePlaylist, purgePlaylist, updateItem } from './playlistRepo'
import { importSteps } from '@shared/planningCenter'
export { importSteps }
import {
  PCO_BASE, isPcoId, nextPage, parsePlanItems, parsePlans, parseServiceTypes, planName,
  type ImportStep, type LibrarySong, type PcoImportResult, type PcoPreviewRow, type PcoCredentials, type PcoItem, type PcoPlan, type PcoServiceType
} from '@shared/planningCenter'

/**
 * Round 55: reads service plans from Planning Center Services. Only GET requests, only to api.planningcenteronline.com, with the
 * church's Personal Access Token (HTTP Basic: application ID and secret). Redirects are not followed, every answer is size-limited,
 * and the token is never logged or shown again once saved.
 */

export class PcoError extends Error {}

const TIMEOUT_MS = 15_000
const MAX_BODY = 8 * 1024 * 1024
const MAX_PAGES = 10

export class PlanningCenter {
  constructor(private creds: () => PcoCredentials | null, private fetchFn: typeof fetch = fetch, private base = PCO_BASE) {}

  private async get(pathOrUrl: string): Promise<unknown> {
    const c = this.creds()
    if (!c) throw new PcoError('Add your Planning Center Personal Access Token first.')
    const url = pathOrUrl.startsWith('/') ? this.base + pathOrUrl : pathOrUrl
    const ctl = new AbortController()
    const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS)
    let res: Response
    try {
      res = await this.fetchFn(url, {
        headers: { Authorization: `Basic ${Buffer.from(`${c.appId}:${c.secret}`).toString('base64')}`, Accept: 'application/json', 'User-Agent': 'LeurCast' },
        redirect: 'manual', signal: ctl.signal
      })
    } catch (e) {
      clearTimeout(timer)
      throw new PcoError(ctl.signal.aborted ? 'Planning Center did not answer in time. Check the internet connection and try again.' : 'Planning Center could not be reached. Check the internet connection.')
    }
    try {
      if (res.status === 401 || res.status === 403) throw new PcoError('Planning Center did not accept the Personal Access Token. Check the application ID and secret (and that the account can see Services).')
      if (res.status === 404) throw new PcoError('Planning Center could not find that service or plan. It may have been deleted.')
      if (res.status === 429) throw new PcoError('Planning Center asks LeurCast to slow down. Wait twenty seconds and try again.')
      if (res.status < 200 || res.status >= 300) throw new PcoError(`Planning Center answered with an error (${res.status}). Try again in a moment.`)
      const len = Number(res.headers.get('content-length') ?? 0)
      if (len > MAX_BODY) throw new PcoError('Planning Center sent more than LeurCast can read at once.')
      const text = await res.text()
      if (text.length > MAX_BODY) throw new PcoError('Planning Center sent more than LeurCast can read at once.')
      try { return JSON.parse(text) } catch { throw new PcoError('Planning Center sent an answer LeurCast could not read.') }
    } finally { clearTimeout(timer) }
  }

  /** Every page of a list (at most MAX_PAGES), staying on Planning Center's API. */
  private async all(path: string): Promise<{ data: unknown[]; included: unknown[] }> {
    const data: unknown[] = [], included: unknown[] = []
    let url: string | null = path
    for (let i = 0; url && i < MAX_PAGES; i++) {
      const json = await this.get(url) as { data?: unknown; included?: unknown }
      if (Array.isArray(json.data)) data.push(...json.data)
      if (Array.isArray(json.included)) included.push(...json.included)
      url = nextPage(json)
    }
    return { data, included }
  }

  /** Checks the token (and tells which organisation it belongs to). */
  async check(): Promise<string> {
    const json = await this.get('/services/v2') as { data?: { attributes?: { name?: unknown } } }
    const name = json?.data?.attributes?.name
    return typeof name === 'string' ? name.slice(0, 120) : 'Planning Center'
  }

  async serviceTypes(): Promise<PcoServiceType[]> {
    return parseServiceTypes(await this.all('/services/v2/service_types?per_page=100&order=sequence'))
  }

  /** The coming plans first, then the last few (to import last week's service again). */
  async plans(serviceTypeId: string): Promise<PcoPlan[]> {
    if (!isPcoId(serviceTypeId)) throw new PcoError('Choose a service type.')
    const st = `/services/v2/service_types/${serviceTypeId}/plans`
    const [future, past] = await Promise.all([this.get(`${st}?filter=future&order=sort_date&per_page=15`), this.get(`${st}?filter=past&order=-sort_date&per_page=5`)])
    return [...parsePlans(future), ...parsePlans(past)]
  }

  async items(serviceTypeId: string, planId: string): Promise<PcoItem[]> {
    if (!isPcoId(serviceTypeId) || !isPcoId(planId)) throw new PcoError('Choose a plan.')
    return parsePlanItems(await this.all(`/services/v2/service_types/${serviceTypeId}/plans/${planId}/items?include=song,arrangement&per_page=100`))
  }
}

/** The songs in the library, to find the plan's songs that are already there. */
export function librarySongs(db: SqlDb): LibrarySong[] {
  return (db.prepare('SELECT id, title, ccli_number FROM songs WHERE deleted_at IS NULL').all() as { id: number; title: string; ccli_number: string | null }[])
    .map((r) => ({ id: Number(r.id), title: r.title, ccli: r.ccli_number ?? '' }))
}


export function previewRows(steps: ImportStep[]): PcoPreviewRow[] {
  return steps.map((s) => s.kind === 'song'
    ? { title: s.item.song?.title || s.item.title, kind: s.item.kind, becomes: 'library' as const, detail: s.how === 'ccli' ? 'In your library (same CCLI number)' : 'In your library (same title)' }
    : s.kind === 'new-song' ? { title: s.song.title, kind: s.item.kind, becomes: 'new' as const, detail: `New song from Planning Center's words (${s.song.sections.length} section${s.song.sections.length === 1 ? '' : 's'})` }
      : s.kind === 'repeat' ? { title: s.item.song?.title || s.item.title, kind: s.item.kind, becomes: 'new' as const, detail: 'The same new song again' }
        : { title: s.title, kind: s.item.kind, becomes: 'placeholder' as const, detail: s.reason || 'Blank slide with its title (add what it needs)' })
}

/**
 * Makes the service: new songs first, then one item per plan item in the plan's order, with the plan's notes (section, key,
 * arrangement, description) on each item. An error part-way leaves the library as it was.
 */
export function importPlan(db: SqlDb, name: string, date: string | null, items: PcoItem[], maxLines: number): PcoImportResult {
  const { steps, notes, warnings } = importSteps(items, librarySongs(db), maxLines)
  // The library's own functions each use a transaction, so they cannot share one: if anything fails part-way, what was made so
  // far is erased again, leaving the library as it was.
  const made = new Map<number, number>() // step index → new song id
  let playlistId: number | null = null
  try {
    steps.forEach((s, i) => { if (s.kind === 'new-song') made.set(i, createSong(db, s.song).id) })
    playlistId = createPlaylist(db, { name, eventName: '', serviceDate: date, isTemplate: false }).id
    steps.forEach((s, i) => {
      const songId = s.kind === 'song' ? s.songId : s.kind === 'new-song' ? made.get(i)! : s.kind === 'repeat' ? made.get(s.of)! : null
      const full = songId !== null
        ? addItem(db, playlistId!, { type: 'song', songId })
        : addItem(db, playlistId!, { type: 'slide', title: s.kind === 'placeholder' ? s.title : s.item.title, text: '', background: '#000000' })
      const note = notes.get(s.item.id)
      const added = full.items[full.items.length - 1]
      if (note && added) updateItem(db, playlistId!, added.id, { notes: note })
    })
    return { playlistId, songsAdded: made.size, blanks: steps.filter((s) => s.kind === 'placeholder').length, warnings }
  } catch (e) {
    try {
      if (playlistId !== null) { deletePlaylist(db, playlistId); purgePlaylist(db, playlistId) }
      for (const id of made.values()) { deleteSong(db, id); purgeSong(db, id) }
    } catch { /* the original error is the one worth reporting */ }
    throw e
  }
}

export const serviceName = planName
/** "2026-12-13" from Planning Center's sort date, for the service's date. */
export const planDate = (p: PcoPlan): string | null => (/^\d{4}-\d{2}-\d{2}/.test(p.sortDate) ? p.sortDate.slice(0, 10) : null)
