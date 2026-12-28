import { useEffect, useState, type ReactNode } from 'react'
import { Film, Image as ImageIcon, Play, Type, Upload } from 'lucide-react'
import type { MediaAsset, MediaImportResult, MessageDef, Slide } from '@shared/types'
import { DEFAULT_FORMAT } from '@shared/format'
import { DEFAULT_MESSAGE } from '@shared/overlays'
import { useOverlays } from './overlayStore'
import { mediaUrl } from '../components/OutputView'
import { btn, field } from './controlUi'
import { useMedia } from './mediaStore'
import { useOperator } from './store'

/**
 * Round 67: Quick show. Type some words, or pick a photo or a video, and it is on the live screen at once, without adding it
 * to the service first (an announcement nobody planned, a photo from the youth camp, a video someone just sent).
 * It goes live like a Bible verse from the library: off the service flow, so "Back to the service" brings the service back.
 */
export type QuickKind = 'text' | 'photo' | 'video'
export interface QuickItem { kind: QuickKind; label: string; slide?: Slide; lower?: MessageDef; asset?: Pick<MediaAsset, 'id' | 'name'> }

let n = 0
const qid = (): string => `quick-${Date.now().toString(36)}-${(++n).toString(36)}`

/** Round 68: text sizes (percent of the usual size). */
export const QUICK_SIZES: { label: string; scale: number }[] = [{ label: 'Small', scale: 75 }, { label: 'Normal', scale: 100 }, { label: 'Large', scale: 140 }, { label: 'Huge', scale: 190 }]

/** A slide with the words on a plain colour (the screen's usual text look, bigger or smaller when asked). */
export function quickTextSlide(text: string, background: string, scale = 100): Slide {
  return { id: qid(), text: text.trim(), background, label: 'Quick show', ...(scale !== 100 ? { format: { ...DEFAULT_FORMAT, fontScale: scale } } : {}) }
}

/** Round 68: the one quick lower third (a strip at the bottom over whatever is live); showing another replaces it. */
export const QUICK_LOWER_ID = 'quick-lower'
/** Round 75: how long the lower third stays (0 = until hidden), like the phone's 20-second announcements. */
export const QUICK_HIDE_AFTER: { label: string; sec: number }[] = [
  { label: 'Until I hide it', sec: 0 }, { label: '10 seconds', sec: 10 }, { label: '20 seconds', sec: 20 }, { label: '30 seconds', sec: 30 },
  { label: '1 minute', sec: 60 }, { label: '2 minutes', sec: 120 }, { label: '5 minutes', sec: 300 }
]
let hideAfterMemory = 0 // kept while the app is open, like the recent items
export function quickLowerThird(text: string, background: string, scale = 100, scroll = false, hideSec = 0): MessageDef {
  return {
    ...DEFAULT_MESSAGE, id: QUICK_LOWER_ID, name: 'Quick show', text: text.trim().replace(/\s*\n\s*/g, scroll ? '  •  ' : '\n').slice(0, 500),
    target: 'audience', position: 'lower', autoHideSec: Math.min(3600, Math.max(0, Math.round(hideSec))), scroll, fontScale: Math.min(300, Math.max(40, Math.round(scale))), color: '#ffffff', background, opacity: 85
  }
}

/** A photo filling the screen ('contain' keeps all of it, with bars; 'cover' fills the screen and trims the edges). */
export function quickPhotoSlide(asset: Pick<MediaAsset, 'id' | 'name'>, fit: 'contain' | 'cover'): Slide {
  return { id: qid(), text: '', background: '#000000', media: { assetId: asset.id, kind: 'image', dim: 0, fit }, label: asset.name }
}

/** Round 228: a motion loop alone, filling the screen (from the technician desk). */
export function quickLoopSlide(motion: string, name: string): Slide {
  return { id: qid(), text: '', background: '#000000', media: { assetId: 0, kind: 'motion', motion, dim: 0, fit: 'cover' }, label: name }
}

