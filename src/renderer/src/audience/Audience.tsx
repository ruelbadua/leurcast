import { useSteadySrc } from '../components/mediaScheme'
import { OutputSoundContext } from '../components/LiveInput'
import { clickerAction } from '@shared/clicker'
import { useAudioOutput } from '../lib/audioOutput'
import { soundSink } from '@shared/audioRoutes'
import { DEFAULT_CAMERA } from '@shared/camera'
import { lyricsOf } from '@shared/browserOutput'
import { useCameraPlacement } from '../components/CameraLayer'
import { dropKeptWeb, KeepWebContext } from '../components/keptWeb'
import { useEffect, useMemo, useRef, useState, type SyntheticEvent } from 'react'
import { create } from 'zustand'
import { describeMediaError } from '@shared/media'
import { followStep } from '@shared/mediaFollow'
import { audienceReadyOnce, releaseIfGone } from '../lib/mediaLifecycle'
import { computeView } from '@shared/liveReducer'
import type { LiveState, MediaState, Settings } from '@shared/types'
import { AudienceLayoutContext, mediaUrl, OutputView, Stage } from '../components/OutputView'
import { DEFAULT_AUDIENCE_LAYOUT } from '@shared/audienceLayout'
import { OverlayLayer, useNow } from '../components/OverlayLayer'
import { initialOverlay } from '@shared/overlays'
import type { OverlayState } from '@shared/types'
import { DEFAULT_KEY_STYLE, isKeyLook, type KeyStyle } from '@shared/output2'
import { DEFAULT_OUTPUT_MAPPING, type Part } from '@shared/outputMap'
import { MappedOutput, needsMapping } from '../components/MappedOutput'
import { ScreenIdentify } from '../components/ScreenIdentify'

/** Full-screen video, or background audio. The operator drives it; this component plays it and reports back. */
/** `follower`: the second screen plays the same video in step, always muted (the sound comes from the main audience screen), and never reports back. */
/** Round 81: seconds a playing file may take to open on the main screen before it counts as one the screen cannot play. */
export const WATCH_OPEN_SECONDS = 15

