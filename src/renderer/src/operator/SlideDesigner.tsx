import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { ArrowLeft, Images, Layers, LayoutTemplate, ListPlus, Palette, PanelLeftClose, PanelRightClose, PanelRightOpen, Play, Radio, Redo2, Shapes, Sparkles, SwatchBook, Type, Undo2, X } from 'lucide-react'
import { stepDurationMs } from '@shared/animation'
import { onlyEffect, withTrial } from '@shared/slideEdit'
import { liveSlideOf } from '@shared/slideElements'
import { EditorShell } from './EditorShell'
import { objectKey, picksAll, SlideCanvas } from './SlideCanvas'
import { usePresentations } from './presentationStore'
import { useOperator } from './store'
import * as C from './design/designCommands'
import { noRoomForBoth, useDesignUi, type RailTab } from './design/designUi'
import { DesignPreview } from './design/DesignPreview'
import { AnimatePanel, MovePaths } from './design/AnimatePanel'
import { applyTrial, cancelTrial, leaveTrial } from './design/tryout'
import { confirmAsk } from './confirm'
import { BottomBar } from './design/BottomBar'
import { BackgroundPanel, DesignsPanel, ElementsPanel, LayersPanel, PicturesPanel, StylesPanel, TextPanel } from './design/panels'
import { Properties } from './design/Properties'
import { SlideStrip } from './design/SlideStrip'
import { Timeline } from './design/Timeline'
import { ContextToolbar, MiniBar, ObjectMenu } from './design/Toolbar'
import { IconBtn } from './design/ui'

const RAIL: { id: RailTab; label: string; icon: typeof Type; panel: () => React.ReactNode; blurb: string }[] = [
  { id: 'designs', label: 'Designs', icon: LayoutTemplate, panel: () => <DesignsPanel />, blurb: 'Ready slides and layouts' },
  { id: 'elements', label: 'Elements', icon: Shapes, panel: () => <ElementsPanel />, blurb: 'Shapes, lines, icons and frames' },
  { id: 'text', label: 'Text', icon: Type, panel: () => <TextPanel />, blurb: 'Text boxes and ready headings' },
  { id: 'pictures', label: 'Pictures', icon: Images, panel: () => <PicturesPanel />, blurb: 'Pictures and videos' },
  { id: 'background', label: 'Background', icon: Palette, panel: () => <BackgroundPanel />, blurb: 'What is behind everything' },
  { id: 'styles', label: 'Styles', icon: SwatchBook, panel: () => <StylesPanel />, blurb: 'Colours, fonts and themes' },
  { id: 'layers', label: 'Layers', icon: Layers, panel: () => <LayersPanel />, blurb: 'What is in front of what' },
  { id: 'animate', label: 'Animate', icon: Sparkles, panel: () => <AnimatePanel />, blurb: 'How things move' }
]
const typing = (t: EventTarget | null): boolean => t instanceof HTMLElement && (t.isContentEditable || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement || (t instanceof HTMLInputElement && !['checkbox', 'radio', 'button', 'range', 'color'].includes(t.type)))
const RULER = 18

/**
 * Round 179: the slide designer. Designs, shapes, pictures and effects on the left; the slide in the middle with a toolbar that follows what
 * is picked; its properties on the right; all slides along the bottom. The slide is drawn by the same code as the audience screen, and
 * everything is saved in the open presentation as it is changed, so it can go live or into a service at once.
 */
