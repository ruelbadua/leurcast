import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { cameraRects, equalBg, sceneUsesCamera, secondCameraOf, type CameraRects, type CameraSettings, type Rect } from '@shared/camera'
import { chromaUniforms, DEFAULT_CHROMA, startChromaKey, type ChromaKey } from '@shared/chromaKey'
import type { CameraPlacement } from './OutputView'
import { BackgroundView } from './BackgroundView'
import { openCamera } from '../lib/camera'

/**
 * The live camera as a picture. It is opened only while `enabled` (so the camera's light is off the rest of the time),
 * is looked for again every few seconds if it fails or is unplugged, and is released when no longer needed.
 */
export function useCameraStream(cam: Pick<CameraSettings, 'deviceId' | 'deviceLabel' | 'width' | 'height' | 'fps'>, enabled: boolean): { stream: MediaStream | null; error: string | null } {
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  // Round 141: the camera on screen now. It is closed when the camera is turned off or another one is playing, not before: switching
  // cameras kept the slides alone on screen for as long as the new camera took to open (0.5-2 s on Windows).
  const current = useRef<MediaStream | null>(null)
  const drop = (s: MediaStream | null): void => { s?.getTracks().forEach((t) => { t.onended = null; t.stop() }) }
  const device = `${cam.deviceId}|${cam.deviceLabel}`
  const shownDevice = useRef('')

  useEffect(() => {
    if (!enabled) { drop(current.current); current.current = null; shownDevice.current = ''; setStream(null); setError(null); return }
    let cancelled = false
    let retry: ReturnType<typeof setTimeout> | null = null
    const later = (): void => { retry = setTimeout(() => { if (!cancelled) setAttempt((n) => n + 1) }, 5000) }
    // The same camera at another size: closed first (a camera cannot always be opened twice).
    if (current.current && shownDevice.current !== device) { /* keep it on screen while the other camera opens */ } else { drop(current.current); current.current = null }
    openCamera(cam).then((s) => {
      if (cancelled) { drop(s); return }
      const old = current.current
      current.current = s; shownDevice.current = device
      setStream(s); setError(null)
      if (old && old !== s) drop(old)
      s.getVideoTracks()[0].onended = () => { if (cancelled || current.current !== s) return; current.current = null; setStream(null); setError('The camera was disconnected. Looking for it again…'); later() }
    }).catch((e: Error) => { if (cancelled) return; drop(current.current); current.current = null; shownDevice.current = ''; setStream(null); setError(e.message); later() })
    // Round 141: a device plugged in or out (a headset, OBS's virtual camera starting) closed and opened a camera that was working,
    // a visible jump on the audience screen; now only a camera that is not showing is looked for again.
    const onChange = (): void => { if (!cancelled && !current.current) setAttempt((n) => n + 1) }
    navigator.mediaDevices?.addEventListener?.('devicechange', onChange)
    return () => {
      cancelled = true
      if (retry) clearTimeout(retry)
      navigator.mediaDevices?.removeEventListener?.('devicechange', onChange)
    }
  }, [enabled, cam.deviceId, cam.deviceLabel, cam.width, cam.height, cam.fps, attempt]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { drop(current.current); current.current = null }, [])

  return { stream, error }
}

export function CameraVideo({ stream, mirror, fit = 'cover', style, chroma }: { stream: MediaStream; mirror: boolean; fit?: 'cover' | 'contain'; style?: CSSProperties; chroma?: ChromaKey | null }) {
  const ref = useRef<HTMLVideoElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const keyed = !!chroma?.on
  const settings = useRef(chroma)
  settings.current = chroma
  const [glFailed, setGlFailed] = useState(false)
  useEffect(() => {
    const v = ref.current
    if (!v) return
    v.srcObject = stream
    void v.play().catch(() => undefined)
    return () => { v.srcObject = null }
  }, [stream])
  // Green screen: the picture is drawn through the keyer onto a canvas; the video itself stays hidden.
  useEffect(() => {
    if (!keyed || !ref.current || !canvas.current) return
    const stop = startChromaKey(ref.current, canvas.current, () => chromaUniforms(settings.current ?? DEFAULT_CHROMA))
    if (!stop) { setGlFailed(true); return }
    return stop
  }, [keyed, stream])
  const look: CSSProperties = { width: '100%', height: '100%', display: 'block', objectFit: fit, transform: mirror ? 'scaleX(-1)' : 'none', ...style }
  const showKeyed = keyed && !glFailed
  return (
    <>
      <video ref={ref} muted playsInline autoPlay style={showKeyed ? { position: 'absolute', width: 1, height: 1, opacity: 0, pointerEvents: 'none' } : look} />
      {keyed && <canvas ref={canvas} data-chroma="on" style={showKeyed ? look : { display: 'none' }} />}
    </>
  )
}

