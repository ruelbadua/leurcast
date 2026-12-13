// A slow upload, for real: ffmpeg streams RTMP through a proxy that carries only 1 Mbit/s, while the stream is set to 3 Mbit/s.
// Skipped automatically without ffmpeg.
import { describe, expect, it } from 'vitest'
import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { StreamController, type ChildLike } from '../src/main/streamController'
import { DEFAULT_STREAM } from '../src/shared/stream'

const HAS = spawnSync('ffmpeg', ['-version']).status === 0
const dir = mkdtempSync(join(tmpdir(), 'cuedeck-slow-'))
const W = 320, H = 180, FPS = 10
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const frameAt = (i: number): Uint8Array => {
  const f = new Uint8Array(W * H * 4)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = (y * W + x) * 4; f[o] = (x * 3 + i * 9) & 255; f[o + 1] = (y * 5 + i * 3) & 255; f[o + 2] = (x ^ y ^ i) & 255; f[o + 3] = 255 }
  return f
}

/** A link that carries `bytesPerSec` towards the server (the upload), with small buffers like a real one (tests/tools/throttle.py). */
async function throttle(listen: number, target: number, bytesPerSec: number): Promise<{ close: () => void }> {
  const p = spawn('python3', [join(__dirname, 'tools', 'throttle.py'), String(listen), String(target), String(bytesPerSec)], { stdio: ['ignore', 'pipe', 'inherit'] })
  await new Promise<void>((r) => { p.stdout!.once('data', () => r()); setTimeout(r, 3000) })
  return { close: () => p.kill('SIGKILL') }
}

type Run = { states: string[]; warnings: string[]; spawned: string[]; maxDropped: number; liveSec: number; stateBeforeStop: string }

/** Streams at 3 Mbit/s through a 1 Mbit/s proxy for `ms` (or until `until`), with a 440 Hz tone as LeurCast's own sound. */
async function slowStream(port: number, proxyPort: number, dynamicBitrate: boolean, ms: number, until?: (r: Run) => boolean): Promise<Run> {
  const proxy = await throttle(proxyPort, port, 125_000)
  const r: Run = { states: [], warnings: [], spawned: [], maxDropped: 0, liveSec: 0, stateBeforeStop: '' }
  let liveAt = 0
  let tone: ReturnType<typeof setInterval> | null = null
  const sc = new StreamController({
    settings: () => ({ ...DEFAULT_STREAM, width: W, height: H, fps: FPS, videoKbps: 3000, audioKbps: 96, dynamicBitrate, url: `rtmp://127.0.0.1:${proxyPort}/live` }), key: () => 'K', platform: 'linux', findFfmpeg: () => 'ffmpeg',
    appAudio: true,
    spawn: (c, a) => { r.spawned.push(a.includes('pipe:1') ? 'encoder' : 'sender'); return spawn(c, a, { stdio: ['pipe', 'pipe', 'pipe'] }) as unknown as ChildLike },
    startCapture: (_w, _h, _f, onFrame, onAudio) => {
      let i = 0; const t = setInterval(() => onFrame(frameAt(i++)), 100)
      let ph = 0
      tone = setInterval(() => { const n = 2048, b = new Float32Array(n * 2); for (let k = 0; k < n; k++) { const v = 0.5 * Math.sin(ph); ph += (2 * Math.PI * 440) / 48000; b[2 * k] = v; b[2 * k + 1] = v } onAudio?.(b) }, (2048 / 48000) * 1000)
      return { stop: () => { clearInterval(t); if (tone) clearInterval(tone) }, refresh: () => {} }
    },
    emit: (s) => { if (s.state === 'live' && !liveAt) liveAt = Date.now(); if (r.states.at(-1) !== s.state) r.states.push(s.state); if (s.warning && !r.warnings.includes(s.warning)) r.warnings.push(s.warning); r.maxDropped = Math.max(r.maxDropped, s.dropped) }
  })
  sc.start()
  const end = Date.now() + ms
  while (Date.now() < end && !(until && until(r))) await sleep(500)
  if (until) { await sleep(8000); for (let i = 0; i < 40 && sc.get().state !== 'live'; i++) await sleep(500) }
  r.stateBeforeStop = sc.get().state
  r.liveSec = (Date.now() - liveAt) / 1000
  sc.stop()
  for (let i = 0; i < 100 && sc.get().state !== 'idle'; i++) await sleep(100)
  await sleep(4000) // let the slow link drain
  proxy.close()
  return r
}
const listen = (port: number, file: string): ChildProcess => spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-listen', '1', '-i', `rtmp://127.0.0.1:${port}/live/K`, '-c', 'copy', '-f', 'flv', file], { stdio: 'ignore' })

