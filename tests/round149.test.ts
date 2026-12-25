import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { APP_AUDIO_RATE, PcmPump, PUMP_FRAME_BYTES } from '../src/shared/appAudio'
import { browserStreamTransition, DEFAULT_STREAM_TRANSITION, effectFor, isStreamTransition, STREAM_TRANSITIONS, type ProgramKey } from '../src/shared/streamTransition'
import { validateSetting, DEFAULT_SETTINGS } from '../src/shared/validate'
import { netFindings, parseWifi, wifiLine, type NetCheckRaw } from '../src/shared/netcheck'
import { parseStreamProgramCommand, StreamProgramEngine } from '../src/main/streamProgramEngine'
import { streamOwnOf } from '../src/shared/streamProgram'
import type { StreamScene } from '../src/shared/streamScenes'
import { outputPage } from '../src/main/web/pages'
import { buildBrowserOutput } from '../src/shared/browserOutput'
import { initialLive } from '../src/shared/liveReducer'

const src = (p: string): string => readFileSync(join(__dirname, '..', p), 'utf8')

// The user's v0.6.7 log: every ~1 s hold-up of the main process (the lip check before Round 148) cost the stream's sound the part
// beyond one second, for good; the encoder then held the picture back to its sound, and after a few of them every picture went
// out 0.7-1.1 s late until the feed stopped.
describe('Round 149: a hold-up does not shorten the stream sound’s timeline', () => {
  it('a 1.4 s hold-up is made up in the next calls: the samples sent keep to the clock', () => {
    let t = 0
    const p = new PcmPump(() => t, () => 1_800_000_000_000)
    p.pull()
    let bytes = 0
    for (let k = 0; k < 50; k++) { t += 20; bytes += p.pull().length }
    t += 1400 // the main process was busy
    for (let k = 0; k < 50; k++) { bytes += p.pull().length; t += 20 }
    const elapsed = t - 20
    expect(Math.abs(bytes / PUMP_FRAME_BYTES - (elapsed * APP_AUDIO_RATE) / 1000)).toBeLessThan(APP_AUDIO_RATE * 0.002)
    expect(p.skippedMs).toBe(0)
  })
  it('three hold-ups in a row leave no lasting gap (before: 3 × 0.4 s lost)', () => {
    let t = 0
    const p = new PcmPump(() => t)
    p.pull()
    let frames = 0
    for (let r = 0; r < 3; r++) { for (let k = 0; k < 20; k++) { t += 20; frames += p.pull().length / PUMP_FRAME_BYTES } t += 1400; frames += p.pull().length / PUMP_FRAME_BYTES }
    for (let k = 0; k < 10; k++) { t += 20; frames += p.pull().length / PUMP_FRAME_BYTES }
    expect(Math.round((frames / APP_AUDIO_RATE) * 1000)).toBe(t)
  })
  it('a computer asleep (over 10 s) is skipped and the skip is told, so the picture is lined up again', () => {
    let t = 0
    const p = new PcmPump(() => t)
    p.pull(); t += 20; p.pull()
    t += 60_000
    expect(p.pull().length).toBe(APP_AUDIO_RATE * PUMP_FRAME_BYTES) // one second at most, as before
    expect(Math.round(p.skippedMs)).toBe(59_000) // the 60 s gap less the one second sent
    t += 20
    expect(p.pull().length).toBeLessThan(APP_AUDIO_RATE * PUMP_FRAME_BYTES * 0.05)
  })
  it('the picture’s origin and the video’s sound both take the skip into account', () => {
    const s = src('src/main/streamController.ts')
    expect(s).toContain('const origin = Math.round(start + this.pump.skippedMs - this.lagMs - this.pageDelayMs)')
    expect(s).toContain('const w = origin - this.pump.skippedMs + this.picOffsetMs + this.lip.ms')
  })
})

