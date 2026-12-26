import { useState } from 'react'
import {
  AlignCenter, AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignHorizontalSpaceAround, AlignLeft, AlignRight, AlignStartHorizontal, AlignStartVertical, AlignVerticalSpaceAround, ArrowDown,
  ArrowDownToLine, ArrowUp, ArrowUpToLine, Baseline, Bold, CaseSensitive, Check, Clipboard, Copy, CopyPlus, Crop, Ellipsis, Eye, FlipHorizontal2, Group, ImageIcon, ImageMinus, PersonStanding, Italic, List, Lock, Minus, Paintbrush, Palette, Plus,
  Scissors, Shapes, SlidersHorizontal, Sparkles, SquareStack, Strikethrough, Trash2, Underline, Ungroup, UnfoldVertical, Unlock, WandSparkles
} from 'lucide-react'
import { MAX_FONT_SCALE, MIN_FONT_SCALE, resolveFormat } from '@shared/format'
import { orderElements } from '@shared/slideEdit'
import type { SlideElement } from '@shared/types'
import { ed, Slider } from '../EditorShell'
import { FloatingMenu, MenuDivider, menuDanger, MenuIcon, menuItem } from '../FloatingMenu'
import { FontPicker } from '../FontPicker'
import { NumberBox } from '../NumberBox'
import { BorderControls, FillControls, FilterControls, LineControls, ShadowControls, ShapePicker } from '../ObjectControls'
import { usePresentations } from '../presentationStore'
import { FRAME_SHAPES } from '@shared/designLibrary'
import { fillBackground } from '@shared/design'
import { askName } from '../prompt'
import * as C from './designCommands'
import { useDesignUi } from './designUi'
import { Bar, Colours, Dot, glass, IconBtn, Pop, tool, toolText } from './ui'
import { TextEffects } from './TextEffects'

const keep = (el: SlideElement): boolean => el.kind === 'shape' && (el.shape === 'line' || el.shape === 'icon')

/** Lining up, spreading out and the order of the layers. */
export function PositionControls({ many }: { many: number }) {
  const [slide, setSlide] = useState(false)
  const row = 'grid grid-cols-6 gap-1'
  const A = (to: Parameters<typeof C.align>[0], label: string, icon: React.ReactNode) => <IconBtn key={to} label={label} onClick={() => C.align(to, many < 2 || slide)}>{icon}</IconBtn>
  return (
    <div className="flex flex-col gap-2 text-xs text-muted">
      <div className="flex items-center justify-between gap-2">
        <span>{many > 1 && !slide ? 'Line up with each other' : 'Line up with the slide'}</span>
        {many > 1 && <label className="flex items-center gap-1.5"><input type="checkbox" checked={slide} onChange={(e) => setSlide(e.target.checked)} /> Slide</label>}
      </div>
      <div className={row}>
        {A('left', 'Align left', <AlignStartVertical size={16} />)}{A('center', 'Centre across', <AlignCenterVertical size={16} />)}{A('right', 'Align right', <AlignEndVertical size={16} />)}
        {A('top', 'Align top', <AlignStartHorizontal size={16} />)}{A('middle', 'Centre up and down', <AlignCenterHorizontal size={16} />)}{A('bottom', 'Align bottom', <AlignEndHorizontal size={16} />)}
      </div>
      {many > 2 && (
        <div className="grid grid-cols-2 gap-1.5">
          <button type="button" className="flex items-center justify-center gap-1.5 rounded-lg border border-line bg-raised py-1.5 text-ink hover:border-muted" onClick={() => C.distribute('x')}><AlignHorizontalSpaceAround size={14} aria-hidden /> Even across</button>
          <button type="button" className="flex items-center justify-center gap-1.5 rounded-lg border border-line bg-raised py-1.5 text-ink hover:border-muted" onClick={() => C.distribute('y')}><AlignVerticalSpaceAround size={14} aria-hidden /> Even down</button>
        </div>
      )}
      <span>Layers</span>
      <div className="grid grid-cols-4 gap-1">
        <IconBtn label="Bring to front" hint="Bring to front (Ctrl+Shift+])" onClick={() => C.order('front')}><ArrowUpToLine size={16} /></IconBtn>
        <IconBtn label="Bring forward" hint="Bring forward (Ctrl+])" onClick={() => C.order('forward')}><ArrowUp size={16} /></IconBtn>
        <IconBtn label="Send backward" hint="Send backward (Ctrl+[)" onClick={() => C.order('backward')}><ArrowDown size={16} /></IconBtn>
        <IconBtn label="Send to back" hint="Send to back (Ctrl+Shift+[)" onClick={() => C.order('back')}><ArrowDownToLine size={16} /></IconBtn>
      </div>
    </div>
  )
}

