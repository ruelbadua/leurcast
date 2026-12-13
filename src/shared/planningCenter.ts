import { SECTION_LINE, songFromForeignText } from './foreignSongs'
import type { SongInput } from './types'

/**
 * Round 55: importing a service plan from Planning Center Services (the plan's order, and its songs with their words).
 *
 * LeurCast talks to Planning Center's API with a Personal Access Token (an application ID and a secret the church makes at
 * api.planningcenteronline.com › Personal Access Tokens), kept encrypted on this computer like the stream key. Nothing is ever
 * sent back to Planning Center: LeurCast only reads service types, plans and their items.
 *
 * This file is the part without any network: reading Planning Center's answers (JSON:API) and deciding what each plan item
 * becomes in a LeurCast service. src/main/planningCenter.ts does the requests.
 */

export const PCO_HOST = 'api.planningcenteronline.com'
export const PCO_BASE = `https://${PCO_HOST}`

export interface PcoCredentials { appId: string; secret: string }

/** Personal Access Token parts are long hex strings; anything else is a pasting mistake (spaces, quotes, the wrong field). */
export function isPcoCredentials(x: unknown): x is PcoCredentials {
  if (typeof x !== 'object' || x === null) return false
  const c = x as Record<string, unknown>
  return typeof c.appId === 'string' && /^[A-Za-z0-9_-]{16,128}$/.test(c.appId) && typeof c.secret === 'string' && /^[A-Za-z0-9_-]{16,128}$/.test(c.secret)
}

export interface PcoServiceType { id: string; name: string }
export interface PcoPlan { id: string; title: string; dates: string; sortDate: string; series: string; items: number }
export type PcoItemKind = 'song' | 'header' | 'media' | 'item'
export interface PcoSong { id: string; title: string; author: string; copyright: string; ccli: string }
export interface PcoArrangement { id: string; name: string; lyrics: string; sequence: string[] }
export interface PcoItem {
  id: string; kind: PcoItemKind; title: string; sequence: number; lengthSec: number; description: string; key: string
  song: PcoSong | null; arrangement: PcoArrangement | null
}

const isId = (x: unknown): x is string => typeof x === 'string' && /^\d{1,20}$/.test(x)
const str = (x: unknown, n = 500): string => (typeof x === 'string' ? x : typeof x === 'number' ? String(x) : '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').slice(0, n)
const one = (x: unknown, n = 200): string => str(x, n * 2).replace(/\s+/g, ' ').trim().slice(0, n)
type Resource = { type?: unknown; id?: unknown; attributes?: Record<string, unknown>; relationships?: Record<string, { data?: { type?: unknown; id?: unknown } | null }> }
const resources = (json: unknown): Resource[] => {
  const d = (json as { data?: unknown } | null)?.data
  return Array.isArray(d) ? (d as Resource[]).filter((r) => r && typeof r === 'object') : []
}

export function parseServiceTypes(json: unknown): PcoServiceType[] {
  return resources(json).filter((r) => r.type === 'ServiceType' && isId(r.id)).map((r) => ({ id: r.id as string, name: one(r.attributes?.name) || 'Service' }))
}

export function parsePlans(json: unknown): PcoPlan[] {
  return resources(json).filter((r) => r.type === 'Plan' && isId(r.id)).map((r) => {
    const a = r.attributes ?? {}
    return { id: r.id as string, title: one(a.title), dates: one(a.dates, 80), sortDate: one(a.sort_date, 40), series: one(a.series_title), items: typeof a.items_count === 'number' ? a.items_count : 0 }
  })
}

/** A plan's items in order, with each song and arrangement taken from the `included` list. */
export function parsePlanItems(json: unknown): PcoItem[] {
  const included = Array.isArray((json as { included?: unknown } | null)?.included) ? ((json as { included: Resource[] }).included) : []
  const find = (type: string, id: unknown): Resource | undefined => (isId(id) ? included.find((r) => r && r.type === type && r.id === id) : undefined)
  const kinds: PcoItemKind[] = ['song', 'header', 'media', 'item']
  return resources(json).filter((r) => r.type === 'Item' && isId(r.id)).map((r) => {
    const a = r.attributes ?? {}
    const s = find('Song', r.relationships?.song?.data?.id)
    const g = find('Arrangement', r.relationships?.arrangement?.data?.id)
    const kind = kinds.includes(a.item_type as PcoItemKind) ? (a.item_type as PcoItemKind) : 'item'
    return {
      id: r.id as string, kind, title: one(a.title) || (kind === 'header' ? 'Section' : 'Item'),
      sequence: typeof a.sequence === 'number' ? a.sequence : 0, lengthSec: typeof a.length === 'number' && a.length > 0 ? Math.round(a.length) : 0,
      description: str(a.description, 2000).trim(), key: one(a.key_name, 10),
      song: s ? { id: s.id as string, title: one(s.attributes?.title), author: one(s.attributes?.author, 500), copyright: one(s.attributes?.copyright, 500), ccli: one(s.attributes?.ccli_number, 20).replace(/\D/g, '') } : null,
      arrangement: g ? {
        id: g.id as string, name: one(g.attributes?.name), lyrics: str(g.attributes?.lyrics, 100_000),
        sequence: Array.isArray(g.attributes?.sequence) ? (g.attributes!.sequence as unknown[]).map((x) => one(x, 40)).filter(Boolean).slice(0, 60) : []
      } : null
    }
  }).sort((x, y) => x.sequence - y.sequence)
}

