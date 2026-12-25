/**
 * Round 171: tells whether any sound at all comes from the microphone (or sound desk) while a stream, the feed for OBS and vMix or
 * a recording runs. The meter of Round 55 measures the finished mix, so a playing video hid a dead microphone, and it only warned
 * during a stream to a service: test recordings on a church PC had a silent microphone and nothing said so.
 *
 * The device's own sound is measured before its level in the mixer and before it is mixed. The filter only reads it: the samples
 * and their times go on unchanged. It prints the RMS level, so its lines cannot be taken for the mix meter's (Peak_level).
 */
export const MIC_METER = 'astats=metadata=1:reset=1:measure_perchannel=none:measure_overall=RMS_level,ametadata=mode=print:key=lavfi.astats.Overall.RMS_level'

/** The microphone's level from one line of ffmpeg's log, in dBFS (-Infinity: digital silence), or null for any other line. */
export function parseMicLevel(line: string): number | null {
  const m = /lavfi\.astats\.Overall\.RMS_level=(-inf|-?\d+(?:\.\d+)?)/i.exec(line)
  return !m ? null : /inf/i.test(m[1]) ? -Infinity : Number(m[1])
}

/** `text` without the lines of MIC_METER, for a log kept to explain a failure. */
export const withoutMicLevels = (text: string): string => text.split(/(?<=[\r\n])/).filter((l) => !/Parsed_ametadata|lavfi\.astats/.test(l)).join('')

/**
 * Below this no microphone is heard. Measured on the recording of a muted laptop microphone: -97 dB, the noise Windows adds to an
 * input with nothing in it. An open microphone in a quiet room is well above -80 dB.
 */
export const MIC_SILENT_DB = -80
/** A microphone not heard yet is reported after this long... */
export const MIC_NEVER_HEARD_MS = 30_000
/** ...and one that was heard before after this long: noise suppression and a muted sound desk channel are silent between speakers. */
export const MIC_WENT_QUIET_MS = 180_000
/** Sound must last this long to count: a click as the device opens is not a voice. */
const SOUND_MS = 100

export interface MicSilence {
  device: string
  silent: boolean
  /** How long it has been silent, in seconds. */
  sec: number
  /** False when the watching ended (stopped, muted in the mixer, another microphone): nothing was heard again. */
  heard: boolean
}

export class MicWatch {
  private device = ''
  private silentSince: number | null = null
  private loudSince: number | null = null
  private heard = false
  private reported = false

  /** One reading of `device`. Returns what changed: it has been silent for too long, or it is heard again. */
  feed(device: string, db: number, now: number): MicSilence[] {
    const out: MicSilence[] = []
    if (device !== this.device) { const e = this.end(); if (e) out.push(e); this.device = device }
    if (this.silentSince === null) this.silentSince = now
    if (db >= MIC_SILENT_DB) {
      if (this.loudSince === null) this.loudSince = now
      if (now - this.loudSince < SOUND_MS) return out
      this.silentSince = now
      this.heard = true
      if (this.reported) { this.reported = false; out.push({ device, silent: false, sec: 0, heard: true }) }
      return out
    }
    this.loudSince = null
    const quiet = now - this.silentSince
    if (!this.reported && quiet >= (this.heard ? MIC_WENT_QUIET_MS : MIC_NEVER_HEARD_MS)) {
      this.reported = true
      out.push({ device, silent: true, sec: Math.round(quiet / 1000), heard: false })
    }
    return out
  }

  /** The microphone is not used any more (or is muted on purpose): a report that still stands is taken back. */
  end(): MicSilence | null {
    const e = this.reported ? { device: this.device, silent: false, sec: 0, heard: false } : null
    this.device = ''; this.silentSince = null; this.loudSince = null; this.heard = false; this.reported = false
    return e
  }
}

/**
 * The stream's encoder and a recording with its own size each watch the same microphone. The operator is told once: when the first
 * reports it, and again when it is heard (or no longer watched) everywhere.
 */
export class MicAlarm {
  private silent = new Set<string>()
  constructor(private tell: (e: MicSilence) => void) {}
  report(from: 'stream' | 'recording', e: MicSilence): void {
    const before = this.silent.size
    if (e.silent) this.silent.add(from); else this.silent.delete(from)
    if ((before > 0) !== (this.silent.size > 0)) this.tell(e)
  }
}

/** What the operator reads. */
export function micSilentText(label: string, sec: number): string {
  const time = sec >= 120 ? `${Math.round(sec / 60)} minutes` : `${sec} seconds`
  return `No sound has come from the microphone “${label}” for ${time}. It may be muted: check the mute key or switch on the microphone or computer, then the computer’s own sound settings.`
}
