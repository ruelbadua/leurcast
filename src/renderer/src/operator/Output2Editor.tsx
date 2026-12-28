import { Columns2, Eye, Images, Layers, MonitorSmartphone, SquareDashed, Type } from 'lucide-react'
import { useState, type CSSProperties } from 'react'
import { DEFAULT_KEY_STYLE, isKeyLook, OUTPUT2_LOOKS, type KeyStyle, type Output2Look } from '@shared/output2'
import { DEFAULT_FORMAT } from '@shared/format'
import { Backdrop, SlideText, Stage, Watermark } from '../components/OutputView'
import { KeyWords, PlainWords } from '../components/PlainWords'
import { ed, EditorShell, Slider } from './EditorShell'
import { CanvasGuides, GuidesToggle } from './CanvasGuides'
import { KeyStyleRows } from './OutputMappingCards'
import { ScreenEditorActions, ScreenEditorSubtitle, ScreenPanel } from './ScreenPanel'
import { useOperator } from './store'

const SAMPLE = 'Amazing grace, how sweet the sound\nThat saved a wretch like me'
const LOOK_ICONS: Record<Output2Look, typeof Eye> = { mirror: Eye, slides: Images, words: Type, fill: Layers, key: SquareDashed, keyFill: Columns2 }

/** Sample words as the fill or the key draws them (the same rules as the second screen, with sample text). */
function KeySample({ w, h, ks, matte }: { w: number; h: number; ks: KeyStyle; matte: boolean }) {
  return (
    <div style={{ position: 'absolute', inset: 0, width: w, height: h, background: '#000', overflow: 'hidden' }}>
      <div style={{ position: 'absolute', inset: 0, filter: matte ? 'brightness(0) invert(1)' : undefined }}><KeyWords words={SAMPLE} w={w} h={h} ks={ks} altColor="#ffe08a" /></div>
    </div>
  )
}

/** What the second screen looks like with each look, drawn with sample words over a sample background. */
export function Output2Sample({ look, w, h, wordsScale, ks }: { look: Output2Look; w: number; h: number; wordsScale: number; ks: KeyStyle }) {
  const settings = useOperator((s) => s.settings)
  if (look === 'words') return <PlainWords words={SAMPLE} w={w} h={h} scale={wordsScale} altColor="#ffe08a" />
  if (look === 'fill' || look === 'key') return <KeySample w={w} h={h} ks={ks} matte={look === 'key'} />
  if (look === 'keyFill') return (
    <>
      <div style={{ position: 'absolute', left: 0, top: 0, width: w / 2, height: h, overflow: 'hidden' }}><KeySample w={w / 2} h={h} ks={ks} matte={false} /></div>
      <div style={{ position: 'absolute', left: w / 2, top: 0, width: w / 2, height: h, overflow: 'hidden' }}><KeySample w={w / 2} h={h} ks={ks} matte /></div>
    </>
  )
  return (
    <div style={{ position: 'relative', width: w, height: h }}>
      <Backdrop color="#14233f" media={{ assetId: 0, kind: 'motion', motion: 'sunset-horizon', dim: 25, fit: 'cover' }} w={w} h={h} />
      <SlideText text={SAMPLE} format={{ ...DEFAULT_FORMAT, bold: true, shadow: true }} w={w} h={h} />
      {look === 'mirror' && <>
        <Watermark cfg={settings.watermark} />
        <div style={{ position: 'absolute', left: '6%', right: '6%', bottom: '4%', padding: `${h * 0.012}px ${w * 0.015}px`, background: 'rgba(0,0,0,.72)', color: '#fff', fontSize: h * 0.032, fontFamily: '"Segoe UI", "Nirmala UI", "Malgun Gothic", "Microsoft YaHei", system-ui, sans-serif', borderRadius: h * 0.01 }}>Welcome! Coffee in the hall after the service.</div>
      </>}
    </div>
  )
}

/**
 * Round 58: the Second Screen editor, in the same style as the Audience and Stage editors. Pick what the screen shows (a card for each
 * look, with a preview), set the text size or the fill-and-key style, and choose the display, with the screen's own name at the top.
 */
