import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { DeskPairing, keyHashOf } from '../src/main/deskPairing'
import { RemoteAuth } from '../src/main/remoteAuth'
import { areDeskDevices, deskName, deskNote, deskOn, isDeskSecret, type DeskDevice, type DeskPairRequest } from '../src/shared/desk'
import { parseRemoteCommand } from '../src/shared/remote'
import { commandPermission, REMOTE_ROLES } from '../src/shared/remoteUsers'
import {
  assess, bottlenecks, cimDate, driverAgeMonths, matchingProfile, parseNvidiaSmi, parseTypeperfLine, parseWindowsCim, profileChanges, profileSettings, speedSummary, splitCsvHeader, streamAfter, type SystemInfo
} from '../src/shared/systemInfo'
import { windowsName } from '../src/main/systemDetect'

const src = (p: string): string => readFileSync(join(__dirname, '..', p), 'utf8')
const SECRET_A = 'a'.repeat(64), SECRET_B = 'b'.repeat(64)

function rig(opts: { now?: () => number } = {}) {
  let devices: DeskDevice[] = []
  const asked: DeskPairRequest[] = [], withdrawn: string[] = [], revoked: string[] = []
  let n = 0, r = 0
  const p = new DeskPairing({
    devices: () => devices, saveDevices: (l) => { devices = l }, issue: (who) => `tok${++n}:${who}`, revoke: (t) => revoked.push(t),
    ask: (q) => asked.push(q), withdraw: (id) => withdrawn.push(id), now: opts.now, random: (k) => Buffer.alloc(k, ++r)
  })
  return { p, asked, withdrawn, revoked, devices: () => devices }
}

describe('Round 154: technician desk pairing', () => {
  it('a new computer waits for the operator; allowing pairs it and its poll gets the sign-in', () => {
    const t = rig()
    const l = t.p.login(SECRET_A, 'Sound desk', 'tech1', '192.168.1.20', true)
    expect(l.kind).toBe('pending')
    expect(t.asked).toHaveLength(1)
    const id = (l as { id: string }).id
    expect(t.p.poll(id, SECRET_A)).toEqual({ kind: 'waiting' })
    expect(t.p.poll(id, SECRET_B)).toEqual({ kind: 'gone' }) // another computer cannot take its sign-in
    expect(t.p.answer(id, true)).toBe(true)
    const done = t.p.poll(id, SECRET_A)
    expect(done.kind).toBe('token')
    const dev = t.devices()[0]
    expect(dev.keyHash).toBe(keyHashOf(SECRET_A))
    expect(dev.keyHash).not.toContain(SECRET_A) // only the hash is kept
    expect(dev.who).toBe('tech1')
    expect(t.p.deviceOf((done as { token: string }).token)?.name).toBe('Sound desk')
    expect(t.p.connected).toBe(1)
  })
  it('a paired computer signs in again at once; the same computer under another person is asked again', () => {
    const t = rig()
    const id = (t.p.login(SECRET_A, 'Laptop', 'tech1', 'x', true) as { id: string }).id
    t.p.answer(id, true); t.p.poll(id, SECRET_A)
    expect(t.p.login(SECRET_A, 'Laptop', 'tech1', 'x', true).kind).toBe('token')
    expect(t.p.login(SECRET_A, 'Laptop', 'other', 'x', true).kind).toBe('pending')
  })
  it('refusing, expiry and the queue limit', () => {
    let now = 1000
    const t = rig({ now: () => now })
    const id = (t.p.login(SECRET_A, 'A', null, 'x', true) as { id: string }).id
    t.p.answer(id, false)
    expect(t.p.poll(id, SECRET_A)).toEqual({ kind: 'denied' })
    expect(t.devices()).toHaveLength(0)
    const id2 = (t.p.login(SECRET_A, 'A', null, 'x', true) as { id: string }).id
    now += 121_000
    expect(t.p.poll(id2, SECRET_A)).toEqual({ kind: 'gone' })
    expect(t.p.waiting()).toHaveLength(0)
    for (let i = 0; i < 5; i++) expect(t.p.login(String(i).repeat(64), 'X', null, 'x', true).kind).toBe('pending')
    expect(t.p.login('f'.repeat(64), 'X', null, 'x', true).kind).toBe('busy')
  })
  it('asking twice replaces the first question', () => {
    const t = rig()
    const a = (t.p.login(SECRET_A, 'A', null, 'x', true) as { id: string }).id
    t.p.login(SECRET_A, 'A', null, 'x', true)
    expect(t.withdrawn).toContain(a)
    expect(t.p.waiting()).toHaveLength(1)
  })
  it('approval off pairs at once; removing a computer and turning the desk off sign out', () => {
    const t = rig()
    const l = t.p.login(SECRET_A, 'A', null, 'x', false)
    expect(l.kind).toBe('token')
    const tok = (l as { token: string }).token
    t.p.remove(t.devices()[0].id)
    expect(t.revoked).toContain(tok)
    expect(t.p.deviceOf(tok)).toBeNull()
    const l2 = t.p.login(SECRET_B, 'B', null, 'x', false) as { token: string }
    t.p.login(SECRET_A, 'A', null, 'x', true)
    t.p.signOutAll()
    expect(t.revoked).toContain(l2.token)
    expect(t.p.connected).toBe(0)
    expect(t.p.waiting()).toHaveLength(0)
  })
  it('the sign-in check is the phone remote’s (same throttling), and a token can be issued and revoked', () => {
    const a = new RemoteAuth()
    expect(a.verify('c', '000000', '424242').ok).toBe(false)
    expect(a.verify('c', '424242', '424242')).toEqual({ ok: true, who: null })
    const tok = a.issueFor('u1')
    expect(a.check(tok)).toBeTruthy()
    a.revokeToken(tok)
    expect(a.check(tok)).toBeFalsy()
  })
})