export function SlideDesigner() {
  const setDialog = useOperator((s) => s.setDialog), selectedId = useOperator((s) => s.selectedId), select = useOperator((s) => s.select)
  const w = useOperator((s) => s.settings.outputWidth), h = useOperator((s) => s.settings.outputHeight), playlist = useOperator((s) => s.playlist)
  const P = usePresentations(), ui = useDesignUi(), { pres } = P
  const [menu, setMenu] = useState<{ x: number; y: number } | { rect: DOMRect } | null>(null)
  const [room, setRoom] = useState({ w: 0, h: 0 })
  const area = useRef<HTMLDivElement>(null)
  const slide = pres?.slides.find((s) => s.id === selectedId) ?? pres?.slides[0] ?? null
  useEffect(() => { if (pres && slide && selectedId !== slide.id) select(slide.id) }, [pres, slide, selectedId, select])
  // A fresh start each time: nothing half cropped or playing from the last visit.
  useEffect(() => { const u = useDesignUi.getState(); u.stop(); u.setCrop(null); u.setEditing(null); u.setWall(false); useDesignUi.setState({ notice: null }); if (!u.tab) u.setTab('designs'); return () => { u.stop(); u.setCrop(null); useDesignUi.setState({ trial: null }) } }, [])
  useEffect(() => { ui.stop() }, [slide?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  // One effect plays on the canvas for as long as it takes, then the objects stand as before.
  const effect = ui.play?.effect, tried = ui.trial
  useEffect(() => {
    if (!effect || !slide) return
    const t = setTimeout(() => useDesignUi.getState().stop(), stepDurationMs(onlyEffect(slide.elements, effect.phase, effect.parts, effect.wait), 0) + 700)
    return () => clearTimeout(t)
  }, [effect]) // eslint-disable-line react-hooks/exhaustive-deps
  // Another object, slide or tool: what was only being tried is not kept, and the notice offers to apply it after all.
  useEffect(() => {
    if (tried && (tried.slideId !== slide?.id || ui.tab !== 'animate' || !Object.values(tried.parts).every((p) => Object.keys(p).every((id) => P.selectedIds.includes(id))))) leaveTrial()
  }, [tried, slide?.id, ui.tab, P.selectedIds])
  const playSlide = useMemo(() => (slide && tried?.slideId === slide.id ? { ...slide, elements: withTrial(slide.elements, tried.parts) } : slide), [slide, tried])
  const said = ui.notice
  useEffect(() => { if (!said) return; const t = setTimeout(() => useDesignUi.setState({ notice: null }), said.act ? 15000 : said.bad ? 9000 : 5000); return () => clearTimeout(t) }, [said])
  const open = !!pres && !!slide && !ui.wall
  useLayoutEffect(() => {
    const a = area.current
    if (!a) return
    const ro = new ResizeObserver(() => setRoom({ w: a.clientWidth, h: a.clientHeight }))
    ro.observe(a); setRoom({ w: a.clientWidth, h: a.clientHeight })
    return () => ro.disconnect()
  }, [open])
  // Round 200: a small window or a large interface scale has no room for both side panels and the slide: then one is open at a time.
  const bodyRef = useRef<HTMLElement>(null), [body, setBody] = useState(9999)
  useLayoutEffect(() => {
    const b = bodyRef.current?.parentElement
    if (!b) return
    const ro = new ResizeObserver(() => setBody(b.clientWidth))
    ro.observe(b); setBody(b.clientWidth)
    return () => ro.disconnect()
  }, [open])
  const propsShown = ui.view.props && !(ui.tab !== null && noRoomForBoth(body))
  const inset = ui.view.rulers ? RULER : 0
  const fit = Math.max(120, Math.min(room.w - 56 - inset, (room.h - 136) * (w / h)))
  const width = ui.zoom === 0 ? fit : (w * ui.zoom) / 100
  const zoom = (width * 100) / w

  const close = useCallback(() => {
    void (async () => {
      if (useDesignUi.getState().trial) {
        if (await confirmAsk('The animation you are trying is not on the slide yet.', { title: 'Apply the animation?', ok: 'Apply it', cancel: 'Leave it out' })) applyTrial(); else cancelTrial()
      }
      setDialog(null)
    })()
  }, [setDialog])
  const leave = useCallback((): boolean => {
    const u = useDesignUi.getState()
    if (document.querySelector('[data-design-pop]')) return true
    if (u.play) { u.stop(); return true }
    if (u.trial) { cancelTrial(); return true }
    if (u.crop) { u.setCrop(null); return true }
    if (u.wall) { u.setWall(false); return true }
    if (usePresentations.getState().selectedIds.length > 0) { usePresentations.getState().selectElements([]); return true }
    return false
  }, [])

  const zoomNow = useRef(zoom); zoomNow.current = zoom
  useEffect(() => {
    const covered = (): boolean => document.querySelectorAll('[role=dialog][aria-modal=true], [role=alertdialog]').length > 1 || !!document.querySelector('[role=menu]')
    const onKey = (e: KeyboardEvent): void => {
      const u = useDesignUi.getState(), S = usePresentations.getState()
      if (e.defaultPrevented || !S.pres || (typing(e.target) && !picksAll(e)) || covered()) return
      const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase()
      const done = (run: () => void): void => { e.preventDefault(); run() }
      if (u.play && k !== 'escape') u.stop()
      if (mod && !e.altKey) {
        if (k === 'z' && !e.shiftKey) return done(u.trial ? cancelTrial : S.undo)
        if (k === 'y' || (k === 'z' && e.shiftKey)) return done(S.redo)
        if (k === '0') return done(() => u.setZoom(0))
        if (k === '=' || k === '+') return done(() => u.setZoom(zoomNow.current * 1.2))
        if (k === '-') return done(() => u.setZoom(zoomNow.current / 1.2))
        if (u.wall) return
        if (k === 'a') return done(C.selectAll)
        if (k === 'g') return done(e.shiftKey ? C.ungroup : C.group)
        if (k === 'l') return done(() => C.lock())
        if (e.code === 'BracketRight') return done(() => C.order(e.shiftKey ? 'front' : 'forward'))
        if (e.code === 'BracketLeft') return done(() => C.order(e.shiftKey ? 'back' : 'backward'))
        if (k === 'd') return done(C.duplicate)
        const n = C.now(), text = n?.picked.find((x) => x.kind === 'text')
        if (text && (k === 'b' || k === 'i' || k === 'u')) return done(() => C.toggleText(k))
        return
      }
      if (e.altKey && !e.key.startsWith('Arrow')) return
      if (u.wall) return
      // A focused button or slider keeps its own keys (Enter, Space, arrows).
      const onControl = e.target instanceof HTMLElement && !!e.target.closest('button, input, [role=slider], [role=listbox]') && !e.target.closest('[data-design-canvas]')
      if (e.key.startsWith('Arrow') && onControl) return
      if (e.key === 'Delete' || e.key === 'Backspace') { if (S.selectedIds.length && !u.crop) done(C.remove); return }
      if (S.selectedIds.length && objectKey(e, S.selectedIds, C.edit)) return e.preventDefault()
      if (e.shiftKey || e.repeat) return
      if (k === 't') done(() => C.addText())
      if (k === 'r') done(() => C.addShape('rect'))
      if (k === 'l') done(() => C.addLine({ w: 6, dash: 'solid', start: 'none', end: 'none' }))
    }
    const clip = (run: (e: ClipboardEvent) => void) => (e: ClipboardEvent): void => { if (!typing(e.target) && !covered() && !useDesignUi.getState().wall && !(e.type !== 'paste' && String(window.getSelection() ?? ''))) run(e) }
    const onCopy = clip((e) => { C.copy(e) }), onCut = clip((e) => { C.copy(e, true) }), onPaste = clip(C.paste)
    window.addEventListener('keydown', onKey); window.addEventListener('copy', onCopy); window.addEventListener('cut', onCut); window.addEventListener('paste', onPaste)
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('copy', onCopy); window.removeEventListener('cut', onCut); window.removeEventListener('paste', onPaste) }
  }, [])
  // Ctrl + wheel zooms the slide, not the app (a React wheel handler cannot stop the page).
  useEffect(() => {
    const a = area.current
    if (!a) return
    const wheel = (e: WheelEvent): void => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); useDesignUi.getState().setZoom(zoomNow.current * Math.exp(-e.deltaY / 500)) }
    a.addEventListener('wheel', wheel, { passive: false })
    return () => a.removeEventListener('wheel', wheel)
  }, [open])

  if (!pres || !slide) {
    return (
      <EditorShell title="Audience display designer" icon={<Layers size={17} />} onClose={close}>
        <p className="m-auto text-sm text-muted">Open a presentation first (Presentations in the top bar), then open the designer again.</p>
      </EditorShell>
    )
  }
  const ro = pres.builtin, index = pres.slides.indexOf(slide), tab = RAIL.find((r) => r.id === ui.tab)
  const goLive = (): void => { useOperator.getState().goLiveInLiveList(liveSlideOf(pres, slide)); ui.say(tried ? 'This slide is on the audience screen, without the animation you are still trying.' : 'This slide is on the audience screen.') }
  return (
    <EditorShell subtitle={<SaveState />} title={`Audience display designer — ${pres.title}`} icon={<Layers size={17} />} onClose={close} onEscape={leave}
      headerExtra={<>
        <IconBtn label="Undo" hint="Undo (Ctrl+Z)" disabled={!P.canUndo && !tried} onClick={tried ? cancelTrial : P.undo}><Undo2 size={17} /></IconBtn>
        <IconBtn label="Redo" hint="Redo (Ctrl+Y)" disabled={!P.canRedo} onClick={P.redo}><Redo2 size={17} /></IconBtn>
        <button type="button" data-part="designer-play" onClick={() => (ui.play && !effect ? ui.stop() : ui.playSlide())} className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs text-ink hover:bg-raised" title="Play this slide here, with all its animations"><Play size={14} aria-hidden /> {ui.play && !ui.play.effect ? 'Stop' : 'Play'}</button>
        {!ro && playlist && <button type="button" onClick={() => void useOperator.getState().addPresentationItem(pres.id).then(() => ui.say(`Added to “${playlist.name}”.`))} className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs text-ink hover:bg-raised max-lg:hidden" title={`Add this presentation to “${playlist.name}”`}><ListPlus size={15} aria-hidden /> Add to service</button>}
        <button type="button" onClick={goLive} data-designer-live className="flex items-center gap-1.5 rounded-lg bg-live px-3 py-1.5 text-xs font-semibold text-white" title="Show this slide on the audience screen now"><Radio size={14} aria-hidden style={{ color: '#fff' }} /> Go Live</button>
        <button type="button" data-part="designer-done" onClick={close} className="rounded-lg bg-preview px-3.5 py-1.5 text-xs font-semibold text-onaccent">Done</button>
      </>}>
      <nav ref={bodyRef} aria-label="Design tools" className="flex w-[74px] shrink-0 flex-col items-center gap-0.5 overflow-y-auto border-r border-line bg-panel py-2">
        {RAIL.map((r) => (
          <button key={r.id} type="button" data-rail={r.id} aria-pressed={ui.tab === r.id} title={r.blurb} disabled={ro && r.id !== 'layers'} onClick={() => ui.setTab(ui.tab === r.id ? null : r.id)}
            className="group/r flex w-full flex-col items-center gap-1 py-1.5 text-[10px] text-muted hover:text-ink disabled:opacity-40 aria-pressed:text-ink">
            <span className="grid h-8 w-10 place-items-center rounded-xl group-hover/r:bg-raised group-aria-pressed/r:bg-preview/20 group-aria-pressed/r:text-preview"><r.icon size={18} aria-hidden /></span>{r.label}
          </button>
        ))}
      </nav>
      {tab && (!ro || tab.id === 'layers') && (
        <aside aria-label={tab.label} data-design-panel={tab.id} className="flex w-[300px] shrink-0 flex-col border-r border-line bg-panel max-xl:w-[264px]">
          <div className="flex items-center gap-2 px-4 pb-1 pt-3"><div className="min-w-0 flex-1"><h3 className="text-sm font-semibold text-ink">{tab.label}</h3><p className="truncate text-[11px] text-muted">{tab.blurb}</p></div><IconBtn label="Close the panel" onClick={() => ui.setTab(null)}><PanelLeftClose size={16} /></IconBtn></div>
          <div key={tab.id} className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-4 pb-5 pt-2">{tab.panel()}</div>
        </aside>
      )}
      <main className="relative flex min-w-0 flex-1 flex-col">
        {ui.wall
          ? <><div className="flex items-center gap-2 px-5 pt-3 text-xs text-muted"><button type="button" className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-ink hover:bg-raised" onClick={() => ui.setWall(false)}><ArrowLeft size={14} aria-hidden /> Back to the slide</button> Drag to change the order. Double-click a slide to edit it.</div><SlideStrip wall /></>
          : <>
            <div className="pointer-events-none absolute inset-x-3 top-2.5 z-30 flex justify-center"><div className="pointer-events-auto max-w-full">{ui.play && !effect ? <button type="button" className="flex items-center gap-1.5 rounded-full bg-preview px-4 py-2 text-xs font-semibold text-onaccent shadow-pop" onClick={ui.stop}><X size={14} aria-hidden /> Stop the preview</button> : <ContextToolbar />}</div></div>
            <div ref={area} data-canvas-area onPointerDownCapture={() => { if (effect) ui.stop() }} className={`flex min-h-0 flex-1 ${ui.zoom === 0 ? 'overflow-hidden' : 'overflow-auto'}`} style={{ background: 'rgb(var(--c-base))' }}
              onPointerDown={(e) => { if (e.target === e.currentTarget || (e.target as HTMLElement).dataset.around !== undefined) { ui.stop(); ui.setCrop(null); P.selectElements([]) } }}>
              <div data-around className="m-auto px-7 pb-[52px] pt-[84px]">
                <div className="relative" style={{ width: width + inset, paddingLeft: inset, paddingTop: inset }}>
                  {ui.view.rulers && <Rulers w={w} h={h} width={width} height={(width * h) / w} />}
                  <div className="relative shadow-[0_6px_30px_rgb(0_0_0/.35)]" style={{ width }} data-slide-stage>
                    <SlideCanvas pres={pres} slide={slide} selectedIds={P.selectedIds} readOnly={ro} onSelect={P.selectElements} onEdit={C.edit}
                      designer={{
                        snap: ui.view.snap, grid: ui.view.grid, cropId: ui.crop, editing: ui.editing, setEditing: ui.setEditing, setCrop: ui.setCrop,
                        onPicture: (el) => C.replacePicture([el.id]), onMenu: setMenu, bar: <MiniBar onMore={setMenu} />,
                        playing: ui.play && !effect ? <DesignPreview key={ui.play.key} pres={pres} slide={playSlide!} play={ui.play} w={w} h={h} /> : null,
                        effect: effect ? { n: ui.play!.key, ids: Object.keys(effect.parts), on: (els) => onlyEffect(els, effect.phase, effect.parts, effect.wait) } : null,
                        over: ui.tab === 'animate' && ui.phase === 'move' && !ro ? <MovePaths /> : null,
                        onDropAt: ro ? undefined : (e, at, on) => { if (!C.dropCarried(e, at, on) && e.dataTransfer.files.length) void C.addFiles([...e.dataTransfer.files], at, on) }
                      }} />
                    {ui.view.margins && (!ui.play || effect) && <Margins />}
                  </div>
                </div>
              </div>
            </div>
          </>}
        {said?.act && <div className="relative z-30 h-0"><div role="status" data-design-notice className="absolute bottom-3 left-1/2 flex max-w-[calc(100%-24px)] -translate-x-1/2 items-center gap-3 rounded-xl border border-line bg-panel py-2 pl-4 pr-2 text-xs text-ink shadow-pop">
          <span className="min-w-0">{said.text}</span>
          <button type="button" className="shrink-0 rounded-lg bg-preview px-3 py-1.5 font-semibold text-onaccent" onClick={() => { useDesignUi.setState({ notice: null }); said.act!.run() }}>{said.act.label}</button>
          <IconBtn label="Close this message" onClick={() => useDesignUi.setState({ notice: null })}><X size={14} /></IconBtn>
        </div></div>}
        {ui.view.timeline && !ui.wall && !ro && <Timeline />}
        {ui.view.strip && !ui.wall && <SlideStrip />}
        <BottomBar shownZoom={zoom} index={index} count={pres.slides.length} />
      </main>
      {!ro && !ui.wall && (propsShown
        ? <aside aria-label="Properties" className="flex w-[290px] shrink-0 flex-col border-l border-line bg-panel max-xl:w-[256px]">
          <div className="flex justify-end px-2 pt-1.5"><IconBtn label="Hide the properties" onClick={() => ui.toggle('props', false)}><PanelRightClose size={16} /></IconBtn></div>
          <div className="-mt-6 min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-4 pb-5"><Properties /></div>
        </aside>
        : <div className="shrink-0 border-l border-line bg-panel p-1"><IconBtn label="Show the properties" onClick={() => { if (noRoomForBoth(body)) ui.setTab(null); ui.toggle('props', true) }}><PanelRightOpen size={16} /></IconBtn></div>)}
      {menu && <ObjectMenu anchor={menu} onClose={() => setMenu(null)} />}
    </EditorShell>
  )
}

