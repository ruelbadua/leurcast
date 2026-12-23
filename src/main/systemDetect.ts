import { app, screen } from 'electron'
import { cpus, release, totalmem, version as osVersion } from 'os'
import { readFile } from 'fs/promises'
import { gpuEnabled } from './perfMonitor'
import { runProcess } from './runProcess'
import { encoderProbeArgs, hardwareEncoders, type VideoEncoder } from '@shared/stream'
import { gpuVendorName, isIntegrated, parseNvidiaSmi, parseTypeperfLine, parseWindowsCim, splitCsvHeader, systemSummary, type DisplayInfo, type GpuInfo, type GpuSample, type SystemInfo } from '@shared/systemInfo'

/**
 * Round 154: detects what this computer is, once, in the background after LeurCast starts (a few seconds later, one step at a
 * time, so it never competes with the first service). Nothing leaves the computer. Live graphics-card use is read only while
 * Settings › Performance is open (`gpuSample`).
 */

interface Deps { ffmpeg: () => string | null; log: (level: 'info' | 'warn', m: string) => void }
let info: SystemInfo | null = null
let running: Promise<SystemInfo> | null = null
let deps: Deps | null = null

const OS_NAME: Record<string, string> = { win32: 'Windows', darwin: 'macOS', linux: 'Linux' }

/** Windows 11 reports itself as 10.0 with build 22000 or later. */
export function windowsName(rel: string, ver: string): string {
  const build = Number(rel.split('.')[2] ?? 0)
  const base = build >= 22000 ? 'Windows 11' : /^10\./.test(rel) ? 'Windows 10' : 'Windows'
  return /Windows/i.test(ver) ? `${base} (${ver.replace(/^Windows\s*/i, '').trim() || rel})` : base
}

// One PowerShell call: processors, graphics cards with drivers, and the graphics memory from the registry (64-bit, unlike AdapterRAM).
const PS_QUERY = [
  '$ErrorActionPreference="SilentlyContinue";',
  '$c=Get-CimInstance Win32_Processor | Select-Object Name,NumberOfCores,NumberOfLogicalProcessors,MaxClockSpeed;',
  '$g=Get-CimInstance Win32_VideoController | Select-Object Name,AdapterRAM,DriverVersion,@{n="DriverDate";e={if($_.DriverDate){$_.DriverDate.ToString("yyyy-MM-dd")}}},PNPDeviceID;',
  '$v=Get-ItemProperty "HKLM:\\SYSTEM\\ControlSet001\\Control\\Class\\{4d36e968-e325-11ce-bfc1-08002be10318}\\0*" | Select-Object DriverDesc,"HardwareInformation.qwMemorySize","HardwareInformation.MemorySize";',
  '@{cpu=$c;gpu=$g;vram=$v} | ConvertTo-Json -Depth 3 -Compress'
].join('')

async function windowsDetails(): Promise<ReturnType<typeof parseWindowsCim>> {
  if (process.platform !== 'win32') return null
  const r = await runProcess('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', PS_QUERY], 20_000)
  if (r.failedToStart || r.code !== 0) { deps?.log('warn', `System details: PowerShell did not answer (${r.failedToStart ? 'could not start' : `exit ${r.code}`}); the basic details are shown.`); return null }
  return parseWindowsCim(r.stdout.trim())
}

async function linuxCores(): Promise<number | null> {
  if (process.platform !== 'linux') return null
  try {
    const t = await readFile('/proc/cpuinfo', 'utf8')
    const ids = new Set<string>()
    let phys = '0'
    for (const line of t.split('\n')) {
      const [k, v] = line.split(':').map((x) => x?.trim())
      if (k === 'physical id') phys = v
      else if (k === 'core id') ids.add(`${phys}:${v}`)
    }
    return ids.size || null
  } catch { return null }
}

async function electronGpus(): Promise<GpuInfo[]> {
  try {
    const g = await app.getGPUInfo('basic') as { gpuDevice?: { vendorId?: number; deviceId?: number; active?: boolean; deviceString?: string; description?: string; driverVersion?: string }[] }
    return (g.gpuDevice ?? []).map((d) => {
      const name = (d.deviceString || d.description || '').trim() || `Graphics card ${(d.vendorId ?? 0).toString(16)}:${(d.deviceId ?? 0).toString(16)}`
      const vendor = gpuVendorName(name, d.vendorId ?? null)
      return { name, vendor, vramMB: null, driverVersion: d.driverVersion || null, driverDate: null, integrated: isIntegrated(name, vendor), active: d.active === true }
    })
  } catch { return [] }
}

function displays(): DisplayInfo[] {
  try {
    const primary = screen.getPrimaryDisplay().id
    return screen.getAllDisplays().map((d, i) => ({
      label: d.label || `Display ${i + 1}`, width: Math.round(d.size.width * d.scaleFactor), height: Math.round(d.size.height * d.scaleFactor), scale: d.scaleFactor,
      hz: typeof d.displayFrequency === 'number' && d.displayFrequency > 0 ? Math.round(d.displayFrequency) : null, primary: d.id === primary
    }))
  } catch { return [] }
}

