import { create } from 'zustand'
import { initialOverlay } from '@shared/overlays'
import { DEFAULT_QUICK_SECONDS, parseQuickRequest, quickMessage, type QuickLook, type QuickRequest } from '@shared/chat'
import type { OverlayCommand, OverlayState } from '@shared/types'
import { useOperator } from './store'

interface OverlayStore {
  state: OverlayState
  open: boolean
  setOpen: (o: boolean) => void
  init: () => Promise<void>
  cmd: (c: OverlayCommand) => Promise<void>
  /** How long an announcement stays, in seconds; 0 = until it is hidden (round 205). */
  quickSeconds: number
  /** Round 206: how a message looks on the stage. */
  quickLook: QuickLook
  quick: (req: Partial<QuickRequest> & { text: string; look?: QuickLook }) => Promise<void>
}

export const useOverlays = create<OverlayStore>((set, get) => ({
  state: initialOverlay,
  open: false,
  quickSeconds: DEFAULT_QUICK_SECONDS,
  quickLook: 'normal',
  setOpen: (open) => set({ open }),
  init: async () => {
    const accept = (s: OverlayState) => set((p) => (s.revision >= p.state.revision ? { state: s } : p))
    window.api.overlay.onState(accept)
    accept(await window.api.overlay.state())
  },
  cmd: async (c) => {
    try { await window.api.overlay.command(c) } catch (e) { useOperator.getState().setNotice((e as Error).message) }
  },
  /** A short announcement typed on the spot (for example "slow down" to the band, or "Parents: room 3" over the screen). It hides itself, unless `seconds` is 0. */
  quick: async (req) => {
    const r = parseQuickRequest({ target: 'audience', seconds: DEFAULT_QUICK_SECONDS, position: 'lower', ...req })
    if (!r) return
    await get().cmd({ type: 'showMessage', message: { ...quickMessage(r, Date.now()), ...(req.seconds === 0 ? { autoHideSec: 0 } : {}), ...(req.look && req.look !== 'normal' && r.target !== 'audience' ? { attention: req.look } : {}) } })
  }
}))
