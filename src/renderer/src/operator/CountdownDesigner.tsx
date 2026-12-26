import { useEffect, useMemo, useRef, useState, type ReactNode, type CSSProperties } from 'react'
import { create } from 'zustand'
import {
  AlignCenter, AlignHorizontalJustifyCenter, AlignLeft, AlignRight, AlignVerticalJustifyCenter, ArrowDown, ArrowUp, Bold, Check, Circle, Copy, Eye, EyeOff,
  Hourglass, Italic, Pause, Play, Plus, Download, Upload, RectangleHorizontal, Trash2, Type, Underline, CaseUpper, Timer, Square, LoaderCircle, Wand2, RotateCcw, Sparkles, AlarmClock
} from 'lucide-react'
import {
  alignOnScreen, cdWindowLabel, parseTimeLeft, CD_ANIMS, CD_ENTERS, CD_TIMER_FORMATS, clampElementBox, copyDesign, CUSTOM_PREFIX, designFromBuiltin, MAX_CUSTOM_DESIGNS, MAX_ELEMENTS, newDesign, newElement, STARTER_DESIGNS,
  type CdBackground, type CdElement, type CdElementKind, type CustomCountdownDesign
} from '@shared/countdownCustom'
import { COUNTDOWN_DESIGNS, DESIGN_GROUPS, countdownDesign, designHasPhoto, designIsScene, type DesignLook } from '@shared/countdownDesigns'
import { designThumbUrl } from '../components/CountdownDesign'
import { Stage } from '../components/OutputView'
import { CustomCountdownView } from '../components/CountdownView'
import { useNow } from '../components/OverlayLayer'
import { ColorInput, ed, EditorShell, SceneHue, Slider } from './EditorShell'
import { FontPicker } from './FontPicker'
import { MotionLoopDialog, MotionThumb } from './BackgroundPicker'
import { requireFeature } from './licenseStore'
import { countdownFeature } from '@shared/planGates'
import { useMedia } from './mediaStore'
import { useOperator } from './store'
import { saveCountdownChange, screenForItem, useCountdownItemEdit } from './countdownItemEdit'
import { confirmAsk } from './confirm'
import { ResizeHandles } from '../components/ResizeHandles'
import { resizeBox, ROTATION_SNAPS, type Handle } from '@shared/resize'

/** Which design the designer opens on (null: the first one, or a new one when there is none). */
export const useDesignerTarget = create<{ id: string | null; set: (id: string | null) => void }>((set) => ({ id: null, set: (id) => set({ id }) }))

/**
 * Opens the Countdown designer on a design (Pro: part of "All countdown designs"). With `fromStarter`, a copy of that ready-made design
 * is made first; with `useIt`, the countdown starts using that copy straight away (Round 60: "Customise" on a built-in design).
 */
export async function openCountdownDesigner(id: string | null, fromStarter?: CustomCountdownDesign, useIt = false): Promise<void> {
  if (!(await requireFeature('countdownDesigns'))) return
  const op = useOperator.getState()
  const list = op.settings.countdownDesigns ?? []
  if (fromStarter || (id === null && list.length === 0)) {
    if (list.length >= MAX_CUSTOM_DESIGNS) { op.setNotice(`There can be up to ${MAX_CUSTOM_DESIGNS} countdown designs. Delete one first.`); return }
    const d = fromStarter ? copyDesign(fromStarter, fromStarter.name) : copyDesign(STARTER_DESIGNS[0], 'My countdown')
    await op.saveSetting('countdownDesigns', [...list, d])
    // Round 110: opened from a countdown in a service, "use it" goes to that item only (saveCountdownChange).
    if (useIt) await saveCountdownChange({ design: `${CUSTOM_PREFIX}${d.id}` })
    id = d.id
  }
  useDesignerTarget.getState().set(id ?? list[0]?.id ?? null)
  op.setDialog('designCountdown')
}

const KIND_ICON: Record<CdElementKind, typeof Type> = { text: Type, timer: Timer, shape: Square, progress: LoaderCircle }
const KIND_LABEL: Record<CdElementKind, string> = { text: 'Text', timer: 'Timer', shape: 'Shape', progress: 'Progress' }
interface Drag { id: string; mode: 'move' | Handle; sx: number; sy: number; box: Pick<CdElement, 'x' | 'y' | 'w' | 'h'>; rotation: number }

function Section({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5 border-b border-line px-4 py-3.5 last:border-b-0">
      <div className="flex items-center"><h3 className={ed.section}>{title}</h3>{right && <span className="ml-auto">{right}</span>}</div>
      {children}
    </section>
  )
}

function Toggle({ on, label, onClick, children }: { on: boolean; label: string; onClick: () => void; children: ReactNode }) {
  return <button type="button" aria-pressed={on} aria-label={label} title={label} onClick={onClick} className={`grid h-8 min-w-8 place-items-center rounded-lg border px-2 text-xs ${on ? 'border-preview bg-preview/15 text-ink' : 'border-line bg-raised text-muted hover:text-ink'}`}>{children}</button>
}

function NumberField({ label, value, min, max, step = 0.5, onChange }: { label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void }) {
  return (
    <label className={ed.label}>{label}
      <input type="number" aria-label={label} min={min} max={max} step={step} value={Math.round(value * 10) / 10}
        onChange={(e) => { const n = Number(e.target.value); if (Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n))) }} className={`${ed.field} w-full tabular-nums`} />
    </label>
  )
}

/**
 * Round 58: the Countdown designer. Make a countdown screen from boxes: words, the timer (several formats), shapes and a progress bar
 * or ring, each with its own font, size, colour, style, alignment and position, over a colour, gradient, picture or motion loop.
 * Drag a box to move it, any of its eight handles to resize it; arrow keys nudge (Shift for bigger steps). Changes are saved as they are made.
 */
