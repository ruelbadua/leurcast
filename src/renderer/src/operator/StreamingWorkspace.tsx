import { useEffect, useState } from 'react'
import { computeView } from '@shared/liveReducer'
import { lyricsOf } from '@shared/browserOutput'
import { OutputView, Stage } from '../components/OutputView'
import { useCameraPlacement } from '../components/CameraLayer'
import { StreamLayoutView } from './StreamLayoutView'
import { Blend, Camera, Cast, Check, Clapperboard, LayoutTemplate, RotateCcw } from 'lucide-react'
import { CAMERA_LAYOUTS, isCameraScene, type CameraLayout, type CameraScene } from '@shared/camera'
import { StreamLayoutDialog } from './StreamLayout'
import { StreamScenesDialog } from './StreamScenes'
import { StreamProgramBar } from './StreamProgramBar'
import { LayoutPreview, SceneEditor } from './CameraViews'
import { useOperator } from './store'
import { toast } from './Toasts'
import { CameraPresetsPanel, TransitionPresetsCard } from './Presets'
import { sameCameraScene } from '@shared/presets'
import { DEFAULT_STREAM_TRANSITION, isStreamTransition } from '@shared/streamTransition'

const card = 'flex flex-col gap-3 rounded-xl border border-line bg-panel p-4'
const action = 'flex items-center gap-1.5 rounded-lg border border-line bg-raised px-3 py-2 text-xs font-semibold text-ink hover:border-muted disabled:opacity-45'
const primary = 'flex items-center gap-1.5 rounded-lg bg-preview px-3 py-2 text-xs font-semibold text-onaccent disabled:opacity-45'
const same = sameCameraScene

/**
 * Round 150: the Streaming layout workspace (next to Audience layout and Stage layout in the module bar). One place for what the
 * online viewers, the feed for OBS and vMix and the recording see, built from the parts the stream already has: the stream's own
 * program and its monitor (StreamProgramBar), the camera layout of the stream (with a preview that is only applied when asked), the
 * saved stream layouts (background, the program in a box, logo, words, clock) and the pre-service scenes. Everything here changes
 * the stream only: the camera layout edited is `camera.stream`, never `camera.screen`, and the audience and stage layouts are not
 * touched.
 */
