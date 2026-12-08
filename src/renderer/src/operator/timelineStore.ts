import { create } from 'zustand'
import { dueCues, itemOfSlide, recordStep, sortCues, timelineKey, type TimelineCue } from '@shared/timeline'
import type { Slide } from '@shared/types'
import { can } from '@shared/license'
import { setSlideLiveHook, useOperator } from './store'
import { useLicense } from './licenseStore'

/**
 * Round 56: runs the timeline cues of service items in the operator window. A timeline starts when its item's first slide goes
 * live and stops when a slide of another item goes live, when the screen is cleared, or with Stop. Recording works the same way:
 * the first slide starts the clock and every slide change after it (Next, a clicker, the phone) is kept as a cue at its time.
 */
interface Running { itemId: number; startedAt: number; next: number; cues: TimelineCue[] }
interface Recording { itemId: number; startedAt: number | null; cues: TimelineCue[] }
interface TimelineState {
  running: Running | null
  recording: Recording | null
  now: number
  stop(): void
  play(itemId: number): void
  record(itemId: number): void
  finishRecording(keep: boolean): Promise<void>
}

let ticker: ReturnType<typeof setInterval> | null = null
const clock = (): number => performance.now()

function itemSlides(itemId: number): Slide[] {
  const p = useOperator.getState().playlist as { items: { id: number; slides: Slide[] }[] } | null
  return p?.items.find((i) => i.id === itemId)?.slides ?? []
}

/** Moves to the next slide of the timeline's item (never past its end). */
function nextSlide(itemId: number): void {
  const op = useOperator.getState()
  const slides = itemSlides(itemId)
  const cur = op.live.current?.id
  const i = slides.findIndex((s) => s.id === cur)
  if (i < 0 || i + 1 >= slides.length) return
  op.goLiveSlide(slides[i + 1])
}

function fire(c: TimelineCue, itemId: number): void {
  if (c.do === 'next') { nextSlide(itemId); return }
  if (c.macroId) {
    window.api.macros.run(c.macroId)
      .then((r) => { if (r.warnings.length) useOperator.getState().setNotice(r.warnings[0]) })
      .catch((e: Error) => useOperator.getState().setNotice(`A timeline cue could not run its macro: ${e.message}`))
  }
}

export const useTimeline = create<TimelineState>((set, get) => {
  const tick = () => {
    const r = get().running
    const now = clock()
    if (!r) { if (!get().recording && ticker) { clearInterval(ticker); ticker = null } set({ now }); return }
    const { due, next } = dueCues(r.cues, r.next, now - r.startedAt)
    if (due.length) {
      set({ running: next >= r.cues.length ? null : { ...r, next }, now })
      for (const c of due) fire(c, r.itemId)
    } else set({ now })
  }
  const ensureTicker = () => { if (!ticker) ticker = setInterval(tick, 50) }
  return {
    running: null,
    recording: null,
    now: clock(),
    stop: () => set({ running: null }),
    play: (itemId) => {
      const cues = useOperator.getState().settings.timelines?.[timelineKey(itemId)] ?? []
      if (!cues.length || !can(useLicense.getState().state, 'automation')) return
      set({ running: { itemId, startedAt: clock(), next: 0, cues: sortCues(cues) }, recording: null })
      ensureTicker()
    },
    record: (itemId) => { set({ recording: { itemId, startedAt: null, cues: [] }, running: null }); ensureTicker() },
    finishRecording: async (keep) => {
      const rec = get().recording
      set({ recording: null })
      if (!keep || !rec || rec.cues.length === 0) return
      const op = useOperator.getState()
      await op.saveSetting('timelines', { ...(op.settings.timelines ?? {}), [timelineKey(rec.itemId)]: rec.cues })
      op.showInfo(`Timeline saved: ${rec.cues.length} cue${rec.cues.length === 1 ? '' : 's'}.`)
    }
  }
})

/** What the timeline does when a slide goes live. */
export function onSlideLive(slide: Slide): void {
  const op = useOperator.getState()
  if (op.mode !== 'playlists') return
  const itemId = itemOfSlide(slide.id)
  if (itemId === null) return
  const st = useTimeline.getState()
  const now = clock()
  const first = itemSlides(itemId)[0]?.id === slide.id
  if (st.recording) {
    const rec = st.recording
    if (rec.itemId === itemId) {
      if (rec.startedAt === null) { if (first) useTimeline.setState({ recording: { ...rec, startedAt: now } }) }
      else useTimeline.setState({ recording: { ...rec, cues: recordStep(rec.cues, rec.startedAt, now) } })
    } else if (rec.startedAt !== null) void st.finishRecording(true)
    return
  }
  if (st.running && st.running.itemId !== itemId) st.stop()
  if (!useTimeline.getState().running && first && op.settings.timelines?.[timelineKey(itemId)]?.length) st.play(itemId)
}

let installed = false
/** Connects the timeline to the operator store (once). */
export function installTimeline(): void {
  if (installed) return
  installed = true
  setSlideLiveHook(onSlideLive)
  // Clearing the screen or ending live stops a running timeline (a recording keeps what it has).
  useOperator.subscribe((s, prev) => {
    if (prev.live.current && !s.live.current) {
      const t = useTimeline.getState()
      if (t.running) t.stop()
      if (t.recording?.startedAt != null) void t.finishRecording(true)
    }
  })
}
