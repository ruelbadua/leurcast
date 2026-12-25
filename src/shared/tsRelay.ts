/**
 * Hands one encoded MPEG-TS stream to several senders, the way OBS keeps one encoder and reconnects only the output.
 * A sender that (re)joins is started cleanly: it first gets the latest PAT and PMT (the stream's table of contents), then
 * everything from the next video keyframe on, so the service receives a picture it can decode at once. The encoder never
 * waits for a sender: what a sender cannot take is its own problem (see the controller's backlog limit).
 */
export const TS_PACKET = 188

/**
 * `congested`: the sender is too far behind (its connection cannot keep up). Like OBS, the relay then skips video until the
 * sender has caught up and the next keyframe comes, while the sound keeps flowing, instead of the connection being dropped.
 * `dropped`: told how many video frames were skipped.
 */
export interface RelaySink { write(chunk: Uint8Array): void; congested?(): boolean; dropped?(frames: number): void }

interface Slot { fresh?: (ptsSec: number) => boolean; held?: number; sink: RelaySink; waiting: boolean; waitedPackets: number; since: number; videoOn: boolean; firstPts: number; lastPts: number }

/** How many packets a joining sender waits for a keyframe before it is started anyway (about 6 s at 6 Mbit/s). */
const MAX_WAIT_PACKETS = 25_000
/**
 * ...and how long, whatever the bitrate (round 43). Keyframes come every 2 s, so this only matters when none is recognised. Before,
 * only the packet count limited the wait: at 1.5 Mbit/s that was over 20 s, longer than a sender's stall limit, so a sender that
 * never saw a recognised keyframe got nothing, was declared stalled and reconnected again and again.
 */
export const MAX_WAIT_MS = 3000
/** Round 138: the most the relay keeps since the last keyframe (keepGop). */
const GOP_MAX = 16 * 1024 * 1024

/**
 * Round 173: whether a program that starts reading may begin at a keyframe. When the feed starts, ffmpeg opens the microphone and the
 * encoder for one to three seconds after its first picture is due; it then gets that time's pictures in one go. OBS began with those: old
 * pictures, a jump and a still, and it kept playing that much later than needed, because it plays from the moment its first picture came.
 * `lateSec`: how much later than its place on the timeline a keyframe came out. On time it is a fraction of a second. An encoder that is
 * always later than that (two keyframes alike) is not waited for.
 */
export class FreshStart {
  private before = Infinity
  ok(lateSec: number): boolean {
    const steady = this.before - lateSec < 0.25
    this.before = lateSec
    return lateSec < FRESH_SEC || steady
  }
}
const FRESH_SEC = 0.6
/** The longest a reader is kept waiting for a fresh keyframe. */
const MAX_FRESH_MS = 8_000

export class TsRelay {
  private rest = new Uint8Array(0)
  private slots: Slot[] = []
  private pat: Uint8Array | null = null
  private pmt: Uint8Array | null = null
  private pmtPid = -1
  private videoPid = -1
  /** Keyframes seen (for tests and the log). */
  keyframes = 0
  /** Video frames skipped for congested senders (all senders together). */
  droppedFrames = 0
  /** Bytes the encoder has handed over (for the log when something stops). */
  bytesIn = 0
  /**
   * Round 138: keep everything since the last keyframe (a "GOP cache", at most GOP_MAX bytes), so a reader can start at once with
   * addFromLastKeyframe instead of waiting up to a keyframe interval. The SRT output needs that: a caller gives up after about 3 s.
   */
  keepGop = false
  private gop: Uint8Array[] = []
  private gopBytes = 0

  constructor(private now: () => number = Date.now) {}

