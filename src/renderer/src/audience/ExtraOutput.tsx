import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { create } from 'zustand'
import { clickerAction } from '@shared/clicker'
import { extraFrames, extraRoute, type ExtraOutput as Extra } from '@shared/extraOutputs'
import { computeView } from '@shared/liveReducer'
import { initialOverlay } from '@shared/overlays'
import { DEFAULT_AUDIENCE_LAYOUT } from '@shared/audienceLayout'
import { IDENTIFY_MS } from '@shared/screenNames'
import type { LiveState, MediaState, OutputFrame, OverlayState, Settings } from '@shared/types'
import { AudienceLayoutContext, OutputView, ShowTransparencyContext, Stage } from '../components/OutputView'
import { OutputSoundContext } from '../components/LiveInput'
import { WebPictureContext } from '../components/WebPicture'
import { OverlayLayer, useNow } from '../components/OverlayLayer'
import { Foreground } from './Audience'

/** Round 190: one extra output's picture at its own size. The window and the editor's preview draw the same thing. */
export function ExtraPicture({ o, frame, settings, cut = false, still = false, foreground, covered = false }: {
  o: Extra; frame: OutputFrame; settings: Settings; cut?: boolean; still?: boolean; foreground?: ReactNode; covered?: boolean
}) {
  const { outputWidth: W, outputHeight: H } = settings, w = o.width, h = o.height
  const { main, inset } = useMemo(() => extraFrames(frame, o, settings.secondLanguage?.color), [frame, o, settings.secondLanguage?.color])
  const k = Math.min(w / W, h / H), common = { fadeMs: settings.transitionMs, mode: settings.transitionType, cut, still }
  // The designed slide stays mounted while it is empty, so the last one can leave with its transition.
  const slide: OutputFrame = inset ?? { ...main, background: 'transparent', media: null, text: '', elements: [], black: false, test: false }
  return (
    <OutputView frame={main} w={w} h={h} {...common} covered={covered} foreground={<>
      {!covered && <div data-extra-inset={inset ? '' : undefined} style={{ position: 'absolute', left: (w - W * k) / 2, top: (h - H * k) / 2, width: W, height: H, transform: `scale(${k})`, transformOrigin: '0 0' }}>
        <ShowTransparencyContext.Provider value={false}><OutputView frame={slide} w={W} h={H} {...common} creditScale={settings.ccli?.creditScale} altStyle={settings.secondLanguage} /></ShowTransparencyContext.Provider>
      </div>}
      {foreground}
    </>} />
  )
}

/** The playing video's state in its own store: it changes four times a second, and only the video has to follow it. */
const useMediaNow = create<{ media: MediaState | null }>(() => ({ media: null }))
function Video({ black, fit }: { black: boolean; fit: 'contain' | 'cover' }) {
  const media = useMediaNow((s) => s.media)
  return media?.asset ? <Foreground state={media} black={black} follower fit={fit} /> : null
}
function Messages({ overlay, settings, w, h }: { overlay: OverlayState; settings: Settings; w: number; h: number }) {
  return <OverlayLayer overlay={overlay} settings={settings} w={w} h={h} now={useNow(250)} still={false} />
}

/** Round 190: the window of an extra output (an LED side wall, one more audience screen). It only follows: always silent, never in charge. */
export function ExtraOutput({ id }: { id: string }) {
  const [live, setLive] = useState<LiveState | null>(null)
  const [settings, setSettings] = useState<Settings | null>(null)
  const [overlay, setOverlay] = useState<OverlayState>(initialOverlay)
  const [named, setNamed] = useState(true)
  const video = useMediaNow((s) => s.media?.asset?.kind === 'video')
  const o = settings?.extraOutputs.find((x) => x.id === id)
  useEffect(() => {
    const accept = (s: LiveState): void => setLive((p) => (!p || s.revision >= p.revision ? s : p))
    const over = (s: OverlayState): void => setOverlay((p) => (s.revision >= p.revision ? s : p))
    const media = (m: MediaState | null): void => useMediaNow.setState({ media: m })
    const offs = [window.api.live.onState(accept), window.api.settings.onChanged(setSettings), window.api.media.onState(media), window.api.overlay.onState(over)]
    void window.api.overlay.state().then(over)
    void window.api.live.get().then(accept)
    void window.api.settings.get().then(setSettings)
    void window.api.media.state().then(media)
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') { void window.api.extra.requestWindowed(); return }
      const a = clickerAction(e)
      if (a) { e.preventDefault(); window.api.clicker?.(a) }
    }
    window.addEventListener('keydown', onKey)
    return () => { offs.forEach((off) => off()); window.removeEventListener('keydown', onKey) }
  }, [])
  useEffect(() => window.api.screens.onIdentify((r) => { if (r === extraRoute(id)) setNamed(true) }), [id])
  useEffect(() => { if (!named) return; const t = setTimeout(() => setNamed(false), IDENTIFY_MS); return () => clearTimeout(t) }, [named])
  const name = o?.name ?? ''
  useEffect(() => { document.title = `LeurCast · ${name || 'Extra output'}` }, [name])
  const frame = useMemo(() => (live ? computeView(live) : null), [live])

  if (!live || !settings || !frame || !o) return <div className="h-screen w-screen bg-black" />
  const covered = video && o.videos !== 'off'
  return (
    <AudienceLayoutContext.Provider value={DEFAULT_AUDIENCE_LAYOUT}>
      <OutputSoundContext.Provider value={{ play: false, muted: true, sink: '' }}>
        <div className="flex h-screen w-screen items-center justify-center overflow-hidden bg-black" style={{ cursor: 'none' }} data-extra-output={id}>
          <div style={{ width: `min(100vw, calc(100vh * ${o.width / o.height}))` }}>
            <Stage w={o.width} h={o.height}>
              <WebPictureContext.Provider value="only"><ExtraPicture o={o} frame={frame} settings={settings} cut={live.cut} covered={covered}
                foreground={<>{covered && <Video black={live.black} fit={o.videos === 'cover' ? 'cover' : 'contain'} />}{o.messages && <Messages overlay={overlay} settings={settings} w={o.width} h={o.height} />}</>} /></WebPictureContext.Provider>
            </Stage>
          </div>
        </div>
        {named && <div className="pointer-events-none fixed inset-0 grid place-items-center" data-screen-identify={extraRoute(id)}>
          <span className="max-w-[92vw] rounded-[2vmin] bg-[#0b1220]/90 px-[4vmin] py-[3vmin] text-center text-[9vmin] font-bold leading-tight text-white" style={{ overflowWrap: 'anywhere' }}>{o.name}</span>
        </div>}
      </OutputSoundContext.Provider>
    </AudienceLayoutContext.Provider>
  )
}
