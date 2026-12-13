import { createHash } from 'node:crypto'
import { afterEach, describe, expect, it } from 'vitest'
import {
  buildObsState, DEFAULT_OBS, isObsHost, isObsSettings, obsAuth, obsError, obsRequestError, obsRequests, obsUrl, parseObsCommand, parseObsMessage,
  readHello, readSceneList, type ObsSettings
} from '../src/shared/obs'
import { ObsLink, ObsSession, type WsFactory, type WsLike } from '../src/main/obs'
import { parseRemoteCommand } from '../src/shared/remote'
import { commandPermission } from '../src/shared/remoteUsers'
import { commandFromPath, controlStatus } from '../src/shared/controlApi'
import { describeAction, isMacroAction, planMacro } from '../src/shared/macros'
import { validateSetting } from '../src/shared/validate'
import { fullDesign, DEFAULT_REMOTE_DESIGN } from '../src/shared/remoteDesign'
import { startObsStandIn, type ObsStandIn } from './fixtures/obsStandIn.mjs'

const b64sha = (s: string): string => createHash('sha256').update(s, 'utf8').digest('base64')
const ws: WsFactory = (url) => new (globalThis as unknown as { WebSocket: new (u: string) => WsLike }).WebSocket(url)
const until = async (f: () => boolean, ms = 3000): Promise<void> => {
  const end = Date.now() + ms
  while (!f()) { if (Date.now() > end) throw new Error('timed out'); await new Promise((r) => setTimeout(r, 20)) }
}

describe('Round 59: OBS rules', () => {
  it('validates settings and addresses', () => {
    expect(isObsSettings(DEFAULT_OBS)).toBe(true)
    expect(validateSetting('obs', DEFAULT_OBS).ok).toBe(true)
    expect(validateSetting('obs', { ...DEFAULT_OBS, host: 'ws://evil/x' }).ok).toBe(false)
    expect(isObsSettings({ ...DEFAULT_OBS, port: 70000 })).toBe(false)
    expect(isObsSettings({ ...DEFAULT_OBS, sourceName: '' })).toBe(false)
    expect(isObsHost('obs-pc.local')).toBe(true)
    expect(isObsHost('a b')).toBe(false)
    expect(obsUrl({ host: '192.168.1.20', port: 4455 })).toBe('ws://192.168.1.20:4455')
    expect(() => obsUrl({ host: 'x/y', port: 4455 })).toThrow()
  })

  it('makes obs-websocket’s sign-in answer', () => {
    // base64(sha256(base64(sha256(password + salt)) + challenge)), as obs-websocket 5 documents
    const expected = b64sha(b64sha('secret' + 'salt==') + 'chal==')
    expect(obsAuth('secret', 'salt==', 'chal==', b64sha)).toBe(expected)
  })

  it('reads messages, Hello and the scene list', () => {
    expect(parseObsMessage('{"op":0,"d":{"rpcVersion":1}}')).toEqual({ op: 0, d: { rpcVersion: 1 } })
    expect(parseObsMessage('nope')).toBeNull()
    expect(parseObsMessage('{"op":"0","d":{}}')).toBeNull()
    expect(parseObsMessage('{"op":0,"d":[]}')).toBeNull()
    expect(readHello({ obsWebSocketVersion: '5.5.4', rpcVersion: 1, authentication: { challenge: 'c', salt: 's' } })).toEqual({ obsWebSocketVersion: '5.5.4', rpcVersion: 1, authentication: { challenge: 'c', salt: 's' } })
    expect(readHello({})).toBeNull()
    const l = readSceneList({ currentProgramSceneName: 'Camera', currentPreviewSceneName: null, scenes: [{ sceneName: 'Walk-in', sceneIndex: 0 }, { sceneName: 'Slides', sceneIndex: 1 }, { sceneName: 'Camera', sceneIndex: 2 }, { sceneName: 3, sceneIndex: 3 }] })
    expect(l).toEqual({ scenes: ['Camera', 'Slides', 'Walk-in'], program: 'Camera', preview: null })
  })

  it('turns actions into requests', () => {
    const ctx = { programScene: 'Camera', itemId: 7, itemOn: true, studioMode: false }
    expect(obsRequests({ action: 'sourceToggle' }, ctx)).toEqual([{ type: 'SetSceneItemEnabled', data: { sceneName: 'Camera', sceneItemId: 7, sceneItemEnabled: false } }])
    expect(obsRequests({ action: 'sourceOn' }, ctx)[0].data?.sceneItemEnabled).toBe(true)
    expect(() => obsRequests({ action: 'sourceOn' }, { ...ctx, itemId: null })).toThrow(/not in the scene/)
    expect(obsRequests({ action: 'programScene', scene: 'Slides' }, ctx)).toEqual([{ type: 'SetCurrentProgramScene', data: { sceneName: 'Slides' } }])
    expect(() => obsRequests({ action: 'transition' }, ctx)).toThrow(/Studio Mode/)
    expect(obsRequests({ action: 'transition' }, { ...ctx, studioMode: true })).toEqual([{ type: 'TriggerStudioModeTransition' }])
    expect(obsRequests({ action: 'startRecording' }, ctx)).toEqual([{ type: 'StartRecord' }])
    expect(parseObsCommand({ action: 'programScene' })).toBeNull()
    expect(parseObsCommand({ action: 'programScene', scene: 'Camera 1' })).toEqual({ action: 'programScene', scene: 'Camera 1' })
    expect(parseObsCommand({ action: 'sourceToggle', scene: 'ignored' })).toEqual({ action: 'sourceToggle' })
    expect(parseObsCommand({ action: 'SetSceneItemEnabled' })).toBeNull()
  })

  it('builds the state and explains errors in plain words', () => {
    const on: ObsSettings = { ...DEFAULT_OBS, enabled: true }
    expect(buildObsState(DEFAULT_OBS, null, null).enabled).toBe(false)
    expect(buildObsState(on, null, 'x')).toMatchObject({ enabled: true, connected: false, error: 'x' })
    const st = buildObsState(on, { obsVersion: '31.0.2', wsVersion: '5.5.4', scenes: ['A', 'B'], program: 'A', preview: 'B', studioMode: false, streaming: true, recording: false, item: { id: 1, on: true }, sourceExists: true }, null)
    expect(st).toMatchObject({ connected: true, program: 'A', preview: '', inScene: true, sourceOn: true, streaming: true })
    expect(obsError(null, 4009)).toMatch(/password/)
    expect(obsError(new Error('connect ECONNREFUSED'))).toMatch(/OBS did not answer/)
    expect(obsRequestError('SetCurrentProgramScene', { code: 600 })).toBe('OBS has no scene with that name.')
    expect(obsRequestError('StartStream', { code: 500 })).toBe('OBS is already streaming.')
  })
})

