import type { ProcBreakdown } from './processBreakdown'

/**
 * Round 175: what a church computer test needs, in one file: the system report, the settings that matter for a stream (no keys,
 * no addresses), and the log of the last day, which now has LeurCast's memory and processor use in it.
 */

export interface UsageReading {
  /** What runs: 'stream', 'feed for OBS and vMix', 'recording'. */
  running: string[]
  minutes: number
  app: ProcBreakdown
  /** The processes that draw the stream or a recording: each its own LeurCast, not in `app`. */
  drawing: { memMB: number; cpu: number | null }[]
  ffmpeg: { count: number; memMB: number } | null
  computer: { cpu: number; memUsedMB: number; memTotalMB: number }
}

const gb = (mb: number): string => (mb / 1024).toFixed(1)

/** One line for the log. The total is everything LeurCast runs, as Task Manager would add it up. */
export function usageLine(u: UsageReading): string {
  const total = u.app.totalMemMB + u.drawing.reduce((s, d) => s + d.memMB, 0) + (u.ffmpeg?.memMB ?? 0)
  const parts = u.app.rows.filter((r) => r.memMB >= 20 || r.cpu >= 1).map((r) => `${r.label.replace(/ \(.*\)$/, '')} ${r.memMB} MB ${r.cpu}%`)
  for (const d of u.drawing) parts.push(`drawing process ${d.memMB} MB${d.cpu === null ? '' : ` ${d.cpu}%`}`)
  if (u.ffmpeg) parts.push(`ffmpeg ${u.ffmpeg.memMB} MB (${u.ffmpeg.count})`)
  return `Memory and processor after ${u.minutes} min (${u.running.join(', ')}): ${total} MB in all. ${parts.join(', ')}. Whole computer: processor ${Math.round(u.computer.cpu)}%, memory ${gb(u.computer.memUsedMB)} of ${gb(u.computer.memTotalMB)} GB`
}

/** The first reading after a minute, then one every five minutes. */
export const USAGE_FIRST_MS = 60_000
export const USAGE_EVERY_MS = 300_000

/** Says when a reading is due while something runs. */
export class UsageClock {
  private since: number | null = null
  private last = 0
  /** 'begin' when something started, 'read' when a reading is due, or null. */
  tick(running: boolean, now: number): 'begin' | 'read' | null {
    if (!running) { this.since = null; return null }
    if (this.since === null) { this.since = now; this.last = 0; return 'begin' }
    if (now - this.since < USAGE_FIRST_MS || (this.last && now - this.last < USAGE_EVERY_MS)) return null
    this.last = now
    return 'read'
  }
  minutes(now: number): number { return this.since === null ? 0 : Math.round((now - this.since) / 60_000) }
}

/** `ps -axo pid=,ppid=,rss=,comm=`: the ffmpeg programs this LeurCast started. */
export function ffmpegFromPs(text: string, parent: number): { count: number; memMB: number } {
  let count = 0, kb = 0
  for (const l of text.split('\n')) {
    const m = /^\s*\d+\s+(\d+)\s+(\d+)\s+(.+)$/.exec(l)
    if (m && Number(m[1]) === parent && /(^|\/)ffmpeg[^/]*$/.test(m[3].trim())) { count++; kb += Number(m[2]) }
  }
  return { count, memMB: Math.round(kb / 1024) }
}

/** `tasklist /fi "imagename eq ffmpeg.exe" /fo csv /nh`: the last column is the memory in K, with the language's own separators. */
export function ffmpegFromTasklist(text: string): { count: number; memMB: number } {
  let count = 0, kb = 0
  for (const l of text.split(/\r?\n/)) {
    if (!/^"ffmpeg/i.test(l)) continue
    const last = l.split('","').pop() ?? ''
    count++; kb += Number(last.replace(/\D/g, '')) || 0
  }
  return { count, memMB: Math.round(kb / 1024) }
}

const forRegExp = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * Takes out what must not leave the computer: keys and passwords in addresses, stream addresses' paths, and the home folder's name.
 * Round 176: also this computer's own saved keys, passwords and PIN by their value (`secrets`), wherever they stand.
 */
export function redactReport(text: string, home = '', secrets: string[] = []): string {
  let t = text
  for (const s of new Set(secrets.map((x) => x.trim()))) if (s.length >= 4) t = t.replace(new RegExp(`(?<![A-Za-z0-9])${forRegExp(s)}(?![A-Za-z0-9])`, 'g'), '…')
  t = t
    .replace(/\b(rtmps?\\*:\/\/)(?:[^\s/@"']*@)?([^\s/"']+)\/[^\s"'|]*/gi, '$1$2/…')
    .replace(/\b(srt\\*:\/\/[^\s?"'|]+)\?[^\s"'|]*/gi, '$1?…')
    .replace(/\b([a-z][a-z0-9+.-]*\\*:\/\/)[^\s/@"'|]+@/gi, '$1…@')
    .replace(/([?&](?:key|t|token|code|pin|passphrase|password|streamid|secret|cid|access_token|api_key|auth|sig|signature)=)[^&\s"'|]+/gi, '$1…')
    .replace(/("?\b(?:stream ?key|passphrase|password|access_?token|api_?key|secret)"?\s*[:=]\s*"?)[^\s"',;|}…]{4,}/gi, '$1…')
    .replace(/\b(Bearer\s+)[A-Za-z0-9._~+/=-]{8,}/g, '$1…')
  if (home.length > 3) for (const h of new Set([home, home.replace(/\\/g, '/'), home.replace(/\\/g, '\\\\')])) t = t.replace(new RegExp(forRegExp(h), 'gi'), '~')
  return t
}

export const REPORT_LOG_MS = 24 * 3600_000
export const REPORT_LOG_CHARS = 4_000_000

/** The log's lines of the last day (lines without a time belong to the line before), at most the newest 4 million characters. */
export function recentLog(text: string, now: number, span = REPORT_LOG_MS, most = REPORT_LOG_CHARS): string {
  const lines = text.split(/\r?\n/)
  let from = lines.length
  for (let i = lines.length - 1; i >= 0; i--) {
    const at = Date.parse(lines[i].slice(0, 24))
    if (Number.isNaN(at)) continue
    if (now - at > span) break
    from = i
  }
  const out = lines.slice(from).join('\n').trim()
  if (out.length <= most) return out
  const cut = out.slice(-most)
  return `(older lines left out)\n${cut.slice(cut.indexOf('\n') + 1)}`
}

export function reportText(p: { diagnostics: string; settings: string[]; log: string; home?: string; secrets?: string[] }): string {
  return redactReport([p.diagnostics, '', 'Settings for the stream, the recording and the cameras:', ...p.settings.map((s) => `  ${s}`), '', '===== Log of the last 24 hours =====', p.log || '(empty)', ''].join('\n'), p.home, p.secrets)
}

export const reportFileName = (d: Date): string => {
  const p = (n: number): string => String(n).padStart(2, '0')
  return `LeurCast report ${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}${p(d.getMinutes())}.txt`
}
