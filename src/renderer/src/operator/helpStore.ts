import { create } from 'zustand'
import type { BookId } from '@shared/book'
import { bookOf } from '@shared/manual'
import { PLACES, screenIdOf, spotOf, type HelpSpot, type PlaceId, type ScreenId } from '@shared/helpCenter'
import type { TourBox } from '@shared/tourPlace'
import { useControlTab } from './ControlViews'
import { showSidebar, usePlaylistTab, useRail } from './layoutStore'
import { useMedia } from './mediaStore'
import { openMode, openModule } from './navigation'
import { usePresentations } from './presentationStore'
import { openSettingsAt, type Section } from './SettingsDialog'
import { useShowView, type ShowView, type TimersTab } from './showView'
import { useOperator, type Mode } from './store'

/** What "Show me" is pointing at: the part itself when it is on the screen, or the screen with a word about when it shows. */
export interface HelpPoint { topicId: string; /** the chapter of the handbook or the manual it was pressed in */ chapter?: string; spot: HelpSpot; el: HTMLElement | null; found: boolean }
interface HelpState {
  /** Help opened over an editor or Settings, which stays open behind it. (From everywhere else Help is the dialog 'help'.) */
  over: boolean
  /** The topic to open with; read once when Help opens. */
  wanted: string | null
  /** The handbook or the manual opens at this chapter (and, coming back from Show me, at the line it was pressed in); read once. */
  book: { id: BookId; chapter: string | null; line?: string } | null
  /** Help opens on the list of tutorials; read once. */
  learn: boolean
  point: HelpPoint | null
  set: (p: Partial<Pick<HelpState, 'over' | 'wanted' | 'book' | 'learn' | 'point'>>) => void
}
export const useHelp = create<HelpState>((set) => ({ over: false, wanted: null, book: null, learn: false, point: null, set: (p) => set(p) }))

/** The page of Settings that is open (Settings itself keeps it up to date). */
export const settingsPage: { now: string | null } = { now: null }

export function screenNow(): ScreenId {
  const s = useOperator.getState(), show = useShowView.getState()
  return screenIdOf({
    mode: s.mode, view: show.view, timersTab: show.tab, controlTab: useControlTab.getState().tab, announcements: usePresentations.getState().category === 'announcements',
    motion: useMedia.getState().category === 'motion', settingsPage: s.dialog === 'settings' ? settingsPage.now ?? 'general' : null, editor: s.dialog
  })
}

/** Opens the Help Center for the screen in front, or at a topic. Over an editor or Settings it opens on top, so nothing there is closed. */
export function openHelp(topicId: string | null = null, book: HelpState['book'] = null): void {
  const s = useOperator.getState()
  useHelp.getState().set({ wanted: topicId, book, learn: false, point: null })
  if (s.dialog && s.dialog !== 'help') useHelp.getState().set({ over: true })
  else s.setDialog('help')
}

export const openBook = (id: BookId, chapter: string | null = null, line?: string): void => openHelp(null, { id, chapter, line })
export const openChapter = (chapter: string, line?: string): void => openBook(bookOf(chapter).id, chapter, line)

export function openTutorials(): void { openHelp(); useHelp.getState().set({ learn: true }) }
/** Closes Help and starts a tutorial, or goes on where it was left. */
export function runTutorial(id: string, goOn = false): void {
  useHelp.getState().set({ over: false, point: null })
  useOperator.getState().setDialog(null)
  void import('./tutorialStore').then((m) => m.useTutorial.getState().start(id, goOn))
}
export const sameBox = (a: TourBox | null, b: TourBox | null): boolean => a === b || (!!a && !!b && a.top === b.top && a.left === b.left && a.width === b.width && a.height === b.height)

const nextFrame = (): Promise<void> => new Promise((r) => requestAnimationFrame(() => r()))

/** Some pages (the Bible, the layout editors) have no right column: then the open service or the songs come in front. */
async function railShown(spot: HelpSpot): Promise<void> {
  await nextFrame()
  const s = useOperator.getState(), clock = spot.at?.some((a) => a.includes('Service clock')) // it is there only beside the open service
  if (clock ? !!s.playlist && s.mode !== 'playlists' : !lookFor(spot)) await openMode(s.playlist ? 'playlists' : 'songs')
}

