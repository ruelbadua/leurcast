import type { StreamBackground } from '@shared/streamLayout'
import { MOTION_LOOPS } from '@shared/motionLoops'
import { SVG_MOTIONS } from '@shared/motionDesigns'
import type { MediaAsset } from '@shared/types'

const field = 'h-8 rounded-md border border-line bg-base px-2 text-xs text-ink'
const label = 'flex items-center justify-between gap-2 text-xs'

/**
 * Round 150: the background fields (kind, colours, picture, video, motion loop, darken), shared by the stream layout editor and the
 * "two equal pictures" camera layout, so both pick a background the same way.
 */
export function BackgroundFields({ b, onChange: setBg, images, videos }: { b: StreamBackground; onChange: (p: Partial<StreamBackground>) => void; images: MediaAsset[]; videos: MediaAsset[] }) {
  return (<>
    <label className={label}>Kind
      <select className={field} aria-label="Background kind" value={b.kind} onChange={(e) => setBg({ kind: e.target.value as StreamBackground['kind'], ...(e.target.value === 'motion' && !b.motion ? { motion: MOTION_LOOPS[0]?.id ?? null } : {}), ...((e.target.value === 'image' || e.target.value === 'video') ? { assetId: (e.target.value === 'image' ? images : videos)[0]?.id ?? null } : {}) })}>
        <option value="color">Colour</option><option value="gradient">Blend of two colours</option><option value="image">Picture</option><option value="video">Video (silent, looping)</option><option value="motion">Motion loop</option>
      </select>
    </label>
    {(b.kind === 'color' || b.kind === 'gradient') && <label className={label}>Colour<input type="color" aria-label="Background colour" value={b.color} onChange={(e) => setBg({ color: e.target.value })} /></label>}
    {b.kind === 'gradient' && (<>
      <label className={label}>Second colour<input type="color" aria-label="Second colour" value={b.color2} onChange={(e) => setBg({ color2: e.target.value })} /></label>
      <label className={label}>Direction<input type="range" min={0} max={360} value={b.angle} onChange={(e) => setBg({ angle: Number(e.target.value) })} aria-label="Direction" /></label>
    </>)}
    {(b.kind === 'image' || b.kind === 'video') && (
      <label className={label}>{b.kind === 'image' ? 'Picture' : 'Video'}
        <select className={`${field} min-w-0 max-w-[60%]`} aria-label="Background file" value={b.assetId ?? ''} onChange={(e) => setBg({ assetId: e.target.value ? Number(e.target.value) : null })}>
          <option value="">Choose…</option>
          {(b.kind === 'image' ? images : videos).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
      </label>
    )}
    {b.kind === 'motion' && (
      <label className={label}>Motion loop
        <select className={`${field} min-w-0 max-w-[60%]`} aria-label="Motion loop" value={b.motion ?? ''} onChange={(e) => setBg({ motion: e.target.value || null })}>
          {MOTION_LOOPS.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          {SVG_MOTIONS.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
      </label>
    )}
    {b.kind !== 'color' && b.kind !== 'gradient' && <label className={label}>Darken {b.dim}%<input type="range" min={0} max={80} value={b.dim} onChange={(e) => setBg({ dim: Number(e.target.value) })} aria-label="Darken" /></label>}
  </>)
}
