import { useCallback, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { Lock, RotateCw } from 'lucide-react'
import { liveSlideOf, placeBox } from '@shared/slideElements'
import { boundsOf, commonTurn, copyElements, cropBy, elementLabel, frameOf, handleRoom, moveMany, rotateMany, scaleMany, slanted, turnedPlace, turnHandle, TURN_R, withGroups, type Rect, type Room, type TurnSide } from '@shared/slideEdit'
import { resolveFormat } from '@shared/format'
import { InlineTextEditor } from './InlineTextEditor'
import type { PresentationFull, PresSlide, SlideElement } from '@shared/types'
import { mediaUrl, SlideFrame, Stage, ReplayContext } from '../components/OutputView'
import { useOperator } from './store'
import { ResizeHandles } from '../components/ResizeHandles'
import { HANDLES, HANDLE_DIR, resizeBox, snapValue, type Handle } from '@shared/resize'

const SNAP_PX = 6
const GUIDE = '#d946ef'
const PICK = '#3aa6ff'
/** How far handles may stick out of the slide where other buttons are close (they are 18 px wide). */
const EDGE = 7
/** The size of the small row of buttons at a picked object, in pixels. */
const BAR = { w: 206, h: 44 }
interface Guides { x: number[]; y: number[] }
/** Pull a value onto the nearest target within `within` percent; returns the snapped delta and the target hit. */
function snapAxis(points: number[], targets: number[], within: number): { delta: number; hit: number | null } {
  let best: { delta: number; hit: number } | null = null
  for (const p of points) for (const t of targets) { const d = t - p; if (Math.abs(d) <= within && (!best || Math.abs(d) < Math.abs(best.delta))) best = { delta: d, hit: t } }
  return best ?? { delta: 0, hit: null }
}

type Mode = 'move' | 'rotate' | 'marquee' | 'pan' | Handle
interface Drag {
  id: string; mode: Mode; startX: number; startY: number; from: Rect; rotation: number; going: boolean
  start: Map<string, SlideElement>; cropping?: boolean
  /** Where the turn handle was: it stays on that side until the drag ends. */
  side?: TurnSide
  /** How far out the handles of a small object were. */
  out?: readonly [number, number]
  /** A click that does not become a drag picks this. */
  click?: string[]
}

/** Round 111: degrees an object is turned (Object › Rotate), as the slide draws it with CSS rotate(). */
const turnOf = (el: SlideElement): number => el.fx?.rotate ?? 0

/**
 * Round 191: the angles objects had while the frame around them was level. A selection of objects at different angles gets its turned
 * frame back when it is picked again; since round 192 also after a restart (kept on this computer, for the last 300 selections).
 */
const TURNS_KEY = 'leurcast.levelTurns'
const levelTurns = new Map<string, Map<string, number>>((() => {
  try { return (JSON.parse(localStorage.getItem(TURNS_KEY) ?? '[]') as [string, [string, number][]][]).map(([k, v]): [string, Map<string, number>] => [k, new Map(v)]) } catch { return [] }
})())
const keepTurns = (): void => { try { localStorage.setItem(TURNS_KEY, JSON.stringify([...levelTurns].map(([k, v]) => [k, [...v]]))) } catch { /* only remembered until LeurCast closes */ } }
function groupTurn(slideId: string, els: readonly SlideElement[]): number {
  const key = `${slideId}:${els.map((e) => e.id).sort().join()}`
  const at = commonTurn(els, levelTurns.get(key))
  if (at !== null) return at
  if (levelTurns.size >= 300) levelTurns.delete(levelTurns.keys().next().value!)
  levelTurns.set(key, new Map(els.map((e) => [e.id, turnOf(e)])))
  return 0
}

type Edit = (fn: (els: SlideElement[]) => SlideElement[], key?: string | null, pick?: string[]) => void
/** Ctrl+A meant for the slide's objects: not while words are typed (there it picks the words), but in a list, on a slider or in an empty box it is. */
export function picksAll(e: KeyboardEvent): boolean {
  if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'a') return false
  const t = e.target
  if (t instanceof HTMLElement && t.isContentEditable) return false
  if (t instanceof HTMLTextAreaElement) return t.value === ''
  return !(t instanceof HTMLInputElement) || t.value === '' || ['checkbox', 'radio', 'range', 'color', 'button'].includes(t.type)
}
/** What the arrow keys and Delete do to the picked objects. True when the key was used. */
export function objectKey(e: { key: string; shiftKey: boolean; altKey: boolean; ctrlKey: boolean; metaKey: boolean }, ids: string[], onEdit: Edit): boolean {
  if (ids.length === 0) return false
  const d = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[e.key]
  if (d && !e.ctrlKey && !e.metaKey) {
    const st = e.shiftKey ? 5 : 0.5
    onEdit((els) => els.map((x) => (!ids.includes(x.id) || x.locked ? x : { ...x, ...placeBox(e.altKey ? { x: x.x, y: x.y, w: x.w + d[0] * st, h: x.h + d[1] * st } : { x: x.x + d[0] * st, y: x.y + d[1] * st, w: x.w, h: x.h }) })), `nudge:${ids.join()}`)
    return true
  }
  if (e.key === 'Delete' || e.key === 'Backspace') {
    onEdit((els) => (els.some((x) => ids.includes(x.id) && !x.locked) ? els.filter((x) => !ids.includes(x.id) || x.locked) : els), null)
    return true
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
    let copies: string[] = []
    onEdit((els) => { const c = copyElements(els.filter((x) => ids.includes(x.id)), () => crypto.randomUUID()); copies = c.map((x) => x.id); return [...els, ...c] }, null)
    onEdit((els) => els, null, copies)
    return true
  }
  return false
}