/** Recent quick items, newest first, without repeats (kept while the app is open). */
export function remember(list: QuickItem[], item: QuickItem, max = 6): QuickItem[] {
  const same = (a: QuickItem): boolean => a.kind === item.kind && (item.asset ? a.asset?.id === item.asset.id
    : item.lower ? a.lower?.text === item.lower.text && a.lower?.background === item.lower.background
      : !a.lower && a.slide?.text === item.slide?.text && a.slide?.background === item.slide?.background)
  return [item, ...list.filter((a) => !same(a))].slice(0, max)
}

let recentMemory: QuickItem[] = []

/** Round 76: how long a timed lower third has left, for its Hide button: "8 s", "1:05"; '' when it stays until hidden. */
export function timeLeftLabel(hideAt: number | null | undefined, now: number): string {
  if (!hideAt) return ''
  const sec = Math.max(0, Math.ceil((hideAt - now) / 1000))
  return sec >= 60 ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}` : `${sec} s`
}

/** The Hide lower third button; with a timed lower third it counts down the seconds left. Only this button re-draws each second. */
function HideLowerButton({ hideAt, onHide }: { hideAt: number | null; onHide: () => void }) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (!hideAt) return
    const t = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(t)
  }, [hideAt])
  const left = timeLeftLabel(hideAt, now)
  return <button className={btn} onClick={onHide} data-quick-hide title={left ? 'It also hides by itself when the time is up' : undefined}>Hide lower third{left && <span className="ml-1 tabular-nums text-muted" data-quick-hide-left>({left})</span>}</button>
}

export function QuickShow() {
  const goLiveSlide = useOperator((s) => s.goLiveSlide)
  const ensureAudience = useOperator((s) => s.ensureAudience)
  const setNotice = useOperator((s) => s.setNotice)
  const openPicker = useMedia((s) => s.openPicker)
  const [tab, setTab] = useState<QuickKind>('text')
  const [text, setText] = useState('')
  const [bg, setBg] = useState('#101828')
  const [size, setSize] = useState(100)
  const [style, setStyle] = useState<'full' | 'lower'>('full')
  const [scroll, setScroll] = useState(false)
  const [hideSec, setHideSecState] = useState(hideAfterMemory)
  const setHideSec = (v: number): void => { hideAfterMemory = v; setHideSecState(v) }
  const cmd = useOverlays((s) => s.cmd)
  const lowerOn = useOverlays((s) => s.state.messages.some((m) => m.key === QUICK_LOWER_ID))
  const lowerHideAt = useOverlays((s) => s.state.messages.find((m) => m.key === QUICK_LOWER_ID)?.hideAt ?? null)
  const [fit, setFit] = useState<'contain' | 'cover'>('contain')
  const [loop, setLoop] = useState(false)
  const [recent, setRecent] = useState<QuickItem[]>(recentMemory)
  const keep = (item: QuickItem): void => { recentMemory = remember(recentMemory, item); setRecent(recentMemory) }

  const showText = (): void => {
    if (!text.trim()) return
    if (style === 'lower') {
      const lower = quickLowerThird(text, bg, size, scroll, hideSec)
      ensureAudience()
      void cmd({ type: 'showMessage', message: lower })
      keep({ kind: 'text', label: `▁ ${lower.text.split('\n')[0].slice(0, 38)}`, lower })
      return
    }
    const slide = quickTextSlide(text, bg, size)
    goLiveSlide(slide)
    keep({ kind: 'text', label: slide.text.split('\n')[0].slice(0, 40), slide })
  }
  const showPhoto = (a: Pick<MediaAsset, 'id' | 'name'>): void => {
    goLiveSlide(quickPhotoSlide(a, fit))
    keep({ kind: 'photo', label: a.name, asset: a })
  }
  const showVideo = (a: Pick<MediaAsset, 'id' | 'name'>): void => {
    ensureAudience()
    // Plays at once with its sound (on the videos' output, Settings › Audio), whatever the autoplay setting says.
    void window.api.media.command({ type: 'load', asset: { id: a.id, kind: 'video', title: a.name }, autoplay: true })
      .then(() => window.api.media.command({ type: 'loop', loop }))
      .catch((e: Error) => setNotice(`Could not start the video: ${e.message}`))
    keep({ kind: 'video', label: a.name, asset: a })
  }
  const again = (q: QuickItem): void => {
    if (q.kind === 'text' && q.lower) { ensureAudience(); void cmd({ type: 'showMessage', message: q.lower }); keep(q) }
    else if (q.kind === 'text' && q.slide) { goLiveSlide({ ...q.slide, id: qid() }); keep(q) }
    else if (q.kind === 'photo' && q.asset) showPhoto(q.asset)
    else if (q.kind === 'video' && q.asset) showVideo(q.asset)
  }
  const fromLibrary = (kind: 'photo' | 'video'): void => openPicker({
    title: kind === 'photo' ? 'Show a photo now' : 'Play a video now', types: [kind === 'photo' ? 'image' : 'video'],
    onPick: (a) => (kind === 'photo' ? showPhoto(a) : showVideo(a))
  })
  /** A file from this computer: it is added to the media library (so it is there next time) and shown straight away. */
  const fromComputer = async (kind: 'photo' | 'video'): Promise<void> => {
    try {
      const r: MediaImportResult | null = await window.api.media.importDialog()
      if (!r) return
      await useMedia.getState().load()
      const want = kind === 'photo' ? 'image' : 'video'
      const lib = useMedia.getState().library
      const picked = r.added.find((a) => a.type === want) ??
        lib.find((a) => a.type === want && r.duplicates.some((d) => d.existing === a.name))
      if (!picked) { setNotice(r.errors[0] ?? `That file is not a ${kind}.`); return }
      if (kind === 'photo') showPhoto(picked); else showVideo(picked)
    } catch (e) { setNotice((e as Error).message) }
  }

  const tabs: { k: QuickKind; icon: ReactNode; label: string }[] = [
    { k: 'text', icon: <Type size={14} aria-hidden />, label: 'Text' },
    { k: 'photo', icon: <ImageIcon size={14} aria-hidden />, label: 'Photo' },
    { k: 'video', icon: <Film size={14} aria-hidden />, label: 'Video' }
  ]
  return (
    <div className="flex flex-col gap-3 px-4 py-2 text-xs text-muted" data-quick-show>
      <div role="tablist" aria-label="What to show" className="flex gap-1">
        {tabs.map((t) => (
          <button key={t.k} role="tab" aria-selected={tab === t.k} data-quick-tab={t.k} onClick={() => setTab(t.k)}
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm ${tab === t.k ? 'border-preview bg-preview/15 text-ink' : 'border-line text-muted hover:text-ink'}`}>{t.icon}{t.label}</button>
        ))}
      </div>

      {tab === 'text' && (
        <div className="flex flex-col gap-2">
          <textarea aria-label="Words to show" data-quick-text rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="Type an announcement, a name, a verse… (Ctrl+Enter shows it)"
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); showText() } }}
            className={`${field} min-h-[72px] resize-y`} />
          <div className="flex flex-wrap items-center gap-2">
            <div role="radiogroup" aria-label="How to show the words" className="flex overflow-hidden rounded-lg border border-line">
              {(['full', 'lower'] as const).map((k) => (
                <button key={k} role="radio" aria-checked={style === k} data-quick-style={k} onClick={() => setStyle(k)}
                  className={`px-2.5 py-1 ${style === k ? 'bg-preview/20 text-ink' : 'text-muted hover:text-ink'}`}>{k === 'full' ? 'Full screen' : 'Lower third'}</button>
              ))}
            </div>
            <label className="flex items-center gap-1.5">Size
              <select aria-label="Text size" className={field} value={size} onChange={(e) => setSize(Number(e.target.value))} data-quick-size>
                {QUICK_SIZES.map((z) => <option key={z.scale} value={z.scale}>{z.label}</option>)}
              </select>
            </label>
            <label className="flex items-center gap-1.5">{style === 'lower' ? 'Strip' : 'Background'} <input type="color" aria-label="Background colour" value={bg} onChange={(e) => setBg(e.target.value)} className="h-7 w-9 rounded-sm border border-line bg-base" /></label>
            {style === 'lower' && <label className="flex items-center gap-1.5">Hide after
              <select aria-label="Hide the lower third after" className={field} value={hideSec} onChange={(e) => setHideSec(Number(e.target.value))} data-quick-hide-after>
                {QUICK_HIDE_AFTER.map((h) => <option key={h.sec} value={h.sec}>{h.label}</option>)}
              </select>
            </label>}
            {style === 'lower' && <label className="flex items-center gap-1.5" title="The words move across the strip, like a news ticker"><input type="checkbox" checked={scroll} onChange={(e) => setScroll(e.target.checked)} data-quick-scroll /> Scroll across</label>}
            <span className="ml-auto flex gap-2">
              {lowerOn && <HideLowerButton hideAt={lowerHideAt} onHide={() => void cmd({ type: 'hideMessage', id: QUICK_LOWER_ID })} />}
              <button className={`${btn} border-live/70 text-ink`} disabled={!text.trim()} onClick={showText} data-quick-go><Play size={13} aria-hidden /> Show live</button>
            </span>
          </div>
          {style === 'lower' && <p>The words go in a strip at the bottom, over whatever is on screen now (a song, a video, the camera), and stay {hideSec > 0 ? `for ${QUICK_HIDE_AFTER.find((h) => h.sec === hideSec)?.label ?? `${hideSec} seconds`} (or until you hide them)` : 'until you hide them'}.</p>}
        </div>
      )}

      {tab === 'photo' && (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button className={btn} onClick={() => fromLibrary('photo')} data-quick-pick="photo"><ImageIcon size={13} aria-hidden /> From the media library…</button>
            <button className={btn} onClick={() => void fromComputer('photo')}><Upload size={13} aria-hidden /> From this computer…</button>
            <label className="ml-auto flex items-center gap-1.5">Fit
              <select aria-label="Photo fit" className={field} value={fit} onChange={(e) => setFit(e.target.value as 'contain' | 'cover')} data-quick-fit>
                <option value="contain">Whole photo</option><option value="cover">Fill the screen</option>
              </select>
            </label>
          </div>
          <p>The photo goes live as soon as you pick it. A photo from this computer is also added to the media library.</p>
        </div>
      )}

      {tab === 'video' && (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button className={btn} onClick={() => fromLibrary('video')} data-quick-pick="video"><Film size={13} aria-hidden /> From the media library…</button>
            <button className={btn} onClick={() => void fromComputer('video')}><Upload size={13} aria-hidden /> From this computer…</button>
            <label className="ml-auto flex items-center gap-1.5"><input type="checkbox" checked={loop} onChange={(e) => setLoop(e.target.checked)} data-quick-loop /> Loop</label>
          </div>
          <p>The video plays on the live screen with its sound as soon as you pick it; pause, seek and stop it with the playback bar.</p>
        </div>
      )}

      {recent.length > 0 && (
        <div className="flex flex-col gap-1">
          <span>Shown recently (click to show again)</span>
          <ul className="flex flex-wrap gap-1.5" data-quick-recent>
            {recent.map((q, i) => (
              <li key={i}>
                <button className="flex max-w-[220px] items-center gap-1.5 rounded-lg border border-line bg-raised px-2 py-1 text-ink hover:border-preview" title={`Show “${q.label}” again`} onClick={() => again(q)}>
                  {q.asset ? <img src={mediaUrl('thumb', q.asset.id)} alt="" className="h-6 w-10 rounded-sm object-cover" /> : <span className="h-6 w-10 shrink-0 rounded-sm border border-line" style={{ background: q.slide?.background }} aria-hidden />}
                  <span className="truncate">{q.label}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