describe('Round 59: talking to a stand-in OBS', () => {
  let srv: ObsStandIn | null = null
  let link: ObsLink | null = null
  afterEach(async () => { link?.dispose(); link = null; await srv?.close(); srv = null })

  const makeLink = (s: Partial<ObsSettings>, password = '', allowStream = false) => {
    const settings: ObsSettings = { ...DEFAULT_OBS, enabled: true, port: srv!.port, ...s }
    const states: unknown[] = []
    link = new ObsLink({
      settings: () => settings, password: () => password, pageUrl: () => 'http://127.0.0.1:8686/output?key=abc', size: () => ({ width: 1920, height: 1080 }),
      allowStream: () => allowStream, emit: (st) => states.push(st), ws, pollMs: 100, retryMs: 100
    })
    return { settings, states }
  }

  it('signs in with a password and refuses a wrong one', async () => {
    srv = await startObsStandIn({ password: 'hunter2' })
    const good = new ObsSession(ws)
    await good.connect({ host: '127.0.0.1', port: srv.port }, 'hunter2')
    expect(await good.request('GetVersion')).toMatchObject({ obsVersion: '31.0.2' })
    good.close()
    const bad = new ObsSession(ws)
    await expect(bad.connect({ host: '127.0.0.1', port: srv.port }, 'nope')).rejects.toThrow(/refused the password/)
    const none = new ObsSession(ws)
    await expect(none.connect({ host: '127.0.0.1', port: srv.port }, '')).rejects.toThrow(/asks for a password/)
    expect(srv.seen).toContain('Identify (wrong password)')
  })

  it('reports when nothing answers', async () => {
    const s = new ObsSession(ws)
    await expect(s.connect({ host: '127.0.0.1', port: 1 }, '')).rejects.toThrow(/OBS did not answer|Could not reach OBS/)
  })

  it('follows OBS, adds LeurCast to the scene, toggles it, switches scenes and keeps the stream switch', async () => {
    srv = await startObsStandIn({ password: 'pw' })
    makeLink({}, 'pw')
    link!.apply()
    await until(() => link!.state().connected)
    expect(link!.state()).toMatchObject({ version: '31.0.2', scenes: ['Camera', 'Slides', 'Walk-in'], program: 'Camera', inScene: false, sourceExists: false })
    await expect(link!.run({ action: 'sourceToggle' })).rejects.toThrow(/not in the scene/)

    let st = await link!.addSource()
    expect(st).toMatchObject({ inScene: true, sourceOn: true, sourceExists: true })
    expect(srv.obs.created[0]).toMatchObject({ sceneName: 'Camera', inputName: 'LeurCast', inputKind: 'browser_source', inputSettings: { url: 'http://127.0.0.1:8686/output?key=abc', width: 1920, height: 1080 } })
    st = await link!.run({ action: 'sourceToggle' })
    expect(st.sourceOn).toBe(false)
    st = await link!.run({ action: 'sourceToggle' })
    expect(st.sourceOn).toBe(true)

    // another scene: LeurCast is not in it yet; adding reuses the source already in OBS
    st = await link!.run({ action: 'programScene', scene: 'Slides' })
    expect(st).toMatchObject({ program: 'Slides', inScene: false, sourceExists: true })
    st = await link!.addSource()
    expect(st.inScene).toBe(true)
    expect(srv.seen.some((x) => x.startsWith('CreateSceneItem'))).toBe(true)
    expect(srv.obs.created).toHaveLength(1)

    await expect(link!.run({ action: 'programScene', scene: 'Nope' })).rejects.toThrow(/no scene called/)
    await expect(link!.run({ action: 'transition' })).rejects.toThrow(/Studio Mode is off/)
    await expect(link!.run({ action: 'startStreaming' }, true)).rejects.toThrow(/turned off/)
    expect(srv.obs.streaming).toBe(false)
    st = await link!.run({ action: 'startStreaming' })
    expect(st.streaming).toBe(true)
    await expect(link!.run({ action: 'startStreaming' })).rejects.toThrow(/already streaming/)
  })

  it('a status read asked for during another read waits for a fresh one (Round 84: Start stream showed off on a slow computer)', async () => {
    srv = await startObsStandIn({ password: 'pw' })
    makeLink({}, 'pw')
    link!.apply()
    await until(() => link!.state().connected)
    for (let i = 0; i < 20; i++) {
      const going = link!.refresh() // a read in progress (as the timer or an OBS event starts one)
      srv.obs.streaming = !srv.obs.streaming // OBS changes while it is being read
      const want = srv.obs.streaming
      const st = await link!.refresh() // before: returned at once with the read from before the change
      expect(st.streaming).toBe(want)
      await going
    }
  })

  it('uses Studio Mode’s preview and transition', async () => {
    srv = await startObsStandIn({ studioMode: true })
    makeLink({})
    link!.apply()
    await until(() => link!.state().connected)
    expect(link!.state()).toMatchObject({ studioMode: true, program: 'Camera', preview: 'Slides' })
    let st = await link!.run({ action: 'previewScene', scene: 'Walk-in' })
    expect(st.preview).toBe('Walk-in')
    st = await link!.run({ action: 'transition' })
    expect(st).toMatchObject({ program: 'Walk-in', preview: 'Camera' })
  })

  it('reconnects when OBS comes back', async () => {
    srv = await startObsStandIn()
    makeLink({})
    link!.apply()
    await until(() => link!.state().connected)
    srv.drop()
    await until(() => !link!.state().connected)
    expect(link!.state().error).toMatch(/lost/)
    await until(() => link!.state().connected, 4000)
  })

  it('test connection uses the typed password and does not change the link', async () => {
    srv = await startObsStandIn({ password: 'typed' })
    makeLink({ enabled: false })
    expect(await link!.check({ ...DEFAULT_OBS, port: srv.port }, 'typed')).toEqual({ version: '31.0.2', scenes: 3 })
    await expect(link!.check({ ...DEFAULT_OBS, port: srv.port }, 'wrong')).rejects.toThrow(/password/)
    expect(link!.state().enabled).toBe(false)
  })
})