describe('Round 154: desk settings and commands', () => {
  it('validation', () => {
    expect(isDeskSecret(SECRET_A)).toBe(true)
    expect(isDeskSecret('short')).toBe(false)
    expect(deskName('  <b>Sound</b>  desk\n')).not.toMatch(/[<>\n]/)
    expect(deskName('x'.repeat(100)).length).toBeLessThanOrEqual(40)
    const dev: DeskDevice = { id: 'd0123456789ab', name: 'A', keyHash: keyHashOf(SECRET_A), who: null, addedAt: 1 }
    expect(areDeskDevices([dev])).toBe(true)
    expect(areDeskDevices([{ ...dev, keyHash: 'nope' }])).toBe(false)
    expect(deskOn({ remoteEnabled: true })).toBe(false) // off until the operator turns it on
    expect(deskOn({ remoteEnabled: false, deskEnabled: true })).toBe(false)
    expect(deskOn({ remoteEnabled: true, deskEnabled: true })).toBe(true)
  })
  it('stream transition from the desk needs the camera permission', () => {
    const c = parseRemoteCommand({ type: 'streamTransition', transition: { type: 'wipe', ms: 750 } })
    expect(c).toEqual({ type: 'streamTransition', transition: { type: 'wipe', ms: 750 } })
    expect(parseRemoteCommand({ type: 'streamTransition', transition: { type: 'explode', ms: 750 } })).toBeNull()
    expect(commandPermission(c!)).toBe('camera')
    const media = REMOTE_ROLES.find((r) => r.id === 'media-tech')!.permissions as readonly string[]
    expect(media).toContain('camera')
    expect(media).not.toContain('stream')
  })
  it('the operator is told what the desk changed', () => {
    expect(deskNote({ type: 'stream', action: 'start' } as never, 'Ana (Laptop)')).toMatch(/Ana \(Laptop\).*stream/)
    expect(deskNote({ type: 'next' } as never, 'Ana (Laptop)')).toBeNull()
  })
  it('the desk page keeps its secret in this browser only (round 155 adds the slide sections, behind the Slides permission)', () => {
    const page = src('src/main/web/deskPage.ts')
    // Round 155: slide commands go out from the Actions, Flow and Slides sections; the page shows them only with Slides, and the
    // server checks every command against the person's permissions again (see round155.test.ts).
    expect(page).toMatch(/function tabOk\(t\)\{if\(t==='flow'\|\|t==='slides'\|\|t==='bible'\)return can\('slides'\)/)
    expect(page).toContain('crypto.getRandomValues')
    expect(page).toContain("localStorage")
  })
  it('two cameras: the desk switches sources and layouts through the existing commands, and does not change camera devices', () => {
    const net = src('src/main/network.ts')
    expect(net).toMatch(/case 'streamTransition'/)
    const desk = src('src/shared/desk.ts') + src('src/main/web/deskPage.ts')
    expect(desk).not.toContain('deviceId') // no camera device is ever chosen from the desk
  })
})

// ---------- Hardware ----------

const base = (o: Partial<SystemInfo> = {}): SystemInfo => ({
  collectedAt: 0, os: { name: 'Windows 11', version: '10.0.22631', arch: 'x64' },
  cpu: { model: 'Test CPU', threads: 12, cores: 6, mhz: 3600 }, memory: { totalMB: 16384 },
  gpus: [{ name: 'NVIDIA GeForce RTX 3060', vendor: 'nvidia', vramMB: 12288, driverVersion: '31.0.15.5222', driverDate: '2024-03-01', integrated: false, active: true }],
  acceleration: { enabled: true, compositing: 'enabled', rasterization: 'enabled', videoDecode: 'enabled', videoEncode: 'enabled', webgl: 'enabled' },
  encoders: { tested: true, ffmpeg: true, working: ['h264_nvenc'], failed: [] }, displays: [], ...o
})

describe('Round 154: what the system reports', () => {
  it('Windows CIM + registry JSON (one card, and a list; registry memory over AdapterRAM’s 4 GB cap)', () => {
    const one = parseWindowsCim(JSON.stringify({
      cpu: { Name: 'Intel(R) Core(TM) i5-12400  ', NumberOfCores: 6, NumberOfLogicalProcessors: 12, MaxClockSpeed: 2500 },
      gpu: { Name: 'NVIDIA GeForce RTX 3060', AdapterRAM: 4293918720, DriverVersion: '31.0.15.5222', DriverDate: '2024-03-01' },
      vram: [{ DriverDesc: 'NVIDIA GeForce RTX 3060', 'HardwareInformation.qwMemorySize': 12884901888 }]
    }))!
    expect(one.cpu).toEqual({ cores: 6, threads: 12, mhz: 2500, model: 'Intel(R) Core(TM) i5-12400' })
    expect(one.gpus[0].vramMB).toBe(12288)
    expect(one.gpus[0].integrated).toBe(false)
    const two = parseWindowsCim(JSON.stringify({ cpu: [{ NumberOfCores: 4, NumberOfLogicalProcessors: 8 }], gpu: [{ Name: 'Intel(R) UHD Graphics 770', AdapterRAM: 1073741824, DriverDate: '/Date(1600000000000)/' }, { Name: 'Microsoft Basic Display Adapter' }], vram: null }))!
    expect(two.gpus.map((g) => [g.vendor, g.integrated])).toEqual([['intel', true], ['microsoft', null]])
    expect(two.gpus[0].driverDate).toBe('2020-09-13')
    expect(parseWindowsCim('not json')).toBeNull()
  })
  it('dates, Windows names, nvidia-smi and performance counters', () => {
    expect(cimDate('20230115000000.000000-000')).toBe('2023-01-15')
    expect(windowsName('10.0.22631', 'Windows 10 Pro')).toMatch(/^Windows 11/)
    expect(windowsName('10.0.19045', 'Windows 10 Pro')).toMatch(/^Windows 10/)
    expect(parseNvidiaSmi('37, 2048, 12288\n')).toEqual({ util: 37, vramUsedMB: 2048, vramTotalMB: 12288, source: 'nvidia-smi' })
    expect(parseNvidiaSmi('NVIDIA-SMI has failed')).toBeNull()
    const h = splitCsvHeader('"(PDH-CSV 4.0)","\\\\PC\\GPU Engine(pid_1_luid_0x0_phys_0_eng_0_engtype_3D)\\Utilization Percentage","\\\\PC\\GPU Engine(pid_2_luid_0x0_phys_0_eng_0_engtype_3D)\\Utilization Percentage","\\\\PC\\GPU Adapter Memory(luid_0x0_phys_0)\\Dedicated Usage"')
    expect(parseTypeperfLine(h, '"12/23/2026 10:00:00.000","20.5","11","1073741824"')).toEqual({ util: 32, vramUsedMB: 1024 })
    expect(driverAgeMonths('2020-01-01', Date.parse('2026-01-01'))).toBeGreaterThanOrEqual(71)
  })
})

describe('Round 154: recommendations come from what the computer showed', () => {
  it('a strong computer is recommended Balanced until the speed check confirms High', () => {
    const a = assess(base())
    expect(a.tier).toBe('balanced')
    expect(a.needsSpeedCheck).toBe(true)
    expect(assess(base(), { speed: { overall: 'good', at: 1 } }).tier).toBe('high')
  })
  it('a slow speed check or an encoder that cannot keep up lowers it, whatever the model name', () => {
    expect(assess(base(), { speed: { overall: 'slow', at: 1 } }).tier).toBe('saver')
    expect(assess(base(), { speed: { overall: 'good', at: 1 }, stream: { live: true, speed: 0.8, fps: 24, targetFps: 30, dropped: 40, bitrateKbps: 2000, targetKbps: 3500 } }).tier).toBe('balanced')
  })
  it('weak or unaccelerated computers get Saver; integrated graphics without a working encoder are not High', () => {
    expect(assess(base({ cpu: { model: 'x', threads: 4, cores: 2, mhz: null }, memory: { totalMB: 4096 } })).tier).toBe('saver')
    expect(assess(base({ acceleration: { ...base().acceleration, compositing: 'disabled_software' } })).tier).toBe('saver')
    const igpu = base({ cpu: { model: 'x', threads: 8, cores: 4, mhz: null }, gpus: [{ name: 'Intel UHD', vendor: 'intel', vramMB: null, driverVersion: null, driverDate: null, integrated: true, active: true }], encoders: { tested: true, ffmpeg: true, working: [], failed: ['h264_qsv'] } })
    expect(assess(igpu, { speed: { overall: 'good', at: 1 } }).tier).toBe('balanced')
  })
  it('unknown is shown as unknown, not guessed', () => {
    const a = assess(base({ encoders: { tested: false, ffmpeg: false, working: [], failed: [] } }))
    expect(a.suitability.find((s) => s.id === 'cameras')?.level).toBe('unknown')
    expect(a.suitability.find((s) => s.id === 'streamRecord')?.level).toBe('unknown')
    expect(assess(base(), { twoCameras: 'ok' }).suitability.find((s) => s.id === 'cameras')?.level).toBe('good')
  })
  it('profiles: High is never the default; Saver is lighter; the encoder is the one that worked here', () => {
    const hi = profileSettings('high', base()), sv = profileSettings('saver', base({ encoders: { tested: true, ffmpeg: true, working: [], failed: [] }, cpu: { model: 'x', threads: 4, cores: 4, mhz: null } }))
    expect(hi.stream).toMatchObject({ width: 1920, height: 1080, encoder: 'h264_nvenc' })
    expect(sv.stream).toMatchObject({ width: 960, height: 540, encoder: 'libx264' })
    const cur = { perf: 'balanced', width: 1280, height: 720, fps: 30, videoKbps: 3500, encoder: 'auto' }
    expect(profileChanges(profileSettings('balanced', base()), cur)).toEqual([])
    expect(matchingProfile(base(), cur)).toBe('balanced')
    expect(profileChanges(hi, cur).join(' ')).toMatch(/1920 × 1080/)
  })
  it('applying keeps everything else in the stream settings and keeps “Automatic”', () => {
    const s = { width: 1280, height: 720, fps: 30, videoKbps: 3000, encoder: 'auto', url: 'rtmps://x', extras: [1] }
    const out = streamAfter(s, profileSettings('high', base()))
    expect(out).toMatchObject({ width: 1920, height: 1080, videoKbps: 6000, encoder: 'auto', url: 'rtmps://x', extras: [1] })
  })
  it('bottlenecks: processor, memory, encoder, upload, drivers', () => {
    const busy = Array.from({ length: 6 }, (_, i) => ({ at: i, systemCpu: 92, appCpu: 30, memUsedMB: 15800, memTotalMB: 16384, appMemMB: 900, processes: 8 }))
    const b = bottlenecks(base({ gpus: [{ ...base().gpus[0], driverDate: '2019-01-01' }, { name: 'Microsoft Basic Display Adapter', vendor: 'microsoft', vramMB: null, driverVersion: null, driverDate: null, integrated: null, active: false }] }), { samples: busy, stream: { live: true, speed: 0.7, fps: 20, targetFps: 30, dropped: 12, bitrateKbps: 1500, targetKbps: 3500 } }, Date.parse('2026-12-01'), 'libx264')
    const ids = b.map((x) => x.id)
    expect(ids).toEqual(expect.arrayContaining(['cpu', 'ram', 'encoder', 'driver']))
    expect(b.find((x) => x.id === 'cpu')!.fix).toMatch(/graphics card encode/)
    const up = bottlenecks(base(), { stream: { live: true, speed: 1, fps: 30, targetFps: 30, dropped: 0, bitrateKbps: 1500, targetKbps: 3500 } }, 0, 'auto')
    expect(up.map((x) => x.id)).toEqual(['upload'])
  })
  it('speed check summary: slides and the drawn scene decide', () => {
    expect(speedSummary({ at: 1, results: [{ id: 'slides', status: 'good' }, { id: 'scene', status: 'ok' }, { id: 'liveFull', status: 'slow' }, { id: 'video', status: 'good' }] })).toEqual({ overall: 'ok', video: 'good', at: 1 })
    expect(speedSummary(null)).toBeNull()
  })
  it('applying a profile never writes the camera settings, and is refused while live', () => {
    const ui = src('src/renderer/src/operator/SystemInfoViews.tsx')
    expect(ui).not.toMatch(/saveSetting\('camera'|twoCameraCheck'\s*,/)
    expect(ui).toMatch(/if \(live \|\| recording\)/)
  })
})
