import { app } from 'electron'
import { spawn, type ChildProcess } from 'node:child_process'
import { createServer, type Server, type Socket } from 'node:net'
import { randomBytes } from 'node:crypto'
import { MessageReader, captureArg, floats, message } from '@shared/captureLink'
import { parsePictureReport } from '@shared/avSync'
import type { CaptureHandle, DirectCaptureEvents } from './streamController'

/**
 * Round 90: starts the helper process that draws the stream (see shared/captureLink.ts and captureHelper.ts) and listens to it.
 * `url` is the output page (with its key); it is sent over the local connection, never put on the command line.
 */
export function startCaptureProcess(url: string, width: number, height: number, fps: number, sound: boolean, ev: DirectCaptureEvents, log?: (m: string) => void, recording = false): CaptureHandle {
  const what = recording ? 'Recording' : 'Stream'
  const token = randomBytes(18).toString('base64url')
  let child: ChildProcess | null = null
  let ctl: Socket | null = null
  let stopped = false
  let gone = false
  // Round 175: questions to the process ('p' a small picture, 'm' what it uses); no answer in 2 s, or a process that ended, is null.
  const waiting = new Map<string, { p: Promise<Buffer | null>; done: (b: Buffer | null) => void }>()
  const ask = (type: 'p' | 'm' | 'q'): Promise<Buffer | null> => {
    const w = waiting.get(type)
    if (w) return w.p
    if (!ctl || ctl.destroyed || stopped) return Promise.resolve(null)
    let done: (b: Buffer | null) => void = () => undefined
    const p = new Promise<Buffer | null>((ok) => { const t = setTimeout(() => done(null), 2000); done = (b) => { clearTimeout(t); waiting.delete(type); ok(b) } })
    waiting.set(type, { p, done: (b) => done(b) })
    ctl.write(message(type))
    return p
  }
  const end = (why: string): void => {
    if (gone) return
    gone = true
    if (!stopped) ev.gone(why)
    stop()
  }
  const server: Server = createServer((s) => {
    if (ctl || stopped) { s.destroy(); return }
    let trusted = false
    const reader = new MessageReader((type, body) => {
      if (!trusted) {
        if (type === 'H' && body.toString('latin1') === token) { trusted = true; ctl = s; server.close(); s.write(message('U', Buffer.from(url, 'utf8'))) }
        else s.destroy()
        return
      }
      if (type === 'R' && body.length === 2) ev.ready(`tcp://127.0.0.1:${body.readUInt16LE(0)}`)
      else if (type === 'F' && body.length === 8) ev.frames(body.readUInt32LE(0), body.readUInt32LE(4))
      else if (type === 'J') waiting.get('p')?.done(body.length > 0 ? Buffer.from(body) : null)
      else if (type === 'Q') waiting.get('q')?.done(Buffer.from(body))
      else if (type === 'M' && body.length < 1000) waiting.get('m')?.done(Buffer.from(body))
      else if (type === 'P' && body.length === 8) ev.pictureOffset?.(body.readDoubleLE(0))
      else if (type === 'A' && ev.audio) { const f = floats(body); if (f) ev.audio(f) }
      // Round 123: notes from the stream page (its camera opened or why not; which sound tap it uses), word for word.
      // Round 131: the page's lip-sync reports (which moment of the video its picture showed when) go to the stream, not the log.
      else if (type === 'C' && body.length <= 1200 && body.toString('utf8').startsWith('LCSYNC ')) { const r = parsePictureReport(body.toString('utf8')); if (r) ev.picture?.(r) }
      // Round 167: which moving pictures the page plays as video or draws (for the System page), whole.
      else if (type === 'C' && body.length <= 1200 && body.toString('utf8').startsWith('LCLOOP ')) log?.(body.toString('utf8'))
      else if (type === 'C' && body.length <= 1200) log?.(body.toString('utf8').replace(/[\u0000-\u001f]/g, ' ').slice(0, 400))
      else if (type === 'S' && body.length < 1000) {
        // Round 92: the drawing process's figures for the last 5 s (pictures painted, frames sent, repeats, waits for the encoder).
        try { const st = JSON.parse(body.toString('utf8')) as Record<string, number>; log?.(`${what} drawing, last 5 s: ${Object.entries(st).map(([k, v]) => `${k} ${Number(v)}`).join(', ')}`); ev.pace?.(Number(st.maxLateMs) || 0, Number(st.lost) || 0) } catch { /* not ours */ }
      }
    })
    s.setNoDelay(true)
    s.on('data', (chunk) => { if (!reader.push(chunk)) s.destroy() })
    s.on('error', () => { /* reported by close */ })
    s.on('close', () => { if (ctl === s) end('the stream drawing process closed its connection') })
  })
  server.on('error', (e) => end(`no local port for the stream drawing process (${e.message})`))
  server.listen(0, '127.0.0.1', () => {
    if (stopped) return
    const port = (server.address() as { port: number }).port
    // A packaged LeurCast is started again as it is; `electron .` (development, tests) needs the app folder first.
    const args = [...(app.isPackaged ? [] : [app.getAppPath()]), captureArg({ port, token, width, height, fps, sound, recording })]
    // Switches LeurCast itself was started with apply to the drawing process too (development and tests).
    for (const sw of ['--no-sandbox', '--ignore-certificate-errors', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream']) for (const a of process.argv) if (a === sw || a.startsWith(`${sw}=`)) args.push(a) // Round 141: with its value (tests: several fake cameras)
    try {
      const env = { ...process.env }
      delete env.ELECTRON_RUN_AS_NODE
      child = spawn(process.execPath, args, { stdio: 'ignore', windowsHide: true, env })
    } catch (e) { end(`the stream drawing process could not be started (${(e as Error).message})`); return }
    child.on('error', (e) => end(`the stream drawing process could not be started (${e.message})`))
    child.on('exit', (code, signal) => end(`the stream drawing process ended (${signal ?? `code ${code}`})`))
    log?.(`${what} drawing process started (${width}x${height} @ ${fps} fps)`)
  })
  function stop(): void {
    if (stopped) return
    stopped = true
    for (const w of [...waiting.values()]) w.done(null)
    server.close()
    ctl?.destroy(); ctl = null
    if (child && child.exitCode === null && !child.killed) child.kill()
    child = null
  }
  return {
    stop,
    picture: () => ask('p'),
    cameras: () => ask('q').then((b) => b?.toString('utf8') ?? ''),
    usage: async () => {
      const b = await ask('m')
      try { const u = b && (JSON.parse(b.toString('utf8')) as { memMB?: unknown; cpuSec?: unknown }); return u && typeof u.memMB === 'number' && typeof u.cpuSec === 'number' ? { memMB: u.memMB, cpuSec: u.cpuSec } : null } catch { return null }
    },
    end: () => { if (ctl && !ctl.destroyed) ctl.write(message('E')) },
    refresh: () => { if (ctl && !ctl.destroyed) ctl.write(message('r')) },
    web: (c) => { if (ctl && !ctl.destroyed) ctl.write(message('W', Buffer.from(JSON.stringify(c), 'utf8'))) },
    videoClock: (c) => { if (ctl && !ctl.destroyed) ctl.write(message('K', Buffer.from(JSON.stringify(c), 'utf8'))) },
    timeline: (originMs: number) => {
      if (!ctl || ctl.destroyed) return
      const b = Buffer.alloc(8); b.writeDoubleLE(originMs, 0)
      ctl.write(message('T', b))
    }
  }
}
