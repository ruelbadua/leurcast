import { describe, expect, it } from 'vitest'
import {
  alignOnScreen, areCustomDesigns, cdTimeText, cdVisible, clampElementBox, copyDesign, customDesignId, findCustomDesign, isCustomDesign, MAX_ELEMENTS,
  newDesign, newElement, STARTER_DESIGNS, timerBoxText, CUSTOM_PREFIX
} from '../src/shared/countdownCustom'
import { cleanScreenName, DEFAULT_SCREEN_NAMES, isScreenNames, screenName, screenTitle } from '../src/shared/screenNames'
import {
  addInputCall, buildVmixState, DEFAULT_VMIX, findLeurCastInput, isVmixHost, isVmixSettings, isVmixStreamAction, parseVmixXml, vmixCall, vmixError, vmixUrl,
  type VmixSettings
} from '../src/shared/vmix'
import { VmixLink } from '../src/main/vmix'
import { parseRemoteCommand } from '../src/shared/remote'
import { commandPermission } from '../src/shared/remoteUsers'
import { commandFromPath } from '../src/shared/controlApi'
import { describeAction, isMacroAction, planMacro } from '../src/shared/macros'
import { validateSetting } from '../src/shared/validate'
import { fullDesign, isRemoteDesign, DEFAULT_REMOTE_DESIGN } from '../src/shared/remoteDesign'

const XML = `<vmix><version>27.0.0.49</version><edition>HD</edition>
<inputs>
<input key="aaaa-1111" number="1" type="Capture" title="Camera 1" state="Running">Camera 1</input>
<input key="bbbb-2222" number="2" type="Browser" title="LeurCast" state="Running">LeurCast</input>
<input key="cccc-3333" number="3" type="Video" title="Intro &amp; walk-in.mp4" state="Paused">Intro</input>
</inputs>
<overlays><overlay number="1">2</overlay><overlay number="2" /><overlay number="3" /><overlay number="4" /></overlays>
<preview>3</preview><active>1</active><fadeToBlack>False</fadeToBlack>
<streaming>True</streaming><recording>False</recording></vmix>`

const ON: VmixSettings = { ...DEFAULT_VMIX, enabled: true }

describe('Round 58: custom countdown designs', () => {
  it('starter designs, new designs and copies are valid', () => {
    expect(STARTER_DESIGNS.length).toBeGreaterThanOrEqual(5)
    expect(areCustomDesigns(STARTER_DESIGNS)).toBe(true)
    for (const d of STARTER_DESIGNS) expect(d.elements.some((e) => e.kind === 'timer')).toBe(true)
    const d = newDesign('Sunday')
    expect(isCustomDesign(d)).toBe(true)
    const c = copyDesign(d)
    expect(c.id).not.toBe(d.id)
    expect(c.name).toBe('Sunday copy')
    expect(c.elements.map((e) => e.id)).not.toEqual(d.elements.map((e) => e.id))
    expect(areCustomDesigns([d, d])).toBe(false) // the same id twice
  })

  it('refuses broken designs', () => {
    const d = newDesign('X')
    expect(isCustomDesign({ ...d, name: '' })).toBe(false)
    expect(isCustomDesign({ ...d, elements: [{ ...newElement('text'), size: 500 }] })).toBe(false)
    expect(isCustomDesign({ ...d, elements: [{ ...newElement('text'), color: 'red; background:url(x)' }] })).toBe(false)
    expect(isCustomDesign({ ...d, elements: Array.from({ length: MAX_ELEMENTS + 1 }, () => newElement('text')) })).toBe(false)
    expect(isCustomDesign({ ...d, background: { ...d.background, kind: 'video' } })).toBe(false)
  })

  it('finds a design by its custom: id, and the countdown setting accepts it', () => {
    const d = newDesign('Mine')
    expect(customDesignId(`${CUSTOM_PREFIX}${d.id}`)).toBe(d.id)
    expect(customDesignId('neon-pulse')).toBeNull()
    expect(findCustomDesign([d], `${CUSTOM_PREFIX}${d.id}`)?.name).toBe('Mine')
    expect(findCustomDesign([d], 'custom:gone')).toBeUndefined()
    expect(validateSetting('countdownDesigns', [d]).ok).toBe(true)
    expect(validateSetting('countdownDesigns', [{ ...d, elements: 'x' }]).ok).toBe(false)
  })

  it('writes the time in every format', () => {
    expect(cdTimeText(65_000, 'auto')).toBe('1:05')
    expect(cdTimeText(3_725_000, 'auto')).toBe('1:02:05')
    expect(cdTimeText(65_000, 'mm:ss')).toBe('01:05')
    expect(cdTimeText(3_725_000, 'mm:ss')).toBe('62:05')
    expect(cdTimeText(65_000, 'h:mm:ss')).toBe('0:01:05')
    expect(cdTimeText(65_000, 'minutes')).toBe('01')
    expect(cdTimeText(65_000, 'seconds')).toBe('05')
    expect(cdTimeText(65_000, 'words')).toBe('1 min 5 sec')
    expect(cdTimeText(64_200, 'auto')).toBe('1:05') // counting down rounds up, so 0:00 is only at zero
    expect(cdTimeText(-5_000, 'auto')).toBe('-0:05') // overtime
    expect(cdTimeText(0, 'auto')).toBe('0:00')
  })

  it('puts the time in a timer box’s words and shows boxes at the right moment', () => {
    expect(timerBoxText({ text: 'Starting in {time}', format: 'auto' }, '4:59')).toBe('Starting in 4:59')
    expect(timerBoxText({ text: '', format: 'auto' }, '4:59')).toBe('4:59')
    expect(timerBoxText({ text: 'Left:', format: 'auto' }, '4:59')).toBe('Left: 4:59')
    expect(cdVisible({ hidden: false, when: 'always' }, true)).toBe(true)
    expect(cdVisible({ hidden: true, when: 'always' }, false)).toBe(false)
    expect(cdVisible({ hidden: false, when: 'ended' }, false)).toBe(false)
    expect(cdVisible({ hidden: false, when: 'running' }, true)).toBe(false)
  })

  it('keeps boxes on the screen and lines them up', () => {
    expect(clampElementBox({ x: 95, y: -5, w: 20, h: 10 })).toEqual({ x: 80, y: 0, w: 20, h: 10 })
    expect(clampElementBox({ x: 0, y: 0, w: 0.2, h: 300 })).toEqual({ x: 0, y: 0, w: 1, h: 100 })
    expect(alignOnScreen({ x: 3, y: 7, w: 40, h: 20 }, 'hcenter')).toEqual({ x: 30, y: 7 })
    expect(alignOnScreen({ x: 3, y: 7, w: 40, h: 20 }, 'vcenter')).toEqual({ x: 3, y: 40 })
    expect(alignOnScreen({ x: 3, y: 7, w: 40, h: 20 }, 'right')).toEqual({ x: 60, y: 7 })
    expect(alignOnScreen({ x: 3, y: 7, w: 40, h: 20 }, 'bottom')).toEqual({ x: 3, y: 80 })
  })
})

