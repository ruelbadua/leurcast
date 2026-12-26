import { sermonFeed, useSermon } from './sermonStore'
import { buildStageFeed } from '@shared/stage'
import type { Slide } from '@shared/types'
import type { StageKindNow } from '@shared/stageAuto'
import { useStageNow } from './stageNow'
import { usePresentations } from './presentationStore'
import { computePlayable, useOperator } from './store'

let lastList: Slide[] = []
let lastSent = ''
let lastKind: StageKindNow = 'other'

/** Round 190: what the live slide is, from the page or the service item it was sent from. */
function kindOf(s: ReturnType<typeof useOperator.getState>, id: string): StageKindNow {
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
    if (cur && list.some((x) => x.id === cur.id)) { lastList = list; lastKind = kindOf(s, cur.id) }
    // A slide from no list (a quick announcement, a slide sent from a phone) is neither a song nor a deck.
    const kind = cur && lastList.some((x) => x.id === cur.id) ? lastKind : 'other'
    if (useStageNow.getState().kind !== kind) useStageNow.setState({ kind })
    const feed = { ...buildStageFeed(s.live, lastList, kind), ...sermonFeed(useSermon.getState()) }
    const key = JSON.stringify(feed)
    if (key === lastSent) return
    lastSent = key
    window.api.stage.setFeed(feed).catch(() => { lastSent = '' }) // try again on the next change
  }
  push(useOperator.getState())
  const a = useOperator.subscribe((s) => push(s))
  const b = useSermon.subscribe(() => push(useOperator.getState())) // turning a page updates the stage at once
  return () => { a(); b() }
}