describe.skipIf(!HAS)('a slow upload, like OBS handles it', () => {
  it('as OBS by default: one connection throughout, video frames skipped, the sound (LeurCast’s own included) intact', async () => {
    const port = 21000 + Math.floor(Math.random() * 400), proxyPort = port + 500
    const out = join(dir, 'slow.flv')
    const listener = listen(port, out)
    await sleep(1200)
    const r = await slowStream(port, proxyPort, false, 25_000)
    await new Promise<void>((res) => { listener.on('exit', () => res()); setTimeout(() => { listener.kill(); res() }, 15000) })
    console.log(r)
    expect(r.stateBeforeStop).toBe('live')
    expect(r.states).not.toContain('reconnecting') // a slow upload never hangs up
    expect(r.spawned).toEqual(['encoder', 'sender']) // nothing restarted
    expect(r.maxDropped).toBeGreaterThan(0)
    const vol = spawnSync('ffmpeg', ['-hide_banner', '-i', out, '-vn', '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' }).stderr
    const mean = Number(/mean_volume: (-?[\d.]+) dB/.exec(vol)?.[1])
    expect(mean).toBeGreaterThan(-20) // the tone, not silence (-91 dB)
    const a = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'a', '-show_entries', 'packet=pts_time', '-of', 'csv=p=0', out], { encoding: 'utf8' }).stdout.trim().split('\n').map(Number)
    expect(Math.max(...a.slice(1).map((x, i) => x - a[i]))).toBeLessThan(0.1) // not one gap in the sound
    console.log({ liveSec: r.liveSec, received: a.at(-1)! - a[0] })
    // What was on air arrived, give or take the few seconds still on the way when it stopped (before round 36: 9.5 s of 28 s).
    expect(a.at(-1)! - a[0]).toBeGreaterThan(r.liveSec - 8)
  }, 90_000)

  it('with dynamic bitrate on: steps below what the link carries and starts clean connections for each new bitrate', async () => {
    const port = 22000 + Math.floor(Math.random() * 400), proxyPort = port + 500
    let n = 0; let stop = false; let current: ChildProcess | null = null
    const loop = () => { if (stop) return; current = listen(port, join(dir, `dyn${n++}.flv`)); current.on('exit', loop) }
    loop()
    await sleep(1200)
    const r = await slowStream(port, proxyPort, true, 45_000, (x) => x.warnings.some((w) => /lowered the quality/.test(w)))
    stop = true; (current as ChildProcess | null)?.kill()
    console.log(r)
    const steps = [...r.warnings.join(' ').matchAll(/lowered the quality to (\d+) kbps/g)].map((m) => Number(m[1]))
    expect(Math.min(...steps)).toBeLessThanOrEqual(2100)
    // (This test's server takes a moment to listen again after each connection, so a new connection can be refused once and
    // retried a second later; YouTube's servers are always listening.)
    expect(r.stateBeforeStop).toBe('live')
    const changes = new Set(steps).size
    expect(r.spawned.filter((x) => x === 'encoder').length).toBe(1 + changes)
    const senders = r.spawned.filter((x) => x === 'sender').length
    expect(senders).toBeGreaterThanOrEqual(1 + changes) // one fresh connection per new bitrate…
    expect(senders).toBeLessThanOrEqual(1 + changes * 3) // …plus at most a retry or two while this test's server listens again
  }, 120_000)
})
