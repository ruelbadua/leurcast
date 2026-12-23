import type { VideoEncoder } from './stream'
import type { PerfSample } from './performance'

/**
 * Round 154: what this computer is and what it can do, measured rather than guessed from model names, and the settings that suit
 * it. Detection runs once in the background after LeurCast starts (systemDetect.ts); live use (processor, memory, graphics card)
 * is read only while the System page is open. Anything the system does not report is null and shown as "Not available": nothing
 * here is assumed.
 *
 * The profiles never change the cameras (Settings › Camera, the two-camera setup): only the operator window's previews, the window
 * animations and the stream's size, frame rate, bitrate and encoder.
 */

export interface GpuInfo {
  name: string
  vendor: 'nvidia' | 'amd' | 'intel' | 'apple' | 'microsoft' | 'other'
  vramMB: number | null
  driverVersion: string | null
  driverDate: string | null // ISO date (yyyy-mm-dd)
  integrated: boolean | null
  active: boolean
}
export interface DisplayInfo { label: string; width: number; height: number; scale: number; hz: number | null; primary: boolean }
export interface DecoderInfo { codec: string; label: string; supported: boolean; smooth: boolean; hardware: boolean }

export interface SystemInfo {
  collectedAt: number
  os: { name: string; version: string; arch: string }
  cpu: { model: string; threads: number; cores: number | null; mhz: number | null }
  memory: { totalMB: number }
  gpus: GpuInfo[]
  acceleration: { enabled: boolean; compositing: string; rasterization: string; videoDecode: string; videoEncode: string; webgl: string }
  /** Graphics-card encoders, each tested with a short encode (null: not tested yet, or ffmpeg is missing). */
  encoders: { tested: boolean; ffmpeg: boolean; working: VideoEncoder[]; failed: VideoEncoder[] }
  displays: DisplayInfo[]
}

export interface GpuSample { util: number | null; vramUsedMB: number | null; vramTotalMB: number | null; source: 'windows' | 'nvidia-smi' | null }

export const GB = 1024

// ---------- Parsing what the system reports ----------

/** A PowerShell/CIM date: "/Date(1600000000000)/" (Windows PowerShell 5.1) or an ISO string (PowerShell 7) or "20230115000000.000000-000" (WMI). */
export function cimDate(x: unknown): string | null {
  if (typeof x !== 'string' || !x) return null
  const ms = /\/Date\((\d+)\)\//.exec(x)
  if (ms) return new Date(Number(ms[1])).toISOString().slice(0, 10)
  const wmi = /^(\d{4})(\d{2})(\d{2})\d{6}/.exec(x)
  if (wmi) return `${wmi[1]}-${wmi[2]}-${wmi[3]}`
  const iso = /^(\d{4}-\d{2}-\d{2})/.exec(x)
  return iso ? iso[1] : null
}

export function gpuVendorName(name: string, vendorId?: number | null): GpuInfo['vendor'] {
  const n = name.toLowerCase()
  if (vendorId === 0x10de || /nvidia|geforce|quadro|rtx|gtx/.test(n)) return 'nvidia'
  if (vendorId === 0x1002 || vendorId === 0x1022 || /\bamd\b|radeon|\bati\b/.test(n)) return 'amd'
  if (vendorId === 0x8086 || /intel|iris|uhd graphics|hd graphics|\barc\b/.test(n)) return 'intel'
  if (vendorId === 0x106b || /apple/.test(n)) return 'apple'
  if (/microsoft basic|basic render|basic display/.test(n)) return 'microsoft'
  return 'other'
}

/** Integrated graphics share the computer's memory; a separate card has its own. Null when the name does not say. */
export function isIntegrated(name: string, vendor: GpuInfo['vendor']): boolean | null {
  const n = name.toLowerCase()
  if (vendor === 'intel') return !/\barc\b/.test(n)
  if (vendor === 'amd') return /radeon\(tm\) graphics|radeon graphics|vega \d+ graphics|\b(610m|660m|680m|760m|780m|890m)\b/.test(n) || /^amd radeon\(tm\)$/.test(n.trim())
  if (vendor === 'nvidia') return false
  if (vendor === 'apple') return true
  return null
}