/** The toolbar over the slide. It changes with what is picked, so only what can be used is shown. */
export function ContextToolbar() {
  const pres = usePresentations((s) => s.pres)!
  const ui = useDesignUi()
  usePresentations((s) => s.selectedIds)
  const n = C.now()
  if (!n) return null
  const els = n.picked, el = els[els.length - 1]
  const shell = (children: React.ReactNode) => <div role="toolbar" aria-label="Selected object" data-context-toolbar className={`${glass} flex max-w-full flex-wrap items-center justify-center gap-px px-1.5 py-1`}>{children}</div>
  if (n.ro) return shell(<span className="px-2 py-1.5 text-xs text-muted">Built-in template (read only). Duplicate it to edit a copy.</span>)
  if (ui.crop) return shell(<><span className="px-2 text-xs text-muted">Drag the edges to crop, or the picture to move it inside the frame.</span><button type="button" className="rounded-lg px-2.5 py-1.5 text-xs text-ink hover:bg-raised" onClick={() => { C.uncrop(ui.crop!); ui.setCrop(null) }}>Whole picture</button><button type="button" className="flex items-center gap-1 rounded-lg bg-preview px-3 py-1.5 text-xs font-semibold text-onaccent" onClick={() => ui.setCrop(null)}><Check size={14} aria-hidden /> Done</button></>)
  if (!el) return shell(<>
    <button type="button" className={toolText} onClick={() => ui.setTab('background')}><Dot c={n.slide.background ?? pres.background} /> Background</button>
    <button type="button" className={toolText} onClick={() => ui.setTab('styles')}><Palette size={15} aria-hidden /> Colours and fonts</button>
    <Bar />
    <button type="button" className={toolText} onClick={() => ui.setTab('animate')}><Sparkles size={15} aria-hidden /> Animate slide</button>
  </>)
  const one = els.length === 1, texts = els.filter((e) => e.kind === 'text'), shapes = els.filter((e) => e.kind === 'shape')
  const allText = texts.length === els.length, allShape = shapes.length === els.length
  const f = resolveFormat(pres.format, (allText ? el : texts[0])?.format)
  const bold = (f.weight ?? (f.bold ? 700 : 400)) >= 600
  const solid = el.fill?.type === 'solid' ? el.fill.color : el.fill?.type === 'gradient' ? el.fill.from : '#3aa6ff'
  return shell(<>
    {allText && <>
      <FontPicker value={f.fontFamily} onChange={(v) => C.setFormat({ fontFamily: v })} className="w-[124px]" />
      <span className="flex items-center rounded-lg border border-line">
        <IconBtn label="Smaller text" hint="Smaller (Ctrl+Shift+,)" onClick={() => C.setFormat({ fontScale: Math.max(MIN_FONT_SCALE, f.fontScale - (f.fontScale > 200 ? 20 : 5)) })}><Minus size={13} /></IconBtn>
        <NumberBox label="Text size" value={f.fontScale} min={MIN_FONT_SCALE} max={MAX_FONT_SCALE} unit="%" onChange={(v) => C.setFormat({ fontScale: v })} />
        <IconBtn label="Larger text" hint="Larger (Ctrl+Shift+.)" onClick={() => C.setFormat({ fontScale: Math.min(MAX_FONT_SCALE, f.fontScale + (f.fontScale >= 200 ? 20 : 5)) })}><Plus size={13} /></IconBtn>
      </span>
      <Pop label="Text colour" width={250} button={<span className="flex flex-col items-center"><Baseline size={15} /><span aria-hidden className="h-1 w-4 rounded-sm" style={{ background: f.color, outline: '1px solid rgb(128 128 128 / .5)' }} /></span>}><Colours label="Text colour" value={f.color} onChange={(c) => C.setFormat({ color: c })} /></Pop>
      <IconBtn label="Bold" hint="Bold (Ctrl+B)" on={bold} onClick={() => C.setFormat({ bold: !bold, weight: bold ? 400 : 700 })}><Bold size={15} /></IconBtn>
      <IconBtn label="Italic" hint="Italic (Ctrl+I)" on={!!f.italic} onClick={() => C.setFormat({ italic: !f.italic })}><Italic size={15} /></IconBtn>
      <IconBtn label="Underline" hint="Underline (Ctrl+U)" on={!!f.underline} onClick={() => C.setFormat({ underline: !f.underline })}><Underline size={15} /></IconBtn>
      <IconBtn label="Strike through" on={!!f.strike} onClick={() => C.setFormat({ strike: !f.strike })}><Strikethrough size={15} /></IconBtn>
      <IconBtn label="Capitals" hint="Capitals: as typed, ALL CAPITALS, Each Word" on={!!f.caps && f.caps !== 'none'} onClick={() => C.setFormat({ caps: f.caps === 'upper' ? 'title' : f.caps === 'title' ? 'none' : 'upper' })}><CaseSensitive size={17} /></IconBtn>
      <IconBtn label="Alignment" hint={`Lines: ${f.align}. Click to change`} onClick={() => C.setFormat({ align: f.align === 'left' ? 'center' : f.align === 'center' ? 'right' : 'left', justify: false })}>{f.align === 'left' ? <AlignLeft size={15} /> : f.align === 'right' ? <AlignRight size={15} /> : <AlignCenter size={15} />}</IconBtn>
      <IconBtn label="List" hint="Bulleted, numbered or no list" on={!!f.list && f.list !== 'none'} onClick={() => C.setFormat({ list: f.list === 'bullet' ? 'number' : f.list === 'number' ? 'none' : 'bullet' })}><List size={15} /></IconBtn>
      <Pop label="Spacing" button={<UnfoldVertical size={15} />}>
        <Slider exact label="Letter spacing" value={f.letterSpacing ?? 0} min={-10} max={50} reset={0} onChange={(v) => C.setFormat({ letterSpacing: v })} />
        <Slider exact label="Line spacing" value={Math.round(f.lineHeight * 100)} min={80} max={250} step={5} unit="%" onChange={(v) => C.setFormat({ lineHeight: v / 100 })} />
      </Pop>
      <Pop label="Text effects" width={300} className={toolText} button="Effects"><TextEffects el={el} f={f} /></Pop>
    </>}
    {allShape && <>
      <Pop label="Fill" width={280} button={<Dot c={fillBackground(el.fill)} />} hint="Fill colour">
        {el.fill?.type !== 'image' && el.fill?.type !== 'video' && el.fill?.type !== 'camera' && <Colours label="Colour" value={solid} onChange={(c) => C.setFill({ type: 'solid', color: c })} />}
        <FillControls fill={el.fill} plain={els.some(keep)} onChange={C.setFill} />
      </Pop>
      {one && !keep(el) && <Pop label="Shape" width={290} button={<Shapes size={16} />}><ShapePicker value={el.shape} onChange={(s) => C.setPicked({ shape: s })} /></Pop>}
      {els.every(keep) ? <Pop label="Line" button={<Minus size={16} strokeWidth={3} />}><LineControls el={el} onChange={(line) => C.setPicked({ line })} /></Pop>
        : <Pop label="Border" button={<span aria-hidden className="h-4 w-4 rounded-sm border-2" style={{ borderColor: el.fx?.borderW ? el.fx.borderColor ?? '#fff' : 'rgb(var(--c-muted))' }} />}><BorderControls el={el} onChange={C.setFx} /></Pop>}
    </>}
    {one && el.kind === 'image' && <>
      <button type="button" className={toolText} onClick={() => C.replacePicture()}><ImageIcon size={15} aria-hidden /> {el.assetId ? 'Replace' : 'Choose'}</button>
      <button type="button" disabled={!el.assetId} className={toolText} onClick={() => C.startCrop(el.id)}><Crop size={15} aria-hidden /> Crop</button>
      <Pop label="Picture shape" width={290} button={<Shapes size={16} />}><ShapePicker value={el.shape} only={FRAME_SHAPES} onChange={(s) => C.setPicked({ shape: s === 'rect' ? undefined : s })} /></Pop>
      <Pop label="Filters" width={300} button={<SlidersHorizontal size={16} />}><FilterControls el={el} onChange={C.setFx} /></Pop>
      <IconBtn label="Mirror" on={!!el.fx?.flipH} onClick={() => C.setFx({ flipH: !el.fx?.flipH })}><FlipHorizontal2 size={16} /></IconBtn>
      <Pop label="Remove the background" disabled={!el.assetId} button={<ImageMinus size={16} />}>{(close) => <RemoveBackground done={close} />}</Pop>
    </>}
    {!one && <IconBtn label={els.every((e) => e.groupId && e.groupId === el.groupId) ? 'Ungroup' : 'Group'} hint="Group (Ctrl+G) or ungroup (Ctrl+Shift+G)" onClick={() => (els.every((e) => e.groupId && e.groupId === el.groupId) ? C.ungroup() : C.group())}>{els.every((e) => e.groupId && e.groupId === el.groupId) ? <Ungroup size={16} /> : <Group size={16} />}</IconBtn>}
    <Bar />
    <Pop label="Transparency" button={<span aria-hidden className="h-4 w-4 rounded-sm" style={{ background: 'repeating-conic-gradient(rgb(var(--c-muted)) 0% 25%, transparent 0% 50%) 50% / 8px 8px' }} />}>
      <Slider exact label="Transparency" value={100 - (el.fx?.opacity ?? 100)} min={0} max={95} unit="%" onChange={(v) => C.setFx({ opacity: 100 - v })} />
    </Pop>
    {!allText && <Pop label="Shadow and glow" button={<SquareStack size={16} />}><ShadowControls el={el} onChange={C.setFx} /></Pop>}
    <button type="button" aria-pressed={ui.tab === 'animate'} className={toolText} onClick={() => ui.setTab('animate')}><Sparkles size={15} aria-hidden /> Animate</button>
    <Pop label="Position" className={toolText} button="Position"><PositionControls many={els.length} /></Pop>
    <IconBtn label="Copy look" hint="Copy this look, then pick other objects and press again" on={C.hasLook()} onClick={() => (C.hasLook() ? C.pasteLook() : C.copyLook())}><Paintbrush size={15} /></IconBtn>
  </>)
}

