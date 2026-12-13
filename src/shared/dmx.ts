/**
 * Round 56: stage lighting over DMX, through a network node (Art-Net or sACN / E1.31), the way most church lighting desks and
 * USB/Ethernet DMX boxes are reached. LeurCast keeps one universe of 512 channels; a lighting scene sets some of them, with a fade.
 * Scenes are run from macros, so a slide cue, a timeline cue, a Stream Deck button or the phone can change the lights.
 *
 * This file is the part without a network: settings, scene text, fades and the two packet formats. src/main/dmxOutput.ts sends them.
 */

export type DmxProtocol = 'artnet' | 'sacn'
export interface DmxLevel { ch: number; v: number }
export interface DmxScene { id: string; name: string; levels: DmxLevel[] }
export interface DmxSettings {
  on: boolean
  protocol: DmxProtocol
  host: string // the node's IPv4 address; '' = broadcast (Art-Net) or the universe's multicast group (sACN)
  universe: number // Art-Net: 0–32767 (net/subnet/universe as one number); sACN: 1–63999
  scenes: DmxScene[]
}

export const DMX_CHANNELS = 512
export const MAX_DMX_SCENES = 64
export const MAX_DMX_FADE_MS = 30_000
export const DEFAULT_DMX: DmxSettings = { on: false, protocol: 'artnet', host: '', universe: 0, scenes: [] }
export const BLACKOUT = '__blackout'

const isIPv4 = (s: string): boolean => /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/.test(s)
export const isDmxHost = (s: string): boolean => s === '' || isIPv4(s)
export const universeRange = (p: DmxProtocol): [number, number] => (p === 'artnet' ? [0, 32767] : [1, 63999])

export function isDmxScene(x: unknown): x is DmxScene {
  if (typeof x !== 'object' || x === null) return false
  const s = x as Record<string, unknown>
  return typeof s.id === 'string' && /^[a-z0-9-]{1,40}$/.test(s.id) && s.id !== BLACKOUT && typeof s.name === 'string' && s.name.trim().length > 0 && s.name.length <= 60 &&
    Array.isArray(s.levels) && s.levels.length <= DMX_CHANNELS && s.levels.every((l) => {
      const v = l as Record<string, unknown>
      return Number.isInteger(v.ch) && (v.ch as number) >= 1 && (v.ch as number) <= DMX_CHANNELS && Number.isInteger(v.v) && (v.v as number) >= 0 && (v.v as number) <= 255
    }) && new Set((s.levels as DmxLevel[]).map((l) => l.ch)).size === s.levels.length
}

export function isDmxSettings(x: unknown): x is DmxSettings {
  if (typeof x !== 'object' || x === null) return false
  const s = x as Record<string, unknown>
  if (typeof s.on !== 'boolean' || (s.protocol !== 'artnet' && s.protocol !== 'sacn') || typeof s.host !== 'string' || !isDmxHost(s.host)) return false
  const [lo, hi] = universeRange(s.protocol)
  return Number.isInteger(s.universe) && (s.universe as number) >= lo && (s.universe as number) <= hi &&
    Array.isArray(s.scenes) && s.scenes.length <= MAX_DMX_SCENES && s.scenes.every(isDmxScene) && new Set((s.scenes as DmxScene[]).map((c) => c.id)).size === s.scenes.length
}

/**
 * A scene typed as text, the way a lighting plot is written: "1=255, 2=128, 5-8=200" or "10 @ 50%". Channels 1–512, values 0–255
 * or a percentage. Gives the levels, or a plain error.
 */
export function parseLevels(text: string): { ok: true; levels: DmxLevel[] } | { ok: false; error: string } {
  const out = new Map<number, number>()
  for (const raw of text.split(/[,;\n]+/)) {
    const part = raw.trim()
    if (!part) continue
    const m = /^(\d{1,3})(?:\s*(?:-|–|thru|to)\s*(\d{1,3}))?\s*(?:=|@|:)\s*(\d{1,3})\s*(%?)$/i.exec(part)
    if (!m) return { ok: false, error: `“${part.slice(0, 30)}” is not a channel and level. Write it like 1=255, 5-8=200 or 10@50%.` }
    const a = Number(m[1]), b = m[2] ? Number(m[2]) : a
    let v = Number(m[3])
    if (m[4]) { if (v > 100) return { ok: false, error: `${part}: a percentage goes up to 100.` }; v = Math.round((v / 100) * 255) }
    if (v > 255) return { ok: false, error: `${part}: a level goes up to 255 (or 100%).` }
    if (a < 1 || b > DMX_CHANNELS || b < a) return { ok: false, error: `${part}: channels are 1 to ${DMX_CHANNELS}.` }
    for (let ch = a; ch <= b; ch++) out.set(ch, v)
  }
  return { ok: true, levels: [...out.entries()].sort((x, y) => x[0] - y[0]).map(([ch, v]) => ({ ch, v })) }
}

