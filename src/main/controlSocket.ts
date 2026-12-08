import { createHash } from 'node:crypto'
import type { Duplex } from 'node:stream'

/**
 * Round 54: the WebSocket side of the Control API (RFC 6455), small enough to read in one sitting, so Stream Deck / Companion
 * buttons can light up the moment something changes instead of asking every second. Only what the API needs: text messages,
 * ping/pong and close; no extensions. Client frames must be masked, messages are limited in size, and a slow reader is let go.
 */

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'
export const MAX_MESSAGE = 16 * 1024
const MAX_BUFFERED = 1024 * 1024

export const OP = { continuation: 0, text: 1, binary: 2, close: 8, ping: 9, pong: 10 } as const

/** The Sec-WebSocket-Accept answer for a client's Sec-WebSocket-Key, or null when the key is not a 16-byte base64 value. */
export function acceptKey(key: string | undefined): string | null {
  if (!key || !/^[A-Za-z0-9+/]{22}==$/.test(key.trim())) return null
  return createHash('sha1').update(key.trim() + GUID).digest('base64')
}

/** One unmasked server frame. */
export function encodeFrame(opcode: number, payload: Buffer | string = Buffer.alloc(0)): Buffer {
  const body = typeof payload === 'string' ? Buffer.from(payload, 'utf8') : payload
  const len = body.length
  const head = len < 126 ? Buffer.alloc(2) : len < 65536 ? Buffer.alloc(4) : Buffer.alloc(10)
  head[0] = 0x80 | opcode
  if (len < 126) head[1] = len
  else if (len < 65536) { head[1] = 126; head.writeUInt16BE(len, 2) }
  else { head[1] = 127; head.writeBigUInt64BE(BigInt(len), 2) }
  return Buffer.concat([head, body])
}

export const closeFrame = (code: number, reason = ''): Buffer => {
  const r = Buffer.from(reason.slice(0, 100), 'utf8')
  const b = Buffer.alloc(2 + r.length)
  b.writeUInt16BE(code, 0); r.copy(b, 2)
  return encodeFrame(OP.close, b)
}

export type WsEvent = { kind: 'text'; text: string } | { kind: 'ping'; data: Buffer } | { kind: 'pong' } | { kind: 'close'; code: number }

/** Thrown for anything a well-behaved client never sends; the connection is closed with `code`. */
export class WsProtocolError extends Error { constructor(public code: number, message: string) { super(message) } }

/** Turns the bytes a client sends into whole messages. */
export class FrameReader {
  private buf: Buffer = Buffer.alloc(0)
  private parts: Buffer[] = []
  private partsLen = 0
  private partsOp = 0

  push(chunk: Buffer): WsEvent[] {
    this.buf = this.buf.length ? Buffer.concat([this.buf, chunk]) : chunk
    const out: WsEvent[] = []
    for (;;) {
      if (this.buf.length < 2) break
      const b0 = this.buf[0], b1 = this.buf[1]
      if (b0 & 0x70) throw new WsProtocolError(1002, 'reserved bits set')
      const fin = (b0 & 0x80) !== 0, op = b0 & 0x0f
      if (!(b1 & 0x80)) throw new WsProtocolError(1002, 'client frames must be masked')
      let len = b1 & 0x7f, off = 2
      if (len === 126) { if (this.buf.length < 4) break; len = this.buf.readUInt16BE(2); off = 4 }
      else if (len === 127) {
        if (this.buf.length < 10) break
        const big = this.buf.readBigUInt64BE(2)
        if (big > BigInt(MAX_MESSAGE)) throw new WsProtocolError(1009, 'message too big')
        len = Number(big); off = 10
      }
      if (len > MAX_MESSAGE) throw new WsProtocolError(1009, 'message too big')
      if (this.buf.length < off + 4 + len) break
      const mask = this.buf.subarray(off, off + 4)
      const data = Buffer.from(this.buf.subarray(off + 4, off + 4 + len))
      for (let i = 0; i < data.length; i++) data[i] ^= mask[i & 3]
      this.buf = this.buf.subarray(off + 4 + len)

      if (op >= 8) {
        if (!fin || len > 125) throw new WsProtocolError(1002, 'bad control frame')
        if (op === OP.close) { out.push({ kind: 'close', code: data.length >= 2 ? data.readUInt16BE(0) : 1005 }); continue }
        if (op === OP.ping) { out.push({ kind: 'ping', data }); continue }
        if (op === OP.pong) { out.push({ kind: 'pong' }); continue }
        throw new WsProtocolError(1002, 'unknown control frame')
      }
      if (op === OP.binary) throw new WsProtocolError(1003, 'only text messages')
      if (op === OP.text) { if (this.parts.length) throw new WsProtocolError(1002, 'new message inside a fragmented one'); this.partsOp = op }
      else if (op === OP.continuation) { if (!this.parts.length && !this.partsOp) throw new WsProtocolError(1002, 'continuation without a start') }
      else throw new WsProtocolError(1002, 'unknown opcode')
      this.parts.push(data); this.partsLen += data.length
      if (this.partsLen > MAX_MESSAGE) throw new WsProtocolError(1009, 'message too big')
      if (fin) {
        const whole = Buffer.concat(this.parts)
        this.parts = []; this.partsLen = 0; this.partsOp = 0
        const text = new TextDecoder('utf-8', { fatal: true })
        try { out.push({ kind: 'text', text: text.decode(whole) }) } catch { throw new WsProtocolError(1007, 'not UTF-8') }
      }
    }
    if (this.buf.length > MAX_MESSAGE + 14) throw new WsProtocolError(1009, 'message too big')
    return out
  }
}

/** A connected client: sends text, answers pings, notices silence and slow readers. */
export class ControlSocket {
  private reader = new FrameReader()
  private closed = false
  lastSeen = Date.now()
  /** What it was last sent as status, so an unchanged status is not sent again. */
  lastStatus = ''

  constructor(private socket: Duplex, private onMessage: (text: string) => void, private onClose: () => void) {
    socket.on('data', (c: Buffer) => this.data(c))
    socket.on('close', () => this.finish())
    socket.on('error', () => this.finish())
  }

  get open(): boolean { return !this.closed }

  send(text: string): void {
    if (this.closed) return
    // A device that stopped reading would make the computer keep everything it was sent: let it go instead.
    if (this.socket.writableLength > MAX_BUFFERED) { this.terminate(); return }
    this.socket.write(encodeFrame(OP.text, text))
  }

  ping(): void { if (!this.closed) this.socket.write(encodeFrame(OP.ping)) }

  close(code = 1000, reason = ''): void {
    if (this.closed) return
    try { this.socket.end(closeFrame(code, reason)) } catch { /* already gone */ }
    this.finish()
  }

  terminate(): void { this.socket.destroy(); this.finish() }

  private data(chunk: Buffer): void {
    this.lastSeen = Date.now()
    let events: WsEvent[]
    try { events = this.reader.push(chunk) } catch (e) { this.close(e instanceof WsProtocolError ? e.code : 1002, e instanceof Error ? e.message : ''); return }
    for (const ev of events) {
      if (this.closed) return
      if (ev.kind === 'text') this.onMessage(ev.text)
      else if (ev.kind === 'ping') this.socket.write(encodeFrame(OP.pong, ev.data))
      else if (ev.kind === 'close') this.close(1000)
    }
  }

  private finish(): void {
    if (this.closed) return
    this.closed = true
    this.onClose()
  }
}
