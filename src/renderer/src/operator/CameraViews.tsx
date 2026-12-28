import { useEffect, useRef, useState } from 'react'
import { Camera, RefreshCw } from 'lucide-react'
import { DEFAULT_CHROMA, type ChromaKey } from '@shared/chromaKey'
import type { PtzCommand } from '@shared/ptz'
import { activeSource, DEFAULT_PTZ, MAX_CAMERA_SOURCES, withSource, cameraOutputs, layoutShort, type PtzSettings, CAMERA_LAYOUTS, CAMERA_SIZES, CORNER_LABEL, cameraRects, sceneUsesCamera, withLayout, type CameraLayout, type CameraScene, type CameraSettings, type CameraTarget, type Corner, withCorner, cornerOf, stripCameras } from '@shared/camera'
import { CameraVideo, useCameraStream } from '../components/CameraLayer'
import { DEFAULT_EQUAL_BG, EQUAL_DEFAULTS, EQUAL_LIMITS, equalBg } from '@shared/camera'
import type { MediaAsset } from '@shared/types'
import { BackgroundFields } from './BackgroundFields'
import { allowCameraAccess, listCameras, type CameraDevice } from '../lib/camera'
import { btn, field } from './controlUi'
import { useOperator } from './store'
import { useStreamHasCamera } from './controlStore'
import { TwoCameraCheckBox } from './TwoCameraCheck'
import { CameraPictures } from './CameraPictures'
import { updateUi, useUi } from './uiPrefs'
import { twoCamerasAllowed } from '@shared/twoCamera'
import { cameraPresetFor, isCameraPresets, withCameraScene } from '@shared/presets'

/** A slider that saves when you let go, so dragging does not send a change for every pixel. */
function CommitRange({ value, min, max, onCommit, label }: { value: number; min: number; max: number; onCommit: (v: number) => void; label: string }) {
  const [draft, setDraft] = useState(value)
  useEffect(() => setDraft(value), [value])
  const done = (): void => { if (draft !== value) onCommit(draft) }
  return (
    <span className="flex items-center gap-2">
      <input type="range" aria-label={label} min={min} max={max} value={draft} onChange={(e) => setDraft(Number(e.target.value))} onPointerUp={done} onKeyUp={done} onBlur={done} className="flex-1" />
      <span className="w-10 text-right text-xs tabular-nums text-muted">{draft}%</span>
    </span>
  )
}

/** A small drawing of where the slides and the camera go. */
export function LayoutPreview({ scene, size = 'normal' }: { scene: CameraScene; size?: 'small' | 'normal' | 'big' }) {
  const r = cameraRects(scene, 16 / 9)
  const box = (rect: { x: number; y: number; w: number; h: number }) => ({ left: `${rect.x}%`, top: `${rect.y}%`, width: `${rect.w}%`, height: `${rect.h}%` })
  return (
    <div className={`relative shrink-0 overflow-hidden rounded-sm border border-line bg-base ${size === 'big' ? 'h-[180px] w-[320px]' : size === 'small' ? 'h-[45px] w-[80px]' : 'h-[90px] w-[160px]'}`} role="img" aria-label={`Preview of the layout: ${scene.layout}`}
      style={r.backdrop ? (() => { const b = equalBg(scene); return { background: b.kind === 'gradient' ? `linear-gradient(${b.angle}deg, ${b.color}, ${b.color2})` : b.kind === 'color' ? b.color : '#1e293b' } })() : undefined}>
      {r.slidesOnTop && r.camera && <div className="absolute flex items-center justify-center bg-[#0a7a2a] text-[10px] text-white" style={box(r.camera)}><Camera size={12} /></div>}
      <div className={`absolute flex items-center justify-center text-[10px] ${r.slidesVisible ? 'bg-[#12304a] text-white' : 'text-ink border border-dashed border-muted'} ${r.slidesOnTop || r.backdrop ? 'rounded-sm shadow-md ring-1 ring-white/30' : ''}`} style={{ ...box(r.slides), ...(r.secondCamera ? { background: '#0a7a2a' } : {}) }}>{r.secondCamera ? <Camera size={12} /> : r.slidesVisible ? 'Slides' : ''}</div>
      {!r.slidesOnTop && r.camera && <div className="absolute flex items-center justify-center bg-[#0a7a2a] text-[10px] text-white" style={{ ...box(r.camera), borderRadius: r.rounded ? 4 : 0 }}><Camera size={12} /></div>}
      {r.lowerThird && <div className="absolute bottom-[6%] left-[15%] right-[15%] rounded-sm bg-black/60 text-center text-[9px] text-white">Words</div>}
    </div>
  )
}

