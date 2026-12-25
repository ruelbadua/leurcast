/**
 * Round 69: storage cleanup. Removes LeurCast's own copies of pictures and videos that nothing uses any more (not a song,
 * a slide, a presentation, a template or theme, a service order, a setting, nor the media library), once they have stayed
 * unused for 30 days. Pure rules here; reading the library and deleting files is in src/main/storageCleanup.ts.
 *
 * What counts:
 * - slide pictures kept with imported presentations (outside the media library) that no presentation uses any more;
 * - files in the media library's Deleted view, 30 days after they were deleted, when nothing uses them;
 * - files left in the media folder that the library does not know at all (an import that stopped half-way, a replaced file);
 * - thumbnails of files that are gone (made again when needed, so they go at once).
 * Files in the media library (not deleted) are never removed, used or not.
 */
export const CLEANUP_GRACE_DAYS = 30
const DAY = 24 * 60 * 60 * 1000

export interface CleanupSettings { auto: boolean }
export const DEFAULT_CLEANUP: CleanupSettings = { auto: true }
export const isCleanupSettings = (x: unknown): x is CleanupSettings =>
  typeof x === 'object' && x !== null && typeof (x as Record<string, unknown>).auto === 'boolean'

/**
 * Every media id mentioned in stored text (JSON of slides, presentations, themes, settings, countdown designs…). Generous on
 * purpose: any key ending in "assetId"/"AssetId" or named mediaId, plus media://asset/N links. A number that only looks like
 * a reference keeps a file; it never removes one.
 */
const REF_RE = /"(?:[A-Za-z]*[aA]ssetId|mediaId|videoId|imageId|audioId|posterId)"\s*:\s*(\d+)|media:\/\/(?:asset|thumb)\/(\d+)|"a-(\d{1,12})"/g
export function collectRefIds(text: string, into = new Set<number>()): Set<number> {
  for (const m of text.matchAll(REF_RE)) into.add(Number(m[1] ?? m[2] ?? m[3])) // Round 174: "a-12", an imported motion loop
  return into
}

export interface CleanupAsset { id: number; name: string; fileName: string; thumb: string | null; owner: 'slides' | null; deletedAt: number | null; bytes: number }
export interface DiskFile { name: string; bytes: number }
export type CleanupKind = 'slidePicture' | 'deleted' | 'stray' | 'thumb'
export interface CleanupItem { key: string; kind: CleanupKind; label: string; bytes: number; assetId?: number; file?: string; since: number; readyAt: number }
export interface CleanupPlan { ready: CleanupItem[]; waiting: CleanupItem[]; seen: Record<string, number> }

/**
 * What can go now (unused for 30 days), what is waiting (unused, but not yet for 30 days), and the updated "first seen
 * unused" times. `seen` remembers when each thing was first found unused; anything used again is forgotten, so its 30 days
 * start over if it becomes unused later.
 */
export function planCleanup(input: {
  assets: CleanupAsset[]; used: Set<number>; files: DiskFile[]; thumbs: string[]; seen: Record<string, number>; now: number; graceDays?: number
}): CleanupPlan {
  const grace = (input.graceDays ?? CLEANUP_GRACE_DAYS) * DAY
  const seen: Record<string, number> = {}
  const ready: CleanupItem[] = []
  const waiting: CleanupItem[] = []
  const add = (it: Omit<CleanupItem, 'readyAt' | 'since'>, since: number, now = input.now): void => {
    const item = { ...it, since, readyAt: since + grace }
    ;(item.readyAt <= now ? ready : waiting).push(item)
  }
  const first = (key: string): number => { const t = input.seen[key]; const v = typeof t === 'number' && t <= input.now ? t : input.now; seen[key] = v; return v }
  const known = new Set<string>()
  const knownThumbs = new Set<string>()
  for (const a of input.assets) {
    known.add(a.fileName)
    if (a.thumb) knownThumbs.add(a.thumb.split(/[\\/]/).pop() ?? a.thumb)
    if (input.used.has(a.id)) continue
    if (a.deletedAt !== null) {
      // The 30 days count from the day it was deleted (the Deleted view shows it until then).
      add({ key: `asset:${a.id}`, kind: 'deleted', label: a.name, bytes: a.bytes, assetId: a.id }, Math.min(a.deletedAt, input.now))
    } else if (a.owner === 'slides') {
      add({ key: `asset:${a.id}`, kind: 'slidePicture', label: a.name, bytes: a.bytes, assetId: a.id }, first(`asset:${a.id}`))
    }
  }
  for (const f of input.files) {
    if (known.has(f.name)) continue
    if (f.name.startsWith('.') && !/^\.restore-.*\.partial$/.test(f.name)) continue // only our own half-written restores
    add({ key: `file:${f.name}`, kind: 'stray', label: f.name, bytes: f.bytes, file: f.name }, first(`file:${f.name}`))
  }
  for (const t of input.thumbs) {
    if (knownThumbs.has(t)) continue
    ready.push({ key: `thumb:${t}`, kind: 'thumb', label: t, bytes: 0, file: t, since: input.now, readyAt: input.now })
  }
  return { ready, waiting, seen }
}

export interface CleanupSummary { count: number; bytes: number }
export const summarize = (items: CleanupItem[]): CleanupSummary => ({ count: items.filter((i) => i.kind !== 'thumb').length, bytes: items.reduce((a, b) => a + b.bytes, 0) })

export interface CleanupStatus {
  auto: boolean
  lastRunAt: number | null
  lastRemoved: CleanupSummary | null
  ready: CleanupSummary
  waiting: CleanupSummary
  nextReadyAt: number | null // when the next waiting file becomes removable
  items: { kind: CleanupKind; label: string; bytes: number; readyAt: number }[] // ready first, then waiting (at most 200)
  usage?: DiskUsage // Round 70
}

/**
 * Round 70: how much disk the media folder uses, by kind, measured from the files themselves (a missing file counts 0).
 * `other` is what the library does not know (stray files, half-written restores).
 */
export interface DiskUsage { library: number; slides: number; deleted: number; thumbs: number; other: number; total: number; free: number | null }
export function diskUsage(input: { assets: Pick<CleanupAsset, 'fileName' | 'owner' | 'deletedAt'>[]; files: DiskFile[]; thumbBytes: number; free?: number | null }): DiskUsage {
  const size = new Map(input.files.map((f) => [f.name, f.bytes]))
  const u: DiskUsage = { library: 0, slides: 0, deleted: 0, thumbs: Math.max(0, input.thumbBytes), other: 0, total: 0, free: input.free ?? null }
  const counted = new Set<string>()
  for (const a of input.assets) {
    if (counted.has(a.fileName)) continue
    counted.add(a.fileName)
    const b = size.get(a.fileName) ?? 0
    if (a.deletedAt !== null) u.deleted += b
    else if (a.owner === 'slides') u.slides += b
    else u.library += b
  }
  for (const f of input.files) if (!counted.has(f.name)) u.other += f.bytes
  u.total = u.library + u.slides + u.deleted + u.thumbs + u.other
  return u
}
