import { describe, expect, it } from 'vitest'
import { outputArgs, isTeeSafe,
  DEFAULT_STREAM, FramePacer, MAX_RECONNECTS, STREAM_PRESETS, backoffMs, buildFfmpegArgs, classifyFailure, destinationUrl, initialStream, isActive, isStreamSettings,
  isValidIngestUrl, isValidStreamKey, parseDshowAudioDevices, parseProgress, redactKey, reduceStream, type StreamStatus
} from '../src/shared/stream'

describe('ingest address and key validation', () => {
  it('accepts rtmp and rtmps addresses', () => {
    expect(isValidIngestUrl('rtmp://a.rtmp.youtube.com/live2')).toBe(true)
    expect(isValidIngestUrl('rtmps://live-api-s.facebook.com:443/rtmp/')).toBe(true)
    expect(isValidIngestUrl('rtmp://10.0.0.5:1935/app')).toBe(true)
  })
  it('rejects anything else, including shell-ish and spaced input', () => {
    for (const bad of ['http://x.com/live', 'rtmp://', 'rtmp:// x.com/live', 'rtmp://x.com/live"; rm -rf', 'rtmp://x.com:99999/a', 'ftp://x', '', 'rtmp://x.com/a b']) expect(isValidIngestUrl(bad)).toBe(false)
    expect(isValidIngestUrl('r'.repeat(500))).toBe(false)
  })
  it('keys: no spaces, quotes or control characters', () => {
    expect(isValidStreamKey('abcd-1234-efgh')).toBe(true)
    expect(isValidStreamKey('FB-123?s_bl=1&s_psm=1')).toBe(true)
    expect(isValidStreamKey('has space')).toBe(false)
    expect(isValidStreamKey('')).toBe(false)
    expect(isValidStreamKey('a\nb')).toBe(false)
  })
  it('every preset with an address has a valid one', () => {
    for (const p of STREAM_PRESETS.filter((x) => x.url)) expect(isValidIngestUrl(p.url)).toBe(true)
  })
  it('joins address and key without doubling slashes', () => {
    expect(destinationUrl('rtmp://a/live2', 'KEY')).toBe('rtmp://a/live2/KEY')
    expect(destinationUrl('rtmps://a:443/rtmp/', 'KEY')).toBe('rtmps://a:443/rtmp/KEY')
    expect(destinationUrl('rtmp://a/live2/KEY', '')).toBe('rtmp://a/live2/KEY')
  })
  it('validates settings', () => {
    expect(isStreamSettings(DEFAULT_STREAM)).toBe(true)
    expect(isStreamSettings({ ...DEFAULT_STREAM, width: 1921 })).toBe(false)
    expect(isStreamSettings({ ...DEFAULT_STREAM, fps: 120 })).toBe(false)
    expect(isStreamSettings({ ...DEFAULT_STREAM, encoder: 'hevc' })).toBe(false)
    expect(isStreamSettings({ ...DEFAULT_STREAM, url: 'http://x' })).toBe(false)
    expect(isStreamSettings({ ...DEFAULT_STREAM, url: '' })).toBe(true) // allowed until the operator fills it in
  })
})

describe('ffmpeg command', () => {
  const args = buildFfmpegArgs(DEFAULT_STREAM, 'SECRET', 'win32')
  it('reads raw frames from stdin at the configured size and rate', () => {
    expect(args.join(' ')).toContain('-f rawvideo -pix_fmt bgra -video_size 1280x720 -framerate 30 -i pipe:0')
  })
  it('sends silence when no audio device is chosen, and uses the right capture API per platform', () => {
    expect(args.join(' ')).toContain('anullsrc')
    expect(buildFfmpegArgs({ ...DEFAULT_STREAM, audioDevice: 'Mixer' }, 'K', 'win32').join(' ')).toContain('-f dshow -i audio=Mixer')
    expect(buildFfmpegArgs({ ...DEFAULT_STREAM, audioDevice: 'Mixer' }, 'K', 'darwin').join(' ')).toContain('-f avfoundation -i :Mixer')
    expect(buildFfmpegArgs({ ...DEFAULT_STREAM, audioDevice: 'alsa_in' }, 'K', 'linux').join(' ')).toContain('-f pulse -i alsa_in')
  })
  it('keyframe every 2 s, constant bitrate, H.264 + AAC in FLV, key only in the last argument', () => {
    expect(args).toContain('-g'); expect(args[args.indexOf('-g') + 1]).toBe('60')
    expect(args[args.indexOf('-b:v') + 1]).toBe('3000k')
    expect(args[args.indexOf('-maxrate') + 1]).toBe('3000k')
    expect(args[args.indexOf('-bufsize') + 1]).toBe('3000k')  // one second of buffer, as OBS uses: less delay, the same quality at a constant rate
    expect(args.slice(-3)).toEqual(['-f', 'flv', 'rtmps://a.rtmps.youtube.com:443/live2/SECRET'])
    expect(args.filter((a) => a.includes('SECRET'))).toHaveLength(1)
  })
  it('hardware encoders swap the video codec', () => {
    expect(buildFfmpegArgs({ ...DEFAULT_STREAM, encoder: 'h264_nvenc' }, 'K', 'win32')).toContain('h264_nvenc')
    expect(buildFfmpegArgs({ ...DEFAULT_STREAM, encoder: 'h264_nvenc' }, 'K', 'win32')).not.toContain('libx264')
  })
  it('a hostile device name stays a single argument (no shell is ever involved)', () => {
    const a = buildFfmpegArgs({ ...DEFAULT_STREAM, audioDevice: 'Mic; calc.exe && x' }, 'K', 'win32')
    expect(a).toContain('audio=Mic; calc.exe && x')
  })
})

