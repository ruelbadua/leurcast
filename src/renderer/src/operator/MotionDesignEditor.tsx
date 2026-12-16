import { useEffect, useMemo, useState } from 'react'
import { requireFeature, useCan } from './licenseStore'
import { loopFeature } from '@shared/planGates'
import { Copy, RotateCcw, Save, Trash2 } from 'lucide-react'
import { isLayerLoopId, motionHtml, type MotionEffect } from '@shared/motionLoops'
import { colorsIn, motionAssetId, newMotionDesign, OVERLAYS, svgMotion, type MotionDesign } from '@shared/motionDesigns'
import { DesignedLoop, useMotionDesigns } from '../components/MotionDesignView'
import { ColorInput, ed, Slider } from './EditorShell'
import { useMotionCatalog } from './motionCatalog'
import { Modal } from './Panels'
import { useOperator } from './store'
import { confirmAsk } from './confirm'

const OVERLAY_NAMES: Record<MotionEffect, string> = {
  none: 'None', cuedeck: 'LeurCast', stars: 'Stars', rays: 'Light rays', waves: 'Waves', embers: 'Embers', bokeh: 'Bokeh', ribbons: 'Ribbons', dust: 'Gold dust',
  grid: 'Neon grid', streaks: 'Light streaks', rings: 'Halo rings', clouds: 'Clouds', lattice: 'Lattice', leaks: 'Light leaks', snow: 'Snow', kaleido: 'Stained glass', shimmer: 'Shimmer'
}

/** The colours a loop is made of, to offer for changing: from the preset, the shipped design's list, or an imported SVG's text. */
function useBaseColors(base: string): string[] {
  const [fetched, setFetched] = useState<string[]>([])
  const asset = motionAssetId(base)
  useEffect(() => {
    setFetched([])
    if (asset === null) return
    let live = true
    void fetch(`media://asset/${asset}`).then(async (r) => (r.ok && (r.headers.get('content-type') ?? '').includes('svg') ? r.text() : '')).then((t) => { if (live) setFetched(colorsIn(t)) }).catch(() => undefined)
    return () => { live = false }
  }, [asset])
  return useMemo(() => {
    if (isLayerLoopId(base)) return colorsIn(motionHtml(base))
    const s = svgMotion(base)
    return s ? s.colors : fetched
  }, [base, fetched])
}

/**
 * Round 44: the motion loop editor. Any loop (built-in, a motion design or one you imported) becomes your own design: its name and
 * label, its colours one by one, a colour shift for the whole picture, how fast it moves, mirrored, a slow zoom, and an extra moving
 * layer on top (stars, rays, snow, light leaks…) in your colours. Designs are kept in the settings, so every screen, backup and
 * settings export has them, and they are used like any loop: slides, songs, presentations, themes, playlists and the countdown.
 */