/**
 * The slide as the audience will see it, with a box over each object. Drag to move, drag any of the eight handles to resize (Shift keeps
 * the proportions, Alt resizes around the middle), the round handle below it turns. Shift-click or a drag over empty space picks several.
 * Positions snap to the slide's middle and edges and to other objects (violet guides); Ctrl leaves the snapping off.
 */
export function SlideCanvas({ pres, slide, selectedIds, readOnly, onSelect, onEdit, designer }: {
  pres: PresentationFull
  slide: PresSlide
  selectedIds: string[]
  readOnly: boolean
  onSelect: (ids: string[]) => void
  onEdit: Edit
  /** Round 179: what the slide designer adds (the small canvas in the presentation view has none of it). */
  designer?: {
    snap: boolean; grid: boolean; cropId: string | null; editing: string | null
    setEditing: (id: string | null) => void; setCrop: (id: string | null) => void
    onPicture: (el: SlideElement) => void
    onMenu: (at: { x: number; y: number }) => void
    bar: ReactNode
    playing: ReactNode
    /** Round 181: an effect played on some objects right here, with everything else standing still and the canvas ready for work. */
    effect?: { n: number; ids: string[]; on: (els: SlideElement[]) => SlideElement[] } | null
    /** Drawn over the objects: the way a motion path goes. */
    over?: ReactNode
    onDropAt?: (e: React.DragEvent, at: { x: number; y: number }, on: SlideElement | null) => void
  }
}) {
  const { outputWidth: w, outputHeight: h } = useOperator((s) => s.settings)
  const aspect = w / h
  const area = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)
  // While something is dragged only the canvas moves; the slide itself changes once, when it is let go: one step to undo, one save.
  const [draft, setDraft] = useState<SlideElement[] | null>(null)
  const draftRef = useRef<SlideElement[] | null>(null)
  const show = (d: SlideElement[] | null) => { draftRef.current = d; setDraft(d) }
  const [guides, setGuides] = useState<Guides | null>(null)
  const [marquee, setMarquee] = useState<Rect | null>(null)
  const [tag, setTag] = useState('')
  const [ownEditing, setOwnEditing] = useState<string | null>(null)
  const editing = designer ? designer.editing : ownEditing
  const setEditing = designer?.setEditing ?? setOwnEditing
  const [scale, setScale] = useState(0.3)
  const [room, setRoom] = useState<Room>({ l: 0, t: 0, r: 0, b: 0 })
  useLayoutEffect(() => {
    const a = area.current
    if (!a) return
    // In the designer the empty space around the slide can be used too; a zoomed slide scrolls, to the right and down as far as needed.
    const around = a.closest<HTMLElement>('[data-canvas-area]')
    const measure = (): void => {
      setScale(a.clientWidth / w)
      if (!around) return
      const s = a.getBoundingClientRect(), o = around.getBoundingClientRect(), k = s.width / (a.clientWidth || 1) || 1, scrolls = getComputedStyle(around).overflowX !== 'hidden'
      setRoom(scrolls ? { l: 28, t: 60, r: 1e5, b: 1e5 } : { l: (s.left - o.left) / k, t: (s.top - o.top) / k, r: (o.right - s.right) / k, b: (o.bottom - s.bottom) / k })
    }
    const ro = new ResizeObserver(measure)
    ro.observe(a); if (around) ro.observe(around)
    measure()
    return () => ro.disconnect()
  }, [w])
  const all = draft ?? slide.elements
  const live = liveSlideOf(pres, draft ? { ...slide, elements: draft } : slide)
  const els = all.filter((e) => !e.hidden)
  const picked = els.filter((e) => selectedIds.includes(e.id))
  const free = picked.filter((e) => !e.locked)
  const editEl = editing ? els.find((x) => x.id === editing && x.kind === 'text') : undefined
  const cropEl = designer?.cropId ? els.find((x) => x.id === designer.cropId && x.kind === 'image' && x.assetId) : undefined
  const stopEditing = useCallback(() => setEditing(null), [setEditing])
  // While a box is being typed in, the slide underneath leaves that box's words out (the editor draws them).
  const effect = designer?.effect
  const shown = editEl && live.elements ? live.elements.map((x) => (x.id === editEl.id ? { ...x, text: '' } : x)) : effect && live.elements ? effect.on(live.elements) : live.elements
  const replay = useRef<{ ids: string[]; n: number } | null>(null)
  if (effect && replay.current?.n !== effect.n) replay.current = { ids: effect.ids, n: effect.n }
  const pct = (e: { clientX: number; clientY: number }): { x: number; y: number } => { const r = area.current!.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 } }

  const begin = (e: ReactPointerEvent, id: string, mode: Mode, ids: string[], click?: string[], cropping = false) => {
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    const mine = els.filter((x) => ids.includes(x.id) && !x.locked)
    const angle = mode === 'move' || mine.length === 0 ? 0 : groupTurn(slide.id, mine)
    drag.current = {
      id, mode, startX: e.clientX, startY: e.clientY, going: false, click, cropping,
      from: (mode === 'move' ? boundsOf(mine, aspect) : frameOf(mine, angle, aspect)) ?? { x: 0, y: 0, w: 0, h: 0 },
      rotation: angle, side: turner?.side, out, start: new Map(mine.map((x) => [x.id, x]))
    }
  }
  /** Pressing on an object: it (with its group) is picked, and a drag moves everything picked. */
  const press = (e: ReactPointerEvent, el: SlideElement) => {
    if (e.button !== 0) return
    e.stopPropagation()
    if (cropEl && cropEl.id !== el.id) designer?.setCrop(null)
    const mine = withGroups(els, [el.id])
    if (e.shiftKey || e.ctrlKey || e.metaKey) {
      onSelect(selectedIds.includes(el.id) ? selectedIds.filter((x) => !mine.includes(x)) : [...selectedIds.filter((x) => !mine.includes(x)), ...mine])
      return
    }
    const inside = selectedIds.includes(el.id)
    if (!inside) onSelect(mine)
    if (readOnly) return
    // A drag that starts on a locked object draws a selection frame, as on the empty slide.
    if (el.locked) begin(e, '', 'marquee', [], mine)
    else begin(e, el.id, 'move', inside ? selectedIds : mine, inside && selectedIds.length > mine.length ? mine : undefined)
  }
  const move = (e: { clientX: number; clientY: number; shiftKey: boolean; altKey: boolean; ctrlKey?: boolean }) => {
    const d = drag.current
    const box = area.current
    if (!d || !box) return
    if (!d.going && Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < 3) return // a click with a shaky hand moves nothing
    d.going = true
    const r = box.getBoundingClientRect()
    let dx = ((e.clientX - d.startX) / r.width) * 100
    let dy = ((e.clientY - d.startY) / r.height) * 100
    if (d.mode === 'marquee') {
      const a = pct({ clientX: d.startX, clientY: d.startY })
      const m = { x: Math.min(a.x, a.x + dx), y: Math.min(a.y, a.y + dy), w: Math.abs(dx), h: Math.abs(dy) }
      setMarquee(m)
      onSelect(withGroups(els, els.filter((o) => { const b = boundsOf([o], aspect)!; return !o.locked && b.x < m.x + m.w && b.x + b.w > m.x && b.y < m.y + m.h && b.y + b.h > m.y }).map((o) => o.id)))
      return
    }
    const base = slide.elements
    if (d.cropping) {
      const s = d.start.get(d.id)!
      const t = (d.rotation * Math.PI) / 180, lx = dx * aspect * Math.cos(t) + dy * Math.sin(t), ly = -dx * aspect * Math.sin(t) + dy * Math.cos(t)
      dx = lx / aspect; dy = ly
      let next: Partial<SlideElement>
      if (d.mode === 'pan') {
        const c = s.crop ?? { l: 0, t: 0, r: 0, b: 0 }, W = s.w / (1 - c.l - c.r), H = s.h / (1 - c.t - c.b)
        const l = Math.min(c.l + c.r, Math.max(0, c.l - dx / W)), tt = Math.min(c.t + c.b, Math.max(0, c.t - dy / H))
        next = { crop: { l, r: c.l + c.r - l, t: tt, b: c.t + c.b - tt } }
      } else {
        const m = d.mode as Handle, fx = dx / s.w, fy = dy / s.h
        const cut = cropBy(s, m.includes('w') ? fx : 0, m.includes('n') ? fy : 0, m.includes('e') ? -fx : 0, m.includes('s') ? -fy : 0)
        next = { ...cut, ...turnedPlace(s, cut, d.rotation, aspect) }
      }
      show(base.map((x) => (x.id === d.id ? { ...x, ...next } : x)))
      return
    }
    if (d.mode === 'rotate') {
      const cx = d.from.x + d.from.w / 2, cy = d.from.y + d.from.h / 2, p = pct(e), q = pct({ clientX: d.startX, clientY: d.startY })
      const at = (o: { x: number; y: number }): number => Math.atan2(o.y - cy, (o.x - cx) * aspect)
      let deg = ((at(p) - at(q)) * 180) / Math.PI
      const to = (((d.rotation + deg + 180) % 360) + 360) % 360 - 180
      const clean = e.shiftKey ? Math.round(to / 15) * 15 : Math.round(snapValue(to, [-180, -135, -90, -45, 0, 45, 90, 135, 180], 3))
      deg = clean - d.rotation
      setTag(`${Math.round(clean)}°`)
      show(rotateMany(base, d.start, d.from, deg, aspect))
      return
    }
    const others = els.filter((x) => !d.start.has(x.id))
    const snapping = !e.ctrlKey && designer?.snap !== false
    const step = 100 / 24, lines = (n: number): number[] => (designer?.grid ? Array.from({ length: n + 1 }, (_, i) => i) : [])
    const tx = snapping ? [0, 50, 100, ...lines(24).map((i) => i * step), ...others.flatMap((o) => [o.x, o.x + o.w / 2, o.x + o.w])] : []
    const ty = snapping ? [0, 50, 100, ...lines(Math.floor(100 / (step * aspect))).map((i) => i * step * aspect), ...others.flatMap((o) => [o.y, o.y + o.h / 2, o.y + o.h])] : []
    const sxd = (SNAP_PX / r.width) * 100, syd = (SNAP_PX / r.height) * 100
    if (d.mode === 'move') {
      if (e.shiftKey) { if (Math.abs(dx) * aspect > Math.abs(dy)) dy = 0; else dx = 0 } // Shift: straight across or straight down
      const b = d.from, x = b.x + dx, y = b.y + dy
      const sx = snapAxis([x, x + b.w / 2, x + b.w], tx, sxd), sy = snapAxis([y, y + b.h / 2, y + b.h], ty, syd)
      setGuides({ x: sx.hit === null ? [] : [sx.hit], y: sy.hit === null ? [] : [sy.hit] })
      setTag(`${Math.round(((x + sx.delta) / 100) * w)}, ${Math.round(((y + sy.delta) / 100) * h)}`)
      show(moveMany(base, d.start, dx + sx.delta, dy + sy.delta))
      return
    }
    // A turned object resizes along its own sides (the handle follows the pointer, the opposite side stays put); its sides are
    // not level, so it does not snap to the guides.
    const turned = d.rotation % 360 !== 0, many = d.start.size > 1, whole = many && slanted(d.start.values(), d.rotation), corner = d.mode.length === 2 || whole
    const one = d.start.get(d.id)
    const keep = whole || e.shiftKey !== (corner && (many || one?.shape === 'icon' || (one?.kind === 'image' && !!one.assetId && one.shape === undefined)))
    const res = resizeBox(d.from, d.mode as Handle, dx, dy, {
      aspect, rotation: d.rotation, keepRatio: keep, fromCenter: e.altKey, minW: 1, minH: 1, maxW: 300, maxH: 300,
      ...(turned ? {} : { snapX: tx, snapY: ty, snapDist: Math.max(sxd, syd) })
    })
    setGuides({ x: res.guideX === null ? [] : [res.guideX], y: res.guideY === null ? [] : [res.guideY] })
    setTag(`${Math.round((res.box.w / 100) * w)} × ${Math.round((res.box.h / 100) * h)}`)
    show(many ? scaleMany(base, d.start, d.from, res.box, corner, pres.format.fontScale, d.rotation, aspect) : base.map((x) => (d.start.has(x.id) ? { ...x, ...placeBox(res.box) } : x)))
  }
  const end = () => {
    const d = drag.current, next = draftRef.current
    drag.current = null
    if (d && !d.going && d.click) onSelect(d.click)
    if (d && next) {
      const changed = new Map(next.filter((x) => d.start.has(x.id)).map((x) => [x.id, x]))
      onEdit((cur) => cur.map((x) => { const n = changed.get(x.id); return n ? { ...x, x: n.x, y: n.y, w: n.w, h: n.h, ...(n.fx ? { fx: n.fx } : {}), format: n.format, ...(n.crop ? { crop: n.crop } : {}) } : x }), null)
    }
    if (d?.going && d.mode === 'rotate' && d.start.size > 1) keepTurns()
    show(null); setGuides(null); setMarquee(null); setTag('')
  }

  const bounds = free.length > 0 ? boundsOf(free, aspect) : null
  const single = picked.length === 1 ? picked[0] : null
  const frame = (r: Rect): CSSProperties => ({ position: 'absolute', left: `${r.x}%`, top: `${r.y}%`, width: `${r.w}%`, height: `${r.h}%` })
  const W = w * scale, H = h * scale
  // Round 182: on the Presentations page there are buttons right above and below the slide. An object larger than the slide used to lie
  // over them, unseen, and took every click. Outside the designer (which has empty room around the slide) nothing reaches further out
  // than half a handle, and the handles of a large object wait at the edge of the slide instead of far outside.
  const kept = !designer
  // One object and several have the same frame: eight handles on its sides and the round one below, all turned with it.
  const angle = free.length > 0 ? groupTurn(slide.id, free) : 0
  const box = frameOf(free, angle, aspect)
  const out = ((): readonly [number, number] => {
    if (!box || !bounds) return [0, 0]
    if (drag.current?.going && drag.current.out) return drag.current.out
    const o = handleRoom((box.w * W) / 100, (box.h * H) / 100), far = Math.max(...o)
    // On the Presentations page nothing may stand outside the slide.
    return kept && (bounds.x * W / 100 < far || bounds.y * H / 100 < far || (100 - bounds.x - bounds.w) * W / 100 < far || (100 - bounds.y - bounds.h) * H / 100 < far) ? [0, 0] : o
  })()
  const turner = box && !readOnly && !cropEl && !editEl && W > 0 ? turnHandle(box, angle, W, H, room, out, drag.current?.going ? drag.current.side : undefined) : null
  /** The middles of all nine handles, in pixels: whatever else is shown near the object keeps off them. */
  const spots = turner && box ? [{ ...turner.at, r: TURN_R + 4 }, ...HANDLES.map((k) => {
    const t = (angle * Math.PI) / 180, [sx, sy] = HANDLE_DIR[k], lx = sx * ((box.w * W) / 200 + out[0]), ly = sy * ((box.h * H) / 200 + out[1])
    return { x: ((box.x + box.w / 2) * W) / 100 + lx * Math.cos(t) - ly * Math.sin(t), y: ((box.y + box.h / 2) * H) / 100 + lx * Math.sin(t) + ly * Math.cos(t), r: 5 }
  })] : []
  /** How many handles something `bw` × `bh` pixels, middle at x and top at y, would lie on. */
  const onHandles = (x: number, y: number, bw: number, bh: number): number => spots.filter((p) => Math.abs(p.x - x) < bw / 2 + p.r && p.y > y - p.r && p.y < y + bh + p.r).length
  // The size or angle shown during a drag, below the object and clear of the turn handle.
  const tagAt = bounds ? (Math.min(100, bounds.y + bounds.h) * H) / 100 + 10 : 0
  const tagTop = bounds && turner && turner.at.y > tagAt - TURN_R - 4 && turner.at.y < tagAt + 24 + TURN_R && Math.abs(turner.at.x - ((bounds.x + bounds.w / 2) * W) / 100) < 70 ? turner!.at.y + TURN_R + 6 : tagAt
  const rotateHandle = turner && (
    <button type="button" tabIndex={-1} aria-label="Turn" title="Drag to turn (Shift: steps of 15°)" data-rotate-handle={turner.side}
      onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); begin(e, single?.id ?? '', 'rotate', selectedIds) }} onPointerMove={move} onPointerUp={end} onPointerCancel={end}
      style={{ position: 'absolute', left: turner.at.x, top: turner.at.y, transform: 'translate(-50%, -50%)', zIndex: 16, width: 26, height: 26, borderRadius: 13, display: 'grid', placeItems: 'center', background: '#fff', color: '#111827', border: `1.5px solid ${PICK}`, boxShadow: '0 1px 4px rgb(0 0 0 / .4)', cursor: 'grab', touchAction: 'none', pointerEvents: 'auto' }}>
      <RotateCw size={14} aria-hidden />
    </button>
  )
  const dragging = !!draft || !!marquee
  const keys = (e: ReactKeyboardEvent, el: SlideElement) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      // An Enter that picks an object or opens its text is used up: it used to go on and put the slide live as well.
      if (!selectedIds.includes(el.id)) { e.stopPropagation(); onSelect(withGroups(els, [el.id])) } else if (!readOnly && el.kind === 'text' && !el.locked) { e.stopPropagation(); setEditing(el.id) }
      return
    }
    if (!readOnly && objectKey(e, selectedIds.includes(el.id) ? selectedIds : [el.id], onEdit)) e.preventDefault()
  }
  const playing = !!designer?.playing
  return (
    <div className="relative w-full select-none" data-design-canvas>
      <div className="rounded-sm ring-1 ring-line">
        <Stage w={w} h={h}>
          {designer?.playing ?? <div className="fx-show" data-design-playing={effect ? 'effect' : undefined}><ReplayContext.Provider value={replay.current}><SlideFrame text={live.text} background={live.background} format={live.format} media={live.media} elements={shown} w={w} h={h} animate={!!effect} /></ReplayContext.Provider></div>}
        </Stage>
      </div>
      {designer?.grid && <div aria-hidden data-canvas-grid className="pointer-events-none absolute inset-0" style={{ backgroundImage: 'linear-gradient(to right, rgba(148,163,184,.4) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,.4) 1px, transparent 1px)', backgroundSize: `${(w * scale) / 24}px ${(w * scale) / 24}px` }} />}
      <div ref={area} className="absolute inset-0" style={{ touchAction: readOnly ? undefined : 'none', visibility: playing ? 'hidden' : undefined, ...(kept ? { overflow: 'clip', overflowClipMargin: EDGE } : {}) }}
        onPointerDown={(e) => { if (e.button !== 0) return; designer?.setCrop(null); if (!e.shiftKey) onSelect([]); if (!readOnly) begin(e, '', 'marquee', []) }} onPointerMove={move} onPointerUp={end} onPointerCancel={end}
        onContextMenu={(e) => { if (!designer) return; e.preventDefault(); designer.onMenu({ x: e.clientX, y: e.clientY }) }}
        onDragOver={(e) => { if (designer?.onDropAt) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy' } }}
        onDrop={(e) => {
          if (!designer?.onDropAt) return
          e.preventDefault(); e.stopPropagation()
          const at = pct(e), hit = [...els].reverse().find((o) => o.kind === 'image' && at.x >= o.x && at.x <= o.x + o.w && at.y >= o.y && at.y <= o.y + o.h) ?? null
          designer.onDropAt(e, at, hit)
        }}>
        {els.map((el) => {
          const sel = selectedIds.includes(el.id)
          const empty = el.kind === 'image' && !el.assetId
          return (
            <div key={el.id} role="button" tabIndex={0} data-object={el.id} aria-label={`${el.kind === 'image' ? 'Picture' : el.kind === 'web' ? 'Web page' : el.kind === 'shape' ? 'Shape' : el.kind === 'camera' ? 'Camera' : 'Text box'}: ${elementLabel(el)}${el.locked ? ' (locked)' : ''}`} aria-pressed={sel}
              onPointerDown={(e) => press(e, el)} onPointerMove={move} onPointerUp={end} onPointerCancel={end}
              onContextMenu={() => { if (!sel) onSelect(withGroups(els, [el.id])) }}
              onDoubleClick={() => {
                if (readOnly || el.locked) return
                drag.current = null
                onSelect([el.id])
                if (el.kind === 'text') setEditing(el.id)
                else if (el.kind === 'image') { if (el.assetId) designer?.setCrop(el.id); else designer?.onPicture(el) }
              }}
              onKeyDown={(e) => keys(e, el)}
              className="group/ob"
              style={{ ...frame(el), transform: turnOf(el) ? `rotate(${turnOf(el)}deg)` : undefined, cursor: readOnly || el.locked ? 'default' : 'move', touchAction: readOnly ? undefined : 'none', outline: sel ? `2px solid ${el.locked ? '#f59e0b' : PICK}` : undefined, outlineOffset: 0, boxShadow: sel && picked.length > 1 ? `inset 0 0 0 999px ${el.locked ? 'rgb(245 158 11 / .14)' : 'rgb(58 166 255 / .16)'}` : undefined }}>
              {!sel && <span aria-hidden className={`pointer-events-none absolute inset-0 border ${designer && !empty ? 'border-transparent group-hover/ob:border-[#3aa6ff]' : 'border-dashed border-white/40'}`} />}
              {empty && !readOnly && designer && (
                <span className="pointer-events-none absolute inset-0 grid place-items-end justify-items-center overflow-hidden bg-white/10 pb-2 text-center text-[11px] text-white" style={{ textShadow: '0 1px 3px #000' }}>Double-click to choose a picture</span>
              )}
              {el.locked && sel && <span aria-hidden className="absolute -right-2 -top-2 grid h-5 w-5 place-items-center rounded-full bg-amber-500 text-black"><Lock size={11} /></span>}
            </div>
          )
        })}
        {cropEl && (
          <div data-crop style={{ ...frame(cropEl), transform: turnOf(cropEl) ? `rotate(${turnOf(cropEl)}deg)` : undefined, zIndex: 20 }}>
            {(() => {
              const c = cropEl.crop ?? { l: 0, t: 0, r: 0, b: 0 }, kw = 1 / (1 - c.l - c.r), kh = 1 / (1 - c.t - c.b)
              return <img src={mediaUrl('asset', cropEl.assetId!)} alt="" draggable={false} style={{ position: 'absolute', maxWidth: 'none', left: `${-c.l * kw * 100}%`, top: `${-c.t * kh * 100}%`, width: `${kw * 100}%`, height: `${kh * 100}%`, opacity: 0.35, pointerEvents: 'none' }} />
            })()}
            <div aria-label="Move the picture inside the frame" role="presentation" onPointerDown={(e) => { e.stopPropagation(); begin(e, cropEl.id, 'pan', [cropEl.id], undefined, true) }} onPointerMove={move} onPointerUp={end} onPointerCancel={end}
              style={{ position: 'absolute', inset: 0, cursor: 'grab', touchAction: 'none', outline: '2px solid #fff', boxShadow: '0 0 0 1px #000', backgroundImage: 'linear-gradient(to right, transparent 33.2%, rgba(255,255,255,.6) 33.3%, transparent 33.5%, transparent 66.5%, rgba(255,255,255,.6) 66.6%, transparent 66.8%), linear-gradient(to bottom, transparent 33.2%, rgba(255,255,255,.6) 33.3%, transparent 33.6%, transparent 66.4%, rgba(255,255,255,.6) 66.6%, transparent 66.9%)' }} />
            <ResizeHandles rotation={turnOf(cropEl)} color="#111827" onStart={(e, hd) => { e.stopPropagation(); begin(e, cropEl.id, hd, [cropEl.id], undefined, true) }} onMove={move} onEnd={end} />
          </div>
        )}
        {/* The handles are above every object, so an object under others keeps its place and can still be resized. */}
        {!readOnly && !cropEl && !editEl && single && !single.locked && (() => { const el = single; return (
          <div key={el.id} style={{ ...frame(el), transform: turnOf(el) ? `rotate(${turnOf(el)}deg)` : undefined, pointerEvents: 'none', zIndex: 15 }}>
            <ResizeHandles rotation={turnOf(el)} within={kept && !turnOf(el) ? el : undefined} out={out} onStart={(e, hd) => { e.stopPropagation(); begin(e, el.id, hd, [el.id]) }} onMove={move} onEnd={end} />
          </div>
        ) })()}
        {!readOnly && !cropEl && !editEl && picked.length > 1 && box && (
          <div data-group-frame style={{ ...frame(box), transform: angle ? `rotate(${angle}deg)` : undefined, pointerEvents: 'none', zIndex: 15, outline: `1.5px dashed ${PICK}` }}>
            <ResizeHandles rotation={angle} within={kept && !angle ? box : undefined} out={out} onStart={(e, hd) => { e.stopPropagation(); begin(e, '', hd, selectedIds) }} onMove={move} onEnd={end} />
          </div>
        )}
        {rotateHandle}
        {!dragging && designer?.over}
        {designer?.bar && !effect && picked.length > 0 && !dragging && !editEl && !readOnly && (() => {
          const b = boundsOf(picked, aspect)!
          const top = Math.min(100, Math.max(0, b.y)), low = b.y * (area.current?.clientHeight ?? 400) / 100 < 10
          const x = Math.min(88, Math.max(12, b.x + b.w / 2)), y = (top * H) / 100, highest = Math.min(...spots.map((p) => p.y - p.r)), lowest = Math.max(...spots.map((p) => p.y + p.r))
          // Above the object as always, unless a handle is there (a turned object): then higher, or below everything.
          const usual = low ? y - 46 : y - 14 - BAR.h, px = (x * W) / 100
          const place = [usual, highest - 8 - BAR.h, lowest + 8].find((t) => (t === usual || (t >= -room.t + 56 && t + BAR.h <= H + room.b)) && onHandles(px, t, BAR.w, BAR.h) === 0) ?? usual
          return <div data-object-bar onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()} style={{ position: 'absolute', left: `${x}%`, top: place, transform: 'translate(-50%, 0)', zIndex: 25 }}>{designer.bar}</div>
        })()}
        {tag && bounds && <span className="pointer-events-none absolute z-30 -translate-x-1/2 whitespace-nowrap rounded-md bg-black/80 px-2 py-0.5 text-[11px] tabular-nums text-white" style={{ left: `${Math.min(95, Math.max(5, bounds.x + bounds.w / 2))}%`, top: tagTop }}>{tag}</span>}
        {marquee && <div aria-hidden data-marquee style={{ ...frame(marquee), background: 'rgba(58,166,255,.14)', border: `1px solid ${PICK}`, pointerEvents: 'none', zIndex: 30 }} />}
        {editEl && (
          <InlineTextEditor key={editEl.id} el={editEl} f={resolveFormat(live.format, editEl.format)} w={w} h={h} scale={scale}
            onChange={(t) => onEdit((cur) => cur.map((x) => (x.id === editEl.id ? { ...x, text: t } : x)), `el:${editEl.id}:text`)} onDone={stopEditing} />
        )}
        {guides && (
          <div aria-hidden style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 28 }}>
            {guides.x.map((g) => <div key={`x${g}`} style={{ position: 'absolute', left: `${g}%`, top: 0, bottom: 0, width: 1, background: GUIDE }} />)}
            {guides.y.map((g) => <div key={`y${g}`} style={{ position: 'absolute', top: `${g}%`, left: 0, right: 0, height: 1, background: GUIDE }} />)}
          </div>
        )}
        {slide.elements.length === 0 && (
          <div className="absolute inset-0 grid place-items-center px-6 text-center text-sm text-white/80" style={{ pointerEvents: 'none', textShadow: '0 1px 3px #000' }}>
            {slide.playback ? `This slide plays “${slide.playback.title}” when it goes live.` : designer ? 'Empty slide. Choose a design on the left, or add text, shapes and pictures.' : 'Empty slide. Add a text box or picture below.'}
          </div>
        )}
      </div>
    </div>
  )
}
