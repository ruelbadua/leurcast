import { useMemo } from 'react'
import { normalizeUiPrefs, type UiPrefs } from '@shared/uiPrefs'
import { useOperator } from './store'

/** The operator's layout preferences (always complete, even from an older settings file). */
export function useUi(): UiPrefs {
  const raw = useOperator((s) => s.settings.ui)
  return useMemo(() => normalizeUiPrefs(raw), [raw])
}

export const readUi = (): UiPrefs => normalizeUiPrefs(useOperator.getState().settings.ui)

let pending: UiPrefs | null = null
let timer: ReturnType<typeof setTimeout> | null = null

/**
 * Changes the layout preferences. They show at once and are written to the settings file after a short pause (so dragging a
 * sidebar or typing in a note does not write on every movement). Nothing is lost when the app closes: the last change is flushed.
 */
export function updateUi(change: (u: UiPrefs) => UiPrefs, delayMs = 400): void {
  const next = normalizeUiPrefs(change(pending ?? readUi()))
  pending = next
  useOperator.setState((s) => ({ settings: { ...s.settings, ui: next } }))
  if (timer) clearTimeout(timer)
  timer = setTimeout(flushUi, delayMs)
}

/** Saves now. Round 112: resolves once the main process has the new value (a folder just added can be listed straight away). */
export function flushUi(): Promise<void> {
  if (timer) { clearTimeout(timer); timer = null }
  const v = pending
  pending = null
  return v ? window.api.settings.set('ui', v).then(() => undefined, () => undefined) : Promise.resolve()
}

if (typeof window !== 'undefined') window.addEventListener('beforeunload', flushUi)
