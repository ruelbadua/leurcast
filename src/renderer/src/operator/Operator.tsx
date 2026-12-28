import { startAutoTitles } from './autoTitle'
import { DeskPairPrompt } from './DeskViews'
import { StandInSound } from './StandInSound'
import { ExtraOutputsEditor } from './ExtraOutputsEditor'
import { Output2Editor } from './Output2Editor'
import { clickerAction, plainStep, type KeyFocus } from '@shared/liveNav'
import { ShrinkProgress } from './ShrinkProgress'
import { CountdownDesigner } from './CountdownDesigner'
import { PlanningCenterDialog } from './PlanningCenterDialog'
import { ErrorBoundary } from '../components/ErrorBoundary'
import { SermonStrip } from './SermonNotes'
import { quickLoopSlide, quickPhotoSlide, quickTextSlide } from './QuickShow'
import type { Slide } from '@shared/types'
import { FLOATING_STRIPS, FloatingToolPanel } from './FloatingTools'
import { confirmAsk } from './confirm'
import { useSermon } from './sermonStore'
import { useAppMessages, ViewerChatBar } from './ViewerChatBar'
import { usePtzUsb } from '../lib/ptzUsb'
import { iconModeOf, styleVars, type Look } from '@shared/appearance'
import { SettingsDialog } from './SettingsDialog'
import { SlideDesigner } from './SlideDesigner'
import { CountdownEditor } from './CountdownEditor'
import { RemoteDesigner } from './RemoteDesigner'
import { SongStudio } from './SongStudio'
import { ConfirmHost } from './confirm'
import { BulkBackgroundHost } from './bulkBackground'
import { Toasts } from './Toasts'
import { StageEditor } from './StageEditor'
import { useAppearancePreview } from './appearancePreview'
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import { PanelLeftClose } from 'lucide-react'
import { PromptHost } from './prompt'
import { SidebarFlipContext, SidebarFoldContext, ResizeHandle } from './SidebarFold'
import { updateUi, useUi } from './uiPrefs'
import { SIDEBAR_MAX, SIDEBAR_MIN, sidebarWidthOf, type StripId } from '@shared/uiPrefs'
import { StickyNotes } from './StickyNotes'
import { useServiceClockPublish, useServiceClockTracking, useServiceStart } from './ServiceTiming'
import { useScheduler } from './Scheduler'
import { usePerformanceEngine } from './PerfMeter'
import { migrateLegacyLayout, usePlaylistTab, useLayout, useRail } from './layoutStore'
import { ACTION_BY_ID, buildLookup, eventToCombo, resolveBindings, type ActionId } from '@shared/shortcuts'
import { LyricsImportDialog } from './LyricsImport'
import { useOperator, type Mode } from './store'
import { Workspace } from './Workspace'
import { TextFitMeter } from './TextFit'
import { computePlayable } from './store'
import { SupportDialog } from './SupportDialog'
import { ShortcutsDialog } from './ShortcutsDialog'
import { ChordEditor } from './ChordEditor'
import { ImportSlidesDialog } from './ImportSlides'
import { AddCameraDialog } from './AddCameraDialog'
import { ChordSettings } from './ChordSettings'
import { HelpPanel } from './HelpPanel'
import { HelpPointer } from './HelpPointer'
import { useHelp } from './helpStore'
import { useT } from './useT'
import { isRtl, pickLanguage } from '@shared/i18n'
import { Tour, tourSeen } from './Tour'
import { TutorialCard } from './TutorialCard'
import { SetupChecklist } from './SetupChecklist'
import { FirewallNotice } from './FirewallNotice'
import { WebLinkDialog } from './WebLinkDialog'
import { MediaPickerDialog, MediaTransport } from './MediaViews'
import { BibleImportDialog, BibleSidebar } from './BibleViews'
import { PrintRoot } from './PrintSlides'
import { NewPresentationDialog, PresentationSidebar } from './PresentationViews'
import { useBible } from './bibleStore'
import { toast } from './Toasts'
import { OverlayBar } from './OverlayBar'
import { ChatBar } from './ChatBar'
import { useChat } from './chatStore'
import { useOverlays } from './overlayStore'
import { startStageFeedSync } from './stageFeedSync'
import { outlineSlide, startRemoteOutlineSync } from './remoteOutlineSync'
import { sendSlideToStream } from './StreamProgramBar'
import { usePresentations } from './presentationStore'
import { ThemeList } from './ThemeViews'
import { useMedia } from './mediaStore'
import { useThemes } from './themeStore'
import { RightRail } from './RightRail'
import { TopBar } from './TopBar'
import { MusicMiniPlayer } from './AudioWidget'
import { ModuleBar } from './ModuleBar'
import { ControlBar } from './ControlBar'
import { WebContentDialog } from './AddContentBar'
import { clearAllLive } from './liveActions'
import { SongList } from './SongList'
import { NewSongDialog } from './SongEditor'
import { PlaylistSidebar } from './PlaylistList'
import { AudioPlayer } from './AudioPlayer'
import { MacroStrip } from './ControlViews'
import { CameraStrip } from './CameraViews'
import { useControl } from './controlStore'
import { RecentList } from './RecentList'
import { SongCheckDialog } from './SongCheckDialog'
import { TransferDialog } from './TransferDialog'
import { useMidiControl } from './midiStore'
import { AudienceLayoutContext, ShowTransparencyContext } from '../components/OutputView'
import { DEFAULT_AUDIENCE_LAYOUT } from '@shared/audienceLayout'
import { SlideEditorDialog, useReturnAfterDesign } from './SlideEditor'
import { AudienceEditor } from './AudienceEditor'
import { CcliReportDialog, DiagnosticsDialog, RecoveryBanner, RunSheetDialog } from './ServiceTools'
import { returnToFlow } from './navigation'
import { AddCountdownDialog } from './CountdownItem'
import { UpdateNotice } from './UpdatesCard'
import { startLicense } from './licenseStore'
import { installTimeline } from './timelineStore'
import { AddBibleDialog, AddPresentationDialog, AddSlideDialog, AddSongDialog, NewPlaylistDialog } from './PlaylistDialogs'