interface CimProcessor { Name?: unknown; NumberOfCores?: unknown; NumberOfLogicalProcessors?: unknown; MaxClockSpeed?: unknown }
interface CimVideo { Name?: unknown; AdapterRAM?: unknown; DriverVersion?: unknown; DriverDate?: unknown; PNPDeviceID?: unknown }
interface RegVram { DriverDesc?: unknown; 'HardwareInformation.qwMemorySize'?: unknown; 'HardwareInformation.MemorySize'?: unknown }

const arr = <T>(x: unknown): T[] => (Array.isArray(x) ? (x as T[]) : x && typeof x === 'object' ? [x as T] : [])
const num = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) && x > 0 ? x : typeof x === 'string' && /^\d+$/.test(x) ? Number(x) : null)

/**
 * The one PowerShell query on Windows (see systemDetect.ts): processor cores, graphics cards with their driver, and the graphics
 * memory from the registry (Win32_VideoController's AdapterRAM stops at 4 GB, so the registry's 64-bit value is preferred).
 */
export function parseWindowsCim(json: string): { cpu: { cores: number | null; threads: number | null; mhz: number | null; model: string | null }; gpus: GpuInfo[] } | null {
  let o: { cpu?: unknown; gpu?: unknown; vram?: unknown }
  try { o = JSON.parse(json) } catch { return null }
  if (!o || typeof o !== 'object') return null
  const cpus = arr<CimProcessor>(o.cpu)
  const cores = cpus.reduce((a, c) => a + (num(c.NumberOfCores) ?? 0), 0) || null
  const threads = cpus.reduce((a, c) => a + (num(c.NumberOfLogicalProcessors) ?? 0), 0) || null
  const mhz = num(cpus[0]?.MaxClockSpeed)
  const model = typeof cpus[0]?.Name === 'string' ? String(cpus[0].Name).replace(/\s+/g, ' ').trim() : null
  const regs = arr<RegVram>(o.vram)
  const gpus = arr<CimVideo>(o.gpu).filter((g) => typeof g.Name === 'string' && g.Name.trim()).map((g): GpuInfo => {
    const name = String(g.Name).trim()
    const vendor = gpuVendorName(name)
    const reg = regs.find((r) => typeof r.DriverDesc === 'string' && r.DriverDesc.trim() === name)
    const q = reg ? num(reg['HardwareInformation.qwMemorySize']) ?? num(reg['HardwareInformation.MemorySize']) : null
    const ram = num(g.AdapterRAM)
    const bytes = q ?? ram
    return { name, vendor, vramMB: bytes ? Math.round(bytes / 1048576) : null, driverVersion: typeof g.DriverVersion === 'string' ? g.DriverVersion : null, driverDate: cimDate(g.DriverDate), integrated: isIntegrated(name, vendor), active: false }
  })
  return { cpu: { cores, threads, mhz, model }, gpus }
}

/** `nvidia-smi --query-gpu=utilization.gpu,memory.used,memory.total --format=csv,noheader,nounits` (first card). */
export function parseNvidiaSmi(text: string): GpuSample | null {
  const line = text.split(/\r?\n/).map((l) => l.trim()).find((l) => /^\d/.test(l))
  if (!line) return null
  const [u, used, total] = line.split(',').map((x) => Number(x.trim()))
  if (![u, used, total].every(Number.isFinite)) return null
  return { util: Math.max(0, Math.min(100, u)), vramUsedMB: Math.round(used), vramTotalMB: Math.round(total), source: 'nvidia-smi' }
}

/**
 * One line of `typeperf` (Windows performance counters, CSV): the header names the columns; each 3D engine's use is added up
 * (as Task Manager does for one engine type) and the dedicated graphics memory of every adapter is added up.
 */