/** The next page of a list, only when it stays on Planning Center's API (a reply cannot send LeurCast anywhere else). */
export function nextPage(json: unknown): string | null {
  const next = (json as { links?: { next?: unknown } } | null)?.links?.next
  if (typeof next !== 'string') return null
  try { const u = new URL(next); return u.protocol === 'https:' && u.hostname === PCO_HOST && !u.username && !u.password ? u.toString() : null } catch { return null }
}

/**
 * Planning Center's lyrics put each section name on a line of its own ("VERSE 1", "Chorus", "Misc 2"). LeurCast's lyric reader
 * knows most of these by itself; the rest (Misc, Vamp, Turnaround…) become [headings] so no section is mistaken for words.
 */
export function pcoLyrics(text: string): string {
  return text.replace(/\r\n?/g, '\n').split('\n').map((line) => {
    const t = line.trim()
    if (!t || /^\[.*\]$/.test(t) || !SECTION_LINE.test(t)) return line.replace(/\s+$/, '')
    const label = t.replace(/:$/, '').toLowerCase().replace(/\s+/g, ' ').replace(/\b([a-z])/g, (c) => c.toUpperCase())
    return `[${label}]`
  }).join('\n').trim()
}

// ---------- what each plan item becomes

export interface LibrarySong { id: number; title: string; ccli: string }

export type ImportStep =
  | { kind: 'song'; item: PcoItem; songId: number; how: 'ccli' | 'title' } // already in the library
  | { kind: 'new-song'; item: PcoItem; song: SongInput } // made from the arrangement's words
  | { kind: 'repeat'; item: PcoItem; of: number } // the same new song again (the index of its 'new-song' step)
  | { kind: 'placeholder'; item: PcoItem; title: string; reason: string } // a blank slide holding the item's place

const norm = (s: string): string => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()

/**
 * Decides what each item of a plan becomes: songs already in the library are used as they are (found by CCLI number, then by
 * title), other songs are made from Planning Center's words, and everything else (welcome, prayer, the sermon, videos) gets a
 * blank slide with its title, so the service runs in the same order. Section headers are not slides: their name goes into the
 * notes of the item that follows.
 */
export function importSteps(items: PcoItem[], library: LibrarySong[], maxLines = 4): { steps: ImportStep[]; notes: Map<string, string>; warnings: string[] } {
  const steps: ImportStep[] = []
  const notes = new Map<string, string>()
  const warnings: string[] = []
  const byCcli = new Map(library.filter((s) => s.ccli).map((s) => [s.ccli.replace(/\D/g, ''), s.id]))
  const byTitle = new Map(library.map((s) => [norm(s.title), s.id]))
  const made = new Map<string, number>() // a song used twice in one plan is made once
  let header = ''
  for (const item of items) {
    if (item.kind === 'header') { header = item.title; continue }
    const note = [header ? `Section: ${header}` : '', item.key ? `Key: ${item.key}` : '', item.arrangement?.name ? `Arrangement: ${item.arrangement.name}` : '', item.description].filter(Boolean).join('\n')
    if (note) notes.set(item.id, note.slice(0, 2000))
    header = ''
    if (item.kind === 'song' && item.song) {
      const ccli = item.song.ccli
      const found = (ccli && byCcli.get(ccli)) || byTitle.get(norm(item.song.title || item.title))
      if (found) { steps.push({ kind: 'song', item, songId: found, how: ccli && byCcli.get(ccli) === found ? 'ccli' : 'title' }); continue }
      const lyrics = item.arrangement?.lyrics ? pcoLyrics(item.arrangement.lyrics) : ''
      if (lyrics) {
        try {
          const song = songFromForeignText(item.song.title || item.title, lyrics, { author: item.song.author, copyright: item.song.copyright, ccliNumber: ccli, key: /^[A-G](#|b)?m?$/.test(item.key) ? item.key : undefined, tags: 'Planning Center' }, maxLines, item.arrangement!.lyrics)
          const key = ccli || norm(song.title)
          if (made.has(key)) { steps.push({ kind: 'repeat', item, of: made.get(key) as number }); continue }
          made.set(key, steps.length)
          steps.push({ kind: 'new-song', item, song })
          continue
        } catch { /* no usable words: a placeholder below */ }
      }
      warnings.push(`“${item.song.title || item.title}” has no words in Planning Center and is not in your library: a blank slide holds its place. Add the song (for example from SongSelect) and put it there.`)
      steps.push({ kind: 'placeholder', item, title: item.song.title || item.title, reason: 'Song without words' })
      continue
    }
    if (item.kind === 'media') { steps.push({ kind: 'placeholder', item, title: item.title, reason: 'Video or media in Planning Center: add the file from the Media library' }); continue }
    steps.push({ kind: 'placeholder', item, title: item.title, reason: '' })
  }
  return { steps, notes, warnings }
}

/** A service name such as "Sunday Morning – December 13, 2026 – Advent 2". */
export function planName(serviceType: string, plan: PcoPlan): string {
  return [serviceType, plan.dates, plan.title].map((s) => s.trim()).filter(Boolean).join(' – ').slice(0, 120) || 'Planning Center service'
}

/** Requests the screen may make, checked in the main process. */
export const isPcoId = isId

// ---------- what the operator window sees

export type PcoReply<T> = { ok: true; value: T } | { ok: false; error: string }
export interface PcoStatus { hasToken: boolean; canBeStored: boolean }
export interface PcoPreviewRow { title: string; kind: PcoItemKind; becomes: 'library' | 'new' | 'placeholder'; detail: string }
export interface PcoPreview { name: string; rows: PcoPreviewRow[]; warnings: string[] }
export interface PcoImportResult { playlistId: number; songsAdded: number; blanks: number; warnings: string[] }
