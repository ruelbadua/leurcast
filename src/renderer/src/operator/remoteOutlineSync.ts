import { MAX_OUTLINE, type OutlineSlide } from '@shared/remote'
import type { Slide } from '@shared/types'
import { computePlayable, useOperator } from './store'
import { lookOf } from '@shared/slideLook'
import { fitBusy, onFit, tooLongNow } from './TextFit'
import { streamSlideProblem } from '@shared/streamProgram'

let lastList: Slide[] = []
let lastSent = ''
let lastNav = ''

/** The slide a phone asked for, looked up in the list the outline was built from. */
export const outlineSlide = (id: string): Slide | undefined => lastList.find((s) => s.id === id)

/** The last answer for each slide of the list: it stands while the slide is measured again (a new font, another screen size). */
let marks = new Map<string, boolean>()
const outlineOf = (list: Slide[], second: boolean): OutlineSlide[] => {
  const next = new Map<string, boolean>()
  const out = list.map((s, i) => {
    const why = streamSlideProblem(s)
    // Round 225: "Text too long", by the same measure as the mark on the operator's cards.
    const long = i < MAX_OUTLINE && !s.countdown && !s.action?.asset && (tooLongNow(s, second) ?? marks.get(s.id) ?? false)
    next.set(s.id, long)
    return { id: s.id, label: s.label ?? '', group: s.group ?? '', text: s.text, look: lookOf(s), ...(s.countdown ? { countdown: true as const } : {}), ...(why ? { noStream: why } : {}), ...(long ? { tooLong: true as const } : {}) }
  })
  marks = next
  return out
}

/**
 * Publishes the slide list to the phone remote. Like the stage display it follows the list the live slide came from,
 * so browsing or editing elsewhere does not change what a phone can pick from. Only real changes are sent.
 */
export function startRemoteOutlineSync(): () => void {
  let seen: unknown[] = []
  const push = (s: ReturnType<typeof useOperator.getState>, again = false): void => {
    // Round 158: the countdown or video item sent live, and the "Back to …" button, for the technician desk.
    const nav = { cueId: s.cue && (s.live.current?.id ?? null) === s.cue.liveId ? s.cue.slide.id : null, back: s.detour && s.returnTo ? s.returnTo.title.slice(0, 120) : null }
    const navKey = JSON.stringify(nav)
    if (navKey !== lastNav) { lastNav = navKey; window.api.remote.setNav(nav).catch(() => { lastNav = '' }) }
    // The list is only built again when something it is made of has changed (the store changes far more often than that).
    const now = [s.mode, s.slides, s.song, s.playlist, s.extraSlides, s.live.current?.id, s.settings.secondLanguage.show]
    if (!again && now.length === seen.length && now.every((x, i) => x === seen[i])) return
    seen = now
    const list = computePlayable(s.mode, s.slides, s.song, s.playlist, s.extraSlides)
    const cur = s.live.current
    if ((cur && list.some((x) => x.id === cur.id)) || lastList.length === 0) lastList = list
    const outline = outlineOf(lastList, s.settings.secondLanguage.show)
    const key = JSON.stringify(outline)
    if (key === lastSent) return
    lastSent = key
    window.api.remote.setOutline(outline).catch(() => { lastSent = ''; seen = [] })
  }
  push(useOperator.getState())
  const offs = [useOperator.subscribe((s) => push(s)), onFit(() => { if (!fitBusy()) push(useOperator.getState(), true) })]
  return () => offs.forEach((off) => off())
}
