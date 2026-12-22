import { useEffect } from 'react'
import { create } from 'zustand'
import { Cast, EyeOff, Link2, Send } from 'lucide-react'
import { computeView } from '@shared/liveReducer'
import { initialStreamProgram, streamProgramLabel, streamSlideProblem, type StreamProgramCommand, type StreamProgramState } from '@shared/streamProgram'
import { OutputView, Stage } from '../components/OutputView'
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
async function run(c: StreamProgramCommand): Promise<void> {
  try { useStreamProgram.setState({ s: await window.api.streamProgram.dispatch(c) }) } catch (e) { toast(message(e), 'warn', { ms: 9000 }) }
}

const btn = (on = false) => `flex h-8 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg border px-2 text-xs font-semibold ${on ? 'border-preview bg-preview text-onaccent' : 'border-line bg-raised text-ink hover:border-muted'} disabled:opacity-35`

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
        <Cast size={13} aria-hidden /> <span className="truncate">{own ? (s.live.black ? 'Stream: black' : 'Stream: own content') : 'Stream follows audience'}</span>
      </div>
      {own && (
        <div className="overflow-hidden rounded-sm border border-warn/60" aria-label="What the stream shows">
          <Stage w={w} h={h}>
            <OutputView frame={computeView(s.live)} w={w} h={h} fadeMs={settings.transitionMs} mode={settings.transitionType} cut={s.live.cut} creditScale={settings.ccli.creditScale} altStyle={settings.secondLanguage} still={settings.livePreviews === false} playMedia={settings.livePreviews !== false} motion={settings.livePreviews !== false} />
          </Stage>
        </div>
      )}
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
