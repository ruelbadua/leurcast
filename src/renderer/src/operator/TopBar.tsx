import { videoOnAir } from '@shared/mediaReducer'
import type { ScreenRole } from '@shared/screenNames'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ServiceModeSwitch, useServiceMode } from './serviceMode'
import { FloatingMenu, MenuIcon, menuItem, type MenuAnchor } from './FloatingMenu'
import { useUpdates } from './UpdatesCard'
import { openSettingsAt } from './SettingsDialog'
import { BookOpen, BookText, GraduationCap, Check, Eye, FolderInput, HelpCircle, Image as ImageIcon, ListMusic, Loader2, Monitor, MonitorSmartphone, Music, Presentation, Redo2, Search, Settings as SettingsIcon, Sparkles, Keyboard, ListChecks, Info, TriangleAlert, Undo2, Tv, Radio, Smartphone, Heart, KeyRound, PanelsTopLeft, ClipboardList } from 'lucide-react'
import { openExtrasEditor } from './openEditors'
import { sectionsOf } from '@shared/organize'
import type { MediaAsset, PresentationSummary, SongSummary } from '@shared/types'
import { formatReference, parseReference } from '@shared/bibleRef'
import { useBible } from './bibleStore'
import { useMedia } from './mediaStore'
import { useT } from './useT'
import { AudioWidget } from './AudioWidget'
import { NotesButton } from './StickyNotes'
import { PerfMeter } from './PerfMeter'
import { useUi } from './uiPrefs'
import { openMode, openPlaylistView } from './navigation'
import { rowOverflows, useFit } from './useFit'
import { APPEARANCES } from '@shared/appearance'
import angelHelpDark from '../assets/help/angel-help-dark.svg'
import angelHelpLight from '../assets/help/angel-help-light.svg'
import { usePresentations } from './presentationStore'
import { BrandIcon, BrandLockup } from '../components/Brand'
import { useAppInfo } from './ApplicationPages'
import { versionLabel } from '@shared/appInfo'
import { useControl } from './controlStore'
import { isActive } from '@shared/stream'
import { confirmAsk } from './confirm'
import { useControlTab } from './ControlViews'
import { openBook, openHelp, openTutorials } from './helpStore'
import { useOperator } from './store'