describe('audio device list', () => {
  it('reads the newer one-list format', () => {
    const out = `[dshow @ 0001] "Integrated Camera" (video)\n[dshow @ 0001]   Alternative name "@device_pnp_x"\n[dshow @ 0001] "Microphone (Realtek Audio)" (audio)\n[dshow @ 0001]   Alternative name "@device_cm_y"\n[dshow @ 0001] "CABLE Output (VB-Audio Virtual Cable)" (audio)`
    expect(parseDshowAudioDevices(out)).toEqual(['Microphone (Realtek Audio)', 'CABLE Output (VB-Audio Virtual Cable)'])
  })
  it('reads the older headed lists', () => {
    const out = `[dshow @ 0001] DirectShow video devices (some may be both video and audio devices)\n[dshow @ 0001]  "Camera"\n[dshow @ 0001] DirectShow audio devices\n[dshow @ 0001]  "Stereo Mix (Realtek)"\n[dshow @ 0001]     Alternative name "@device_cm_z"`
    expect(parseDshowAudioDevices(out)).toEqual(['Stereo Mix (Realtek)'])
  })
})

describe('progress and failures', () => {
  it('parses a progress line', () => {
    const p = parseProgress('frame=  120 fps= 30 q=28.0 size=     512kB time=00:00:04.00 bitrate=1048.6kbits/s dup=0 drop=3 speed=0.99x')
    expect(p).toEqual({ frame: 120, fps: 30, bitrateKbps: 1048.6, speed: 0.99, dropped: 3, sizeKb: 512 })
    expect(parseProgress('frame= 1 fps=1 size=   2048KiB bitrate=1kbits/s speed=1x')?.sizeKb).toBe(2048)
    expect(parseProgress('frame= 1 fps=1 size=3MiB bitrate=1kbits/s speed=1x')?.sizeKb).toBe(3072)
    expect(parseProgress('frame= 1 fps=1 bitrate=1kbits/s speed=1x')?.sizeKb).toBe(0)
    expect(parseProgress('Stream mapping:')).toBeNull()
  })
  it('turns ffmpeg errors into plain advice and says whether retrying can help', () => {
    expect(classifyFailure('rtmp://x: Server returned 403 Forbidden')).toMatchObject({ fatal: true })
    expect(classifyFailure('Unknown encoder \'h264_nvenc\'').message).toMatch(/Software \(x264\)/)
    expect(classifyFailure('Could not find audio only device with name [Mic] among source devices')).toMatchObject({ fatal: true })
    expect(classifyFailure('Failed to resolve hostname a.rtmp.example')).toMatchObject({ fatal: false })
    expect(classifyFailure('Connection reset by peer')).toMatchObject({ fatal: false })
    // Messages copied from real ffmpeg runs
    expect(classifyFailure('[h264_nvenc @ 0x1] Cannot load libcuda.so.1\n[vost#0:0/h264_nvenc] Error while opening encoder - maybe incorrect parameters')).toMatchObject({ fatal: true })
    expect(classifyFailure('[h264_qsv @ 0x1] Error creating a MFX session: -9.')).toMatchObject({ fatal: true })
    expect(classifyFailure('Error opening output files: Encoder not found').message).toMatch(/video encoder/)
    expect(classifyFailure('[in#1 @ 0x1] Error opening input: No such process\nError opening input file no-such-device-xyz.').message).toMatch(/audio device/)
    expect(classifyFailure('[out#0/flv @ 0x1] Error opening output rtmp://x/live/K: Connection refused')).toMatchObject({ fatal: false })
    expect(classifyFailure('something odd')).toEqual({ message: 'The stream stopped unexpectedly.', fatal: false })
  })
  it('never lets the key through', () => {
    expect(redactKey('Opening rtmp://a/live2/SECRET-KEY failed', 'SECRET-KEY')).not.toContain('SECRET-KEY')
    expect(redactKey('Opening rtmps://live-api-s.facebook.com:443/rtmp/FB-1234?s=1 failed', '')).not.toContain('FB-1234')
  })
  it('reconnects quickly: 1, 2, 3, then every 4 seconds', () => {
    expect([1, 2, 3, 4, 5, 9].map(backoffMs)).toEqual([1000, 2000, 3000, 4000, 4000, 4000])
  })
})