/** Round 161: `preview` (the stage display) plays the video's small preview copy; the audience screens always play the original. */
export function Foreground({ state, black, follower = false, sink = '', fit = 'contain', preview = false }: { state: MediaState; black: boolean; follower?: boolean; sink?: string; fit?: 'contain' | 'cover'; preview?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null)
  // The room's videos and sounds go to the chosen output (a new element for each file, so it is set again for each).
  useAudioOutput(ref, follower ? '' : sink, undefined, [state.asset?.id])
  const lastToken = useRef(0)
  const lastReport = useRef(0)
  const asset = state.asset
  const src = useSteadySrc(asset ? mediaUrl(preview && follower ? 'preview' : 'asset', asset.id) : '')
  // Round 77: the share of frames dropped since the last measurement (about a second), so LeurCast can tell when this computer
  // struggles with the file and stop decoding extra copies of it elsewhere.
  const quality = useRef({ since: 0, at: 0, total: 0, dropped: 0, rate: undefined as number | undefined })
  const dropRate = (el: HTMLVideoElement, status: MediaState['status']): number | undefined => {
    const q = quality.current
    if (status !== 'playing' || typeof el.getVideoPlaybackQuality !== 'function') { q.at = 0; q.since = 0; return undefined }
    const pq = el.getVideoPlaybackQuality(), now = Date.now()
    // The first seconds after a start or a jump are left out: every computer drops a few frames while the decoder warms up.
    if (!q.since) q.since = now
    if (now - q.since < 3000) { q.at = 0; return undefined }
    if (!q.at || pq.totalVideoFrames < q.total) { Object.assign(q, { at: now, total: pq.totalVideoFrames, dropped: pq.droppedVideoFrames, rate: undefined }); return undefined }
    if (now - q.at < 1000) return q.rate
    const frames = pq.totalVideoFrames - q.total, dropped = pq.droppedVideoFrames - q.dropped
    // No frames at all in a second while playing is the worst case (a frozen picture), not "nothing to say".
    const rate = frames > 0 ? Math.min(1, Math.max(0, dropped / frames)) : 1
    Object.assign(q, { at: now, total: pq.totalVideoFrames, dropped: pq.droppedVideoFrames, rate })
    return rate
  }
  const report = (status: MediaState['status'], error: string | null = null) => {
    const el = ref.current
    if (!el || follower) return
    const rate = asset?.kind === 'video' ? dropRate(el, status) : undefined
    void window.api.media.report({
      positionMs: Math.round(el.currentTime * 1000), durationMs: Number.isFinite(el.duration) ? Math.round(el.duration * 1000) : 0, status, error,
      ...(rate !== undefined ? { dropRate: Math.round(rate * 1000) / 1000 } : {})
    })
  }

  // Volume, mute and loop. Black screen silences a video (a music file keeps playing).
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.volume = state.volume
    el.muted = follower || state.muted || (black && asset?.kind === 'video')
    el.loop = state.loop
  }, [state.volume, state.muted, state.loop, black, asset])

  // Play or pause on request. A refusal to play is reported, never ignored.
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (state.playing) {
      el.play().catch((e: Error) => { if (e.name !== 'AbortError') report('error', e.name === 'NotSupportedError' ? describeMediaError(4) : describeMediaError(el.error?.code)) })
    } else el.pause()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.playing, asset?.id])

  // A fresh playback session starts its seek numbering again.
  useEffect(() => { if (!state.asset) lastToken.current = 0 }, [state.asset])

  // Round 79: when a video leaves the screen, its decoder and buffered frames are let go at once (emptying the element's source
  // and loading nothing), instead of whenever the page next tidies its memory: about 100 MB per screen for a 1080p file.
  // Round 83: only a video that has really left the page is emptied. React's development mode (npm run dev) runs this clean-up once
  // on a video that is still on screen, as a check; emptying that one removed its file for good, so the audience screen stayed
  // black on "Loading" (Rounds 79 to 82). The check now waits a moment and leaves a video that is still on the page alone.
  useEffect(() => {
    const el = ref.current
    return () => { if (el) releaseIfGone(el) }
  }, [asset?.id])

  useEffect(() => {
    const el = ref.current
    if (!el || !state.seek || state.seek.token === lastToken.current) return
    lastToken.current = state.seek.token
    el.currentTime = state.seek.ms / 1000
  }, [state.seek])

  // Round 40: a follower (second screen, stage display) stays in step with the main screen, which reports four times a second.
  // Round 76: gently (see shared/mediaFollow.ts). Jumping at every half-second difference froze the stage picture on a slower
  // computer and made the audience screen stutter.
  const lastJump = useRef(0)
  useEffect(() => {
    const el = ref.current
    if (!follower || !el) return
    if (!state.playing || state.status !== 'playing' || !(state.positionMs > 0)) { if (el.playbackRate !== 1) el.playbackRate = 1; return }
    const now = Date.now()
    const step = followStep({ curSec: el.currentTime, wantSec: state.positionMs / 1000, durationSec: Number.isFinite(el.duration) ? el.duration : 0, loop: el.loop, busy: el.seeking || el.readyState < 2, now, lastJumpAt: lastJump.current })
    if (step.seekTo !== undefined) { lastJump.current = now; el.currentTime = step.seekTo }
    if (el.playbackRate !== step.rate) el.playbackRate = step.rate
  }, [follower, state.positionMs, state.playing, state.status])

  // Round 81: the main screen keeps the video going. Once a second, a video that should be playing but sits paused (a refused or
  // lost play request) is asked to play again; one that has not even opened after 15 seconds is reported as an error, so the
  // operator sees a reason instead of a black, paused screen.
  const wantPlay = useRef(state.playing)
  wantPlay.current = state.playing
  useEffect(() => {
    if (follower || !asset) return
    let stuck = 0, empty = 0, told = false
    const t = setInterval(() => {
      const el = ref.current
      if (!el || !wantPlay.current || el.ended || el.error) { stuck = 0; empty = 0; return }
      if (el.readyState === 0) {
        if (++empty >= WATCH_OPEN_SECONDS && !told) { told = true; report('error', 'This screen could not open the file. Convert it to MP4 (H.264 video, AAC audio) in the Media library and try again.') }
        return
      }
      empty = 0
      if (!el.paused || el.readyState < 2) { stuck = 0; return }
      if (++stuck >= 2) {
        stuck = 0
        el.play().catch((e: Error) => { if (e.name !== 'AbortError') report('error', e.name === 'NotSupportedError' ? describeMediaError(4) : describeMediaError(el.error?.code)) })
      }
    }, 1000)
    return () => clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [follower, asset?.id])

  if (!asset) return null
  // Round 81: events from a video that has already left the screen (it is emptied when the next one comes) are never reported
  // as the new one's.
  const mine = (e: SyntheticEvent<HTMLMediaElement>): boolean => e.currentTarget === ref.current
  const shared = {
    ref,
    src,
    preload: 'auto' as const,
    onLoadedMetadata: (e: SyntheticEvent<HTMLMediaElement>) => {
      if (!mine(e)) return
      // Opened while the video is already playing: start where the main screen is.
      if (follower && ref.current && state.positionMs > 0) ref.current.currentTime = state.positionMs / 1000
      report(state.playing ? 'loading' : 'paused')
    },
    onPlaying: (e: SyntheticEvent<HTMLMediaElement>) => { if (mine(e)) report('playing') },
    onSeeking: () => { quality.current.since = 0; quality.current.at = 0 },
    onPause: (e: SyntheticEvent<HTMLMediaElement>) => { const el = ref.current; if (mine(e) && el && !el.ended) report('paused') },
    onEnded: (e: SyntheticEvent<HTMLMediaElement>) => { if (mine(e)) report('ended') },
    onError: (e: SyntheticEvent<HTMLMediaElement>) => { if (mine(e)) report('error', describeMediaError(ref.current?.error?.code)) },
    onTimeUpdate: (e: SyntheticEvent<HTMLMediaElement>) => {
      if (!mine(e)) return
      const now = Date.now()
      if (now - lastReport.current > 250) { lastReport.current = now; report(ref.current?.paused ? 'paused' : 'playing') }
    }
  }
  return asset.kind === 'video'
    ? <video key={asset.id} {...shared} playsInline style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: fit, background: '#000' }} />
    : <audio key={asset.id} {...(shared as object)} />
}