/** Saved, Saving or Unsaved changes, so the operator always knows whether leaving now would lose work. */
function SaveStatus({ compact = false }: { compact?: boolean }) {
  const t = useT()
  const status = useOperator((s) => s.saveStatus)
  const map = {
    saved: { text: t('top.saved'), cls: 'text-muted', icon: <Check size={13} aria-hidden /> },
    unsaved: { text: t('top.unsaved'), cls: 'text-warn', icon: <span className="h-2 w-2 rounded-full bg-warn" aria-hidden /> },
    saving: { text: t('top.saving'), cls: 'text-muted', icon: <Loader2 size={13} className="animate-spin" aria-hidden /> },
    error: { text: t('top.saveFailed'), cls: 'text-live', icon: <TriangleAlert size={13} aria-hidden /> }
  }[status]
  // Saved: just the check (its words are in the tooltip). Unsaved, saving or a failed save still say so in words.
  return <span className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap text-xs ${map.cls}`} role="status" aria-live="polite" title={map.text} aria-label={map.text} data-save-status={status}>{map.icon}{!compact && status !== 'saved' && map.text}</span>
}

/** "Update available" next to the version while a newer release is out (or downloading, or ready): opens Settings > Application, scrolled to Updates (with its Update now / Restart button). */
function UpdateLink() {
  const st = useUpdates()
  if (st.status !== 'available' && st.status !== 'downloading' && st.status !== 'ready') return null
  const text = st.status === 'downloading' ? `Updating ${Math.round(st.percent)}%` : st.status === 'ready' ? 'Update ready' : 'Update available'
  return (
    <button onClick={() => openSettingsAt('application', 'updates')} data-update-link title={`LeurCast ${st.version} is out. Open Settings › Application › Updates.`}
      className="flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-semibold text-ok underline-offset-2 hover:underline">
      <Sparkles size={13} aria-hidden /> {text}
    </button>
  )
}

/** The gear: Settings, Backup & import, and Application (version and updates), in one menu. */
function AppMenu({ className, label }: { className: string; label: string }) {
  const setDialog = useOperator((s) => s.setDialog)
  const [anchor, setAnchor] = useState<MenuAnchor | null>(null)
  const item = (text: string, Icon: typeof HelpCircle, run: () => void, hint: string) => (
    <button role="menuitem" className={menuItem} title={hint} onClick={() => { setAnchor(null); run() }}><MenuIcon><Icon size={14} aria-hidden /></MenuIcon> {text}</button>
  )
  return (
    <>
      <button data-app-menu aria-label={label} title={label} aria-haspopup="menu" aria-expanded={!!anchor} className={className}
        onClick={(e) => setAnchor(anchor ? null : { rect: e.currentTarget.getBoundingClientRect() })}><SettingsIcon size={16} /></button>
      {anchor && (
        <FloatingMenu anchor={anchor} below onClose={() => setAnchor(null)} label="Settings" width={260}>
          {item('Settings…', SettingsIcon, () => setDialog('settings'), 'Screens, look, live, MIDI and more')}
          {item('Backup & import…', FolderInput, () => openSettingsAt('data'), 'Back up everything, restore, or bring in songs and slides')}
          {item('Application and updates…', Info, () => openSettingsAt('application', 'updates'), 'Version, updates, storage and diagnostics')}
        </FloatingMenu>
      )}
    </>
  )
}

/**
 * Round 166: the Help & Shortcuts button's picture, the animated angel robot. A version drawn for dark window styles and one for
 * Daylight; it changes with the window style at once. Shown as a picture (no script can run in it); it floats and flaps its wings,
 * and holds still when Windows is set to show fewer animations (its own prefers-reduced-motion rule). 20 px tall (22 wide, its
 * own 512:464 shape), so the button stays the size of the others; it is drawn from the vector file, sharp at every scale.
 */
export function HelpAngel({ size = 20 }: { size?: number }) {
  const look = useOperator((s) => s.settings.appearance)
  const dark = APPEARANCES.find((a) => a.id === look)?.dark ?? true
  return <img src={dark ? angelHelpDark : angelHelpLight} alt="" aria-hidden draggable={false} data-help-angel={dark ? 'dark' : 'light'}
    width={Math.round(size * 512 / 464)} height={size} className="pointer-events-none block select-none" style={{ width: Math.round(size * 512 / 464), height: size }} />
}

/** The one place for help: Help topics, Keyboard shortcuts, the tour, the setup checklist and what is new. */
function HelpMenu({ className, label }: { className: string; label: string }) {
  const setDialog = useOperator((s) => s.setDialog)
  const [anchor, setAnchor] = useState<MenuAnchor | null>(null)
  const item = (text: string, Icon: typeof HelpCircle, run: () => void, hint: string) => (
    <button role="menuitem" className={menuItem} title={hint} onClick={() => { setAnchor(null); run() }}><MenuIcon><Icon size={14} aria-hidden /></MenuIcon> {text}</button>
  )
  return (
    <>
      <button data-tour="help" data-help-menu aria-label={label} title={`${label} (?)`} aria-haspopup="menu" aria-expanded={!!anchor} className={className}
        onClick={(e) => setAnchor(anchor ? null : { rect: e.currentTarget.getBoundingClientRect() })}><HelpAngel /></button>
      {anchor && (
        <FloatingMenu anchor={anchor} below onClose={() => setAnchor(null)} label="Help" width={260}>
          {item('Help topics', BookOpen, () => openHelp(), 'Search every topic (?)')}
          {item('Operator handbook', ClipboardList, () => openBook('handbook'), 'A service from preparing to shutting down, with checklists')}
          {item('User manual', BookText, () => openBook('manual'), 'Every screen, button and setting, with pictures')}
          {item('Guided tutorials', GraduationCap, () => openTutorials(), 'Learn by doing: a card points, waits and goes on')}
          {item('Keyboard shortcuts', Keyboard, () => setDialog('shortcuts'), 'See and change the keys')}
          {item('Getting started tour', Sparkles, () => setDialog('tour'), 'A one-minute tour of a service')}
          {item('Setup checklist', ListChecks, () => setDialog('checklist'), 'Screens, stream, sound, chat and backup')}
          {item('What’s new', Info, () => openSettingsAt('whatsnew'), 'Settings › What’s New')}
          {item('Licence and plans', KeyRound, () => openSettingsAt('license', 'licence'), 'Settings › Licence')}
          {item('Support this project', Heart, () => setDialog('support'), 'Send a gift to the developer')}
        </FloatingMenu>
      )}
    </>
  )
}

interface Hit { kind: 'song' | 'presentation' | 'playlist' | 'bible' | 'media'; id: number; title: string; detail: string; ref?: string }

/** One search box for songs, presentations, playlists, Bible references ("John 3:16") and media files. Pick a result with the mouse or Up, Down and Enter. */
function GlobalSearch({ compact = false }: { compact?: boolean }) {
  const t = useT()
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [songs, setSongs] = useState<SongSummary[]>([])
  const [pres, setPres] = useState<PresentationSummary[]>([])
  const [media, setMedia] = useState<MediaAsset[]>([])
  const [active, setActive] = useState(0)
  const playlists = useOperator((s) => s.playlists)
  const box = useRef<HTMLDivElement>(null)
  const query = q.trim()
  useEffect(() => {
    if (!query) { setSongs([]); setPres([]); setMedia([]); return }
    let live = true
    const timer = setTimeout(() => {
      void window.api.songs.list({ query, trashed: false }).then((r) => { if (live) setSongs(r.slice(0, 6)) }).catch(() => undefined)
      void window.api.presentations.list({ query, templates: false, trashed: false }).then((r) => { if (live) setPres(r.slice(0, 6)) }).catch(() => undefined)
      void window.api.media.list({ query, type: null, category: null, trashed: false }).then((r) => { if (live) setMedia(r.slice(0, 4)) }).catch(() => undefined)
    }, 150)
    return () => { live = false; clearTimeout(timer) }
  }, [query])
  useEffect(() => {
    const away = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', away)
    return () => document.removeEventListener('mousedown', away)
  }, [])
  // A typed reference with a chapter ("John 3:16", "ps 23") offers the passage first.
  const bible = useMemo(() => {
    if (!/\d/.test(query)) return null
    const r = parseReference(query)
    return r.ok ? formatReference(r.ref) : null
  }, [query])
  const hits: Hit[] = useMemo(() => query ? [
    ...(bible ? [{ kind: 'bible' as const, id: 0, title: bible, detail: 'Open in Scripture', ref: query }] : []),
    ...songs.map((s): Hit => ({ kind: 'song', id: s.id, title: s.title, detail: s.author || 'Song' })),
    ...pres.map((p): Hit => ({ kind: 'presentation', id: p.id, title: p.title, detail: `${p.slideCount} slide${p.slideCount === 1 ? '' : 's'}` })),
    ...playlists.filter((p) => p.name.toLowerCase().includes(query.toLowerCase())).slice(0, 6).map((p): Hit => ({ kind: 'playlist', id: p.id, title: p.name, detail: p.serviceDate ?? 'Playlist' })),
    ...media.map((m): Hit => ({ kind: 'media', id: m.id, title: m.name, detail: `${m.type[0].toUpperCase()}${m.type.slice(1)}` }))
  ] : [], [query, songs, pres, playlists, media, bible])
  useEffect(() => setActive(0), [query])
  const choose = async (h: Hit) => {
    setOpen(false); setQ('')
    const s = useOperator.getState()
    if (h.kind === 'song') { await openMode('songs'); await s.openSong(h.id) }
    else if (h.kind === 'presentation') { await openMode('presentations'); await usePresentations.getState().open(h.id) }
    else if (h.kind === 'bible') {
      await openMode('bible')
      const r = parseReference(h.ref ?? h.title)
      if (!r.ok) return
      const g = r.ref.ranges[0]
      const verses = g.c1 === g.c2 && g.v2 < 999 ? Array.from({ length: g.v2 - g.v1 + 1 }, (_, i) => g.v1 + i) : g.v1 > 0 && g.v2 >= 999 ? [] : [g.v1]
      const B = useBible.getState()
      B.setView('browser')
      await B.openChapter(r.ref.book, g.c1, verses)
    }
    else if (h.kind === 'media') { useMedia.getState().setQuery(h.title); await openMode('media') }
    else await openPlaylistView(h.id)
  }
  const icon = { song: Music, presentation: Presentation, playlist: ListMusic, bible: BookOpen, media: ImageIcon }
  return (
    <div ref={box} className={`relative w-full shrink ${compact ? 'min-w-[84px] max-w-[160px]' : 'min-w-[130px] max-w-[260px]'}`}>
      <Search size={14} aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
      <input id="global-search" type="search" role="combobox" aria-expanded={open && hits.length > 0} aria-controls="global-search-results" aria-label={t('top.search')} placeholder={t('top.search')} value={q}
        onChange={(e) => { setQ(e.target.value); setOpen(true) }} onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') { setOpen(false); (e.target as HTMLElement).blur() }
          else if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(hits.length - 1, a + 1)) }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)) }
          else if (e.key === 'Enter' && hits[active]) { e.preventDefault(); void choose(hits[active]) }
        }}
        className="w-full rounded-lg border border-line bg-base py-1.5 pl-8 pr-2 text-xs text-ink placeholder:text-muted" />
      {open && query && (
        <ul id="global-search-results" role="listbox" className="absolute start-0 top-full z-30 mt-1 max-h-80 w-[360px] overflow-auto rounded-xl border border-line bg-panel p-1 shadow-pop">
          {hits.length === 0 && <li className="px-3 py-2 text-xs text-muted">Nothing matches “{query}”.</li>}
          {hits.map((h, i) => {
            const Icon = icon[h.kind]
            return (
              <li key={`${h.kind}${h.id}`} role="option" aria-selected={i === active}>
                <button onMouseEnter={() => setActive(i)} onClick={() => void choose(h)}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left ${i === active ? 'bg-raised' : ''}`}>
                  <Icon size={15} aria-hidden className="shrink-0 text-preview" />
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm text-ink">{h.title}</span><span className="block truncate text-[11px] text-muted">{h.detail}</span></span>
                  <span className="text-[10px] uppercase tracking-wide text-muted">{h.kind}</span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

