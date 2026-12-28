import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { chordSheet, convertText, hasAnyChords } from '@shared/chords'
import { activeMessages, allTimers, formatTimer, withScreen } from '@shared/overlays'
import { ATTENTION_BOX, stageBoxes, stageMessages, stageTimerText, stageVisual, statusText } from '@shared/stage'
import { COUNTDOWN_PROP } from '@shared/overlays'
import { computeView } from '@shared/liveReducer'
import { frameCaption } from '@shared/stage'
import { SlideFrame } from '../components/OutputView'
import type { LiveState, MediaState, OverlayState, Settings, StageElement, StageFeed, StageLayout } from '@shared/types'
import { clockText } from '../components/OverlayLayer'
import { CountdownView } from '../components/CountdownView'
import { Foreground } from '../audience/Audience'
import { VideoStill } from '../components/VideoStill'
import { videoCopyStill } from '@shared/mediaFollow'
import type { StageSong } from '@shared/stageAuto'
import { DEFAULT_FORMAT } from '@shared/format'

/** Text that shrinks until it fits its box, so long lyrics never overflow and short ones stay as large as the layout allows. */
function FitText({ text, maxPx, color, bold, align, boxKey, grow = false }: { text: string; maxPx: number; color: string; bold: boolean; align: StageElement['align']; boxKey: string; grow?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const overflows = (): boolean => el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1
    if (grow) {
      // Auto-fill: the largest size that still fits, found by halving the search range. Short text gets big, long text gets small.
      let lo = 10, hi = Math.max(40, Math.round(el.clientHeight))
      for (let i = 0; i < 14 && hi - lo > 1; i++) {
        const mid = Math.floor((lo + hi) / 2)
        el.style.fontSize = `${mid}px`
        if (overflows()) hi = mid; else lo = mid
      }
      el.style.fontSize = `${lo}px`
      return
    }
    let size = Math.max(10, Math.round(maxPx))
    el.style.fontSize = `${size}px`
    for (let i = 0; i < 40 && size > 10 && (el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1); i++) {
      size = Math.max(10, Math.floor(size * 0.93))
      el.style.fontSize = `${size}px`
    }
  }, [text, maxPx, boxKey, grow])
  return (
    <div ref={ref} style={{ width: '100%', height: '100%', overflow: 'hidden', color, fontWeight: bold ? 700 : 400, textAlign: align, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', lineHeight: 1.15, display: 'flex', alignItems: 'center', justifyContent: align === 'left' ? 'flex-start' : align === 'right' ? 'flex-end' : 'center' }}>
      <span style={{ width: '100%' }}>{text}</span>
    </div>
  )
}

/**
 * Round 190: the whole song in two columns (one in an upright box), at the largest size that holds all of it. The part being sung is
 * marked and its slide is the brightest; a part that comes back shows only its name, and its words above are marked too.
 */
function FullSong({ song, maxPx, w, h, color, bold, hc }: { song: StageSong; maxPx: number; w: number; h: number; color: string; bold: boolean; hc: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const sig = JSON.stringify(song.parts), cols = w < h * 0.9 ? 1 : 2
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const over = (): boolean => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1
    let lo = 8, hi = Math.max(9, Math.round(maxPx))
    el.style.fontSize = `${hi}px`
    if (!over()) return
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; el.style.fontSize = `${mid}px`; if (over()) hi = mid; else lo = mid }
    el.style.fontSize = `${lo}px`
  }, [sig, maxPx, w, h, cols])
  const accent = hc ? '#ffd400' : '#3aa6ff'
  return (
    <div ref={ref} data-full-song={cols} style={{ width: '100%', height: '100%', overflow: 'hidden', columnCount: cols, columnGap: '1.2em', columnFill: 'auto', lineHeight: 1.18, color, fontWeight: bold ? 700 : 400, overflowWrap: 'anywhere' }}>
      {song.parts.map((p, i) => {
        const on = i === song.part, words = i === song.words
        return (
          <div key={i} data-song-part={on ? 'live' : words ? 'words' : ''} style={{ breakInside: 'avoid', padding: '0.15em 0.4em 0.25em', marginBottom: '0.3em', borderLeft: `0.16em solid ${on || words ? accent : 'transparent'}`, background: on || words ? 'rgba(58,166,255,0.16)' : undefined, opacity: on || words || hc ? 1 : 0.72 }}>
            {p.label && <div style={{ fontSize: '0.62em', fontWeight: 700, letterSpacing: '0.04em', color: on ? accent : hc ? '#ffffff' : '#9aa4b8' }}>{p.label.toUpperCase()}{on && p.of !== undefined ? ' ◀' : ''}</div>}
            {p.slides.map((t, n) => <div key={n} style={{ whiteSpace: 'pre-wrap', opacity: words && n !== song.slide && !hc ? 0.75 : 1, ...(words && n === song.slide ? { color: hc ? '#ffd400' : '#ffffff' } : {}) }}>{t}</div>)}
          </div>
        )
      })}
    </div>
  )
}

