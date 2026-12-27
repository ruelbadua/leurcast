import { useEffect, useState } from 'react'
import { CircleHelp, Clapperboard, Eye, LayoutGrid, Maximize, Minimize, NotebookPen, PanelBottom, Scan, ZoomIn, ZoomOut } from 'lucide-react'
import { usePresentations } from '../presentationStore'
import * as C from './designCommands'
import { useDesignUi, type DesignView } from './designUi'
import { Bar, IconBtn, Pop } from './ui'

const KEYS: [string, string][] = [
  ['Ctrl+Z / Ctrl+Y', 'Undo / redo'], ['Ctrl+C / X / V', 'Copy, cut, paste (also pictures and words from other apps)'], ['Ctrl+D', 'Duplicate'], ['Alt+drag', 'Drag a copy'], ['Delete', 'Delete'], ['Ctrl+A', 'Pick everything'], ['Shift+click', 'Pick more objects'],
  ['Arrow keys', 'Move a little (Shift: further, Alt: change the size)'], ['Shift+drag a handle', 'Keep the proportions'], ['Ctrl+drag', 'No snapping'], ['Ctrl+G / Ctrl+Shift+G', 'Group / ungroup'], ['Ctrl+] / Ctrl+[', 'Forward / backward (Shift: all the way)'], ['Ctrl+L', 'Lock or unlock'],
  ['Ctrl+B / I / U', 'Bold, italic, underline'], ['T', 'Add text'], ['R / L', 'Add a box / a line'], ['Ctrl+wheel, Ctrl + − / +', 'Zoom'], ['Ctrl+0', 'Fit the slide'], ['Page Up / Down', 'Next and previous on the live screen'], ['Double-click', 'Type in a text box, crop a picture'], ['Escape', 'Leave cropping, a preview or a selection']
]
const VIEWS: [keyof DesignView, string][] = [['snap', 'Snap to guides'], ['grid', 'Grid'], ['margins', 'Safe margins'], ['rulers', 'Rulers'], ['props', 'Properties on the right']]

export function BottomBar({ shownZoom, index, count }: { shownZoom: number; index: number; count: number }) {
  const ui = useDesignUi(), P = usePresentations(), n = C.now()
  const [full, setFull] = useState(!!document.fullscreenElement)
  useEffect(() => { const f = (): void => setFull(!!document.fullscreenElement); document.addEventListener('fullscreenchange', f); return () => document.removeEventListener('fullscreenchange', f) }, [])
  return (
    <div className="@container shrink-0 border-t border-line bg-panel text-xs text-muted" data-bottom-bar><div className="flex items-center gap-1 px-3 py-1 @max-[560px]:gap-0 @max-[560px]:px-1 @max-[460px]:flex-wrap @max-[460px]:justify-center">
      {n && <Pop label="Notes" width={330} className="flex h-8 items-center gap-1.5 rounded-lg px-2 text-ink hover:bg-raised" button={<><NotebookPen size={15} aria-hidden /><span className="@max-[560px]:hidden">Notes</span>{n.slide.notes ? ' •' : ''}</>}>
        <textarea aria-label="Notes of this slide" rows={6} maxLength={2000} readOnly={n.ro} placeholder="Only the operator and the stage screen see these." value={n.slide.notes} onChange={(e) => P.patchSlide(n.slide.id, { notes: e.target.value })} className="resize-y rounded-lg border border-line bg-base p-2 text-sm text-ink" />
      </Pop>}
      <button type="button" aria-label="Timeline" title="Timeline" aria-pressed={ui.view.timeline} onClick={() => ui.toggle('timeline')} data-timeline-button className="flex h-8 items-center gap-1.5 rounded-lg px-2 text-ink hover:bg-raised aria-pressed:bg-preview/20 aria-pressed:text-preview"><Clapperboard size={15} aria-hidden /><span className="@max-[560px]:hidden">Timeline</span></button>
      {ui.notice && !ui.notice.act && <span key={ui.notice.n} role="status" title={ui.notice.text} className={`min-w-0 truncate px-2 @max-[760px]:hidden ${ui.notice.bad ? 'text-live' : 'text-ok'}`}>{ui.notice.text}</span>}
      <span className="ml-auto @max-[460px]:hidden" />
      <Pop label="View" button={<Eye size={16} />} hint="Guides, grid, margins and rulers" width={230}>
        {VIEWS.map(([k, l]) => <label key={k} className="flex items-center justify-between gap-2 text-ink">{l}<input type="checkbox" checked={ui.view[k]} onChange={(e) => ui.toggle(k, e.target.checked)} /></label>)}
      </Pop>
      <Bar />
      <IconBtn label="Zoom out" hint="Zoom out (Ctrl+−)" onClick={() => ui.setZoom(Math.max(10, shownZoom / 1.2))}><ZoomOut size={16} /></IconBtn>
      <input type="range" aria-label="Zoom" min={10} max={200} value={Math.min(200, shownZoom)} onChange={(e) => ui.setZoom(Number(e.target.value))} className="w-28 @max-[760px]:hidden" />
      <IconBtn label="Zoom in" hint="Zoom in (Ctrl++)" onClick={() => ui.setZoom(Math.min(400, shownZoom * 1.2))}><ZoomIn size={16} /></IconBtn>
      <span className="w-10 text-right tabular-nums text-ink" data-zoom>{Math.round(shownZoom)}%</span>
      <IconBtn label="Fit the slide" hint="Fit the slide to the window (Ctrl+0)" on={ui.zoom === 0} onClick={() => ui.setZoom(0)}><Scan size={16} /></IconBtn>
      <Bar />
      <span className="shrink-0 whitespace-nowrap px-1 tabular-nums text-ink">{index + 1} / {count}</span>
      <IconBtn label="Slides along the bottom" on={ui.view.strip && !ui.wall} onClick={() => { ui.setWall(false); ui.toggle('strip') }}><PanelBottom size={16} /></IconBtn>
      <IconBtn label="All slides" hint="See all slides at once" on={ui.wall} onClick={() => ui.setWall(!ui.wall)}><LayoutGrid size={16} /></IconBtn>
      <IconBtn label={full ? 'Leave full screen' : 'Full screen'} onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => undefined)}>{full ? <Minimize size={16} /> : <Maximize size={16} />}</IconBtn>
      <Pop label="Shortcuts" button={<CircleHelp size={16} />} width={430}>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">{KEYS.map(([k, v]) => <div key={k} className="contents"><dt className="font-semibold text-ink">{k}</dt><dd>{v}</dd></div>)}</dl>
      </Pop>
    </div></div>
  )
}