describe('Round 149: stream transitions', () => {
  const k = (x: Partial<ProgramKey> = {}): ProgramKey => ({ camera: '', camStream: '', video: '', layout: '', source: 'follow', countdown: '', ...x })
  const cross = { type: 'crossfade' as const, ms: 500 }
  it('settings: a type and a length, checked, with Crossfade 500 ms by default', () => {
    expect(DEFAULT_SETTINGS.streamTransition).toEqual(DEFAULT_STREAM_TRANSITION)
    expect(DEFAULT_STREAM_TRANSITION).toEqual({ type: 'crossfade', ms: 500 })
    for (const t of STREAM_TRANSITIONS) expect(validateSetting('streamTransition', { type: t.id, ms: 750 }).ok).toBe(true)
    expect(validateSetting('streamTransition', { type: 'spin', ms: 500 }).ok).toBe(false)
    expect(validateSetting('streamTransition', { type: 'fade', ms: 99_999 }).ok).toBe(false)
    expect(isStreamTransition({ type: 'cut', ms: 0 })).toBe(true)
    expect(browserStreamTransition(undefined)).toEqual({ type: 'crossfade', ms: 500 })
    expect(browserStreamTransition({ type: 'cut', ms: 800 })).toEqual({ type: 'cut', ms: 0 })
    expect(browserStreamTransition({ type: 'wipe', ms: 20 })).toEqual({ type: 'wipe', ms: 100 })
    expect(STREAM_TRANSITIONS.map((t) => t.id)).toEqual(['crossfade', 'move', 'dip', 'cut', 'slide', 'wipe', 'zoom'])
  })
  it('nothing on the first picture or when nothing changed', () => {
    expect(effectFor(cross, null, k())).toBeNull()
    expect(effectFor(cross, k(), k())).toBeNull()
  })
  it('the same camera moving or resizing glides (Move), with Crossfade or Move chosen', () => {
    const a = k({ camera: 'cam1|HP|1|0#[{"x":0}]', camStream: 's1' })
    const b = k({ camera: 'cam1|HP|1|0#[{"x":60}]', camStream: 's1' })
    expect(effectFor(cross, a, b)).toBe('move')
    expect(effectFor({ type: 'move', ms: 400 }, a, b)).toBe('move')
    expect(effectFor({ type: 'dip', ms: 400 }, a, b)).toBe('dip') // a chosen effect is kept
    expect(effectFor({ type: 'cut', ms: 0 }, a, b)).toBe('cut')
    expect(effectFor(cross, k(), k({ layout: '[1]' }))).toBe('move') // the program box glides to its place in the layout
  })
  it('camera on or off, another camera, slides to camera, a scene step, the countdown: the chosen effect', () => {
    expect(effectFor(cross, k(), k({ camera: 'c|x|1|0#[]', camStream: 's' }))).toBe('crossfade')
    expect(effectFor(cross, k({ camera: 'c1|A|0|0#[]', camStream: 's1' }), k({ camera: 'c2|B|0|0#[]', camStream: 's2' }))).toBe('crossfade')
    expect(effectFor({ type: 'wipe', ms: 600 }, k({ video: '4' }), k({ video: '9' }))).toBe('wipe')
    expect(effectFor({ type: 'move', ms: 600 }, k({ source: 'follow' }), k({ source: 'own' }))).toBe('crossfade') // nothing to glide
    expect(effectFor({ type: 'zoom', ms: 600 }, k({ countdown: '1' }), k())).toBe('zoom')
  })
  it('the stream page carries the effect rules and the transition, and the bar offers them', () => {
    const page = outputPage('n')
    expect(page).toContain('var ptEffect=function effectFor(')
    expect(page).toContain('function progTransition(o,own)')
    expect(page).toContain('var ptOn=progTransition(o,ownNow);')
    expect(page).toContain("ptWaitPic(waitFor==='fg'?fgVid:camVid,go)") // a new video or camera: the copy stays until its first picture
    const out = buildBrowserOutput(initialLive, { timers: {}, messages: [], props: [], revision: 0 } as never, { transitionType: 'fade', transitionMs: 300, width: 1920, height: 1080, streamTransition: { type: 'wipe', ms: 700 } })
    expect(out.streamTransition).toEqual({ type: 'wipe', ms: 700 })
    const bar = src('src/renderer/src/operator/StreamProgramBar.tsx')
    expect(bar).toContain('data-stream-transition-type')
    expect(bar).toContain("saveSetting('streamTransition'")
    expect(src('src/main/index.ts')).toContain("key === 'streamTransition'")
  })
  it('the stream page script still parses', () => {
    const page = outputPage('n')
    const js = page.slice(page.indexOf('<script nonce="n">') + 18, page.lastIndexOf('</script>'))
    expect(() => new Function(js)).not.toThrow()
  })
})

