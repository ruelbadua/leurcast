import { createSocket, type Socket } from 'node:dgram'
import { randomBytes } from 'node:crypto'
import {
  BLACKOUT, DMX_CHANNELS, MAX_DMX_FADE_MS, artDmxPacket, dmxDestination, fadeFrame, sacnPacket, sceneTarget, type DmxSettings
} from '@shared/dmx'

export interface DmxDeps {
  settings(): DmxSettings
  /** Sends one packet. Tests give their own; the app uses a UDP socket. */
  send?(packet: Uint8Array, address: string, port: number, broadcast: boolean): void
  now?(): number
  log?(level: 'info' | 'warn', message: string): void
}

const FRAME_MS = 40 // 25 frames a second while fading
const KEEPALIVE_MS = 1000 // nodes keep the last levels, but expect to hear from us (Art-Net at least every 4 s, sACN about every second)

export interface DmxStatus { on: boolean; scene: string | null; fading: boolean; error: string | null }

/**
 * Round 56: one DMX universe sent to a lighting node over Art-Net or sACN. Scenes fade from wherever the lights are; the
 * levels are sent again every second so a node that restarts comes back to the right look. Nothing is sent while it is off.
 */
export class DmxOutput {
  private levels: Uint8Array = new Uint8Array(DMX_CHANNELS)
  private fade: { from: Uint8Array; to: Uint8Array; start: number; ms: number } | null = null
  private timer: ReturnType<typeof setInterval> | null = null
  private seq = 0
  private sock: Socket | null = null
  private cid = randomBytes(16)
  private scene: string | null = null
  private error: string | null = null
  private lastSent = 0

  constructor(private d: DmxDeps) {}

  status(): DmxStatus { return { on: this.d.settings().on, scene: this.scene, fading: this.fade !== null, error: this.error } }
  /** The 512 levels now (for tests and the settings page). */
  current(): Uint8Array { return Uint8Array.from(this.levels) }

  /** Starts or stops sending to match the settings. */
  apply(): void {
    const s = this.d.settings()
    if (!s.on) { this.stop(); return }
    if (!this.timer) {
      this.timer = setInterval(() => this.tick(), FRAME_MS)
      this.timer.unref?.()
    }
    this.sendNow()
  }

  /** Fades to a saved scene ('__blackout' = everything to 0). Unknown scenes are reported, not guessed. */
  run(sceneId: string, fadeMs: number): void {
    const s = this.d.settings()
    if (!s.on) throw new Error('Lighting (DMX) is turned off in Settings.')
    const scene = sceneId === BLACKOUT ? BLACKOUT : s.scenes.find((c) => c.id === sceneId)
    if (!scene) throw new Error('That lighting scene no longer exists.')
    const to = sceneTarget(this.levels, scene)
    const ms = Math.max(0, Math.min(MAX_DMX_FADE_MS, Math.round(fadeMs)))
    this.scene = scene === BLACKOUT ? 'Blackout' : scene.name
    if (ms === 0) { this.fade = null; this.levels = to; this.sendNow(); return }
    this.fade = { from: Uint8Array.from(this.levels), to, start: this.now(), ms }
    this.apply()
  }

  private now(): number { return this.d.now ? this.d.now() : Date.now() }

  /** One frame: move the fade on, and send when something changed or a second has passed. */
  tick(): void {
    if (!this.d.settings().on) { this.stop(); return }
    if (this.fade) {
      const p = (this.now() - this.fade.start) / this.fade.ms
      this.levels = fadeFrame(this.fade.from, this.fade.to, p)
      if (p >= 1) this.fade = null
      this.sendNow()
      return
    }
    if (this.now() - this.lastSent >= KEEPALIVE_MS) this.sendNow()
  }

  private sendNow(): void {
    const s = this.d.settings()
    if (!s.on) return
    const dest = dmxDestination(s)
    this.seq = (this.seq % 255) + 1 // 1–255; 0 means "no sequencing" in both protocols
    const packet = s.protocol === 'artnet' ? artDmxPacket(s.universe, this.seq, this.levels) : sacnPacket(s.universe, this.seq, this.levels, this.cid, 'LeurCast')
    this.lastSent = this.now()
    try {
      if (this.d.send) this.d.send(packet, dest.address, dest.port, dest.broadcast)
      else this.udp(packet, dest.address, dest.port, dest.broadcast)
      this.error = null
    } catch (e) {
      const msg = `Could not send to the lighting node (${(e as Error).message}).`
      if (msg !== this.error) this.d.log?.('warn', msg)
      this.error = msg
    }
  }

  private udp(packet: Uint8Array, address: string, port: number, broadcast: boolean): void {
    if (!this.sock) {
      const sock = createSocket({ type: 'udp4', reuseAddr: true })
      sock.on('error', (e) => { this.error = `Could not send to the lighting node (${e.message}).`; this.d.log?.('warn', this.error) })
      sock.bind(() => { try { sock.setBroadcast(true); sock.setMulticastTTL(4) } catch { /* not every system allows both */ } })
      this.sock = sock
    }
    void broadcast
    this.sock.send(packet, port, address, (e) => { if (e) { this.error = `Could not send to the lighting node (${e.message}).` } })
  }

  stop(): void {
    if (this.timer) { clearInterval(this.timer); this.timer = null }
    this.fade = null
    if (this.sock) { try { this.sock.close() } catch { /* closed */ } this.sock = null }
  }

  dispose(): void { this.stop() }
}
