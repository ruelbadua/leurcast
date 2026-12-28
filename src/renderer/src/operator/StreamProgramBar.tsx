import { useT } from './useT'
import { useEffect, useState } from 'react'
import { create } from 'zustand'
import { Blend, Cast, Clapperboard, EyeOff, LayoutTemplate, Link2, Pause, Play, Repeat, RotateCcw, Send, Settings2, Square, Timer } from 'lucide-react'
import { StreamScenesDialog } from './StreamScenes'
import { StreamLayoutDialog } from './StreamLayout'
import { activeLayoutId, applySavedLayout } from '@shared/streamLayout'
import { countdownFallback } from '@shared/streamCountdown'
import { computeView } from '@shared/liveReducer'
import { initialStreamProgram, streamProgramLabel, streamSlideProblem, streamVideoPos, type StreamProgramCommand, type StreamProgramState, type StreamVideo } from '@shared/streamProgram'
import { mediaUrl, OutputView, Stage } from '../components/OutputView'
import { useNow } from '../components/OverlayLayer'
import { useOperator } from './store'
import { usePreviewSlide } from './Monitors'
import { StreamLayoutView } from './StreamLayoutView'
import { DEFAULT_STREAM_TRANSITION, STREAM_TRANSITIONS, isStreamTransition, type StreamTransitionType } from '@shared/streamTransition'
import { toast } from './Toasts'
import { SaveTransition, TransitionChips } from './Presets'

const useStreamProgram = create<{ s: StreamProgramState }>(() => ({ s: initialStreamProgram }))
let listening = false
function listen(): void {
  if (listening || !window.api.streamProgram) return
  listening = true
  window.api.streamProgram.onState((s) => useStreamProgram.setState({ s }))
  void window.api.streamProgram.get().then((s) => { if (s) useStreamProgram.setState({ s }) }).catch(() => {})
}

const message = (e: unknown): string => (e instanceof Error ? e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : String(e))
/** Round 144: a slide sent to the stream from a phone, the Control API or Companion (by its id in the current list). */
export function sendSlideToStream(slide: import('@shared/types').Slide | undefined, by = 'A phone'): void {
  if (!slide) { toast(`${by} asked to send a slide to the stream, but it is no longer in the list.`, 'warn'); return }
  const problem = streamSlideProblem(slide)
  if (problem) { toast(problem, 'warn', { ms: 9000 }); return }
  listen()
  void run({ type: 'send', slide })
}
async function run(c: StreamProgramCommand): Promise<void> {
  try { useStreamProgram.setState({ s: await window.api.streamProgram.dispatch(c) }) } catch (e) { toast(message(e), 'warn', { ms: 9000 }) }
}

const btn = (on = false) => `flex h-8 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg border px-2 text-xs font-semibold ${on ? 'border-preview bg-preview text-onaccent' : 'border-line bg-raised text-ink hover:border-muted'} disabled:opacity-35`

/**
 * Round 145: pre-service scenes: pick one and play it on the stream; while one plays, where it is and Stop scene. The pencil opens
 * the scenes to make or change them.
 */