describe('Round 149: scenes', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })
  const two: StreamScene = { id: 'yf', name: 'YFAN Videos', items: [{ kind: 'video', assetId: 4, title: 'Song' }, { kind: 'video', assetId: 9, title: 'Trailer' }], followAtZero: false }
  const make = () => {
    const logs: string[] = []
    const e = new StreamProgramEngine({
      onChange: () => {}, now: () => Date.now(), scene: () => two,
      resolver: { slides: () => null, video: (id) => ({ title: `v${id}` }), problem: () => null },
      videoInfo: (id) => ({ durMs: id === 4 ? 3000 : 2000, title: `v${id}` }), log: (_l, m) => { logs.push(m) }
    })
    return { e, logs }
  }
  it('two videos play one after the other and round again; each step names the next video for the page to load', () => {
    const { e } = make()
    e.dispatch({ type: 'scene', id: 'yf' })
    expect(e.get().video?.assetId).toBe(4)
    expect(e.get().scene?.nextVideo).toBe(9)
    expect(streamOwnOf(e.get(), () => '')?.nextVideo).toBe(9)
    vi.advanceTimersByTime(3100)
    expect(e.get().video?.assetId).toBe(9)
    expect(e.get().scene?.nextVideo).toBe(4)
    vi.advanceTimersByTime(2100)
    expect(e.get().video?.assetId).toBe(4)
    e.dispose()
  })
  it('a scene ended by Follow audience says where that came from', () => {
    const { e, logs } = make()
    e.dispatch({ type: 'scene', id: 'yf' })
    e.dispatch({ type: 'follow' }, 'from a phone, the Control API or Companion')
    expect(logs.at(-1)).toBe('The scene "YFAN Videos" ended: the stream follows the audience screen (from a phone, the Control API or Companion)')
    expect(src('src/main/ipc.ts')).toContain("ctx.streamProgram.dispatch(c, 'from the operator window')")
    e.dispose()
  })
  it('End Live clears the audience screen but a scene on the stream plays on (the 13:41 cut-off in the log)', () => {
    const { e, logs } = make()
    e.dispatch({ type: 'scene', id: 'yf' })
    e.dispatch({ type: 'follow', endLive: true }, 'from the operator window')
    expect(e.get().mode).toBe('own')
    expect(e.get().scene?.name).toBe('YFAN Videos')
    expect(logs.at(-1)).toBe('End Live cleared the audience screen; the scene "YFAN Videos" plays on on the stream (stop it in the stream bar)')
    vi.advanceTimersByTime(3100)
    expect(e.get().video?.assetId).toBe(9) // and it goes on to the second video
    e.dispatch({ type: 'follow' }, 'from the operator window') // Follow audience in the stream bar still ends it
    expect(e.get().mode).toBe('follow')
    e.dispose()
  })
  it('End Live with no scene playing brings the stream back to the audience screen, as before', () => {
    const { e } = make()
    e.dispatch({ type: 'send', slide: { id: 's', text: 'Hi', background: '#000000' } })
    expect(e.get().mode).toBe('own')
    e.dispatch({ type: 'follow', endLive: true })
    expect(e.get().mode).toBe('follow')
    expect(parseStreamProgramCommand({ type: 'follow', endLive: true })).toEqual({ type: 'follow', endLive: true })
    expect(parseStreamProgramCommand({ type: 'follow', endLive: 'yes' })).toEqual({ type: 'follow' })
    expect(src('src/renderer/src/operator/liveActions.ts')).toContain("dispatch({ type: 'follow', endLive: true })")
    e.dispose()
  })
  it('the log no longer names the video before when a scene moves to its next video', () => {
    expect(src('src/main/index.ts')).toContain("s.live.current !== before.live.current && !newVideo) log('info', `The stream shows its own content:")
  })
  it('the stream page loads the next video in advance and takes it over when it plays', () => {
    const page = outputPage('n')
    expect(page).toContain('function fgPreload(id)')
    expect(page).toContain('if(fgNext&&fgNextId===m.assetId){fgVid=fgNext;')
    expect(page.indexOf('fgPreload(nextVid);')).toBeGreaterThan(page.indexOf('  syncMedia(o.media);\n'))
  })
})