describe('Round 58: screen names', () => {
  it('validates, tidies and shows names', () => {
    expect(isScreenNames(DEFAULT_SCREEN_NAMES)).toBe(true)
    expect(isScreenNames({ audience: 'Main projector', stage: 'Band monitor', output2: 'Lobby TV #2' })).toBe(true)
    expect(isScreenNames({ audience: '<b>x</b>', stage: '', output2: '' })).toBe(false)
    expect(isScreenNames({ audience: 'x'.repeat(41), stage: '', output2: '' })).toBe(false)
    expect(isScreenNames({ audience: '', stage: '' })).toBe(false)
    expect(cleanScreenName('  Main   <projector>  ')).toBe('Main projector ')
    expect(screenName({ audience: 'Main projector' }, 'audience')).toBe('Main projector')
    expect(screenName({ audience: '  ' }, 'audience')).toBe('Audience Display')
    expect(screenName(undefined, 'output2')).toBe('Second Screen')
    expect(screenTitle({ stage: 'Band monitor' }, 'stage')).toBe('Band monitor (Stage Display)')
    expect(validateSetting('screenNames', { audience: 'Main', stage: '', output2: '' }).ok).toBe(true)
    expect(validateSetting('screenNames', { audience: 'Main' }).ok).toBe(false)
  })
})

