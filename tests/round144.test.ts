import { describe, expect, it } from 'vitest'
import { parseRemoteCommand, type RemoteState } from '../src/shared/remote'
import { commandFromPath, controlStatus, parseControlMessage } from '../src/shared/controlApi'
import { commandAllowed, commandPermission } from '../src/shared/remoteUsers'
import { initialStreamProgram, reduceStreamProgram, remoteStreamContent, streamContentCommand, type StreamProgramState } from '../src/shared/streamProgram'
import { fullDesign, REMOTE_SECTIONS } from '../src/shared/remoteDesign'
import type { Slide } from '../src/shared/types'

const video: Slide = { id: 'v', text: '', background: '#000000', action: { type: 'playMedia', asset: { id: 4, kind: 'video', title: 'Intro' } } }
const promo: Slide = { id: 'p', text: 'Youth camp\nSaturday', label: 'Promo', background: '#203040' }
const info = (id: number) => (id === 4 ? { durMs: 10_000, title: 'Church intro' } : null)
const sent = (slide: Slide, now = 0): StreamProgramState => reduceStreamProgram(initialStreamProgram, { type: 'send', slide }, { now, videoInfo: info })

describe('Round 144: phone and Control API commands for what the stream shows', () => {
  it('parses stream content and stream send, and refuses anything else', () => {
    for (const op of ['follow', 'black', 'play', 'pause', 'playPause', 'restart', 'loop']) expect(parseRemoteCommand({ type: 'streamContent', op })).toEqual({ type: 'streamContent', op })
    expect(parseRemoteCommand({ type: 'streamContent', op: 'videoEnded' })).toBeNull()
    expect(parseRemoteCommand({ type: 'streamContent' })).toBeNull()
    expect(parseRemoteCommand({ type: 'streamSend', slideId: 'abc' })).toEqual({ type: 'streamSend', slideId: 'abc' })
    expect(parseRemoteCommand({ type: 'streamSend', slideId: '' })).toBeNull()
    expect(parseRemoteCommand({ type: 'streamSend', slideId: 'x'.repeat(141) })).toBeNull()
  })
  it('short addresses for Stream Deck buttons and Companion', () => {
    expect(commandFromPath(['stream-content', 'follow'])).toEqual({ type: 'streamContent', op: 'follow' })
    expect(commandFromPath(['stream-content', 'play-pause'])).toEqual({ type: 'streamContent', op: 'playPause' })
    expect(commandFromPath(['stream-content', 'nope'])).toBeNull()
    expect(commandFromPath(['stream-content'])).toBeNull()
    expect(commandFromPath(['stream-send', 'slide-7'])).toEqual({ type: 'streamSend', slideId: 'slide-7' })
    expect(parseControlMessage(JSON.stringify({ type: 'do', id: '1', path: 'stream-content/restart' }))).toMatchObject({ kind: 'run', command: { type: 'streamContent', op: 'restart' } })
  })
  it('needs the Screen permission, like black and the audience video', () => {
    expect(commandPermission({ type: 'streamContent', op: 'follow' })).toBe('screen')
    expect(commandPermission({ type: 'streamSend', slideId: 'a' })).toBe('screen')
    expect(commandAllowed({ type: 'streamContent', op: 'black' }, ['slides'])).toBe(false)
    expect(commandAllowed({ type: 'streamContent', op: 'black' }, ['screen'])).toBe(true)
    // Announce may start the audience video, but not change the stream
    expect(commandAllowed({ type: 'streamContent', op: 'play' }, ['announce'])).toBe(false)
  })
})

