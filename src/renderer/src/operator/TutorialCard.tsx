import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeft, Check, GraduationCap, GripHorizontal, TriangleAlert, X } from 'lucide-react'
import { PLACES } from '@shared/helpCenter'
import { needsRehearsal, partOf, TUTORIALS } from '@shared/tutorials'
import { workCardPlace, type TourBox } from '@shared/tourPlace'
import { pageZoom } from './FloatingMenu'
import { GuideText } from './GuideText'
import { PlacePath } from './HelpPanel'
import { openHelp, openPlace, openTutorials, sameBox, screenNow, showMe } from './helpStore'
import { useOperator } from './store'
import { toast } from './Toasts'
import { findPart, isDone, snapNow, useTutorial } from './tutorialStore'
import { useUi } from './uiPrefs'

/**
 * Round 212: the card of a running tutorial. It stays beside the part the step is about while the person works in the app: nothing is
 * covered with a shade, no key and no click is taken away, and the card never presses anything. When the step is done it goes on.
 */
export function TutorialCard() {
  const now = useTutorial((s) => s.now)
  const help = useOperator((s) => s.dialog === 'help')
  return now && !help ? createPortal(<Card key={`${now.t.id}:${now.at}`} />, document.body) : null
}

/** Whether a window or a floating panel that the part is not in lies over the middle of it. */
function under(el: HTMLElement, r: DOMRect): boolean {
  const over = document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2).find((x) => !x.closest('[data-tutorial]'))
  const panel = over?.closest('[role="dialog"], [data-tool-panel]')
  return !!panel && !panel.contains(el)
}

type Seen = 'yes' | 'covered' | 'no'
const btn = 'rounded-lg border border-line bg-raised px-3 py-1.5 text-xs text-ink hover:border-muted'
const main = 'rounded-lg bg-preview px-3.5 py-1.5 text-xs font-semibold text-onaccent'

