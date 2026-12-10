import { describe, expect, it } from 'vitest'
import { readFileSync } from 'fs'
import { parseRemoteCommand, remoteVideo, videoCommands } from '../src/shared/remote'
import { commandPermission } from '../src/shared/remoteUsers'
import { initialMedia, reduceMedia } from '../src/shared/mediaReducer'
import type { MediaState } from '../src/shared/types'

const src = (p: string): string => readFileSync(p, 'utf8')
const video = { id: 4, kind: 'video' as const, title: 'Youth camp' }
const st = (p: Partial<MediaState>): MediaState => ({ ...initialMedia, ...p }) as MediaState

describe('Round 72: the screen video sound from the phone', () => {
  it('the phone sees the volume and whether the sound is off', () => {
    expect(remoteVideo(st({ asset: video, status: 'playing', playing: true, volume: 0.456, muted: true }))).toMatchObject({ volume: 0.46, muted: true })
  })
  it('mute flips the sound; a volume sets it and turns muting off', () => {
    const on = st({ asset: video, status: 'playing', playing: true })
    expect(videoCommands('mute', on)).toEqual([{ type: 'mute', muted: true }])
    expect(videoCommands('mute', { ...on, muted: true })).toEqual([{ type: 'mute', muted: false }])
    expect(videoCommands('volume', on, 0.3)).toEqual([{ type: 'volume', value: 0.3 }])
    expect(videoCommands('volume', { ...on, muted: true }, 0.3)).toEqual([{ type: 'volume', value: 0.3 }, { type: 'mute', muted: false }])
    expect(videoCommands('volume', { ...on, muted: true }, 0)).toEqual([{ type: 'volume', value: 0 }])
    expect(() => videoCommands('volume', on)).toThrow(/volume is missing/)
    expect(() => videoCommands('mute', st({}))).toThrow(/No video is playing/)
  })
  it('the player applies them', () => {
    let m = st({ asset: video, status: 'playing', playing: true })
    for (const c of videoCommands('volume', m, 0.25)) m = reduceMedia(m, c)
    expect(m.volume).toBe(0.25)
    for (const c of videoCommands('mute', m)) m = reduceMedia(m, c)
    expect(m.muted).toBe(true)
  })
  it('only a volume from 0 to 1 is accepted, and it needs the screen permission', () => {
    expect(parseRemoteCommand({ type: 'video', op: 'volume', value: 0.5 })).toEqual({ type: 'video', op: 'volume', value: 0.5 })
    expect(parseRemoteCommand({ type: 'video', op: 'mute' })).toEqual({ type: 'video', op: 'mute' })
    for (const value of [1.5, -0.1, '0.5', NaN, undefined]) expect(parseRemoteCommand({ type: 'video', op: 'volume', value })).toBeNull()
    expect(commandPermission({ type: 'video', op: 'volume', value: 0.5 })).toBe('screen')
  })
  it('the phone card is built once per video (a slider is not rebuilt under a finger) and has sound buttons', () => {
    const pages = src('src/main/web/pages.ts')
    expect(pages).toContain("if(!vidUi||vidUi.title!==v.title)")
    expect(pages).toContain("send({type:'video',op:'mute'})")
    expect(pages).toContain("send({type:'video',op:'volume',value:Number(vol.value)/100})")
    expect(pages).toContain("if(!vidUi.drag&&document.activeElement!==vidUi.vol)")
  })
  it('the live picture, title, stage line and badge name the video instead of "Nothing live"', () => {
    const pages = src('src/main/web/pages.ts')
    expect(pages).toContain(":vid?vid.title:'Nothing on screen'")
    expect(pages).toContain(":vid?('Video: '+vid.title")
    expect(pages).toContain("vidOn?'Video':")
    expect(pages).toContain("('Video: '+s.video.title):'Nothing live'")
    expect(pages).toContain("var vid=!L.hasLive&&s.video?s.video:null;")
  })
})