/** Opens a place in the app. It only changes what the operator sees: nothing goes to the audience, the stage or the stream. */
export async function openPlace(spot: HelpSpot, anchor?: string): Promise<void> {
  const [id, part] = spot.place.split(':') as [string, string | undefined]
  switch (id) {
    case 'top': case 'bottom': return
    case 'rail': if (useRail.getState().collapsed) useRail.getState().toggle(); await railShown(spot); return
    case 'announcements': await openMode('presentations', { presCategory: 'announcements' }); return
    case 'playlists': await openMode('playlists'); if (part === 'services') usePlaylistTab.getState().setTab('services'); showSidebar(); return
    case 'media': await openModule('media', { media: { type: null, category: part === 'motion' ? 'motion' : null } }); return
    case 'overlays': useShowView.getState().setTab(part as TimersTab); await openModule('overlays'); return
    case 'audience': case 'stage': case 'streaming': await openModule(id as Exclude<ShowView, 'countdown'>); return
    case 'control': useControlTab.getState().set(part as Parameters<ReturnType<typeof useControlTab.getState>['set']>[0]); await openMode('control'); return
    case 'settings': openSettingsAt(part as Section, anchor); return
    default: await openMode(id as Mode); if (id !== 'bible' && id !== 'recent') showSidebar()
  }
}

const seen = (el: Element | null): el is HTMLElement => !!el && el.getClientRects().length > 0 && el.getBoundingClientRect().width > 0
/** The part to point at: the first of the topic's selectors that shows. One inside a closed fold is unfolded first. */
function lookFor(spot: HelpSpot): HTMLElement | null {
  for (const sel of spot.at ?? []) {
    for (const el of document.querySelectorAll<HTMLElement>(sel)) {
      const fold = el.closest('details:not([open])')
      if (fold && fold !== el) (fold as HTMLDetailsElement).open = true
      if (seen(el)) return el
    }
  }
  return null
}
/** Where to point when the part itself does not show: the tab or page it is on. */
function placeMark(place: PlaceId): HTMLElement | null {
  const id = place.split(':')[0]
  const sel = id === 'settings' ? '[data-settings-nav] [aria-selected="true"]' : id === 'control' ? 'section[aria-label="Show control"] [role="tab"][aria-selected="true"]'
    : id === 'overlays' ? 'section[aria-label="Timers, messages and props"] [role="tab"][aria-selected="true"]' : id === 'top' || id === 'bottom' || id === 'rail' ? null : 'nav[aria-label="Workspaces"] [aria-current="page"]'
  const el = sel ? document.querySelector<HTMLElement>(sel) : null
  return seen(el) ? el : null
}

let turn = 0
/** "Show me": closes Help, opens the screen a topic is about and points at the part. It never presses anything. */
export async function showMe(topicId: string, chapter?: string): Promise<boolean> {
  const spot = spotOf(topicId)
  if (!spot || !(spot.place in PLACES)) return false
  const mine = ++turn, s = useOperator.getState()
  useHelp.getState().set({ over: false, point: null, wanted: null, book: null })
  s.setDialog(null)
  await nextFrame()
  const first = spot.at?.[0]?.match(/^\[data-anchor="([a-z0-9-]+)"\]$/)?.[1]
  await openPlace(spot, first)
  const until = performance.now() + (spot.at?.length ? 1500 : 0)
  let el = lookFor(spot)
  while (!el && performance.now() < until) { await nextFrame(); if (mine !== turn) return false; el = lookFor(spot) }
  const found = !!el || !spot.at?.length
  if (!el) el = placeMark(spot.place)
  if (mine !== turn) return false
  // Settings scrolls to its own cards (openSettingsAt); everything else is brought into view here.
  if (el && !(first && found && spot.place.startsWith('settings'))) el.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  useHelp.getState().set({ point: { topicId, chapter, spot, el, found } })
  return found
}
