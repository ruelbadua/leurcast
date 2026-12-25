import { app, webContents } from 'electron'
import { cpus, freemem, totalmem } from 'os'
import { readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import { gpuVendorOf, type Hardware, type PerfSample } from '@shared/performance'
import { breakdown, roleOfPage, type ProcBreakdown, type ProcReading, type ProcRole } from '@shared/processBreakdown'

/**
 * Measures the computer for the performance engine: what it has, and what the app and the whole system use right now.
 * Nothing leaves the computer.
 */

// Whether to use the graphics card is read before the app starts (Electron needs that), so it lives in its own small file.
const gpuFile = (): string => join(app.getPath('userData'), 'gpu.json')
export function gpuEnabled(): boolean {
  try { return (JSON.parse(readFileSync(gpuFile(), 'utf8')) as { useGpu?: unknown }).useGpu !== false } catch { return true }
}
export function setGpuEnabled(on: boolean): void { writeFileSync(gpuFile(), JSON.stringify({ useGpu: on })) }
/** Call before the app is ready. */
export function applyGpuChoice(): void { if (!gpuEnabled()) app.disableHardwareAcceleration() }

export async function hardware(): Promise<Hardware> {
  const list = cpus()
  let gpuName = '', vendorId: number | null = null
  try {
    const info = await app.getGPUInfo('basic') as { gpuDevice?: { vendorId?: number; deviceId?: number; active?: boolean; deviceString?: string; description?: string }[] }
    const dev = info.gpuDevice?.find((d) => d.active) ?? info.gpuDevice?.[0]
    gpuName = dev?.deviceString ?? dev?.description ?? ''
    vendorId = typeof dev?.vendorId === 'number' ? dev.vendorId : null
  } catch { /* unknown */ }
  const status = app.getGPUFeatureStatus() as unknown as Record<string, string>
  const accelerated = gpuEnabled() && /^enabled/.test(status.gpu_compositing ?? '') && !/software/.test(status.video_decode ?? '')
  return {
    platform: process.platform, cpuModel: (list[0]?.model ?? 'Unknown processor').replace(/\s+/g, ' ').trim(), cores: list.length || 1,
    totalMemMB: Math.round(totalmem() / 1048576), gpuName, gpuVendor: gpuVendorOf(vendorId, gpuName), gpuAccelerated: accelerated, gpuEnabled: gpuEnabled(),
    devMode: !app.isPackaged && !!process.env['ELECTRON_RENDERER_URL']
  }
}

let lastTimes: { idle: number; total: number } | null = null
const times = (): { idle: number; total: number } => cpus().reduce((a, c) => {
  const t = c.times
  return { idle: a.idle + t.idle, total: a.total + t.user + t.nice + t.sys + t.idle + t.irq }
}, { idle: 0, total: 0 })

/** One measurement. The processor use is since the last measurement (the first one reads 0). */
export function sample(): PerfSample {
  const now = times()
  const systemCpu = lastTimes && now.total > lastTimes.total ? 100 * (1 - (now.idle - lastTimes.idle) / (now.total - lastTimes.total)) : 0
  lastTimes = now
  const metrics = app.getAppMetrics()
  // Electron already gives the share of the whole computer (Round 168: it was divided by the number of cores once more, so a church
  // PC read "LeurCast 2%" next to a table saying 22.7%).
  const appCpu = metrics.reduce((a, m) => a + (m.cpu?.percentCPUUsage ?? 0), 0)
  const appMemMB = metrics.reduce((a, m) => a + (m.memory?.workingSetSize ?? 0), 0) / 1024
  const total = totalmem() / 1048576
  return {
    at: Date.now(), systemCpu: Math.max(0, Math.min(100, Math.round(systemCpu * 10) / 10)), appCpu: Math.max(0, Math.min(100, Math.round(appCpu * 10) / 10)),
    memUsedMB: Math.round(total - freemem() / 1048576), memTotalMB: Math.round(total), appMemMB: Math.round(appMemMB), processes: metrics.length
  }
}

// ---------- Round 162: what each window costs ----------

let lastProcs: Map<number, { cum: number; at: number }> | null = null
/**
 * Every LeurCast process with its window's name: processor use since the last call (share of the whole computer, like Task
 * Manager) and memory (on Windows the private memory Task Manager shows; elsewhere the resident memory). `jobs` names the
 * separate ffmpeg programs running now (streaming, recording, preview copies), which Task Manager lists apart.
 */
export function processBreakdown(jobs: string[] = []): ProcBreakdown {
  const at = Date.now()
  const { readings, pageRole } = readProcesses()
  const out = breakdown(lastProcs, readings, pageRole, cpus().length || 1, at, jobs)
  lastProcs = new Map(readings.map((r) => [r.pid, { cum: r.cumulativeCpuSec, at }]))
  return out
}

/** Round 175: the processes as they are now, also for the readings in the log (which count from their own last reading). */
export function readProcesses(): { readings: ProcReading[]; pageRole: Map<number, ProcRole> } {
  const metrics = app.getAppMetrics()
  const pageRole = new Map<number, ProcRole>()
  for (const wc of webContents.getAllWebContents()) {
    try {
      const pid = wc.getOSProcessId()
      const role = roleOfPage(wc.getURL(), wc.getType())
      // Two pages can share a process; a named window wins over 'other'.
      if (!pageRole.has(pid) || pageRole.get(pid) === 'other') pageRole.set(pid, role)
    } catch { /* gone */ }
  }
  const readings: ProcReading[] = metrics.map((m) => {
    const mem = m.memory as { workingSetSize: number; privateBytes?: number }
    return { pid: m.pid, type: m.type, serviceName: m.serviceName, cumulativeCpuSec: m.cpu.cumulativeCPUUsage ?? 0, memKB: process.platform === 'win32' && mem.privateBytes ? mem.privateBytes : mem.workingSetSize }
  })
  return { readings, pageRole }
}