export function parseTypeperfLine(header: string[], line: string): { util: number | null; vramUsedMB: number | null } | null {
  const cells = line.split('","').map((c) => c.replace(/^"|"$/g, ''))
  if (cells.length !== header.length || cells.length < 2) return null
  let util = 0, used = 0, haveU = false, haveM = false
  for (let i = 1; i < cells.length; i++) {
    const v = Number(cells[i])
    if (!Number.isFinite(v)) continue
    const h = header[i].toLowerCase()
    if (h.includes('engtype_3d') && h.includes('utilization percentage')) { util += v; haveU = true }
    else if (h.includes('gpu adapter memory') && h.includes('dedicated usage')) { used += v; haveM = true }
  }
  if (!haveU && !haveM) return null
  return { util: haveU ? Math.max(0, Math.min(100, Math.round(util))) : null, vramUsedMB: haveM ? Math.round(used / 1048576) : null }
}
export const splitCsvHeader = (line: string): string[] => line.split('","').map((c) => c.replace(/^"|"$/g, ''))

/** Months since a driver's date (null when unknown). */
export function driverAgeMonths(iso: string | null, now: number): number | null {
  if (!iso) return null
  const t = Date.parse(`${iso}T00:00:00Z`)
  if (!Number.isFinite(t)) return null
  return Math.max(0, Math.floor((now - t) / (30.44 * 86_400_000)))
}

// ---------- The four profiles ----------

export type SystemProfileId = 'recommended' | 'high' | 'balanced' | 'saver'
export type Tier = 'high' | 'balanced' | 'saver'
export interface ProfileSettings {
  tier: Tier
  /** The operator window (the existing performance profiles: Best quality, Balanced, Light). */
  perf: 'quality' | 'balanced' | 'saver'
  stream: { width: number; height: number; fps: number; videoKbps: number; encoder: VideoEncoder }
}
export const PROFILE_TEXT: Record<SystemProfileId, { name: string; blurb: string }> = {
  recommended: { name: 'Recommended for this computer', blurb: 'The best that this computer showed it can keep up, with a margin, so the stream does not drop frames.' },
  high: { name: 'High Performance', blurb: 'The best picture this computer supports: 1080p stream, moving previews. Needs a strong computer.' },
  balanced: { name: 'Balanced', blurb: 'A clear 720p stream and still previews. Suits most computers.' },
  saver: { name: 'Performance Saver', blurb: 'Smooth playback first: a lighter stream, still previews and no window animations.' }
}

/** The best graphics-card encoder that passed its test here, else the processor (x264). */
export const bestEncoder = (e: SystemInfo['encoders']): VideoEncoder => e.working[0] ?? 'libx264'

/** A profile's settings on this computer. The bitrate suits the size; the internet upload must carry it too (checked separately). */
export function profileSettings(tier: Tier, info: Pick<SystemInfo, 'encoders' | 'cpu'>): ProfileSettings {
  const enc = bestEncoder(info.encoders)
  const hw = enc !== 'libx264'
  if (tier === 'high') return { tier, perf: 'quality', stream: { width: 1920, height: 1080, fps: 30, videoKbps: 6000, encoder: enc } }
  if (tier === 'balanced') return { tier, perf: 'balanced', stream: { width: 1280, height: 720, fps: 30, videoKbps: 3500, encoder: enc } }
  // Saver: 720p when the graphics card encodes (it costs the processor little), 540p when the processor must.
  const small = !hw && info.cpu.threads <= 4
  return { tier, perf: 'saver', stream: small ? { width: 960, height: 540, fps: 30, videoKbps: 2000, encoder: enc } : { width: 1280, height: 720, fps: 30, videoKbps: 2500, encoder: enc } }
}

// ---------- Assessment ----------

export type Level = 'good' | 'warn' | 'bad' | 'unknown'
export interface Suitability { id: string; label: string; level: Level; detail: string }
export interface Measured {
  /** The in-app speed check (Settings › Performance): overall result and the video test, when it was run. */
  speed?: { overall: 'good' | 'ok' | 'slow'; video?: 'good' | 'ok' | 'slow' | 'skipped'; at: number } | null
  /** The two-camera check (Settings › Camera). */
  twoCameras?: 'ok' | 'warn' | 'bad' | null
  /** Live use while the page is open. */
  samples?: PerfSample[]
  gpu?: GpuSample | null
  /** The stream while it runs. */
  stream?: { live: boolean; speed: number; fps: number; targetFps: number; dropped: number; bitrateKbps: number; targetKbps: number } | null
  /** Hardware decoding of H.264 1080p, from the browser engine (the renderer asks it). */
  h264Hardware?: boolean | null
}

