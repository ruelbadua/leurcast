import { mediaUrl } from './OutputView'
import { timeLeftText } from '@shared/mediaFollow'

/**
 * Round 77: the playing video as a still picture (its poster) with its name and the time left, for screens that only show it for
 * information: the stage display and the operator's previews. Decoding another full-size copy there is what made the video judder
 * on every screen of a slower computer.
 */
export function VideoStill({ assetId, title, positionMs, durationMs, scale = 1 }: { assetId: number; title?: string; positionMs: number; durationMs: number; scale?: number }) {
  const left = timeLeftText(positionMs, durationMs)
  return (
    <div data-video-still style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse at 50% 40%, #26303f 0%, #0b0e14 75%)', overflow: 'hidden' }}>
      {/* Round 78: the poster is made with ffmpeg on first request when missing; with none at all, a soft backdrop, not a broken picture. */}
      <img src={mediaUrl('thumb', assetId)} alt="" draggable={false} onError={(e) => { e.currentTarget.style.visibility = 'hidden' }} style={{ width: '100%', height: '100%', objectFit: 'contain', opacity: 0.85 }} />
      <div style={{ position: 'absolute', left: '4%', right: '4%', bottom: '5%', display: 'flex', justifyContent: 'space-between', gap: '2%', color: '#fff', fontSize: 34 * scale, fontWeight: 700, textShadow: '0 2px 8px #000', fontFamily: '"Segoe UI", system-ui, sans-serif' }}>
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>▶ {title ?? 'Video'}</span>
        {left && <span data-video-still-left style={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{left}</span>}
      </div>
    </div>
  )
}
