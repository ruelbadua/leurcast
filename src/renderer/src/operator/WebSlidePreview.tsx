import { useCallback, useEffect, useState } from 'react'
import { Cast, Eye, Globe, Link2, MousePointer2, RotateCw, Volume2, VolumeX } from 'lucide-react'
import { openWebLink } from './WebLinkDialog'
import type { WebControlCommand } from '@shared/webControl'
import { useOperator } from './store'
import { WebControlPad } from './WebControls'
import type { Slide } from '@shared/types'
import { embedUrl, webLabel } from '@shared/web'
import { SlideFrame, Stage } from '../components/OutputView'

/**
 * The selected web slide, live and usable, in the slide view: scroll it, click through a Canva or Google Slides deck, start a
 * video, before (or while) it is on screen. This is the operator's own copy of the page; the audience screen has its own (use the
 * controls under Live to steer that one). Sound is off unless turned on here, and plays on this computer's speakers.
 */
/**
 * Round 110: a web item that is a single web page shows only this preview (no slide card under it, which repeated the same page as a
 * grey placeholder). `status` then marks it as in Preview and/or Live, `onPreview` puts it in Preview, and right-click opens the
 * card's menu (`onContextMenu`).
 */
export interface WebPreviewSole { inPreview: boolean; isLive: boolean; onPreview: () => void; onContextMenu: (e: React.MouseEvent) => void }

export function WebSlidePreview({ slide, w, h, sole }: { slide: Slide; w: number; h: number; sole?: WebPreviewSole }) {
  const web = slide.elements?.find((e) => e.kind === 'web')
  const liveUrl = useOperator((s) => (s.live.black ? null : s.live.current?.elements?.find((e) => e.kind === 'web')?.text ?? null))
  const isLive = !!web && liveUrl === web.text
  const [steer, setSteer] = useState(false) // control the audience screen's page from here
  const [msg, setMsg] = useState<string | null>(null)
  useEffect(() => { if (!isLive) setSteer(false) }, [isLive])
  const send = useCallback(async (c: WebControlCommand) => {
    try { const r = await window.api.web.control(c); setMsg(r.ok ? null : r.message ?? 'That did not reach the page.') } catch (e) { setMsg((e as Error).message) }
  }, [])
  const [interact, setInteract] = useState(true)
  const [sound, setSound] = useState(false)
  const [rev, setRev] = useState(0)
  // Round 102: when the page does not load, say why (instead of an empty box); reloading clears it.
  const [problem, setProblem] = useState<string | null>(null)
  useEffect(() => window.api.web?.onProblem?.((p) => { if (web && webLabel(embedUrl(web.text)) === webLabel(p.url)) setProblem(p.message) }), [web])
  useEffect(() => setProblem(null), [rev, web?.text])
  useEffect(() => () => { void window.api.web?.previewSound(false).catch(() => undefined) }, [])
  useEffect(() => { void window.api.web?.previewSound(sound).catch(() => undefined) }, [sound, rev])
  if (!web) return null
  const tool = 'grid h-9 w-9 place-items-center rounded-lg border shadow-card'
  return (
    <section aria-label="Web page preview" className="mb-4 flex flex-col items-center gap-2" onContextMenu={sole?.onContextMenu} data-web-sole={sole ? '' : undefined}>
      {steer ? (
        <div className="w-full max-w-[880px]"><WebControlPad send={send} onClose={() => setSteer(false)} large /></div>
      ) : (
        <div className="relative w-full max-w-[880px] overflow-hidden rounded-xl border border-line">
          <Stage w={w} h={h} key={rev}>
            <SlideFrame text={slide.text} background={slide.background} format={slide.format} media={slide.media ?? null} elements={slide.elements} w={w} h={h} still={false} />
          </Stage>
          {/* While Interact is off, a clear layer keeps clicks from reaching the page (so a click just selects, as on other slides). */}
          {!interact && <div aria-hidden className="absolute inset-0 cursor-default" />}
          {sole && (sole.inPreview || sole.isLive) && (
            <span className="pointer-events-none absolute left-2 top-2 flex gap-1" data-web-status>
              {sole.isLive && <span className="rounded-sm bg-live px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">Live</span>}
              {sole.inPreview && <span className="rounded-sm bg-preview px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-onaccent">Preview</span>}
            </span>
          )}
        </div>
      )}
      {msg && steer && <p role="status" className="text-xs text-warn">{msg}</p>}
      {problem && !steer && <p role="alert" data-web-problem className="max-w-[880px] text-center text-xs text-warn">{problem} Check the address with Edit link, then Reload.</p>}
      <div className="flex items-center gap-2" role="toolbar" aria-label="Web page preview controls">
        <span className="mr-1 flex items-center gap-1.5 text-xs text-muted"><Globe size={13} aria-hidden className="text-preview" />{webLabel(web.text)}</span>
        {sole && !sole.inPreview && !steer && <button className="flex h-9 items-center gap-1.5 rounded-lg border border-preview bg-preview px-3 text-sm font-semibold text-onaccent shadow-card hover:brightness-110" data-web-to-preview title="Put this web page in the Preview monitor, ready for Go Live" onClick={sole.onPreview}><Eye size={15} aria-hidden /> Put in Preview</button>}
        {!steer && <button className="flex h-9 items-center gap-1.5 rounded-lg border border-line bg-raised px-3 text-sm text-ink shadow-card hover:border-muted" title="Change the address of this web page" data-edit-link onClick={() => openWebLink(slide)}><Link2 size={15} aria-hidden /> Edit link</button>}
        {!steer && <button className={`${tool} ${sound ? 'border-preview bg-preview text-onaccent' : 'border-line bg-raised text-ink'}`} aria-pressed={sound} aria-label={sound ? 'Turn the preview sound off' : 'Turn the preview sound on'}
          title={sound ? 'Preview sound on (this computer’s speakers)' : 'Preview sound off'} onClick={() => setSound(!sound)}>{sound ? <Volume2 size={16} /> : <VolumeX size={16} />}</button>}
        {!steer && <button className={`${tool} border-line bg-raised text-ink`} aria-label="Reload the preview" title="Reload the page in the preview" onClick={() => setRev((r) => r + 1)}><RotateCw size={16} /></button>}
        <button className={`flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm shadow-card disabled:opacity-45 ${steer ? 'border-live bg-live text-white' : 'border-line bg-raised text-ink'}`} aria-pressed={steer} disabled={!isLive}
          title={isLive ? (steer ? 'Back to this computer’s own copy of the page' : 'Control the page on the audience screen from here, without a mouse pointer showing there') : 'Put this web page live first, then control it from here'}
          onClick={() => setSteer(!steer)}><Cast size={15} /> {steer ? 'Controlling the audience screen' : 'Control the audience screen'}</button>
        {!steer && <button className={`${tool} ${interact ? 'border-preview bg-preview text-onaccent' : 'border-line bg-raised text-ink'}`} aria-pressed={interact} aria-label="Use the page with the mouse"
          title={interact ? 'Interact on: click, scroll and type on the page' : 'Interact off: the page is a picture'} onClick={() => setInteract(!interact)}><MousePointer2 size={16} /></button>}
      </div>
    </section>
  )
}