export interface Assessment {
  tier: Tier
  /** Why the recommendation is what it is, in a sentence or two. */
  reason: string
  /** High Performance is not recommended until the speed check has shown it (it is still available by hand). */
  needsSpeedCheck: boolean
  overall: { level: Level; text: string }
  suitability: Suitability[]
}

const activeGpu = (info: SystemInfo): GpuInfo | null => info.gpus.find((g) => g.active) ?? info.gpus.find((g) => g.integrated === false) ?? info.gpus[0] ?? null
const accelerated = (info: SystemInfo): boolean => info.acceleration.enabled && /^enabled/.test(info.acceleration.compositing)

export function assess(info: SystemInfo, m: Measured = {}): Assessment {
  const threads = info.cpu.threads, ramGB = info.memory.totalMB / GB
  const acc = accelerated(info)
  const hwEnc = info.encoders.working.length > 0
  const gpu = activeGpu(info)
  const discrete = gpu?.integrated === false
  // From what the computer has:
  let tier: Tier = threads >= 8 && ramGB >= 15 && acc && (hwEnc || threads >= 12) ? 'high' : threads >= 4 && ramGB >= 7.5 && acc ? 'balanced' : 'saver'
  const notes: string[] = []
  // ...then from what it showed:
  const speed = m.speed ?? null
  if (speed?.overall === 'slow') { tier = 'saver'; notes.push('the speed check found it slow') }
  else if (speed?.overall === 'ok' && tier === 'high') { tier = 'balanced'; notes.push('the speed check found it only adequate') }
  const st = m.stream
  if (st?.live && st.speed > 0 && st.speed < 0.95) { tier = tier === 'high' ? 'balanced' : 'saver'; notes.push('the stream encoder could not keep real time') }
  const needsSpeedCheck = tier === 'high' && !speed
  if (needsSpeedCheck) { tier = 'balanced'; notes.push('High Performance is offered once the speed check confirms it') }
  const has = `${threads} processor threads${info.cpu.cores ? ` (${info.cpu.cores} cores)` : ''}, ${Math.round(ramGB)} GB of memory, ${acc ? 'graphics acceleration' : 'no graphics acceleration'}, ${hwEnc ? `a working graphics-card encoder (${info.encoders.working[0]})` : info.encoders.tested ? 'no working graphics-card encoder' : 'encoders not tested yet'}`
  const reason = `${has}${notes.length ? `; ${notes.join('; ')}` : ''}.`

  const s: Suitability[] = []
  s.push(!acc ? { id: 'present', label: 'Presentations and several scenes', level: 'warn', detail: 'Drawn without the graphics card: transitions and backgrounds cost the processor. Update the graphics driver.' }
    : ramGB < 7.5 ? { id: 'present', label: 'Presentations and several scenes', level: 'warn', detail: `${Math.round(ramGB)} GB of memory is little: keep fewer presentations open.` }
    : { id: 'present', label: 'Presentations and several scenes', level: 'good', detail: 'Graphics acceleration and enough memory.' })
  const vid = speed?.video
  s.push(vid === 'slow' ? { id: 'video', label: 'Videos and motion loops', level: 'bad', detail: 'The speed check’s video test dropped frames. Use “Make heavy videos play smoothly” and the Saver profile.' }
    : m.h264Hardware === false ? { id: 'video', label: 'Videos and motion loops', level: 'warn', detail: 'H.264 video is decoded by the processor here (no hardware decoding reported).' }
    : m.h264Hardware ? { id: 'video', label: 'Videos and motion loops', level: acc ? 'good' : 'warn', detail: `H.264 video is decoded by the graphics card${vid ? `; the speed check’s video test: ${vid}` : ''}.` }
    : { id: 'video', label: 'Videos and motion loops', level: 'unknown', detail: 'Not measured yet.' })
  const tc = m.twoCameras ?? null
  s.push(tc === 'ok' ? { id: 'cameras', label: 'Several cameras', level: 'good', detail: 'Two cameras at once was checked on this computer: smooth.' }
    : tc === 'warn' ? { id: 'cameras', label: 'Several cameras', level: 'warn', detail: 'Two cameras at once works with care here (the check found it close to the limit).' }
    : tc === 'bad' ? { id: 'cameras', label: 'Several cameras', level: 'bad', detail: 'The two-camera check found this computer too slow for two cameras at once.' }
    : { id: 'cameras', label: 'Several cameras', level: 'unknown', detail: 'Not measured: run “Two cameras at once” in Settings › Camera.' })
  s.push(threads >= 6 && acc ? { id: 'outputs', label: 'Audience, Stage and stream outputs together', level: 'good', detail: `${threads} threads and graphics acceleration.` }
    : { id: 'outputs', label: 'Audience, Stage and stream outputs together', level: 'warn', detail: 'Each output is drawn separately; with few threads or without acceleration, keep the stage display simple.' })
  s.push(threads >= 8 && discrete ? { id: 'obs', label: 'OBS or vMix on this same computer', level: 'good', detail: 'A separate graphics card and 8 or more threads.' }
    : { id: 'obs', label: 'OBS or vMix on this same computer', level: 'warn', detail: 'OBS or vMix next to LeurCast is heavy here. Run them on another computer and send them the program feed or SRT.' })
  s.push(hwEnc ? { id: 'streamRecord', label: 'Streaming and recording at the same time', level: 'good', detail: `The graphics card encodes (${info.encoders.working[0]}), leaving the processor free.` }
    : !info.encoders.tested ? { id: 'streamRecord', label: 'Streaming and recording at the same time', level: 'unknown', detail: 'The encoders have not been tested yet (needs ffmpeg).' }
    : threads >= 8 ? { id: 'streamRecord', label: 'Streaming and recording at the same time', level: 'warn', detail: 'The processor encodes both (x264). Possible with 8+ threads; keep the stream at 720p.' }
    : { id: 'streamRecord', label: 'Streaming and recording at the same time', level: 'bad', detail: 'The processor would encode both on few threads: stream or record, not both, or record in OBS on another computer.' })

  const bad = s.filter((x) => x.level === 'bad').length, warn = s.filter((x) => x.level === 'warn').length
  const overall = bad ? { level: 'bad' as Level, text: 'This computer will struggle with some of the work: see the red lines.' }
    : tier === 'high' ? { level: 'good' as Level, text: 'Well suited to presentations and live streaming.' }
    : tier === 'balanced' ? { level: warn ? 'warn' as Level : 'good' as Level, text: warn ? 'Suited to presentations and streaming, with the cautions below.' : 'Suited to presentations and 720p streaming.' }
    : { level: 'warn' as Level, text: 'Suited to presentations; keep the stream light (Performance Saver).' }
  return { tier, reason, needsSpeedCheck, overall, suitability: s }
}

