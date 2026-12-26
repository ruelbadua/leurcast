import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import { CountdownView } from '../components/CountdownView'
import { setMediaMap, setReplacedFiles } from '../components/mediaScheme'
import { setLoopVideoSource, useMotionDesigns } from '../components/MotionDesignView'
import { frameMediaUrl, isFrameFont, type FrameFont } from '@shared/streamCountdownFrame'
import type { StreamCountdownDesign } from '@shared/streamCountdown'
import type { OverlayState } from '@shared/types'

/**
 * Round 146: the countdown frame inside LeurCast's stream page (the stream, the feed for OBS and vMix, the recording, and the
 * pages for OBS or vMix). It draws a countdown that uses a design with the same code as the projector (CountdownView), so built-in,
 * premium, live and your own designs show on the stream as they do in the room. The page sends what to draw (postMessage, same
 * address only); files come from LeurCast's web server with the page's own key.
 */
const cred = location.search.replace(/^\?/, '').split('&')[0] ?? ''
setMediaMap((u) => frameMediaUrl(u, cred))
// Round 165: loops LeurCast has drawn into seamless videos play here too, full size (the server answers only the stream page's key).
setLoopVideoSource(() => fetch(`/loop-videos?${cred}`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : {})), true)

interface Shown { d: StreamCountdownDesign; offset: number }

const fontsAdded = new Set<string>()
function addFonts(list: unknown): void {
  if (!Array.isArray(list) || !('FontFace' in window)) return
  for (const f of list as FrameFont[]) {
    if (!isFrameFont(f) || fontsAdded.has(f.file + f.family)) continue
    fontsAdded.add(f.file + f.family)
    try {
      const ff = new FontFace(f.family, `url(/fonts/${f.file}?${cred})`, { weight: String(f.weight), style: f.style, unicodeRange: f.range || 'U+0-10FFFF' })
      document.fonts.add(ff)
      void ff.load().catch(() => undefined)
    } catch { /* a font that cannot load leaves the design's other fonts */ }
  }
}

function Frame() {
  const [shown, setShown] = useState<Shown | null>(null)
  const [size, setSize] = useState({ w: window.innerWidth, h: window.innerHeight })
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const onMsg = (e: MessageEvent): void => {
      if (e.source !== window.parent || e.origin !== location.origin) return
      const m = e.data as { type?: string; d?: StreamCountdownDesign | null; offset?: number; fonts?: unknown; replaced?: Record<number, number> }
      if (m?.type !== 'cd') return
      addFonts(m.fonts)
      if (m.replaced) setReplacedFiles(m.replaced) // round 188: a file replaced while the stream runs has another address here too
      if (!m.d) { setShown(null); return }
      useMotionDesigns.getState().set(m.d.motionDesigns ?? [])
      setShown({ d: m.d, offset: typeof m.offset === 'number' && Number.isFinite(m.offset) ? m.offset : 0 })
    }
    const onSize = (): void => setSize({ w: window.innerWidth, h: window.innerHeight })
    window.addEventListener('message', onMsg)
    window.addEventListener('resize', onSize)
    window.parent.postMessage({ type: 'ready' }, location.origin)
    return () => { window.removeEventListener('message', onMsg); window.removeEventListener('resize', onSize) }
  }, [])
  // The time moves on between messages (they come only when something changes), ten times a second like the screens.
  useEffect(() => {
    if (!shown) return
    const t = setInterval(() => setNow(Date.now()), 100)
    return () => clearInterval(t)
  }, [shown])
  if (!shown) return null
  const { d, offset } = shown
  const overlay: OverlayState = { timers: { [d.timerId]: d.rt }, messages: [], props: [], revision: 0 }
  return <CountdownView cd={d.cd} overlay={overlay} now={now + offset} w={size.w} h={size.h} still={false} designs={d.custom ? [d.custom] : []} />
}

createRoot(document.getElementById('root') as HTMLElement).render(<Frame />)
