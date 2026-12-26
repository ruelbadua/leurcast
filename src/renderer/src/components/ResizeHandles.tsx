import type React from 'react'
import { HANDLES, HANDLE_LABELS, handleCursor, isCorner, type Handle } from '@shared/resize'

/**
 * Eight resize handles around a picked box: four corners (squares) and four sides (bars), like PowerPoint and Canva.
 * Put it inside the box's own element so the handles follow the box (and turn with it). Each handle starts a resize
 * with onStart; pointer capture keeps the drag going when the pointer leaves the handle.
 */
export function ResizeHandles({ onStart, onMove, onEnd, rotation = 0, color = '#3aa6ff', within, out = [0, 0] }: {
  onStart: (e: React.PointerEvent, handle: Handle) => void
  onMove: (e: React.PointerEvent) => void
  onEnd: (e: React.PointerEvent) => void
  rotation?: number
  color?: string
  /** The box in percent of the slide: handles that would lie outside the slide wait at its edge instead. */
  within?: { x: number; y: number; w: number; h: number }
  /** Pixels further out (across, down), for a box too small to hold eight handles side by side. */
  out?: readonly [number, number]
}): React.JSX.Element {
  // Sides first so the corners sit on top where they overlap on a small box.
  const order = [...HANDLES.filter((h) => !isCorner(h)), ...HANDLES.filter(isCorner)]
  const span = (at: number, size: number): [number, number] => {
    if (!within || size <= 0 || at + size <= 0 || at >= 100) return [0, 100]
    return [((Math.max(0, at) - at) / size) * 100, ((Math.min(100, at + size) - at) / size) * 100]
  }
  const [l, r] = span(within?.x ?? 0, within?.w ?? 0), [t, b] = span(within?.y ?? 0, within?.h ?? 0)
  return (
    <>
      {order.map((h) => {
        const corner = isCorner(h)
        const horiz = h === 'n' || h === 's' // a bar along the top or bottom
        const pos: React.CSSProperties = {
          left: `calc(${h.includes('w') ? l : h.includes('e') ? r : (l + r) / 2}% + ${h.includes('w') ? -out[0] : h.includes('e') ? out[0] : 0}px)`,
          top: `calc(${h.includes('n') ? t : h.includes('s') ? b : (t + b) / 2}% + ${h.includes('n') ? -out[1] : h.includes('s') ? out[1] : 0}px)`
        }
        return (
          <div key={h} aria-label={`Resize from the ${HANDLE_LABELS[h]}`} data-resize-handle={h}
            onPointerDown={(e) => { e.preventDefault(); onStart(e, h) }} onPointerMove={onMove} onPointerUp={onEnd} onPointerCancel={onEnd}
            onDoubleClick={(e) => e.stopPropagation()}
            style={{ position: 'absolute', ...pos, width: 18, height: 18, transform: 'translate(-50%, -50%)', cursor: handleCursor(h, rotation),
              touchAction: 'none', pointerEvents: 'auto', zIndex: corner ? 3 : 2, display: 'grid', placeItems: 'center' }}>
            <span aria-hidden style={{
              width: corner ? 10 : horiz ? 16 : 6, height: corner ? 10 : horiz ? 6 : 16,
              background: '#ffffff', border: `1.5px solid ${color}`, borderRadius: corner ? 2 : 3,
              boxShadow: '0 0 0 1px rgb(0 0 0 / .35), 0 1px 3px rgb(0 0 0 / .45)', pointerEvents: 'none'
            }} />
          </div>
        )
      })}
    </>
  )
}
