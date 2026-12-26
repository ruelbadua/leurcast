import type React from 'react'
import { HANDLES, HANDLE_LABELS, handleCursor, isCorner, type Handle } from '@shared/resize'

/**
 * Eight resize handles around a picked box: four corners (squares) and four sides (bars), like PowerPoint and Canva.
 * Put it inside the box's own element so the handles follow the box (and turn with it). Each handle starts a resize
 * with onStart; pointer capture keeps the drag going when the pointer leaves the handle.
 */
export function ResizeHandles({ onStart, onMove, onEnd, rotation = 0, color = '#3aa6ff' }: {
  onStart: (e: React.PointerEvent, handle: Handle) => void
  onMove: (e: React.PointerEvent) => void
  onEnd: (e: React.PointerEvent) => void
  rotation?: number
  color?: string
}): React.JSX.Element {
  // Sides first so the corners sit on top where they overlap on a small box.
  const order = [...HANDLES.filter((h) => !isCorner(h)), ...HANDLES.filter(isCorner)]
  return (
    <>
      {order.map((h) => {
        const corner = isCorner(h)
        const horiz = h === 'n' || h === 's' // a bar along the top or bottom
        const pos: React.CSSProperties = {
          left: h.includes('w') ? 0 : h.includes('e') ? '100%' : '50%',
          top: h.includes('n') ? 0 : h.includes('s') ? '100%' : '50%'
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
