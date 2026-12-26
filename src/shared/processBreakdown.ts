/**
 * Round 162: what each of LeurCast's processes costs, by name (operator window, audience screen, stage display, graphics, …), so a
 * Task Manager reading like "LeurCast (16) 1.7 GB" can be split into the windows that make it up.
 */

export type ProcRole = 'operator' | 'audience' | 'stage' | 'output2' | 'extra' | 'stream' | 'web' | 'graphics' | 'main' | 'network' | 'audio' | 'helper' | 'other'

export const ROLE_LABEL: Record<ProcRole, string> = {
  operator: 'Operator window', audience: 'Audience screen', stage: 'Stage display', output2: 'Second screen', extra: 'Extra outputs', stream: 'Stream picture (streaming, recording, OBS)',
  web: 'Web page on a slide', graphics: 'Graphics (draws every window, decodes video)', main: 'LeurCast core (files, phones, timers)',
  network: 'Network service', audio: 'Sound service', helper: 'Helper', other: 'Other'
}

/** Which window a page is, from its address (the app's pages are told apart by the part after #/). */
export function roleOfPage(url: string, type: string): ProcRole {
  // The stream picture is LeurCast's own page on this computer (http://127.0.0.1:…/output), drawn off screen.
  if (/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/output\b/.test(url)) return 'stream'
  const local = /^https?:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url)
  // An outside web page (a web slide) is a web page; the app's own pages (also from localhost under npm run dev) go by their #/ part.
  if (type === 'webview' || (/^https?:/.test(url) && !local)) return 'web'
  const m = /#\/([a-z0-9]+)/i.exec(url)
  const page = m?.[1]?.toLowerCase() ?? ''
  if (page === 'operator') return 'operator'
  if (page === 'audience') return 'audience'
  if (page === 'stage') return 'stage'
  if (page === 'output2' || page === 'second') return 'output2'
  if (page === 'extra') return 'extra'
  if (/stream|capture|program|feed/.test(page)) return 'stream'
  return 'other'
}

/** A process that is not a page, from what Electron calls it. */
export function roleOfProcess(type: string, serviceName?: string): ProcRole {
  if (type === 'Browser') return 'main'
  if (type === 'GPU') return 'graphics'
  if (type === 'Utility') return /network/i.test(serviceName ?? '') ? 'network' : /audio/i.test(serviceName ?? '') ? 'audio' : 'helper'
  return 'helper'
}

export interface ProcReading { pid: number; type: string; serviceName?: string; cumulativeCpuSec: number; memKB: number }
export interface ProcRow { role: ProcRole; label: string; pid: number; cpu: number; memMB: number }
export interface ProcBreakdown { at: number; rows: ProcRow[]; totalCpu: number; totalMemMB: number; jobs: string[]; note?: string }

/**
 * Turns two readings into a table: processor use is the share of the whole computer (as Task Manager shows it) since the last
 * reading; pages that belong to the same window are added together; the biggest come first.
 */
export function breakdown(prev: Map<number, { cum: number; at: number }> | null, now: ProcReading[], pageRole: Map<number, ProcRole>, cores: number, at: number, jobs: string[] = []): ProcBreakdown {
  const byRole = new Map<ProcRole, ProcRow>()
  for (const p of now) {
    const role = pageRole.get(p.pid) ?? (p.type === 'Tab' || p.type === 'Renderer' ? 'other' : roleOfProcess(p.type, p.serviceName))
    const before = prev?.get(p.pid)
    const sec = before && at > before.at ? (at - before.at) / 1000 : 0
    const cpu = sec > 0 ? Math.max(0, (100 * (p.cumulativeCpuSec - before!.cum)) / sec / Math.max(1, cores)) : 0
    const row = byRole.get(role) ?? { role, label: ROLE_LABEL[role], pid: p.pid, cpu: 0, memMB: 0 }
    row.cpu += cpu; row.memMB += p.memKB / 1024
    byRole.set(role, row)
  }
  const rows = [...byRole.values()].map((r) => ({ ...r, cpu: Math.round(r.cpu * 10) / 10, memMB: Math.round(r.memMB) }))
    .sort((a, b) => b.memMB - a.memMB || b.cpu - a.cpu)
  return {
    at, rows, jobs,
    totalCpu: Math.round(rows.reduce((s, r) => s + r.cpu, 0) * 10) / 10,
    totalMemMB: rows.reduce((s, r) => s + r.memMB, 0),
    ...(prev ? {} : { note: 'First reading: processor use shows from the next one (two seconds).' })
  }
}

/** Plain-language reading of the biggest window, for the System page. Null when nothing stands out. */
export function biggestNote(b: ProcBreakdown): string | null {
  const top = b.rows[0]
  if (!top || b.totalMemMB < 1 || top.memMB / b.totalMemMB < 0.3) return null
  const share = Math.round((100 * top.memMB) / b.totalMemMB)
  const tips: Partial<Record<ProcRole, string>> = {
    operator: 'Closing editors and big libraries you are not using (Media, Bible, Song Studio) lets it give memory back.',
    graphics: 'This is the graphics work of all windows together; each open screen and each playing video adds to it.',
    audience: 'It holds the live slide, its background and any playing video at full size.',
    stream: 'It is open only while streaming, recording or feeding OBS/vMix.',
    web: 'A web page on a slide runs like a browser tab; take the slide down when it is not needed.'
  }
  return `${top.label} uses the most memory (${share}% of LeurCast's).${tips[top.role] ? ` ${tips[top.role]}` : ''}`
}
