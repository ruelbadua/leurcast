import { createContext, useEffect, useRef, useState } from 'react'
import { webLabel } from '@shared/web'

/**
 * Round 195: how this window draws the live web page: 'copy' loads the page (the audience screen, previews); 'picture' shows the audience
 * screen's own page as a live picture, and loads the page only while no audience screen is open (the stage); 'only' never loads it
 * (extra outputs). 'card': a card with its name (Round 224: a practised page is not on the audience screen).
 */
export const WebPictureContext = createContext<'copy' | 'picture' | 'only' | 'card'>('copy')

type State = { jpeg: Uint8Array } | 'wait' | 'none'
// One subscription for the window, however many boxes show the page.
const boxes = new Set<(s: State) => void>()
let now: State = 'wait', off: (() => void) | null = null
function follow(f: (s: State) => void): () => void {
  boxes.add(f)
  if (!off) { now = 'wait'; off = window.api.web.follow((s) => { now = s; for (const b of boxes) b(s) }) } else f(now)
  return () => { boxes.delete(f); if (!boxes.size) { off?.(); off = null } }
}

/** The live web page as the audience sees it. `copy` is drawn while no audience screen is open. */
export function WebPicture({ url, h, copy }: { url: string; h: number; copy: () => React.ReactNode }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [state, setState] = useState<'wait' | 'on' | 'none'>('wait')
  useEffect(() => {
    let gone = false, busy = false, next: Uint8Array | null = null
    const draw = async (): Promise<void> => {
      if (busy) return
      busy = true
      while (next && !gone) {
        const b = next
        next = null
        try {
          const pic = await createImageBitmap(new Blob([b as BlobPart], { type: 'image/jpeg' })), c = canvas.current
          if (c && !gone) {
            if (c.width !== pic.width || c.height !== pic.height) { c.width = pic.width; c.height = pic.height }
            c.getContext('2d')?.drawImage(pic, 0, 0)
            // The picture has the page's shape, but for a pixel; zoomed in, it is only the part the audience sees, kept in its shape.
            const box = c.clientWidth / Math.max(1, c.clientHeight), own = pic.width / pic.height
            c.style.objectFit = Math.abs(box / own - 1) < 0.03 ? 'fill' : 'contain'
            setState('on')
          }
          pic.close()
        } catch { /* a picture that could not be read: the next one comes */ }
      }
      busy = false
    }
    // 'wait' after a picture keeps that picture: the page is only being looked for again.
    const stop = follow((s) => { if (typeof s === 'object') { next = s.jpeg; void draw() } else { next = null; setState((p) => (s === 'wait' && p === 'on' ? p : s)) } })
    return () => { gone = true; stop() }
  }, [])
  return (
    <div data-web-picture={state} style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden', background: '#0b1220' }}>
      {state === 'none' ? copy() : state === 'wait' && <WebCard url={url} h={h} />}
      <canvas ref={canvas} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: state === 'on' ? 'block' : 'none' }} />
    </div>
  )
}

/** The calm card that stands for a web page. */
export const WebCard = ({ url, h }: { url: string; h: number }) => (
  <div data-web-card style={{ width: '100%', height: '100%', background: '#0b1220', color: '#cbd5e1', display: 'grid', placeItems: 'center', fontSize: Math.max(14, h * 0.05), textAlign: 'center', padding: '4%', boxSizing: 'border-box', border: '2px dashed #475569' }}>{`Web page · ${webLabel(url)}`}</div>
)