  /** `fresh` (Round 173): asked with a keyframe's time stamp (s) before the reader starts at it; false: it waits for the next one. */
  add(sink: RelaySink, fresh?: (ptsSec: number) => boolean): void { this.slots.push({ ...(fresh ? { fresh } : {}), sink, waiting: true, waitedPackets: 0, since: this.now(), videoOn: true, firstPts: -1, lastPts: -1 }) }
  /**
   * Seconds of stream handed to this sender so far (by the stream's own timestamps). Compared with what the sender reports as
   * sent, it tells how far behind its connection is, whatever the speed of this computer's encoder.
   */
  fedSeconds(sink: RelaySink): number {
    const s = this.slots.find((x) => x.sink === sink)
    if (!s || s.firstPts < 0 || s.lastPts < 0) return 0
    const d = s.lastPts - s.firstPts
    return (d < 0 ? d + 2 ** 33 : d) / 90_000 // the 33-bit clock wraps after about 26 hours
  }
  /**
   * Round 138: a reader that starts at once: the tables, then everything since the last keyframe (a second or two old), then the
   * live stream, with no gap in its timestamps. Without a cached keyframe it joins as add() does.
   */
  addFromLastKeyframe(sink: RelaySink): void {
    if (!this.gop.length || !this.pat || !this.pmt) { this.add(sink); return }
    this.slots.push({ sink, waiting: false, waitedPackets: 0, since: this.now(), videoOn: true, firstPts: -1, lastPts: -1 })
    sink.write(this.pat); sink.write(this.pmt)
    for (const c of this.gop) sink.write(c)
  }
  remove(sink: RelaySink): void { this.slots = this.slots.filter((s) => s.sink !== sink) }
  get size(): number { return this.slots.length }
  /** Round 91: true while this sender gets the picture (false while it is skipped for congestion, or before it has joined). */
  videoFlowing(sink: RelaySink): boolean { const s = this.slots.find((x) => x.sink === sink); return !!s && !s.waiting && s.videoOn }
  /** True while this sender is still waiting for its first keyframe. */
  waiting(sink: RelaySink): boolean { return this.slots.find((s) => s.sink === sink)?.waiting ?? false }

  /** Bytes from the encoder, cut anywhere. */
  push(chunk: Uint8Array): void {
    this.bytesIn += chunk.length
    let data = chunk
    if (this.rest.length) { data = new Uint8Array(this.rest.length + chunk.length); data.set(this.rest); data.set(chunk, this.rest.length) }
    // Find packet alignment (a stream always starts aligned; this only matters after a corrupt byte).
    let start = 0
    while (start < data.length && data[start] !== 0x47) start++
    const whole = Math.floor((data.length - start) / TS_PACKET)
    const end = start + whole * TS_PACKET
    this.rest = data.slice(end)
    if (whole === 0) return
    let firstKey = -1, firstKeyPts = -1, lastPts = -1, lastKey = -1
    for (let i = start; i < end; i += TS_PACKET) {
      if (data[i] !== 0x47) continue
      const pid = ((data[i + 1] & 0x1f) << 8) | data[i + 2]
      if (pid !== 0 && pid !== this.pmtPid) { const p = ptsAt(data, i); if (p >= 0) { lastPts = p; if (i === firstKey) firstKeyPts = p } }
      if (pid === 0) { this.pat = data.slice(i, i + TS_PACKET); this.readPat(this.pat) }
      else if (pid === this.pmtPid) { this.pmt = data.slice(i, i + TS_PACKET); this.readPmt(this.pmt) }
      else if (pid === this.videoPid && (firstKey < 0 || this.keepGop) && isKeyframeStart(data, i)) {
        lastKey = i
        if (firstKey < 0) { firstKey = i; firstKeyPts = ptsAt(data, i); this.keyframes++ }
      }
    }
    const all = data.subarray(start, end)
    if (this.keepGop) {
      if (lastKey >= 0) { this.gop = [data.slice(lastKey, end)]; this.gopBytes = end - lastKey }
      else if (this.gop.length) {
        this.gop.push(data.slice(start, end)); this.gopBytes += end - start
        if (this.gopBytes > GOP_MAX) { this.gop = []; this.gopBytes = 0 } // no keyframe for far too long: readers wait for one
      }
    } else if (this.gop.length) { this.gop = []; this.gopBytes = 0 }
    for (const s of this.slots) {
      if (s.waiting) {
        s.waitedPackets += whole
        if (firstKey >= 0 && s.fresh && firstKeyPts >= 0 && !s.fresh(firstKeyPts / 90_000)) {
          s.held ??= this.now()
          if (this.now() - s.held < MAX_FRESH_MS) { s.waitedPackets = 0; s.since = this.now(); continue } // the next keyframe, not the middle of these pictures
        }
        const from = firstKey >= 0 ? firstKey : s.waitedPackets > MAX_WAIT_PACKETS || this.now() - s.since > MAX_WAIT_MS ? start : -1
        if (from < 0) continue
        s.waiting = false
        s.videoOn = true
        s.firstPts = from === firstKey && firstKeyPts >= 0 ? firstKeyPts : lastPts
        s.lastPts = lastPts
        const head = [this.pat, this.pmt].filter((p): p is Uint8Array => !!p)
        for (const h of head) s.sink.write(h)
        s.sink.write(data.subarray(from, end))
        continue
      }
      if (lastPts >= 0) { if (s.firstPts < 0) s.firstPts = lastPts; s.lastPts = lastPts }
      const busy = s.sink.congested?.() ?? false
      if (s.videoOn && !busy) { s.sink.write(all); continue }
      // Congested, or catching up: everything but the video goes on; the video starts again at a keyframe once there is room.
      let resumeAt = -1
      if (!s.videoOn && !busy && firstKey >= 0) resumeAt = firstKey
      if (s.videoOn && busy) s.videoOn = false
      const out = new Uint8Array(end - start)
      let n = 0, frames = 0
      for (let i = start; i < end; i += TS_PACKET) {
        const pid = ((data[i + 1] & 0x1f) << 8) | data[i + 2]
        const video = pid === this.videoPid && this.videoPid >= 0
        if (video && i === resumeAt) s.videoOn = true
        if (video && !s.videoOn) { if (data[i + 1] & 0x40) frames++; continue }
        out.set(data.subarray(i, i + TS_PACKET), n); n += TS_PACKET
      }
      if (n) s.sink.write(out.subarray(0, n))
      if (frames) { this.droppedFrames += frames; s.sink.dropped?.(frames) }
    }
  }

