import { sermonFeed, useSermon } from './sermonStore'
import { buildStageFeed } from '@shared/stage'
import type { Slide } from '@shared/types'
import { stageKindOf, type StageFrom } from '@shared/stageAuto'
import { useMedia } from './mediaStore'
import { planOnAir, useServiceClock } from './ServiceTiming'
import { useStageNow } from './stageNow'
import { usePresentations } from './presentationStore'
import { computePlayable, useOperator } from './store'

let lastList: Slide[] = []
let lastSent = ''
let lastFrom: StageFrom = 'other'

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
  const push = (s: ReturnType<typeof useOperator.getState>) => {
    if (s.live.rehearsal) return // the stage display stays as it was until rehearsal ends
    const list = computePlayable(s.mode, s.slides, s.song, s.playlist, s.extraSlides)
    const cur = s.live.current
    if (cur && list.some((x) => x.id === cur.id)) { lastList = list; lastFrom = fromOf(s, cur.id) }
    // A slide from no list (a quick announcement, a slide sent from a phone) is neither a song nor a deck.
    const kind = stageKindOf(cur, cur && lastList.some((x) => x.id === cur.id) ? lastFrom : 'other', useMedia.getState().playback)
    if (useStageNow.getState().kind !== kind) useStageNow.setState({ kind })
    const plan = planOnAir()
    const feed = { ...buildStageFeed(s.live, lastList, kind), ...sermonFeed(useSermon.getState()), ...(plan ? { plan } : {}) }
    const key = JSON.stringify(feed)
    if (key === lastSent) return
    lastSent = key
    window.api.stage.setFeed(feed).catch(() => { lastSent = '' }) // try again on the next change
  }
  push(useOperator.getState())
  const a = useOperator.subscribe((s) => push(s))
  const b = useSermon.subscribe(() => push(useOperator.getState())) // turning a page updates the stage at once
  // A video starts, ends or is stopped (not each time its position is told).
  const c = useMedia.subscribe((s, was) => { if (s.playback.status !== was.playback.status || s.playback.asset?.id !== was.playback.asset?.id) push(useOperator.getState()) })
  const d = useServiceClock.subscribe(() => push(useOperator.getState())) // round 204: the item's time starts, or the clock is reset
  return () => { a(); b(); c(); d() }
}