/** Round 47: part of Pro. Without it, says so (with a way to the Licence card) instead of opening. */
export function MotionDesignEditor(p: { base: string; design?: MotionDesign; onClose: () => void; onSaved?: (id: string) => void }) {
  // Round 109: a new design made from a motion design (svg-…) also needs Studio, or it would be a way round the premium designs.
  const premiumBase = !p.design && loopFeature(p.base) === 'premium'
  const editor = useCan('motionEditor'), premium = useCan('premium')
  const allowed = editor && (!premiumBase || premium)
  useEffect(() => { if (!allowed) { void requireFeature(editor ? 'premium' : 'motionEditor'); p.onClose() } }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return allowed ? <MotionDesignEditorInner {...p} /> : null
}

function MotionDesignEditorInner({ base, design, onClose, onSaved }: { base: string; design?: MotionDesign; onClose: () => void; onSaved?: (id: string) => void }) {
  const { all, find } = useMotionCatalog()
  const designs = useMotionDesigns((s) => s.list)
  const save = useOperator((s) => s.saveSetting)
  const [d, setD] = useState<MotionDesign>(() => design ?? newMotionDesign(base, `${find(base)?.name ?? 'Motion loop'} (my design)`))
  const [words, setWords] = useState(true)
  const set = (p: Partial<MotionDesign>) => setD((x) => ({ ...x, ...p }))
  const colors = useBaseColors(d.base)
  const bases = all.filter((e) => e.kind !== 'own')
  const exists = designs.some((x) => x.id === d.id)
  const write = async (list: MotionDesign[], id: string) => { await save('motionDesigns', list); onSaved?.(id) }
  const clean = (x: MotionDesign): MotionDesign => ({ ...x, name: x.name.trim() || 'My design', mood: x.mood.trim().slice(0, 40) })
  const saveIt = () => void write(exists ? designs.map((x) => (x.id === d.id ? clean(d) : x)) : [...designs, clean(d)], d.id)
  const saveCopy = () => { const c = { ...clean(d), id: newMotionDesign(d.base, '').id, name: `${d.name.trim()} copy`.slice(0, 80) }; void write([...designs, c], c.id) }
  const remove = async () => {
    if (!(await confirmAsk('Slides and countdowns using it show their background colour instead.', { title: `Delete “${d.name}”?`, ok: 'Delete', danger: true }))) return
    await save('motionDesigns', designs.filter((x) => x.id !== d.id)); onClose()
  }
  const recolor = (from: string, to: string) => {
    const c = { ...d.colors }
    if (to.toLowerCase() === from) delete c[from]; else c[from] = to.toLowerCase()
    set({ colors: Object.keys(c).length ? c : undefined })
  }
  return (
    <Modal title={exists ? 'Edit motion design' : 'New motion design'} width={1080} onClose={onClose}>
      <div className="flex flex-col gap-5 md:flex-row" data-motion-editor>
        <div className="flex flex-col gap-2 md:sticky md:top-0 md:w-[55%] md:shrink-0 md:self-start">
          <div className="relative aspect-video w-full overflow-hidden rounded-lg border border-line bg-black" data-motion-editor-preview>
            <DesignedLoop design={d} />
            {words && <div className="absolute inset-0 grid place-items-center px-[8%] text-center text-[clamp(14px,2.4vw,28px)] font-semibold leading-snug text-white [text-shadow:0_2px_8px_rgba(0,0,0,.6)]">Amazing grace, how sweet the sound<br />that saved a wretch like me</div>}
            <span className="absolute left-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-semibold text-white">Live preview</span>
          </div>
          <label className="flex items-center gap-1.5 text-xs text-muted"><input type="checkbox" checked={words} onChange={(e) => setWords(e.target.checked)} /> Sample words</label>
          <div className="mt-1 flex flex-wrap gap-2">
            <button className={`${ed.primary} flex-1`} onClick={saveIt} data-motion-save><Save size={14} aria-hidden /> {exists ? 'Save changes' : 'Save design'}</button>
            {exists && <button className={ed.btn} onClick={saveCopy}><Copy size={14} aria-hidden /> Save as a copy</button>}
            {exists && <button className={ed.btn} onClick={() => void remove()}><Trash2 size={14} aria-hidden /> Delete</button>}
            <button className={ed.btn} onClick={onClose}>Cancel</button>
          </div>
          <p className="text-xs text-muted">Saved designs are under <b className="text-ink">Your designs</b> in every Motion… chooser: slides, songs, presentations, themes, playlists and the countdown.</p>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <div className="grid grid-cols-2 gap-2">
            <label className={ed.label}>Name<input className={ed.field} value={d.name} maxLength={80} onChange={(e) => set({ name: e.target.value })} data-motion-name /></label>
            <label className={ed.label}>Label<input className={ed.field} value={d.mood} maxLength={40} placeholder="Worship, Christmas…" onChange={(e) => set({ mood: e.target.value })} /></label>
          </div>
          <label className={ed.label}>Starts from
            <select className={ed.field} value={d.base} onChange={(e) => set({ base: e.target.value, colors: undefined })} data-motion-base>
              {['svg', 'layer', 'imported'].map((k) => {
                const list = bases.filter((b) => b.kind === k)
                return list.length ? <optgroup key={k} label={k === 'svg' ? 'Motion designs' : k === 'layer' ? 'Built-in loops' : 'Imported'}>{list.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</optgroup> : null
              })}
            </select>
          </label>
          <section className="flex flex-col gap-2">
            <div className="flex items-center"><h3 className={ed.section}>Colours</h3>
              {(d.colors || d.hue || d.saturation !== 100 || d.brightness !== 100) && <button className={`${ed.btn} ml-auto`} onClick={() => set({ colors: undefined, hue: 0, saturation: 100, brightness: 100 })}><RotateCcw size={13} aria-hidden /> Original colours</button>}
            </div>
            {colors.length > 0 ? <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">{colors.map((c, i) => <ColorInput key={c} label={`Colour ${i + 1}`} value={d.colors?.[c] ?? c} onChange={(v) => recolor(c, v)} />)}</div>
              : <p className="text-xs text-muted">This loop's colours cannot be changed one by one (a GIF or a video); the colour shift below changes the whole picture.</p>}
            <Slider label="Colour shift" value={d.hue} min={-180} max={180} step={5} unit="°" onChange={(v) => set({ hue: v })} />
            <div className="grid grid-cols-2 gap-3">
              <Slider label="Colourful" value={d.saturation} min={0} max={300} step={5} unit="%" onChange={(v) => set({ saturation: v })} />
              <Slider label="Brightness" value={d.brightness} min={20} max={250} step={5} unit="%" onChange={(v) => set({ brightness: v })} />
            </div>
          </section>
          <section className="flex flex-col gap-2">
            <h3 className={ed.section}>Animation</h3>
            <Slider label="Speed" value={d.speed} min={25} max={400} step={5} unit="%" onChange={(v) => set({ speed: v })} />
            <div className="flex flex-wrap gap-4 text-xs text-muted">
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={d.mirror} onChange={(e) => set({ mirror: e.target.checked })} /> Mirror left to right</label>
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={d.zoom} onChange={(e) => set({ zoom: e.target.checked })} /> Slow zoom in and out</label>
            </div>
          </section>
          <section className="flex flex-col gap-2">
            <h3 className={ed.section}>Extra moving layer</h3>
            <div role="radiogroup" aria-label="Extra moving layer" className="grid grid-cols-4 gap-1.5">
              {OVERLAYS.map((o) => <button key={o} role="radio" aria-checked={d.overlay === o} onClick={() => set({ overlay: o, overlayColor: d.overlayColor ?? '#ffffff' })}
                className={`rounded-lg px-2 py-1.5 text-xs ${d.overlay === o ? 'bg-preview font-semibold text-onaccent' : 'bg-raised text-muted hover:text-ink'}`}>{OVERLAY_NAMES[o]}</button>)}
            </div>
            {d.overlay !== 'none' && (
              <div className="grid grid-cols-2 gap-x-4">
                <ColorInput label="Layer colour" value={d.overlayColor ?? '#ffffff'} onChange={(v) => set({ overlayColor: v.toLowerCase() })} />
                <ColorInput label="Second colour" value={d.overlayColor2 ?? '#fde68a'} onChange={(v) => set({ overlayColor2: v.toLowerCase() })} />
              </div>
            )}
          </section>
        </div>
      </div>
    </Modal>
  )
}