/** Each graphics-card encoder this system could have, tested one at a time with the stream's own short test encode. */
async function testEncoders(): Promise<SystemInfo['encoders']> {
  const ff = deps?.ffmpeg() ?? null
  if (!ff) return { tested: false, ffmpeg: false, working: [], failed: [] }
  const plat = process.platform === 'win32' || process.platform === 'darwin' ? process.platform : 'linux'
  const working: VideoEncoder[] = [], failed: VideoEncoder[] = []
  for (const e of hardwareEncoders(plat)) {
    const r = await runProcess(ff, encoderProbeArgs(e), 10_000)
    ;(r.code === 0 ? working : failed).push(e)
  }
  return { tested: true, ffmpeg: true, working, failed }
}

function merge(gpus: GpuInfo[], win: GpuInfo[]): GpuInfo[] {
  if (!win.length) return gpus
  // Windows names every card with its driver and memory; Electron says which one draws LeurCast.
  return win.map((w) => {
    const e = gpus.find((g) => g.name.toLowerCase() === w.name.toLowerCase()) ?? gpus.find((g) => g.vendor === w.vendor)
    return { ...w, active: e?.active ?? false, driverVersion: w.driverVersion ?? e?.driverVersion ?? null }
  })
}

async function collect(): Promise<SystemInfo> {
  const list = cpus()
  const status = app.getGPUFeatureStatus() as unknown as Record<string, string>
  const [eg, win, lcores] = await Promise.all([electronGpus(), windowsDetails(), linuxCores()])
  const encoders = await testEncoders()
  const rel = release(), ver = osVersion()
  const result: SystemInfo = {
    collectedAt: Date.now(),
    os: { name: process.platform === 'win32' ? windowsName(rel, ver) : OS_NAME[process.platform] ?? process.platform, version: rel, arch: process.arch },
    cpu: { model: win?.cpu.model ?? (list[0]?.model ?? 'Unknown processor').replace(/\s+/g, ' ').trim(), threads: list.length || 1, cores: win?.cpu.cores ?? lcores, mhz: win?.cpu.mhz ?? (list[0]?.speed || null) },
    memory: { totalMB: Math.round(totalmem() / 1048576) },
    gpus: merge(eg, win?.gpus ?? []),
    acceleration: { enabled: gpuEnabled(), compositing: status.gpu_compositing ?? 'unknown', rasterization: status.rasterization ?? 'unknown', videoDecode: status.video_decode ?? 'unknown', videoEncode: status.video_encode ?? 'unknown', webgl: status.webgl ?? 'unknown' },
    encoders,
    displays: displays()
  }
  deps?.log('info', systemSummary(result))
  return result
}

/** Gives detection what it needs; with `delayMs` it also runs once by itself that long after start (null: only when asked). */
export function startSystemDetect(d: Deps, delayMs: number | null = 8000): void {
  deps = d
  if (delayMs !== null) setTimeout(() => { void systemInfo() }, delayMs).unref?.()
}

/** The details (detects now when not done yet). `fresh` tests again (after a new graphics driver or a new ffmpeg). */
export function systemInfo(fresh = false): Promise<SystemInfo> {
  if (info && !fresh) return Promise.resolve({ ...info, displays: displays() })
  if (!running) running = collect().then((r) => { info = r; return r }).finally(() => { running = null })
  return running
}

// ---------- Live graphics-card use (only while asked) ----------

let gpuBusy = false
let lastGpu: GpuSample | null = null
let gpuSource: 'windows' | 'nvidia-smi' | 'none' | null = null
let typeperfHeader: string[] | null = null

async function nvidiaSmi(): Promise<GpuSample | null> {
  const r = await runProcess('nvidia-smi', ['--query-gpu=utilization.gpu,memory.used,memory.total', '--format=csv,noheader,nounits'], 4000)
  return r.failedToStart || r.code !== 0 ? null : parseNvidiaSmi(r.stdout)
}

async function windowsCounters(): Promise<GpuSample | null> {
  if (process.platform !== 'win32') return null
  const r = await runProcess('typeperf', ['\\GPU Engine(*engtype_3D)\\Utilization Percentage', '\\GPU Adapter Memory(*)\\Dedicated Usage', '-sc', '1'], 8000)
  if (r.failedToStart || r.code !== 0) return null
  const lines = r.stdout.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.startsWith('"'))
  if (lines.length < 2) return null
  typeperfHeader = splitCsvHeader(lines[0])
  const p = parseTypeperfLine(typeperfHeader, lines[lines.length - 1])
  if (!p) return null
  const total = info?.gpus.find((g) => g.active)?.vramMB ?? info?.gpus.find((g) => g.integrated === false)?.vramMB ?? null
  return { util: p.util, vramUsedMB: p.vramUsedMB, vramTotalMB: total, source: 'windows' }
}

/**
 * The graphics card's use right now, or null when this system does not report it. At most one reading runs at a time; a reading
 * takes about a second (Windows counters) and is asked for every few seconds only while the System page is open.
 */
export async function gpuSample(): Promise<GpuSample | null> {
  if (gpuBusy || gpuSource === 'none') return lastGpu
  gpuBusy = true
  try {
    let s: GpuSample | null = null
    if (gpuSource !== 'windows') s = await nvidiaSmi()
    if (s) gpuSource = 'nvidia-smi'
    else if (gpuSource !== 'nvidia-smi') { s = await windowsCounters(); if (s) gpuSource = 'windows' }
    if (!s && gpuSource === null) gpuSource = 'none'
    lastGpu = s
    return s
  } finally { gpuBusy = false }
}
