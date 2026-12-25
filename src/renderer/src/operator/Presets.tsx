import { useState } from 'react'
import { Bookmark, Camera, Plus, Trash2, Upload } from 'lucide-react'
import { STREAM_TRANSITIONS, type StreamTransition, type StreamTransitionType } from '@shared/streamTransition'
import { CAMERA_LAYOUTS, type CameraScene } from '@shared/camera'
import {
  MAX_CAMERA_PRESETS, MAX_TRANSITION_PRESETS, PRESET_NAME_MAX, cameraPresetFor, freePresetName, isCameraPresets, isTransitionPresets,
  newPresetId, transitionPresetFor, type CameraPreset, type TransitionPreset
} from '@shared/presets'
import { LayoutPreview } from './CameraViews'
import { useOperator } from './store'
import { confirmAsk } from './confirm'
import { toast } from './Toasts'

/**
 * Round 151: saved transitions and saved camera layouts (shared/presets.ts). Picking one copies its value; the pickers show the
 * preset's name while the value in use is the same.
 */
const TR_MS = [250, 400, 500, 750, 1000, 1500, 2000, 3000]
const msLabel = (ms: number): string => (ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(ms % 1000 ? 2 : 0).replace(/0$/, '')} s`)
const trLabel = (t: StreamTransition): string => `${STREAM_TRANSITIONS.find((x) => x.id === t.type)?.label ?? t.type}${t.type === 'cut' ? '' : `, ${msLabel(t.ms)}`}`
const fail = (e: unknown): void => toast(e instanceof Error ? e.message : String(e), 'warn')

export function useTransitionPresets(): [TransitionPreset[], (v: TransitionPreset[]) => Promise<void>] {
  const list = useOperator((s) => s.settings.transitionPresets) ?? []
  const save = useOperator((s) => s.saveSetting)
  return [isTransitionPresets(list) ? list : [], (v) => save('transitionPresets', v).catch(fail)]
}
export function useCameraPresets(): [CameraPreset[], (v: CameraPreset[]) => Promise<void>] {
  const list = useOperator((s) => s.settings.cameraPresets) ?? []
  const save = useOperator((s) => s.saveSetting)
  return [isCameraPresets(list) ? list : [], (v) => save('cameraPresets', v).catch(fail)]
}

/** A saved transition picker plus "save this one" (the stream bar and each scene step). */
export function TransitionPresetPick({ value, onPick, className = '' }: { value: StreamTransition | undefined; onPick: (t: StreamTransition) => void; className?: string }) {
  const [list, setList] = useTransitionPresets()
  const match = transitionPresetFor(list, value)
  const saveCurrent = (): void => {
    if (!value) return
    if (list.length >= MAX_TRANSITION_PRESETS) { toast(`Up to ${MAX_TRANSITION_PRESETS} saved transitions. Delete one in Streaming layout first.`, 'warn'); return }
    const name = freePresetName(trLabel(value), list)
    void setList([...list, { id: newPresetId('tp', list), name, transition: { ...value } }]).then(() => toast(`Saved the transition as “${name}”. Rename it in Streaming layout › Saved transitions.`, 'ok'))
  }
  return (
    <span className={`flex items-center gap-1 ${className}`} data-transition-preset-pick>
      <select className="h-6 w-full min-w-0 max-w-[9rem] rounded-md border border-line bg-raised px-1 text-[10px] text-ink" aria-label="Saved transitions" title="Saved transitions (Streaming layout › Saved transitions)"
        value={match?.id ?? ''} onChange={(e) => { const p = list.find((x) => x.id === e.target.value); if (p) onPick({ ...p.transition }) }} data-transition-preset-select>
        <option value="" disabled>{list.length ? 'Saved…' : 'No saved transitions'}</option>
        {list.map((p) => <option key={p.id} value={p.id}>{p.name === trLabel(p.transition) ? p.name : `${p.name} (${trLabel(p.transition)})`}</option>)}
      </select>
      {value && !match && (
        <button type="button" className="flex h-6 shrink-0 items-center rounded-md border border-line bg-raised px-1 text-muted hover:text-ink" title="Save this transition by name" aria-label="Save this transition" onClick={saveCurrent} data-transition-preset-save>
          <Bookmark size={12} aria-hidden />
        </button>
      )}
    </span>
  )
}

/** Round 174: keep the stream bar's transition under a name typed here (Enter saves, Escape leaves it). */
export function SaveTransition({ value }: { value: StreamTransition }) {
  const [list, setList] = useTransitionPresets()
  const [name, setName] = useState<string | null>(null)
  const saved = transitionPresetFor(list, value)
  const start = (): void => {
    if (list.length >= MAX_TRANSITION_PRESETS) { toast(`Up to ${MAX_TRANSITION_PRESETS} saved transitions. Delete one in Streaming layout first.`, 'warn'); return }
    setName(freePresetName(trLabel(value), list))
  }
  const save = (): void => {
    const n = freePresetName((name ?? '').trim().slice(0, PRESET_NAME_MAX) || trLabel(value), list)
    setName(null)
    void setList([...list, { id: newPresetId('tp', list), name: n, transition: { ...value } }])
  }
  if (name !== null) {
    return (
      <span className="flex min-w-0 flex-[2_1_0] items-center gap-1">
        <input autoFocus aria-label="Name of the saved transition" className="h-6 w-full min-w-0 rounded-md border border-preview bg-base px-1 text-[10px] text-ink" value={name} maxLength={PRESET_NAME_MAX} data-transition-name
          onFocus={(e) => e.target.select()} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') save(); else if (e.key === 'Escape') setName(null) }} />
        <button type="button" className="h-6 shrink-0 rounded-md border border-preview bg-preview px-1.5 text-[10px] font-semibold text-onaccent" onClick={save} data-transition-name-save>Save</button>
      </span>
    )
  }
  return (
    <button type="button" className="flex h-6 shrink-0 items-center gap-1 rounded-md border border-line bg-raised px-1.5 text-[10px] text-muted hover:text-ink disabled:opacity-45" disabled={!!saved}
      title={saved ? `Saved as “${saved.name}”` : 'Save this effect and length under a name, as a button below'} aria-label="Save this transition" onClick={start} data-transition-save><Bookmark size={12} aria-hidden /> Save</button>
  )
}

/** Round 174: the saved transitions as buttons (nothing while there are none). Rename and delete: Streaming layout. */
export function TransitionChips({ value, onPick }: { value: StreamTransition; onPick: (t: StreamTransition) => void }) {
  const [list] = useTransitionPresets()
  const now = transitionPresetFor(list, value)
  if (list.length === 0) return null
  return (
    <div className="flex max-h-[3.4rem] flex-wrap gap-1 overflow-y-auto" role="group" aria-label="Saved transitions" data-transition-chips>
      {list.map((p) => (
        <button key={p.id} type="button" aria-pressed={now?.id === p.id} data-transition-chip={p.id} title={p.name === trLabel(p.transition) ? 'Use this transition' : `Use this transition: ${trLabel(p.transition)}`} onClick={() => onPick({ ...p.transition })}
          className={`h-6 max-w-[9rem] truncate rounded-md border px-1.5 text-[10px] font-semibold ${now?.id === p.id ? 'border-preview bg-preview/15 text-ink' : 'border-line bg-raised text-muted hover:border-muted hover:text-ink'}`}>{p.name}</button>
      ))}
    </div>
  )
}

const field = 'h-8 rounded-md border border-line bg-base px-2 text-xs text-ink'
const btn = 'flex items-center gap-1.5 rounded-lg border border-line bg-raised px-2.5 py-1.5 text-xs font-semibold text-ink hover:border-muted disabled:opacity-45'

/** Name field that saves when it loses focus or on Enter (so typing does not write the settings on every key). */
function NameField({ name, onSave, label }: { name: string; onSave: (n: string) => void; label: string }) {
  const [v, setV] = useState(name)
  const [was, setWas] = useState(name)
  if (was !== name) { setWas(name); setV(name) }
  const commit = (): void => { const n = v.trim().slice(0, PRESET_NAME_MAX); if (n && n !== name) onSave(n); else setV(name) }
  return <input aria-label={label} className={`${field} min-w-0 flex-1`} value={v} maxLength={PRESET_NAME_MAX} onChange={(e) => setV(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />
}

/** Streaming layout › Saved transitions: add, rename, change and delete. */
export function TransitionPresetsCard({ current, onUse }: { current: StreamTransition; onUse: (t: StreamTransition) => void }) {
  const [list, setList] = useTransitionPresets()
  const patch = (id: string, p: Partial<TransitionPreset>): void => { void setList(list.map((x) => (x.id === id ? { ...x, ...p } : x))) }
  const add = (): void => {
    if (list.length >= MAX_TRANSITION_PRESETS) return
    void setList([...list, { id: newPresetId('tp', list), name: freePresetName(trLabel(current), list), transition: { ...current } }])
  }
  return (
    <div className="flex flex-col gap-2" data-transition-presets>
      <p className="text-xs text-muted">A name for an effect and its length. Pick one next to Transition in the stream bar or in a scene step. Changing a saved transition here does not change scenes that already use it.</p>
      {list.length === 0 && <p className="text-xs text-muted">No saved transitions yet.</p>}
      {list.map((p) => {
        const live = transitionPresetFor([p], current) !== null
        return (
          <div key={p.id} className="flex flex-wrap items-center gap-1.5" data-transition-preset={p.id}>
            <NameField name={p.name} label="Name of the saved transition" onSave={(name) => patch(p.id, { name })} />
            <select className={field} aria-label="Effect" value={p.transition.type}
              onChange={(e) => { const type = e.target.value as StreamTransitionType; patch(p.id, { transition: { type, ms: type === 'cut' ? 0 : p.transition.ms > 0 ? p.transition.ms : 500 } }) }}>
              {STREAM_TRANSITIONS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
            <select className={field} aria-label="Length" disabled={p.transition.type === 'cut'} value={p.transition.ms} onChange={(e) => patch(p.id, { transition: { type: p.transition.type, ms: Number(e.target.value) } })}>
              {p.transition.type === 'cut' && <option value={p.transition.ms}>—</option>}
              {p.transition.type !== 'cut' && !TR_MS.includes(p.transition.ms) && <option value={p.transition.ms}>{msLabel(p.transition.ms)}</option>}
              {p.transition.type !== 'cut' && TR_MS.map((ms) => <option key={ms} value={ms}>{msLabel(ms)}</option>)}
            </select>
            <button className={btn} disabled={live} onClick={() => onUse({ ...p.transition })} title="Use it as the stream bar's transition" data-transition-preset-use>{live ? 'In use' : 'Use'}</button>
            <button className={`${btn} hover:border-live`} aria-label={`Delete ${p.name}`} onClick={async () => { if (await confirmAsk(`Delete the saved transition “${p.name}”? Scenes that use it keep their transition.`)) void setList(list.filter((x) => x.id !== p.id)) }}><Trash2 size={13} /></button>
          </div>
        )
      })}
      <div><button className={btn} disabled={list.length >= MAX_TRANSITION_PRESETS} onClick={add} data-transition-preset-add><Plus size={13} /> Save the stream bar’s transition</button></div>
    </div>
  )
}

/** Streaming layout › Saved camera layouts: save the layout being arranged, load one to arrange or apply, rename, delete. */
export function CameraPresetsPanel({ draft, onLoad }: { draft: CameraScene; onLoad: (s: CameraScene) => void }) {
  const [list, setList] = useCameraPresets()
  const match = cameraPresetFor(list, draft)
  const label = (s: CameraScene): string => CAMERA_LAYOUTS.find((l) => l.layout === s.layout)?.short ?? s.layout
  const add = (): void => {
    if (list.length >= MAX_CAMERA_PRESETS) { toast(`Up to ${MAX_CAMERA_PRESETS} saved camera layouts.`, 'warn'); return }
    const name = freePresetName(label(draft), list)
    void setList([...list, { id: newPresetId('cp', list), name, scene: structuredClone(draft) }]).then(() => toast(`Saved the camera layout as “${name}”.`, 'ok'))
  }
  return (
    <div className="flex flex-col gap-2" data-camera-presets>
      <div className="flex flex-wrap items-center gap-2">
        <Camera size={14} aria-hidden /><b className="flex-1 text-xs">Saved camera layouts</b>
        <button className={btn} onClick={add} disabled={!!match || list.length >= MAX_CAMERA_PRESETS} title={match ? `Already saved as “${match.name}”` : 'Save the layout above (kind, size, place and background) by name'} data-camera-preset-add>
          <Bookmark size={13} /> {match ? `Saved as “${match.name}”` : 'Save this layout'}
        </button>
      </div>
      <p className="text-[11px] text-muted">Switch to them from the camera strip (for the stream or the projector) and from the phone remote. Changing a saved layout later does not change what is on the stream.</p>
      {list.length > 0 && (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-2">
          {list.map((p) => (
            <div key={p.id} className={`flex flex-col gap-1.5 rounded-lg border p-2 ${match?.id === p.id ? 'border-preview' : 'border-line'}`} data-camera-preset={p.id}>
              <LayoutPreview scene={p.scene} size="normal" />
              <NameField name={p.name} label="Name of the saved camera layout" onSave={(name) => { void setList(list.map((x) => (x.id === p.id ? { ...x, name } : x))) }} />
              <div className="flex gap-1.5">
                <button className={`${btn} flex-1 justify-center`} onClick={() => onLoad(structuredClone(p.scene))} title="Arrange it above; the stream changes when you press Apply" data-camera-preset-load><Upload size={13} /> Load</button>
                <button className={btn} title="Save the layout above over this one" disabled={match?.id === p.id} onClick={async () => { if (await confirmAsk(`Replace “${p.name}” with the layout above?`)) void setList(list.map((x) => (x.id === p.id ? { ...x, scene: structuredClone(draft) } : x))) }} data-camera-preset-update><Bookmark size={13} /></button>
                <button className={`${btn} hover:border-live`} aria-label={`Delete ${p.name}`} onClick={async () => { if (await confirmAsk(`Delete the saved camera layout “${p.name}”?`)) void setList(list.filter((x) => x.id !== p.id)) }}><Trash2 size={13} /></button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
