import { describe, expect, it } from 'vitest'
import { createSocket } from 'node:dgram'
import {
  BLACKOUT, DEFAULT_DMX, artDmxPacket, dmxDestination, fadeFrame, isDmxSettings, levelsText, parseLevels, sacnPacket, sceneTarget, type DmxSettings
} from '../src/shared/dmx'
import { dueCues, formatCueTime, isTimelines, itemOfSlide, parseCueTime, recordStep, sortCues, timelineKey } from '../src/shared/timeline'
import { describeAction, isMacroAction, planMacro } from '../src/shared/macros'
import { validateSetting, DEFAULT_SETTINGS } from '../src/shared/validate'
import { DmxOutput } from '../src/main/dmxOutput'
import { MacroRunner } from '../src/main/macroRunner'

const scene = { id: 'warm', name: 'Warm wash', levels: [{ ch: 1, v: 255 }, { ch: 2, v: 128 }] }
const dmxOn = (p: Partial<DmxSettings> = {}): DmxSettings => ({ ...DEFAULT_DMX, on: true, host: '127.0.0.1', scenes: [scene], ...p })

describe('DMX, the pure parts', () => {
  it('reads scenes written like a lighting plot', () => {
    expect(parseLevels('1=255, 2=128; 5-8=200\n10@50%')).toEqual({ ok: true, levels: [
      { ch: 1, v: 255 }, { ch: 2, v: 128 }, { ch: 5, v: 200 }, { ch: 6, v: 200 }, { ch: 7, v: 200 }, { ch: 8, v: 200 }, { ch: 10, v: 128 }] })
    expect(parseLevels('3 thru 4 : 10')).toEqual({ ok: true, levels: [{ ch: 3, v: 10 }, { ch: 4, v: 10 }] })
    expect(parseLevels('600=1').ok).toBe(false)
    expect(parseLevels('1=300').ok).toBe(false)
    expect(parseLevels('1=101%').ok).toBe(false)
    expect(parseLevels('lights up').ok).toBe(false)
    expect(levelsText([{ ch: 5, v: 200 }, { ch: 6, v: 200 }, { ch: 7, v: 200 }, { ch: 1, v: 255 }, { ch: 9, v: 200 }])).toBe('1=255, 5-7=200, 9=200')
  })
  it('checks the settings', () => {
    expect(isDmxSettings(DEFAULT_DMX)).toBe(true)
    expect(isDmxSettings(dmxOn())).toBe(true)
    expect(isDmxSettings(dmxOn({ host: 'lights.local' }))).toBe(false)
    expect(isDmxSettings(dmxOn({ protocol: 'sacn', universe: 0 }))).toBe(false) // sACN universes start at 1
    expect(isDmxSettings(dmxOn({ scenes: [scene, scene] }))).toBe(false)
    expect(isDmxSettings(dmxOn({ scenes: [{ ...scene, levels: [{ ch: 1, v: 1 }, { ch: 1, v: 2 }] }] }))).toBe(false)
    expect(validateSetting('dmx', dmxOn()).ok).toBe(true)
    expect(DEFAULT_SETTINGS.dmx).toEqual(DEFAULT_DMX)
  })
  it('makes scene targets and fades', () => {
    const cur = new Uint8Array(512); cur[2] = 77
    const t = sceneTarget(cur, scene)
    expect([t[0], t[1], t[2]]).toEqual([255, 128, 77]) // channel 3 stays where it was
    expect(sceneTarget(t, BLACKOUT).every((v) => v === 0)).toBe(true)
    const mid = fadeFrame(new Uint8Array(512), t, 0.5)
    expect([mid[0], mid[1]]).toEqual([128, 64])
    expect(fadeFrame(new Uint8Array(512), t, 2)[0]).toBe(255)
  })
  it('builds Art-Net and sACN packets as the standards lay them out', () => {
    const data = new Uint8Array(512); data[0] = 255; data[511] = 9
    const a = artDmxPacket(0x1234, 7, data)
    expect(a.length).toBe(530)
    expect(new TextDecoder().decode(a.subarray(0, 7))).toBe('Art-Net')
    expect([a[8], a[9], a[11], a[12], a[14], a[15], a[16], a[17], a[18], a[529]]).toEqual([0x00, 0x50, 14, 7, 0x34, 0x12, 2, 0, 255, 9])
    const cid = new Uint8Array(16).fill(0xab)
    const s = sacnPacket(1, 3, data, cid, 'LeurCast')
    const v = new DataView(s.buffer)
    expect(s.length).toBe(638)
    expect(new TextDecoder().decode(s.subarray(4, 13))).toBe('ASC-E1.17')
    expect(v.getUint32(18)).toBe(4)
    expect(s[22]).toBe(0xab)
    expect(v.getUint16(16) & 0x0fff).toBe(638 - 16)
    expect(v.getUint32(40)).toBe(2)
    expect(new TextDecoder().decode(s.subarray(44, 52))).toBe('LeurCast')
    expect([s[108], s[111]]).toEqual([100, 3])
    expect(v.getUint16(113)).toBe(1)
    expect([s[117], s[118], v.getUint16(123), s[125], s[126], s[637]]).toEqual([2, 0xa1, 513, 0, 255, 9])
    expect(dmxDestination({ protocol: 'artnet', host: '', universe: 0 })).toEqual({ address: '255.255.255.255', port: 6454, broadcast: true })
    expect(dmxDestination({ protocol: 'sacn', host: '', universe: 258 })).toEqual({ address: '239.255.1.2', port: 5568, broadcast: false })
  })
})