/**
 * The stage (confidence) display. Everything on it comes from the operator's layout: which items appear, where, how big.
 * It shows the live lyrics even when the audience text is cleared, plus what is next, timers, the clock and stage messages.
 */
export function StageView({ feed, layout, overlay, settings: saved, now, width, height, media, live }: {
  feed: StageFeed; layout: StageLayout; overlay: OverlayState; settings: Pick<Settings, 'timers' | 'countdown'> & Partial<Pick<Settings, 'outputWidth' | 'outputHeight' | 'countdownDesigns' | 'videoCopies'>>; now: number; width: number; height: number; media?: Pick<MediaState, 'asset' | 'positionMs' | 'durationMs' | 'status'> | MediaState | null
  /** What the audience sees, for "Live screen" boxes (the stage window has it; previews while editing a layout do not). */
  live?: LiveState | null
}) {
  const hc = layout.highContrast
  const base = height / 13
  const says = stageMessages(activeMessages(overlay, now))
  const status = statusText(feed)
  // Round 77: a still picture of the playing video instead of another copy, when chosen or when the audience screen struggles.
  const settings = withScreen(saved, overlay)
  const stillVideo = videoCopyStill(settings.videoCopies, media && 'heavy' in media ? media : null)
  const playingVideo = (h: number): ReactNode => media && 'playing' in media && media.asset
    ? (stillVideo ? <VideoStill assetId={media.asset.id} title={media.asset.title} positionMs={media.positionMs} durationMs={media.durationMs} scale={Math.max(0.6, h / 1080 * 1.6)} /> : <Foreground state={media} black={false} follower preview />)
    : null
  const render = (e: StageElement) => {
    const size = base * (e.fontScale / 100)
    const color = hc ? (e.kind === 'next' || e.kind === 'nextItem' || e.kind === 'notes' ? '#ffd400' : e.kind === 'status' ? '#ff4d4d' : '#ffffff') : e.color
    const bold = hc ? true : e.bold
    const boxKey = `${Math.round(width)}x${Math.round(height)}:${e.x},${e.y},${e.w},${e.h}`
    // Live zoom: the slide's words are magnified inside their own box, like the audience's slide.
    const zoomed = (node: ReactNode) => {
      const z = feed.zoom
      return z && z.scale > 1
        ? <div style={{ width: '100%', height: '100%', overflow: 'hidden' }}><div style={{ width: '100%', height: '100%', transform: `scale(${z.scale})`, transformOrigin: `${z.x}% ${z.y}%` }}>{node}</div></div>
        : node
    }
    // Round 40: a picture, video or web page on air shows in the Current box (and in Chords when there are none), in step with the
    // audience screen and in its shape; words slides stay words. Only the stage window plays it (a layout preview shows the words).
    const visualBox = (): ReactNode | null => {
      if (e.media === false || !live) return null
      const f = computeView(live)
      const kind = stageVisual(f, media?.asset?.id ? media : null) // the layout editor's sample video (id 0) is only for the time left
      if (kind === 'text') return null
      const ow = settings.outputWidth ?? 1920, oh = settings.outputHeight ?? 1080
      const bw = (width * e.w) / 100, bh = (height * e.h) / 100
      const sc = Math.min(bw / ow, bh / oh)
      return (
        <div data-stage-media={kind} style={{ width: '100%', height: '100%', display: 'grid', placeItems: 'center', overflow: 'hidden' }}>
          <div style={{ width: ow * sc, height: oh * sc, position: 'relative', overflow: 'hidden', background: '#000' }}>
            {kind === 'video' && media && 'playing' in media
              ? playingVideo(oh * sc)
              : <div style={{ width: ow, height: oh, transform: `scale(${sc})`, transformOrigin: '0 0', position: 'absolute', left: 0, top: 0 }}>
                  <SlideFrame text={f.text} background={f.background} format={f.format} media={f.media ?? null} elements={f.elements} w={ow} h={oh} still={false} play motion stillBackdrop />
                </div>}
          </div>
        </div>
      )
    }
    const fit = (text: string) => <FitText text={text} maxPx={size} color={color} bold={bold} align={e.align} boxKey={boxKey} grow={!!layout.autoFill && e.kind !== 'timer' && e.kind !== 'clock' && e.kind !== 'videoTime'} />
    switch (e.kind) {
      case 'title': return fit(feed.title)
      case 'section': return fit(feed.section)
      case 'position': return fit(feed.position)
      case 'current': return visualBox() ?? zoomed(fit(feed.current))
      case 'fullSong': return feed.song ? <FullSong song={feed.song} maxPx={size} w={(width * e.w) / 100} h={(height * e.h) / 100} color={color} bold={bold} hc={hc} /> : visualBox() ?? zoomed(fit(feed.current))
      case 'status': return fit(status)
      case 'videoTime': {
        // How long the playing video or audio has left (counting down). Empty when nothing is playing.
        const left = media && media.asset && media.durationMs > 0 && media.status !== 'idle' ? Math.max(0, media.durationMs - media.positionMs) : null
        return fit(left === null ? '' : `${e.showLabel ? `${media?.asset?.title ?? 'Video'}  ` : ''}${formatTimer({ ms: left, done: left === 0, direction: 'down' })}`)
      }
      case 'clock': return fit(clockText(now))
      case 'timer': return fit(stageTimerText(e, feed.plan, allTimers(settings), overlay, now))
      case 'chords': {
        const raw = feed.chords && hasAnyChords(feed.chords) ? feed.chords : ''
        if (!raw) return visualBox() ?? zoomed(fit(feed.current))
        // The song may ask for Nashville numbers (it can only be shown that way when the key is known).
        const shown = feed.chordMode === 'numbers' && feed.key ? convertText(raw, 'numbers', feed.key) : raw
        const rows = chordSheet(shown).flatMap((r) => (r.chords ? [{ t: r.chords, chord: true }, { t: r.lyrics, chord: false }] : [{ t: r.lyrics, chord: false }]))
        const boxW = (width * e.w) / 100, boxH = (height * e.h) / 100
        const cols = Math.max(8, ...rows.map((r) => r.t.length))
        const px = Math.max(10, Math.min(size, boxH / (rows.length * 1.2), boxW / (cols * 0.62))) // fits the box, never bigger than asked
        return zoomed(
          <div style={{ width: '100%', height: '100%', overflow: 'hidden', fontFamily: 'ui-monospace, Menlo, Consolas, monospace', fontSize: px, lineHeight: 1.2, whiteSpace: 'pre', fontWeight: bold ? 700 : 500 }}>
            {rows.map((r, n) => <div key={n} style={{ color: r.chord ? (hc ? '#ffd400' : '#3aa6ff') : color, fontWeight: 700 }}>{r.t || ' '}</div>)}
          </div>
        )
      }
      case 'notes':
        return (
          <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column' }}>
            {e.showLabel && feed.notes && <div style={{ fontSize: Math.max(10, size * 0.45), color: hc ? '#ffd400' : '#7f8aa3', fontWeight: 700, letterSpacing: 1 }}>NOTES</div>}
            <div style={{ flex: 1, minHeight: 0 }}>{fit(feed.notes ?? '')}</div>
          </div>
        )
      case 'sermon':
        return (
          <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column' }}>
            {e.showLabel && feed.sermon && <div style={{ fontSize: Math.max(10, size * 0.45), color: hc ? '#ffd400' : '#7f8aa3', fontWeight: 700, letterSpacing: 1 }}>SERMON NOTES{feed.sermonPage ? ` · ${feed.sermonPage}` : ''}</div>}
            <div style={{ flex: 1, minHeight: 0 }}>{fit(feed.sermon ?? '')}</div>
          </div>
        )
      case 'nextItem': return fit(feed.nextItem ? `${e.showLabel ? 'NEXT UP: ' : ''}${feed.nextItem}` : '')
      case 'next': {
        // Round 104: a next slide with no words of its own (a picture, a web page, a designed slide with pictures) is drawn as a
        // small still of what the audience will see, as the Current box does; a words slide stays words, big enough to read.
        // Round 197: a web page cannot be drawn before it is on screen (only a card with its address): its name, large, says more.
        const ns = feed.nextSlide, web = !!feed.next && !!ns?.elements?.some((x) => x.kind === 'web')
        if (ns && !web && e.media !== false && stageVisual({ text: ns.text, media: ns.media ?? null, elements: ns.elements ?? null, black: false }, null) === 'slide') {
          const ow = settings.outputWidth ?? 1920, oh = settings.outputHeight ?? 1080
          const bw = (width * e.w) / 100, bh = (height * e.h) / 100
          const sc = Math.min(bw / ow, bh / oh)
          return (
            <div data-stage-next="slide" style={{ width: '100%', height: '100%', display: 'grid', placeItems: 'center', overflow: 'hidden' }}>
              <div style={{ width: ow * sc, height: oh * sc, position: 'relative', overflow: 'hidden', background: '#000' }}>
                <div style={{ width: ow, height: oh, transform: `scale(${sc})`, transformOrigin: '0 0', position: 'absolute', left: 0, top: 0 }}>
                  <SlideFrame text={ns.text} background={ns.background} format={ns.format ?? DEFAULT_FORMAT} media={ns.media ?? null} elements={ns.elements} w={ow} h={oh} still />
                </div>
              </div>
            </div>
          )
        }
        return (
          <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column' }}>
            {e.showLabel && feed.next && <div style={{ fontSize: Math.max(10, size * 0.45), color: hc ? '#ffd400' : '#7f8aa3', fontWeight: 700, letterSpacing: 1 }}>NEXT{feed.nextSection ? ` · ${feed.nextSection}` : ''}</div>}
            <div style={{ flex: 1, minHeight: 0 }}>{fit(feed.next)}</div>
          </div>
        )
      }
      case 'livePreview': {
        const ow = settings.outputWidth ?? 1920, oh = settings.outputHeight ?? 1080
        if (!live) return <div style={{ width: '100%', height: '100%', display: 'grid', placeItems: 'center', color: '#5c6680', fontSize: Math.max(10, base * 0.35), background: '#0b0d12' }}>What the audience sees</div>
        const f = computeView(live)
        const bw = (width * e.w) / 100, bh = (height * e.h) / 100
        const sc = Math.min(bw / ow, bh / oh)
        return (
          <div style={{ width: '100%', height: '100%', display: 'grid', placeItems: 'center', overflow: 'hidden' }}>
            <div style={{ width: ow * sc, height: oh * sc, position: 'relative', overflow: 'hidden', background: '#000' }}>
              <div style={{ width: ow, height: oh, transform: `scale(${sc})`, transformOrigin: '0 0', position: 'absolute', left: 0, top: 0 }}>
                {/* Round 40: the live screen box plays what the audience sees: web pages, video backgrounds and a playing video item. */}
                {!f.black && f.text !== undefined && <SlideFrame text={f.text} background={f.background} format={f.format} media={f.media ?? null} elements={f.elements} w={ow} h={oh} still={false} play motion stillBackdrop />}
                {!f.black && stageVisual(f, media) === 'video' && media && 'playing' in media && <div style={{ position: 'absolute', inset: 0, width: ow, height: oh }}>{playingVideo(oh)}</div>}
              </div>
            </div>
          </div>
        )
      }
      case 'message': {
        const msgs = says.normal // the large ones are drawn over everything, below
        if (msgs.length === 0) return null
        if (e.frame) {
          const t = msgs.map((m) => m.def.text).join('   ·   ')
          return <FitText text={t} maxPx={size} color={hc ? '#ffffff' : e.color} bold align="center" boxKey={boxKey} />
        }
        const text = msgs.map((m) => m.def.text).join('   ·   ')
        const first = msgs[0].def
        return (
          <div style={{ width: '100%', height: '100%', background: '#c2410c', display: 'flex', alignItems: 'center', overflow: 'hidden', padding: '0 2%' }}>
            <div style={{ width: '100%', ...(first.scroll ? { display: 'inline-block', whiteSpace: 'nowrap', animation: `ticker ${Math.max(8, Math.round(text.length * 0.22))}s linear infinite`, fontSize: size, fontWeight: 700, color: '#fff' } : {}) }}>
              {first.scroll ? text : <FitText text={text} maxPx={size} color="#ffffff" bold align="center" boxKey={boxKey} />}
            </div>
          </div>
        )
      }
    }
  }
  return (
    <div style={{ position: 'relative', width, height, background: hc ? '#000000' : layout.background, overflow: 'hidden', fontFamily: '"Segoe UI", system-ui, sans-serif' }}>
      {stageBoxes(layout.elements, feed).map((e) => {
        if (!e.frame) return <div key={e.id} style={{ position: 'absolute', left: `${e.x}%`, top: `${e.y}%`, width: `${e.w}%`, height: `${e.h}%` }}>{render(e)}</div>
        // A framed box: a rounded outline, and its caption set into the bottom edge (the background behind the caption cuts the line).
        const fc = hc ? '#ffffff' : e.frameColor ?? '#d8dce4'
        const cap = Math.max(9, Math.round(base * 0.32))
        return (
          <div key={e.id} style={{ position: 'absolute', left: `${e.x}%`, top: `${e.y}%`, width: `${e.w}%`, height: `${e.h}%` }}>
            <div style={{ position: 'absolute', inset: 0, border: `2px solid ${fc}`, borderRadius: Math.max(6, base * 0.18) }} />
            <div style={{ position: 'absolute', inset: 0, padding: `${Math.round(base * 0.18)}px ${Math.round(base * 0.3)}px ${Math.round(cap * 1.2)}px`, boxSizing: 'border-box', overflow: 'hidden' }}>{render(e)}</div>
            <div style={{ position: 'absolute', left: '50%', bottom: 0, transform: 'translate(-50%, 55%)', padding: '0 0.7em', background: hc ? '#000000' : layout.background, color: fc, fontSize: cap, fontWeight: 800, letterSpacing: '0.12em', whiteSpace: 'nowrap', lineHeight: 1 }}>{frameCaption(e)}</div>
          </div>
        )
      })}
      {says.large.length > 0 && (
        <div data-stage-attention={says.flash ? 'flash' : 'big'} className={says.flash ? 'stage-flash' : undefined}
          style={{ position: 'absolute', zIndex: 6, left: `${ATTENTION_BOX.x}%`, top: `${ATTENTION_BOX.y}%`, width: `${ATTENTION_BOX.w}%`, height: `${ATTENTION_BOX.h}%`, border: `${Math.max(3, base * 0.08)}px solid #ffffff`, borderRadius: base * 0.3, overflow: 'hidden', boxSizing: 'border-box', background: '#c2410c', padding: '1% 2%' }}>
          <FitText text={says.large.map((m) => m.def.text).join('   ·   ')} maxPx={base * (ATTENTION_BOX.fontScale / 100)} color="#ffffff" bold align="center" boxKey={`${Math.round(width)}x${Math.round(height)}:attention`} />
        </div>
      )}
      {overlay.props.includes(COUNTDOWN_PROP) && settings.countdown.showOn !== 'audience' && (
        <div style={{ position: 'absolute', inset: 0, zIndex: 5 }}><CountdownView cd={settings.countdown} overlay={overlay} now={now} w={width} h={height} designs={settings.countdownDesigns} /></div>
      )}
      {!feed.hasLive && <div style={{ position: 'absolute', left: 0, right: 0, bottom: '2%', textAlign: 'center', color: '#5c6680', fontSize: base * 0.5 }}>Nothing is live yet</div>}
    </div>
  )
}

/** Measures its parent and draws the stage view at that size (used by the stage window and by the setup preview). */
export function StageSurface(props: Omit<Parameters<typeof StageView>[0], 'width' | 'height'>) {
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 640, h: 360 })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth || 640, h: el.clientHeight || 360 }))
    ro.observe(el)
    setSize({ w: el.clientWidth || 640, h: el.clientHeight || 360 })
    return () => ro.disconnect()
  }, [])
  return <div ref={ref} style={{ width: '100%', height: '100%' }}><StageView {...props} width={size.w} height={size.h} /></div>
}