installTimeline() // round 56: timeline cues follow every slide that goes live

/** Workspaces that have a list on the left (songs, services, presentations...). The others use the whole width. */
/** Grid columns: left list (open, folded or none), the workspace, and the right column, which is wider when it holds the monitors. Written out in full so Tailwind generates them. */
/** The strips under the slides, in the order chosen in Settings > Screen layout. */
const STRIPS: Record<StripId, ReactNode> = { macros: <MacroStrip />, sermon: <SermonStrip />, camera: <CameraStrip />, overlays: <OverlayBar />, chat: <ChatBar />, viewerChat: <ViewerChatBar /> }

/** The usual width of the right column: wider when the Preview and Live monitors sit in it. */
const railDefault = (docked: boolean): number => (docked ? 380 : 320)
const SIDEBAR_MODES: Mode[] = ['songs', 'playlists', 'recent', 'themes', 'presentations'] // Scripture has its own book list

function isTyping(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)
}

/** Round 130: where the keyboard focus is, for clicker keys (see clickerAction in @shared/liveNav). */
const ARROW_ROLES = new Set(['slider', 'tab', 'tablist', 'menu', 'menubar', 'menuitem', 'menuitemradio', 'menuitemcheckbox', 'option', 'listbox', 'radio', 'radiogroup', 'spinbutton', 'combobox', 'grid', 'gridcell', 'tree', 'treeitem', 'treegrid'])
const BUTTONISH = /^(checkbox|button|submit|reset|color|file|image|hidden)$/i
function keyFocus(t: EventTarget | null): KeyFocus {
  if (document.body.dataset.keyCapture) return { kind: 'capture' }
  const el = t instanceof HTMLElement ? t : null
  // Round 180: objects picked on a slide being edited: the arrows move them (they sent the next slide live from the designer). Page Up
  // and Page Down, which clickers send, still turn the live slides.
  if (usePresentations.getState().selectedIds.length > 0 && (document.querySelector('[data-slide-stage]') || el?.closest('[data-design-canvas]'))) return { kind: 'arrows' }
  if (!el) return { kind: 'other' }
  if (el.tagName === 'TEXTAREA' || el.isContentEditable) return { kind: 'multiline' }
  if (el.tagName === 'SELECT') return { kind: 'arrows' }
  if (el.tagName === 'INPUT') {
    const i = el as HTMLInputElement
    if (i.type === 'range' || i.type === 'radio') return { kind: 'arrows' }
    if (!BUTTONISH.test(i.type)) return { kind: 'text', empty: i.value === '' }
  }
  const role = el.getAttribute('role')
  if (role && ARROW_ROLES.has(role)) return { kind: 'arrows' }
  return { kind: 'other' }
}

/**
 * Item and slide hotkeys: a slide in the open list with that key goes live; otherwise a service item with that key goes live from its
 * first slide. True when a hotkey was used.
 */