export function SceneEditor({ title, hint, scene, onChange, preview = true }: { title: string; hint: string; scene: CameraScene; onChange: (s: CameraScene) => void; preview?: boolean }) {
  return (
    <fieldset className="flex gap-4 rounded-sm border border-line p-3">
      {preview && <LayoutPreview scene={scene} />}
      <div className="flex min-w-0 flex-1 flex-col gap-2 text-sm">
        <legend className="px-1 text-xs text-muted">{title}</legend>
        <p className="text-xs text-muted">{hint}</p>
        <select aria-label={`${title}: layout`} className={field} value={scene.layout} onChange={(e) => onChange({ ...scene, layout: e.target.value as CameraLayout })}>
          {CAMERA_LAYOUTS.map((l) => <option key={l.layout} value={l.layout}>{l.label}</option>)}
        </select>
        {(scene.layout === 'pip' || scene.layout === 'slides') && (
          <>
            <label className="flex items-center gap-2 text-xs text-muted">{scene.layout === 'slides' ? 'Slides in the' : 'Corner'}
              <select className={field} value={scene.corner} onChange={(e) => onChange({ ...scene, corner: e.target.value as Corner })}>
                {(Object.keys(CORNER_LABEL) as Corner[]).map((c) => <option key={c} value={c}>{CORNER_LABEL[c]}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs text-muted">Size <CommitRange label={`${title}: size`} value={scene.size} min={15} max={60} onCommit={(v) => onChange({ ...scene, size: v })} /></label>
          </>
        )}
        {scene.layout === 'equal' && <EqualFields title={title} scene={scene} onChange={onChange} />}
        {scene.layout === 'split' && (
          <>
            <label className="flex items-center gap-2 text-xs text-muted">Camera on the
              <select className={field} value={scene.side} onChange={(e) => onChange({ ...scene, side: e.target.value as 'left' | 'right' })}><option value="right">right</option><option value="left">left</option></select>
            </label>
            <label className="flex flex-col gap-1 text-xs text-muted">Share of the width for the camera <CommitRange label={`${title}: camera share`} value={scene.ratio} min={25} max={75} onCommit={(v) => onChange({ ...scene, ratio: v })} /></label>
          </>
        )}
      </div>
    </fieldset>
  )
}

/**
 * Round 150: "two equal pictures on a background": the slides and the camera the same size, each in its 16:9 shape (no stretching,
 * no black bars around a video), side by side over a background of their own. Size, gap, up/down and the side of the camera, and
 * the background (colour, blend, picture, video or motion loop, as in the stream layout).
 */
function EqualFields({ title, scene, onChange }: { title: string; scene: CameraScene; onChange: (s: CameraScene) => void }) {
  const [images, setImages] = useState<MediaAsset[]>([])
  const [videos, setVideos] = useState<MediaAsset[]>([])
  useEffect(() => {
    void window.api.media.list({ query: '', type: 'image', category: null, trashed: false }).then(setImages).catch(() => {})
    void window.api.media.list({ query: '', type: 'video', category: null, trashed: false }).then(setVideos).catch(() => {})
  }, [])
  const bg = equalBg(scene)
  const cam = useOperator((s) => s.settings.camera)
  const check = useOperator((s) => s.settings.twoCameraCheck)
  const sources = cam.sources ?? []
  const allowed = twoCamerasAllowed(check)
  return (
    <div className="flex flex-col gap-2" data-equal-fields>
      {/* Round 152: two cameras: a second named camera in the slides' picture, offered once the two-camera check has run here. */}
      <label className="flex flex-wrap items-center gap-2 text-xs text-muted">The other picture
        <select className={field} aria-label={`${title}: the other picture`} value={scene.second ?? ''} disabled={!allowed && !scene.second} data-equal-second
          onChange={(e) => { const v = e.target.value; const n = { ...scene }; if (v) n.second = v; else delete n.second; onChange(n) }}>
          <option value="">The slides</option>
          {sources.map((x) => <option key={x.id} value={x.id} disabled={!allowed}>Camera: {x.name}</option>)}
        </select>
        {sources.length < 2 && <span>Name two cameras above to show two cameras.</span>}
        {sources.length >= 2 && !check && <span className="text-warn">Run “Two cameras at once” in the Camera tab first.</span>}
        {check && check.verdict === 'bad' && <span className="text-live">The two-camera check says this computer cannot keep two cameras smooth.</span>}
        {check && check.verdict === 'warn' && scene.second && <span className="text-warn">Usable with care on this computer (see the two-camera check).</span>}
      </label>
      {scene.second && <p className="text-[11px] text-muted">The camera in use goes in its picture and this one in the other. If this camera is the one in use, or until it opens, the slides show there instead.</p>}
      <label className="flex items-center gap-2 text-xs text-muted">Camera on the
        <select className={field} aria-label={`${title}: camera side`} value={scene.side} onChange={(e) => onChange({ ...scene, side: e.target.value as 'left' | 'right' })}><option value="right">right</option><option value="left">left</option></select>
        <button className={btn} title="Back to the starting size, gap and place" onClick={() => onChange({ ...scene, gap: EQUAL_DEFAULTS.gap, fill: EQUAL_DEFAULTS.fill, pos: EQUAL_DEFAULTS.pos })}>Reset</button>
      </label>
      <label className="flex flex-col gap-1 text-xs text-muted">Size of both pictures (width they take together)
        <CommitRange label={`${title}: size of both`} value={scene.fill ?? EQUAL_DEFAULTS.fill} min={EQUAL_LIMITS.fill[0]} max={EQUAL_LIMITS.fill[1]} onCommit={(v) => onChange({ ...scene, fill: v })} /></label>
      <label className="flex flex-col gap-1 text-xs text-muted">Space between them
        <CommitRange label={`${title}: space between`} value={scene.gap ?? EQUAL_DEFAULTS.gap} min={EQUAL_LIMITS.gap[0]} max={EQUAL_LIMITS.gap[1]} onCommit={(v) => onChange({ ...scene, gap: v })} /></label>
      <label className="flex flex-col gap-1 text-xs text-muted">Up and down (0 top, 50 middle, 100 bottom)
        <CommitRange label={`${title}: up and down`} value={scene.pos ?? EQUAL_DEFAULTS.pos} min={0} max={100} onCommit={(v) => onChange({ ...scene, pos: v })} /></label>
      <div className="flex flex-col gap-1.5 rounded-sm border border-line p-2" data-equal-background>
        <b className="text-xs text-ink">Background around the pictures</b>
        <BackgroundFields b={bg} onChange={(p) => onChange({ ...scene, bg: { ...(scene.bg ?? DEFAULT_EQUAL_BG), ...p } })} images={images} videos={videos} />
      </div>
    </div>
  )
}

export function CameraTab() {
  const cam = useOperator((s) => s.settings.camera)
  const save = useOperator((s) => s.saveSetting)
  const [devices, setDevices] = useState<CameraDevice[]>([])
  const [asking, setAsking] = useState(false)
  const [askError, setAskError] = useState<string | null>(null)
  // The preview opens the camera only while this tab is showing. Round 180: and not while the stream shows it: the preview took the
  // camera first when another one was chosen here, and the stream could not have it until Settings was closed.
  const held = useStreamHasCamera()
  const { stream, error } = useCameraStream(cam, !held)
  const update = (p: Partial<CameraSettings>): void => { void save('camera', { ...cam, ...p }) }

  const refresh = (): void => { void listCameras().then(setDevices).catch(() => setDevices([])) }
  useEffect(() => {
    refresh()
    navigator.mediaDevices?.addEventListener?.('devicechange', refresh)
    return () => navigator.mediaDevices?.removeEventListener?.('devicechange', refresh)
  }, [])
  useEffect(refresh, [stream]) // names appear once the camera has been allowed

  const namesHidden = devices.length > 0 && devices.every((d) => d.label === '')
  const known = devices.some((d) => d.deviceId === cam.deviceId)

  return (
    <div className="flex flex-col gap-4 text-sm">
      <div className="flex gap-4">
        <div className="relative aspect-video w-[320px] shrink-0 overflow-hidden rounded-sm border border-line bg-black" aria-label="Camera preview">
          {stream ? <CameraVideo stream={stream} mirror={cam.mirror} /> : <div className="flex h-full items-center justify-center p-3 text-center text-xs text-white/80">{held ? 'The stream is using the camera now, so its picture is not opened a second time here. The Live monitor of the stream shows it.' : error ?? 'Opening the camera…'}</div>}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <label className="flex flex-col gap-1 text-xs text-muted">Camera or capture card
            <div className="flex items-center gap-2">
              <select data-part="camera-choice" className={`${field} min-w-0 flex-1`} value={cam.deviceId} onChange={(e) => update({ deviceId: e.target.value, deviceLabel: devices.find((d) => d.deviceId === e.target.value)?.label ?? '' })}>
                <option value="">This computer’s default camera</option>
                {cam.deviceId && !known && <option value={cam.deviceId}>{cam.deviceLabel || 'Saved camera'} (not connected)</option>}
                {devices.map((d, i) => <option key={d.deviceId} value={d.deviceId}>{d.label || `Camera ${i + 1}`}</option>)}
              </select>
              <button className={btn} onClick={refresh} title="Look for cameras again"><RefreshCw size={14} /></button>
            </div>
          </label>
          {namesHidden && (
            <div className="flex flex-col gap-1">
              <p className="text-xs text-muted">Camera names show once the camera has been allowed.</p>
              <button className={`${btn} self-start`} disabled={asking} onClick={() => { setAsking(true); setAskError(null); allowCameraAccess().then(refresh).catch((e: Error) => setAskError(e.message)).finally(() => setAsking(false)) }}>Allow camera access</button>
              {askError && <p role="alert" className="text-xs text-warn">{askError}</p>}
            </div>
          )}
          <div className="grid grid-cols-3 items-end gap-2">
            <label className="flex flex-col gap-1 text-xs text-muted">Size
              <select className={field} value={`${cam.width}x${cam.height}`} onChange={(e) => { const [w, h] = e.target.value.split('x').map(Number); update({ width: w, height: h }) }}>
                {CAMERA_SIZES.map(([w, h]) => <option key={w} value={`${w}x${h}`}>{h}p</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs text-muted">Frames per second
              <select className={field} value={cam.fps} onChange={(e) => update({ fps: Number(e.target.value) })}>{[24, 25, 30, 60].map((f) => <option key={f} value={f}>{f}</option>)}</select>
            </label>
            <label className="flex items-end gap-2 pb-2 text-xs text-muted"><input type="checkbox" checked={cam.mirror} onChange={(e) => update({ mirror: e.target.checked })} /> Mirror the picture</label>
          </div>
          {error && <p role="alert" className="text-xs text-warn">{error}</p>}
          {stream && <p data-part="camera-works" className="text-xs text-ok">The camera is working.</p>}
        </div>
      </div>

      <CameraSources cam={cam} devices={devices} update={update} />
      <TwoCameraCheckBox cam={cam} />
      <ChromaSettings cam={cam} update={update} />
      <PtzSettingsBox cam={cam} update={update} />
      <label className="flex items-center gap-2 text-sm text-ink"><input type="checkbox" checked={cam.preview !== false} onChange={(e) => update({ preview: e.target.checked })} /> Show the camera in the Live monitor, as the projector shows it</label>

      <SceneEditor title="On the projector" hint="What the audience screen shows (usually slides only)." scene={cam.screen} onChange={(screen) => update({ screen })} />
      <SceneEditor title="On the stream, recording and web pages" hint="What viewers online and the recording see." scene={cam.stream} onChange={(s) => update({ stream: s })} />

      <p className="text-xs text-muted">The camera turns on only while a layout uses it; sound comes from the stream’s audio input.</p>
    </div>
  )
}

/** Green screen: pick the colour of the screen behind the person and how much of it is removed. */
function ChromaSettings({ cam, update }: { cam: CameraSettings; update: (p: Partial<CameraSettings>) => void }) {
  const k = cam.chroma ?? DEFAULT_CHROMA
  const set = (p: Partial<ChromaKey>) => update({ chroma: { ...k, ...p } })
  return (
    <section className="flex flex-col gap-2 rounded-sm border border-line p-3" aria-label="Green screen">
      <label className="flex items-center gap-2 text-sm text-ink"><input type="checkbox" checked={k.on} onChange={(e) => set({ on: e.target.checked })} /> <b>Green screen</b> <span className="text-xs text-muted">(chroma key: the person stands in front of the slides)</span></label>
      {k.on && (
        <div className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2 text-xs text-muted">
          <span>Screen colour</span>
          <span className="flex items-center gap-2">
            <input type="color" aria-label="Screen colour" value={k.color} onChange={(e) => set({ color: e.target.value })} className="h-7 w-10 cursor-pointer rounded-sm border border-line bg-base" />
            {[['#00b140', 'Green'], ['#0047bb', 'Blue']].map(([c, l]) => <button key={c} className={btn} onClick={() => set({ color: c })}>{l}</button>)}
          </span>
          <span>Amount removed</span><CommitRange label="Amount removed" value={k.similarity} min={1} max={100} onCommit={(v) => set({ similarity: v })} />
          <span>Soft edge</span><CommitRange label="Soft edge" value={k.smoothness} min={0} max={100} onCommit={(v) => set({ smoothness: v })} />
          <span>Remove green glow</span><CommitRange label="Remove green glow" value={k.spill} min={0} max={100} onCommit={(v) => set({ spill: v })} />
          <span className="col-span-2">With “Camera only”, the slides now show behind the person. Light the screen evenly and keep people a step away from it for the cleanest edge.</span>
        </div>
      )}
    </section>
  )
}

/** Hold to move or zoom, let go to stop. Used in the Camera tab and the camera strip. */
export function PtzPad({ cam, compact = false }: { cam: CameraSettings; compact?: boolean }) {
  const setNotice = useOperator((s) => s.setNotice)
  const held = useRef<PtzCommand['op'] | null>(null)
  const send = (c: PtzCommand) => { void window.api.ptz.command(c).catch((e: Error) => setNotice(e.message)) }
  const stop = () => { const h = held.current; held.current = null; if (h === 'move') send({ op: 'move', dir: 'stop' }); if (h === 'zoom') send({ op: 'zoom', dir: 'stop' }) }
  useEffect(() => { window.addEventListener('pointerup', stop); window.addEventListener('blur', stop); return () => { window.removeEventListener('pointerup', stop); window.removeEventListener('blur', stop) } })
  const hold = (label: string, c: PtzCommand, title: string) => (
    <button key={title} aria-label={title} title={title} className={`${btn} justify-center ${compact ? 'h-7 w-7 px-0' : 'h-9 w-9 px-0'}`} style={{ touchAction: 'none' }}
      onPointerDown={(e) => { e.preventDefault(); stop(); held.current = c.op; send(c) }}
      onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && !held.current) { held.current = c.op; send(c) } }} onKeyUp={stop}>{label}</button>
  )
  const presets = cam.ptz?.presets ?? []
  if (compact) {
    // One row for the strip under the slides: the four directions, home, zoom and the saved positions.
    return (
      <div className="flex flex-wrap items-center gap-1" aria-label="Move the camera" role="group">
        {hold('←', { op: 'move', dir: 'left' }, 'Left')}{hold('↑', { op: 'move', dir: 'up' }, 'Up')}{hold('↓', { op: 'move', dir: 'down' }, 'Down')}{hold('→', { op: 'move', dir: 'right' }, 'Right')}
        <button aria-label="Home position" title="Home position" className={`${btn} h-7 w-7 justify-center px-0`} onClick={() => send({ op: 'home' })}>⌂</button>
        {hold('−', { op: 'zoom', dir: 'out' }, 'Zoom out')}{hold('+', { op: 'zoom', dir: 'in' }, 'Zoom in')}
        {presets.map((p) => <button key={p.id} className={btn} onClick={() => send({ op: 'preset', action: 'recall', slot: p.slot })}>{p.name}</button>)}
      </div>
    )
  }
  return (
    <div className="flex flex-wrap items-center gap-2" aria-label="Move the camera" role="group">
      <div className="grid grid-cols-3 gap-1">
        {hold('↖', { op: 'move', dir: 'upleft' }, 'Up and left')}{hold('↑', { op: 'move', dir: 'up' }, 'Up')}{hold('↗', { op: 'move', dir: 'upright' }, 'Up and right')}
        {hold('←', { op: 'move', dir: 'left' }, 'Left')}
        <button aria-label="Home position" title="Home position" className={`${btn} justify-center ${compact ? 'h-7 w-7 px-0' : 'h-9 w-9 px-0'}`} onClick={() => send({ op: 'home' })}>⌂</button>
        {hold('→', { op: 'move', dir: 'right' }, 'Right')}
        {hold('↙', { op: 'move', dir: 'downleft' }, 'Down and left')}{hold('↓', { op: 'move', dir: 'down' }, 'Down')}{hold('↘', { op: 'move', dir: 'downright' }, 'Down and right')}
      </div>
      <div className="flex flex-col gap-1">{hold('+', { op: 'zoom', dir: 'in' }, 'Zoom in')}{hold('−', { op: 'zoom', dir: 'out' }, 'Zoom out')}</div>
      {presets.length > 0 && (
        <div className="flex flex-wrap gap-1" role="group" aria-label="Camera positions">
          {presets.map((p) => <button key={p.id} className={btn} onClick={() => send({ op: 'preset', action: 'recall', slot: p.slot })}>{p.name}</button>)}
        </div>
      )}
    </div>
  )
}

/** How the camera is moved, and the saved positions (presets). */
function PtzSettingsBox({ cam, update }: { cam: CameraSettings; update: (p: Partial<CameraSettings>) => void }) {
  const p = cam.ptz ?? DEFAULT_PTZ
  const setNotice = useOperator((s) => s.setNotice)
  const [name, setName] = useState('')
  const set = (patch: Partial<PtzSettings>) => update({ ptz: { ...p, ...patch } })
  const savePosition = async () => {
    const used = new Set(p.presets.map((x) => x.slot))
    const slot = [...Array(100).keys()].find((n) => !used.has(n)) ?? 0
    const preset = { id: `pp${Date.now().toString(36)}`, name: name.trim().slice(0, 40) || `Position ${p.presets.length + 1}`, slot }
    await useOperator.getState().saveSetting('camera', { ...cam, ptz: { ...p, presets: [...p.presets, preset] } })
    setName('')
    // The camera stores the position itself (VISCA preset), or the app reads it from a USB camera.
    void window.api.ptz.command({ op: 'preset', action: 'save', slot }).catch((e: Error) => setNotice(e.message))
  }
  return (
    <section className="flex flex-col gap-2 rounded-sm border border-line p-3" aria-label="Moving the camera">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">Moving the camera (PTZ)</h3>
      <div role="radiogroup" aria-label="PTZ control" className="flex rounded-lg border border-line bg-base p-0.5 text-xs">
        {([['off', 'Off'], ['visca', 'Network PTZ camera (VISCA over IP)'], ['usb', 'USB camera with pan, tilt and zoom']] as const).map(([v, l]) => (
          <button key={v} role="radio" aria-checked={p.mode === v} onClick={() => set({ mode: v })} className={`flex-1 rounded-md px-2 py-1 ${p.mode === v ? 'bg-raised font-semibold text-ink' : 'text-muted hover:text-ink'}`}>{l}</button>
        ))}
      </div>
      {p.mode === 'visca' && (
        <div className="grid grid-cols-[1fr_110px_110px] gap-2 text-xs text-muted">
          <label className="flex flex-col gap-1">Camera address<input aria-label="PTZ camera address" className={field} value={p.host} placeholder="192.168.1.88" onChange={(e) => set({ host: e.target.value.replace(/[^A-Za-z0-9.:-]/g, '').slice(0, 100) })} /></label>
          <label className="flex flex-col gap-1">Connection
            <select aria-label="PTZ connection" className={field} value={`${p.protocol}:${p.port}`} onChange={(e) => { const [protocol, port] = e.target.value.split(':'); set({ protocol: protocol as 'udp' | 'tcp', port: Number(port) }) }}>
              <option value="udp:52381">UDP 52381 (Sony and most)</option><option value="udp:1259">UDP 1259 (PTZOptics)</option><option value="tcp:5678">TCP 5678 (PTZOptics)</option>
              {![52381, 1259, 5678].includes(p.port) && <option value={`${p.protocol}:${p.port}`}>{p.protocol.toUpperCase()} {p.port}</option>}
            </select></label>
          <label className="flex flex-col gap-1">Speed {p.speed}<input type="range" aria-label="PTZ speed" min={1} max={24} value={p.speed} onChange={(e) => set({ speed: Number(e.target.value) })} /></label>
        </div>
      )}
      {p.mode === 'usb' && <p className="text-xs text-muted">USB cameras with pan, tilt and zoom. Speed: <input type="range" aria-label="PTZ speed" min={1} max={24} value={p.speed} onChange={(e) => set({ speed: Number(e.target.value) })} /></p>}
      {p.mode !== 'off' && (
        <>
          <PtzPad cam={cam} />
          <div className="flex items-center gap-2">
            <input aria-label="Position name" className={`${field} min-w-0 flex-1`} value={name} maxLength={40} placeholder="Name this position, like Pulpit or Choir" onChange={(e) => setName(e.target.value)} />
            <button className={btn} disabled={p.presets.length >= 16} onClick={() => void savePosition()}>Save this position</button>
          </div>
          {p.presets.length > 0 && (
            <ul className="flex flex-wrap gap-1 text-xs">
              {p.presets.map((x) => <li key={x.id} className="flex items-center gap-1 rounded-sm border border-line px-2 py-1">{x.name}<button aria-label={`Remove ${x.name}`} className="text-muted hover:text-ink" onClick={() => set({ presets: p.presets.filter((y) => y.id !== x.id) })}>×</button></li>)}
            </ul>
          )}
          <p className="text-xs text-muted">Hold an arrow to move; save positions to recall them anywhere.</p>
        </>
      )}
    </section>
  )
}

/** Named cameras ("Pulpit", "Wide"): save the chosen camera under a name, then switch with one click, a macro or the strip. */
function CameraSources({ cam, devices, update }: { cam: CameraSettings; devices: CameraDevice[]; update: (p: Partial<CameraSettings>) => void }) {
  const sources = cam.sources ?? []
  const [name, setName] = useState('')
  const active = activeSource(cam)
  const add = () => {
    const id = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8', 'c9'].find((x) => !sources.some((s) => s.id === x)) as string
    const label = cam.deviceLabel || devices.find((d) => d.deviceId === cam.deviceId)?.label || ''
    update({ sources: [...sources, { id, name: name.trim().slice(0, 40) || `Camera ${sources.length + 1}`, deviceId: cam.deviceId, deviceLabel: label, mirror: cam.mirror }] })
    setName('')
  }
  const already = sources.some((s) => s.deviceId === cam.deviceId)
  return (
    <section className="flex flex-col gap-2 rounded-sm border border-line p-3" aria-label="Named cameras">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">Cameras to switch between</h3>
      <p className="text-xs text-muted">Name each camera, then switch with one click here, in the camera strip, a macro or the phone.</p>
      {sources.length > 0 && (
        <ul className="flex flex-col gap-1">
          {sources.map((s) => {
            const connected = s.deviceId === '' || devices.some((d) => d.deviceId === s.deviceId)
            return (
              <li key={s.id} className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 text-sm ${active?.id === s.id ? 'border-preview bg-raised' : 'border-line'}`}>
                <span className="min-w-0 flex-1 truncate"><b className="text-ink">{s.name}</b> <span className="text-xs text-muted">{s.deviceLabel || (s.deviceId ? 'Camera' : 'Default camera')}{connected ? '' : ' (not connected)'}{s.mirror ? ' · mirrored' : ''}</span></span>
                <button className={btn} disabled={active?.id === s.id} onClick={() => update(withSource(cam, s.id))}>{active?.id === s.id ? 'In use' : 'Use'}</button>
                <button className={btn} aria-label={`Remove ${s.name}`} onClick={() => update({ sources: sources.filter((x) => x.id !== s.id) })}>Remove</button>
              </li>
            )
          })}
        </ul>
      )}
      {sources.length < MAX_CAMERA_SOURCES && (
        <div className="flex items-center gap-2">
          <input aria-label="Camera name" value={name} maxLength={40} placeholder="Name, like Pulpit or Wide" onChange={(e) => setName(e.target.value)} className={`${field} min-w-0 flex-1`} />
          <button className={btn} disabled={already} onClick={add} title={already ? 'This camera already has a name' : 'Save the camera chosen above under this name'}>Save the chosen camera</button>
        </div>
      )}
    </section>
  )
}

/** Round 128: a small screen with its corner filled. */
function CornerIcon({ corner }: { corner: Corner }) {
  return (
    <svg width="14" height="10" viewBox="0 0 14 10" aria-hidden className="shrink-0">
      <rect x="0.5" y="0.5" width="13" height="9" rx="1" fill="none" stroke="currentColor" strokeWidth="1" />
      <rect x={corner[1] === 'l' ? 1.5 : 7.5} y={corner[0] === 't' ? 1.5 : 5} width="5" height="3.5" rx="0.5" fill="currentColor" />
    </svg>
  )
}

/**
 * Round 140: what the projector and the stream each show now, whichever output the list above changes. Before, the bar showed only
 * the output picked in its list (the stream, each time it opened), so a camera put on the projector with "both", a look, a macro or
 * Settings › Camera stayed on the audience screen over songs, pictures and web pages while the bar said "Slides". An output whose
 * camera is on but not the one being changed gets its own "Slides" button, one click to take its camera off.
 */
function OutputsNow({ cam, target, onTarget, onOff }: { cam: CameraSettings; target: CameraTarget; onTarget: (t: CameraTarget) => void; onOff: (t: 'screen' | 'stream') => void }) {
  const o = cameraOutputs(cam)
  const item = (t: 'screen' | 'stream', name: string, layout: CameraLayout, on: boolean) => {
    const hidden = on && target !== t && target !== 'both'
    return (
      <span className={`flex items-center gap-1 rounded-sm border px-1.5 py-0.5 ${hidden ? 'border-warn text-ink' : 'border-line text-muted'}`} data-output={t} data-camera={on ? 'on' : 'off'}>
        <button className="hover:text-ink" title={`Change what ${t === 'screen' ? 'the projector (audience screen)' : 'the stream, the feed for OBS and vMix and the recording'} shows`} onClick={() => onTarget(t)}>
          {name}: <b className={on ? 'text-live' : 'text-ink'}>{layoutShort(layout)}</b>
        </button>
        {hidden && <button className="rounded-sm border border-line px-1 hover:border-muted" title={`Take the camera off ${t === 'screen' ? 'the projector' : 'the stream'}: it shows the slides only`} onClick={() => onOff(t)}>Camera off</button>}
      </span>
    )
  }
  return (
    <span role="status" aria-label="What each output shows" className="flex items-center gap-1 border-r border-line pr-2">
      {item('screen', 'Projector', o.screen, o.screenCamera)}
      {item('stream', 'Stream', o.stream, o.streamCamera)}
    </span>
  )
}

/** Quick switching during the service: one click changes what the stream (or the projector) shows. */
export function CameraStrip() {
  const cam = useOperator((s) => s.settings.camera)
  const save = useOperator((s) => s.saveSetting)
  const [target, setTarget] = useState<CameraTarget>('stream')
  const pictures = useUi().cameraPictures
  const cams = stripCameras(cam)
  const savedList = useOperator((s) => s.settings.cameraPresets)
  const presets = isCameraPresets(savedList) ? savedList : []
  const savedNow = (t: 'screen' | 'stream'): string | null => cameraPresetFor(presets, cam[t])?.id ?? null
  if (cam.deviceId === '' && cams.length === 0 && !sceneUsesCamera(cam.screen) && !sceneUsesCamera(cam.stream) && !(cam.ptz && cam.ptz.mode !== 'off')) return null
  const current = (t: CameraTarget): CameraLayout | null => (t === 'both' ? (cam.screen.layout === cam.stream.layout ? cam.stream.layout : null) : t === 'screen' ? cam.screen.layout : cam.stream.layout)
  const now = current(target)
  const corner = cornerOf(cam, target)
  const chip = (on: boolean): string => `rounded-sm border px-2.5 py-1 hover:border-muted ${on ? 'border-live bg-raised text-ink' : 'border-line bg-raised text-muted'}`
  return (
    <>
    {pictures && <CameraPictures cam={cam} target={target} />}
    <div className="flex flex-wrap items-center gap-2 px-4 py-1.5 text-xs" aria-label="Camera">
      <span className="text-muted">Camera on</span>
      <select aria-label="Which output to change" className="rounded-sm border border-line bg-base px-1.5 py-1 text-xs text-ink" value={target} onChange={(e) => setTarget(e.target.value as CameraTarget)}>
        <option value="stream">the stream</option><option value="screen">the projector</option><option value="both">both</option>
      </select>
      <button aria-pressed={pictures} data-camera-pictures title={pictures ? 'Hide the live pictures and let go of the cameras nobody else uses' : 'See the live picture of every camera here, and click the one you want'}
        onClick={() => updateUi((u) => ({ ...u, cameraPictures: !u.cameraPictures }), 0)} className={`${chip(false)} flex items-center gap-1`}><Camera size={13} aria-hidden /> {pictures ? 'Hide pictures' : 'Show pictures'}</button>
      {cams.length > 0 && (
        <span role="group" aria-label="Which camera" className="flex items-center gap-1 border-r border-line pr-2">
          {cams.map((s) => (
            <button key={s.id || 'chosen'} aria-pressed={s.active} disabled={s.id === ''} title={s.id === '' ? 'The camera chosen in the Camera tab (give it a name there to switch between cameras)' : `Switch to ${s.name}`}
              onClick={() => { if (s.id) void save('camera', withSource(cam, s.id)) }} className={chip(s.active)}>{s.name}</button>
          ))}
        </span>
      )}
      {cam.ptz && cam.ptz.mode !== 'off' && <span className="border-r border-line pr-2"><PtzPad cam={cam} compact /></span>}
      <OutputsNow cam={cam} target={target} onTarget={setTarget} onOff={(t) => void save('camera', withLayout(cam, t, 'off'))} />
      {CAMERA_LAYOUTS.map((l) => (
        <button key={l.layout} aria-pressed={now === l.layout} className={`rounded-sm border px-2.5 py-1 hover:border-muted ${now === l.layout ? 'border-preview bg-raised text-ink' : 'border-line bg-raised text-muted'}`}
          onClick={() => void save('camera', withLayout(cam, target, l.layout))}>{l.short}</button>
      ))}
      {/* Round 151: saved camera layouts (Streaming layout › Saved camera layouts), the whole layout at once. */}
      {presets.length > 0 && (
        <span role="group" aria-label="Saved camera layouts" className="flex flex-wrap items-center gap-1 border-l border-line pl-2" data-camera-strip-presets>
          <span className="text-muted">Saved</span>
          {presets.map((p) => {
            const on = target === 'both' ? savedNow('screen') === p.id && savedNow('stream') === p.id : savedNow(target) === p.id
            return <button key={p.id} aria-pressed={on} title={`${p.name}: the saved layout on ${target === 'both' ? 'the stream and the projector' : target === 'screen' ? 'the projector' : 'the stream'}`}
              className={`rounded-sm border px-2.5 py-1 hover:border-muted ${on ? 'border-preview bg-raised text-ink' : 'border-line bg-raised text-muted'}`}
              onClick={() => void save('camera', withCameraScene(cam, target, p.scene))} data-camera-strip-preset={p.id}>{p.name}</button>
          })}
        </span>
      )}
      <span role="group" aria-label="Camera position" className="flex items-center gap-1 border-l border-line pl-2">
        <span className="text-muted">Position</span>
        {(['tl', 'tr', 'bl', 'br'] as Corner[]).map((c) => (
          <button key={c} aria-pressed={corner === c} aria-label={CORNER_LABEL[c]}
            title={`${now === 'slides' ? 'Slides' : 'Camera'} in the ${CORNER_LABEL[c].toLowerCase()} corner (changes at once, without stopping the slides, stream or recording)`}
            onClick={() => void save('camera', withCorner(cam, target, c))} className={`${chip(corner === c)} flex items-center gap-1`}>
            <CornerIcon corner={c} />{CORNER_LABEL[c]}
          </button>
        ))}
      </span>
    </div>
    </>
  )
}