const pct = (r: Rect): CSSProperties => ({ position: 'absolute', left: `${r.x}%`, top: `${r.y}%`, width: `${r.w}%`, height: `${r.h}%` })

/** The camera box for a scene (positioned inside the output). */
export function CameraBox({ stream, rects, mirror, w, chroma }: { stream: MediaStream; rects: CameraRects; mirror: boolean; w: number; chroma?: ChromaKey | null }) {
  if (!rects.camera) return null
  const keyed = !!chroma?.on
  return (
    <div data-shepherd-cam="" style={{ ...pct(rects.camera), overflow: 'hidden', background: keyed ? 'transparent' : '#000', borderRadius: rects.rounded ? w * 0.012 : 0, boxShadow: rects.rounded && !keyed ? `0 ${w * 0.006}px ${w * 0.02}px rgba(0,0,0,.55)` : 'none' }}>
      <CameraVideo stream={stream} mirror={mirror} fit={rects.fit} chroma={chroma} />
    </div>
  )
}

/**
 * The camera as the projector shows it (scene `screen`), for the audience window and the operator's Live monitor alike: opened
 * only while needed, and if it is missing or fails the slides simply fill the screen again.
 */
export function useCameraPlacement(cam: CameraSettings, enabled: boolean, w: number, h: number, captionText: string): CameraPlacement | undefined {
  const on = enabled && sceneUsesCamera(cam.screen)
  const { stream } = useCameraStream(cam, on)
  // Round 152: "equal" with two cameras: the second named camera in the slides' picture, opened only while the first one plays.
  // Until it plays (or if it fails) the slides stay in that picture.
  const src2 = secondCameraOf(cam, cam.screen)
  const { stream: stream2 } = useCameraStream(src2 ? { deviceId: src2.deviceId, deviceLabel: src2.deviceLabel, width: cam.width, height: cam.height, fps: cam.fps } : cam, on && !!src2 && !!stream)
  if (!on || !stream) return undefined
  const keyed = !!cam.chroma?.on
  const rects = cameraRects(cam.screen, w / h, keyed)
  const two = !!(src2 && stream2 && rects.secondCamera)
  // Round 150: "two equal pictures": the scene's background behind both, and the slides with rounded corners like the camera.
  const backdrop = rects.backdrop ? <BackgroundView b={equalBg(cam.screen)} w={w} h={h} play /> : undefined
  const node = <CameraBox stream={stream} rects={rects} mirror={cam.mirror} w={w} chroma={cam.chroma} />
  const node2 = two && stream2 && rects.secondCamera ? (
    <div data-shepherd-cam2="" style={{ ...pct(rects.secondCamera), overflow: 'hidden', background: '#000', borderRadius: w * 0.012, boxShadow: `0 ${w * 0.006}px ${w * 0.02}px rgba(0,0,0,.55)` }}>
      <CameraVideo stream={stream2} mirror={!!src2?.mirror} fit="cover" />
    </div>
  ) : null
  return { slides: rects.slides, slidesVisible: rects.slidesVisible && !two, slidesOnTop: !!rects.slidesOnTop, node: node2 ? <>{node}{node2}</> : node, caption: rects.lowerThird ? <LowerThird text={captionText} w={w} h={h} /> : null, ...(backdrop ? { backdrop, slidesRounded: true } : {}) }
}

/** The slide's words as a caption over the camera ("words over the camera"). */
export function LowerThird({ text, w, h }: { text: string; w: number; h: number }) {
  if (!text) return null
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, bottom: h * 0.06, display: 'flex', justifyContent: 'center', padding: `0 ${w * 0.06}px`, pointerEvents: 'none' }}>
      <div style={{ maxWidth: '100%', textAlign: 'center', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontWeight: 700, lineHeight: 1.2, color: '#fff', fontSize: h / 16, background: 'rgba(0,0,0,.6)', borderRadius: '.3em', padding: '.2em .6em' }}>{text}</div>
    </div>
  )
}