function runHotkey(combo: string, s: ReturnType<typeof useOperator.getState>): boolean {
  const list = computePlayable(s.mode, s.slides, s.song, s.playlist, s.extraSlides)
  const slide = list.find((x) => x.hotkey === combo)
  if (slide) { s.goLiveSlide(slide); return true }
  const item = s.playlist?.items.find((i) => i.hotkey === combo && i.slides.length > 0)
  if (item && s.playlist) {
    const first = computePlayable('playlists', [], null, s.playlist).find((x) => x.id.startsWith(`${item.id}:`))
    if (first) { s.selectItem(item.id); s.goLiveSlide(first); return true }
  }
  return false
}

function runAction(id: ActionId, s: ReturnType<typeof useOperator.getState>): void {
  switch (id) {
    case 'next': return s.step(1)
    case 'previous': return s.step(-1)
    case 'returnToFlow': void returnToFlow(); return
    case 'goLive': return s.goLive()
    case 'goLiveCut': return s.goLive(true)
    case 'nextItem': return s.stepItem(1)
    case 'prevItem': return s.stepItem(-1)
    case 'first': return s.jump('first')
    case 'last': return s.jump('last')
    case 'hideOverlays': void useOverlays.getState().cmd({ type: 'hideAll' }); return
    case 'black': return s.cmd({ type: 'black' })
    case 'clearText': return s.cmd({ type: 'clearText' })
    case 'clearBackground': return s.cmd({ type: 'clearBackground' })
    case 'clearAll': { void clearAllLive(); return }
    case 'freeze': return s.cmd({ type: 'freeze' })
    case 'testPattern': return s.cmd({ type: 'testPattern' })
    case 'search': { const el = document.getElementById('global-search'); el?.focus(); (el as HTMLInputElement | null)?.select(); return }
    case 'save': void s.saveNow(); void usePresentations.getState().saveNow(); return
    case 'undo': if (s.settings.ui?.serviceMode) return; if (s.mode === 'songs') s.undoSong(); else if (s.mode === 'presentations') usePresentations.getState().undo(); return
    case 'redo': if (s.settings.ui?.serviceMode) return; if (s.mode === 'songs') s.redoSong(); else if (s.mode === 'presentations') usePresentations.getState().redo(); return
  }
}

/** Help, as the open dialog or over an editor or Settings; and what its "Show me" points at. */
function HelpHost() {
  const dialog = useOperator((s) => s.dialog)
  const over = useHelp((s) => s.over)
  // The window under it was closed (a clicker, the phone): Help goes with it.
  useEffect(() => { if (over && (!dialog || dialog === 'help')) useHelp.getState().set({ over: false }) }, [over, dialog])
  return <>{(dialog === 'help' || (over && dialog)) && <HelpPanel />}<HelpPointer /><TutorialCard /></>
}

/** Key handling uses the (possibly customized) bindings. Plain keys never fire while typing; only Ctrl combos marked for it do. */
function useShortcuts() {
  const overrides = useOperator((s) => s.settings.shortcuts)
  useEffect(() => {
    const lookup = buildLookup(resolveBindings(overrides))
    const onKey = (e: KeyboardEvent) => {
      const s = useOperator.getState()
      if (e.key === '?' && !e.ctrlKey && !e.metaKey && !e.altKey && !s.dialog && !isTyping(e.target)) { e.preventDefault(); s.setDialog('help'); return }
      const combo = eventToCombo(e)
      if (!combo) return
      const id = lookup.get(combo)
      // Round 130: Next and Previous are decided in onClicker alone. When it leaves the key (a list, a slider, words being typed),
      // the key belongs to that control, so it must not turn the slide here either.
      // Round 212: Space, and a key of one's own for Next or Previous, are no clicker keys: they are decided here, as every other
      // shortcut is (Round 130 had left them with nobody, so Space did nothing). Lists, tabs and menus keep their Space.
      if ((id === 'next' || id === 'previous') && !plainStep(e.key, keyFocus(e.target))) return
      if (s.dialog) return
      if (!id) { if (!isTyping(e.target) && runHotkey(combo, s)) e.preventDefault(); return }
      if (isTyping(e.target) && !(ACTION_BY_ID[id].whileTyping && combo.includes('Ctrl+'))) return
      e.preventDefault()
      runAction(id, s)
    }
    // A focused button would otherwise also "click" when Space is released.
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === ' ' && !useOperator.getState().dialog && !isTyping(e.target)) e.preventDefault()
    }
    // Round 130: clicker keys are looked at first (capture phase, before any menu, pop-up, dialog or question can keep them),
    // so Next / Previous work wherever the focus is. clickerAction keeps typing, sliders, lists and menus working as before.
    const onClicker = (e: KeyboardEvent) => {
      const combo = eventToCombo(e)
      const id = combo ? lookup.get(combo) : undefined
      const move = id === 'next' || id === 'previous' ? id : null
      const act = clickerAction({ key: e.key, ctrl: e.ctrlKey, alt: e.altKey, meta: e.metaKey, repeat: e.repeat }, move, keyFocus(e.target))
      if (!act) return
      e.preventDefault(); e.stopImmediatePropagation()
      useOperator.getState().step(act === 'next' ? 1 : -1)
    }
    window.addEventListener('keydown', onClicker, true)
    window.addEventListener('keydown', onKey)
    window.addEventListener('keyup', onKeyUp)
    return () => { window.removeEventListener('keydown', onClicker, true); window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKeyUp) }
  }, [overrides])
}