/** Every change is saved by itself; this says when that is done. */
function SaveState() {
  const st = useOperator((s) => s.saveStatus)
  return <span data-save-state={st}>{st === 'saving' ? 'Saving…' : st === 'saved' ? 'All changes saved' : 'Changes are saved as you make them.'}</span>
}
/** Action safe (5 %) and title safe (10 %), as on TV: words inside the inner line are never cut off by a projector or a TV. */
const Margins = () => (
  <div aria-hidden data-margins className="pointer-events-none absolute inset-0">
    {[5, 10].map((m) => <span key={m} className="absolute border border-dashed" style={{ inset: `${m}%`, borderColor: m === 5 ? 'rgba(56,189,248,.55)' : 'rgba(250,204,21,.65)' }} />)}
    <span className="absolute bottom-0 top-0 border-l border-dashed" style={{ left: '50%', borderColor: 'rgba(255,255,255,.3)' }} /><span className="absolute left-0 right-0 border-t border-dashed" style={{ top: '50%', borderColor: 'rgba(255,255,255,.3)' }} />
  </div>
)
/** Rulers in the pixels of the real screen. */
function Rulers({ w, h, width, height }: { w: number; h: number; width: number; height: number }) {
  const step = [10, 20, 50, 100, 200, 500, 1000].find((s) => (s / w) * width >= 46) ?? 1000
  const ticks = (max: number): number[] => Array.from({ length: Math.floor(max / step) + 1 }, (_, i) => i * step)
  const box: CSSProperties = { position: 'absolute', overflow: 'hidden', fontSize: 9, lineHeight: '10px' }
  return (
    <div aria-hidden data-rulers className="text-muted">
      <div style={{ ...box, left: RULER, top: 0, width, height: RULER - 3 }}>{ticks(w).map((x) => <span key={x} className="absolute bottom-0 top-0 border-l border-line pl-0.5" style={{ left: (x / w) * width }}>{x}</span>)}</div>
      <div style={{ ...box, left: 0, top: RULER, width: RULER - 3, height }}>{ticks(h).map((y) => <span key={y} className="absolute left-0 right-0 border-t border-line" style={{ top: (y / h) * height }}><span className="absolute left-0 top-0.5" style={{ writingMode: 'vertical-rl' }}>{y}</span></span>)}</div>
    </div>
  )
}
