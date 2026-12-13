import { describe, expect, it, vi } from 'vitest'
import { commandFromPath } from '../src/shared/controlApi'

// A stand-in for Companion: records what the module defines, so the module's own class can run here (as in round54.test.ts).
vi.mock('@companion-module/base', () => {
  class InstanceBase {
    calls: Record<string, unknown[]> = {}
    rec(name: string, v: unknown): void { (this.calls[name] ??= []).push(v) }
    setActionDefinitions(v: unknown): void { this.rec('actions', v) }
    setFeedbackDefinitions(v: unknown): void { this.rec('feedbacks', v) }
    setVariableDefinitions(v: unknown): void { this.rec('variableDefs', v) }
    setVariableValues(v: unknown): void { this.rec('values', v) }
    setPresetDefinitions(s: unknown, p: unknown): void { this.rec('presets', { s, p }) }
    checkAllFeedbacks(): void { this.rec('check', 1) }
    updateStatus(s: string, m?: string): void { this.rec('status', [s, m]) }
    log(l: string, m: string): void { this.rec('log', [l, m]) }
  }
  return { InstanceBase, combineRgb: (r: number, g: number, b: number) => (r << 16) | (g << 8) | b, InstanceStatus: { Ok: 'ok', Connecting: 'connecting', Disconnected: 'disconnected', ConnectionFailure: 'connection_failure', BadConfig: 'bad_config', AuthenticationFailure: 'authentication_failure' } }
})

const STATUS = {
  app: 'LeurCast', api: 1,
  live: { title: '', section: '', position: '', current: '', next: '', black: false, frozen: false, textCleared: false, hasLive: false },
  stream: 'idle', record: 'idle', macros: [], timers: [], messages: [], props: [], stageLayouts: [], audio: { status: 'stopped', track: '' },
  vmix: { connected: true, program: 'Camera 1', preview: 'LeurCast', overlayOn: true, onProgram: false, onPreview: true, fadeToBlack: false, streaming: true, recording: false },
  obs: { connected: true, program: 'Camera', preview: 'Slides', scenes: ['Camera', 'Slides', 'Walk-in / Pre-roll'], studioMode: true, sourceOn: true, streaming: false, recording: true }
}
const LOGIC = '../tools/companion-module/src/logic.js'
const MAIN = '../tools/companion-module/src/main.js'
const pathParts = (p: string): string[] => p.split('?')[0].split('/').map(decodeURIComponent)