export function Output2Editor() {
  const { settings, saveSetting, setDialog } = useOperator()
  const o2 = settings.output2
  const ks = o2.key ?? DEFAULT_KEY_STYLE
  const [guides, setGuides] = useState(false)
  const { outputWidth: W, outputHeight: H } = settings
  const look = OUTPUT2_LOOKS.find((l) => l.id === o2.look) ?? OUTPUT2_LOOKS[0]
  const setLook = (id: Output2Look): void => void saveSetting('output2', { ...o2, look: id })
  return (
    <EditorShell title="Second Screen" icon={<MonitorSmartphone size={17} />} onClose={() => setDialog(null)} responsive
      subtitle={<ScreenEditorSubtitle kind="output2" />} headerExtra={<ScreenEditorActions kind="output2" />}
      footer={<><span className="text-xs text-muted">Video plays on both screens in step; sound comes only from the main audience screen. Rehearsal holds both screens.</span><button className={`${ed.primary} ml-auto`} onClick={() => setDialog(null)}>Done</button></>}>
      <aside aria-label="What the second screen shows" className="flex w-full shrink-0 flex-col gap-3 border-b border-line bg-panel p-4 lg:w-[clamp(256px,23%,320px)] lg:overflow-auto lg:border-b-0 lg:border-r">
        <h3 className={ed.section}>What it shows</h3>
        <div role="radiogroup" aria-label="Second screen look" className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1">
          {OUTPUT2_LOOKS.map((l) => {
            const Icon = LOOK_ICONS[l.id]
            const on = o2.look === l.id
            return (
              <button key={l.id} role="radio" aria-checked={on} onClick={() => setLook(l.id)} data-output2-look={l.id}
                className={`flex items-start gap-3 rounded-xl border p-2.5 text-left transition-colors ${on ? 'border-preview bg-preview/10' : 'border-line bg-raised hover:border-muted'}`}>
                <span className="relative block w-20 shrink-0 lg:w-14 2xl:w-20 overflow-hidden rounded-md border border-line" style={{ aspectRatio: `${W} / ${H}` }}>
                  <Stage w={W} h={H}><Output2Sample look={l.id} w={W} h={H} wordsScale={o2.wordsScale} ks={ks} /></Stage>
                </span>
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5 text-sm font-medium text-ink"><Icon size={14} aria-hidden className={`shrink-0 ${on ? 'text-preview' : 'text-muted'}`} />{l.label}</span>
                  <span className="block text-xs text-muted">{l.hint}</span>
                </span>
              </button>
            )
          })}
        </div>
      </aside>

      <main className="flex min-w-0 flex-1 flex-col gap-3 p-4 lg:overflow-auto">
        <div className="flex flex-wrap items-center gap-2" role="toolbar" aria-label="Preview">
          <span className={ed.section}>Preview</span>
          <span className="text-xs tabular-nums text-muted">{W} × {H}</span>
          <GuidesToggle on={guides} onChange={setGuides} />
          <span className="ml-auto text-xs text-muted">Look: <b className="text-ink">{look.label}</b></span>
        </div>
        <div className="fit-room"><div aria-label="Second screen preview" className="fit-box relative overflow-hidden rounded-xl border border-line bg-black" style={{ aspectRatio: `${W} / ${H}`, '--fit': W / H } as CSSProperties} data-output2-preview>
          <Stage w={W} h={H}><Output2Sample look={o2.look} w={W} h={H} wordsScale={o2.wordsScale} ks={ks} /></Stage>
          {guides && <CanvasGuides />}
        </div></div>
        <p className="text-xs text-muted">Sample words. The real screen shows what is live, with the look chosen here.</p>
        <ScreenPanel kind="output2" variant="placement" />
      </main>

      <aside aria-label="Look settings" className="flex w-full shrink-0 flex-col gap-4 border-t border-line bg-panel p-4 lg:w-[clamp(256px,23%,320px)] lg:overflow-auto lg:border-l lg:border-t-0">
        <div className="flex flex-col gap-3 rounded-xl border border-line bg-base/60 p-3">
          <h3 className="text-sm font-semibold text-ink">{look.label}</h3>
          <p className="text-xs text-muted">{look.hint}.</p>
          {o2.look === 'words' && <Slider label="Text size" value={o2.wordsScale} min={60} max={200} step={10} unit="%" onChange={(v) => void saveSetting('output2', { ...o2, wordsScale: v })} />}
          {(o2.look === 'words' || isKeyLook(o2.look)) && <p className="text-xs text-muted">Words that are too long for this size become smaller by themselves, so nothing is cut off.</p>}
          {(o2.look === 'mirror' || o2.look === 'slides') && <p className="text-xs text-muted">The words follow the audience layout and each song’s theme. Change where they go in the Audience Display editor.</p>}
          {(o2.look === 'mirror' || o2.look === 'slides') && <button className={ed.btn} onClick={() => setDialog('editAudience')}>Open the Audience Display editor</button>}
        </div>
        {isKeyLook(o2.look) && <div className="text-xs text-muted"><KeyStyleRows settings={settings} saveSetting={saveSetting} /></div>}
      </aside>
    </EditorShell>
  )
}
