import { create } from 'zustand'
import type { AnimPart, AnimPhase } from '@shared/slideEdit'

/** Round 179: what the slide designer remembers about itself (never part of the presentation). */
export type RailTab = 'designs' | 'elements' | 'text' | 'pictures' | 'background' | 'styles' | 'layers' | 'animate'
export interface DesignView { grid: boolean; margins: boolean; rulers: boolean; snap: boolean; strip: boolean; props: boolean; timeline: boolean }
const VIEW: DesignView = { grid: false, margins: false, rulers: false, snap: true, strip: true, props: true, timeline: false }
const KEY = 'leurcast.designView'
const loadView = (): DesignView => {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>; return Object.fromEntries(Object.entries(VIEW).map(([k, d]) => [k, typeof v[k] === 'boolean' ? v[k] : d])) as unknown as DesignView } catch { return VIEW }
}

/** A short show on the canvas: one effect on some objects, or (with `effect` missing) the whole slide with all its clicks. */
export interface Play { key: number; effect?: { ids: string[]; phase: AnimPhase; part: AnimPart }; fromSlide?: string | null }

interface DesignUi {
  tab: RailTab | null
  setTab: (t: RailTab | null) => void
  view: DesignView
  toggle: (k: keyof DesignView, on?: boolean) => void
  /** Zoom in percent of the real screen size; 0 fits the slide into the window. */
  zoom: number
  setZoom: (z: number) => void
  crop: string | null
  setCrop: (id: string | null) => void
  editing: string | null
  setEditing: (id: string | null) => void
  play: Play | null
  playSlide: (fromSlide?: string | null) => void
  playEffect: (ids: string[], phase: AnimPhase, part: AnimPart) => void
  stop: () => void
  notice: { text: string; bad?: boolean; n: number } | null
  say: (text: string, bad?: boolean) => void
  /** All slides as a wall of pictures instead of the canvas. */
  wall: boolean
  setWall: (on: boolean) => void
}
let n = 0
export const useDesignUi = create<DesignUi>((set, get) => ({
  tab: 'designs', setTab: (tab) => set({ tab }),
  view: loadView(),
  toggle: (k, on) => { const view = { ...get().view, [k]: on ?? !get().view[k] }; try { localStorage.setItem(KEY, JSON.stringify(view)) } catch { /* not remembered */ } set({ view }) },
  zoom: 0, setZoom: (z) => set({ zoom: z <= 0 ? 0 : Math.min(400, Math.max(10, Math.round(z))) }),
  crop: null, setCrop: (crop) => set({ crop, play: null }),
  editing: null, setEditing: (editing) => set({ editing }),
  play: null,
  playSlide: (fromSlide) => set({ play: { key: ++n, fromSlide: fromSlide ?? null }, crop: null, editing: null, wall: false }),
  playEffect: (ids, phase, part) => set({ play: { key: ++n, effect: { ids, phase, part } }, crop: null, editing: null }),
  stop: () => { if (get().play) set({ play: null }) },
  notice: null, say: (text, bad) => set({ notice: { text, bad, n: ++n } }),
  wall: false, setWall: (wall) => set({ wall, crop: null, editing: null, play: null })
}))
