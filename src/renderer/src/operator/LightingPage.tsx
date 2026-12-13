import { useEffect, useState } from 'react'
import { Lightbulb, LightbulbOff, Plus, Trash2 } from 'lucide-react'
import { BLACKOUT, DEFAULT_DMX, MAX_DMX_SCENES, isDmxHost, isDmxSettings, levelsText, parseLevels, universeRange, type DmxScene, type DmxSettings } from '@shared/dmx'
import { Card, Page, Row, Toggle } from './settingsUi'
import { useOperator } from './store'
import { requireFeature } from './licenseStore'

const field = 'rounded-lg border border-line bg-base p-2 text-sm text-ink'
const secondary = 'rounded-lg border border-line bg-raised px-3 py-2 text-sm text-ink hover:border-muted disabled:opacity-45'
type Status = { on: boolean; scene: string | null; fading: boolean; error: string | null }

/**
 * Round 56: stage lighting. LeurCast sends one DMX universe to a lighting node over the network (Art-Net or sACN); scenes are
 * saved here and run from macros (so from slide cues, timeline cues, Stream Deck, MIDI or the phone).
 */
export function LightingPage({ title }: { title: string }) {
  const { settings, saveSetting, setNotice } = useOperator()
  const dmx: DmxSettings = settings.dmx ?? DEFAULT_DMX
  const [status, setStatus] = useState<Status | null>(null)
  const [fade, setFade] = useState(2)
  useEffect(() => {
    let live = true
    const poll = () => void window.api.dmx.status().then((s) => { if (live) setStatus(s) }).catch(() => undefined)
    poll()
    const t = setInterval(poll, 1000)
    return () => { live = false; clearInterval(t) }
  }, [])
  const save = (p: Partial<DmxSettings>) => {
    const next = { ...dmx, ...p }
    if (!isDmxSettings(next)) { setNotice('Those lighting settings are not valid. Check the address and the universe.'); return }
    void saveSetting('dmx', next)
  }
  const [lo, hi] = universeRange(dmx.protocol)
  const tryScene = async (id: string) => {
    if (!(await requireFeature('automation'))) return
    try { setStatus(await window.api.dmx.run(id, Math.round(fade * 1000))) } catch (e) { setNotice((e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')) }
  }
  const addScene = () => {
    const id = `scene-${Date.now().toString(36)}`
    save({ scenes: [...dmx.scenes, { id, name: `Scene ${dmx.scenes.length + 1}`, levels: [] }] })
  }
  const patchScene = (id: string, p: Partial<DmxScene>) => save({ scenes: dmx.scenes.map((c) => (c.id === id ? { ...c, ...p } : c)) })
  return (
    <Page title={title} blurb="Change the stage lights with the service: LeurCast talks to a lighting node or desk over the network (Art-Net or sACN). Save scenes here, then add them to macros, slide cues or timeline cues.">
      <Card>
        <Row label="Send DMX lighting" hint={status?.error ?? (dmx.on ? (status?.scene ? `Now: ${status.scene}${status.fading ? ' (fading)' : ''}` : 'Sending, no scene run yet.') : 'Off: nothing is sent.')}>
          <Toggle on={dmx.on} label="Send DMX lighting" onChange={(v) => save({ on: v })} />
        </Row>
        <Row label="Protocol" hint="Art-Net for most USB/Ethernet DMX nodes; sACN (E1.31) for many lighting desks and newer nodes.">
          <select className={field} aria-label="DMX protocol" value={dmx.protocol} onChange={(e) => { const p = e.target.value as DmxSettings['protocol']; const [a, b] = universeRange(p); save({ protocol: p, universe: Math.min(b, Math.max(a, dmx.universe)) }) }}>
            <option value="artnet">Art-Net</option>
            <option value="sacn">sACN (E1.31)</option>
          </select>
        </Row>
        <Row label="Node address" hint={dmx.protocol === 'artnet' ? 'The node’s IP address (such as 2.0.0.10). Leave it empty to broadcast on this network.' : 'The node’s IP address, or leave it empty to send to the universe’s multicast group.'}>
          <HostInput value={dmx.host} onCommit={(v) => { if (isDmxHost(v)) save({ host: v }); else setNotice('Type an IP address such as 192.168.1.50, or leave it empty.') }} />
        </Row>
        <Row label="Universe" hint={`${lo} to ${hi}.`}>
          <input type="number" className={`${field} w-28`} aria-label="DMX universe" min={lo} max={hi} value={dmx.universe} onChange={(e) => { const n = Math.round(Number(e.target.value)); if (Number.isFinite(n) && n >= lo && n <= hi) save({ universe: n }) }} />
        </Row>
      </Card>
      <Card title="Scenes">
        {dmx.scenes.length === 0 && <p>No scenes yet. A scene sets some channels: write them like <b>1=255, 2=128, 5-8=200</b> or <b>10@50%</b>. Channels it does not mention stay as they are.</p>}
        <ul className="flex flex-col gap-2" data-dmx-scenes>
          {dmx.scenes.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-raised/50 p-2" data-dmx-scene={c.id}>
              <input className={`${field} w-40`} aria-label="Scene name" defaultValue={c.name} maxLength={60} onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== c.name) patchScene(c.id, { name: v }) }} />
              <LevelsInput scene={c} onCommit={(levels) => patchScene(c.id, { levels })} onError={setNotice} />
              <button className={secondary} disabled={!dmx.on} title={dmx.on ? 'Fade to this scene now' : 'Turn on Send DMX lighting first'} onClick={() => void tryScene(c.id)}><Lightbulb size={14} className="inline" aria-hidden /> Try</button>
              <button aria-label={`Remove ${c.name}`} className="rounded-lg p-2 text-muted hover:text-live" onClick={() => save({ scenes: dmx.scenes.filter((x) => x.id !== c.id) })}><Trash2 size={15} /></button>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center gap-2">
          <button className={secondary} disabled={dmx.scenes.length >= MAX_DMX_SCENES} onClick={addScene}><Plus size={14} className="inline" aria-hidden /> Add a scene</button>
          <button className={secondary} disabled={!dmx.on} onClick={() => void tryScene(BLACKOUT)}><LightbulbOff size={14} className="inline" aria-hidden /> Blackout</button>
          <label className="flex items-center gap-1 text-xs text-muted">Fade for Try (seconds) <input type="number" className={`${field} w-20`} min={0} max={30} step={0.5} value={fade} onChange={(e) => setFade(Math.min(30, Math.max(0, Number(e.target.value) || 0)))} /></label>
        </div>
        <span>In a macro, choose <b>Lights (DMX scene)</b>, the scene and its fade. The levels are sent again every second, so a node that restarts comes back to the same look.</span>
      </Card>
    </Page>
  )
}

function HostInput({ value, onCommit }: { value: string; onCommit: (v: string) => void }) {
  const [v, setV] = useState(value)
  useEffect(() => setV(value), [value])
  return <input className={`${field} w-48`} aria-label="Node address" placeholder="broadcast" value={v} spellCheck={false} onChange={(e) => setV(e.target.value)} onBlur={() => { if (v.trim() !== value) onCommit(v.trim()) }} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />
}

function LevelsInput({ scene, onCommit, onError }: { scene: DmxScene; onCommit: (l: DmxScene['levels']) => void; onError: (m: string) => void }) {
  const text = levelsText(scene.levels)
  const [v, setV] = useState(text)
  useEffect(() => setV(text), [text])
  return (
    <input className={`${field} min-w-0 flex-1 font-mono`} aria-label={`Channels for ${scene.name}`} placeholder="1=255, 2=128, 5-8=200" value={v} spellCheck={false}
      onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
      onBlur={() => { if (v === text) return; const r = parseLevels(v); if (r.ok) onCommit(r.levels); else { onError(r.error); setV(text) } }} />
  )
}