describe('Round 59: phones, Control API, macros and Companion status', () => {
  it('phones and the Control API can drive OBS, with the right permission', () => {
    expect(parseRemoteCommand({ type: 'obs', action: 'programScene', scene: 'Camera' })).toEqual({ type: 'obs', action: 'programScene', scene: 'Camera' })
    expect(parseRemoteCommand({ type: 'obs', action: 'programScene' })).toBeNull()
    expect(parseRemoteCommand({ type: 'obs', action: 'CreateInput' })).toBeNull()
    expect(commandPermission({ type: 'obs', action: 'sourceToggle' })).toBe('camera')
    expect(commandPermission({ type: 'obs', action: 'startStreaming' })).toBe('stream')
    expect(commandFromPath(['obs', 'source-toggle'])).toEqual({ type: 'obs', action: 'sourceToggle' })
    expect(commandFromPath(['obs', 'scene', 'Camera 1'])).toEqual({ type: 'obs', action: 'programScene', scene: 'Camera 1' })
    expect(commandFromPath(['obs', 'preview', 'Slides'])).toEqual({ type: 'obs', action: 'previewScene', scene: 'Slides' })
    expect(commandFromPath(['obs', 'scene'])).toBeNull()
    expect(commandFromPath(['obs', 'start-recording'])).toEqual({ type: 'obs', action: 'startRecording' })
  })

  it('macros run OBS steps', () => {
    expect(isMacroAction({ type: 'obs', action: 'programScene', scene: 'Camera' })).toBe(true)
    expect(isMacroAction({ type: 'obs', action: 'programScene' })).toBe(false)
    expect(describeAction({ type: 'obs', action: 'programScene', scene: 'Camera' })).toBe('OBS: Switch scene “Camera”')
    const plan = planMacro({ id: 'm', name: 'Cam', color: '#ffffff', actions: [{ type: 'obs', action: 'programScene', scene: 'Camera' }] }, { looks: [], messages: [], props: [], timerIds: new Set(), stageLayoutIds: new Set(), audioPlaylistIds: new Set() })
    expect(JSON.stringify(plan)).toContain('"kind":"obs"')
    expect(JSON.stringify(plan)).toContain('"scene":"Camera"')
  })

  it('the phone design gets an OBS section', () => {
    expect(DEFAULT_REMOTE_DESIGN.sections.some((s) => s.id === 'obs')).toBe(true)
    const old = { ...DEFAULT_REMOTE_DESIGN, sections: DEFAULT_REMOTE_DESIGN.sections.filter((s) => s.id !== 'obs') }
    expect(fullDesign(old).sections.at(-1)).toEqual({ id: 'obs', show: true })
  })

  it('the Control API status carries vMix and OBS for button feedback, only when linked', () => {
    const base = {
      live: { title: '', section: '', position: '', current: '', next: '', black: false, frozen: false, textCleared: false, hasLive: false },
      stream: { state: 'idle' }, record: { state: 'idle' }, macros: [], timers: [], messages: [], props: [], audio: { status: 'stopped', track: '' }
    }
    const plain = controlStatus(base as never)
    expect(plain.obs).toBeUndefined()
    expect(plain.vmix).toBeUndefined()
    const linked = controlStatus({
      ...base,
      obs: { enabled: true, connected: true, error: null, version: '31', scenes: ['A'], program: 'A', preview: '', studioMode: false, streaming: false, recording: true, inScene: true, sourceOn: true, sourceExists: true },
      vmix: { enabled: true, connected: true, error: null, version: '27', edition: '', streaming: true, recording: false, fadeToBlack: false, input: null, onProgram: false, onPreview: true, overlayOn: true, program: 'Cam', previewTitle: 'LeurCast', overlay: 1 }
    } as never)
    expect(linked.obs).toEqual({ connected: true, program: 'A', preview: '', scenes: ['A'], studioMode: false, sourceOn: true, streaming: false, recording: true })
    expect(linked.vmix).toMatchObject({ connected: true, program: 'Cam', preview: 'LeurCast', overlayOn: true, onPreview: true, streaming: true })
  })
})