/** The levels as text again, with runs of the same level joined ("5-8=200"). */
export function levelsText(levels: readonly DmxLevel[]): string {
  const parts: string[] = []
  const sorted = [...levels].sort((a, b) => a.ch - b.ch)
  for (let i = 0; i < sorted.length;) {
    let j = i
    while (j + 1 < sorted.length && sorted[j + 1].ch === sorted[j].ch + 1 && sorted[j + 1].v === sorted[i].v) j++
    parts.push(`${sorted[i].ch}${j > i ? `-${sorted[j].ch}` : ''}=${sorted[i].v}`)
    i = j + 1
  }
  return parts.join(', ')
}

/** The universe a scene asks for: its channels at their levels, every other channel where it already is (blackout: all to 0). */
export function sceneTarget(current: Uint8Array, scene: DmxScene | typeof BLACKOUT): Uint8Array {
  const t = scene === BLACKOUT ? new Uint8Array(DMX_CHANNELS) : Uint8Array.from(current)
  if (scene !== BLACKOUT) for (const l of scene.levels) t[l.ch - 1] = l.v
  return t
}

/** One frame of a linear fade from `from` to `to`; `p` runs from 0 to 1. */
export function fadeFrame(from: Uint8Array, to: Uint8Array, p: number): Uint8Array {
  const k = Math.max(0, Math.min(1, p))
  const out = new Uint8Array(DMX_CHANNELS)
  for (let i = 0; i < DMX_CHANNELS; i++) out[i] = Math.round(from[i] + (to[i] - from[i]) * k)
  return out
}

/** Art-Net 4 ArtDmx (OpOutput, 0x5000), sent to UDP port 6454. */
export function artDmxPacket(universe: number, sequence: number, data: Uint8Array): Uint8Array {
  const p = new Uint8Array(18 + DMX_CHANNELS)
  p.set([0x41, 0x72, 0x74, 0x2d, 0x4e, 0x65, 0x74, 0x00], 0) // "Art-Net\0"
  p[8] = 0x00; p[9] = 0x50 // OpCode 0x5000, little-endian
  p[10] = 0; p[11] = 14 // protocol version 14
  p[12] = sequence & 0xff
  p[13] = 0 // physical
  p[14] = universe & 0xff; p[15] = (universe >> 8) & 0x7f // SubUni, Net
  p[16] = (DMX_CHANNELS >> 8) & 0xff; p[17] = DMX_CHANNELS & 0xff // length, big-endian
  p.set(data.subarray(0, DMX_CHANNELS), 18)
  return p
}

/** ANSI E1.31 (sACN) data packet, sent to UDP port 5568: root, framing and DMP layers, priority 100. */
export function sacnPacket(universe: number, sequence: number, data: Uint8Array, cid: Uint8Array, sourceName: string): Uint8Array {
  const len = 126 + DMX_CHANNELS
  const p = new Uint8Array(len)
  const v = new DataView(p.buffer)
  // Root layer
  v.setUint16(0, 0x0010); v.setUint16(2, 0)
  p.set([0x41, 0x53, 0x43, 0x2d, 0x45, 0x31, 0x2e, 0x31, 0x37, 0x00, 0x00, 0x00], 4) // "ASC-E1.17\0\0\0"
  v.setUint16(16, 0x7000 | (len - 16)); v.setUint32(18, 0x00000004) // VECTOR_ROOT_E131_DATA
  p.set(cid.subarray(0, 16), 22)
  // Framing layer
  v.setUint16(38, 0x7000 | (len - 38)); v.setUint32(40, 0x00000002) // VECTOR_E131_DATA_PACKET
  const name = new TextEncoder().encode(sourceName).subarray(0, 63)
  p.set(name, 44) // 64 bytes, zero padded
  p[108] = 100 // priority
  v.setUint16(109, 0) // sync address
  p[111] = sequence & 0xff
  p[112] = 0 // options
  v.setUint16(113, universe)
  // DMP layer
  v.setUint16(115, 0x7000 | (len - 115)); p[117] = 0x02; p[118] = 0xa1 // VECTOR_DMP_SET_PROPERTY, address & data type
  v.setUint16(119, 0); v.setUint16(121, 1); v.setUint16(123, DMX_CHANNELS + 1)
  p[125] = 0 // DMX start code
  p.set(data.subarray(0, DMX_CHANNELS), 126)
  return p
}

/** Where packets go: the node itself, or broadcast (Art-Net) / the universe's multicast group (sACN). */
export function dmxDestination(s: Pick<DmxSettings, 'protocol' | 'host' | 'universe'>): { address: string; port: number; broadcast: boolean } {
  if (s.protocol === 'artnet') return { address: s.host || '255.255.255.255', port: 6454, broadcast: !s.host }
  return { address: s.host || `239.255.${(s.universe >> 8) & 0xff}.${s.universe & 0xff}`, port: 5568, broadcast: false }
}