export function StreamingWorkspace() {
  const cam = useOperator((s) => s.settings.camera)
  const layouts = useOperator((s) => s.settings.streamLayouts) ?? []
  const layoutOn = useOperator((s) => !!s.settings.streamLayout?.enabled)
  const scenes = useOperator((s) => s.settings.streamScenes) ?? []
  const save = useOperator((s) => s.saveSetting)
  const trSetting = useOperator((s) => s.settings.streamTransition)
  const tr = isStreamTransition(trSetting) ? trSetting : DEFAULT_STREAM_TRANSITION
  const [draft, setDraft] = useState<CameraScene>(cam.stream)
  const [dialog, setDialog] = useState<'layout' | 'scenes' | null>(null)
  // Follow changes made elsewhere (the camera strip, the phone, a macro) while nothing here is waiting to be applied.
  const [base, setBase] = useState<CameraScene>(cam.stream)
  useEffect(() => {
    if (same(cam.stream, base)) return
    setDraft((d) => (same(d, base) ? cam.stream : d)); setBase(cam.stream)
  }, [cam.stream, base])
  const changed = !same(draft, cam.stream)
  const apply = (s: CameraScene): void => {
    if (!isCameraScene(s)) { toast('This camera layout cannot be used.', 'warn'); return }
    void save('camera', { ...cam, stream: s }).then(() => toast('The stream shows the new camera layout.', 'ok')).catch((e: unknown) => toast(e instanceof Error ? e.message : String(e), 'warn'))
  }
  const preset = (layout: CameraLayout): void => setDraft((d) => ({ ...d, layout }))
  return (
    <section aria-label="Streaming layout" className="flex flex-col gap-3" data-streaming-workspace>
      <div className={card}>
        <div className="flex items-center gap-2"><Cast size={16} aria-hidden className="text-preview" /><h3 className="flex-1 text-sm font-semibold text-ink">Streaming layout</h3></div>
        <p className="text-xs text-muted">What viewers online, the feed for OBS and vMix and the recording see. Nothing here changes the audience screen or the stage display: they keep their own layouts.</p>
      </div>
      <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className={card} data-streaming-camera>
          <div className="flex items-center gap-2"><Camera size={15} aria-hidden /><b className="flex-1 text-sm">Camera on the stream</b>
            <span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${changed ? 'bg-warn/15 text-warn' : 'bg-ok/10 text-ok'}`} data-streaming-draft={changed ? 'changed' : 'live'}>{changed ? 'Preview: not on the stream yet' : 'On the stream now'}</span>
          </div>
          <p className="text-xs text-muted">Pick a layout and arrange it here; the stream changes only when you press Apply, with the stream’s transition.</p>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Layout presets">
            {CAMERA_LAYOUTS.map((l) => (
              <button key={l.layout} aria-pressed={draft.layout === l.layout} title={l.label} onClick={() => preset(l.layout)} data-streaming-preset={l.layout}
                className={`flex flex-col items-center gap-1 rounded-lg border p-1.5 text-[11px] ${draft.layout === l.layout ? 'border-preview bg-preview/10 text-ink' : 'border-line bg-raised text-muted hover:border-muted'}`}>
                <LayoutPreview scene={{ ...draft, layout: l.layout }} size="small" />
                {l.short}
              </button>
            ))}
          </div>
          <DraftMonitor scene={draft} changed={changed} />
          <SceneEditor title="On the stream" hint="Size, place and background of the camera and the slides on the stream." scene={draft} onChange={setDraft} preview={false} />
          <div className="flex items-center gap-2">
            <button className={primary} disabled={!changed} onClick={() => apply(draft)} data-streaming-apply><Check size={14} aria-hidden /> Apply to the stream</button>
            <button className={action} disabled={!changed} onClick={() => setDraft(cam.stream)} data-streaming-undo><RotateCcw size={14} aria-hidden /> Back to what is on the stream</button>
          </div>
          <div className="border-t border-line pt-3"><CameraPresetsPanel draft={draft} onLoad={setDraft} /></div>
        </div>
        <div className="flex flex-col gap-3">
          <div className={card}>
            <b className="text-sm">The stream now</b>
            <p className="text-xs text-muted">Send the Preview slide to the stream only, play the stream’s own videos and scenes, switch layouts and set the transition. “Follow audience” brings the stream back to what the room sees.</p>
            <StreamProgramBar />
          </div>
          <div className={card}>
            <div className="flex items-center gap-2"><LayoutTemplate size={15} aria-hidden /><b className="flex-1 text-sm">Stream layouts</b><span className="text-[11px] text-muted">{layouts.length} saved{layoutOn ? ' · one on the stream' : ''}</span></div>
            <p className="text-xs text-muted">A background (colour, blend, picture, video or motion loop), the program in a box, a logo and words with the time, date or church name. Save several and switch between them.</p>
            <button className={`${action} self-start`} onClick={() => setDialog('layout')} data-streaming-open-layouts><LayoutTemplate size={14} aria-hidden /> Edit stream layouts</button>
          </div>
          <div className={card}>
            <div className="flex items-center gap-2"><Clapperboard size={15} aria-hidden /><b className="flex-1 text-sm">Pre-service scenes</b><span className="text-[11px] text-muted">{scenes.length} saved</span></div>
            <p className="text-xs text-muted">Videos, announcements and a countdown that play one after another on the stream before the service, each step with its own transition and layout if you like.</p>
            <button className={`${action} self-start`} onClick={() => setDialog('scenes')} data-streaming-open-scenes><Clapperboard size={14} aria-hidden /> Edit scenes</button>
          </div>
          <div className={card} data-streaming-transitions>
            <div className="flex items-center gap-2"><Blend size={15} aria-hidden /><b className="flex-1 text-sm">Saved transitions</b></div>
            <TransitionPresetsCard current={tr} onUse={(t) => void save('streamTransition', t).catch((e: unknown) => toast(e instanceof Error ? e.message : String(e), 'warn'))} />
          </div>
        </div>
      </div>
      {dialog === 'layout' && <StreamLayoutDialog onClose={() => setDialog(null)} />}
      {dialog === 'scenes' && <StreamScenesDialog onClose={() => setDialog(null)} />}
    </section>
  )
}

/**
 * Round 152: the layout being arranged drawn for real (the camera live, the slide on the audience screen now, the Equal background,
 * the stream layout's box if one is on) before it is applied. The camera is opened here only while this shows and the Live monitor
 * is allowed to show the camera (Settings › Camera); the diagram stays available.
 */
function DraftMonitor({ scene, changed }: { scene: CameraScene; changed: boolean }) {
  const live = useOperator((s) => s.live)
  const settings = useOperator((s) => s.settings)
  const [real, setReal] = useState(true)
  const { outputWidth: w, outputHeight: h } = settings
  const view = computeView(live)
  const camOk = settings.camera.preview !== false
  const camera = useCameraPlacement({ ...settings.camera, screen: scene }, real && camOk, w, h, lyricsOf(view))
  const program = (
    <OutputView frame={view} camera={camera} w={w} h={h} fadeMs={0} mode={settings.transitionType} creditScale={settings.ccli.creditScale}
      altStyle={settings.secondLanguage} still playMedia={false} motion={false} />
  )
  const layout = settings.streamLayout
  return (
    <div className="flex flex-col items-center gap-1.5" data-streaming-draft-monitor={real ? 'live' : 'diagram'}>
      {real ? (
        <div className={`w-full max-w-[560px] overflow-hidden rounded-sm border-2 ${changed ? 'border-warn/70' : 'border-ok/60'}`} aria-label="The layout being arranged, drawn live">
          <Stage w={w} h={h}>
            {layout?.enabled ? <StreamLayoutView layout={layout} w={w} h={h} church={settings.churchName ?? ''}>{program}</StreamLayoutView> : program}
          </Stage>
        </div>
      ) : <LayoutPreview scene={scene} size="big" />}
      <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted">
        <span>{real ? (changed ? 'Live picture of the preview: not on the stream yet.' : 'Live picture: what the stream shows.') : 'Diagram of the layout.'}{real && !camOk ? ' The camera is not drawn (Settings › Camera › Show the camera in the Live monitor is off).' : ''}</span>
        <button className="rounded-md border border-line bg-raised px-2 py-0.5 text-[11px] text-ink hover:border-muted" onClick={() => setReal((v) => !v)} data-streaming-draft-toggle>{real ? 'Show the diagram' : 'Show the live picture'}</button>
      </div>
    </div>
  )
}
