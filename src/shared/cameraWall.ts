import { matchDevice, sceneUsesCamera, secondCameraOf, type CameraSettings } from './camera'

/**
 * Round 198: the live pictures of the cameras on the technician desk ("tap the picture you want on the stream").
 * One computer program can have a camera at a time on Windows, and the stream is drawn by a program of its own. So a camera the stream
 * has gives its picture from there, and only the others are opened by LeurCast itself, in a hidden window that is there only while a
 * desk is looking (main/cameraWall.ts). The stream always comes first.
 */
export interface WallCamera { id: string; name: string; deviceId: string; deviceLabel: string; mirror: boolean }
/** 'wait': no picture yet. 'stream': the stream has it and sends no picture (yet). 'paused': let go so the stream can open a camera. */
export type WallState = 'live' | 'wait' | 'stream' | 'paused' | 'error'
/** What a desk is told of one camera. `jpg` (base64) only when it is newer than the picture the desk has. */
export interface WallShot { id: string; name: string; mirror: boolean; state: WallState; note: string; n: number; jpg?: string }
/** A camera the hidden window opens: at the size and rate set in LeurCast, because whoever opens a camera first sets them for all its windows. */
export interface WallOpen { key: string; deviceId: string; deviceLabel: string; width: number; height: number; fps: number }

export const WALL_WIDTH = 480
/** The time between two pictures of a camera when nobody needs them faster (a phone, the operator's panel). */
export const WALL_EVERY_MS = 200
/**
 * Round 208: the time between two pictures while a technician desk looks. It was 200 ms, so the pictures moved in five steps a second
 * however good the network was. Several cameras: 15 a second each (every second picture at 30). One camera alone: every picture, but
 * not while a stream runs, which comes first.
 */
export const WALL_FAST_MS = 66
export const WALL_ALONE_MS = 33
export const wallFast = (cameras: number, streaming: boolean): number => (cameras <= 1 && !streaming ? WALL_ALONE_MS : WALL_FAST_MS)
/** The next pace: slower while more than half of the pictures are never fetched (a slow tablet or network), faster again when all are. */
export function wallPace(now: number, made: number, missed: number, fastest = WALL_FAST_MS): number {
  if (missed * 2 > made) return Math.min(WALL_EVERY_MS, Math.round(now * 1.5))
  return Math.max(fastest, missed === 0 ? Math.round(now / 1.5) : now)
}
/** The one camera of a computer without named cameras. */
export const ONLY_CAMERA = 'main'

type Device = Pick<WallCamera, 'deviceId' | 'deviceLabel'>
export const cameraKey = (c: Device): string => `${c.deviceId}|${c.deviceLabel}`

export function wallCameras(c: CameraSettings): WallCamera[] {
  if (c.sources?.length) return c.sources.map(({ id, name, deviceId, deviceLabel, mirror }) => ({ id, name, deviceId, deviceLabel, mirror }))
  return [{ id: ONLY_CAMERA, name: c.deviceLabel || 'Camera', deviceId: c.deviceId, deviceLabel: c.deviceLabel, mirror: c.mirror }]
}

/** The cameras the stream's layout shows, by key. */
export function streamCameraKeys(c: CameraSettings): string[] {
  if (!sceneUsesCamera(c.stream)) return []
  const second = secondCameraOf(c, c.stream)
  return [cameraKey(c), ...(second ? [cameraKey(second)] : [])]
}

/** Round 200: where a camera is seen now (the marks on its picture in the operator window). */
export function wallMarks(c: CameraSettings, id: string): { chosen: boolean; stream: boolean; screen: boolean } {
  const w = wallCameras(c).find((x) => x.id === id)
  const chosen = !!w && (id === ONLY_CAMERA || w.deviceId === c.deviceId)
  return { chosen, stream: sceneUsesCamera(c.stream) && (chosen || secondCameraOf(c, c.stream)?.id === id), screen: sceneUsesCamera(c.screen) && (chosen || secondCameraOf(c, c.screen)?.id === id) }
}

/** The cameras the hidden window opens now: none that the stream shows, wants or still has. */
export function wallOpens(c: CameraSettings, streaming: boolean, held: ReadonlySet<string>): WallOpen[] {
  const no = new Set([...(streaming ? streamCameraKeys(c) : []), ...held])
  // Without a chosen camera the stream has "the first one", which can be any of these: none is opened then.
  if ([...no].includes('|')) return []
  const labels = new Set([...no].map((k) => k.slice(k.indexOf('|') + 1)).filter(Boolean))
  const seen = new Set<string>()
  return wallCameras(c).filter((w) => {
    const k = cameraKey(w)
    if (no.has(k) || (w.deviceLabel && labels.has(w.deviceLabel)) || seen.has(k)) return false
    seen.add(k); return true
  }).map((w) => ({ key: cameraKey(w), deviceId: w.deviceId, deviceLabel: w.deviceLabel, width: c.width, height: c.height, fps: c.fps }))
}

/** A picture from the stream's own page: `k` the camera as it is saved in the settings, `label` its name on this computer. */
export interface StreamShot { k: string; label: string; jpg: string }
export function parseStreamShots(text: string): StreamShot[] {
  try {
    const l: unknown = JSON.parse(text)
    if (!Array.isArray(l)) return []
    return l.slice(0, 8).filter((x): x is StreamShot => !!x && typeof x.k === 'string' && x.k.length < 700 && typeof x.label === 'string' && x.label.length < 300 && typeof x.jpg === 'string' && x.jpg.length < 400_000 && /^[A-Za-z0-9+/=]*$/.test(x.jpg))
  } catch { return [] }
}
export const shotOf = (w: Device, shots: StreamShot[]): StreamShot | undefined =>
  shots.find((s) => s.k === cameraKey(w)) ?? shots.find((s) => !!matchDevice([{ deviceId: '\u0000', label: s.label }], w))

/** Which picture the desk has of each camera ("c1.12,c2.7"). */
export function parseSeen(q: string | null): Map<string, number> {
  const out = new Map<string, number>()
  for (const p of (q ?? '').slice(0, 200).split(',')) { const m = /^(c[1-9]|main)\.(\d{1,12})$/.exec(p); if (m) out.set(m[1], Number(m[2])) }
  return out
}
