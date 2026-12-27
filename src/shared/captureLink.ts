/**
 * Round 90: the stream is drawn in a helper process (LeurCast started again with CAPTURE_FLAG), not in LeurCast's main process.
 * The helper hands each picture straight to the video encoder over a local port, so the 30-plus pictures a second (over 100 MB/s)
 * never pass through the process that also feeds the audience and stage screens their videos. LeurCast and the helper talk over
 * one more local connection, in small messages: a type byte, the length (4 bytes, little-endian) and the content.
 *
 * From the helper: 'H' hello (the one-time token), 'R' ready (the port the encoder reads pictures from, 2 bytes),
 * 'F' pictures drawn so far (4 bytes), 'A' sound (32-bit float stereo samples).
 * From LeurCast: 'U' the page to draw (its address), 'r' draw again now, 'E' the last picture was
 * sent (a recording stops; Round 168).
 * Round 175: 'p' asks for a small picture (answered with 'J', a JPEG, or nothing in it) and 'm' for what the helper uses ('M', JSON).
 * Round 198: 'q' asks for the pictures of the cameras the page has ('Q', JSON: shared/cameraWall.ts).
 */
export const CAPTURE_FLAG = '--leurcast-capture'

export interface CaptureOptions { port: number; token: string; width: number; height: number; fps: number; sound: boolean; /** Round 168: drawn for a recording (its own profile, and only a few pictures waiting, see captureHelper.ts). */ recording?: boolean }

const okSize = (n: unknown, max: number): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 2 && n <= max

/** The helper's command-line value: plain numbers and a token, never the page address (that comes over the connection). */
export function captureArg(o: CaptureOptions): string {
  return `${CAPTURE_FLAG}=${o.port}:${o.token}:${o.width}:${o.height}:${o.fps}:${o.sound ? 1 : 0}${o.recording ? ':r' : ''}`
}

export function parseCaptureArg(argv: readonly string[]): CaptureOptions | null {
  const a = argv.find((x) => x.startsWith(`${CAPTURE_FLAG}=`))
  if (!a) return null
  const m = /^(\d{1,5}):([A-Za-z0-9_-]{16,64}):(\d{1,4}):(\d{1,4}):(\d{1,3}):([01])(:r)?$/.exec(a.slice(CAPTURE_FLAG.length + 1))
  if (!m) return null
  const o = { port: Number(m[1]), token: m[2], width: Number(m[3]), height: Number(m[4]), fps: Number(m[5]), sound: m[6] === '1', ...(m[7] ? { recording: true } : {}) }
  if (o.port < 1 || o.port > 65535 || !okSize(o.width, 7680) || !okSize(o.height, 4320) || o.fps < 1 || o.fps > 120) return null
  return o
}

export const MAX_MESSAGE = 4 * 1024 * 1024

export function message(type: string, body: Uint8Array = new Uint8Array(0)): Buffer {
  const head = Buffer.alloc(5)
  head.write(type, 0, 1, 'latin1')
  head.writeUInt32LE(body.byteLength, 1)
  return Buffer.concat([head, Buffer.from(body.buffer, body.byteOffset, body.byteLength)])
}

/** Splits what arrives on the connection back into messages. Returns false when the other side sent something malformed. */
export class MessageReader {
  private buf: Buffer = Buffer.alloc(0)
  constructor(private onMessage: (type: string, body: Buffer) => void) {}
  push(chunk: Buffer): boolean {
    this.buf = this.buf.length ? Buffer.concat([this.buf, chunk]) : chunk
    while (this.buf.length >= 5) {
      const len = this.buf.readUInt32LE(1)
      if (len > MAX_MESSAGE) return false
      if (this.buf.length < 5 + len) break
      const type = String.fromCharCode(this.buf[0])
      const body = this.buf.subarray(5, 5 + len)
      this.buf = this.buf.subarray(5 + len)
      this.onMessage(type, body)
    }
    return true
  }
}

export const u32 = (n: number): Buffer => { const b = Buffer.alloc(4); b.writeUInt32LE(n >>> 0, 0); return b }
export const u16 = (n: number): Buffer => { const b = Buffer.alloc(2); b.writeUInt16LE(n, 0); return b }

/** Float samples from a message body, copied into a fresh aligned array. */
export function floats(body: Buffer): Float32Array | null {
  if (body.length === 0 || body.length % 4 !== 0 || body.length > 48_000 * 4) return null
  const f = new Float32Array(body.length / 4)
  new Uint8Array(f.buffer).set(body)
  return f
}