describe('DMX output', () => {
  it('fades from where the lights are, keeps sending once a second, and stops when turned off', () => {
    let t = 1000
    const sent: Uint8Array[] = []
    let settings = dmxOn()
    const out = new DmxOutput({ settings: () => settings, send: (p) => sent.push(p), now: () => t })
    out.run('warm', 1000)
    expect(out.status()).toMatchObject({ scene: 'Warm wash', fading: true })
    t = 1500; out.tick()
    expect(out.current()[0]).toBe(128)
    t = 2000; out.tick()
    expect(out.current()[0]).toBe(255)
    expect(out.status().fading).toBe(false)
    const n = sent.length
    t = 2500; out.tick(); expect(sent.length).toBe(n) // nothing new to say yet
    t = 3100; out.tick(); expect(sent.length).toBe(n + 1) // the once-a-second refresh
    expect(sent[sent.length - 1][18]).toBe(255)
    out.run(BLACKOUT, 0)
    expect(out.current().every((x) => x === 0)).toBe(true)
    expect(() => out.run('gone', 0)).toThrow(/no longer exists/)
    settings = { ...settings, on: false }
    const m = sent.length
    out.tick(); t = 9000; out.tick()
    expect(sent.length).toBe(m)
    expect(() => out.run('warm', 0)).toThrow(/turned off/)
    out.dispose()
  })
  it('really sends over UDP: Art-Net and sACN to a node on this computer', async () => {
    const node = createSocket('udp4')
    await new Promise<void>((r) => node.bind(0, '127.0.0.1', () => r()))
    const port = node.address().port
    const got: Buffer[] = []
    node.on('message', (m) => got.push(m))
    // The real socket path, pointed at the test node's port.
    const settings = dmxOn()
    const out = new DmxOutput({ settings: () => settings })
    const udp = (out as unknown as { udp: (p: Uint8Array, a: string, port: number, b: boolean) => void }).udp.bind(out)
    ;(out as unknown as { d: { send: unknown } }).d.send = (p: Uint8Array, a: string) => udp(p, a, port, false)
    out.run('warm', 0)
    settings.protocol = 'sacn'; settings.universe = 1
    out.run(BLACKOUT, 0)
    for (let i = 0; i < 40 && got.length < 2; i++) await new Promise((r) => setTimeout(r, 25))
    out.dispose(); node.close()
    expect(got[0].subarray(0, 7).toString()).toBe('Art-Net')
    expect([got[0][18], got[0][19]]).toEqual([255, 128])
    expect(got[1].subarray(4, 13).toString()).toBe('ASC-E1.17')
    expect(got[1][126]).toBe(0)
  })
  it('macros run scenes, and a step for a deleted scene is skipped with a warning', () => {
    expect(isMacroAction({ type: 'dmx', sceneId: 'warm', fadeMs: 2000 })).toBe(true)
    expect(isMacroAction({ type: 'dmx', sceneId: '../x', fadeMs: 0 })).toBe(false)
    expect(isMacroAction({ type: 'dmx', sceneId: 'warm', fadeMs: 60_000 })).toBe(false)
    expect(describeAction({ type: 'dmx', sceneId: 'warm', fadeMs: 2000 }, { scenes: { warm: 'Warm wash' } })).toBe('Lights: “Warm wash” (fade 2 s)')
    expect(describeAction({ type: 'dmx', sceneId: BLACKOUT, fadeMs: 0 })).toBe('Lights: blackout')
    const ctx = { looks: [], messages: [], props: [], timerIds: new Set<string>(), stageLayoutIds: new Set<string>(), audioPlaylistIds: new Set<string>(), dmxSceneIds: new Set(['warm']) }
    const plan = planMacro({ id: 'm', name: 'M', color: '#000000', actions: [{ type: 'dmx', sceneId: 'warm', fadeMs: 500 }, { type: 'dmx', sceneId: 'cold', fadeMs: 0 }, { type: 'dmx', sceneId: BLACKOUT, fadeMs: 0 }] }, ctx)
    expect(plan.steps.map((s) => s.effect)).toEqual([{ kind: 'dmx', sceneId: 'warm', fadeMs: 500 }, { kind: 'dmx', sceneId: BLACKOUT, fadeMs: 0 }])
    expect(plan.warnings[0]).toMatch(/lighting scene/)
    const ran: string[] = []
    const settings = { ...DEFAULT_SETTINGS, dmx: dmxOn(), macros: [{ id: 'm', name: 'M', color: '#000000', actions: [{ type: 'dmx' as const, sceneId: 'warm', fadeMs: 500 }] }] }
    const runner = new MacroRunner({ settings: { get: (k) => settings[k] }, setSetting: () => undefined, live: { get: () => ({}) as never, dispatch: () => undefined }, overlay: { dispatch: () => undefined }, audio: () => undefined, stream: () => undefined, record: () => undefined, setCameraLayout: () => undefined, dmx: (id, ms) => ran.push(`${id}/${ms}`) })
    expect(runner.run('m').warnings).toEqual([])
    expect(ran).toEqual(['warm/500'])
  })
})

