import { useOperator } from './store'
import { useMedia } from './mediaStore'
import { videoOnAir } from '@shared/mediaReducer'
import { confirmAsk } from './confirm'
import { endServiceClock } from './ServiceTiming'

/** Clear all blanks the audience screen, so when something is on air it asks first. Rehearsal never touches the audience, so it never asks. */
export async function clearAllLive(): Promise<void> {
  const s = useOperator.getState()
  const onAir = !!s.live.current || s.live.black || !!s.live.frozen || videoOnAir(useMedia.getState().playback)
  if (onAir && !s.live.rehearsal && !await confirmAsk('Clear everything from the audience screen? The text, background and anything else on air go blank.')) return
  s.cmd({ type: 'clearAll' })
  endServiceClock() // round 40: End Live ends the service; the next service's clock starts from zero
}
