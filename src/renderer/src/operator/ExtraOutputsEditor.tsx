import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { Maximize2, Minimize2, PanelsTopLeft, Plus, Power, ScanEye, Trash2, TriangleAlert } from 'lucide-react'
import { EXTRA_SHAPES, EXTRA_SHOWS, MAX_EXTRA_OUTPUTS, newExtraOutput, PLACES, type ExtraOutput } from '@shared/extraOutputs'
import { computeView } from '@shared/liveReducer'
import { DEFAULT_FORMAT } from '@shared/format'
import type { MediaAsset, OutputFrame } from '@shared/types'
import { ExtraPicture } from '../audience/ExtraOutput'
import { Stage } from '../components/OutputView'
import { BackgroundFields } from './BackgroundFields'
import { confirmAsk } from './confirm'
import { Chips, ed, EditorShell, Slider } from './EditorShell'
import { NumberBox } from './NumberBox'
import { useOperator } from './store'

const SAMPLE: OutputFrame = {
  text: 'Morning light, morning light\nYour kindness new at the break of day', background: 'linear-gradient(160deg, #14233f, #3b1f5e)', format: DEFAULT_FORMAT, media: null, elements: null,
  black: false, test: false, build: 0, transition: null
}
const newId = (): string => `x${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`

/** Round 190: LED side walls and more audience screens. The list, a preview with what is live, and everything that is this screen's own. */
export function ExtraOutputsEditor() {
  const { settings, saveSetting, setDialog, live, extra, toggleExtra, setExtraFullscreen, displays, refreshDisplays } = useOperator()
  const list = settings.extraOutputs
  const [sel, setSel] = useState<string | null>(null)
  const [draft, setDraft] = useState<ExtraOutput | null>(null) // what is being changed, shown at once
  const [images, setImages] = useState<MediaAsset[]>([])
  const [videos, setVideos] = useState<MediaAsset[]>([])
  useEffect(() => {
    void window.api.media.list({ query: '', type: 'image', category: null, trashed: false }).then(setImages)
    void window.api.media.list({ query: '', type: 'video', category: null, trashed: false }).then(setVideos)
    void refreshDisplays()
  }, [refreshDisplays])
  const saved = list.find((x) => x.id === sel) ?? list[0] ?? null
  const o = draft && draft.id === saved?.id ? draft : saved
  useEffect(() => { setDraft(null) }, [list])
  const set = (p: Partial<ExtraOutput>): void => {
    if (!o) return
    const next = { ...o, ...p }
    setDraft(next)
    void saveSetting('extraOutputs', list.map((x) => (x.id === o.id ? next : x)))
  }
  const add = (): void => { const x = newExtraOutput(newId(), list.length + 1); void saveSetting('extraOutputs', [...list, x]); setSel(x.id) }
  const frame = useMemo(() => { const f = computeView(live); return live.current ? { ...f, black: false, test: false } : SAMPLE }, [live])
  const st = o ? extra[o.id] : undefined
  const shape = o ? EXTRA_SHAPES.findIndex((s) => s.w === o.width && s.h === o.height) : -1
  const words = o && o.show !== 'background' && (o.show === 'words' || o.place !== 'slide')
  return (
    <EditorShell title="Extra Outputs" icon={<PanelsTopLeft size={17} />} onClose={() => setDialog(null)} responsive
      subtitle="LED side walls and more audience screens. Changes are saved as you make them."
      headerExtra={<button className={ed.btn} onClick={() => void window.api.screens.identify('all')} title="Shows each open screen's name on it"><ScanEye size={14} aria-hidden /> Identify</button>}
      footer={<><span className="text-xs text-muted">These screens follow the audience screen, without sound. Black and rehearsal hold them too. A web page shows as the audience screen has it, while that is open. A live camera stays on the audience screen.</span><button className={`${ed.primary} ml-auto`} onClick={() => setDialog(null)}>Done</button></>}>
      <aside aria-label="Extra outputs" className="flex w-full shrink-0 flex-col gap-2 border-b border-line bg-panel p-4 lg:w-[clamp(220px,20%,260px)] lg:overflow-auto lg:border-b-0 lg:border-r">
        {list.map((x) => {
          const s = extra[x.id]
          return (
            <div key={x.id} data-extra-row={x.id} className={`flex items-center gap-2 rounded-xl border p-2.5 ${x.id === o?.id ? 'border-preview bg-preview/10' : 'border-line bg-raised'}`}>
              <button className="flex min-w-0 flex-1 items-center gap-2.5 text-left" aria-pressed={x.id === o?.id} onClick={() => setSel(x.id)}>
                <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center"><span className="rounded-[3px] border border-muted bg-base" style={x.width >= x.height ? { width: 34, height: Math.max(5, (34 * x.height) / x.width) } : { height: 34, width: Math.max(5, (34 * x.width) / x.height) }} /></span>
                <span className="min-w-0"><span className="block truncate text-sm font-medium text-ink">{x.name}</span><span className="block text-xs tabular-nums text-muted">{x.width} × {x.height}</span></span>
              </button>
              <button aria-label={s?.open ? `Close ${x.name}` : `Open ${x.name}`} aria-pressed={!!s?.open} title={s?.open ? 'Close this output' : 'Open this output'} onClick={() => void toggleExtra(x.id)}
                className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg border ${s?.open ? (s.warning ? 'border-warn bg-warn/15 text-warn' : 'border-ok bg-ok/15 text-ok') : 'border-line text-muted hover:text-ink'}`}><Power size={15} /></button>
            </div>
          )
        })}
        <button className={ed.btn} disabled={list.length >= MAX_EXTRA_OUTPUTS} onClick={add} data-add-extra><Plus size={14} aria-hidden /> Add an output</button>
        <p className="text-xs text-muted">{list.length >= MAX_EXTRA_OUTPUTS ? `${MAX_EXTRA_OUTPUTS} is the most. ` : ''}Each open output is one more picture for this computer to draw.</p>
      </aside>
      {!o ? <p className="m-auto max-w-sm p-8 text-center text-sm text-muted">Add an output for each LED side wall or extra audience screen. Each one gets its own shape, text position and background.</p> : (<>
        <main className="flex min-w-0 flex-1 flex-col gap-3 p-4 lg:overflow-auto">
          <div className="flex flex-wrap items-center gap-2">
            <input key={`${o.id} ${o.name}`} aria-label="Output name" className={`${ed.field} w-56 font-semibold`} defaultValue={o.name} maxLength={40} onBlur={(e) => { const v = e.target.value.trim(); if (v) { if (v !== o.name) set({ name: v }) } else e.target.value = o.name }} />
            <button className={st?.open ? ed.btn : ed.primary} onClick={() => void toggleExtra(o.id)} data-extra-open><Power size={14} aria-hidden /> {st?.open ? 'Close output' : 'Open output'}</button>
            {st?.open && <button className={ed.btn} onClick={() => void setExtraFullscreen(o.id, st.mode !== 'fullscreen')}>{st.mode === 'fullscreen' ? <><Minimize2 size={14} aria-hidden /> Show in a window</> : <><Maximize2 size={14} aria-hidden /> Put on its display</>}</button>}
            <span className="text-xs text-muted">{st?.open ? st.displayLabel : 'Closed'}</span>
            <button className={`${ed.btn} ml-auto`} onClick={async () => { if (await confirmAsk(`Remove “${o.name}” from the list?${st?.open ? ' It closes.' : ''}`)) { void saveSetting('extraOutputs', list.filter((x) => x.id !== o.id)); setSel(null) } }}><Trash2 size={14} aria-hidden /> Remove</button>
          </div>
          {st?.warning && <p role="status" className="flex items-start gap-2 rounded-lg border border-warn/60 bg-warn/10 p-2 text-xs text-ink"><TriangleAlert size={14} className="mt-0.5 shrink-0 text-warn" aria-hidden />{st.warning}</p>}
          <div className="fit-room rounded-xl border border-line bg-panel p-4">
            <div data-extra-preview className="fit-box overflow-hidden rounded-md ring-1 ring-line" style={{ '--fit': o.width / o.height } as CSSProperties}>
              <Stage w={o.width} h={o.height}><ExtraPicture o={o} frame={frame} settings={settings} cut still /></Stage>
            </div>
          </div>
          <p className="text-xs text-muted">{live.current ? 'What is live now, as this output shows it.' : 'Sample words. With a slide live, it is shown here.'}</p>
        </main>
        <aside aria-label="Output settings" className="flex w-full shrink-0 flex-col gap-4 border-t border-line bg-panel p-4 lg:w-[clamp(270px,25%,340px)] lg:overflow-auto lg:border-l lg:border-t-0">
          <section className="flex flex-col gap-2.5"><h3 className={ed.section}>Shape and display</h3>
            <label className={ed.label}>Shape
              <select aria-label="Shape" className={ed.field} value={shape} onChange={(e) => { const s = EXTRA_SHAPES[Number(e.target.value)]; if (s) set({ width: s.w, height: s.h }) }}>
                {EXTRA_SHAPES.map((s, i) => <option key={s.label} value={i}>{s.label} ({s.w} × {s.h})</option>)}
                <option value={-1}>Your own size</option>
              </select>
            </label>
            <div className="flex items-center gap-2 text-xs text-muted">Pixels
              <NumberBox label="Width" value={o.width} min={64} max={7680} step={1} onChange={(v) => set({ width: Math.round(v) })} /> × <NumberBox label="Height" value={o.height} min={64} max={7680} step={1} onChange={(v) => set({ height: Math.round(v) })} />
            </div>
            <label className={ed.label}>Display
              <select aria-label="Display" className={ed.field} value={o.displayId ?? ''} onChange={(e) => set({ displayId: e.target.value ? Number(e.target.value) : null })}>
                <option value="">Automatic (a free display)</option>
                {displays.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
                {o.displayId !== null && !displays.some((d) => d.id === o.displayId) && <option value={o.displayId}>Not connected</option>}
              </select>
            </label>
            <Chips label="Placement" value={o.placement} options={[{ id: 'fit', label: 'Fill the display' }, { id: 'pixels', label: 'Exact pixels' }]} onChange={(placement) => set({ placement })} />
            <label className="flex items-start gap-2 text-xs text-ink"><input type="checkbox" className="mt-0.5" data-extra-at-start checked={!!o.atStart} onChange={(e) => set({ atStart: e.target.checked })} />
              <span>Open when LeurCast starts<span className="block text-muted">Only when more than one display is connected.</span></span></label>
            {o.placement === 'pixels' && <>
              <div className="flex items-center gap-2 text-xs text-muted">From left <NumberBox label="From the left" value={o.offsetX} min={0} max={16384} step={1} onChange={(v) => set({ offsetX: Math.round(v) })} /> top <NumberBox label="From the top" value={o.offsetY} min={0} max={16384} step={1} onChange={(v) => set({ offsetY: Math.round(v) })} /></div>
              <p className="text-xs text-muted">For an LED processor that maps pixels one to one. Several outputs can share a display this way, side by side.</p>
            </>}
          </section>
          <section className="flex flex-col gap-2.5"><h3 className={ed.section}>What it shows</h3>
            <Chips label="What it shows" value={o.show} options={EXTRA_SHOWS} onChange={(show) => set({ show })} />
            <p className="text-xs text-muted">{EXTRA_SHOWS.find((s) => s.id === o.show)?.hint}.</p>
            {o.show === 'slides' && <Chips label="Layout of the words" value={o.place === 'slide' ? 'slide' : 'own'} options={[{ id: 'own', label: 'Laid out for this screen' }, { id: 'slide', label: 'As on the slide' }]} onChange={(v) => set({ place: v === 'slide' ? 'slide' : 'middle-center' })} />}
            {o.show === 'slides' && o.place !== 'slide' && <p className="text-xs text-muted">Slides with pictures or shapes are shown whole, as designed.</p>}
          </section>
          {words && <section className="flex flex-col gap-2.5"><h3 className={ed.section}>Text position</h3>
            <div className="flex items-start gap-4">
              <div role="radiogroup" aria-label="Text position" className="grid grid-cols-3 gap-1 rounded-lg border border-line bg-base p-1.5">
                {PLACES.map((p) => { const on = (o.place === 'slide' ? 'middle-center' : o.place) === p; return <button key={p} role="radio" aria-checked={on} aria-label={p.replace('-', ' ')} title={p.replace('-', ' ')} onClick={() => set({ place: p })} className={`grid h-7 w-9 place-items-center rounded-sm ${on ? 'bg-preview' : 'hover:bg-raised'}`}><span className={`h-1.5 w-1.5 rounded-full ${on ? 'bg-onaccent' : 'bg-muted'}`} /></button> })}
              </div>
              <label className={`${ed.label} flex-1`}>Lines
                <select aria-label="Alignment" className={ed.field} value={o.align} onChange={(e) => set({ align: e.target.value as ExtraOutput['align'] })}><option value="slide">As on the slide</option><option value="left">Left</option><option value="center">Centred</option><option value="right">Right</option></select>
              </label>
            </div>
            <Slider label="Text width" value={o.textWidth} min={30} max={100} step={1} unit="%" onChange={(textWidth) => set({ textWidth })} />
            <Slider label="Text size" value={o.textSize} min={50} max={250} step={5} unit="%" onChange={(textSize) => set({ textSize })} />
            <p className="text-xs text-muted">The words get smaller by themselves when a slide would not fit.</p>
          </section>}
          <section className="flex flex-col gap-2.5"><h3 className={ed.section}>Background</h3>
            <Chips label="Background" value={o.background} options={[{ id: 'live', label: 'From the slide' }, { id: 'own', label: 'Its own' }]} onChange={(background) => set({ background })} />
            {o.background === 'own' && <BackgroundFields b={o.own} onChange={(p) => set({ own: { ...o.own, ...p } })} images={images} videos={videos} />}
          </section>
          <section className="flex flex-col gap-2.5"><h3 className={ed.section}>Videos and messages</h3>
            <Chips label="Videos" value={o.videos} options={[{ id: 'cover', label: 'Fill' }, { id: 'contain', label: 'Whole picture' }, { id: 'off', label: 'Do not show' }]} onChange={(videos) => set({ videos })} />
            <label className="flex items-center gap-2 text-xs text-ink"><input type="checkbox" checked={o.messages} onChange={(e) => set({ messages: e.target.checked })} /> Show messages, timers and props</label>
          </section>
        </aside>
      </>)}
    </EditorShell>
  )
}