describe('Round 58: vMix', () => {
  it('validates settings and addresses', () => {
    expect(isVmixSettings(DEFAULT_VMIX)).toBe(true)
    expect(isVmixSettings({ ...DEFAULT_VMIX, host: 'http://evil/' })).toBe(false)
    expect(isVmixSettings({ ...DEFAULT_VMIX, port: 70000 })).toBe(false)
    expect(isVmixSettings({ ...DEFAULT_VMIX, overlay: 5 })).toBe(false)
    expect(isVmixSettings({ ...DEFAULT_VMIX, username: 'a:b' })).toBe(false)
    expect(isVmixHost('studio-pc.local')).toBe(true)
    expect(isVmixHost('192.168.1.20')).toBe(true)
    expect(isVmixHost('a b')).toBe(false)
    expect(validateSetting('vmix', DEFAULT_VMIX).ok).toBe(true)
    expect(validateSetting('vmix', { ...DEFAULT_VMIX, host: 'x/y' }).ok).toBe(false)
  })

  it('reads vMix’s status XML', () => {
    const st = parseVmixXml(XML)!
    expect(st.version).toBe('27.0.0.49')
    expect(st.edition).toBe('HD')
    expect(st.inputs).toHaveLength(3)
    expect(st.inputs[2].title).toBe('Intro & walk-in.mp4')
    expect(st.active).toBe(1)
    expect(st.preview).toBe(3)
    expect(st.overlays).toEqual([2, null, null, null])
    expect(st.streaming).toBe(true)
    expect(st.recording).toBe(false)
    expect(parseVmixXml('<html>not vmix</html>')).toBeNull()
    expect(parseVmixXml(42)).toBeNull()
    expect(findLeurCastInput(st, 'leurcast')?.key).toBe('bbbb-2222')
    expect(findLeurCastInput(st, 'Lyrics')).toBeNull()
  })

  it('builds the functions and addresses', () => {
    expect(vmixCall('cut', ON, null)).toEqual({ fn: 'Cut', params: {} })
    expect(vmixCall('fade', ON, null)).toEqual({ fn: 'Fade', params: { Duration: '500' } })
    expect(vmixCall('overlayToggle', { ...ON, overlay: 2 }, 'k')).toEqual({ fn: 'OverlayInput2', params: { Input: 'k' } })
    expect(vmixCall('overlayOff', ON, null)).toEqual({ fn: 'OverlayInput1Out', params: {} })
    expect(vmixCall('cueDeckToProgram', ON, 'k')).toEqual({ fn: 'ActiveInput', params: { Input: 'k' } })
    expect(() => vmixCall('cueDeckToPreview', ON, null)).toThrow(/Add LeurCast to vMix/)
    expect(vmixUrl(ON)).toBe('http://127.0.0.1:8088/api/')
    expect(vmixUrl(ON, addInputCall('http://192.168.1.5:7878/output?key=ab&mode=x'))).toBe('http://127.0.0.1:8088/api/?Function=AddInput&Value=Browser%7Chttp%3A%2F%2F192.168.1.5%3A7878%2Foutput%3Fkey%3Dab%26mode%3Dx')
    expect(() => vmixUrl({ host: 'a/b', port: 1 })).toThrow()
    expect(isVmixStreamAction('startStreaming')).toBe(true)
    expect(isVmixStreamAction('cut')).toBe(false)
  })

  it('turns the status into what the buttons show', () => {
    const st = parseVmixXml(XML)
    const s = buildVmixState(ON, st, null)
    expect(s).toMatchObject({ connected: true, input: { number: 2, title: 'LeurCast' }, overlayOn: true, onProgram: false, program: 'Camera 1', previewTitle: 'Intro & walk-in.mp4', streaming: true })
    expect(buildVmixState({ ...ON, overlay: 2 }, st, null).overlayOn).toBe(false)
    expect(buildVmixState(DEFAULT_VMIX, st, null).enabled).toBe(false)
    expect(buildVmixState(ON, null, 'nope')).toMatchObject({ enabled: true, connected: false, error: 'nope' })
  })

  it('explains errors in plain words', () => {
    expect(vmixError(null, 401)).toMatch(/password/)
    expect(vmixError(Object.assign(new Error('fetch failed'), { cause: { code: 'ECONNREFUSED' } }))).toMatch(/Web Controller/)
    expect(vmixError(new Error('The operation was aborted due to timeout'))).toMatch(/in time/)
  })

  it('VmixLink polls, runs actions, adds LeurCast as an input and follows the stream switch', async () => {
    let xml = XML.replace(/<input key="bbbb-2222"[^\n]*\n/, '') // LeurCast is not in vMix yet
    const calls: string[] = []
    const auths: (string | null)[] = []
    const fetch = (async (u: string, o?: RequestInit) => {
      const url = new URL(u)
      calls.push(url.search)
      auths.push(new Headers(o?.headers).get('authorization'))
      expect(o?.redirect).toBe('error')
      const fn = url.searchParams.get('Function')
      if (fn === 'AddInput') xml = xml.replace('</inputs>', '<input key="new-9" number="4" type="Browser" title="output">output</input></inputs>')
      if (fn === 'SetInputName') xml = xml.replace('title="output"', `title="${url.searchParams.get('Value')}"`)
      return new Response(fn ? 'Function completed successfully.' : xml, { status: 200 })
    }) as typeof globalThis.fetch
    let settings: VmixSettings = { ...ON, username: 'op' }
    let allow = false
    const states: unknown[] = []
    const link = new VmixLink({ settings: () => settings, password: () => 'pw', pageUrl: () => 'http://127.0.0.1:7878/output?key=abc', allowStream: () => allow, emit: (s) => states.push(s), fetch, pollMs: 60_000 })
    expect((await link.refresh()).connected).toBe(true)
    expect(auths[0]).toBe(`Basic ${Buffer.from('op:pw').toString('base64')}`)
    expect(link.state().input).toBeNull()
    await expect(link.run('overlayToggle')).rejects.toThrow(/Add LeurCast/)
    const after = await link.addInput()
    expect(after.input).toEqual({ number: 4, title: 'LeurCast' })
    expect(calls.some((c) => c.includes('Function=AddInput') && c.includes('Browser%7Chttp'))).toBe(true)
    expect(calls.some((c) => c.includes('Function=SetInputName') && c.includes('Input=new-9') && c.includes('Value=LeurCast'))).toBe(true)
    await link.run('overlayToggle')
    expect(calls.at(-2)).toBe('?Function=OverlayInput1&Input=new-9')
    // Phones and the Control API follow the stream switch; the operator does not.
    await expect(link.run('startStreaming', true)).rejects.toThrow(/turned off/)
    await link.run('startStreaming')
    allow = true
    await link.run('stopRecording', true)
    expect(calls.filter((c) => c.startsWith('?Function=Start') || c.startsWith('?Function=Stop'))).toEqual(['?Function=StartStreaming', '?Function=StopRecording'])
    expect(states.length).toBeGreaterThan(0)
    settings = { ...settings, enabled: false }
    await expect(link.run('cut')).rejects.toThrow(/not turned on/)
    link.dispose()
  })

  it('VmixLink reports an address that is not vMix, and test connection uses the typed password', async () => {
    const auths: (string | null)[] = []
    const fetch = (async (_u: string, o?: RequestInit) => { auths.push(new Headers(o?.headers).get('authorization')); return new Response('<html>router</html>') }) as typeof globalThis.fetch
    const link = new VmixLink({ settings: () => ON, password: () => '', pageUrl: () => null, fetch, pollMs: 60_000 })
    const st = await link.refresh()
    expect(st.connected).toBe(false)
    expect(st.error).toMatch(/not like vMix/)
    await expect(link.check(ON, 'secret')).rejects.toThrow(/not like vMix/)
    expect(auths.at(-1)).toBe(`Basic ${Buffer.from(':secret').toString('base64')}`)
    await expect(link.addInput()).rejects.toThrow(/Web pages for OBS/)
    link.dispose()
  })

  it('phones, the Control API and macros can drive vMix, with the right permission', () => {
    expect(parseRemoteCommand({ type: 'vmix', action: 'cut' })).toEqual({ type: 'vmix', action: 'cut' })
    expect(parseRemoteCommand({ type: 'vmix', action: 'Cut' })).toBeNull()
    expect(parseRemoteCommand({ type: 'vmix', action: 'AddInput' })).toBeNull()
    expect(commandPermission({ type: 'vmix', action: 'overlayToggle' })).toBe('camera')
    expect(commandPermission({ type: 'vmix', action: 'startRecording' })).toBe('stream')
    expect(commandFromPath(['vmix', 'fade-to-black'])).toEqual({ type: 'vmix', action: 'fadeToBlack' })
    expect(commandFromPath(['vmix', 'overlayToggle'])).toEqual({ type: 'vmix', action: 'overlayToggle' })
    expect(commandFromPath(['vmix', 'nope'])).toBeNull()
    expect(isMacroAction({ type: 'vmix', action: 'cut' })).toBe(true)
    expect(isMacroAction({ type: 'vmix', action: 'rm' })).toBe(false)
    expect(describeAction({ type: 'vmix', action: 'fadeToBlack' })).toBe('vMix: Fade to black')
    const plan = planMacro({ id: 'm1', name: 'Cut', color: '#ffffff', actions: [{ type: 'vmix', action: 'cut' }] }, { looks: [], messages: [], props: [], timerIds: new Set(), stageLayoutIds: new Set(), audioPlaylistIds: new Set() })
    expect(JSON.stringify(plan)).toContain('"kind":"vmix"')
  })

  it('the phone remote design gets a vMix section, and old designs still load', () => {
    expect(DEFAULT_REMOTE_DESIGN.sections.some((s) => s.id === 'vmix')).toBe(true)
    const old = { ...DEFAULT_REMOTE_DESIGN, sections: DEFAULT_REMOTE_DESIGN.sections.filter((s) => s.id !== 'vmix') }
    expect(isRemoteDesign(old)).toBe(true)
    // Round 73: a missing section joins after the one before it in the default order (here Stream), not always at the end.
    const ids = fullDesign(old).sections.map((s) => s.id)
    expect(ids.indexOf('vmix')).toBe(ids.indexOf('stream') + 1)
  })
})