// ---------- Bottlenecks (live) ----------

export interface Bottleneck { id: 'cpu' | 'gpu' | 'ram' | 'encoder' | 'upload' | 'accel' | 'driver'; level: 'warn' | 'bad'; title: string; fix: string }

export function bottlenecks(info: SystemInfo, m: Measured, now: number, encoderSetting: string): Bottleneck[] {
  const out: Bottleneck[] = []
  const recent = (m.samples ?? []).slice(-6)
  const cpu = recent.length ? recent.reduce((a, x) => a + x.systemCpu, 0) / recent.length : null
  const last = recent[recent.length - 1]
  if (cpu !== null && recent.length >= 3 && cpu >= 85) out.push({ id: 'cpu', level: 'bad', title: `The processor is the bottleneck (${Math.round(cpu)}% busy)`, fix: info.encoders.working.length && encoderSetting === 'libx264' ? 'Let the graphics card encode the stream, close other programs, and use Performance Saver.' : 'Close other programs and use Performance Saver (still previews, lighter stream).' })
  else if (cpu !== null && recent.length >= 3 && cpu >= 70) out.push({ id: 'cpu', level: 'warn', title: `The processor is busy (${Math.round(cpu)}%)`, fix: 'Little room is left for a camera or a video. Close programs you do not need.' })
  if (m.gpu?.util != null && m.gpu.util >= 90) out.push({ id: 'gpu', level: 'bad', title: `The graphics card is the bottleneck (${m.gpu.util}% busy)`, fix: 'Lower the stream to 720p, use still previews, and avoid 4K videos.' })
  if (m.gpu?.vramUsedMB != null && m.gpu.vramTotalMB && m.gpu.vramUsedMB / m.gpu.vramTotalMB >= 0.9) out.push({ id: 'gpu', level: 'warn', title: 'Graphics memory is nearly full', fix: 'Close other programs that use the graphics card (games, browsers with many tabs, OBS on this computer).' })
  if (last) {
    const freeMB = last.memTotalMB - last.memUsedMB
    if (freeMB < 1500 || last.memUsedMB / last.memTotalMB >= 0.9) out.push({ id: 'ram', level: freeMB < 800 ? 'bad' : 'warn', title: `Memory is the bottleneck (${(freeMB / 1024).toFixed(1)} GB free)`, fix: 'Close web browsers and other programs; very large videos and many open presentations use the most memory.' })
  }
  const st = m.stream
  if (st?.live) {
    if (st.speed > 0 && st.speed < 0.95) out.push({ id: 'encoder', level: 'bad', title: `The stream encoder cannot keep up (${st.speed.toFixed(2)}× real time)`, fix: encoderSetting === 'libx264' && info.encoders.working.length ? `Use the graphics-card encoder (${info.encoders.working[0]}) or a smaller stream.` : 'Choose a smaller stream (720p or 540p) or fewer frames a second.' })
    else if (st.speed >= 0.95 && st.bitrateKbps > 0 && st.bitrateKbps < st.targetKbps * 0.75) out.push({ id: 'upload', level: 'warn', title: `The internet upload carries only ${Math.round(st.bitrateKbps)} of ${st.targetKbps} kbps`, fix: 'Not the computer: lower the stream bitrate, or use a cable instead of Wi-Fi.' })
    if (st.dropped > 0) out.push({ id: 'encoder', level: 'warn', title: `${st.dropped} frames dropped so far`, fix: 'A few after a network hiccup are normal; if the number keeps climbing, lower the stream size or bitrate.' })
  }
  if (!info.acceleration.enabled) out.push({ id: 'accel', level: 'warn', title: 'Hardware acceleration is switched off in LeurCast', fix: 'Turn “Use the graphics card” back on below, unless it caused problems on this computer (needs a restart).' })
  else if (!/^enabled/.test(info.acceleration.compositing)) out.push({ id: 'accel', level: 'bad', title: 'Hardware acceleration is not working', fix: 'The system draws without the graphics card, usually because of a missing or old driver. Install the graphics driver from the card or computer maker.' })
  for (const g of info.gpus) {
    if (g.vendor === 'microsoft') { out.push({ id: 'driver', level: 'bad', title: `${g.name}: no real graphics driver is installed`, fix: 'Windows uses its basic driver: no acceleration and no video encoding. Install the driver from the computer or card maker.' }); continue }
    const age = driverAgeMonths(g.driverDate, now)
    if (age !== null && age >= 24) out.push({ id: 'driver', level: 'warn', title: `${g.name}: the driver may be outdated (${g.driverDate}, about ${Math.floor(age / 12)} years old)`, fix: 'Update it from the card or computer maker (NVIDIA, AMD, Intel or the laptop maker’s support page); new drivers fix video decoding and encoding problems.' })
  }
  return out
}