function Card() {
  const { t, at, back, first, step } = useTutorial((s) => s.now!)
  const { go, stop, start } = useTutorial.getState()
  const s = t.steps[at] ?? null, end = !s
  const card = useRef<HTMLDivElement>(null)
  const service = !!useUi().serviceMode
  const [view, setView] = useState<{ box: TourBox | null; dialog: TourBox | null; seen: Seen; done: boolean; off: boolean; elsewhere: boolean }>({ box: null, dialog: null, seen: 'yes', done: false, off: false, elsewhere: false })
  const [size, setSize] = useState({ w: 340, h: 200, vw: window.innerWidth / pageZoom(), vh: window.innerHeight / pageZoom() })
  const [moved, setMoved] = useState<{ x: number; y: number } | null>(null)
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null)

  useEffect(() => {
    const p = s?.point ? partOf(s.point) : null, began = performance.now()
    let brought: HTMLElement | null = null, doneAt = 0, typed = false, looks = 0, wasDone = false
    const look = (): void => {
      const z = pageZoom(), vw = window.innerWidth / z, vh = window.innerHeight / z, el = findPart(s?.point ?? null), snap = snapNow()
      if (el && el !== brought) { brought = el; el.scrollIntoView({ block: 'nearest', inline: 'nearest' }) }
      const r = el?.getBoundingClientRect(), dialogs = document.querySelectorAll<HTMLElement>('[aria-modal="true"]'), top = dialogs[dialogs.length - 1]
      const l = r ? Math.max(4, r.left / z) : 0, u = r ? Math.max(4, r.top / z) : 0
      const box = r ? { left: l, top: u, width: Math.min(vw - 4, r.right / z) - l, height: Math.min(vh - 4, r.bottom / z) - u } : null
      const d = el && top?.contains(el) ? top.getBoundingClientRect() : null
      const dialog = d ? { left: d.left / z, top: d.top / z, width: d.width / z, height: d.height / z } : null
      const covered = !!el && ((!!top && !top.contains(el)) || under(el, r!))
      const done = !!s?.done && isDone(s.done, snap, step, first)
      // A part can take a moment to show (a page opening), so its absence is only said after a while.
      const seen: Seen = !p || (el && !covered) ? 'yes' : performance.now() - began < 700 ? 'yes' : covered ? 'covered' : 'no'
      setView((o) => {
        const n = { box: covered ? null : box, dialog, seen, done, off: needsRehearsal(t, at) && !snap.rehearsal, elsewhere: !!p?.place && screenNow() !== p.place }
        return sameBox(o.box, n.box) && sameBox(o.dialog, n.dialog) && o.seen === n.seen && o.done === n.done && o.off === n.off && o.elsewhere === n.elsewhere ? o : n
      })
      const c = card.current?.getBoundingClientRect()
      if (c) setSize((o) => (o.w === c.width / z && o.h === c.height / z && o.vw === vw && o.vh === vh ? o : { w: c.width / z, h: c.height / z, vw, vh }))
      if (looks++ === 0) wasDone = done && s?.done?.t !== 'typed' // done before the card came: it waits for Next, so the words can be read
      if (!s?.done || back || wasDone) return
      if (s.done.t === 'typed') {
        // Never on by itself while somebody types: only when the window with the field was closed, or the next field has words too.
        const next = t.steps[at + 1]?.done
        if ((typed && !findPart(s.done.part)) || (done && next?.t === 'typed' && isDone(next, snap, step, first))) go(1)
        typed ||= done
      } else if (!done) doneAt = 0
      else if (!doneAt) doneAt = performance.now()
      else if (performance.now() - doneAt > 900) go(1)
    }
    look()
    const every = setInterval(look, 120)
    return () => clearInterval(every)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps -- a card is made for one step (its key)

  const W = Math.min(340, size.vw - 24)
  const spot = moved ? { left: Math.max(8, Math.min(size.vw - W - 8, moved.x)), top: Math.max(8, Math.min(size.vh - 40, moved.y)) } : end || !view.box ? { left: size.vw - W - 20, top: Math.max(12, size.vh - size.h - 96) } : workCardPlace(view.box, view.dialog, W, size.h, size.vw, size.vh)
  const place = s?.point ? partOf(s.point)?.place : undefined
  const next = TUTORIALS[TUTORIALS.findIndex((x) => x.id === t.id) + 1]
  const rehearsing = useOperator((o) => o.live.rehearsal)
  return (
    <>
      {view.box && !end && <div aria-hidden data-tutorial-frame className="help-frame pointer-events-none fixed z-[70] rounded-lg border-2 border-preview" style={{ top: view.box.top - 3, left: view.box.left - 3, width: view.box.width + 6, height: view.box.height + 6 }} />}
      {/* The press does not take the focus: a field stays ready to type in, and Space stays the key for the next slide. */}
      <div ref={card} role="region" aria-label={`Tutorial: ${t.title}`} data-tutorial={t.id} data-tutorial-step={at} data-tutorial-seen={view.seen} onMouseDown={(e) => { e.preventDefault(); e.stopPropagation() }}
        className="fixed z-[71] overflow-y-auto rounded-xl border border-preview bg-panel text-sm shadow-pop" style={{ width: W, maxHeight: size.vh - 24, ...spot }}>
        <div className="flex cursor-move select-none items-center gap-2 border-b border-line px-3 py-2 text-xs text-muted" title="Drag to move this card"
          onPointerDown={(e) => { if ((e.target as Element).closest('button')) return; e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, ...spot } }}
          onPointerMove={(e) => { const d = drag.current, z = pageZoom(); if (d) setMoved({ x: d.left + (e.clientX - d.x) / z, y: d.top + (e.clientY - d.y) / z }) }} onPointerUp={() => { drag.current = null }}>
          <GraduationCap size={15} aria-hidden className="shrink-0 text-preview" /><span className="min-w-0 flex-1 truncate">{t.title}</span>
          <GripHorizontal size={14} aria-hidden className="shrink-0" />
          <button type="button" aria-label="Stop the tutorial" title="Stop the tutorial" data-tutorial-stop className="rounded-md p-0.5 hover:bg-raised hover:text-ink" onClick={() => { stop(); if (rehearsing) toast('Rehearsal is still on. Leave it before the service.', 'info'); else if (at > 0 && !end) toast(`You can go on at step ${at + 1} later: Help › Guided tutorials.`, 'info') }}><X size={15} /></button>
        </div>
        <div className="p-3">
          {end ? (
            <div data-tutorial-end>
              <p className="mb-1 flex items-center gap-2 text-[15px] font-semibold text-ink"><span className="grid h-6 w-6 place-items-center rounded-full bg-ok/20 text-ok"><Check size={15} aria-hidden /></span> Well done</p>
              <p className="mb-3 text-ink/85">You finished “{t.title}”. Do it again as often as you like.</p>
              {rehearsing && <p className="mb-3 text-xs text-warn">Rehearsal is still on. Leave it before the service.</p>}
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" className={btn} onClick={() => { stop(); openTutorials() }}>All tutorials</button>
                {next && <button type="button" className={`${main} ml-auto`} data-tutorial-next onClick={() => start(next.id)}>Next: {next.title}</button>}
              </div>
            </div>
          ) : (
            <>
              <div className="mb-2 flex items-center gap-1" role="img" aria-label={`Step ${at + 1} of ${t.steps.length}`}>{t.steps.map((_x, i) => <span key={i} className={`h-1 flex-1 rounded-full ${i < at || (i === at && view.done) ? 'bg-ok' : i === at ? 'bg-preview' : 'bg-line'}`} />)}</div>
              <h2 className="mb-1.5 text-[15px] font-semibold text-ink"><span className="text-muted">{at + 1}.</span> {s.title}</h2>
              {at === 0 && t.intro.length > 0 && <div className="text-muted"><GuideText blocks={t.intro} read={openHelp} show={null} /></div>}
              <GuideText blocks={s.blocks} read={openHelp} show={(id) => void showMe(id)} />
              {view.off && <p role="alert" className="mb-2 flex gap-2 rounded-lg border border-warn/50 bg-warn/10 px-2.5 py-1.5 text-xs text-warn"><TriangleAlert size={14} aria-hidden className="mt-0.5 shrink-0" /> Rehearsal is off: what you show now goes to the screens. Turn it on at the top.</p>}
              {!view.done && view.seen !== 'yes' && (
                <div data-tutorial-hint className="mb-2 flex flex-wrap items-center gap-2 text-xs text-warn">
                  <span className="min-w-0 flex-1">{view.seen === 'covered' ? 'A window is in front of it. Close that first.' : service ? 'It may not show in Service mode. Choose Prepare at the top left.' : s.hint || (view.elsewhere ? 'It is on another page.' : 'This button is hidden. Settings › Look › Screen layout brings it back, or go on with Skip.')}</span>
                  {view.seen === 'no' && view.elsewhere && place && place in PLACES && <button type="button" className={btn} data-tutorial-take onClick={() => void openPlace({ place })}>Open <PlacePath place={place} /></button>}
                </div>
              )}
              <div className="mt-1 flex items-center gap-2">
                <button type="button" aria-label="Back" title="Back" className={`${btn} px-2`} disabled={at === 0} style={{ opacity: at === 0 ? 0.4 : 1 }} data-tutorial-back onClick={() => go(-1)}><ArrowLeft size={14} aria-hidden /></button>
                <span role="status" className="ml-1 flex min-w-0 items-center gap-1 text-xs" data-tutorial-status>{!s.done ? '' : view.done ? <><Check size={14} aria-hidden className="text-ok" /> <span className="text-ok">Done</span></> : <span className="text-muted">Waiting for you</span>}</span>
                <button type="button" className={`${!s.done || view.done ? main : btn} ml-auto`} data-tutorial-go onClick={() => go(1)}>{!s.done || view.done ? (at === t.steps.length - 1 ? 'Finish' : 'Next') : 'Skip'}</button>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  )
}
