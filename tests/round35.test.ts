import { describe, expect, it } from 'vitest'
import { BACKUP_MODULES, parseBackupModules } from '../src/shared/backup'
import { APP_DEVELOPER, TERMS } from '../src/shared/appInfo'
import { buildEncoderArgs, buildSenderArgs, classifyFailure, DEFAULT_STREAM, sendBufferBytes } from '../src/shared/stream'

describe('Back up everything', () => {
  it('accepts every part at once (it refused more than six, and there are eight)', () => {
    expect(parseBackupModules(BACKUP_MODULES.map((m) => m.id))).toHaveLength(BACKUP_MODULES.length)
    expect(BACKUP_MODULES.length).toBe(8)
    expect(parseBackupModules(['songs', 'songs'])).toEqual(['songs'])
    expect(() => parseBackupModules([])).toThrow(/Choose what to include/)
    expect(() => parseBackupModules(['songs', 'passwords'])).toThrow()
  })
})

describe('About', () => {
  it('names the developer', () => {
    expect(APP_DEVELOPER).toBe('Ruel Badua')
    expect(TERMS[0]).toContain('Ruel Badua')
  })
})

describe('streaming: the encoder and the senders', () => {
  it('the encoder writes MPEG-TS to the app with headers on every keyframe, and never sees an address or key', () => {
    const a = buildEncoderArgs(DEFAULT_STREAM, 'win32')
    expect(a.slice(-7)).toEqual(['-f', 'mpegts', '-muxdelay', '0', '-muxpreload', '0', 'pipe:1'])
    expect(a.join(' ')).toContain('-flags +global_header -bsf:v dump_extra=freq=keyframe')
    expect(a.join(' ')).not.toMatch(/rtmp/)
  })
  it('a sender copies (no second encode) to FLV for RTMP and to MPEG-TS for SRT', () => {
    expect(buildSenderArgs('rtmps://a.rtmps.youtube.com:443/live2', 'KEY').join(' ')).toMatch(/-c copy -flush_packets 1 -bsf:a aac_adtstoasc -flvflags no_duration_filesize\+aac_seq_header_detect -send_buffer_size \d+ -f flv rtmps:\/\/a\.rtmps\.youtube\.com:443\/live2\/KEY$/)
    expect(buildSenderArgs('srt://host:9000', '').join(' ')).toMatch(/-c copy -flush_packets 1 -f mpegts srt:\/\/host:9000/)
  })
  it('tells 10054 (the service closed it) apart from 10053 (this computer cut it)', () => {
    const f = classifyFailure('[out#0/flv @ 000001eb03cd42c0] Task finished with error code: -10054 (Error number -10054 occurred)\nError writing trailer: Error number -10054 occurred')
    expect(f.fatal).toBe(false)
    expect(f.message).toMatch(/streaming service closed the connection.*same key/)
    // The send buffer: about 0.75 s of the stream, 128 KB to 1 MB (never the fixed 64 KB of round 36).
    expect(sendBufferBytes(3128)).toBe(293250)
    expect(sendBufferBytes(500)).toBe(131072)
    expect(sendBufferBytes(20000)).toBe(1048576)
    expect(buildSenderArgs('rtmp://a.rtmp.youtube.com/live2', 'K', 3128).join(' ')).toContain('-send_buffer_size 293250')
  })
  it('explains the Windows error 10053 from the log', () => {
    const f = classifyFailure('[out#0/flv @ 000001a6f22da6c0] Terminating thread with return code -10053 (Error number -10053 occurred)\nError writing trailer: Error number -10053 occurred\nConversion failed!')
    expect(f.fatal).toBe(false)
    expect(f.message).toMatch(/10053.*Wi-Fi.*reconnects by itself/)
  })
})