/** What applying a profile changes, as lines for the operator to read first. Empty when it changes nothing. */
export function profileChanges(p: ProfileSettings, cur: { perf: string; width: number; height: number; fps: number; videoKbps: number; encoder: string }): string[] {
  const out: string[] = []
  if (cur.perf !== p.perf) out.push(`Operator previews: ${p.perf === 'quality' ? 'moving (Best quality)' : p.perf === 'balanced' ? 'still pictures (Balanced)' : 'still pictures, no window animations (Light)'}`)
  if (cur.width !== p.stream.width || cur.height !== p.stream.height || cur.fps !== p.stream.fps) out.push(`Stream size: ${p.stream.width} × ${p.stream.height} at ${p.stream.fps} fps (now ${cur.width} × ${cur.height} at ${cur.fps})`)
  if (cur.videoKbps !== p.stream.videoKbps) out.push(`Stream video bitrate: ${p.stream.videoKbps} kbps (now ${cur.videoKbps})`)
  // "Automatic" already picks the best encoder that works here (the same test), so it is kept.
  if (cur.encoder !== 'auto' && cur.encoder !== p.stream.encoder) out.push(`Stream encoder: ${p.stream.encoder === 'libx264' ? 'the processor (x264)' : p.stream.encoder} (now ${cur.encoder})`)
  return out
}