export function RemoveBackground({ done }: { done: () => void }) {
  const [v, setV] = useState(32)
  return <>
    <button type="button" data-cut-person className="flex items-center justify-center gap-1.5 rounded-lg bg-preview py-2 font-semibold text-onaccent" onClick={() => { done(); void C.removeBackground('person') }}><PersonStanding size={15} aria-hidden /> Cut out the person</button>
    <p>Keeps the people and takes the rest away, also in a busy room. Best with a person in the front, seen from the waist up. It is done on this computer.</p>
    <hr className="border-line" />
    <p>For logos, drawings and pictures on one colour (white, green):</p>
    <Slider exact label="Strength" value={v} min={6} max={110} onChange={setV} />
    <button type="button" className={`${ed.btn} justify-center`} onClick={() => { done(); void C.removeBackground(v) }}><WandSparkles size={14} aria-hidden /> Remove the plain colour</button>
  </>
}

/** The small bar that sits on the picked object: what is needed most. */
export function MiniBar({ onMore }: { onMore: (at: { rect: DOMRect }) => void }) {
  usePresentations((s) => s.selectedIds)
  const n = C.now()
  if (!n || n.picked.length === 0) return null
  const locked = n.picked.every((e) => e.locked)
  return (
    <div role="toolbar" aria-label="Quick actions" data-mini-bar className="flex items-center gap-0.5 rounded-full border border-line bg-panel/95 px-1.5 py-0.5 shadow-pop backdrop-blur-sm">
      {n.picked.length > 1 && <IconBtn label="Group" hint="Group (Ctrl+G)" onClick={C.group}><Group size={15} /></IconBtn>}
      <IconBtn label={locked ? 'Unlock' : 'Lock'} hint={locked ? 'Unlock' : 'Lock: it cannot be moved or changed by accident'} on={locked} onClick={() => C.lock()}>{locked ? <Lock size={15} /> : <Unlock size={15} />}</IconBtn>
      <IconBtn label="Duplicate" hint="Duplicate (Ctrl+D)" onClick={C.duplicate}><CopyPlus size={15} /></IconBtn>
      <IconBtn label="Delete" hint="Delete" disabled={locked} onClick={C.remove}><Trash2 size={15} /></IconBtn>
      <button type="button" aria-label="More" title="More" className={tool} onClick={(e) => onMore({ rect: e.currentTarget.getBoundingClientRect() })}><Ellipsis size={16} /></button>
    </div>
  )
}

