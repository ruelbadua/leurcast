import { sermonFeed, useSermon } from './sermonStore'
import { buildStageFeed } from '@shared/stage'
import type { Slide, StageFeed } from '@shared/types'
import { stageKindOf, type StageFrom, type StageKindNow } from '@shared/stageAuto'
import { useMedia } from './mediaStore'
import { planOnAir, useRehearsalClock, useServiceClock } from './ServiceTiming'
import { useStageNow } from './stageNow'
import { usePresentations } from './presentationStore'
import { computePlayable, useOperator } from './store'

/** The list the live slide came from. Round 224: a rehearsal has its own, so the stage goes on from the right place after it. */
interface Place { list: Slide[]; from: StageFrom }
let real: Place = { list: [], from: 'other' }
let practised: Place | null = null
let lastSent = ''
/** What the stage had before the rehearsal, given back when it stops following. */
let held: { feed: StageFeed; kind: StageKindNow } | null = null

/** Round 190: the page or the service item the live slide was sent from. What is on it counts too (shared/stageAuto stageKindOf). */
function fromOf(s: ReturnType<typeof useOperator.getState>, id: string): StageFrom {
  if (s.mode === 'songs') return 'song'
  if (s.mode === 'presentations') return usePresentations.getState().pres?.category === 'powerpoint' ? 'powerpoint' : 'slides'
  if (s.mode !== 'playlists') return 'other'
  const item = s.playlist?.items.find((i) => i.slides.some((x) => x.id === id))
  return item?.type === 'song' ? 'song' : item?.type === 'presentation' && item.source !== 'camera' ? (item.source === 'powerpoint' ? 'powerpoint' : 'slides') : 'other'
}

/**
 * Keeps the stage display informed. The stage always follows the list the live slide came from, so browsing songs or editing
 * elsewhere never changes what the band sees as "next". Only real changes are sent.
 */
export function startStageFeedSync(): () => void {
  const send = (feed: StageFeed, kind: StageKindNow): void => {
    if (useStageNow.getState().kind !== kind) useStageNow.setState({ kind })
    const key = JSON.stringify(feed)
    if (key === lastSent) return
    lastSent = key
    window.api.stage.setFeed(feed).catch(() => { lastSent = '' }) // try again on the next change
  }
  const push = (s: ReturnType<typeof useOperator.getState>) => {
    if (!s.live.rehearsal) practised = null
    else if (!s.live.stageToo) { // the stage display stays as it was until rehearsal ends, unless it is asked to follow
      practised = null
      if (held) send(held.feed, held.kind)
      return
    }
    const place = s.live.rehearsal ? (practised ??= { ...real }) : real
    const list = computePlayable(s.mode, s.slides, s.song, s.playlist, s.extraSlides)
    const cur = s.live.current
    if (cur && list.some((x) => x.id === cur.id)) { place.list = list; place.from = fromOf(s, cur.id) }
    // A slide from no list (a quick announcement, a slide sent from a phone) is neither a song nor a deck.
    const kind = stageKindOf(cur, cur && place.list.some((x) => x.id === cur.id) ? place.from : 'other', useMedia.getState().playback)
    const plan = planOnAir()
    const feed = { ...buildStageFeed(s.live, place.list, kind), ...sermonFeed(useSermon.getState()), ...(plan ? { plan } : {}) }
    if (!s.live.rehearsal) held = { feed, kind }
    send(feed, kind)
  }
  push(useOperator.getState())
  const a = useOperator.subscribe((s) => push(s))
  const b = useSermon.subscribe(() => push(useOperator.getState())) // turning a page updates the stage at once
  // A video starts, ends or is stopped (not each time its position is told).
  const c = useMedia.subscribe((s, was) => { if (s.playback.status !== was.playback.status || s.playback.asset?.id !== was.playback.asset?.id) push(useOperator.getState()) })
  const d = useServiceClock.subscribe(() => push(useOperator.getState())) // round 204: the item's time starts, or the clock is reset
  const e = useRehearsalClock.subscribe(() => push(useOperator.getState()))
  return () => { a(); b(); c(); d(); e() }
}
