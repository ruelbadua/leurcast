import type { StreamBackground } from '@shared/streamLayout'
import { mediaUrl, MotionLoopView } from './OutputView'

/**
 * Round 150: a background as the stream page draws it (shared/streamLayout.ts StreamBackground): a colour or a blend, a picture, a
 * silent looping video (or its poster, `play` false, for small previews) or a motion loop, darkened when asked. Used by the stream
 * layout's views and by the "two equal pictures" camera layout on the audience screen and the operator's monitors.
 */
export function BackgroundView({ b, w, h, play = false }: { b: StreamBackground; w: number; h: number; play?: boolean }) {
  const cover = { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' } as const
  return (
    <div data-background-view style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: b.kind === 'gradient' ? `linear-gradient(${b.angle}deg, ${b.color}, ${b.color2})` : b.color }}>
      {b.kind === 'image' && b.assetId !== null && <img src={mediaUrl('asset', b.assetId)} alt="" style={cover} />}
      {b.kind === 'video' && b.assetId !== null && (play
        ? <video src={mediaUrl('asset', b.assetId)} muted loop autoPlay playsInline style={cover} />
        : <img src={mediaUrl('thumb', b.assetId)} alt="" style={cover} />)}
      {b.kind === 'motion' && b.motion && <div style={{ position: 'absolute', left: 0, top: 0, width: 1920, height: 1080, transform: `scale(${w / 1920}, ${h / 1080})`, transformOrigin: '0 0' }}><MotionLoopView id={b.motion} /></div>}
      {b.kind !== 'color' && b.kind !== 'gradient' && b.dim > 0 && <div style={{ position: 'absolute', inset: 0, background: `rgba(0,0,0,${b.dim / 100})` }} />}
    </div>
  )
}