/** What the folded left column is called, and how many entries it holds, so it is clear what is folded away. */
function useSidebarTitle(): { title: string; count: number | null } {
  const { mode, playlist, playlists, songs, recent } = useOperator()
  const presCount = usePresentations((s) => s.list.length)
  const themeCount = useThemes((s) => s.themes.length)
  const tab = usePlaylistTab((s) => s.tab)
  switch (mode) {
    case 'playlists': {
      return playlist && tab === 'order' ? { title: 'Service order', count: playlist.items.length } : { title: 'Services', count: playlists.filter((p) => !p.isTemplate).length }
    }
    case 'songs': return { title: 'Songs', count: songs.length }
    case 'presentations': return { title: 'Presentations', count: presCount }
    case 'recent': return { title: 'Recently used', count: recent.length }
    case 'themes': return { title: 'Themes', count: themeCount }
    default: return { title: 'List', count: null }
  }
}

/**
 * The folded left column: the open button, then the list's name written down the strip with its count. Click anywhere to unfold.
 * Round 101: it lies over the left edge of the column while the column narrows, so nothing fades, slides or pops in; only its
 * icon turns over (when the fold was just made, not when LeurCast starts folded).
 */
function FoldedSidebar({ onOpen, flip }: { onOpen: () => void; flip: boolean }) {
  const { title, count } = useSidebarTitle()
  return (
    <button onClick={onOpen} aria-label={`Show the list: ${title}${count !== null ? ` (${count})` : ''}`} title={`Show ${title}`} data-folded-strip
      className="group absolute inset-y-0 start-0 z-10 flex w-11 min-h-0 flex-col items-center gap-3 overflow-hidden border-r border-line bg-panel py-2 text-muted hover:bg-raised hover:text-ink">
      <span className="rounded-lg p-2 group-hover:bg-raised"><PanelLeftClose size={17} aria-hidden className={`fold-icon is-folded ${flip ? 'fold-flip' : ''}`} /></span>
      <span className="whitespace-nowrap text-[12px] font-bold uppercase tracking-[0.14em]" style={{ writingMode: 'vertical-rl' }}>{title}</span>
      {count !== null && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-preview px-1 text-[11px] font-bold text-onaccent">{count}</span>}
    </button>
  )
}

/**
 * The left column. Round 101 (user: "the labels disappear and reappear while it hides and shows"): folding and unfolding is now
 * one movement, the column's width gliding (the app's grid), with the list kept as it is and clipped by the column's edge, like
 * a drawer. Before, the list faded and slid away, then a separate strip faded in (and the other way round), so the words blinked.
 */
function Sidebar() {
  const mode = useOperator((s) => s.mode)
  const collapsed = useLayout((s) => s.collapsed)
  const toggle = useLayout((s) => s.toggle)
  const width = sidebarWidthOf(useUi(), mode)
  const [flips, setFlips] = useState(0) // folds and unfolds made here, so the toggle icon turns over only after a real toggle
  const flip = () => { setFlips((n) => n + 1); toggle() }
  return (
    <SidebarFoldContext.Provider value={flip}>
    <SidebarFlipContext.Provider value={flips}>
    {/* Round 40: the column clips its content (inner div) but not its edge, so the resize grip that straddles the border is whole. */}
    <div data-sidebar data-folded={collapsed ? '' : undefined} className="relative flex min-h-0 min-w-0 flex-col border-r border-line bg-panel">
      {!collapsed && <ResizeHandle side="right" cssVar="--sidebar-w" width={width} min={SIDEBAR_MIN} max={SIDEBAR_MAX} label="Width of the list"
        onDone={(w) => updateUi((u) => ({ ...u, sidebarWidth: { ...u.sidebarWidth, [mode]: w } }), 0)}
        onReset={() => updateUi((u) => { const sw = { ...u.sidebarWidth }; delete sw[mode as keyof typeof sw]; return { ...u, sidebarWidth: sw } }, 0)} />}
      <div className="sidebar-body flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden" inert={collapsed} aria-hidden={collapsed || undefined}>
      <div data-follow-width="--sidebar-w" className="flex min-h-0 flex-1 flex-col overflow-hidden" style={{ minWidth: `${width}px` }}>
      {mode === 'songs' && <SongList />}
      {mode === 'playlists' && <PlaylistSidebar />}
      {mode === 'recent' && <RecentList />}
      {mode === 'themes' && <ThemeList />}
      {mode === 'presentations' && <PresentationSidebar />}
      {mode === 'bible' && <BibleSidebar />}
      </div>
      </div>
      {collapsed && <FoldedSidebar onOpen={flip} flip={flips > 0} />}
    </div>
    </SidebarFlipContext.Provider>
    </SidebarFoldContext.Provider>
  )
}

/**
 * Moves to the next slide by itself when the live slide has an auto-advance time. The wait starts when a different slide goes live,
 * restarts after Black or Freeze are released, and stops at the end of the list or when the slide is not in the open list.
 */
function useAutoAdvance(): void {
  const cur = useOperator((s) => s.live.current)
  const held = useOperator((s) => s.live.black || !!s.live.frozen || s.live.testPattern)
  const sec = cur?.advanceSec ?? 0
  useEffect(() => {
    if (!cur || !sec || held) return
    const t = setTimeout(() => {
      const s = useOperator.getState()
      if (s.live.current?.id !== cur.id || s.live.black || s.live.frozen) return
      const page = computePlayable(s.mode, s.slides, s.song, s.playlist, s.extraSlides)
      // Round 129: also when the operator is on another page: the live presentation moves on by itself.
      const list = page.some((x) => x.id === cur.id) ? page : s.liveList
      const i = list.findIndex((x) => x.id === cur.id)
      if (i >= 0 && i < list.length - 1) s.goLiveInLiveList(list[i + 1])
    }, sec * 1000)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cur?.id, sec, held])
}

/** Applies the language, interface scale, window style and accent to the operator window only. A look being tried in Settings shows first. */
function useAppearance(): void {
  const language = useOperator((s) => s.settings.language)
  useEffect(() => {
    document.documentElement.lang = language
    document.documentElement.dir = isRtl(language) ? 'rtl' : 'ltr'
  }, [language])
  useEffect(() => {
    // A brand-new operator starts in the computer's own language when it is one of the 14.
    if (tourSeen()) return
    const pick = pickLanguage(navigator.languages ?? [navigator.language])
    const s = useOperator.getState()
    if (pick !== 'en' && s.settings.language === 'en') void s.saveSetting('language', pick)
  }, [])
  const scale = useOperator((s) => s.settings.uiScale)
  useEffect(() => {
    ;(document.documentElement.style as CSSStyleDeclaration & { zoom: string }).zoom = String((scale ?? 100) / 100)
  }, [scale])
  const saved = useOperator((s) => s.settings)
  const preview = useAppearancePreview()
  const look: Look = {
    appearance: preview.appearance ?? saved.appearance ?? 'graphite',
    accentTheme: (preview.accentTheme ?? saved.accentTheme ?? 'prism-slate') as Look['accentTheme'],
    accentColor: preview.accentColor ?? saved.accentColor ?? '#19c98a'
  }
  const icons = useUi().icons
  const key = `${look.appearance}|${look.accentTheme}|${look.accentColor}|${JSON.stringify(icons)}`
  useEffect(() => {
    const root = document.documentElement
    for (const [name, value] of Object.entries(styleVars(look))) root.style.setProperty(name, value)
    // Your own icon colours replace the theme's, kind by kind.
    if (icons.custom) for (const [hue, c] of Object.entries(icons.colors)) if (c) root.style.setProperty(`--ic-${hue}`, c)
    root.dataset.appearance = look.appearance
    root.dataset.scheme = String(styleVars(look)['color-scheme'] ?? 'dark') // light or dark: toasts and pop-ups pick their shadow from it
    root.dataset.icons = icons.mode === 'theme' ? iconModeOf(look) : icons.mode
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
}

/** A phone asked for a Bible passage on the audience screen: load it in its translation, as the Scripture view would, and put the first slide live. */
async function sendScriptureFromPhone(version: string, reference: string): Promise<void> {
  const b = useBible.getState()
  try {
    if (b.current() !== version && b.translations.some((t) => t.abbreviation === version)) await b.selectTranslation(version)
    await useBible.getState().show(reference)
    const first = useBible.getState().slides[0]
    if (!first) { toast(`The phone asked for ${reference}, but it could not be found.`, 'warn'); return }
    useOperator.getState().goLiveSlide(first)
  } catch (e) { toast((e as Error).message, 'warn') }
}

/** Round 75: the slide that was live when a phone put a full-screen text or photo up, so Take it down can bring it back. */
let beforePhoneQuick: Slide | null = null
function rememberBeforeQuick(cur: Slide | null | undefined): void { if (cur && !cur.id.startsWith('quick-')) beforePhoneQuick = cur }

/**
 * Round 77: when the audience screen struggles with the playing video, the stage display and the Live monitor turn to a still
 * picture by themselves (Settings › Performance); the operator is told once per video, so nobody wonders why they stopped moving.
 */
function useHeavyVideoNote(): void {
  const heavy = useMedia((s) => !!s.playback.heavy)
  const title = useMedia((s) => s.playback.asset?.title ?? '')
  const setting = useOperator((s) => s.settings.videoCopies ?? 'auto')
  useEffect(() => {
    if (!heavy || setting !== 'auto') return
    toast(`“${title}” is heavy for this computer, so the stage display and the Live monitor now show a still picture and the audience screen gets all the power. (Settings › Performance)`, 'info', { key: 'heavy-video' })
  }, [heavy, title, setting])
}

export function Operator() {
  useAppearance()
  useHeavyVideoNote()
  useEffect(() => startLicense(), [])
  useEffect(() => startAutoTitles(), [])
  usePtzUsb()
  useAppMessages()
  useAutoAdvance()
  useEffect(() => {
    // Closing LeurCast asks in the app's own dialog (main falls back to the system one only if this window cannot answer).
    return window.api.quit?.onAsk((detail) => {
      window.api.quit.shown()
      void confirmAsk(detail, { title: 'Quit LeurCast?', ok: 'Quit LeurCast', cancel: 'Cancel', red: true }).then((yes) => window.api.quit.answer(yes))
    })
  }, [])
  useEffect(() => {
    // A new operator gets the tour once. It is always available from Help.
    if (tourSeen()) return
    const t = setTimeout(() => { if (!useOperator.getState().dialog) useOperator.getState().setDialog('tour') }, 900)
    return () => clearTimeout(t)
  }, [])
  const { init, ready, dialog, audience, mode } = useOperator()
  // The first-run checklist follows the tour (or opens at start once the tour was seen) until "Don't show again".
  const checklistDone = useOperator((s) => s.settings.setupChecklistDone)
  const checklistShown = useRef(false)
  useEffect(() => {
    if (!ready || checklistDone || checklistShown.current || dialog || !tourSeen()) return
    const t = setTimeout(() => { if (!useOperator.getState().dialog) { checklistShown.current = true; useOperator.getState().setDialog('checklist') } }, 1200)
    return () => clearTimeout(t)
  }, [ready, checklistDone, dialog])
  const t = useT()
  const rehearsing = useOperator((s) => s.live.rehearsal)
  const stageToo = useOperator((s) => s.live.stageToo === true)
  const setRehearsal = useOperator((s) => s.setRehearsal)
  useEffect(() => {
    void init()
    void useMedia.getState().init()
    void useThemes.getState().load()
    void useOverlays.getState().init()
    void useChat.getState().init()
    void useControl.getState().init()
    // Next/Back pressed on a phone. With nothing on air, Next puts the selected slide live (as a presenter would expect).
    const stopOutline = startRemoteOutlineSync()
    const stopRemote = window.api.macros.onRemote((c) => {
      const s = useOperator.getState()
      if (c.type === 'goto') { const slide = outlineSlide(c.slideId); if (slide) s.goLiveSlide(slide); return }
      if (c.type === 'streamSend') { sendSlideToStream(outlineSlide(c.slideId)); return } // round 144
      if (c.type === 'sermon') { useSermon.getState().step(c.op === 'next' ? 1 : -1); return }
      if (c.type === 'black') { s.cmd({ type: 'black' }); return }
      if (c.type === 'item') { s.stepItem(c.op === 'next' ? 1 : -1); return }
      if (c.type === 'scripture') { void sendScriptureFromPhone(c.version, c.reference); return }
      if (c.type === 'quickShow') { rememberBeforeQuick(s.live.current); s.goLiveSlide(quickTextSlide(c.text, '#101828')); s.ensureAudience(); return }
      if (c.type === 'quickPhoto') { rememberBeforeQuick(s.live.current); s.goLiveSlide(quickPhotoSlide({ id: c.assetId, name: c.name }, 'contain')); s.ensureAudience(); return }
      if (c.type === 'quickLoop') { rememberBeforeQuick(s.live.current); s.goLiveSlide(quickLoopSlide(c.motion, c.name)); s.ensureAudience(); return }
      // Round 70: a video picked on the phone plays at once with its sound, like Quick show › Video here.
      // Round 74: a phone took down its full-screen text or photo: back to the service, or a clear screen when there was none.
      // Round 75: also outside a service (a song opened from Songs), the slide that was live before comes back.
      if (c.type === 'quickClear') {
        if (!s.live.current?.id.startsWith('quick-')) return
        const before = beforePhoneQuick; beforePhoneQuick = null
        if (s.returnTo) void returnToFlow(); else if (before) s.goLiveSlide(before); else s.cmd({ type: 'clearAll' })
        return
      }
      if (c.type === 'back') { void returnToFlow(); return } // round 158: the technician desk's "Back to …"
      if (c.type === 'note') { toast(c.text, 'info', { key: 'phone-note' }); return } // one line, replaced by the next change
      if (c.type === 'quickVideo') {
        s.ensureAudience()
        void window.api.media.command({ type: 'load', asset: { id: c.assetId, kind: 'video', title: c.name }, autoplay: true })
          .catch((e: Error) => toast(`Could not start the video from the phone: ${e.message}`, 'warn'))
        return
      }
      // Round 129: a clicker key caught inside an embedded web page acts exactly like the same key on LeurCast's own page.
      if ((c.type === 'next' || c.type === 'previous') && c.clicker) { s.step(c.type === 'next' ? 1 : -1); return }
      // Round 158: a countdown or video item sent live counts as live, so Next goes on from it instead of sending it again.
      if (c.type === 'next' && !s.navSlide()) s.goLive()
      else s.step(c.type === 'next' ? 1 : -1, { move: c.move === true })
    })
    const stopFeed = startStageFeedSync()
    void usePresentations.getState().load()
    void useBible.getState().load()
    const flush = () => { void usePresentations.getState().saveNow() }
    window.addEventListener('beforeunload', flush)
    return () => { window.removeEventListener('beforeunload', flush); stopFeed(); stopRemote(); stopOutline() }
  }, [init])
  useEffect(() => { if (ready) migrateLegacyLayout() }, [ready])
  usePerformanceEngine()
  useServiceClockTracking()
  useServiceStart()
  useServiceClockPublish()
  useScheduler()
  useShortcuts()
  useMidiControl()
  useReturnAfterDesign()
  const folded = useLayout((s) => s.collapsed)
  const railFolded = useRail((s) => s.collapsed)
  const audienceLayout = useOperator((s) => s.settings.audienceLayout ?? DEFAULT_AUDIENCE_LAYOUT)
  const docked = useOperator((s) => s.settings.monitorDock !== 'top' || s.mode === 'bible')
  const ui = useUi()
  // A width dragged a moment ago is held in a CSS variable until the saved value arrives; then the variable is dropped.
  useEffect(() => { const r = document.querySelector<HTMLElement>('[data-shell]'); r?.style.removeProperty('--sidebar-w'); r?.style.removeProperty('--rail-w') }, [ui.sidebarWidth, ui.railWidth, mode])
  if (!ready) return <div className="grid h-full place-items-center text-muted">Starting…</div>
  const hasSidebar = SIDEBAR_MODES.includes(mode)
  // Column widths: the list (folded, or the width you dragged it to), the slides, and the right column. They glide when they change.
  const left = hasSidebar ? (folded ? '44px' : `var(--sidebar-w, ${sidebarWidthOf(ui, mode)}px)`) : null
  const right = railFolded ? '44px' : `var(--rail-w, ${ui.railWidth ?? railDefault(docked)}px)`
  return (
    <ShowTransparencyContext.Provider value={true}>
    <AudienceLayoutContext.Provider value={audienceLayout}>
    <div data-shell className="app-shell grid h-full grid-rows-[52px_44px_auto_minmax(0,1fr)_auto_76px]" style={{ gridTemplateColumns: [left, 'minmax(0,1fr)', right].filter(Boolean).join(' ') }}>
      <TopBar />
      <ModuleBar />
      <StandInSound />
      <div className="col-span-full">
        <RecoveryBanner />
        {audience.warning && (
          <div role="alert" className="flex items-center gap-3 border-b border-warn bg-warn/15 px-4 py-2 text-sm text-warn">
            <span>{audience.warning}</span>
          </div>
        )}
        {rehearsing && (
          <div role="status" className="flex items-center gap-3 border-b border-warn bg-warn/20 px-4 py-1.5 text-sm font-semibold text-warn">
            <span className="min-w-0 flex-1">{t(stageToo ? 'banner.rehearsalStage' : 'banner.rehearsal')}</span>
            <label className="flex shrink-0 items-center gap-1.5" title="The stage display shows what you practise, with the times of the plan. The audience screen, OBS and the stream stay as they are.">
              <input type="checkbox" data-rehearsal-stage checked={stageToo} onChange={(e) => { setRehearsal(true, e.target.checked); e.target.blur() /* the space bar must not switch it */ }} /> {t('banner.stageToo')}
            </label>
            <button className="shrink-0 rounded-sm border border-warn px-3 py-0.5 hover:bg-warn/20" onClick={() => setRehearsal(false)}>{t('banner.exit')}</button>
          </div>
        )}
      </div>
      {/* Round 52: a fault in one column leaves the others, the top bar and the bottom bar (Black screen, Next…) working. */}
      {hasSidebar && <ErrorBoundary key={`side-${mode}`} where="sidebar" mode="panel"><Sidebar /></ErrorBoundary>}
      <ErrorBoundary key={`work-${mode}`} where="workspace" mode="panel"><Workspace /></ErrorBoundary>
      <ErrorBoundary where="right column" mode="panel"><RightRail /></ErrorBoundary>
      <div className="col-span-full">{ui.strips.filter((s) => !ui.hidden.includes(s) && !(FLOATING_STRIPS as readonly string[]).includes(s)).map((s) => <Fragment key={s}>{STRIPS[s]}</Fragment>)}<MediaTransport /></div>
      <FloatingToolPanel />
      <AudioPlayer />
      <ControlBar />
      {dialog === 'settings' && <SettingsDialog />}
      {dialog === 'tour' && <Tour />}
      {dialog === 'checklist' && <SetupChecklist />}
      {dialog === 'editWebLink' && <WebLinkDialog />}
      {dialog === 'importSlides' && <ImportSlidesDialog />}
      {dialog === 'chordEditor' && <ChordEditor />}
      {dialog === 'chords' && <ChordSettings />}
      {dialog === 'shortcuts' && <ShortcutsDialog />}
      {dialog === 'support' && <SupportDialog />}
      {dialog === 'newSong' && <NewSongDialog />}
      {dialog === 'importSong' && <LyricsImportDialog />}
      {dialog === 'newPlaylist' && <NewPlaylistDialog />}
      {dialog === 'addSong' && <AddSongDialog />}
      {dialog === 'addSlide' && <AddSlideDialog />}
      {dialog === 'addPresentation' && <AddPresentationDialog />}
      {dialog === 'addBible' && <AddBibleDialog />}
      {dialog === 'newPresentation' && <NewPresentationDialog />}
      {dialog === 'addWeb' && <WebContentDialog />}
      {dialog === 'addCountdown' && <AddCountdownDialog />}
      <UpdateNotice />
      <FirewallNotice />
      <DeskPairPrompt />
      {dialog === 'addCamera' && <AddCameraDialog />}
      {dialog === 'designSlide' && <SlideDesigner />}
      {dialog === 'editCountdown' && <CountdownEditor />}
      {dialog === 'designCountdown' && <CountdownDesigner />}
      {dialog === 'editExtras' && <ExtraOutputsEditor />}
      {dialog === 'editOutput2' && <Output2Editor />}
      {dialog === 'editStage' && <StageEditor />}
      {dialog === 'editAudience' && <AudienceEditor />}
      {dialog === 'remoteDesign' && <RemoteDesigner />}
      {dialog === 'songStudio' && <SongStudio />}
      <BibleImportDialog />
      <PrintRoot />
      {dialog === 'transfer' && <TransferDialog />}
      <HelpHost />
      {dialog === 'checkSongs' && <SongCheckDialog />}
      {dialog === 'planningCenter' && <PlanningCenterDialog />}
      <SlideEditorDialog />
      {dialog === 'ccliReport' && <CcliReportDialog />}
      {dialog === 'runSheet' && <RunSheetDialog />}
      {dialog === 'diagnostics' && <DiagnosticsDialog />}
      <MediaPickerDialog />
      <PromptHost />
      <BulkBackgroundHost />
      <ConfirmHost />
      <StickyNotes />
      <MusicMiniPlayer />
      <Toasts />
      <TextFitMeter />
      <ShrinkProgress />
    </div>
    </AudienceLayoutContext.Provider>
    </ShowTransparencyContext.Provider>
  )
}
