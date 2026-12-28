import { create } from 'zustand'
import { COUNTDOWN_PROP } from '@shared/overlays'
import { isActive } from '@shared/stream'
import { partOf, tutorialOf, type CheckId, type Done, type Tutorial } from '@shared/tutorials'
import { useBible } from './bibleStore'
import { useControl } from './controlStore'
import { screenNow } from './helpStore'
import { useOverlays } from './overlayStore'
import { QUICK_LOWER_ID } from './QuickShow'
import { useOperator } from './store'

/** Round 212: guided tutorials: which one is running, what is finished, and how LeurCast sees that a step is done. It only looks; it never presses. */

/** The app at one moment, as far as the steps ask about it. */
export interface Snap {
  songs: Set<number>; songId: number | null; songSlides: number; selected: string | null
  services: Set<number>; serviceId: number | null; items: { id: number; type: string }[]
  rehearsal: boolean; live: string | null; black: boolean; words: boolean; frozen: boolean
  bible: boolean; chapter: boolean; verse: boolean; message: boolean; countdown: boolean; audience: boolean; stage: boolean; phone: boolean; phones: number
}
export function snapNow(): Snap {
  const s = useOperator.getState(), b = useBible.getState(), o = useOverlays.getState().state
  return {
    songs: new Set(s.songs.map((x) => x.id)), songId: s.song?.id ?? null, songSlides: s.mode === 'songs' ? s.song?.sections.reduce((n, x) => n + x.slides.length, 0) ?? 0 : 0, selected: s.selectedId,
    services: new Set(s.playlists.map((x) => x.id)), serviceId: s.playlist?.id ?? null, items: s.playlist?.items.map((i) => ({ id: i.id, type: i.type })) ?? [],
    rehearsal: s.live.rehearsal, live: s.live.current?.id ?? null, black: s.live.black, words: !s.live.textCleared, frozen: !!s.live.frozen,
    bible: b.translations.length > 0, chapter: !!b.nav, verse: !!s.live.current && s.live.current.id in b.verseOf,
    message: o.messages.some((m) => m.key === QUICK_LOWER_ID), countdown: o.props.includes(COUNTDOWN_PROP),
    audience: s.audience.open, stage: s.stage.open, phone: !!s.settings.network?.remoteEnabled, phones: useControl.getState().network?.sessions ?? 0
  }
}
/** New since then: not in the list there was, and newer than all of it (the list can be shortened by a search). */
const fresh = (id: number | null, had: Set<number>): boolean => id !== null && !had.has(id) && id > Math.max(0, ...had)
const more = (n: Snap, first: Snap, type: string): boolean => n.items.filter((i) => i.type === type).length > (first.serviceId === n.serviceId ? first.items.filter((i) => i.type === type).length : 0)

/** `step`: when the step began; `first`: when the tutorial began (a person who is one step ahead is not asked to do it again). */
const CHECKS: Record<CheckId, (n: Snap, step: Snap, first: Snap) => boolean> = {
  'song-added': (n, _s, f) => fresh(n.songId, f.songs), 'song-open': (n) => n.songSlides > 1, 'slide-picked': (n, s) => n.selected !== null && n.selected !== s.selected,
  'service-added': (n, _s, f) => fresh(n.serviceId, f.services), 'item-song': (n, _s, f) => more(n, f, 'song'), 'item-slide': (n, _s, f) => more(n, f, 'slide'),
  'order-changed': (n, s) => n.items.length > 1 && n.items.length === s.items.length && n.items.some((i, k) => i.id !== s.items[k].id),
  'rehearsal-on': (n) => n.rehearsal, 'rehearsal-off': (n) => !n.rehearsal, 'live-on': (n) => n.live !== null, 'live-moved': (n, s) => n.live !== null && n.live !== s.live, 'live-off': (n) => n.live === null,
  'words-off': (n) => !n.words, 'words-on': (n) => n.words, 'black-on': (n) => n.black, 'black-off': (n) => !n.black, 'freeze-on': (n) => n.frozen, 'freeze-off': (n) => !n.frozen,
  'bible-ready': (n) => n.bible, 'chapter-open': (n) => n.chapter, 'verse-live': (n) => n.verse, 'message-on': (n) => n.message, 'message-off': (n) => !n.message,
  'countdown-on': (n) => n.countdown, 'countdown-off': (n) => !n.countdown, 'audience-open': (n) => n.audience, 'stage-open': (n) => n.stage, 'screens-closed': (n) => !n.audience && !n.stage,
  'phone-on': (n) => n.phone, 'phone-in': (n) => n.phones > 0
}

const shows = (el: Element): boolean => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && el.getClientRects().length > 0 }
export function findPart(id: string | null): HTMLElement | null {
  for (const s of (id && partOf(id)?.at) || []) for (const el of document.querySelectorAll<HTMLElement>(s)) if (shows(el)) return el
  return null
}
export function isDone(d: Done, now: Snap, step: Snap, first: Snap): boolean {
  switch (d.t) {
    case 'at': return screenNow() === d.place
    case 'see': return !!findPart(d.part)
    case 'gone': return !findPart(d.part)
    case 'typed': { const el = findPart(d.part) as HTMLInputElement | null; return !!el?.value?.trim() }
    case 'check': return CHECKS[d.id as CheckId]?.(now, step, first) ?? false
  }
}

const KEY = 'leurcast.tutorialsDone'
const load = (): string[] => { try { const x: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(x) ? x.filter((i): i is string => typeof i === 'string') : [] } catch { return [] } }

interface TutorialState {
  /** The tutorial that is running; `at` is the number of the step, and steps.length is the last card ("Well done"). */
  now: { t: Tutorial; at: number; /** came here with Back: then it waits for Next */ back: boolean; first: Snap; step: Snap } | null
  done: string[]
  start: (id: string) => void
  go: (d: 1 | -1) => void
  stop: () => void
}
export const useTutorial = create<TutorialState>((set, get) => ({
  now: null, done: load(),
  start: (id) => { const t = tutorialOf(id); if (!t) return; const s = snapNow(); set({ now: { t, at: 0, back: false, first: s, step: s } }) },
  go: (d) => {
    const n = get().now
    if (!n) return
    const at = Math.max(0, Math.min(n.t.steps.length, n.at + d))
    set({ now: { ...n, at, back: d < 0, step: snapNow() } })
    if (at === n.t.steps.length && !get().done.includes(n.t.id)) {
      const done = [...get().done, n.t.id]
      set({ done })
      try { localStorage.setItem(KEY, JSON.stringify(done)) } catch { /* not remembered */ }
    }
  },
  stop: () => set({ now: null })
}))

/** Why a tutorial should not start now, or null. Practice does not belong in the middle of a service. */
export function whyNotNow(): string | null {
  const s = useOperator.getState(), st = useControl.getState().stream
  if (st && isActive(st)) return 'The stream is running. Practise after the service.'
  if (s.live.current && !s.live.rehearsal) return 'Something is on the screen now. Practise after the service, or press End Live first.'
  return null
}
