import { create } from 'zustand'
import { COUNTDOWN_PROP } from '@shared/overlays'
import { isActive } from '@shared/stream'
import { needsRehearsal, partOf, resumeStep, tutorialOf, type CheckId, type Done, type Tutorial } from '@shared/tutorials'
import { useBible } from './bibleStore'
import { useControl } from './controlStore'
import { screenNow } from './helpStore'
import { useOverlays } from './overlayStore'
import { usePresentations } from './presentationStore'
import { QUICK_LOWER_ID } from './QuickShow'
import { useOperator } from './store'

/** Round 212: guided tutorials: which one is running, what is finished, and how LeurCast sees that a step is done. It only looks; it never presses. */

/** The app at one moment, as far as the steps ask about it. */
export interface Snap {
  songs: Set<number>; songId: number | null; songSlides: number; selected: string | null
  services: Set<number>; serviceId: number | null; items: { id: number; type: string }[]
  rehearsal: boolean; live: string | null; black: boolean; words: boolean; frozen: boolean
  bible: boolean; chapter: boolean; verse: boolean; message: boolean; countdown: boolean; audience: boolean; stage: boolean; phone: boolean; phones: number
  presentations: Set<number>; presentationId: number | null; slide: string | null; objects: number; background: string
  recording: boolean; camera: string; obs: boolean; readers: number
}
export function snapNow(): Snap {
  const s = useOperator.getState(), b = useBible.getState(), o = useOverlays.getState().state, p = usePresentations.getState(), c = useControl.getState()
  const slide = p.pres?.slides.find((x) => x.id === s.selectedId) ?? null
  return {
    songs: new Set(s.songs.map((x) => x.id)), songId: s.song?.id ?? null, songSlides: s.mode === 'songs' ? s.song?.sections.reduce((n, x) => n + x.slides.length, 0) ?? 0 : 0, selected: s.selectedId,
    services: new Set(s.playlists.map((x) => x.id)), serviceId: s.playlist?.id ?? null, items: s.playlist?.items.map((i) => ({ id: i.id, type: i.type })) ?? [],
    rehearsal: s.live.rehearsal, live: s.live.current?.id ?? null, black: s.live.black, words: !s.live.textCleared, frozen: !!s.live.frozen,
    bible: b.translations.length > 0, chapter: !!b.nav, verse: !!s.live.current && s.live.current.id in b.verseOf,
    message: o.messages.some((m) => m.key === QUICK_LOWER_ID), countdown: o.props.includes(COUNTDOWN_PROP),
    audience: s.audience.open, stage: s.stage.open, phone: !!s.settings.network?.remoteEnabled, phones: c.network?.sessions ?? 0,
    presentations: new Set(p.list.map((x) => x.id)), presentationId: p.pres?.id ?? null, slide: slide?.id ?? null, objects: slide?.elements.length ?? 0, background: slide ? JSON.stringify([slide.background, slide.media]) : '',
    recording: c.record.state === 'recording', camera: s.settings.camera?.stream.layout ?? 'off', obs: !!s.settings.network?.outputEnabled, readers: c.network?.feedReaders ?? 0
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
  'phone-on': (n) => n.phone, 'phone-in': (n) => n.phones > 0,
  'presentation-added': (n, _s, f) => fresh(n.presentationId, f.presentations), 'object-added': (n, s) => n.slide !== null && n.slide === s.slide && n.objects > s.objects,
  'background-changed': (n, s) => n.slide !== null && n.slide === s.slide && n.background !== s.background,
  'recording-on': (n) => n.recording, 'recording-off': (n) => !n.recording, 'camera-changed': (n, _s, f) => n.camera !== f.camera, 'camera-back': (n, _s, f) => n.camera === f.camera,
  'obs-on': (n) => n.obs, 'obs-reads': (n) => n.readers > 0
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

/** Round 221: the step where each tutorial was left, until it is finished. On this computer, as the list of finished ones. */
const AT = 'leurcast.tutorialsAt'
const loadAt = (): Record<string, number> => {
  try {
    const x: unknown = JSON.parse(localStorage.getItem(AT) ?? '{}')
    return typeof x === 'object' && x !== null && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).filter(([k, v]) => { const t = tutorialOf(k); return !!t && Number.isInteger(v) && v > 0 && v < t.steps.length })) : {}
  } catch { return {} }
}
/** The step to go on with. A step whose part is in a window that is closed by now goes back to one that can be reached. */
function goOnAt(t: Tutorial, left: number): number {
  let at = resumeStep(t, left, useOperator.getState().live.rehearsal)
  const from = needsRehearsal(t, at) ? t.steps.findIndex((s) => s.done?.t === 'check' && s.done.id === 'rehearsal-on') : 0
  while (at > from) { const p = t.steps[at].point; if (!p || partOf(p)?.place || findPart(p)) break; at-- }
  return at
}

interface TutorialState {
  /** The tutorial that is running; `at` is the number of the step, and steps.length is the last card ("Well done"). */
  now: { t: Tutorial; at: number; /** came here with Back: then it waits for Next */ back: boolean; first: Snap; step: Snap } | null
  done: string[]
  /** The step where a tutorial was left (from 1 up; the first step is not remembered). */
  left: Record<string, number>
  /** `goOn`: at the step where it was left, else at the first one. */
  start: (id: string, goOn?: boolean) => void
  go: (d: 1 | -1) => void
  stop: () => void
}
export const useTutorial = create<TutorialState>((set, get) => ({
  now: null, done: load(), left: loadAt(),
  start: (id, goOn = false) => { const t = tutorialOf(id); if (!t) return; const s = snapNow(); set({ now: { t, at: goOn ? goOnAt(t, get().left[id] ?? 0) : 0, back: false, first: s, step: s } }) },
  go: (d) => {
    const n = get().now
    if (!n) return
    const at = Math.max(0, Math.min(n.t.steps.length, n.at + d))
    const { [n.t.id]: _was, ...left } = get().left
    if (at > 0 && at < n.t.steps.length) left[n.t.id] = at
    set({ now: { ...n, at, back: d < 0, step: snapNow() }, left })
    try { localStorage.setItem(AT, JSON.stringify(left)) } catch { /* not remembered */ }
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
