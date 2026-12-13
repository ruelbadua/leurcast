import { create } from 'zustand'
import { FEATURES, can, initialLicenseState, needsMessage, type Feature, type LicenseState } from '@shared/license'
import { confirmAsk } from './confirm'
import { openSettingsAt } from './SettingsDialog'

/**
 * Round 47: the licence as the operator window sees it. The main process decides (and checks paid features again when they
 * start); this keeps the Licence card and the Pro badges up to date and asks before sending someone to the Licence card.
 */
interface LicenseStore { state: LicenseState; loaded: boolean; set: (s: LicenseState) => void }
export const useLicense = create<LicenseStore>((set) => ({ state: initialLicenseState(), loaded: false, set: (state) => set({ state, loaded: true }) }))

let started = false
/** Loads the licence once and follows changes (a licence installed, a trial ending). */
export function startLicense(): void {
  if (started || !window.api?.license) return
  started = true
  void window.api.license.state().then((s) => useLicense.getState().set(s)).catch(() => undefined)
  window.api.license.onState((s) => useLicense.getState().set(s))
}

export const useCan = (f: Feature): boolean => useLicense((s) => !s.loaded || can(s.state, f))

/**
 * Before a paid action: true when this computer's plan includes it. Otherwise explains what it is and offers the Licence card.
 * Until the licence has loaded, actions are allowed (the main process checks them again).
 */
export async function requireFeature(f: Feature): Promise<boolean> {
  const { state, loaded } = useLicense.getState()
  if (!loaded || can(state, f)) return true
  const tier = FEATURES[f].tier === 'studio' ? 'LeurCast Studio' : 'LeurCast Pro'
  if (await confirmAsk(`${FEATURES[f].what}\n\n${needsMessage(f)}`, { title: `${FEATURES[f].label}: ${tier}`, ok: 'See licence options', cancel: 'Not now' })) openSettingsAt('license', 'licence')
  return false
}