/** The right-click menu: for the picked objects, or for the empty slide. */
export function ObjectMenu({ anchor, onClose }: { anchor: { x: number; y: number } | { rect: DOMRect }; onClose: () => void }) {
  const n = C.now()
  if (!n) return null
  const el = n.picked[n.picked.length - 1], many = n.picked.length > 1
  const inFront = el && orderElements(n.slide.elements, n.ids, 'front').every((e, i) => e === n.slide.elements[i])
  const item = (label: string, icon: React.ReactNode, run: () => void, o: { key?: string; off?: boolean; danger?: boolean } = {}) => (
    <button key={label} type="button" role="menuitem" disabled={o.off || (n.ro && label !== 'Copy')} className={`${menuItem} ${o.danger ? menuDanger : ''}`} style={{ paddingTop: 4, paddingBottom: 4 }} onClick={() => { onClose(); run() }}>
      <MenuIcon tone={o.danger ? 'danger' : 'muted'}>{icon}</MenuIcon><span className="flex-1">{label}</span>{o.key && <kbd className="text-[11px] text-muted">{o.key}</kbd>}
    </button>
  )
  const s = 14
  return (
    <FloatingMenu anchor={anchor} onClose={onClose} label="Object" width={250}>
      {el ? <>
        {item('Copy', <Copy size={s} />, () => { if (!document.execCommand('copy')) C.copy() }, { key: 'Ctrl+C' })}
        {item('Cut', <Scissors size={s} />, () => { C.copy(undefined, true) }, { key: 'Ctrl+X' })}
        {item('Paste', <Clipboard size={s} />, C.pasteClip, { key: 'Ctrl+V', off: !C.hasClip() })}
        {item('Duplicate', <CopyPlus size={s} />, C.duplicate, { key: 'Ctrl+D' })}
        {item('Delete', <Trash2 size={s} />, C.remove, { key: 'Del', danger: true, off: n.picked.every((e) => e.locked) })}
        <MenuDivider />
        {many && !n.picked.every((e) => e.groupId && e.groupId === el.groupId) && item('Group', <Group size={s} />, C.group, { key: 'Ctrl+G' })}
        {n.picked.some((e) => e.groupId) && item('Ungroup', <Ungroup size={s} />, C.ungroup, { key: 'Ctrl+Shift+G' })}
        {item('Bring to front', <ArrowUpToLine size={s} />, () => C.order('front'), { off: !!inFront })}
        {item('Send to back', <ArrowDownToLine size={s} />, () => C.order('back'))}
        {item(n.picked.every((e) => e.locked) ? 'Unlock' : 'Lock', n.picked.every((e) => e.locked) ? <Unlock size={s} /> : <Lock size={s} />, () => C.lock(), { key: 'Ctrl+L' })}
        {item('Hide', <Eye size={s} />, () => C.hide(n.ids))}
        <MenuDivider />
        {el.kind === 'image' && !many && item('Replace picture…', <ImageIcon size={s} />, () => C.replacePicture())}
        {el.kind === 'image' && !many && item('Crop', <Crop size={s} />, () => C.startCrop(el.id), { off: !el.assetId || !!el.locked })}
        {item('Copy look', <Paintbrush size={s} />, C.copyLook, { off: many })}
        {C.hasLook() && item('Paste look', <Paintbrush size={s} />, C.pasteLook)}
        {item('Animate…', <Sparkles size={s} />, () => useDesignUi.getState().setTab('animate'))}
        {item('Save to My elements…', <Plus size={s} />, () => void askName({ title: 'Save to My elements', label: 'Name', initial: 'My element', confirm: 'Save' }).then((v) => { if (v?.trim()) void C.saveElements(v.trim()) }))}
      </> : <>
        {item('Paste', <Clipboard size={s} />, C.pasteClip, { key: 'Ctrl+V', off: !C.hasClip() })}
        {item('Select all', <Check size={s} />, C.selectAll, { key: 'Ctrl+A' })}
        <MenuDivider />
        {item('Change background', <Palette size={s} />, () => useDesignUi.getState().setTab('background'))}
        {item('Save slide to My designs…', <Plus size={s} />, () => void askName({ title: 'Save to My designs', label: 'Name', initial: n.slide.name, confirm: 'Save' }).then((v) => { if (v?.trim()) void C.saveDesign(v.trim()) }))}
      </>}
    </FloatingMenu>
  )
}