export function CountdownDesigner() {
  const { settings, saveSetting, setDialog } = useOperator()
  const openPicker = useMedia((s) => s.openPicker)
  const library = useMedia((s) => s.library)
  const designs = useMemo(() => settings.countdownDesigns ?? [], [settings.countdownDesigns])
  const targetId = useDesignerTarget((s) => s.id)
  const setTarget = useDesignerTarget((s) => s.set)
  const saved = designs.find((d) => d.id === targetId) ?? designs[0] ?? null
  const [work, setWork] = useState<CustomCountdownDesign | null>(saved)
  const [selId, setSelId] = useState<string | null>(null)
  const [motionOpen, setMotionOpen] = useState(false)
  const [guides, setGuides] = useState<{ v: boolean; h: boolean }>({ v: false, h: false })
  const drag = useRef<Drag | null>(null)
  const area = useRef<HTMLDivElement>(null)
  const { outputWidth: W, outputHeight: H } = settings
  // The preview: a fixed time, at zero, or running down from that time.
  const [previewSec, setPreviewSec] = useState(Math.min(settings.countdown.durationSec, 5999) || 300)
  const [atZero, setAtZero] = useState(false)
  const [playing, setPlaying] = useState<{ from: number; at: number } | null>(null)
  const now = useNow(playing ? 200 : 1000)
  // Round 60: entrances play when the countdown appears; "Replay" draws the preview again to watch them.
  const [replay, setReplay] = useState(0)
  useEffect(() => { if (!drag.current) setWork(saved) }, [saved])

  // The countdown this designer works for: the item it was opened from, or the shared countdown screen.
  const editedId = useCountdownItemEdit((s) => s.itemId)
  const editedCue = useOperator((s) => (editedId === null ? null : s.playlist?.items.find((i) => i.id === editedId)?.custom?.countdown ?? null))
  const currentDesign = screenForItem(settings.countdown, editedCue).design
  const inUse = currentDesign === (work ? `${CUSTOM_PREFIX}${work.id}` : '')
  const persist = (d: CustomCountdownDesign): void => {
    const list = useOperator.getState().settings.countdownDesigns ?? []
    void saveSetting('countdownDesigns', list.map((x) => (x.id === d.id ? { ...d, updatedAt: Date.now() } : x)))
  }
  const update = (p: Partial<CustomCountdownDesign>, save = true): void => { if (!work) return; const d = { ...work, ...p }; setWork(d); if (save) persist(d) }
  const el = work?.elements.find((e) => e.id === selId) ?? null
  const patchEl = (id: string, p: Partial<CdElement>, save = true): void => { if (work) update({ elements: work.elements.map((e) => (e.id === id ? { ...e, ...p } : e)) }, save) }
  const setBg = (p: Partial<CdBackground>): void => { if (work) update({ background: { ...work.background, ...p } }) }

  const addEl = (kind: CdElementKind): void => {
    if (!work) return
    if (work.elements.length >= MAX_ELEMENTS) { useOperator.getState().setNotice(`A design can have up to ${MAX_ELEMENTS} boxes.`); return }
    const e = newElement(kind, { fontFamily: work.elements.find((x) => x.kind !== 'shape' && x.kind !== 'progress')?.fontFamily ?? 'Segoe UI' })
    // Shapes go behind the words; everything else goes on top.
    update({ elements: kind === 'shape' ? [e, ...work.elements] : [...work.elements, e] }); setSelId(e.id)
  }
  const removeEl = (id: string): void => { if (work) { update({ elements: work.elements.filter((e) => e.id !== id) }); setSelId(null) } }
  const dupEl = (id: string): void => {
    if (!work || work.elements.length >= MAX_ELEMENTS) return
    const src = work.elements.find((e) => e.id === id)
    if (!src) return
    const c = { ...newElement(src.kind), ...src, id: newElement(src.kind).id, name: `${src.name} copy`, ...clampElementBox({ ...src, x: src.x + 3, y: src.y + 3 }) }
    const i = work.elements.findIndex((e) => e.id === id)
    update({ elements: [...work.elements.slice(0, i + 1), c, ...work.elements.slice(i + 1)] }); setSelId(c.id)
  }
  const moveLayer = (id: string, dir: 1 | -1): void => {
    if (!work) return
    const i = work.elements.findIndex((e) => e.id === id), j = i + dir
    if (i < 0 || j < 0 || j >= work.elements.length) return
    const n = [...work.elements]; [n[i], n[j]] = [n[j], n[i]]; update({ elements: n })
  }

  const fromBuiltin = async (builtinId: string): Promise<void> => { if (countdownFeature(builtinId) === 'premium' && !(await requireFeature('premium'))) return; const d = designFromBuiltin(builtinId); if (d) void newOne(d, d.name) }
  const newOne = async (from?: CustomCountdownDesign, keepName?: string): Promise<void> => {
    if (designs.length >= MAX_CUSTOM_DESIGNS) { useOperator.getState().setNotice(`There can be up to ${MAX_CUSTOM_DESIGNS} countdown designs.`); return }
    const d = from ? copyDesign(from, keepName ?? (from.id.startsWith('starter-') ? from.name : `${from.name} copy`)) : newDesign(`Countdown ${designs.length + 1}`)
    await saveSetting('countdownDesigns', [...designs, d]); setTarget(d.id); setSelId(null)
  }
  const deleteDesign = async (): Promise<void> => {
    if (!work || !(await confirmAsk(`Delete the countdown design “${work.name}”?${inUse ? ' The countdown goes back to the plain one.' : ''}`))) return
    if (inUse) await saveCountdownChange({ design: null })
    const rest = designs.filter((d) => d.id !== work.id)
    await saveSetting('countdownDesigns', rest); setTarget(rest[0]?.id ?? null); setSelId(null)
  }
  // Round 61: sharing designs as files (with their background picture or video inside).
  const exportDesign = async (): Promise<void> => {
    if (!work) return
    try {
      const r = await window.api.countdownFile.export(work)
      if (r) useOperator.getState().setNotice(`Saved “${work.name}” to ${r.location}${r.note ? ` ${r.note}` : ''}`)
    } catch (e) { useOperator.getState().setNotice((e as Error).message) }
  }
  // Round 63: export several designs in one file; pick them with the boxes next to their names.
  const [picking, setPicking] = useState<string[] | null>(null)
  const exportPicked = async (): Promise<void> => {
    const chosen = designs.filter((d) => picking?.includes(d.id))
    if (!chosen.length) return
    try {
      const r = chosen.length === 1 ? await window.api.countdownFile.export(chosen[0]) : await window.api.countdownFile.exportPack(chosen)
      if (r) { useOperator.getState().setNotice(`Saved ${chosen.length === 1 ? `“${chosen[0].name}”` : `${chosen.length} designs`} to ${r.location}${r.note ? ` ${r.note}` : ''}`); setPicking(null) }
    } catch (e) { useOperator.getState().setNotice((e as Error).message) }
  }
  const importDesign = async (): Promise<void> => {
    try {
      const all = await window.api.countdownFile.import()
      if (!all || !all.length) return
      let list = [...(useOperator.getState().settings.countdownDesigns ?? [])]
      let mine = [...(useOperator.getState().settings.motionDesigns ?? [])]
      const room = MAX_CUSTOM_DESIGNS - list.length
      if (room <= 0) { useOperator.getState().setNotice(`There can be up to ${MAX_CUSTOM_DESIGNS} countdown designs. Delete one first.`); return }
      const take = all.slice(0, room)
      const notes: string[] = []
      const look = (m: (typeof mine)[number]): string => JSON.stringify({ ...m, id: '', name: '' })
      for (const r of take) {
        const md = r.motionDesign
        if (md) {
          // Round 62: the design's own motion background comes with it (one already here with the same look is reused).
          const existing = mine.find((m) => look(m) === look(md))
          if (existing) r.design.background.motion = existing.id
          else mine = [...mine, md]
        }
        list = [...list, r.design]
        notes.push(...r.notes.map((n) => (take.length > 1 ? `“${r.design.name}”: ${n}` : n)))
      }
      if (mine.length !== (useOperator.getState().settings.motionDesigns ?? []).length) await saveSetting('motionDesigns', mine)
      await saveSetting('countdownDesigns', list); setTarget(take[take.length - 1].design.id); setSelId(null)
      const head = take.length === 1 ? `Imported “${take[0].design.name}”.` : `Imported ${take.length} designs.`
      const left = all.length > take.length ? ` ${all.length - take.length} did not fit (up to ${MAX_CUSTOM_DESIGNS} designs).` : ''
      useOperator.getState().setNotice([head + left, ...notes].join(' '))
    } catch (e) { useOperator.getState().setNotice((e as Error).message) }
  }
  const use = (): void => { if (work) void saveCountdownChange({ design: `${CUSTOM_PREFIX}${work.id}` }) }

  // Dragging and resizing on the canvas, with guides that snap to the middle of the screen.
  const start = (e: React.PointerEvent, x: CdElement, mode: Drag['mode']): void => {
    e.stopPropagation(); setSelId(x.id)
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    drag.current = { id: x.id, mode, sx: e.clientX, sy: e.clientY, box: { x: x.x, y: x.y, w: x.w, h: x.h }, rotation: x.rotation || 0 }
  }
  const move = (e: React.PointerEvent): void => {
    const d = drag.current, r = area.current?.getBoundingClientRect()
    if (!d || !r) return
    const dx = ((e.clientX - d.sx) / r.width) * 100, dy = ((e.clientY - d.sy) / r.height) * 100
    let b = d.mode === 'move' ? { ...d.box, x: d.box.x + dx, y: d.box.y + dy }
      : resizeBox(d.box, d.mode, dx, dy, { aspect: W / H, rotation: d.rotation, keepRatio: e.shiftKey, fromCenter: e.altKey, minW: 1, minH: 1, inside: true }).box
    let v = false, h = false
    if (d.mode === 'move' && !e.altKey) {
      if (Math.abs(b.x + b.w / 2 - 50) < 1.2) { b = { ...b, x: 50 - b.w / 2 }; v = true }
      if (Math.abs(b.y + b.h / 2 - 50) < 1.2) { b = { ...b, y: 50 - b.h / 2 }; h = true }
    }
    setGuides({ v, h })
    patchEl(d.id, clampElementBox(b), false)
  }
  const end = (): void => {
    const d = drag.current
    drag.current = null; setGuides({ v: false, h: false })
    if (d && work) persist(work)
  }
  const onKey = (e: React.KeyboardEvent): void => {
    if (!el || (e.target as HTMLElement).closest('input, textarea, select')) return
    const d = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, number[]>)[e.key]
    if (d) {
      e.preventDefault()
      const st = e.shiftKey ? 5 : 0.5
      patchEl(el.id, clampElementBox(e.altKey ? { ...el, w: el.w + d[0] * st, h: el.h + d[1] * st } : { ...el, x: el.x + d[0] * st, y: el.y + d[1] * st }))
    }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); removeEl(el.id) }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') { e.preventDefault(); dupEl(el.id) }
  }

  const ms = atZero ? 0 : playing ? Math.max(0, playing.from - (now - playing.at)) : previewSec * 1000
  const ended = atZero || (playing !== null && ms <= 0)
  const fraction = Math.max(0, Math.min(1, ms / Math.max(1000, previewSec * 1000)))
  const builtinClock = { lengthSec: previewSec, secLeft: ms / 1000, elapsedSec: atZero ? previewSec + 1 : previewSec - ms / 1000, running: playing !== null && ms > 0 }
  const picked = work?.background.assetId != null ? library.find((a) => a.id === work.background.assetId) : undefined
  const close = (): void => setDialog('editCountdown')

  return (
    <EditorShell title="Countdown designer" icon={<Wand2 size={17} />} onClose={close} responsive
      subtitle={work ? <>Designing <b className="text-ink">{work.name}</b> · changes are saved as you make them</> : undefined}
      footer={<>
        <span className="text-xs text-muted" role="status">{work ? (inUse ? <><Check size={13} className="mr-1 inline text-ok" aria-hidden />The countdown uses “{work.name}”.</> : `“${work.name}” is not the countdown's design yet.`) : 'No design yet.'}</span>
        <button className={`${ed.btn} ml-auto`} onClick={close}>Back to the countdown</button>
        <button className={ed.primary} disabled={!work || inUse} onClick={use} data-use-design><Hourglass size={14} /> {inUse ? 'In use' : 'Use for the countdown'}</button>
      </>}>
      {/* left: designs and layers */}
      <aside aria-label="Designs and layers" className="flex w-full shrink-0 flex-col overflow-auto border-b border-line bg-panel lg:w-[clamp(230px,21%,270px)] lg:border-b-0 lg:border-r">
        <Section title="My designs" right={<button className={ed.btn} onClick={() => void newOne()} disabled={designs.length >= MAX_CUSTOM_DESIGNS}><Plus size={13} /> New</button>}>
          <ul aria-label="Countdown designs" className="flex flex-col gap-1">
            {designs.map((d) => (
              <li key={d.id} className="flex items-center gap-1.5">{picking && <input type="checkbox" aria-label={`Export “${d.name}”`} checked={picking.includes(d.id)} data-pick-design={d.name}
                onChange={(e) => setPicking((p) => (e.target.checked ? [...(p ?? []), d.id] : (p ?? []).filter((x) => x !== d.id)))} />}<button aria-current={d.id === work?.id} onClick={() => { setTarget(d.id); setSelId(null) }}
                className={`flex w-full items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-sm ${d.id === work?.id ? 'border-preview bg-preview/10 text-ink' : 'border-line bg-raised text-muted hover:text-ink'}`}>
                <span className="min-w-0 flex-1 truncate">{d.name}</span>{currentDesign === `${CUSTOM_PREFIX}${d.id}` && <span className="rounded-sm bg-ok/15 px-1.5 text-[10px] font-semibold uppercase text-ok">In use</span>}
              </button></li>
            ))}
          </ul>
          {work && <div className="flex gap-1.5"><button className={ed.btn} onClick={() => void newOne(work)}><Copy size={13} /> Duplicate</button><button className={`${ed.btn} hover:border-live`} onClick={() => void deleteDesign()}><Trash2 size={13} /> Delete</button></div>}
          {picking ? (
            <div className="flex flex-wrap gap-1.5" data-picking>
              <button className={ed.btn} onClick={() => void exportPicked()} disabled={!picking.length} data-export-picked><Upload size={13} /> Export {picking.length || ''} {picking.length === 1 ? 'design' : 'designs'}</button>
              <button className={ed.btn} onClick={() => setPicking(picking.length === designs.length ? [] : designs.map((d) => d.id))}>{picking.length === designs.length ? 'None' : 'All'}</button>
              <button className={ed.btn} onClick={() => setPicking(null)}>Cancel</button>
            </div>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {work && <button className={ed.btn} onClick={() => void exportDesign()} title="Save this design as a file to share with another LeurCast" data-export-design><Upload size={13} /> Export</button>}
              {designs.length > 1 && <button className={ed.btn} onClick={() => setPicking(work ? [work.id] : [])} title="Save several designs in one file" data-export-several><Upload size={13} /> Several…</button>}
              <button className={ed.btn} onClick={() => void importDesign()} disabled={designs.length >= MAX_CUSTOM_DESIGNS} title="Add designs from a file another LeurCast saved" data-import-design><Download size={13} /> Import…</button>
            </div>
          )}
        </Section>
        <Section title="Start from">
          <div className="grid grid-cols-2 gap-1.5">
            {STARTER_DESIGNS.map((s) => (
              <button key={s.id} onClick={() => void newOne(s)} title={`New design from “${s.name}”`} className="flex flex-col gap-1 rounded-lg border border-line bg-raised p-1 text-left text-[11px] text-muted hover:border-muted hover:text-ink">
                <Stage w={W} h={H} className="rounded-md"><CustomCountdownView design={s} ms={299000} ended={false} clock={null} fraction={0.7} w={W} h={H} animate={false} /></Stage>
                <span className="truncate px-0.5">{s.name}</span>
              </button>
            ))}
          </div>
        </Section>
        <Section title="Start from a built-in design">
          <p className="text-[11px] text-muted">Keep its animation and change its colours and words, add your own text boxes, or hide its digits and use a timer box of your own.</p>
          <div className="flex flex-col gap-1.5" data-builtin-starters>
            {DESIGN_GROUPS.map((g) => (
              <div key={g.id} className="flex flex-col gap-1">
                <span className="text-[10px] font-semibold uppercase tracking-wide text-muted">{g.label}</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {COUNTDOWN_DESIGNS.filter((d) => d.group === g.id).map((d) => (
                    <button key={d.id} onClick={() => void fromBuiltin(d.id)} title={`New design from the built-in “${d.name}”`} aria-label={`New design from the built-in ${d.name}`} className="flex flex-col gap-0.5 rounded-lg border border-line bg-raised p-1 text-left text-[10px] text-muted hover:border-muted hover:text-ink">
                      <img src={designThumbUrl(d.id)} alt="" loading="lazy" className="aspect-video w-full rounded bg-black object-cover" />
                      <span className="truncate px-0.5">{d.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Section>
        {work && (
          <Section title="Layers" right={<span className="text-[11px] text-muted">{work.elements.length}/{MAX_ELEMENTS}</span>}>
            <div className="grid grid-cols-4 gap-1" role="toolbar" aria-label="Add a box">
              {(['text', 'timer', 'shape', 'progress'] as const).map((k) => { const I = KIND_ICON[k]; return <button key={k} className="flex flex-col items-center gap-0.5 rounded-lg border border-line bg-raised py-1.5 text-[10px] text-muted hover:border-preview hover:text-ink" onClick={() => addEl(k)} aria-label={`Add ${KIND_LABEL[k].toLowerCase()}`}><I size={15} aria-hidden />{KIND_LABEL[k]}</button> })}
            </div>
            <ul aria-label="Layers, top first" className="flex flex-col gap-1">
              {[...work.elements].reverse().map((e) => {
                const I = KIND_ICON[e.kind]
                return (
                  <li key={e.id} className={`flex items-center gap-1 rounded-lg border px-1.5 py-1 ${e.id === selId ? 'border-preview bg-preview/10' : 'border-line bg-raised'}`}>
                    <button className="flex min-w-0 flex-1 items-center gap-2 text-left text-xs text-ink" onClick={() => setSelId(e.id)} aria-label={`Select ${e.name}`}>
                      <I size={13} aria-hidden className="shrink-0 text-preview" /><span className={`truncate ${e.hidden ? 'text-muted line-through' : ''}`}>{e.name}</span>{cdWindowLabel(e) && <span className="ml-auto shrink-0 rounded-sm bg-preview/15 px-1 text-[9px] text-preview" title="Shown only for part of the countdown">{cdWindowLabel(e)}</span>}
                    </button>
                    <button className="rounded-sm p-1 text-muted hover:text-ink" aria-label={e.hidden ? `Show ${e.name}` : `Hide ${e.name}`} onClick={() => patchEl(e.id, { hidden: !e.hidden })}>{e.hidden ? <EyeOff size={13} /> : <Eye size={13} />}</button>
                  </li>
                )
              })}
            </ul>
            {work.elements.length === 0 && <p className="text-xs text-muted">Add a timer and some words to start.</p>}
          </Section>
        )}
      </aside>

      {/* centre: the canvas */}
      <main className="flex min-w-0 flex-1 flex-col gap-3 overflow-auto p-4" onKeyDown={onKey}>
        {!work ? (
          <div className="m-auto flex max-w-sm flex-col items-center gap-3 text-center text-sm text-muted">
            <Wand2 size={28} className="text-preview" aria-hidden />
            <p>Make your own countdown screen from words, the timer, shapes and a progress bar.</p>
            <button className={ed.primary} onClick={() => void newOne(STARTER_DESIGNS[0])}><Plus size={14} /> New design</button>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2" role="toolbar" aria-label="Preview">
              <span className={ed.section}>Preview</span>
              <div className="flex items-center gap-1 rounded-lg border border-line bg-panel p-1">
                <button className={`rounded-md px-2.5 py-1 text-xs ${!atZero && !playing ? 'bg-preview font-semibold text-onaccent' : 'text-muted hover:text-ink'}`} onClick={() => { setAtZero(false); setPlaying(null) }}>Counting</button>
                <button className={`rounded-md px-2.5 py-1 text-xs ${playing ? 'bg-preview font-semibold text-onaccent' : 'text-muted hover:text-ink'}`} onClick={() => { setAtZero(false); setPlaying(playing ? null : { from: previewSec * 1000, at: Date.now() }) }} aria-label={playing ? 'Stop the preview' : 'Play the preview'}>{playing ? <Pause size={13} /> : <Play size={13} />}</button>
                <button className={`rounded-md px-2.5 py-1 text-xs ${atZero ? 'bg-preview font-semibold text-onaccent' : 'text-muted hover:text-ink'}`} onClick={() => { setPlaying(null); setAtZero(true) }}>At zero</button>
              </div>
              <label className="flex items-center gap-1.5 text-xs text-muted">from
                <input type="number" aria-label="Preview minutes" min={0} max={99} value={Math.floor(previewSec / 60)} onChange={(e) => setPreviewSec(Math.max(1, Math.min(99, Number(e.target.value)) * 60 + (previewSec % 60)))} className={`${ed.field} w-16 text-center`} />:
                <input type="number" aria-label="Preview seconds" min={0} max={59} value={previewSec % 60} onChange={(e) => setPreviewSec(Math.max(1, Math.floor(previewSec / 60) * 60 + Math.min(59, Math.max(0, Number(e.target.value)))))} className={`${ed.field} w-16 text-center`} />
              </label>
              <button className={ed.btn} onClick={() => { setAtZero(false); setPlaying({ from: 12_000, at: Date.now() }) }} title="Play the last twelve seconds, to see the alert and the end" aria-label="Play the last seconds"><AlarmClock size={13} /> Last seconds</button>
              <button className={ed.btn} onClick={() => setReplay((n) => n + 1)} title="Draw the preview again to watch the entrances" aria-label="Replay the entrances" data-replay><RotateCcw size={13} /> Replay</button>
              <button className={`${ed.primary} ml-auto`} onClick={() => addEl('text')} aria-label="Add a text box" data-add-text><Type size={13} /> Add text box</button>
              <span className="text-xs text-muted">{W}×{H}</span>
            </div>
            <div className="fit-room"><div style={{ '--fit': W / H, '--fit-pad': '26px' } as CSSProperties} className="fit-box rounded-xl border border-line bg-[repeating-conic-gradient(#1b2230_0%_25%,#121822_0%_50%)] bg-[length:22px_22px] p-3">
              <div ref={area} aria-label="Countdown design canvas" tabIndex={0} className="relative select-none rounded-lg shadow-pop outline-none" onPointerDown={() => setSelId(null)}>
                <div className="overflow-hidden rounded-lg"><Stage w={W} h={H}><CustomCountdownView key={replay} design={work} ms={ms} ended={ended} clock={null} fraction={fraction} w={W} h={H} still selected={selId} builtinClock={builtinClock} entrances={replay > 0} /></Stage></div>
                {guides.v && <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-[#ff4fd8]" />}
                {guides.h && <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-[#ff4fd8]" />}
                {work.elements.map((x) => {
                  const sel = x.id === selId
                  return (
                    <div key={x.id} role="button" tabIndex={-1} aria-label={`${x.name} box`} aria-pressed={sel} data-cd-box={x.kind}
                      onPointerDown={(e) => start(e, x, 'move')} onPointerMove={move} onPointerUp={end} onPointerCancel={end}
                      style={{ position: 'absolute', left: `${x.x}%`, top: `${x.y}%`, width: `${x.w}%`, height: `${x.h}%`, cursor: 'move', touchAction: 'none',
                        outline: sel ? '2px solid #3aa6ff' : '1px dashed rgba(255,255,255,0.22)', outlineOffset: sel ? 1 : 0, zIndex: sel ? 5 : undefined, transform: x.rotation ? `rotate(${x.rotation}deg)` : undefined }}>
                      {sel && <span className="pointer-events-none absolute -top-5 left-0 whitespace-nowrap rounded-sm bg-[#3aa6ff] px-1.5 py-0.5 text-[10px] font-semibold text-black">{x.name} · {Math.round(x.x)}, {Math.round(x.y)}</span>}
                      {sel && <ResizeHandles rotation={x.rotation || 0} onStart={(e, hd) => start(e, x, hd)} onMove={move} onEnd={end} />}
                    </div>
                  )
                })}
              </div>
            </div></div>
            <p className="text-xs text-muted">Drag a box to move it (it snaps to the middle; hold Alt not to snap) and any of its eight handles to resize it (Shift keeps the proportions, Alt resizes around the middle). With a box picked: arrow keys nudge it (Shift for 5%, Alt to resize), Delete removes it, Ctrl+D copies it. In a timer box, write <code className="text-ink">{'{time}'}</code> where the time goes, e.g. “Starting in {'{time}'}”.</p>
          </>
        )}
      </main>

      {/* right: properties */}
      {work && (
        <aside aria-label="Properties" className="flex w-full shrink-0 flex-col overflow-auto border-t border-line bg-panel lg:w-[clamp(256px,23%,320px)] lg:border-l lg:border-t-0">
          {el ? <ElementInspector key={el.id} el={el} patch={(p) => patchEl(el.id, p)} remove={() => removeEl(el.id)} dup={() => dupEl(el.id)} up={() => moveLayer(el.id, 1)} down={() => moveLayer(el.id, -1)} /> : (
            <>
              <Section title="Design">
                <label className={ed.label}>Name<NameField key={work.id} name={work.name} onSave={(v) => update({ name: v })} /></label>
                <label className={ed.label}>At zero the timer shows<input className={ed.field} value={work.endText} maxLength={100} onChange={(e) => update({ endText: e.target.value })} aria-label="Words at zero" /></label>
                <p className="text-[11px] text-muted">When the countdown is set to keep counting past zero (overtime), the timer shows the time over instead.</p>
              </Section>
              <Section title="Background">
                <div role="radiogroup" aria-label="Background type" className="grid grid-cols-3 gap-1 rounded-xl bg-base p-1">
                  {([['builtin', 'Built-in design'], ['color', 'Colour'], ['gradient', 'Gradient'], ['image', 'Picture'], ['motion', 'Motion'], ['none', 'None']] as const).map(([k, l]) => (
                    <button key={k} role="radio" aria-checked={work.background.kind === k} className={`rounded-lg px-1 py-1.5 text-[11px] ${work.background.kind === k ? 'bg-preview font-semibold text-onaccent' : 'text-muted hover:text-ink'}`}
                      onClick={() => {
                        if (k === 'image') openPicker({ title: 'Choose a background', types: ['image', 'video'], onPick: (a) => setBg({ kind: 'image', assetId: a.id, assetKind: a.type === 'video' ? 'video' : 'image' }) })
                        else if (k === 'motion') setMotionOpen(true)
                        else if (k === 'builtin') setBg({ kind: 'builtin', builtin: work.background.builtin ?? COUNTDOWN_DESIGNS[0].id })
                        else setBg({ kind: k })
                      }}>{l}</button>
                  ))}
                </div>
                {(work.background.kind === 'color' || work.background.kind === 'gradient') && <ColorInput label={work.background.kind === 'gradient' ? 'First colour' : 'Colour'} value={work.background.color} onChange={(v) => setBg({ color: v })} />}
                {work.background.kind === 'gradient' && <><ColorInput label="Second colour" value={work.background.color2} onChange={(v) => setBg({ color2: v })} /><Slider label="Direction" value={work.background.angle} min={0} max={360} step={15} unit="°" onChange={(v) => setBg({ angle: v })} /></>}
                {work.background.kind === 'image' && <div className="flex items-center gap-2 text-xs text-muted"><span className="min-w-0 flex-1 truncate text-ink">{picked?.name ?? 'Picture or video'}</span><button className={ed.btn} onClick={() => openPicker({ title: 'Choose a background', types: ['image', 'video'], onPick: (a) => setBg({ kind: 'image', assetId: a.id, assetKind: a.type === 'video' ? 'video' : 'image' }) })}>Change…</button></div>}
                {work.background.kind === 'motion' && work.background.motion && <div className="flex items-center gap-2"><MotionThumb id={work.background.motion} animate className="aspect-video w-20 rounded-md" /><button className={ed.btn} onClick={() => setMotionOpen(true)}>Change…</button></div>}
                {(work.background.kind === 'image' || work.background.kind === 'motion' || work.background.kind === 'builtin') && <Slider label="Darken" value={work.background.dim} min={0} max={80} step={5} unit="%" onChange={(v) => setBg({ dim: v })} />}
                {work.background.kind === 'builtin' && <BuiltinBackground bg={work.background} set={setBg} />}
                {work.background.kind === 'none' && <p className="text-[11px] text-muted">See-through: black on a projector, or over the camera in OBS and vMix.</p>}
              </Section>
              <p className="px-4 py-3 text-xs text-muted">Pick a box on the canvas or in Layers to change its words, font, size, colour, style, alignment and position.</p>
            </>
          )}
        </aside>
      )}
      {motionOpen && work && <MotionLoopDialog current={work.background.motion} dim={work.background.dim || 20} onClose={() => setMotionOpen(false)} onPick={(id, dim) => { setBg({ kind: 'motion', motion: id, dim }); setMotionOpen(false) }} />}
    </EditorShell>
  )
}

/** Everything about one box. */
function ElementInspector({ el, patch, remove, dup, up, down }: { el: CdElement; patch: (p: Partial<CdElement>) => void; remove: () => void; dup: () => void; up: () => void; down: () => void }) {
  const words = el.kind === 'text' || el.kind === 'timer'
  return (
    <>
      <Section title={KIND_LABEL[el.kind]} right={<div className="flex gap-1">
        <button className="rounded-md p-1.5 text-muted hover:bg-raised hover:text-ink" aria-label="Bring forward" title="Bring forward" onClick={up}><ArrowUp size={14} /></button>
        <button className="rounded-md p-1.5 text-muted hover:bg-raised hover:text-ink" aria-label="Send backward" title="Send backward" onClick={down}><ArrowDown size={14} /></button>
        <button className="rounded-md p-1.5 text-muted hover:bg-raised hover:text-ink" aria-label="Duplicate box" title="Duplicate (Ctrl+D)" onClick={dup}><Copy size={14} /></button>
        <button className="rounded-md p-1.5 text-muted hover:bg-raised hover:text-live" aria-label="Delete box" title="Delete" onClick={remove}><Trash2 size={14} /></button>
      </div>}>
        <label className={ed.label}>Layer name<input className={ed.field} value={el.name} maxLength={60} onChange={(e) => patch({ name: e.target.value || KIND_LABEL[el.kind] })} aria-label="Layer name" /></label>
        {el.kind === 'text' && <label className={ed.label}>Words<textarea className={`${ed.field} resize-y`} rows={3} maxLength={400} value={el.text} onChange={(e) => patch({ text: e.target.value })} aria-label="Words" /></label>}
        {el.kind === 'timer' && (
          <>
            <label className={ed.label}>Time format
              <select className={ed.field} value={el.format} onChange={(e) => patch({ format: e.target.value as CdElement['format'] })} aria-label="Time format">
                {CD_TIMER_FORMATS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
              </select>
            </label>
            <label className={ed.label}>Words around the time (optional)<input className={ed.field} maxLength={400} value={el.text} placeholder="Starting in {time}" onChange={(e) => patch({ text: e.target.value })} aria-label="Words around the time" /></label>
          </>
        )}
        <label className={ed.label}>Show
          <select className={ed.field} value={el.when ?? 'always'} onChange={(e) => patch({ when: e.target.value as CdElement['when'] })} aria-label="When to show">
            <option value="always">Always</option><option value="running">Only while counting</option><option value="ended">Only at zero</option>
          </select>
        </label>
        {el.when !== 'ended' && <TimeWindow el={el} patch={patch} />}
      </Section>
      {words && (
        <Section title="Text">
          <div className={ed.label}>Font<FontPicker value={el.fontFamily} onChange={(f) => patch({ fontFamily: f })} /></div>
          <Slider label="Size" value={el.size} min={1} max={60} step={0.5} unit="%" onChange={(v) => patch({ size: v })} />
          <ColorInput label="Colour" value={el.color} onChange={(v) => patch({ color: v })} />
          <div className="flex flex-wrap gap-1" role="group" aria-label="Style">
            <Toggle on={el.bold} label="Bold" onClick={() => patch({ bold: !el.bold })}><Bold size={14} /></Toggle>
            <Toggle on={el.italic} label="Italic" onClick={() => patch({ italic: !el.italic })}><Italic size={14} /></Toggle>
            <Toggle on={el.underline} label="Underline" onClick={() => patch({ underline: !el.underline })}><Underline size={14} /></Toggle>
            <Toggle on={el.uppercase} label="Capitals" onClick={() => patch({ uppercase: !el.uppercase })}><CaseUpper size={14} /></Toggle>
            <span className="mx-1 w-px bg-line" />
            <Toggle on={el.align === 'left'} label="Align left" onClick={() => patch({ align: 'left' })}><AlignLeft size={14} /></Toggle>
            <Toggle on={el.align === 'center'} label="Align centre" onClick={() => patch({ align: 'center' })}><AlignCenter size={14} /></Toggle>
            <Toggle on={el.align === 'right'} label="Align right" onClick={() => patch({ align: 'right' })}><AlignRight size={14} /></Toggle>
          </div>
          <div className="flex gap-1" role="group" aria-label="Vertical position in the box">
            {(['top', 'middle', 'bottom'] as const).map((v) => <button key={v} aria-pressed={el.vAlign === v} onClick={() => patch({ vAlign: v })} className={`flex-1 rounded-lg border px-2 py-1 text-[11px] ${el.vAlign === v ? 'border-preview bg-preview/15 text-ink' : 'border-line bg-raised text-muted hover:text-ink'}`}>{v === 'top' ? 'Top' : v === 'middle' ? 'Middle' : 'Bottom'}</button>)}
          </div>
          <Slider label="Letter spacing" value={el.letterSpacing} min={-10} max={100} step={1} onChange={(v) => patch({ letterSpacing: v })} />
          <Slider label="Line height" value={el.lineHeight} min={70} max={250} step={5} unit="%" onChange={(v) => patch({ lineHeight: v })} />
          <label className="flex items-center gap-2 text-xs text-muted"><input type="checkbox" checked={el.shadow} onChange={(e) => patch({ shadow: e.target.checked })} /> Soft shadow</label>
          <Slider label="Outline" value={el.outline} min={0} max={30} step={1} onChange={(v) => patch({ outline: v })} />
          {el.outline > 0 && <ColorInput label="Outline colour" value={el.outlineColor} onChange={(v) => patch({ outlineColor: v })} />}
        </Section>
      )}
      {el.kind === 'progress' && (
        <Section title="Progress">
          <div className="flex gap-1" role="radiogroup" aria-label="Progress style">
            {([['bar', 'Bar', RectangleHorizontal], ['ring', 'Ring', Circle]] as const).map(([k, l, I]) => <button key={k} role="radio" aria-checked={el.style === k} onClick={() => patch({ style: k })} className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg border py-1.5 text-xs ${el.style === k ? 'border-preview bg-preview/15 text-ink' : 'border-line bg-raised text-muted'}`}><I size={14} aria-hidden />{l}</button>)}
          </div>
          <ColorInput label="Colour" value={el.color} onChange={(v) => patch({ color: v })} />
          <ColorInput label="Track colour" value={el.trackColor} onChange={(v) => patch({ trackColor: v })} />
          {el.style === 'ring' ? <Slider label="Thickness" value={el.border || 8} min={1} max={20} step={1} onChange={(v) => patch({ border: v })} /> : <Slider label="Rounded ends" value={el.radius} min={0} max={50} step={5} unit="%" onChange={(v) => patch({ radius: v })} />}
          <p className="text-[11px] text-muted">It empties as the time runs out.</p>
        </Section>
      )}
      {el.kind !== 'progress' && (
        <Section title={el.kind === 'shape' ? 'Shape' : 'Box'}>
          {el.kind === 'shape' && <div className="flex gap-1" role="radiogroup" aria-label="Shape">
            {([['rect', 'Rectangle'], ['ellipse', 'Circle / oval']] as const).map(([k, l]) => <button key={k} role="radio" aria-checked={el.style === k} onClick={() => patch({ style: k })} className={`flex-1 rounded-lg border py-1.5 text-xs ${el.style === k ? 'border-preview bg-preview/15 text-ink' : 'border-line bg-raised text-muted'}`}>{l}</button>)}
          </div>}
          <label className="flex items-center gap-2 text-xs text-muted"><input type="checkbox" checked={el.fill !== null} onChange={(e) => patch({ fill: e.target.checked ? '#000000' : null })} /> Fill{el.kind !== 'shape' && ' behind the words'}</label>
          {el.fill !== null && <><ColorInput label="Fill colour" value={el.fill} onChange={(v) => patch({ fill: v })} /><Slider label="Fill opacity" value={el.fillOpacity} min={0} max={100} step={5} unit="%" onChange={(v) => patch({ fillOpacity: v })} /></>}
          {el.style !== 'ellipse' && <Slider label="Rounded corners" value={el.radius} min={0} max={50} step={1} unit="%" onChange={(v) => patch({ radius: v })} />}
          <Slider label="Border" value={el.border} min={0} max={20} step={1} onChange={(v) => patch({ border: v })} />
          {el.border > 0 && <ColorInput label="Border colour" value={el.borderColor} onChange={(v) => patch({ borderColor: v })} />}
          {el.kind === 'shape' && <label className="flex items-center gap-2 text-xs text-muted"><input type="checkbox" checked={el.shadow} onChange={(e) => patch({ shadow: e.target.checked })} /> Drop shadow</label>}
        </Section>
      )}
      <Section title="Animation">
        <label className={ed.label}>Comes in
          <select className={ed.field} value={el.enter ?? 'none'} onChange={(e) => patch({ enter: e.target.value as CdElement['enter'] })} aria-label="Entrance">
            {CD_ENTERS.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
        </label>
        {el.enter && el.enter !== 'none' && <>
          <Slider label="Starts after" value={el.enterDelay ?? 0} min={0} max={10} step={0.1} unit=" s" onChange={(v) => patch({ enterDelay: v })} />
          <Slider label="Takes" value={el.enterDuration ?? 0.8} min={0.2} max={4} step={0.1} unit=" s" onChange={(v) => patch({ enterDuration: v })} />
        </>}
        <label className={ed.label}>While shown
          <select className={ed.field} value={el.anim ?? 'none'} onChange={(e) => patch({ anim: e.target.value as CdElement['anim'] })} aria-label="Animation while shown">
            {CD_ANIMS.map((x) => <option key={x.id} value={x.id} title={x.hint}>{x.name}</option>)}
          </select>
        </label>
        {el.anim && el.anim !== 'none' && <p className="text-[11px] text-muted">{CD_ANIMS.find((x) => x.id === el.anim)?.hint}</p>}
        {el.kind === 'timer' && <>
          <label className="flex items-center gap-2 text-xs text-muted"><input type="checkbox" checked={!!el.alert} onChange={(e) => patch({ alert: e.target.checked })} aria-label="Last ten seconds alert" /> In the last ten seconds, change colour and beat</label>
          {el.alert && <ColorInput label="Alert colour" value={el.alertColor ?? '#ff4d4f'} onChange={(v) => patch({ alertColor: v })} />}
        </>}
        <p className="text-[11px] text-muted"><Sparkles size={11} className="mr-1 inline" aria-hidden />Entrances play when the countdown comes on screen. Here they play when you press Replay above the preview, so a box stays in view while you edit it.</p>
      </Section>
      <Section title="Position and size">
        <div className="grid grid-cols-4 gap-2">
          <NumberField label="Left" value={el.x} min={0} max={100 - el.w} onChange={(v) => patch({ x: v })} />
          <NumberField label="Top" value={el.y} min={0} max={100 - el.h} onChange={(v) => patch({ y: v })} />
          <NumberField label="Wide" value={el.w} min={1} max={100 - el.x} onChange={(v) => patch({ w: v })} />
          <NumberField label="High" value={el.h} min={1} max={100 - el.y} onChange={(v) => patch({ h: v })} />
        </div>
        <div className="grid grid-cols-6 gap-1" role="group" aria-label="Line up on the screen">
          {([['left', 'Left edge', AlignLeft], ['hcenter', 'Centre across', AlignHorizontalJustifyCenter], ['right', 'Right edge', AlignRight], ['top', 'Top edge', ArrowUp], ['vcenter', 'Centre down', AlignVerticalJustifyCenter], ['bottom', 'Bottom edge', ArrowDown]] as const).map(([k, l, I]) => (
            <button key={k} title={l} aria-label={`Line up: ${l}`} onClick={() => patch(alignOnScreen(el, k))} className="grid h-8 place-items-center rounded-lg border border-line bg-raised text-muted hover:border-preview hover:text-ink"><I size={14} /></button>
          ))}
        </div>
        <Slider label="Rotation" value={el.rotation} min={-180} max={180} step={1} unit="°" exact reset={0} snap={{ to: ROTATION_SNAPS, within: 3 }} onChange={(v) => patch({ rotation: v })} />
        <Slider label="Opacity" value={el.opacity} min={0} max={100} step={5} unit="%" onChange={(v) => patch({ opacity: v })} />
      </Section>
    </>
  )
}

/** Round 60: a built-in animated design under your own boxes: which one, its colours and words, and whether its digits show. */
function BuiltinBackground({ bg, set }: { bg: CdBackground; set: (p: Partial<CdBackground>) => void }) {
  const d = countdownDesign(bg.builtin)
  const look: DesignLook = bg.look ?? {}
  const setLook = (p: DesignLook): void => { const n = { ...look, ...p }; set({ look: n.colors || n.words || n.hue || n.bright ? n : undefined }) }
  return (
    <div className="flex flex-col gap-2" data-builtin-bg>
      <div role="radiogroup" aria-label="Built-in design" className="grid grid-cols-3 gap-1">
        {COUNTDOWN_DESIGNS.map((x) => (
          <button key={x.id} role="radio" aria-checked={x.id === bg.builtin} aria-label={x.name} title={x.name} onClick={async () => { if (x.id !== bg.builtin && countdownFeature(x.id) === 'premium' && !(await requireFeature('premium'))) return; set({ builtin: x.id, look: undefined }) }}
            className={`rounded-md border p-0.5 ${x.id === bg.builtin ? 'border-preview' : 'border-line hover:border-muted'}`}>
            <img src={designThumbUrl(x.id)} alt="" loading="lazy" className="aspect-video w-full rounded-sm bg-black object-cover" />
          </button>
        ))}
      </div>
      <label className="flex items-center gap-2 text-xs text-muted"><input type="checkbox" checked={!!bg.hideDigits} onChange={(e) => set({ hideDigits: e.target.checked })} aria-label="Hide the design's own digits" /> Hide its own digits (use a timer box instead)</label>
      {d && (
        <>
          <div className="flex items-center"><span className="text-xs text-muted">Its colours</span>
            {(look.colors || !!look.hue || !!look.bright) && <button className={`${ed.btn} ml-auto`} onClick={() => setLook({ colors: undefined, hue: undefined, bright: undefined })}><RotateCcw size={12} aria-hidden /> Original</button>}
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {d.colors.map((c, i) => (
              <ColorInput key={c} label={`Colour ${i + 1}`} value={look.colors?.[c] ?? c} onChange={(v) => {
                const colors = { ...look.colors }
                if (v.toLowerCase() === c) delete colors[c]; else colors[c] = v.toLowerCase()
                setLook({ colors: Object.keys(colors).length ? colors : undefined })
              }} />
            ))}
          </div>
          {(d.live || designHasPhoto(d) || designIsScene(d)) && <SceneHue photo={designHasPhoto(d)} drawn={designIsScene(d)} value={look.hue ?? 0} bright={look.bright ?? 100} onChange={(v) => setLook({ hue: v || undefined })} onBright={(v) => setLook({ bright: v === 100 ? undefined : v })} />}
          {d.words.length > 0 && <span className="text-xs text-muted">Its words (leave one empty to hide it)</span>}
          {d.words.map((w, i) => (
            <label key={i} className={ed.label}>{d.wordLabels?.[i] ?? w}
              <input className={ed.field} value={look.words?.[i] ?? w} maxLength={60} aria-label={`Built-in word ${d.wordLabels?.[i] ?? w}`} onChange={(e) => {
                const words = { ...look.words }
                if (e.target.value === w) delete words[i]; else words[i] = e.target.value
                setLook({ words: Object.keys(words).length ? words : undefined })
              }} />
            </label>
          ))}
        </>
      )}
    </div>
  )
}

const fmtLeft = (s: number | undefined): string => (s === undefined ? '' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`)
/** Round 61: show a box only for part of the countdown (time left between two times). */
function TimeWindow({ el, patch }: { el: CdElement; patch: (p: Partial<CdElement>) => void }) {
  const on = el.leftFrom !== undefined || el.leftTo !== undefined
  const [from, setFrom] = useState(fmtLeft(el.leftFrom))
  const [to, setTo] = useState(fmtLeft(el.leftTo))
  const [err, setErr] = useState<string | null>(null)
  const commit = (f: string, t: string): void => {
    const a = parseTimeLeft(f), b = parseTimeLeft(t)
    if (Number.isNaN(a) || Number.isNaN(b)) { setErr('Write the time left as minutes:seconds, like 2:00.'); return }
    if (a !== undefined && b !== undefined && a <= b) { setErr('“From” is the earlier moment, so it has more time left than “until”.'); return }
    setErr(null); patch({ leftFrom: a, leftTo: b })
  }
  return (
    <div className="flex flex-col gap-1.5" data-time-window>
      <label className="flex items-center gap-2 text-xs text-muted"><input type="checkbox" checked={on} aria-label="Only for part of the countdown"
        onChange={(e) => { if (e.target.checked) { setFrom('5:00'); setTo('2:00'); patch({ leftFrom: 300, leftTo: 120 }) } else { setFrom(''); setTo(''); setErr(null); patch({ leftFrom: undefined, leftTo: undefined }) } }} /> Only for part of the countdown</label>
      {on && <>
        <div className="grid grid-cols-2 gap-2">
          <label className={ed.label}>From (time left)<input className={`${ed.field} tabular-nums`} value={from} placeholder="the start" aria-label="Show from, time left" onChange={(e) => setFrom(e.target.value)} onBlur={() => commit(from, to)} /></label>
          <label className={ed.label}>Until (time left)<input className={`${ed.field} tabular-nums`} value={to} placeholder="zero" aria-label="Show until, time left" onChange={(e) => setTo(e.target.value)} onBlur={() => commit(from, to)} /></label>
        </div>
        {err ? <p className="text-[11px] text-live" role="alert">{err}</p> : <p className="text-[11px] text-muted">For example “Grab a coffee” from the start until 2:00, then “Please take your seats” from 2:00. Leave a side empty for the start or zero. Its entrance plays when it appears.</p>}
      </>}
    </div>
  )
}

/**
 * Round 64: the design's name. Typed freely and saved on leaving the field; a rename made elsewhere (the template list, another
 * window, an import) shows here at once unless the operator is typing in it.
 */
function NameField({ name, onSave }: { name: string; onSave: (v: string) => void }) {
  const [text, setText] = useState(name)
  const typing = useRef(false)
  useEffect(() => { if (!typing.current) setText(name) }, [name])
  return (
    <input className={ed.field} value={text} maxLength={60} aria-label="Design name" data-design-name
      onFocus={() => { typing.current = true }} onChange={(e) => setText(e.target.value)}
      onBlur={() => { typing.current = false; const v = text.trim(); if (v && v !== name) onSave(v); else setText(name) }} />
  )
}