/** "Words only" on the second screen: the live words in large plain text on black. */
function WordsOnly({ frame, w, h, scale, altColor }: { frame: ReturnType<typeof computeView>; w: number; h: number; scale: number; altColor: string }) {
  const words = frame.black || frame.test ? '' : lyricsOf(frame)
  const size = Math.round((h / 11) * (scale / 100))
  return (
    <div style={{ position: 'absolute', inset: 0, width: w, height: h, background: '#000', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '5%', boxSizing: 'border-box', textAlign: 'center', fontFamily: '"Segoe UI", "Nirmala UI", "Malgun Gothic", "Microsoft YaHei", system-ui, sans-serif' }}>
      <div>
        <div style={{ color: '#fff', fontSize: size, fontWeight: 700, lineHeight: 1.25, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{words}</div>
        {words && frame.alt && <div style={{ color: altColor, fontSize: Math.round(size * 0.7), fontStyle: 'italic', lineHeight: 1.25, marginTop: '0.4em', whiteSpace: 'pre-wrap' }}>{frame.alt}</div>}
      </div>
    </div>
  )
}

/**
 * Graphics for a vision mixer. Fill: the live words (and, if chosen, the lower thirds and messages) on black, without backgrounds or
 * video. Key: exactly the same shapes, turned white, on black: the matte that tells the mixer where the fill shows and how much
 * (a band at 70% gives a 70% grey key, so it stays see-through on the stream as it is here).
 */
function KeyGraphics({ frame, w, h, ks, matte, overlay, settings }: {
  frame: ReturnType<typeof computeView>; w: number; h: number; ks: KeyStyle; matte: boolean; overlay: OverlayState; settings: Settings
}) {
  const now = useNow(250)
  const words = frame.black || frame.test ? '' : lyricsOf(frame)
  const size = Math.round((h / (ks.layout === 'lower' ? 16 : 11)) * (ks.size / 100))
  const lower = ks.layout === 'lower'
  const text = words && (
    <div data-key-words style={{
      position: 'absolute', left: lower ? '6%' : '8%', right: lower ? '6%' : '8%', ...(lower ? { bottom: '6%' } : { top: '50%', transform: 'translateY(-50%)' }),
      padding: ks.band ? `${Math.round(size * 0.35)}px ${Math.round(size * 0.7)}px` : 0, borderRadius: Math.round(size * 0.25),
      background: ks.band ? `rgba(0,0,0,${ks.bandOpacity / 100})` : 'transparent', textAlign: 'center',
      fontFamily: '"Segoe UI", "Nirmala UI", "Malgun Gothic", "Microsoft YaHei", system-ui, sans-serif'
    }}>
      <div style={{ color: '#fff', fontSize: size, fontWeight: 700, lineHeight: 1.2, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', textShadow: ks.band ? 'none' : '0 2px 6px rgba(0,0,0,.8)' }}>{words}</div>
      {frame.alt && <div style={{ color: settings.secondLanguage?.color ?? '#ffe08a', fontSize: Math.round(size * 0.7), fontStyle: 'italic', lineHeight: 1.2, marginTop: '0.3em', whiteSpace: 'pre-wrap' }}>{frame.alt}</div>}
    </div>
  )
  return (
    <div style={{ position: 'absolute', inset: 0, width: w, height: h, background: '#000', overflow: 'hidden' }}>
      {/* The key is the fill with every colour turned to white, keeping how see-through each part is. */}
      <div style={{ position: 'absolute', inset: 0, filter: matte ? 'brightness(0) invert(1)' : undefined }}>
        {text}
        {ks.props && !frame.black && <OverlayLayer overlay={overlay} settings={settings} w={w} h={h} now={now} still={false} />}
      </div>
    </div>
  )
}

/**
 * Round 79: the playing video's state changes four times a second (its position). Kept in its own small store, so only the video
 * itself and what shows its time redraw, not the whole slide, its background and its words, eight times a second.
 */
const useAudienceMedia = create<{ media: MediaState | null }>(() => ({ media: null }))

function AudienceForeground({ black, follower, sink }: { black: boolean; follower: boolean; sink: string }) {
  const media = useAudienceMedia((s) => s.media)
  return media?.asset ? <Foreground state={media} black={black} follower={follower} sink={sink} /> : null
}

/** The props, lower thirds and messages with their own clock (a timer on screen needs the time; the slide under it does not). */
function TimedOverlay({ overlay, settings, w, h }: { overlay: OverlayState; settings: Settings; w: number; h: number }) {
  const now = useNow(250)
  return <OverlayLayer overlay={overlay} settings={settings} w={w} h={h} now={now} still={false} />
}

/** The main audience screen, or (with `second`) the second audience screen in the look chosen in Settings. */
export function Audience({ second = false }: { second?: boolean }) {
  const [live, setLive] = useState<LiveState | null>(null)
  const [settings, setSettings] = useState<Settings | null>(null)
  const mediaKind = useAudienceMedia((s) => s.media?.asset?.kind ?? null)
  const setMedia = (media: MediaState | null) => useAudienceMedia.setState({ media })
  const [overlay, setOverlay] = useState<OverlayState>(initialOverlay)

  useEffect(() => {
    // Ignore stale states: only accept a revision at least as new as what we hold.
    const accept = (s: LiveState) => setLive((p) => (!p || s.revision >= p.revision ? s : p))
    const off1 = window.api.live.onState(accept)
    const off2 = window.api.settings.onChanged(setSettings)
    const off3 = window.api.media.onState(setMedia)
    const off4 = window.api.overlay.onState((s) => setOverlay((p) => (s.revision >= p.revision ? s : p)))
    void window.api.overlay.state().then((s) => setOverlay((p) => (s.revision >= p.revision ? s : p)))
    void window.api.live.get().then(accept)
    void window.api.settings.get().then(setSettings)
    // The main screen owns playback (it comes back paused: nothing restarts by itself); the second screen only follows it.
    if (second) void window.api.media.state().then(setMedia)
    else void audienceReadyOnce().then(setMedia)
    // Esc leaves full screen only. It never closes the screen or changes what is shown.
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { void (second ? window.api.output2.requestWindowed() : window.api.audience.requestWindowed()); return }
      // A clicker's keys are handed to the operator, which owns the slide position.
      const a = clickerAction(e)
      if (a) { e.preventDefault(); window.api.clicker?.(a) }
    }
    window.addEventListener('keydown', onKey)
    return () => { off1(); off2(); off3(); off4(); window.removeEventListener('keydown', onKey) }
  }, [second])

  // The camera is opened only while the projector's scene needs it, and released again when it does not.
  const cam = settings?.camera ?? DEFAULT_CAMERA
  const look = second ? settings?.output2?.look ?? 'mirror' : 'mirror'
  const camOn = !!settings && (look === 'mirror' || !!settings.outputMapping?.blend.on)
  const camera = useCameraPlacement(cam, camOn, settings?.outputWidth ?? 1920, settings?.outputHeight ?? 1080, live ? lyricsOf(computeView(live)) : '')

  // Round 222: the last web presentation is kept open out of sight, for Previous (see keptWeb.tsx). Nothing live: nothing is kept.
  const liveId = live?.current?.id ?? '', back = live?.back === true
  const keepWeb = useMemo(() => ({ slide: liveId, back }), [liveId, back])
  const ended = !!live && !live.current && !live.frozen
  useEffect(() => { if (!ended) return; const t = setTimeout(dropKeptWeb, 5000); return () => clearTimeout(t) }, [ended]) // after the last slide has faded out

  if (!live || !settings) return <div className="h-screen w-screen bg-black" />
  const { outputWidth: w, outputHeight: h } = settings
  const frame = computeView(live)
  const mapping = settings.outputMapping ?? DEFAULT_OUTPUT_MAPPING
  // Edge blending: one wide picture across both projectors; the audience screen is the left one, the second screen the right one.
  const part: Part = mapping.blend.on ? (second ? 'right' : 'left') : 'whole'
  const shown = mapping.blend.on ? 'mirror' : look
  const map = second ? mapping.screen2 : mapping.audience
  const fg = mediaKind ? <AudienceForeground black={live.black} follower={second} sink={soundSink(settings.audioOutput, mediaKind === 'audio' ? 'audio' : 'video')} /> : null
  const ks = settings.output2.key ?? DEFAULT_KEY_STYLE
  const keyProps = { frame, ks, overlay, settings }
  const picture = isKeyLook(shown)
    ? (shown === 'keyFill'
      ? <><div style={{ position: 'absolute', left: 0, top: 0, width: w / 2, height: h }}><KeyGraphics {...keyProps} w={w / 2} h={h} matte={false} /></div>
          <div style={{ position: 'absolute', left: w / 2, top: 0, width: w / 2, height: h }}><KeyGraphics {...keyProps} w={w / 2} h={h} matte /></div></>
      : <KeyGraphics {...keyProps} w={w} h={h} matte={shown === 'key'} />)
    : shown === 'words'
      ? <WordsOnly frame={frame} w={w} h={h} scale={settings.output2.wordsScale} altColor={settings.secondLanguage?.color ?? '#ffe08a'} />
      : <OutputView frame={frame} camera={camera} w={w} h={h} fadeMs={settings.transitionMs} mode={settings.transitionType} cut={live.cut} zoom={live.zoom} covered={mediaKind === 'video'}
          watermark={shown === 'mirror' ? settings.watermark : undefined} creditScale={settings.ccli?.creditScale} altStyle={settings.secondLanguage}
          foreground={<>{fg}{shown === 'mirror' && <TimedOverlay overlay={overlay} settings={settings} w={w} h={h} />}</>} />
  const stage = <Stage w={w} h={h}>{picture}</Stage>
  return (
    <AudienceLayoutContext.Provider value={settings.audienceLayout ?? DEFAULT_AUDIENCE_LAYOUT}>
    <KeepWebContext.Provider value={keepWeb}>
    <OutputSoundContext.Provider value={{ play: !second, muted: settings.cameraAudioMuted ?? true, sink: soundSink(settings.audioOutput, 'camera') }}>
    {needsMapping(map, part)
      ? <div className="relative h-screen w-screen overflow-hidden bg-black" style={{ cursor: 'none' }} data-output-mapped={part}>
          <MappedOutput map={map} part={part} blend={mapping.blend} aspect={w / h} maskUrl={map.maskAssetId ? mediaUrl('asset', map.maskAssetId) : null}>{stage}</MappedOutput>
        </div>
      : <div className="flex h-screen w-screen items-center justify-center bg-black" style={{ cursor: 'none' }}>
          <div style={{ width: `min(100vw, calc(100vh * ${w / h}))` }}>{stage}</div>
        </div>}
    <ScreenIdentify role={second ? 'output2' : 'audience'} names={settings.screenNames} />
    </OutputSoundContext.Provider>
    </KeepWebContext.Provider>
    </AudienceLayoutContext.Provider>
  )
}