/** Which profile the current settings match, or null for the operator's own mix. */
export function matchingProfile(info: Pick<SystemInfo, 'encoders' | 'cpu'>, cur: { perf: string; width: number; height: number; fps: number; videoKbps: number; encoder: string }): Tier | null {
  for (const t of ['high', 'balanced', 'saver'] as Tier[]) if (profileChanges(profileSettings(t, info), cur).length === 0) return t
  return null
}

/** One line for the log when detection finishes (what support needs first). */
export function systemSummary(i: SystemInfo): string {
  const g = i.gpus.map((x) => `${x.name}${x.vramMB ? ` ${Math.round(x.vramMB / 1024 * 10) / 10} GB` : ''}${x.driverVersion ? ` driver ${x.driverVersion}${x.driverDate ? ` (${x.driverDate})` : ''}` : ''}`).join('; ') || 'not reported'
  return `This computer: ${i.os.name} ${i.os.version} ${i.os.arch}; ${i.cpu.model}, ${i.cpu.cores ?? '?'} cores / ${i.cpu.threads} threads; ${Math.round(i.memory.totalMB / GB)} GB memory; graphics: ${g}; acceleration ${i.acceleration.enabled ? i.acceleration.compositing : 'off'}; encoders ${i.encoders.tested ? (i.encoders.working.join(', ') || 'none on the graphics card') : 'not tested'}; displays ${i.displays.map((d) => `${d.width}×${d.height}${d.hz ? `@${d.hz}` : ''}`).join(', ') || 'none'}`
}

/**
 * The speed check's result as the assessment reads it: slides and the drawn scene decide (the premium live countdowns are
 * optional extras and have their own lighter mode); the video test is reported on its own.
 */
export function speedSummary(run: { at: number; results: { id: string; status: 'good' | 'ok' | 'slow' | 'skipped' }[] } | null): Measured['speed'] {
  if (!run) return null
  const core = run.results.filter((r) => r.id === 'slides' || r.id === 'scene')
  if (!core.length) return null
  const overall = core.some((r) => r.status === 'slow') ? 'slow' : core.some((r) => r.status === 'ok') ? 'ok' : 'good'
  const v = run.results.find((r) => r.id === 'video')?.status
  return { overall, video: v, at: run.at }
}

/** The settings a profile writes: the stream keeps everything else (destinations, keys, sound), and "Automatic" encoder stays. */
export function streamAfter<T extends { width: number; height: number; fps: number; videoKbps: number; encoder: string }>(cur: T, p: ProfileSettings): T {
  const encoder = cur.encoder === 'auto' ? 'auto' : p.stream.encoder
  return { ...cur, width: p.stream.width, height: p.stream.height, fps: p.stream.fps, videoKbps: p.stream.videoKbps, encoder }
}
