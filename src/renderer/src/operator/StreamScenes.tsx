import { TransitionPresetPick } from './Presets'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowDown, ArrowUp, Clapperboard, Copy, Film, ImageIcon, Layers, Plus, Sparkles, Timer, Trash2, X } from 'lucide-react'
import { STREAM_TRANSITIONS, type StreamTransition, type StreamTransitionType } from '@shared/streamTransition'
import { SCENE_LAYOUT_OFF, DEFAULT_SCENE_SECONDS, MAX_SCENE_ITEMS, MAX_STREAM_SCENES, MAX_VIDEO_TIMES, newScene, SCENE_SECONDS, sceneItemLabel, type StreamScene, type StreamSceneItem } from '@shared/streamScenes'
import type { MediaAsset, PresentationSummary } from '@shared/types'
import { useOperator } from './store'
import { MediaThumb, MotionThumb } from './BackgroundPicker'
import { useMotionCatalog } from './motionCatalog'
import { requireFeature } from './licenseStore'
import { loopFeature } from '@shared/planGates'
import { toast } from './Toasts'

const field = 'h-8 rounded-md border border-line bg-base px-2 text-xs text-ink'
const small = 'flex h-8 items-center gap-1.5 rounded-md border border-line bg-raised px-2 text-xs font-semibold text-ink hover:border-muted disabled:opacity-40'
const newId = (): string => `sc-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const TR_MS = [250, 400, 500, 750, 1000, 1500, 2000, 3000]
const clampSec = (n: number): number => Math.max(SCENE_SECONDS.min, Math.min(SCENE_SECONDS.max, Math.round(Number.isFinite(n) ? n : SCENE_SECONDS.min)))

/**
 * Round 145: pre-service scenes, made here and played on the stream from the stream bar (or a phone, the Control API, Companion).
 * Each scene is a list played in turn, round and round: the countdown screen for some seconds, a video from the media library to its
 * end, the slides of a presentation (announcements) some seconds each.
 */
export function StreamScenesDialog({ onClose, startId }: { onClose: () => void; startId?: string | null }) {
  const saved = useOperator((x) => x.settings.streamScenes) ?? []
  const saveSetting = useOperator((x) => x.saveSetting)
  const layouts = useOperator((x) => x.settings.streamLayouts) ?? []
  const [scenes, setScenes] = useState<StreamScene[]>(saved)
  const [sel, setSel] = useState<string | null>(startId ?? saved[0]?.id ?? null)
  const [videos, setVideos] = useState<MediaAsset[]>([])
  const [pictures, setPictures] = useState<MediaAsset[]>([])
  const [pres, setPres] = useState<PresentationSummary[]>([])
  const loops = useMotionCatalog()
  const [dirty, setDirty] = useState(false)
  useEffect(() => {
    void window.api.media.list({ query: '', type: 'video', category: null, trashed: false }).then(setVideos).catch(() => {})
    void window.api.media.list({ query: '', type: 'image', category: null, trashed: false }).then(setPictures).catch(() => {})
    void window.api.presentations.list({ query: '', templates: false, trashed: false }).then(setPres).catch(() => {})
  }, [])
  useEffect(() => {
    const k = (e: KeyboardEvent): void => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [onClose])
  const cur = scenes.find((s) => s.id === sel) ?? null
  const change = (f: (s: StreamScene) => StreamScene): void => { if (!cur) return; setScenes((l) => l.map((s) => (s.id === cur.id ? f(s) : s))); setDirty(true) }
  const setItems = (f: (items: StreamSceneItem[]) => StreamSceneItem[]): void => change((s) => ({ ...s, items: f(s.items).slice(0, MAX_SCENE_ITEMS) }))
  const move = (i: number, d: number): void => setItems((it) => { const a = [...it]; const j = i + d; if (j < 0 || j >= a.length) return a; [a[i], a[j]] = [a[j], a[i]]; return a })
  const save = async (): Promise<void> => {
    const clean = scenes.map((s) => ({ ...s, name: s.name.trim().slice(0, 80) || 'Pre-service' }))
    try { await saveSetting('streamScenes', clean); setScenes(clean); setDirty(false); toast('Scenes saved.', 'ok') } catch (e) { toast(e instanceof Error ? e.message : String(e), 'warn') }
  }
  const add = (): void => { const s = newScene(scenes, newId); setScenes((l) => [...l, s]); setSel(s.id); setDirty(true) }
  // Round 150: a copy of the scene (its steps, layouts and transitions) to change for another service.
  const copy = (): void => { if (!cur || scenes.length >= MAX_STREAM_SCENES) return; const s = { ...structuredClone(cur), id: newId(), name: `${cur.name} copy`.slice(0, 80) }; setScenes((l) => [...l, s]); setSel(s.id); setDirty(true) }
  const remove = (): void => { if (!cur) return; const rest = scenes.filter((s) => s.id !== cur.id); setScenes(rest); setSel(rest[0]?.id ?? null); setDirty(true) }
  const v0 = videos[0], p0 = pres[0], pic0 = pictures[0]
  // Round 174: a motion loop as a step. The same licence rule as the motion loop chooser.
  const allowed = async (motion: string): Promise<boolean> => { const f = loopFeature(motion); return !f || requireFeature(f) }
  const addLoop = async (): Promise<void> => {
    const free = loops.all.find((l) => !loopFeature(l.id)) ?? loops.all[0]
    if (!free || !(await allowed(free.id))) return
    setItems((l) => [...l, { kind: 'loop', motion: free.id, title: free.name.slice(0, 200), seconds: DEFAULT_SCENE_SECONDS.loop }])
  }
  const setLoop = async (i: number, motion: string): Promise<void> => {
    const e = loops.find(motion)
    if (!e || !(await allowed(motion))) return
    setItems((l) => l.map((x, j) => (j === i && x.kind === 'loop' ? { ...x, motion, title: e.name.slice(0, 200) } : x)))
  }
  return createPortal(
    <div className="fixed inset-0 z-[150] flex items-center justify-center bg-black/60 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div role="dialog" aria-modal="true" aria-label="Pre-service scenes" data-stream-scenes className="flex max-h-[90vh] w-full max-w-3xl flex-col gap-3 overflow-hidden rounded-xl border border-line bg-panel p-4 text-sm text-ink shadow-2xl">
        <div className="flex items-center gap-2">
          <Clapperboard size={16} aria-hidden /><b className="flex-1">Pre-service scenes</b>
          <button className={small} aria-label="Close" onClick={onClose}><X size={14} aria-hidden /></button>
        </div>
        <p className="text-xs text-muted">A scene plays on the stream only (the stream, the feed for OBS and vMix and the recording), round and round, while the audience screen shows something else. It stops when you send something else to the stream, press Follow audience or Stop scene, or, if you tick it, when the countdown reaches zero.</p>
        <div className="flex min-h-0 flex-1 gap-3">
          <div className="flex w-44 shrink-0 flex-col gap-1.5 overflow-y-auto">
            {scenes.map((s) => (
              <button key={s.id} data-scene-tab={s.name} className={`truncate rounded-md border px-2 py-1.5 text-left text-xs ${s.id === sel ? 'border-preview bg-preview/15 font-semibold' : 'border-line bg-raised hover:border-muted'}`} onClick={() => setSel(s.id)}>{s.name || 'Untitled'}</button>
            ))}
            <button className={small} disabled={scenes.length >= MAX_STREAM_SCENES} onClick={add} data-scene-new><Plus size={14} aria-hidden /> New scene</button>
          </div>
          {cur ? (
            <div className="flex min-w-0 flex-1 flex-col gap-2 overflow-y-auto">
              <div className="flex items-center gap-2">
                <input className={`${field} min-w-0 flex-1`} aria-label="Scene name" value={cur.name} maxLength={80} onChange={(e) => change((s) => ({ ...s, name: e.target.value }))} />
                <button className={small} title="Make a copy of this scene" disabled={scenes.length >= MAX_STREAM_SCENES} onClick={copy} data-scene-copy><Copy size={14} aria-hidden /> Copy</button>
                <button className={small} title="Delete this scene" onClick={remove}><Trash2 size={14} aria-hidden /> Delete</button>
              </div>
              <label className="flex items-center gap-2 text-xs">
                <input type="checkbox" checked={cur.followAtZero} onChange={(e) => change((s) => ({ ...s, followAtZero: e.target.checked }))} data-scene-follow-zero />
                When the countdown reaches zero, stop the scene and let the stream follow the audience screen
              </label>
              {/* Round 148: the stream layout while the scene plays, and after it */}
              <div className="flex flex-wrap items-center gap-2 text-xs" data-scene-layouts>
                {([['layout', 'Stream layout while it plays'], ['endLayout', 'When it ends']] as const).map(([k, label]) => {
                  const v = cur[k]
                  const gone = v !== undefined && v !== SCENE_LAYOUT_OFF && !layouts.some((l) => l.id === v)
                  return (
                    <label key={k} className="flex items-center gap-1.5">
                      <span className="text-muted">{label}</span>
                      <select className={field} data-scene-layout={k} aria-label={label} value={v ?? ''}
                        onChange={(e) => { const x = e.target.value; change((s) => { const n = { ...s }; if (x) n[k] = x; else delete n[k]; return n }) }}>
                        <option value="">Leave as it is</option>
                        <option value={SCENE_LAYOUT_OFF}>No layout</option>
                        {gone && <option value={v}>(a deleted layout)</option>}
                        {layouts.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                      </select>
                    </label>
                  )
                })}
                {layouts.length === 0 && <span className="text-[11px] text-muted">Make layouts with the stream bar's Layout button.</span>}
              </div>
              <ol className="flex flex-col gap-1.5" aria-label="What the scene plays, in turn">
                {cur.items.length === 0 && <li className="rounded-md border border-dashed border-line p-3 text-center text-xs text-muted">Empty. Add the countdown, a video, slides, a picture or a motion loop below.</li>}
                {cur.items.map((it, i) => (
                  <li key={i} className="flex flex-wrap items-center gap-1.5 rounded-md border border-line bg-raised p-1.5" data-scene-item={it.kind}>
                    <span className="w-5 text-center text-[11px] tabular-nums text-muted">{i + 1}</span>
                    {it.kind === 'countdown' ? <Timer size={14} aria-hidden /> : it.kind === 'video' ? <Film size={14} aria-hidden /> : it.kind === 'picture' ? <ImageIcon size={14} aria-hidden /> : it.kind === 'loop' ? <Sparkles size={14} aria-hidden /> : <Layers size={14} aria-hidden />}
                    {it.kind === 'video' ? (
                      <select className={`${field} min-w-0 flex-1`} aria-label="Video" value={it.assetId} onChange={(e) => { const v = videos.find((x) => x.id === Number(e.target.value)); if (v) setItems((l) => l.map((x, j) => (j === i && x.kind === 'video' ? { ...x, assetId: v.id, title: v.name.slice(0, 200) } : x))) }}>
                        {!videos.some((v) => v.id === it.assetId) && <option value={it.assetId}>{it.title} (not in the library)</option>}
                        {videos.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
                      </select>
                    ) : it.kind === 'slides' ? (
                      <select className={`${field} min-w-0 flex-1`} aria-label="Presentation" value={it.presentationId} onChange={(e) => { const p = pres.find((x) => x.id === Number(e.target.value)); if (p) setItems((l) => l.map((x, j) => (j === i && x.kind === 'slides' ? { ...x, presentationId: p.id, title: p.title.slice(0, 200) } : x))) }}>
                        {!pres.some((p) => p.id === it.presentationId) && <option value={it.presentationId}>{it.title} (gone)</option>}
                        {pres.map((p) => <option key={p.id} value={p.id}>{p.title} ({p.slideCount} slide{p.slideCount === 1 ? '' : 's'})</option>)}
                      </select>
                    ) : it.kind === 'picture' ? (
                      <>
                        {pictures.some((v) => v.id === it.assetId) && <MediaThumb asset={pictures.find((v) => v.id === it.assetId)!} className="h-7 w-12 shrink-0 rounded-sm" />}
                        <select className={`${field} min-w-0 flex-1`} aria-label="Picture" value={it.assetId} data-scene-picture onChange={(e) => { const v = pictures.find((x) => x.id === Number(e.target.value)); if (v) setItems((l) => l.map((x, j) => (j === i && x.kind === 'picture' ? { ...x, assetId: v.id, title: v.name.slice(0, 200) } : x))) }}>
                          {!pictures.some((v) => v.id === it.assetId) && <option value={it.assetId}>{it.title} (not in the library)</option>}
                          {pictures.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
                        </select>
                      </>
                    ) : it.kind === 'loop' ? (
                      <>
                        {loops.find(it.motion) && <MotionThumb id={it.motion} className="h-7 w-12 shrink-0 rounded-sm" />}
                        <select className={`${field} min-w-0 flex-1`} aria-label="Motion loop" value={it.motion} data-scene-loop onChange={(e) => void setLoop(i, e.target.value)}>
                          {!loops.find(it.motion) && <option value={it.motion}>{it.title} (deleted)</option>}
                          {loops.sections.filter((x) => x.entries.length > 0).map((x) => <optgroup key={x.key} label={x.title}>{x.entries.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</optgroup>)}
                        </select>
                      </>
                    ) : <span className="min-w-0 flex-1 truncate text-xs">Countdown screen (as set up in the Countdown window)</span>}
                    {it.kind !== 'video' ? (
                      <label className="flex items-center gap-1 text-[11px] text-muted">
                        <input type="number" className={`${field} w-16`} min={SCENE_SECONDS.min} max={SCENE_SECONDS.max} aria-label={it.kind === 'slides' ? 'Seconds on each slide' : 'Seconds'} value={it.seconds}
                          onChange={(e) => { const n = clampSec(Number(e.target.value)); setItems((l) => l.map((x, j) => (j === i && x.kind !== 'video' ? { ...x, seconds: n } : x))) }} />
                        {it.kind === 'slides' ? 's each' : 's'}
                      </label>
                    ) : (
                      <label className="flex items-center gap-1 text-[11px] text-muted" title="How many times the video plays before the scene moves on">
                        <input type="number" className={`${field} w-14`} min={1} max={MAX_VIDEO_TIMES} aria-label="Times the video plays" data-scene-times value={it.times ?? 1}
                          onChange={(e) => { const n = Math.max(1, Math.min(MAX_VIDEO_TIMES, Math.round(Number(e.target.value)) || 1)); setItems((l) => l.map((x, j) => { if (j !== i || x.kind !== 'video') return x; const y = { ...x }; if (n > 1) y.times = n; else delete y.times; return y })) }} />
                        {(it.times ?? 1) > 1 ? 'times' : 'time'}
                      </label>
                    )}
                    <button className={small} aria-label="Earlier" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={13} aria-hidden /></button>
                    <button className={small} aria-label="Later" disabled={i === cur.items.length - 1} onClick={() => move(i, 1)}><ArrowDown size={13} aria-hidden /></button>
                    <button className={small} aria-label={`Remove ${sceneItemLabel(it)}`} onClick={() => setItems((l) => l.filter((_, j) => j !== i))}><Trash2 size={13} aria-hidden /></button>
                    <StepTransition value={it.transition} onChange={(t) => setItems((l) => l.map((x, j) => { if (j !== i) return x; const n = { ...x }; if (t) n.transition = t; else delete n.transition; return n }))} slides={it.kind === 'slides'} />
                  </li>
                ))}
              </ol>
              <div className="flex flex-wrap gap-1.5">
                <button className={small} disabled={cur.items.length >= MAX_SCENE_ITEMS} data-scene-add="countdown" onClick={() => setItems((l) => [...l, { kind: 'countdown', seconds: DEFAULT_SCENE_SECONDS.countdown }])}><Timer size={14} aria-hidden /> Countdown</button>
                <button className={small} disabled={!v0 || cur.items.length >= MAX_SCENE_ITEMS} data-scene-add="video" title={v0 ? 'A video from the media library, played to its end' : 'There are no videos in the media library'} onClick={() => v0 && setItems((l) => [...l, { kind: 'video', assetId: v0.id, title: v0.name.slice(0, 200) }])}><Film size={14} aria-hidden /> Video</button>
                <button className={small} disabled={!pic0 || cur.items.length >= MAX_SCENE_ITEMS} data-scene-add="picture" title={pic0 ? 'One picture from the media library, shown whole for some seconds' : 'There are no pictures in the media library'} onClick={() => pic0 && setItems((l) => [...l, { kind: 'picture', assetId: pic0.id, title: pic0.name.slice(0, 200), seconds: DEFAULT_SCENE_SECONDS.picture }])}><ImageIcon size={14} aria-hidden /> Picture</button>
                <button className={small} disabled={cur.items.length >= MAX_SCENE_ITEMS} data-scene-add="loop" title="One motion loop, for some seconds" onClick={() => void addLoop()}><Sparkles size={14} aria-hidden /> Motion loop</button>
                <button className={small} disabled={!p0 || cur.items.length >= MAX_SCENE_ITEMS} data-scene-add="slides" title={p0 ? 'The slides of a presentation, a few seconds each (announcements)' : 'There are no presentations yet'} onClick={() => p0 && setItems((l) => [...l, { kind: 'slides', presentationId: p0.id, title: p0.title.slice(0, 200), seconds: DEFAULT_SCENE_SECONDS.slides }])}><Layers size={14} aria-hidden /> Slides</button>
              </div>
              <p className="text-[11px] text-muted">Videos play with their sound on the stream. Web pages in slides are left out (they show on the stream only as the audience window shows them). A stream layout set here changes when the scene starts and when it ends (stopped, other content sent, or the countdown at zero); starting another scene uses that scene's layout.</p>
            </div>
          ) : <div className="flex flex-1 items-center justify-center text-xs text-muted">No scenes yet. Press New scene.</div>}
        </div>
        <div className="flex justify-end gap-2">
          <button className={small} onClick={onClose}>{dirty ? 'Cancel' : 'Close'}</button>
          <button className={`${small} border-preview bg-preview text-onaccent`} disabled={!dirty} data-scenes-save onClick={() => void save()}>Save scenes</button>
        </div>
      </div>
    </div>,
    document.body
  )
}

/**
 * Round 150: the transition into one step of a scene (and, for slides, from one of its slides to the next). "The stream's own"
 * uses the transition chosen in the stream bar, as before.
 */
function StepTransition({ value, onChange, slides }: { value: StreamTransition | undefined; onChange: (t: StreamTransition | undefined) => void; slides: boolean }) {
  return (
    <div className="flex basis-full items-center gap-1.5 pl-6 text-[11px] text-muted" data-scene-step-transition>
      <span>{slides ? 'Into each slide' : 'Into this step'}</span>
      <select className={`${field} h-7`} aria-label="Transition into this step" data-step-transition-type value={value?.type ?? ''}
        onChange={(e) => { const t = e.target.value as StreamTransitionType | ''; onChange(t ? { type: t, ms: t === 'cut' ? 0 : value && value.ms > 0 ? value.ms : 500 } : undefined) }}>
        <option value="">The stream's own (stream bar)</option>
        {STREAM_TRANSITIONS.map((t) => <option key={t.id} value={t.id} title={t.hint}>{t.label}</option>)}
      </select>
      {value && value.type !== 'cut' && (
        <select className={`${field} h-7`} aria-label="Length of the transition" data-step-transition-ms value={value.ms} onChange={(e) => onChange({ type: value.type, ms: Number(e.target.value) })}>
          {!TR_MS.includes(value.ms) && <option value={value.ms}>{value.ms} ms</option>}
          {TR_MS.map((ms) => <option key={ms} value={ms}>{ms < 1000 ? `${ms} ms` : `${ms / 1000} s`}</option>)}
        </select>
      )}
      {/* Round 151: a saved transition (copied into the step). */}
      <TransitionPresetPick value={value} onPick={onChange} />
    </div>
  )
}
