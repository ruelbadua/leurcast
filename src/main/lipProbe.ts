/**
 * Round 135: measures the stream's lip sync on what is really sent (see shared/lipProbe.ts). A few seconds of the encoder's output
 * (MPEG-TS) are kept, then decoded by ffmpeg into small grey pictures and 8 kHz sound with their times on the stream's timeline; the
 * video file is decoded the same way around the moment that was playing. Runs at low cost: about 8 s of stream every 20-70 s.
 */
import { spawn, type ChildProcess } from 'node:child_process'
import { constants as osConstants, setPriority } from 'node:os'
import { PROBE_H, PROBE_W, SYNC_RATE, measureLeadSteps, showinfoTimes } from '@shared/lipProbe'
import { runSliced } from '@shared/avSync'

export type ProbeSpawn = (cmd: string, args: string[]) => ChildProcess
const defaultSpawn: ProbeSpawn = (c, a) => spawn(c, a, { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] })

const MAX_BYTES = 8 * 1024 * 1024

/**
 * Round 139: the lowest CPU priority for the check's decoders while the drawing is for the OBS/vMix feed alone (the user's log: each
 * check, 4 decoders at once, was followed within 2 s by a hold-up of the program, and the audience screen stuttered on the same PC
 * with OBS). They then only use what the audience screen, the drawing and the encoders leave. Measured here: decoding the 15 s a
 * check reads of a 1080p video takes 6.7 s of CPU in 2.4 s.
 */
export const lowPriority = (pid: number | undefined, set: (pid: number, p: number) => void = setPriority): boolean => {
  if (!pid) return false
  try { set(pid, osConstants.priority.PRIORITY_LOW); return true } catch { return false }
}

function run(spawnIt: ProbeSpawn, ffmpeg: string, args: string[], input: Buffer | null, timeoutMs = 20_000, low = false): Promise<{ out: Buffer; err: string }> {
  return new Promise((resolve, reject) => {
    let c: ChildProcess
    try { c = spawnIt(ffmpeg, args) } catch (e) { reject(e); return }
    if (low) lowPriority(c.pid)
    const out: Buffer[] = []
    let err = ''
    const t = setTimeout(() => { try { c.kill() } catch { /* gone */ } reject(new Error('ffmpeg took too long')) }, timeoutMs)
    c.stdout?.on('data', (b: Buffer) => out.push(b))
    c.stderr?.on('data', (b: Buffer) => { if (err.length < 4_000_000) err += b.toString('utf8') })
    c.on('error', (e) => { clearTimeout(t); reject(e) })
    c.on('close', () => { clearTimeout(t); resolve({ out: Buffer.concat(out), err }) })
    if (c.stdin) {
      c.stdin.on('error', () => { /* ffmpeg stopped reading */ })
      if (input) c.stdin.end(input); else c.stdin.end()
    }
  })
}

const PIC = ['-fps_mode', 'passthrough', '-vf', `scale=${PROBE_W}:${PROBE_H}:flags=area,format=gray,showinfo`, '-f', 'rawvideo', 'pipe:1']
const SND = ['-af', 'ashowinfo', '-ac', '1', '-ar', String(SYNC_RATE), '-f', 'f32le', 'pipe:1']
const floats = (b: Buffer): Float32Array => { const a = new Float32Array(Math.floor(b.length / 4)); for (let i = 0; i < a.length; i++) a[i] = b.readFloatLE(i * 4); return a }

/** The file's sound from `fromSec` on (it was decoded from the file's start, whose first sample is at `start`). */
function fileSound(all: Float32Array, start: number, fromSec: number): { refSound: Float32Array; refSoundStart: number } {
  const skip = Math.max(0, Math.min(all.length, Math.round((fromSec - start) * SYNC_RATE)))
  return { refSound: all.subarray(skip), refSoundStart: start + skip / SYNC_RATE }
}

export class LipProbe {
  private chunks: Buffer[] = []
  private bytes = 0
  collecting = false
  busy = false
  constructor(private ffmpeg: string, private spawnIt: ProbeSpawn = defaultSpawn) {}

  start(): void { this.chunks = []; this.bytes = 0; this.collecting = true }
  push(chunk: Buffer): void {
    if (!this.collecting || this.bytes + chunk.length > MAX_BYTES) return
    this.chunks.push(chunk); this.bytes += chunk.length
  }
  cancel(): void { this.collecting = false; this.chunks = []; this.bytes = 0 }

  /** Decodes what was kept and the file from `fromSec` to `toSec`; the picture's lead over the sound, or why it could not be told. */
  async measure(file: string, fromSec: number, toSec: number, low = false): Promise<{ lead: number; pictures: number; soundScore: number } | { fail: string }> {
    this.collecting = false
    const ts = Buffer.concat(this.chunks)
    this.chunks = []; this.bytes = 0
    if (ts.length < 50_000) return { fail: 'too little of the stream was kept' }
    this.busy = true
    try {
      const head = ['-hide_banner', '-nostdin', '-nostats', '-loglevel', 'info']
      const tsIn = [...head.filter((a) => a !== '-nostdin'), '-copyts', '-f', 'mpegts', '-i', 'pipe:0']
      const fileIn = [...head, '-copyts', '-ss', fromSec.toFixed(3), '-t', (toSec - fromSec).toFixed(3), '-i', file]
      const [ov, oa, rv, ra] = await Promise.all([
        run(this.spawnIt, this.ffmpeg, [...tsIn, '-map', '0:v:0', ...PIC], ts, undefined, low),
        run(this.spawnIt, this.ffmpeg, [...tsIn, '-map', '0:a:0', ...SND], ts, undefined, low),
        run(this.spawnIt, this.ffmpeg, [...fileIn, '-map', '0:v:0', '-threads', '2', ...PIC], null, undefined, low),
        // The file's sound from its start (8 kHz decodes fast): a seek into AAC sound can be off by a frame or two (42 ms measured).
        run(this.spawnIt, this.ffmpeg, [...head, '-copyts', '-t', toSec.toFixed(3), '-i', file, '-map', '0:a:0', ...SND], null, undefined, low)
      ])
      const outPts = showinfoTimes(ov.err), refPts = showinfoTimes(rv.err)
      const oaT = showinfoTimes(oa.err), raT = showinfoTimes(ra.err)
      if (!outPts.length || !refPts.length || !oaT.length || !raT.length) return { fail: 'ffmpeg gave no timing for the decoded stream or file' }
      // Round 148: in slices of a few ms, so the program feed for OBS and vMix (sent from this same thread) never waits for it.
      return await runSliced(measureLeadSteps({
        outGray: new Uint8Array(ov.out.buffer, ov.out.byteOffset, ov.out.length), outPts,
        refGray: new Uint8Array(rv.out.buffer, rv.out.byteOffset, rv.out.length), refPts,
        outSound: floats(oa.out), outSoundStart: oaT[0], ...fileSound(floats(ra.out), raT[0], fromSec)
      }), 6, () => new Promise((r) => setImmediate(r)))
    } catch (e) {
      return { fail: (e as Error).message }
    } finally { this.busy = false }
  }
}