/** Picks the service to work on. Services are listed by group, then templates. */
function PlaylistPicker({ compact = false }: { compact?: boolean }) {
  const t = useT()
  const { playlists, playlist, loadPlaylists } = useOperator()
  useEffect(() => { void loadPlaylists() }, [loadPlaylists])
  const services = sectionsOf(playlists.filter((p) => !p.isTemplate), (p) => p.group)
  const templates = playlists.filter((p) => p.isTemplate)
  return (
    <label className="flex shrink-0 items-center gap-1.5 text-xs text-muted" title={playlist ? `${t('top.playlist')}: ${playlist.name}` : t('top.playlist')}>
      <ListMusic size={14} aria-hidden className="shrink-0" />
      <select aria-label={t('top.playlist')} value={playlist?.id ?? ''} className={`${compact ? 'w-[120px]' : 'w-[170px]'} truncate rounded-lg border border-line bg-base px-2 py-1.5 text-xs text-ink`}
        onChange={(e) => { const id = Number(e.target.value); e.target.blur(); if (id) void openPlaylistView(id) }}>
        <option value="" disabled>{t('top.playlist')}</option>
        {services.map((s) => s.name === ''
          ? s.items.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)
          : <optgroup key={s.name} label={s.name}>{s.items.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup>)}
        {templates.length > 0 && <optgroup label="Templates">{templates.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup>}
      </select>
    </label>
  )
}

const chip = 'flex items-center gap-2 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-medium transition-colors'

function LiveBadge({ compact = false }: { compact?: boolean }) {
  const t = useT()
  const live = useOperator((s) => s.live)
  const video = useMedia((s) => videoOnAir(s.playback))
  const onAir = (!!live.current && (!live.textCleared || !live.bgCleared)) || video
  let label = t('live.clear'), cls = 'border-line text-muted', pulse = false
  if (live.black) { label = t('live.black'); cls = 'border-live bg-live/15 text-live' }
  else if (live.testPattern) { label = t('live.test'); cls = 'border-warn bg-warn/15 text-warn' }
  else if (live.frozen) { label = t('live.frozen'); cls = 'border-warn bg-warn/15 text-warn' }
  else if (onAir) { label = t('live.live'); cls = 'border-live bg-live/15 text-live'; pulse = !live.rehearsal }
  return (
    <span className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border py-1 text-xs font-bold tracking-wide ${compact ? 'px-2' : 'px-3'} ${cls}`} role="status" title={label} aria-label={label}>
      <span className="relative flex h-2.5 w-2.5" aria-hidden>
        {pulse && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-live opacity-70" />}
        <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${pulse || live.black ? 'bg-live' : cls.includes('warn') ? 'bg-warn' : 'bg-muted'}`} />
      </span>
      {!compact && label}
    </span>
  )
}