describe('Round 149: the stream’s camera on other computers', () => {
  const page = outputPage('n')
  it('a refused camera mode is asked again in the camera’s own mode', () => {
    expect(page).toContain("e.name==='OverconstrainedError'||e.name==='NotReadableError'||e.name==='AbortError'")
  })
  it('a camera that stopped sending is opened again after a pause, and every try is counted in the log', () => {
    expect(page).toContain('camHoldUntil=Date.now()+1500')
    expect(page).toContain("if(key===camKey||Date.now()<camHoldUntil)return;")
    expect(page).toContain("if(camFails===1||camFails%12===0)camSay(")
    expect(page).toContain("(after '+camFails+' tries)")
  })
  it('the camera’s real picture rate goes to the log', () => {
    expect(page).toContain("camSay(camText('Stream camera'")
  })
})

describe('Round 149: phone remote on 2.4 and 5 GHz Wi-Fi', () => {
  const EN = `There is 1 interface on the system:

    Name                   : Wi-Fi
    Description            : Intel(R) Wi-Fi 6 AX201 160MHz
    State                  : connected
    SSID                   : Church 5G
    BSSID                  : aa:bb:cc:dd:ee:ff
    Network type           : Infrastructure
    Radio type             : 802.11ax
    Authentication         : WPA2-Personal
    Band                   : 5 GHz
    Channel                : 44
    Receive rate (Mbps)    : 1201
    Signal                 : 92%
`
  const DE = `    Name                   : WLAN
    SSID                   : Kirche
    Funktyp                : 802.11n
    Kanal                  : 6
    Signal                 : 80%
`
  it('reads the Wi-Fi band and channel in any Windows language', () => {
    expect(parseWifi(EN)).toEqual({ ssid: 'Church 5G', band: '5 GHz', channel: 44, radio: '802.11ax' })
    expect(parseWifi(DE)).toEqual({ ssid: 'Kirche', band: '2.4 GHz', channel: 6, radio: '802.11n' })
    expect(parseWifi('The Wireless AutoConfig Service (wlansvc) is not running.')).toBeNull()
    expect(wifiLine(parseWifi(EN)!)).toBe('“Church 5G” on 5 GHz (channel 44, 802.11ax)')
  })
  const raw = (x: Partial<NetCheckRaw> = {}): NetCheckRaw => ({ platform: 'win32', server: { running: true, host: '0.0.0.0', port: 8686 }, selfTest: true, adapters: [{ name: 'Wi-Fi', address: '192.168.0.180', netmask: '255.255.255.0', vpn: false }], firewall: { supported: true, status: 'ok', closed: [], networks: ['Private'], checkedAt: 0 }, ...x })
  it('the check names the band, and the isolation advice says routers set it per band', () => {
    const f = netFindings(raw({ win: { profiles: [], nets: [], firewalls: [], wifi: parseWifi(EN) }, phone: { ip: '192.168.0.23', route: '192.168.0.180', ping: false } }))
    expect(f.find((x) => x.id === 'wifi')?.text).toContain('on 5 GHz (channel 44')
    expect(f.find((x) => x.id === 'isolated')?.text).toContain('once per band (2.4 GHz and 5 GHz)')
    const other = netFindings(raw({ phone: { ip: '192.168.1.23', route: null, ping: false } }))
    expect(other.find((x) => x.id === 'otherNet')?.text).toContain('5 GHz Wi-Fi')
  })
  it('a change of network is written to the log with the new address and the check, at once', () => {
    const s = src('src/main/ipc.ts')
    expect(s).toContain("'Network changed: phone remote'")
    expect(s).toContain('const netWatch = setInterval(')
    expect(src('src/main/netcheck.ts')).toContain('netsh wlan show interfaces')
  })
})

describe('round 149: the copy of a live camera is never an empty box', () => {
  it('lays the still of the last picture under the live copy', () => {
    const s = readFileSync(join(__dirname, '../src/main/web/pages.ts'), 'utf8')
    expect(s).toContain("if(liveCam&&o.srcObject){n.style.position=k.style.position='absolute';n.style.inset=k.style.inset='0';k.parentNode.insertBefore(n,k);")
  })
})