function SceneRow({ s }: { s: StreamProgramState }) {
  const scenes = useOperator((x) => x.settings.streamScenes) ?? []
  const [pick, setPick] = useState('')
  const [editing, setEditing] = useState(false)
  const chosen = scenes.find((x) => x.id === pick) ?? scenes[0] ?? null
  const sc = s.scene ?? null
  return (
    <div className="flex flex-col gap-1.5" data-stream-scene={sc ? sc.name : ''}>
      {sc ? (
        <div className="flex items-center gap-1.5 rounded-md border border-warn/60 bg-warn/10 px-2 py-1 text-[11px]" title={sc.note ?? undefined}>
          <Clapperboard size={13} aria-hidden className="shrink-0 text-warn" />
          <span className="min-w-0 flex-1 truncate"><b>{sc.name}</b> · {sc.step}/{sc.steps} · {sc.label}</span>
          <button className={`${btn()} !h-6 !flex-none`} data-stop-scene title="Stop the scene. The stream keeps what it shows now." onClick={() => void run({ type: 'stopScene' })}><Square size={12} aria-hidden /> Stop</button>
        </div>
      ) : (
        <div className="flex gap-1.5">
          <select className="h-8 min-w-0 flex-1 rounded-lg border border-line bg-raised px-1.5 text-xs text-ink" aria-label="Pre-service scene" value={chosen?.id ?? ''} disabled={scenes.length === 0} onChange={(e) => setPick(e.target.value)}>
            {scenes.length === 0 && <option value="">No scenes yet</option>}
            {scenes.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
          <button className={`${btn()} !flex-none`} data-play-scene disabled={!chosen} title={chosen ? `Play "${chosen.name}" on the stream only, round and round` : 'Make a scene first'} onClick={() => chosen && void run({ type: 'scene', id: chosen.id })}><Clapperboard size={14} aria-hidden /> Play</button>
          <button className={`${btn()} !flex-none`} data-edit-scenes aria-label="Pre-service scenes" title="Make or change pre-service scenes" onClick={() => setEditing(true)}><Settings2 size={14} aria-hidden /></button>
        </div>
      )}
      {editing && <StreamScenesDialog onClose={() => setEditing(false)} startId={chosen?.id ?? null} />}
    </div>
  )
}

const clock = (ms: number): string => { const t = Math.floor(ms / 1000); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}` }

/** Round 143: the stream's own video: its poster and name on the small monitor, and play / pause, from the start, loop. */
function StreamVideoControls({ v }: { v: StreamVideo }) {
  const now = useNow(500)
  const pos = streamVideoPos(v, now)
  const ended = !v.loop && v.durMs > 0 && pos >= v.durMs
  const on = v.playing && !ended
  return (
    <div className="flex flex-col gap-1.5" data-stream-video={on ? 'playing' : ended ? 'ended' : 'paused'}>
      <div className="h-1 overflow-hidden rounded-full bg-line" aria-hidden><div className="h-full bg-warn" style={{ width: `${v.durMs > 0 ? Math.min(100, (pos / v.durMs) * 100) : 0}%` }} /></div>
      <div className="flex items-center gap-1.5">
        <button className={btn()} data-stream-video-play aria-label={on ? 'Pause the stream\'s video' : 'Play the stream\'s video'} title={on ? 'Pause the video on the stream' : ended ? 'Play the video on the stream again' : 'Play the video on the stream'} onClick={() => void run({ type: 'video', op: on ? 'pause' : 'play' })}>{on ? <Pause size={14} aria-hidden /> : <Play size={14} aria-hidden />}</button>
        <button className={btn()} aria-label="From the start" title="Play the video on the stream from the start" onClick={() => void run({ type: 'video', op: 'restart' })}><RotateCcw size={14} aria-hidden /></button>
        <button className={btn(v.loop)} aria-pressed={v.loop} aria-label="Loop" title="Play the video on the stream again and again" onClick={() => void run({ type: 'video', op: 'loop' })}><Repeat size={14} aria-hidden /></button>
        <span className="min-w-0 flex-[2] truncate text-right text-[11px] tabular-nums text-muted">{clock(pos)}{v.durMs > 0 ? ` / ${clock(v.durMs)}` : ''}</span>
      </div>
    </div>
  )
}

/**
 * Round 142: the stream's own content, under the Live monitor. "Send to stream" puts the Preview slide (an announcement, a
 * countdown, a promo picture, a motion loop) on the stream, the feed for OBS and vMix and the recording, while the audience
 * screen goes on with the service. "Follow audience" brings the stream back to what the room sees.
 */
export function StreamProgramBar() {
  const word = useT()
  useEffect(listen, [])
  const s = useStreamProgram((x) => x.s)
  const preview = usePreviewSlide()
  const settings = useOperator((x) => x.settings)
  const { outputWidth: w, outputHeight: h } = settings
  const own = s.mode === 'own'
  const live = useOperator((x) => x.live)
  const problem = preview ? streamSlideProblem(preview) : null
  const [layoutOpen, setLayoutOpen] = useState(false)
  const layoutOn = !!settings.streamLayout?.enabled
  // Round 147: switch between saved layouts (or off) right here; the same change as the phone, the Control API and Companion.
  const layouts = settings.streamLayouts ?? []
  const activeLayout = activeLayoutId(settings.streamLayout, layouts)
  const saveSetting = useOperator((x) => x.saveSetting)
  const switchLayout = (id: string | null): void => {
    const v = applySavedLayout(settings.streamLayout, layouts, id)
    if (v instanceof Error) { toast(v.message, 'warn'); return }
    void saveSetting('streamLayout', v).catch((e: unknown) => toast(e instanceof Error ? e.message : String(e), 'warn'))
  }
  // Round 149: the stream's program transition (shared/streamTransition.ts).
  const tr = isStreamTransition(settings.streamTransition) ? settings.streamTransition : DEFAULT_STREAM_TRANSITION
  const durations = [...new Set([250, 400, 500, 750, 1000, 1500, 2000, 3000, ...(tr.type === 'cut' ? [] : [tr.ms])])].sort((x, y) => x - y)
  const setTransition = (v: { type: StreamTransitionType; ms: number }): void => {
    void saveSetting('streamTransition', v).catch((e: unknown) => toast(e instanceof Error ? e.message : String(e), 'warn'))
  }
  const ownView = (
    <OutputView frame={computeView(s.live)} w={w} h={h} fadeMs={settings.transitionMs} mode={settings.transitionType} cut={s.live.cut} creditScale={settings.ccli.creditScale} altStyle={settings.secondLanguage} still={settings.livePreviews === false} playMedia={settings.livePreviews !== false} motion={settings.livePreviews !== false}
              foreground={s.countdown && !s.live.black ? (
                // Round 145: the stream's own countdown screen (the stream page draws it; here, its name and time).
                <div style={{ position: 'absolute', inset: 0, background: settings.countdown.bgColor, display: 'grid', placeItems: 'center', color: settings.countdown.color, fontSize: 90, fontWeight: 700, textAlign: 'center' }}>
                  <div>Countdown screen<div style={{ fontSize: 48, fontWeight: 400, opacity: 0.8 }}>{settings.countdown.caption}</div></div>
                </div>
              ) : s.video && !s.live.black ? (
                // The operator window never decodes the stream's video (the stream page plays it): its poster and name instead.
                <div style={{ position: 'absolute', inset: 0, background: '#000', display: 'grid', placeItems: 'center' }}>
                  <img src={mediaUrl('thumb', s.video.assetId)} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                  <div style={{ position: 'absolute', left: 40, bottom: 32, color: '#fff', fontSize: 52, textShadow: '0 2px 8px #000' }}>Video on the stream: {s.video.title}</div>
                </div>
              ) : undefined} />
  )
  const followView = <OutputView frame={computeView(live)} w={w} h={h} fadeMs={0} mode="cut" cut creditScale={settings.ccli.creditScale} altStyle={settings.secondLanguage} still playMedia={false} motion={false} />
  return (
    <div className={`flex flex-col gap-2 rounded-lg border p-2 ${own ? 'border-warn/70 bg-warn/5' : 'border-line'}`} data-stream-program={s.mode}>
      <div className={`flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide ${own ? 'text-warn' : 'text-muted'}`} title={streamProgramLabel(s)}>
        <Cast size={13} aria-hidden /> <span className="min-w-0 flex-1 truncate">{own ? (s.live.black ? 'Stream: black' : s.scene ? 'Stream: scene' : s.countdown ? 'Stream: countdown' : s.video ? 'Stream: own video' : 'Stream: own content') : 'Stream follows audience'}</span>
        {/* Round 146: the stream layout (background, the program in a box, logo and words). */}
        <button className={`flex h-6 items-center gap-1 rounded-md border px-1.5 text-[10px] font-semibold normal-case tracking-normal ${layoutOn ? 'border-preview bg-preview/15 text-ink' : 'border-line bg-raised text-muted hover:border-muted'}`} data-edit-stream-layout aria-pressed={layoutOn}
          title={layoutOn ? 'The stream uses its own layout (background, the program in a box, logo and words). Click to change it.' : 'Stream layout: a background, the program in a box, a logo and words, on the stream only'} onClick={() => setLayoutOpen(true)}>
          <LayoutTemplate size={12} aria-hidden /> {layouts.length ? 'Layouts' : `Layout${layoutOn ? ' on' : ''}`}
        </button>
        {layouts.length > 0 && (
          <select className={`h-6 max-w-[8.5rem] rounded-md border px-1 text-[10px] font-semibold normal-case tracking-normal ${activeLayout ? 'border-preview bg-preview/15 text-ink' : 'border-line bg-raised text-muted'}`}
            aria-label="Stream layout in use" title="The stream layout in use: a saved layout, or Off (the program fills the stream)" value={activeLayout ?? ''} onChange={(e) => switchLayout(e.target.value || null)} data-stream-layout-switch>
            <option value="">Layout: off</option>
            {layouts.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
        )}
      </div>
      {/* Round 149: how the stream goes from one picture to the next (camera on or off, its place, another camera, layouts, scenes). */}
      {/* Round 153: no separate "Transition" label (it pushed the row off narrow columns): the effect list carries the name
          ("Transition: Crossfade"), the length list is narrow, and the saved list takes what is left. */}
      <div className="flex min-w-0 items-center gap-1 text-[10px] text-muted" data-stream-transition>
        <Blend size={12} className="shrink-0" aria-hidden />
        <select className="h-6 min-w-[6rem] flex-[3_1_0] rounded-md border border-line bg-raised px-1 text-[10px] text-ink" aria-label="Stream transition"
          title={(STREAM_TRANSITIONS.find((t) => t.id === tr.type)?.hint ?? '') + ' Used when the camera comes or goes or moves, another camera is chosen, the stream layout changes, a scene moves on, or the stream starts or stops showing its own content.'}
          value={tr.type} onChange={(e) => setTransition({ type: e.target.value as StreamTransitionType, ms: tr.type === 'cut' && tr.ms <= 0 ? DEFAULT_STREAM_TRANSITION.ms : tr.ms })} data-stream-transition-type>
          {STREAM_TRANSITIONS.map((t) => <option key={t.id} value={t.id}>{t.id === tr.type ? `Transition: ${t.label}` : t.label}</option>)}
        </select>
        <select className="h-6 w-[4.4rem] shrink-0 rounded-md border border-line bg-raised px-1 text-[10px] text-ink disabled:opacity-50" aria-label="Stream transition length" title="How long the transition takes"
          value={String(tr.ms)} disabled={tr.type === 'cut'} onChange={(e) => setTransition({ type: tr.type, ms: Number(e.target.value) })} data-stream-transition-ms>
          {durations.map((ms) => <option key={ms} value={String(ms)}>{ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(ms % 1000 ? 2 : 0).replace(/0$/, '')} s`}</option>)}
        </select>
        {/* Round 151: saved transitions (Streaming layout › Saved transitions). */}
        <SaveTransition value={tr} />
      </div>
      {/* Round 174: each saved transition is a button: one click uses it. */}
      <TransitionChips value={tr} onPick={setTransition} />
      {layoutOpen && <StreamLayoutDialog onClose={() => setLayoutOpen(false)} />}
      {/* Round 148: with a layout on, the monitor shows the stream's whole picture (background, the program in its box, layers),
          also while the stream follows the audience screen (its slide then shows still here: the Live monitor plays it). */}
      {(own || layoutOn) && (
        <div className={`overflow-hidden rounded-sm border ${own ? 'border-warn/60' : 'border-line'}`} aria-label="What the stream shows" data-stream-monitor={layoutOn ? 'layout' : 'program'}>
          <Stage w={w} h={h}>
            {layoutOn && settings.streamLayout
              ? <StreamLayoutView layout={settings.streamLayout} w={w} h={h} church={settings.churchName ?? ''}>{own ? ownView : followView}</StreamLayoutView>
              : ownView}
          </Stage>
        </div>
      )}
      {own && s.video && <StreamVideoControls v={s.video} />}
      <SceneRow s={s} />
      {/* Round 221: in a narrow column the buttons with a name go under each other, so the names are never cut off. */}
      <div className="flex flex-wrap gap-1.5" data-stream-actions>
        <button className={`${btn()} !min-w-fit whitespace-nowrap`} disabled={!preview || !!problem} data-send-stream
          title={problem ?? (preview ? 'Show the Preview slide on the stream, the feed for OBS and vMix and the recording only. The audience screen does not change.' : 'Pick a slide first')}
          onClick={() => preview && void run({ type: 'send', slide: preview })}><Send size={14} aria-hidden className="shrink-0" /> {word('ui.sendToStream')}</button>
        <button className={`${btn(own && !!s.countdown)} !w-9 !flex-none`} data-stream-countdown aria-label="Countdown on the stream" aria-pressed={own && !!s.countdown}
          title={`Show the countdown screen on the stream only (as set up in the countdown editor). The audience screen does not change.${countdownFallback(settings.countdown, true) ? ' ' + countdownFallback(settings.countdown, true) : ''}`}
          onClick={() => void run({ type: 'countdown' })}><Timer size={14} aria-hidden /></button>
        {own && <button className={`${btn(s.live.black)} !w-9 !flex-none`} aria-pressed={s.live.black} title="The stream's own content to black and back" onClick={() => void run({ type: 'black' })}><EyeOff size={14} aria-hidden /></button>}
        {own && <button className={`${btn()} !min-w-fit whitespace-nowrap`} data-follow-audience title="The stream shows what the audience screen shows again" onClick={() => void run({ type: 'follow' })}><Link2 size={14} aria-hidden className="shrink-0" /> Follow audience</button>}
      </div>
    </div>
  )
}
