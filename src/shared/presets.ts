/**
 * Round 151 (user, after Round 150's recommendations: "Transition presets: named effect and length, pickable from the stream bar and
 * scene steps" and "Camera layout presets: save several setups by name, switchable from the camera strip and the phone").
 *
 * Both are lists of named copies. Picking a preset copies its value into the place that uses it (the stream bar's transition, a scene
 * step's transition, the stream's or the projector's camera layout), so renaming or deleting a preset later never breaks a scene or
 * what is on the stream. The pickers show a preset's name while the value in use is the same as the preset's.
 */
import { isCameraScene, type CameraScene, type CameraSettings, type CameraTarget } from './camera'
import { isStreamTransition, type StreamTransition } from './streamTransition'

export interface TransitionPreset { id: string; name: string; transition: StreamTransition }
export interface CameraPreset { id: string; name: string; scene: CameraScene }

export const MAX_TRANSITION_PRESETS = 24
export const MAX_CAMERA_PRESETS = 24
export const PRESET_NAME_MAX = 40

/** Three starting points, so the list is not empty on a new install (they can be renamed or deleted like any other). */
export const DEFAULT_TRANSITION_PRESETS: TransitionPreset[] = [
  { id: 'tp-soft', name: 'Soft', transition: { type: 'crossfade', ms: 1000 } },
  { id: 'tp-quick', name: 'Quick', transition: { type: 'crossfade', ms: 300 } },
  { id: 'tp-glide', name: 'Glide', transition: { type: 'move', ms: 750 } }
]

const isId = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(v)
const isName = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= PRESET_NAME_MAX
function uniqueIds(list: { id: string }[]): boolean { return new Set(list.map((p) => p.id)).size === list.length }

export function isTransitionPreset(x: unknown): x is TransitionPreset {
  if (typeof x !== 'object' || x === null) return false
  const p = x as Record<string, unknown>
  return Object.keys(p).length === 3 && isId(p.id) && isName(p.name) && isStreamTransition(p.transition)
}
export function isTransitionPresets(x: unknown): x is TransitionPreset[] {
  return Array.isArray(x) && x.length <= MAX_TRANSITION_PRESETS && x.every(isTransitionPreset) && uniqueIds(x)
}
export function isCameraPreset(x: unknown): x is CameraPreset {
  if (typeof x !== 'object' || x === null) return false
  const p = x as Record<string, unknown>
  return Object.keys(p).length === 3 && isId(p.id) && isName(p.name) && isCameraScene(p.scene)
}
export function isCameraPresets(x: unknown): x is CameraPreset[] {
  return Array.isArray(x) && x.length <= MAX_CAMERA_PRESETS && x.every(isCameraPreset) && uniqueIds(x)
}

/** Cut has no length, so any two cuts are the same. */
export function sameTransition(a: StreamTransition | undefined, b: StreamTransition | undefined): boolean {
  if (!a || !b) return false
  return a.type === b.type && (a.type === 'cut' || a.ms === b.ms)
}
export function transitionPresetFor(list: TransitionPreset[], t: StreamTransition | undefined): TransitionPreset | null {
  return list.find((p) => sameTransition(p.transition, t)) ?? null
}

/** Field order does not matter (a scene saved by an older version may list them in another order); missing optional fields are equal to missing. */
function canon(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(canon)
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>
    return Object.fromEntries(Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => [k, canon(o[k])]))
  }
  return v
}
export function sameCameraScene(a: CameraScene, b: CameraScene): boolean {
  return JSON.stringify(canon(a)) === JSON.stringify(canon(b))
}
export function cameraPresetFor(list: CameraPreset[], scene: CameraScene): CameraPreset | null {
  return list.find((p) => sameCameraScene(p.scene, scene)) ?? null
}

/** The camera settings with a preset's whole layout (kind, size, place, background) on the stream, the projector or both. */
export function withCameraScene(c: CameraSettings, target: CameraTarget, scene: CameraScene): CameraSettings {
  const copy = (): CameraScene => structuredClone(scene)
  return {
    ...c,
    screen: target === 'screen' || target === 'both' ? copy() : c.screen,
    stream: target === 'stream' || target === 'both' ? copy() : c.stream
  }
}

/** A short id that is not in the list yet. */
export function newPresetId(prefix: string, list: { id: string }[]): string {
  for (;;) {
    const id = `${prefix}-${Math.random().toString(36).slice(2, 10)}`
    if (!list.some((p) => p.id === id)) return id
  }
}
/** A name not in the list yet: "Name", then "Name 2", "Name 3"… (cut to fit). */
export function freePresetName(base: string, list: { name: string }[]): string {
  const b = (base.trim() || 'Preset').slice(0, PRESET_NAME_MAX - 3)
  const taken = new Set(list.map((p) => p.name.toLowerCase()))
  if (!taken.has(b.toLowerCase())) return b
  for (let i = 2; ; i++) if (!taken.has(`${b} ${i}`.toLowerCase())) return `${b} ${i}`
}