describe('timeline cues', () => {
  it('reads and writes times', () => {
    expect(formatCueTime(65_300)).toBe('1:05.3')
    expect(formatCueTime(0)).toBe('0:00.0')
    expect(parseCueTime('1:05.3')).toBe(65_300)
    expect(parseCueTime('65.3')).toBe(65_300)
    expect(parseCueTime('0:07')).toBe(7000)
    expect(parseCueTime('1:75')).toBeNull()
    expect(parseCueTime('soon')).toBeNull()
    expect(parseCueTime('999:00')).toBeNull() // longer than two hours
  })
  it('finds the item of a service slide, and the cues that are due', () => {
    expect(itemOfSlide('42:s3')).toBe(42)
    expect(itemOfSlide('s3')).toBeNull()
    expect(timelineKey(42)).toBe('item:42')
    const cues = [{ atMs: 1000, do: 'next' as const }, { atMs: 2500, do: 'macro' as const, macroId: 'lights' }, { atMs: 4000, do: 'next' as const }]
    expect(dueCues(cues, 0, 999)).toEqual({ due: [], next: 0 })
    expect(dueCues(cues, 0, 2600)).toEqual({ due: cues.slice(0, 2), next: 2 })
    expect(dueCues(cues, 2, 10_000)).toEqual({ due: [cues[2]], next: 3 })
    expect(sortCues([cues[2], cues[0]])).toEqual([cues[0], cues[2]])
  })
  it('records presses as next-slide cues and checks what is saved', () => {
    let rec = recordStep([], 1000, 4200)
    rec = recordStep(rec, 1000, 9050)
    expect(rec).toEqual([{ atMs: 3200, do: 'next' }, { atMs: 8050, do: 'next' }])
    expect(isTimelines({ 'item:7': rec })).toBe(true)
    expect(isTimelines({ 'item:7': [rec[1], rec[0]] })).toBe(false) // out of order
    expect(isTimelines({ 'song:7': rec })).toBe(false)
    expect(isTimelines({ 'item:7': [{ atMs: 5, do: 'macro' }] })).toBe(false)
    expect(isTimelines({ 'item:7': [{ atMs: 5, do: 'next', macroId: 'x' }] })).toBe(false)
    expect(validateSetting('timelines', { 'item:7': rec }).ok).toBe(true)
    expect(DEFAULT_SETTINGS.timelines).toEqual({})
  })
})