describe('Round 144: what a phone or button may do to the stream program', () => {
  it('follow always works; black and the video only while the stream shows its own content', () => {
    expect(streamContentCommand('follow', initialStreamProgram)).toEqual({ type: 'follow' })
    expect(streamContentCommand('black', initialStreamProgram)).toBeInstanceOf(Error)
    expect((streamContentCommand('play', initialStreamProgram) as Error).message).toMatch(/follows the audience screen/)
    const own = sent(promo)
    expect(streamContentCommand('black', own)).toEqual({ type: 'black' })
    expect((streamContentCommand('playPause', own) as Error).message).toMatch(/not playing a video/)
  })
  it('play / pause turns the stream video the other way', () => {
    let s = sent(video, 0)
    expect(streamContentCommand('playPause', s)).toEqual({ type: 'video', op: 'pause' })
    s = reduceStreamProgram(s, streamContentCommand('playPause', s) as never, { now: 3000 })
    expect(s.video?.playing).toBe(false)
    expect(streamContentCommand('playPause', s)).toEqual({ type: 'video', op: 'play' })
    expect(streamContentCommand('restart', s)).toEqual({ type: 'video', op: 'restart' })
    expect(streamContentCommand('loop', s)).toEqual({ type: 'video', op: 'loop' })
  })
  it('what the phone sees: follow, own content, black, own video with its place now', () => {
    expect(remoteStreamContent(initialStreamProgram, 0)).toEqual({ mode: 'follow', black: false, label: '', video: null })
    expect(remoteStreamContent(sent(promo), 0)).toEqual({ mode: 'own', black: false, label: 'Promo', video: null })
    const b = reduceStreamProgram(sent(promo), { type: 'black' }, { now: 0 })
    expect(remoteStreamContent(b, 0)).toMatchObject({ mode: 'own', black: true })
    expect(remoteStreamContent(sent(video, 1000), 4500)).toEqual({ mode: 'own', black: false, label: 'Church intro', video: { title: 'Church intro', playing: true, loop: false, positionMs: 3500, durationMs: 10_000 } })
  })
  it('the Control API status carries it in whole seconds (a button is told at most once a second)', () => {
    const base = { live: { title: '', section: '', position: '', current: '', next: '', black: false, frozen: false, textCleared: false, hasLive: false }, stream: { state: 'idle' }, record: { state: 'idle' }, macros: [], timers: [], messages: [], props: [], audio: { status: 'stopped', track: '' } } as unknown as RemoteState
    expect(controlStatus(base).streamContent).toBeUndefined()
    const st = controlStatus({ ...base, streamContent: remoteStreamContent(sent(video, 0), 3750) })
    expect(st.streamContent).toEqual({ mode: 'own', black: false, label: 'Church intro', video: { title: 'Church intro', playing: true, loop: false, positionMs: 3000, durationMs: 10_000 } })
  })
  it('the phone designer lists the new section after Video on the screen, and older designs get it', () => {
    const ids = REMOTE_SECTIONS.map((s) => s.id)
    expect(ids.indexOf('streamContent')).toBe(ids.indexOf('video') + 1)
    const old = fullDesign({ theme: 'dark', accent: '#2a5db0', buttonSize: 'normal', textSize: 100, title: '', sections: [{ id: 'live', show: true }, { id: 'video', show: false }, { id: 'zoom', show: true }] })
    const got = old.sections.map((s) => s.id)
    expect(got.indexOf('streamContent')).toBe(got.indexOf('video') + 1)
    expect(old.sections.find((s) => s.id === 'video')?.show).toBe(false) // the church's own choices stay
  })
})

describe('Round 144: Companion buttons for what the stream shows', () => {
  const load = async (): Promise<any> => { const l = '../tools/companion-module/src/logic.js'; return import(/* @vite-ignore */ l) }
  it('every option is an address LeurCast accepts', async () => {
    const logic = await load()
    for (const op of ['follow', 'black', 'play-pause', 'play', 'pause', 'restart', 'loop']) {
      const path = logic.ACTIONS.stream_content.path({ streamOp: op })
      expect((parseControlMessage(JSON.stringify({ type: 'do', path })) as { command: unknown }).command, path).not.toBeNull()
    }
  })
  it('lights up and fills its variables from the status', async () => {
    const logic = await load()
    const st = (s: StreamProgramState, now: number) => ({ live: {}, audio: {}, streamContent: controlStatus({ live: {}, stream: {}, record: {}, macros: [], timers: [], messages: [], props: [], audio: {}, streamContent: remoteStreamContent(s, now) } as unknown as RemoteState).streamContent })
    const follow = st(initialStreamProgram, 0), vid = st(sent(video, 0), 6_400)
    expect(logic.FEEDBACKS.stream_follows.test(follow)).toBe(true)
    expect(logic.FEEDBACKS.stream_own.test(follow)).toBe(false)
    expect(logic.FEEDBACKS.stream_follows.test({ live: {} })).toBe(false) // an older LeurCast: no light
    expect(logic.FEEDBACKS.stream_own.test(vid)).toBe(true)
    expect(logic.FEEDBACKS.stream_video_playing.test(vid)).toBe(true)
    expect(logic.variableValues(follow)).toMatchObject({ stream_content: 'Follows audience', stream_video: '', stream_video_time: '' })
    expect(logic.variableValues(vid)).toMatchObject({ stream_content: 'Church intro', stream_video: 'Church intro', stream_video_time: '0:06 / 0:10' })
  })
})
