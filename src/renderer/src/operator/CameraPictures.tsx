import { useEffect, useState } from 'react'
import { ONLY_CAMERA, wallMarks, type WallShot } from '@shared/cameraWall'
import { withLayout, withSource, type CameraSettings, type CameraTarget } from '@shared/camera'
import { useOperator } from './store'

const WHERE: Record<CameraTarget, string> = { stream: 'the stream', screen: 'the projector', both: 'the stream and the projector' }

/**
 * Round 200: the live pictures of every camera in the operator's Camera panel, as on the technician desk (main/cameraWall.ts). A click
 * chooses that camera, as its button does. The cameras are opened only while these pictures are on the screen, and the stream comes first.
 */
export function CameraPictures({ cam, target }: { cam: CameraSettings; target: CameraTarget }) {
  const save = useOperator((s) => s.saveSetting)
  const [cams, setCams] = useState<WallShot[]>([])
  useEffect(() => {
    let off = false
    const pics = new Map<string, { n: number; jpg: string }>()
    const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
    void (async () => {
      while (!off) {
        if (document.hidden) { await wait(1000); continue }
        try {
          const list = await window.api.cameraWall.shots([...pics].map(([id, p]) => `${id}.${p.n}`).join(','))
          if (off) return
          for (const c of list) if (c.jpg) pics.set(c.id, { n: c.n, jpg: c.jpg })
          setCams(list.map((c) => ({ ...c, jpg: pics.get(c.id)?.jpg })))
          await wait(150)
        } catch { await wait(2000) }
      }
    })()
    return () => { off = true }
  }, [])
  const full = target === 'both' ? cam.stream.layout === 'full' && cam.screen.layout === 'full' : cam[target].layout === 'full'
  if (cams.length === 0) return <p role="status" className="px-4 py-3 text-xs text-muted">Opening the cameras…</p>
  return (
    <div role="group" aria-label="Live camera pictures" data-camera-wall className="grid gap-2 px-4 pb-1 pt-1.5" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))' }}>
      {cams.map((c) => {
        const m = wallMarks(cam, c.id), tag = 'rounded-sm px-1.5 py-px text-[10px] font-bold'
        const pick = (): CameraSettings => (c.id === ONLY_CAMERA ? cam : withSource(cam, c.id))
        return (
          <div key={c.id} data-camera-card={c.id} className={`flex flex-col overflow-hidden rounded-lg border bg-raised ${m.stream || m.screen ? 'border-live' : m.chosen ? 'border-preview' : 'border-line'}`}>
            <button type="button" aria-pressed={m.chosen} aria-label={`${c.name}${m.stream ? ', on the stream' : ''}${m.screen ? ', on the projector' : ''}${m.chosen && !m.stream && !m.screen ? ', chosen' : ''}`}
              title={`Switch to ${c.name}`} disabled={c.id === ONLY_CAMERA} onClick={() => void save('camera', pick())} className="relative block aspect-video w-full overflow-hidden bg-black">
              {c.jpg && <img alt="" src={`data:image/jpeg;base64,${c.jpg}`} className={`h-full w-full object-contain ${c.state === 'live' ? '' : 'opacity-40'}`} style={c.mirror ? { transform: 'scaleX(-1)' } : undefined} />}
              {c.state !== 'live' && <span className="absolute inset-0 flex items-center justify-center p-2 text-center text-[11px] text-white" style={{ textShadow: '0 1px 3px #000' }}>{c.note}</span>}
              <span className="absolute start-1.5 top-1.5 flex gap-1">
                {m.stream && <span className={`${tag} bg-live text-white`}>STREAM</span>}
                {m.screen && <span className={`${tag} bg-live text-white`}>PROJECTOR</span>}
                {m.chosen && !m.stream && !m.screen && <span className={`${tag} bg-preview text-onaccent`}>CHOSEN</span>}
              </span>
            </button>
            <span className="flex items-center gap-2 px-2 py-1.5 text-xs">
              <b className="min-w-0 flex-1 truncate text-ink">{c.name}</b>
              <button type="button" disabled={m.chosen && full} title={`Put this camera on the whole picture of ${WHERE[target]}`} onClick={() => void save('camera', withLayout(pick(), target, 'full'))}
                className="shrink-0 rounded-sm border border-line bg-panel px-2 py-0.5 text-ink hover:border-muted disabled:opacity-45">Full picture</button>
            </span>
          </div>
        )
      })}
    </div>
  )
}
