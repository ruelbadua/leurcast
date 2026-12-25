import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import vm from 'node:vm'
import { deskPage } from '../src/main/web/deskPage'
import { remotePage } from '../src/main/web/pages'
import { parseOutline, parseRemoteCommand } from '../src/shared/remote'
import { commandPermission } from '../src/shared/remoteUsers'
import { deviceChoice, deviceLockOf, isDeviceName, isMixChange, withMix } from '../src/shared/deskSound'
import { DEFAULT_MIX, mixOf } from '../src/shared/streamMix'

const src = (p: string): string => readFileSync(join(__dirname, '..', p), 'utf8')
const scripts = (html: string): string[] => [...html.matchAll(/<script nonce="[^"]*">([\s\S]*?)<\/script>/g)].map((m) => m[1])
const desk = deskPage('N', 'Church')
const remote = remotePage('N', 'Church')

describe('Round 159: the stream sound box on the desk', () => {
  it('streamMix takes one channel with a whole-dB level in range and/or a mute', () => {
    expect(parseRemoteCommand({ type: 'streamMix', source: 'mic', db: -6 })).toEqual({ type: 'streamMix', source: 'mic', db: -6 })
    expect(parseRemoteCommand({ type: 'streamMix', source: 'music', muted: true })).toEqual({ type: 'streamMix', source: 'music', muted: true })
    expect(parseRemoteCommand({ type: 'streamMix', source: 'camera', db: 12, muted: false })).toEqual({ type: 'streamMix', source: 'camera', db: 12, muted: false })
    for (const bad of [{ source: 'mic' }, { source: 'mic', db: 13 }, { source: 'mic', db: -31 }, { source: 'mic', db: 1.5 }, { source: 'mic', db: '3' },
      { source: 'mic', muted: 'yes' }, { source: 'speaker', db: 0 }, { db: 0 }]) expect(parseRemoteCommand({ type: 'streamMix', ...bad })).toBeNull()
    expect(isMixChange('video', undefined, true)).toBe(true)
  })
  it('streamMic takes a device name as the stream settings accept it, or none', () => {
    expect(parseRemoteCommand({ type: 'streamMic', device: 'Microphone (USB Audio)' })).toEqual({ type: 'streamMic', device: 'Microphone (USB Audio)' })
    expect(parseRemoteCommand({ type: 'streamMic', device: '' })).toEqual({ type: 'streamMic', device: '' })
    expect(parseRemoteCommand({ type: 'streamMic', device: 'a"b' })).toBeNull()
    expect(parseRemoteCommand({ type: 'streamMic', device: 'a\nb' })).toBeNull()
    expect(parseRemoteCommand({ type: 'streamMic', device: 'x'.repeat(201) })).toBeNull()
    expect(parseRemoteCommand({ type: 'streamMic' })).toBeNull()
    expect(isDeviceName('x'.repeat(200))).toBe(true)
  })
  it('both need the stream permission, and the Control API follows the stream switch for them', () => {
    expect(commandPermission({ type: 'streamMix', source: 'mic', db: 0 })).toBe('stream')
    expect(commandPermission({ type: 'streamMic', device: '' })).toBe('stream')
    expect(src('src/main/webServer.ts')).toMatch(/cmd\.type === 'streamMix' \|\| cmd\.type === 'streamMic'\) && !this\.deps\.network\(\)\.allowStream/)
  })
  it('a level change keeps the other channels and the range; mute alone keeps the level', () => {
    const m = mixOf({})
    const a = withMix(m, 'mic', 5)
    expect(a.mic).toEqual({ db: 5, muted: m.mic.muted })
    expect(a.video).toEqual(m.video)
    expect(withMix(m, 'mic', 99).mic.db).toBe(12)
    expect(withMix(a, 'mic', undefined, true).mic).toEqual({ db: 5, muted: true })
    expect(mixOf({ mix: withMix(DEFAULT_MIX as never, 'music', -10) }).music.db).toBe(-10)
  })
  it('the device changes only to one the main computer has; Round 163: also while live, except during a recording with its own encoder', () => {
    expect(deviceLockOf('idle', 'idle')).toBeNull()
    expect(deviceLockOf('error', 'error')).toBeNull()
    for (const s of ['starting', 'live', 'reconnecting', 'stopping']) expect(deviceLockOf(s, 'idle')).toBeNull() // the encoder's sound restarts
    for (const r of ['starting', 'recording', 'stopping']) expect(deviceLockOf('idle', r)).toBeNull() // a program recording follows the encoder
    // Round 165: a recording with its own size and quality switches too (in a new part); only its last seconds lock the choice
    for (const r of ['starting', 'recording']) expect(deviceLockOf('idle', r, true)).toBeNull()
    expect(deviceLockOf('idle', 'stopping', true)).toMatch(/being finished/)
    expect(deviceChoice('Mic A', ['Mic A', 'Mic B'])).toEqual({ ok: true })
    expect(deviceChoice('', [])).toEqual({ ok: true })
    expect(deviceChoice('Mic C', ['Mic A']).ok).toBe(false)
  })
  it('the main process changes the same stream settings as the Streaming page (no new streaming code)', () => {
    const net = src('src/main/network.ts')
    expect(net).toMatch(/case 'streamMix': \{[\s\S]{0,300}this\.d\.settings\.set\('stream', \{ \.\.\.cfg, mix: withMix\(mixOf\(cfg\), cmd\.source, cmd\.db, cmd\.muted\) \}\)/)
    expect(net).toMatch(/case 'streamMic': \{[\s\S]{0,200}const lock = deviceLockOf\(this\.d\.stream\.get\(\)\.state, this\.d\.record\.get\(\)\.state, this\.d\.record\.opensDevice\?\.\(\) \?\? false\)\s+if \(lock\) throw new Error\(lock\)/)
    expect(net).toMatch(/deviceChoice\(cmd\.device, list\)/)
    expect(net).toContain('sound: { mix: mixOf(cfg), device: cfg.audioDevice, deviceLock: deviceLockOf(s.state, r.state, this.d.record.opensDevice?.() ?? false), mic: ')
    // the device list is ffmpeg's on the main computer, kept 30 s, one run at a time
    expect(net).toMatch(/now - this\.devicesMemo\.at < 30_000/)
    expect(net).toMatch(/if \(!this\.devicesRun\)/)
    expect(src('src/main/index.ts')).toMatch(/listSoundDevices: async \(\) => \{ const p = findFfmpeg\(settings\.get\('stream'\)\.ffmpegPath\); return p \? listAudioInputs\(p\) : \[\] \}/) // Round 163: Linux (PulseAudio) lists its inputs too
    // the stream engine is not touched: the existing settings hook applies the mix
    expect(src('src/main/index.ts')).toContain("if (key === 'stream') { streamController.mixChanged(mixOf(settings.get('stream')), settings.get('stream').micDelayMs ?? 0); streamController.deviceChanged(settings.get('stream').audioDevice); recorder.deviceChanged(settings.get('stream').audioDevice); network.pushOutput() }")
  })
  it('the device list is a desk route for a signed-in desk with the stream permission', () => {
    const ws = src('src/main/webServer.ts')
    expect(ws).toMatch(/path === '\/api\/desk\/sound' && method === 'GET'[\s\S]{0,500}pairing\.deviceOf\(this\.bearer\(req\)\)[\s\S]{0,200}WebServer\.can\(a, 'stream'\)/)
  })
  it('the desk shows four channels, the device picker and asks for the list only when the Streaming tab is open', () => {
    for (const id of ['sndBox', 'snd-rows', 'snd-dev', 'snd-find', 'snd-use', 'snd-devnote']) expect(desk).toContain(`id="${id}"`)
    expect(desk).toContain("var SND=[['mic','Sound desk / microphone'],['video','Video sound'],['music','Background music'],['camera','Camera microphone']]")
    expect(desk).toContain("cmd({type:'streamMix',source:x[0],db:Math.max(-30,l.db-1)})")
    expect(desk).toContain("cmd({type:'streamMix',source:x[0],muted:!l.muted})")
    expect(desk).toContain("cmd({type:'streamMic',device:v})")
    expect(desk).toContain("if(sndList===null&&!sndAsked&&ok&&tab==='stream'){sndAsked=true;sndDevices(false)}")
    expect(desk).toContain("$('snd-use').disabled=!ok||!!m.deviceLock||!changed")
  })
})

describe('Round 159: the countdown runs on the desk\'s live card', () => {
  it('the outline marks countdown items (checked: only true passes)', () => {
    const look = (x: unknown) => x !== undefined
    expect(parseOutline([{ id: 'a', label: '', group: '', text: '', countdown: true }])?.[0].countdown).toBe(true)
    expect(parseOutline([{ id: 'a', label: '', group: '', text: '', countdown: 'yes' }], look)?.[0]).not.toHaveProperty('countdown')
    expect(src('src/renderer/src/operator/remoteOutlineSync.ts')).toContain('...(s.countdown ? { countdown: true as const } : {})')
  })
  it('the live countdown card shows the Countdown screen timer, kept current on every update', () => {
    expect(desk).toContain("if(sl.countdown&&id===active){var cl=mk('div','cdl',cdText(),th);cl.id='cdLive'}")
    expect(desk).toContain("return x.id==='cd:main'")
    expect(desk).toContain('renderSound();tickCountdown();')
  })
})

describe('Round 159: Vimeo pictures in previews', () => {
  it('the shared thumbnail code asks Vimeo\'s oEmbed once per video and uses only i.vimeocdn.com pictures', () => {
    for (const page of [desk, remote]) {
      expect(page).toContain("fetch('https://vimeo.com/api/oembed.json?width=640&url='+encodeURIComponent('https://vimeo.com/'+ref)")
      expect(page).toContain("v.indexOf('https://i.vimeocdn.com/')===0")
      expect(page).toContain("credentials:'omit'")
    }
  })
  it('the pages that show thumbnails let exactly these in (the output page does not)', () => {
    const ws = src('src/main/webServer.ts')
    expect(ws).toContain("img-src 'self' data:${ytPictures ? ' https://i.ytimg.com https://i.vimeocdn.com' : ''}")
    expect(ws).toContain("connect-src 'self'${ytPictures ? ' https://vimeo.com' : ''};")
  })
  it('vmRef reads the usual Vimeo addresses and nothing else', () => {
    const m = /function vmRef\(u\)\{[\s\S]*?\}catch\(x2\)\{\}return ''\}/.exec(remote)
    expect(m).not.toBeNull()
    const ctx: { vmRef?: (u: string) => string; URL: typeof URL } = { URL }
    vm.runInNewContext(m![0] + ';this.vmRef=vmRef', ctx)
    const f = ctx.vmRef!
    expect(f('https://vimeo.com/76979871')).toBe('76979871')
    expect(f('https://www.vimeo.com/76979871/abcdef1234')).toBe('76979871/abcdef1234')
    expect(f('https://player.vimeo.com/video/76979871?h=abcdef1234')).toBe('76979871/abcdef1234')
    expect(f('https://vimeo.com/channels/staffpicks/76979871')).toBe('76979871')
    expect(f('https://vimeo.com/about')).toBe('')
    expect(f('https://evil.example/76979871')).toBe('')
    expect(f('https://vimeo.com.evil.example/76979871')).toBe('')
    expect(f('not a url')).toBe('')
  })
})

describe('Round 159: the pages still run', () => {
  it('every script on the desk and the phone remote compiles', () => {
    for (const s of [...scripts(desk), ...scripts(remote)]) expect(() => new vm.Script(s)).not.toThrow()
  })
  it('the desk script template has no backslashes', () => {
    const t = src('src/main/web/deskPage.ts')
    const js = t.slice(t.indexOf('<script nonce'), t.lastIndexOf('</script>'))
    expect(js.includes('\\')).toBe(false)
  })
})
