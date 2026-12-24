import { useEffect, useRef } from 'react'
import { soundSink } from '@shared/audioRoutes'
import { followStep } from '@shared/mediaFollow'
import { useAudioOutput } from '../lib/audioOutput'
import { mediaUrl } from '../components/OutputView'
import { useMedia } from './mediaStore'
import { useOperator } from './store'

/**
 * Round 164: the sound of the video (or sound file) that is playing while no audience screen is open.
 *
 * Since Round 162 the video's time runs on in LeurCast when the audience screen is closed or crashes (MediaState.detached), so the
 * screen that opens next carries on at the right moment, but the sound stopped with the screen: the audience screen is what played
 * it. While that lasts, the operator window plays the sound only (an audio element, no picture to decode) at LeurCast's time, on
 * the output chosen for videos (or sound files) in Settings › Audio, with the volume and mute the operator set. Black screen
 * silences a video, as on the audience screen. As soon as a screen shows the file again (detached ends), this stops, so the sound
 * never plays twice.
 */
export function StandInSound() {
  const pb = useMedia((s) => s.playback)
  const black = useOperator((s) => s.live.black)
  const out = useOperator((s) => s.settings.audioOutput)
  const asset = pb.detached ? pb.asset : null
  const on = !!asset && pb.playing && pb.status === 'playing'
  if (!asset || !on) return null
  return <StandIn key={asset.id} id={asset.id} sink={soundSink(out, asset.kind === 'audio' ? 'audio' : 'video')} muted={pb.muted || (black && asset.kind === 'video')} />
}

function StandIn({ id, sink, muted }: { id: number; sink: string; muted: boolean }) {
  const ref = useRef<HTMLAudioElement>(null)
  const lastJump = useRef(0)
  useAudioOutput(ref, sink, undefined, [id])
  const pb = useMedia((s) => s.playback)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.volume = pb.volume
    el.muted = muted
    el.loop = pb.loop
  }, [pb.volume, pb.loop, muted])
  // Follow LeurCast's clock (updated four times a second) gently: a small difference is caught up by playing a little faster or
  // slower, a big one (a seek, the start) by a jump; the same rules as the stage display's copy (shared/mediaFollow.ts).
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const want = pb.positionMs / 1000
    const now = Date.now()
    if (el.paused && el.readyState >= 1 && Math.abs(el.currentTime - want) > 0.25) { el.currentTime = want; lastJump.current = now }
    const step = followStep({ curSec: el.currentTime, wantSec: want, durationSec: Number.isFinite(el.duration) ? el.duration : 0, loop: el.loop, busy: el.seeking || el.readyState < 2, now, lastJumpAt: lastJump.current })
    if (step.seekTo !== undefined) { lastJump.current = now; el.currentTime = step.seekTo }
    if (el.playbackRate !== step.rate) el.playbackRate = step.rate
    if (el.paused) void el.play().catch(() => undefined)
  }, [pb.positionMs])
  useEffect(() => () => { const el = ref.current; if (el) { el.pause(); el.removeAttribute('src'); el.load() } }, [])
  return (
    <audio ref={ref} src={mediaUrl('asset', id)} preload="auto" data-standin-sound={id} hidden
      onLoadedMetadata={(e) => { e.currentTarget.currentTime = useMedia.getState().playback.positionMs / 1000; lastJump.current = Date.now() }} />
  )
}