/**
 * Remote (round 41): one click opens Macros, audio, streaming on its Phone, OBS and vMix tab: the phone remote's QR code and
 * PIN, remote users, the stage display QR code for tablets and the OBS / vMix addresses. A dot shows phones or tablets
 * connected right now.
 */
function RemoteButton({ compact = false }: { compact?: boolean }) {
  const info = useControl((s) => s.network)
  const tab = useControlTab((s) => s.tab)
  const mode = useOperator((s) => s.mode)
  const open = mode === 'control' && tab === 'network'
  const n = info ? info.sessions + (info.stageClients ?? 0) : 0
  useEffect(() => { void useControl.getState().refreshNetwork(); const t = setInterval(() => void useControl.getState().refreshNetwork(), 15000); return () => clearInterval(t) }, [])
  return (
    <button data-remote-button aria-pressed={open} aria-label="Remote: phone remote and OBS"
      title={`Phone remote, stage tablets and OBS / vMix addresses${n ? ` (${n} connected)` : ''}`}
      onClick={() => { useControlTab.getState().set('network'); void openMode('control') }}
      className={`${compact ? `${chip} px-2.5` : chip} ${open ? 'border-preview bg-preview/15 text-ink' : 'border-line text-muted hover:border-muted hover:text-ink'}`}>
      <span className="relative" aria-hidden><Smartphone size={14} />{n > 0 && <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-ok ring-2 ring-panel" />}</span>
      {!compact && <span>Remote</span>}
    </button>
  )
}

/**
 * The stream at a glance, and its one button: Start stream; while streaming it turns into a pulsing Stop stream with the
 * running time. (Go Live and End Live belong to the audience screen, in the control bar: one word, one meaning.) Reconnecting shows in amber; a problem opens the Streaming tab, where the reason is.
 */
function StreamButton({ compact = false }: { compact?: boolean }) {
  const stream = useControl((s) => s.stream)
  const { streamStart, streamStop } = useControl.getState()
  const [now, setNow] = useState(Date.now())
  const live = stream.state === 'live', active = isActive(stream)
  useEffect(() => { if (!live) return; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [live])
  const time = live && stream.startedAt ? clockOf(now - stream.startedAt) : ''
  const openStreaming = () => { void openMode('control'); useControlTab.getState().set('stream') }
  const click = async () => {
    if (stream.state === 'error') { openStreaming(); return }
    if (!active) { await streamStart(); if (useControl.getState().stream.state === 'error') openStreaming(); return }
    if (await confirmAsk('Stop the live stream? Viewers will see it end.', { title: 'Stop stream', ok: 'Stop stream', danger: true })) await streamStop()
  }
  const cls = live ? 'border-live bg-live text-white shadow-[0_0_0_3px_rgb(var(--c-live)/0.25)] hover:brightness-110'
    : stream.state === 'reconnecting' || stream.state === 'starting' ? 'border-warn bg-warn/15 text-warn'
      : stream.state === 'error' ? 'border-live text-live hover:bg-live/10' : 'border-line text-ink hover:border-live hover:text-live'
  const label = live ? 'Stop stream' : stream.state === 'starting' ? 'Starting…' : stream.state === 'reconnecting' ? 'Reconnecting…' : stream.state === 'stopping' ? 'Stopping…' : stream.state === 'error' ? 'Stream problem' : 'Start stream'
  const title = live ? `Streaming for ${time}. Click to stop the stream.` : stream.state === 'error' ? `${stream.message ?? 'The stream stopped.'} Click to see why.` : stream.state === 'reconnecting' ? 'The connection dropped; LeurCast is reconnecting by itself.' : 'Start streaming (set up under Macros, audio, streaming > Streaming)'
  return (
    <button data-stream-button={stream.state} aria-label={label} title={title} disabled={stream.state === 'stopping'} onClick={() => void click()}
      className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border py-1.5 text-xs font-bold tracking-wide transition-all duration-200 ${compact ? 'px-2.5' : 'px-3'} ${cls}`}>
      <span className="relative flex h-2.5 w-2.5" aria-hidden>
        {live && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-70" />}
        <Radio size={12} className={live ? 'hidden' : ''} />
        {live && <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-white" />}
      </span>
      {!compact && <span>{label}</span>}
      {live && <span className="tabular-nums font-semibold opacity-90">{time}</span>}
    </button>
  )
}
const clockOf = (ms: number): string => { const s = Math.max(0, Math.floor(ms / 1000)); const h = Math.floor(s / 3600); return `${h ? `${h}:` : ''}${String(Math.floor((s % 3600) / 60)).padStart(h ? 2 : 1, '0')}:${String(s % 60).padStart(2, '0')}` }

/** The header overflows when it, or its shrinking left part (search and picker at their narrowest), no longer fits. */
const headerOverflows = (el: HTMLElement): boolean => {
  if (rowOverflows(el)) return true
  const left = el.querySelector<HTMLElement>('[data-fit="left"]')
  return !!left && rowOverflows(left)
}

/**
 * The top bar. When there is not room for every label, it steps down one small step at a time (round 42; the old steps dropped the
 * logo and five labels at once, leaving a wide empty gap): the screen buttons become icons, then Notes and Remote, then Music,
 * then Rehearsal, then the stream label with the mode and save text, then the logo becomes the icon, and last the Live badge and
 * the narrowest search and picker (round 202: then no picker). Every icon-only button keeps its tooltip and accessible name.
 */
export function TopBar() {
  const t = useT()
  const serviceMode = useServiceMode()
  const extra = useOperator((s) => s.extra), extrasOpen = Object.values(extra).filter((x) => x.open)
  const { settings, audience, toggleAudience, mode, song, canUndo, canRedo, undoSong, redoSong, displays, setAudienceFullscreen, stage, toggleStage, setStageFullscreen, output2, toggleOutput2, setOutput2Fullscreen, live, setRehearsal } = useOperator()
  const hidden = useUi().hidden
  const perfMeter = useOperator((s) => s.settings.performance?.meter)
  const presUndo = usePresentations((s) => s.canUndo)
  const presRedo = usePresentations((s) => s.canRedo)
  const bar = useRef<HTMLElement>(null)
  const fit = useFit(bar, 9, headerOverflows, `${settings.churchName}|${settings.uiScale}|${settings.language}`)
  const editing = (mode === 'songs' && !!song) || mode === 'presentations'
  const undoOn = mode === 'presentations' ? presUndo : canUndo
  const redoOn = mode === 'presentations' ? presRedo : canRedo
  const icon = 'shrink-0 rounded-lg p-2 text-muted hover:bg-raised hover:text-ink disabled:opacity-40 disabled:hover:bg-transparent'
  const audienceText = !audience.open ? t('top.audienceOff') : audience.mode === 'fullscreen' ? t('top.audienceOn', { name: audience.displayLabel ?? '' }) : t('top.audienceWindow')
  const stageText = stage.open ? t('top.stageOn', { name: stage.mode === 'fullscreen' ? stage.displayLabel ?? '' : t('top.windowWord') }) : t('top.stageOff')
  const screenChip = fit >= 1 ? `${chip} px-2.5` : chip
  const appInfo = useAppInfo()
  // Round 58: the operator's own names for the screens ("Main projector") on the chips and in their tooltips.
  const own = (r: ScreenRole): string => settings.screenNames?.[r]?.trim() ?? ''
  const named = (r: ScreenRole): string => (own(r) ? `${own(r)} · ` : '')
  return (
    <header ref={bar} className="col-span-full flex min-w-0 items-center gap-3 border-b border-line bg-panel px-4">
      <div data-fit="left" className="flex min-w-0 flex-1 items-center gap-3">
        <div className="flex shrink-0 items-center gap-2.5">
          {/* The LeurCast logo at its full size, with the version beside it on the same line (the church's name is in the tooltip). */}
          <span className="flex items-center gap-2 leading-none" title={`LeurCast ${versionLabel(appInfo?.version ?? '')}${settings.churchName ? ` · ${settings.churchName}` : ''}`} data-brand>
            {fit >= 6 ? <BrandIcon size={26} /> : <BrandLockup height={26} />}
            {fit < 9 && <span className="shrink-0 rounded-md border border-line px-1.5 py-0.5 text-[10px] font-medium tabular-nums leading-none text-muted" data-version>{versionLabel(appInfo?.version ?? '')}</span>}
          </span>
          <UpdateLink />
        </div>
        <ServiceModeSwitch compact={fit >= 5} />
        <SaveStatus compact={fit >= 5} />
        {fit < 9 && <GlobalSearch compact={fit >= 7} />}
        {/* Round 202: with no room at all it covered the screen buttons; the Playlists page has the same list. */}
        {fit < 8 && <PlaylistPicker compact={fit >= 7} />}
      </div>
      <div className="flex shrink-0 items-center gap-2" role="group" aria-label="Screens">
        <button data-tour="audience" aria-pressed={audience.open} aria-label={t('mod.audience')} onClick={() => void toggleAudience()} title={`${named('audience')}${audienceText}. Click to ${audience.open ? 'close' : 'open'} the audience screen.`}
          className={`${screenChip} ${audience.open ? 'border-ok bg-ok/15 text-ok' : 'border-line text-muted hover:border-muted hover:text-ink'}`}>
          <Monitor size={14} aria-hidden />{fit < 1 && <span data-screen-label="audience">{own('audience') || t('mod.audience')}</span>}
        </button>
        {audience.open && displays.length > 1 && (
          <button onClick={() => void setAudienceFullscreen(audience.mode !== 'fullscreen')} title={audience.mode === 'fullscreen' ? t('top.exitFullscreen') : t('top.returnFullscreen')} className={icon} aria-label={audience.mode === 'fullscreen' ? t('top.exitFullscreen') : t('top.returnFullscreen')}><Tv size={15} /></button>
        )}
        <button data-part="stage-button" aria-pressed={stage.open} aria-label={t('mod.stage')} onClick={() => void toggleStage()} title={`${named('stage')}${stageText}. Click to ${stage.open ? 'close' : 'open'} the stage screen.`}
          className={`${screenChip} ${stage.open ? 'border-ok bg-ok/15 text-ok' : 'border-line text-muted hover:border-muted hover:text-ink'}`}>
          <Tv size={14} aria-hidden />{fit < 1 && <span data-screen-label="stage">{own('stage') || t('mod.stage')}</span>}
        </button>
        {stage.open && displays.length > 1 && (
          <button onClick={() => void setStageFullscreen(stage.mode !== 'fullscreen')} title={stage.mode === 'fullscreen' ? t('top.stageExitFull') : t('top.stageFull')} className={icon} aria-label={stage.mode === 'fullscreen' ? t('top.stageExitFull') : t('top.stageFull')}><Monitor size={15} /></button>
        )}
        <button aria-pressed={output2.open} aria-label="Screen 2" onClick={() => void toggleOutput2()}
          title={named('output2') + (output2.open ? `Second screen: ${output2.mode === 'fullscreen' ? output2.displayLabel ?? '' : 'in a window'}${output2.warning ? ` — ${output2.warning}` : ''}. Click to close it.` : 'Second screen (another projector, lobby or overflow room). Click to open it. Choose its display and look in Settings → Displays & Output.')}
          className={`${screenChip} ${output2.open ? (output2.warning ? 'border-warn bg-warn/15 text-warn' : 'border-ok bg-ok/15 text-ok') : 'border-line text-muted hover:border-muted hover:text-ink'}`}>
          <MonitorSmartphone size={14} aria-hidden />{fit < 1 && <span data-screen-label="output2">{own('output2') || 'Screen 2'}</span>}
        </button>
        {output2.open && displays.length > 1 && (
          <button onClick={() => void setOutput2Fullscreen(output2.mode !== 'fullscreen')} title={output2.mode === 'fullscreen' ? 'Take the second screen out of full screen' : 'Put the second screen back in full screen'} className={icon} aria-label={output2.mode === 'fullscreen' ? 'Second screen: leave full screen' : 'Second screen: full screen'}><Tv size={15} /></button>
        )}
        {settings.extraOutputs.length > 0 && (
          <button aria-label={`Extra outputs: ${extrasOpen.length} of ${settings.extraOutputs.length} open`} onClick={() => void openExtrasEditor()} data-extra-chip
            title={`Extra outputs (LED side walls, more screens). ${extrasOpen.length} of ${settings.extraOutputs.length} open. Click to open, close or change them.`}
            className={`${screenChip} ${extrasOpen.some((x) => x.warning) ? 'border-warn bg-warn/15 text-warn' : extrasOpen.length ? 'border-ok bg-ok/15 text-ok' : 'border-line text-muted hover:border-muted hover:text-ink'}`}>
            <PanelsTopLeft size={14} aria-hidden /><span className="tabular-nums">{extrasOpen.length}/{settings.extraOutputs.length}</span>
          </button>
        )}
        {perfMeter && <PerfMeter />}
        {!hidden.includes('notesButton') && <NotesButton compact={fit >= 2} />}
        {!hidden.includes('music') && <AudioWidget compact={fit >= 3} />}
        {!hidden.includes('remoteButton') && <RemoteButton compact={fit >= 2} />}
        <button data-tour="rehearsal" aria-pressed={live.rehearsal} aria-label={live.rehearsal ? t('top.rehearsalOn') : t('top.rehearsal')} onClick={() => setRehearsal(!live.rehearsal)}
          title="Rehearsal: practise with slides, black and clear while the audience, stage and browser screens stay as they are"
          className={`${fit >= 4 ? `${chip} px-2.5` : chip} ${live.rehearsal ? 'border-warn bg-warn/20 text-warn' : 'border-line text-muted hover:border-muted hover:text-ink'}`}>
          <Eye size={14} aria-hidden />{fit < 4 && <span>{live.rehearsal ? t('top.rehearsalOn') : t('top.rehearsal')}</span>}
        </button>
      </div>
      <div className="flex shrink-0 items-center justify-end gap-1">
        <StreamButton compact={fit >= 5} />
        <LiveBadge compact={fit >= 7} />
        <span className="mx-1 h-5 w-px bg-line" aria-hidden />
        {!serviceMode && fit < 9 && <button aria-label={t('top.undo')} title={`${t('top.undo')} (Ctrl+Z)`} disabled={!editing || !undoOn} onClick={() => (mode === 'presentations' ? usePresentations.getState().undo() : undoSong())} className={icon}><Undo2 size={16} /></button>}
        {!serviceMode && fit < 9 && <button aria-label={t('top.redo')} title={`${t('top.redo')} (Ctrl+Shift+Z)`} disabled={!editing || !redoOn} onClick={() => (mode === 'presentations' ? usePresentations.getState().redo() : redoSong())} className={icon}><Redo2 size={16} /></button>}
        <span className="mx-0.5 h-5 w-px bg-line" aria-hidden />
        <AppMenu className={icon} label={t('top.settings')} />
        <HelpMenu className={icon.replace('p-2', 'p-1.5')} label={t('top.help')} />
      </div>
    </header>
  )
}
