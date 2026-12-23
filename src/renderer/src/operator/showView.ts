import { create } from 'zustand'

/** Which "show" workspace is open: the countdown, timers, messages and props, the audience display, the stage display or (Round 150) the stream. */
export type ShowView = 'countdown' | 'overlays' | 'audience' | 'stage' | 'streaming'
/** The tab open in Timers & messages (the countdown screen is its first tab). */
export type TimersTab = 'countdown' | 'timers' | 'messages' | 'props' | 'schedule'
/** Countdown is no longer a workspace of its own: it opens as the first tab of Timers & messages. */
export const useShowView = create<{ view: ShowView; tab: TimersTab; setView: (v: ShowView) => void; setTab: (t: TimersTab) => void }>((set) => ({
  view: 'overlays', tab: 'countdown',
  setView: (view) => set(view === 'countdown' ? { view: 'overlays', tab: 'countdown' } : { view }),
  setTab: (tab) => set({ tab })
}))