describe('stream status', () => {
  const frame = { type: 'progress' as const, now: 1000, progress: { frame: 30, fps: 30, bitrateKbps: 4400, speed: 1, dropped: 0, sizeKb: 100 } }
  const run = (events: Parameters<typeof reduceStream>[1][], from: StreamStatus = initialStream) => events.reduce(reduceStream, from)
  it('start -> starting -> live on the first frame', () => {
    expect(run([{ type: 'start' }]).state).toBe('starting')
    const live = run([{ type: 'start' }, frame])
    expect(live).toMatchObject({ state: 'live', startedAt: 1000, bitrateKbps: 4400 })
  })
  it('a second start while active does nothing', () => {
    const s = run([{ type: 'start' }, frame])
    expect(reduceStream(s, { type: 'start' })).toBe(s)
  })
  it('a dropped connection retries with backoff and keeps the original start time', () => {
    const s = run([{ type: 'start' }, frame, { type: 'exit', stderr: 'Connection reset by peer', stopping: false }])
    expect(s).toMatchObject({ state: 'reconnecting', attempt: 1, retryInMs: 1000, startedAt: 1000 })
    const back = reduceStream(s, { ...frame, now: 9000 })
    expect(back).toMatchObject({ state: 'live', attempt: 0, startedAt: 1000 })
  })
  it('keeps trying for about ten minutes before giving up', () => {
    let s = run([{ type: 'start' }])
    let waited = 0
    for (let i = 0; i < MAX_RECONNECTS; i++) { s = reduceStream(s, { type: 'exit', stderr: 'Connection reset', stopping: false }); waited += s.retryInMs ?? 0 }
    expect(waited).toBeGreaterThan(9 * 60_000)
    expect(waited).toBeLessThan(11 * 60_000)
    expect(s.state).toBe('reconnecting')
    s = reduceStream(s, { type: 'exit', stderr: 'Connection reset', stopping: false })
    expect(s.state).toBe('error')
    expect(s.message).toMatch(/Gave up/)
  })
  it('a refused key is an error at once, with no retries', () => {
    const s = run([{ type: 'start' }, { type: 'exit', stderr: 'Server returned 403 Forbidden', stopping: false }])
    expect(s.state).toBe('error')
    expect(s.message).toMatch(/stream key/)
  })
  it('stopping ends cleanly and a stop-triggered exit is never an error', () => {
    const live = run([{ type: 'start' }, frame])
    expect(reduceStream(live, { type: 'stop' }).state).toBe('stopping')
    expect(run([{ type: 'stop' }, { type: 'exit', stderr: 'Broken pipe', stopping: true }], live)).toEqual(initialStream)
    expect(isActive(live)).toBe(true)
    expect(isActive(initialStream)).toBe(false)
  })
  it('progress before start is ignored; a 0-frame line is not "live"', () => {
    expect(reduceStream(initialStream, frame)).toBe(initialStream)
    const s = run([{ type: 'start' }])
    expect(reduceStream(s, { ...frame, progress: { ...frame.progress, frame: 0 } }).state).toBe('starting')
  })
})

describe('frame pacer', () => {
  it('sends each new frame as it is painted (no second clock), repeats a still picture every 100 ms, and skips when the encoder is busy', () => {
    let tick: () => void = () => {}
    const later: { fn: () => void; ms: number }[] = []
    const written: number[] = []
    let ready = true
    let now = 0
    const p = new FramePacer(30, (f) => { if (!ready) return false; written.push(f[0]); return true }, (fn) => { tick = fn; return 1 as never }, () => {}, 100, () => now,
      (fn, ms) => { later.push({ fn, ms }); return later.length as never }, () => {})
    p.start()
    tick(); expect(written).toEqual([]) // nothing painted yet
    p.push(new Uint8Array([1])); expect(written).toEqual([1]) // a new frame goes out at once, not on the next tick
    tick(); tick(); expect(written).toEqual([1]) // unchanged: not sent again so soon
    now = 100; tick(); expect(written).toEqual([1, 1]) // …but repeated every 100 ms, which ffmpeg fills to the full rate
    // A frame that arrives too soon after the last one waits for the rest of the 0.6-frame gap (never two in one frame slot).
    now = 105; p.push(new Uint8Array([2])); expect(written).toEqual([1, 1]); expect(later.at(-1)!.ms).toBe(15)
    p.push(new Uint8Array([3])) // a newer frame replaces the waiting one; still one timer
    expect(later).toHaveLength(1)
    now = 120; later[0].fn(); expect(written).toEqual([1, 1, 3])
    now = 200; ready = false; p.push(new Uint8Array([4])); expect(p.skipped).toBe(1)
    ready = true; tick(); expect(written).toEqual([1, 1, 3, 4]) // the busy frame is retried
    p.stop(); expect(p.running).toBe(false)
  })
})

