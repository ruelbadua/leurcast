import { useEffect } from 'react'
import { create } from 'zustand'
import { Cast, EyeOff, Link2, Pause, Play, Repeat, RotateCcw, Send } from 'lucide-react'
import { computeView } from '@shared/liveReducer'
import { initialStreamProgram, streamProgramLabel, streamSlideProblem, streamVideoPos, type StreamProgramCommand, type StreamProgramState, type StreamVideo } from '@shared/streamProgram'
import { mediaUrl, OutputView, Stage } from '../components/OutputView'
import { useNow } from '../components/OverlayLayer'
import { useOperator } from './store'
import { usePreviewSlide } from './Monitors'
import { toast } from './Toasts'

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
  useEffect(listen, [])
  const s = useStreamProgram((x) => x.s)
  const preview = usePreviewSlide()
  const settings = useOperator((x) => x.settings)
  const { outputWidth: w, outputHeight: h } = settings
  const own = s.mode === 'own'
  const problem = preview ? streamSlideProblem(preview) : null
  return (
    <div className={`flex flex-col gap-2 rounded-lg border p-2 ${own ? 'border-warn/70 bg-warn/5' : 'border-line'}`} data-stream-program={s.mode}>
      <div className={`flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide ${own ? 'text-warn' : 'text-muted'}`} title={streamProgramLabel(s)}>
        <Cast size={13} aria-hidden /> <span className="truncate">{own ? (s.live.black ? 'Stream: black' : s.video ? 'Stream: own video' : 'Stream: own content') : 'Stream follows audience'}</span>
      </div>
      {own && (
        <div className="overflow-hidden rounded-sm border border-warn/60" aria-label="What the stream shows">
          <Stage w={w} h={h}>
            <OutputView frame={computeView(s.live)} w={w} h={h} fadeMs={settings.transitionMs} mode={settings.transitionType} cut={s.live.cut} creditScale={settings.ccli.creditScale} altStyle={settings.secondLanguage} still={settings.livePreviews === false} playMedia={settings.livePreviews !== false} motion={settings.livePreviews !== false}
              foreground={s.video && !s.live.black ? (
                // The operator window never decodes the stream's video (the stream page plays it): its poster and name instead.
                <div style={{ position: 'absolute', inset: 0, background: '#000', display: 'grid', placeItems: 'center' }}>
                  <img src={mediaUrl('thumb', s.video.assetId)} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                  <div style={{ position: 'absolute', left: 40, bottom: 32, color: '#fff', fontSize: 52, textShadow: '0 2px 8px #000' }}>Video on the stream: {s.video.title}</div>
                </div>
              ) : undefined} />
          </Stage>
        </div>
      )}
      {own && s.video && <StreamVideoControls v={s.video} />}
      <div className="flex gap-1.5">
        <button className={btn()} disabled={!preview || !!problem} data-send-stream
          title={problem ?? (preview ? 'Show the Preview slide on the stream, the feed for OBS and vMix and the recording only. The audience screen does not change.' : 'Pick a slide first')}
          onClick={() => preview && void run({ type: 'send', slide: preview })}><Send size={14} aria-hidden /> <span className="truncate">Send to stream</span></button>
        {own && <button className={btn(s.live.black)} aria-pressed={s.live.black} title="The stream's own content to black and back" onClick={() => void run({ type: 'black' })}><EyeOff size={14} aria-hidden /></button>}
        {own && <button className={btn()} data-follow-audience title="The stream shows what the audience screen shows again" onClick={() => void run({ type: 'follow' })}><Link2 size={14} aria-hidden /> <span className="truncate">Follow audience</span></button>}
      </div>
    </div>
  )
}