  private payload(p: Uint8Array): number {
    const afc = (p[3] >> 4) & 0x3
    if (afc === 2) return -1 // adaptation field only
    return afc === 3 ? 5 + p[4] : 4
  }

  /** PAT: the first program's PMT pid. */
  private readPat(p: Uint8Array): void {
    if (!(p[1] & 0x40)) return
    const o = this.payload(p); if (o < 0) return
    const s = o + 1 + p[o] // after the pointer field
    const len = ((p[s + 1] & 0x0f) << 8) | p[s + 2]
    for (let e = s + 8; e + 4 <= s + 3 + len - 4; e += 4) {
      const program = (p[e] << 8) | p[e + 1]
      if (program !== 0) { this.pmtPid = ((p[e + 2] & 0x1f) << 8) | p[e + 3]; return }
    }
  }

  /** PMT: the H.264 (or HEVC) video pid. */
  private readPmt(p: Uint8Array): void {
    if (!(p[1] & 0x40)) return
    const o = this.payload(p); if (o < 0) return
    const s = o + 1 + p[o]
    const len = ((p[s + 1] & 0x0f) << 8) | p[s + 2]
    const infoLen = ((p[s + 10] & 0x0f) << 8) | p[s + 11]
    const last = Math.min(TS_PACKET, s + 3 + len - 4)
    for (let e = s + 12 + infoLen; e + 5 <= last;) {
      const type = p[e]; const pid = ((p[e + 1] & 0x1f) << 8) | p[e + 2]; const esLen = ((p[e + 3] & 0x0f) << 8) | p[e + 4]
      if (type === 0x1b || type === 0x24) { this.videoPid = pid; return }
      e += 5 + esLen
    }
  }
}

/** A video packet that starts a frame and is marked as a random access point (the muxer sets this on keyframes). */
export function isKeyframeStart(d: Uint8Array, i: number): boolean {
  const pusi = (d[i + 1] & 0x40) !== 0
  const afc = (d[i + 3] >> 4) & 0x3
  return pusi && (afc === 2 || afc === 3) && d[i + 4] > 0 && (d[i + 5] & 0x40) !== 0
}

/** The presentation time (90 kHz) of a packet that starts a PES packet with one, else -1. */
export function ptsAt(d: Uint8Array, i: number): number {
  if (!(d[i + 1] & 0x40)) return -1
  const afc = (d[i + 3] >> 4) & 0x3
  if (afc === 2) return -1
  const o = i + (afc === 3 ? 5 + d[i + 4] : 4)
  if (o + 14 > i + TS_PACKET || d[o] !== 0 || d[o + 1] !== 0 || d[o + 2] !== 1 || !(d[o + 7] & 0x80)) return -1
  return ((d[o + 9] >> 1) & 0x07) * 2 ** 30 + d[o + 10] * 2 ** 22 + (d[o + 11] >> 1) * 2 ** 15 + d[o + 12] * 2 ** 7 + (d[o + 13] >> 1)
}
