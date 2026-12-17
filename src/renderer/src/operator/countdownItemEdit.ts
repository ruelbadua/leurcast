import { create } from 'zustand'
import { LOOK_KEYS, applyCue, cueText, splitCountdownPatch, withLook, type CountdownCue } from '@shared/countdownItem'
import type { CountdownScreen, PlaylistItem } from '@shared/types'
import { useOperator } from './store'

/**
 * Round 102: the service item whose countdown the Countdown editor is changing (Edit on a countdown in a service), or null when the
 * editor was opened on its own. With an item, the timing (mode, length, target time) and the caption go to that item, so its card in
 * the service and its Go Live change. Round 110: so does the look (design, font, colours, background, animation): each countdown item
 * keeps its own, and the shared countdown screen (Timers) is not touched.
 */
export const useCountdownItemEdit = create<{ itemId: number | null }>(() => ({ itemId: null }))

/** The countdown item being edited (in the open service), or null. */
export function editedCountdownItem(): { itemId: number; cue: CountdownCue; custom: NonNullable<PlaylistItem['custom']> } | null {
  const id = useCountdownItemEdit.getState().itemId
  const item = id === null ? undefined : findItem(id)
  const c = item?.custom
  return item && c?.countdown ? { itemId: item.id, cue: c.countdown, custom: c } : null
}
const findItem = (id: number): PlaylistItem | undefined => useOperator.getState().playlist?.items.find((i) => i.id === id)

/** The countdown screen as this item shows it. */
export const screenForItem = (cd: CountdownScreen, cue: CountdownCue | null): CountdownScreen => (cue ? applyCue(cd, cue) : cd)

/** Saves an editor change: with an item, everything goes to that item (its cue, its look, its card text); otherwise to the shared countdown screen. */
export async function saveCountdownChange(p: Partial<CountdownScreen>): Promise<void> {
  const op = useOperator.getState()
  const it = editedCountdownItem()
  if (!it) { await op.saveSetting('countdown', { ...op.settings.countdown, ...p }); return }
  const shared = op.settings.countdown
  const { cue, rest } = splitCountdownPatch(it.cue, p)
  const hasLook = LOOK_KEYS.some((k) => k in rest)
  if (!cue && !hasLook) return
  const next = hasLook ? withLook(cue ?? it.cue, shared, rest) : (cue as CountdownCue)
  const c = it.custom
  await op.updateItemNow(it.itemId, { slide: { title: c.title, text: cueText(next, shared.caption), background: c.background, media: c.media ?? null, color: c.color, countdown: next, music: c.music } })
}

// The item is forgotten as soon as neither the Countdown editor nor the designer (opened from it) is showing.
useOperator.subscribe((s) => { if (s.dialog !== 'editCountdown' && s.dialog !== 'designCountdown' && useCountdownItemEdit.getState().itemId !== null) useCountdownItemEdit.setState({ itemId: null }) })
