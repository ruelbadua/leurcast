import type { ReactNode } from 'react'
import { programRect, type StreamLayout } from '@shared/streamLayout'
import { mediaUrl, MotionLoopView } from '../components/OutputView'

/**
 * Round 148: a stream layout as the stream page draws it (shared/streamLayout.ts): the background, the program in its box, and the
 * picture and word layers over it, in a W x H canvas (the output size). The stream bar's monitor uses it, so the operator sees the
 * stream's whole picture and not only the program. A video background shows its poster (the stream page plays it).
 */
export function StreamLayoutView({ layout: l, w: W, h: H, church, children }: { layout: StreamLayout; w: number; h: number; church: string; children: ReactNode }) {
  const b = l.background
  const pr = programRect(l.program)
  const k = pr.w / 100
  const now = new Date()
  const fill = (t: string): string => t.replace(/\{church\}/gi, church || 'Church')
    .replace(/\{time\}/gi, now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }))
    .replace(/\{date\}/gi, now.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' }))
  return (
    <div data-stream-layout-view style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: b.kind === 'gradient' ? `linear-gradient(${b.angle}deg, ${b.color}, ${b.color2})` : b.color }}>
      {b.kind === 'image' && b.assetId !== null && <img src={mediaUrl('asset', b.assetId)} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />}
      {b.kind === 'video' && b.assetId !== null && <img src={mediaUrl('thumb', b.assetId)} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />}
      {b.kind === 'motion' && b.motion && <div style={{ position: 'absolute', left: 0, top: 0, width: 1920, height: 1080, transform: `scale(${W / 1920}, ${H / 1080})`, transformOrigin: '0 0' }}><MotionLoopView id={b.motion} /></div>}
      {b.kind !== 'color' && b.kind !== 'gradient' && b.dim > 0 && <div style={{ position: 'absolute', inset: 0, background: `rgba(0,0,0,${b.dim / 100})` }} />}
      <div data-stream-layout-program style={{
        position: 'absolute', left: (pr.x / 100) * W, top: (pr.y / 100) * H, width: k * W, height: k * H, overflow: 'hidden', background: '#000',
        borderRadius: (l.program.radius / 100) * k * H,
        boxShadow: [l.program.border > 0 ? `0 0 0 ${l.program.border * H / 1080}px ${l.program.borderColor}` : '', l.program.shadow ? '0 12px 40px rgba(0,0,0,.55)' : ''].filter(Boolean).join(',') || undefined
      }}>
        <div style={{ position: 'absolute', left: 0, top: 0, width: W, height: H, transform: `scale(${k})`, transformOrigin: '0 0' }}>{children}</div>
      </div>
      {l.layers.filter((y) => y.visible).map((y) => (
        <div key={y.id} data-stream-layout-layer={y.kind} style={{ position: 'absolute', left: `${y.x}%`, top: `${y.y}%`, width: `${y.w}%`, height: `${y.h}%`, opacity: y.opacity / 100, display: 'flex', alignItems: 'center', justifyContent: y.kind === 'text' ? (y.align === 'left' ? 'flex-start' : y.align === 'right' ? 'flex-end' : 'center') : 'center' }}>
          {y.kind === 'image' ? (y.assetId !== null && <img src={mediaUrl('asset', y.assetId)} alt="" style={{ width: '100%', height: '100%', objectFit: y.fit }} />) : (
            <span style={{ whiteSpace: 'pre-wrap', fontFamily: `"${y.font}", "Segoe UI", sans-serif`, fontSize: (y.size / 100) * H, color: y.color, fontWeight: y.bold ? 700 : 400, textAlign: y.align, lineHeight: 1.15, textShadow: y.shadow ? '0 2px 6px rgba(0,0,0,.7)' : undefined, background: y.plate ? y.plateColor : undefined, padding: y.plate ? '.15em .5em' : undefined, borderRadius: y.plate ? '.2em' : undefined }}>{fill(y.text)}</span>
          )}
        </div>
      ))}
    </div>
  )
}
