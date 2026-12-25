import { app } from 'electron'
import { cpus, freemem, totalmem } from 'node:os'
import { breakdown } from '@shared/processBreakdown'
import { UsageClock, ffmpegFromPs, ffmpegFromTasklist, usageLine } from '@shared/serviceReport'
import { readProcesses } from './perfMonitor'
import { runProcess } from './runProcess'
import type { CaptureHandle, HelperUsage } from './streamController'

/**
 * Round 175: LeurCast's memory and processor use in its own log while a stream, the feed or a recording runs: after a minute, then every
 * five minutes. It reads what the system already counts; the only program started for it is the system's own list of ffmpeg programs.
 */
export interface UsageLogDeps {
  running(): string[]
  handles(): Iterable<CaptureHandle>
  log(line: string): void
}

const times = (): { idle: number; total: number } => cpus().reduce((a, c) => ({ idle: a.idle + c.times.idle, total: a.total + c.times.user + c.times.nice + c.times.sys + c.times.idle + c.times.irq }), { idle: 0, total: 0 })

async function ffmpegUse(): Promise<{ count: number; memMB: number } | null> {
  const r = process.platform === 'win32'
    ? await runProcess('tasklist', ['/fi', 'imagename eq ffmpeg.exe', '/fo', 'csv', '/nh'], 8000)
    : await runProcess('ps', ['-axo', 'pid=,ppid=,rss=,comm='], 8000)
  if (r.failedToStart || r.code !== 0) return null
  return process.platform === 'win32' ? ffmpegFromTasklist(r.stdout) : ffmpegFromPs(r.stdout, process.pid)
}

export class UsageLog {
  private clock = new UsageClock()
  private timer: ReturnType<typeof setInterval>
  private prev: Map<number, { cum: number; at: number }> | null = null
  private prevSys: { idle: number; total: number } | null = null
  private prevHelper = new WeakMap<CaptureHandle, { cum: number; at: number }>()
  private busy = false
  constructor(private d: UsageLogDeps) {
    this.timer = setInterval(() => { void this.tick() }, 10_000)
    this.timer.unref?.()
  }
  dispose(): void { clearInterval(this.timer) }

  private async tick(): Promise<void> {
    if (this.busy) return
    const running = this.d.running()
    const now = Date.now()
    const what = this.clock.tick(running.length > 0, now)
    if (!what) return
    this.busy = true
    try {
      const minutes = this.clock.minutes(now)
      const { readings, pageRole } = readProcesses()
      const cores = cpus().length || 1
      const list = breakdown(this.prev, readings, pageRole, cores, now)
      this.prev = new Map(readings.map((r) => [r.pid, { cum: r.cumulativeCpuSec, at: now }]))
      const sys = times(), was = this.prevSys
      this.prevSys = sys
      const drawing: { memMB: number; cpu: number | null }[] = []
      for (const h of this.d.handles()) {
        const u: HelperUsage | null = (await h.usage?.()) ?? null
        if (!u) continue
        const t = Date.now(), p = this.prevHelper.get(h)
        this.prevHelper.set(h, { cum: u.cpuSec, at: t })
        drawing.push({ memMB: u.memMB, cpu: p && t > p.at ? Math.round((1000 * (u.cpuSec - p.cum)) / ((t - p.at) / 1000) / cores) / 10 : null })
      }
      if (what === 'begin') return // the start of the first span the processor use is counted over
      const ffmpeg = await ffmpegUse()
      const total = totalmem() / 1048576
      this.d.log(usageLine({
        running, minutes, app: list, drawing, ffmpeg,
        computer: { cpu: was && sys.total > was.total ? 100 * (1 - (sys.idle - was.idle) / (sys.total - was.total)) : 0, memUsedMB: total - freemem() / 1048576, memTotalMB: total }
      }))
    } catch { /* a reading is never worth a fault during a service */ } finally { this.busy = false }
  }
}

/** This process and its own, for LeurCast to add up (asked over the capture link by the process that draws the stream). */
export function ownUsage(): HelperUsage {
  let kb = 0, cpu = 0
  for (const m of app.getAppMetrics()) {
    const mem = m.memory as { workingSetSize: number; privateBytes?: number }
    kb += process.platform === 'win32' && mem.privateBytes ? mem.privateBytes : mem.workingSetSize
    cpu += m.cpu.cumulativeCPUUsage ?? 0
  }
  return { memMB: Math.round(kb / 1024), cpuSec: Math.round(cpu * 100) / 100 }
}
