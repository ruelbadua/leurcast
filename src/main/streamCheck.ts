import { promises as dns } from 'dns'
import { connect } from 'net'
import { YOUTUBE_CLASSIC, YOUTUBE_SECURE } from '@shared/stream'

export interface ConnectionCheck { label: string; host: string; port: number; dnsMs: number | null; address: string | null; connectMs: number | null; error: string | null }

const hostPort = (url: string): { host: string; port: number } | null => {
  const m = /^(rtmps?|srt):\/\/([^/:?#]+)(?::(\d+))?/i.exec(url)
  if (!m) return null
  const scheme = m[1].toLowerCase()
  return { host: m[2], port: m[3] ? Number(m[3]) : scheme === 'rtmps' ? 443 : 1935 }
}

/** Looks the address up and opens a TCP connection to it (SRT is UDP: only the look-up is checked). */
export async function checkOne(label: string, url: string, timeoutMs = 6000): Promise<ConnectionCheck> {
  const hp = hostPort(url)
  if (!hp) return { label, host: '', port: 0, dnsMs: null, address: null, connectMs: null, error: 'This is not a streaming address.' }
  const out: ConnectionCheck = { label, host: hp.host, port: hp.port, dnsMs: null, address: null, connectMs: null, error: null }
  const t0 = Date.now()
  try { out.address = (await dns.lookup(hp.host)).address; out.dnsMs = Date.now() - t0 }
  catch (e) { out.error = `The name ${hp.host} could not be looked up (${(e as NodeJS.ErrnoException).code ?? (e as Error).message}). Check the internet connection, or the router’s DNS.`; return out }
  if (/^srt:/i.test(url)) return out
  const t1 = Date.now()
  await new Promise<void>((resolve) => {
    const sock = connect({ host: out.address!, port: hp.port })
    const done = (err: string | null) => { if (err) out.error = err; else out.connectMs = Date.now() - t1; sock.destroy(); resolve() }
    sock.setTimeout(timeoutMs, () => done(`No answer on port ${hp.port} within ${timeoutMs / 1000} s: a firewall may block it.`))
    sock.once('connect', () => done(null))
    sock.once('error', (e: NodeJS.ErrnoException) => done(`Port ${hp.port} refused or blocked (${e.code ?? e.message}).`))
  })
  return out
}

/** The stream's own address, and for YouTube both of its addresses, so the better one can be chosen. */
export async function checkStreamConnection(url: string, preset: string): Promise<ConnectionCheck[]> {
  if (preset === 'youtube') return Promise.all([checkOne('YouTube secure (port 443)', YOUTUBE_SECURE), checkOne('YouTube classic (port 1935)', YOUTUBE_CLASSIC)])
  return [await checkOne('Your streaming address', url)]
}