describe('several destinations and SRT', () => {
  it('accepts SRT addresses with a port, and rejects them without', () => {
    expect(isValidIngestUrl('srt://ingest.example.com:9000')).toBe(true)
    expect(isValidIngestUrl('srt://10.0.0.5:9000?passphrase=abcdefghij')).toBe(true)
    expect(isValidIngestUrl('srt://ingest.example.com')).toBe(false)
    expect(isValidIngestUrl('srt://host:70000')).toBe(false)
  })
  it('puts an SRT key in the stream id, and sends one destination without tee', () => {
    expect(destinationUrl('srt://h:9000', 'live/abc')).toBe('srt://h:9000?streamid=live%2Fabc')
    expect(destinationUrl('srt://h:9000?passphrase=x', 'k')).toBe('srt://h:9000?passphrase=x&streamid=k')
    expect(destinationUrl('srt://h:9000?streamid=s', 'k')).toBe('srt://h:9000?streamid=s')
    expect(outputArgs([{ url: 'srt://h:9000', key: '' }])).toEqual(['-f', 'mpegts', 'srt://h:9000'])
    expect(outputArgs([{ url: 'rtmp://a/live', key: 'K' }])).toEqual(['-f', 'flv', 'rtmp://a/live/K'])
  })
  it('uses tee for several, the main one aborting and extras ignored on failure', () => {
    const a = buildFfmpegArgs(DEFAULT_STREAM, 'K1', 'linux', [{ url: 'rtmps://b/app', key: 'K2' }, { url: 'srt://c:9000', key: '' }])
    expect(a.slice(-5)).toEqual(['-flags', '+global_header', '-f', 'tee', '[f=flv:onfail=abort]rtmps://a.rtmps.youtube.com:443/live2/K1|[f=flv:onfail=ignore]rtmps://b/app/K2|[f=mpegts:onfail=ignore]srt://c:9000'])
    expect(isTeeSafe('abc')).toBe(true)
    expect(isTeeSafe('a|b')).toBe(false)
  })
  it('keeps older saved settings valid and checks extras', () => {
    expect(isStreamSettings(DEFAULT_STREAM)).toBe(true) // no extras saved yet
    const d = { id: 'a1', label: 'Facebook', url: 'rtmps://live-api-s.facebook.com:443/rtmp/', enabled: true }
    expect(isStreamSettings({ ...DEFAULT_STREAM, extras: [d] })).toBe(true)
    expect(isStreamSettings({ ...DEFAULT_STREAM, extras: [d, d] })).toBe(false) // same id twice
    expect(isStreamSettings({ ...DEFAULT_STREAM, extras: [{ ...d, id: 'x' }] })).toBe(false)
    expect(isStreamSettings({ ...DEFAULT_STREAM, extras: [d, { ...d, id: 'a2' }, { ...d, id: 'a3' }, { ...d, id: 'a4' }] })).toBe(false)
  })
  it('hides SRT stream ids and passphrases, and keys inside tee lists', () => {
    expect(redactKey('srt://h:9000?passphrase=secret123&streamid=abc', '')).toBe('srt://h:9000?passphrase=••••&streamid=••••')
    expect(redactKey('[f=flv]rtmp://a/live/KEY1|[f=flv]rtmp://b/app/KEY2', '')).toBe('[f=flv]rtmp://a/live/••••|[f=flv]rtmp://b/app/••••')
  })
  it('a warning while live is kept until a reconnect', () => {
    let s = reduceStream(reduceStream(initialStream, { type: 'start' }), { type: 'warn', message: 'Facebook stopped.' })
    expect(s.warning).toBe('Facebook stopped.')
    expect(reduceStream(s, { type: 'progress', progress: { frame: 5, fps: 30, bitrateKbps: 3000, speed: 1, dropped: 0, sizeKb: 1 }, now: 1 }).warning).toBe('Facebook stopped.')
    s = reduceStream(s, { type: 'exit', stderr: 'Connection reset', stopping: false })
    expect(s.warning).toBeNull()
    expect(reduceStream(initialStream, { type: 'warn', message: 'x' })).toBe(initialStream)
  })
})