describe('Round 59: vMix and OBS in the Companion module', () => {
  it('every vMix and OBS button sends an address LeurCast accepts', async () => {
    const { ACTIONS } = await import(/* @vite-ignore */ LOGIC)
    const vmixOps = ['overlay-toggle', 'overlay-on', 'overlay-off', 'cue-deck-to-preview', 'cue-deck-to-program', 'cut', 'fade', 'fade-to-black', 'start-streaming', 'stop-streaming', 'start-recording', 'stop-recording']
    for (const op of vmixOps) expect(commandFromPath(pathParts(ACTIONS.vmix.path({ vmixOp: op }))), op).not.toBeNull()
    for (const op of ['source-toggle', 'source-on', 'source-off', 'transition', 'start-streaming', 'stop-streaming', 'start-recording', 'stop-recording'])
      expect(commandFromPath(pathParts(ACTIONS.obs.path({ obsOp: op }))), op).not.toBeNull()
    const scene = ACTIONS.obs_scene.path({ obsScene: 'Walk-in / Pre-roll', obsSceneTarget: 'program' })
    expect(scene).toBe('obs/scene/Walk-in%20%2F%20Pre-roll')
    expect(commandFromPath(pathParts(scene))).toEqual({ type: 'obs', action: 'programScene', scene: 'Walk-in / Pre-roll' })
    expect(commandFromPath(pathParts(ACTIONS.obs_scene.path({ obsScene: 'Slides', obsSceneTarget: 'preview' })))).toEqual({ type: 'obs', action: 'previewScene', scene: 'Slides' })
    expect(ACTIONS.obs_scene.path({})).toBeNull()
  })

  it('feedbacks, variables and scene choices follow LeurCast’s status', async () => {
    const { FEEDBACKS, variableValues, choices, listsKey } = await import(/* @vite-ignore */ LOGIC)
    expect(FEEDBACKS.vmix_overlay.test(STATUS)).toBe(true)
    expect(FEEDBACKS.vmix_preview.test(STATUS)).toBe(true)
    expect(FEEDBACKS.vmix_program.test(STATUS)).toBe(false)
    expect(FEEDBACKS.vmix_streaming.test(STATUS)).toBe(true)
    expect(FEEDBACKS.obs_source_on.test(STATUS)).toBe(true)
    expect(FEEDBACKS.obs_scene_program.test(STATUS, { obsScene: 'Camera' })).toBe(true)
    expect(FEEDBACKS.obs_scene_preview.test(STATUS, { obsScene: 'Slides' })).toBe(true)
    expect(FEEDBACKS.obs_scene_preview.test({ ...STATUS, obs: { ...STATUS.obs, studioMode: false } }, { obsScene: 'Slides' })).toBe(false)
    expect(FEEDBACKS.obs_recording.test(STATUS)).toBe(true)
    // without vMix or OBS linked nothing lights up and nothing breaks
    const plain = { ...STATUS, vmix: undefined, obs: undefined }
    for (const f of Object.values(FEEDBACKS) as { test: (s: unknown, o: unknown) => boolean }[]) expect(typeof f.test(plain, {})).toBe('boolean')
    expect(variableValues(STATUS)).toMatchObject({ vmix_program: 'Camera 1', vmix_preview: 'LeurCast', obs_program: 'Camera', obs_preview: 'Slides' })
    expect(variableValues(plain)).toMatchObject({ vmix_program: '', obs_program: '' })
    expect(choices(STATUS).obsScene).toEqual([{ id: 'Camera', label: 'Camera' }, { id: 'Slides', label: 'Slides' }, { id: 'Walk-in / Pre-roll', label: 'Walk-in / Pre-roll' }])
    expect(listsKey(STATUS)).not.toBe(listsKey(plain)) // the buttons are rebuilt when vMix or OBS appears
  })

  it('offers vMix and OBS presets only when LeurCast is linked to them', async () => {
    const Mod = (await import(/* @vite-ignore */ MAIN)).default
    const inst = new Mod()
    const calls = inst.calls as Record<string, any[]>
    inst.statusChanged({ ...STATUS, vmix: undefined, obs: undefined })
    let { p, s } = calls.presets.at(-1)
    expect(Object.keys(p).some((k) => k.startsWith('vmix_') || k.startsWith('obs'))).toBe(false)
    expect(s.map((x: { id: string }) => x.id)).not.toContain('obs')
    inst.statusChanged(STATUS)
    ;({ p, s } = calls.presets.at(-1))
    expect(s.map((x: { id: string }) => x.id)).toEqual(expect.arrayContaining(['vmix', 'obs']))
    expect(Object.keys(p)).toEqual(expect.arrayContaining(['vmix_overlay', 'vmix_cut', 'vmix_ftb', 'obs_source', 'obs_transition', 'obsscene_Camera']))
    expect(p.obsscene_Camera.feedbacks.map((f: { feedbackId: string }) => f.feedbackId)).toEqual(['obs_scene_preview', 'obs_scene_program'])
    expect(p.vmix_ftb.feedbacks[0].style.bgcolor).toBe((200 << 16))
    const actions = calls.actions.at(-1)
    expect(actions.obs_scene.options[0].choices.map((c: { id: string }) => c.id)).toEqual(['Camera', 'Slides', 'Walk-in / Pre-roll'])
    expect(calls.values.at(-1)).toMatchObject({ obs_program: 'Camera' })
  })
})
