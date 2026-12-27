import { describe, expect, it } from 'vitest'
import { mkdtemp, readdir, rm, stat } from 'fs/promises'
import { readFileSync } from 'fs'
import { execFileSync } from 'child_process'
import { tmpdir } from 'os'
import { join } from 'path'
import { PosterMaker, makePoster, posterArgs } from '../src/main/videoPoster'
import { runProcess } from '../src/main/runProcess'
import { findFfmpeg } from '../src/main/ffmpegLocator'
import { parseRemoteCommand, remoteVideo, videoCommands } from '../src/shared/remote'
import { commandPermission } from '../src/shared/remoteUsers'
import { initialMedia } from '../src/shared/mediaReducer'
import type { MediaState } from '../src/shared/types'

const src = (p: string): string => readFileSync(p, 'utf8')
const ffmpeg = findFfmpeg('')

describe('Round 71: a poster picture for a video that has none', () => {
  it('asks ffmpeg for one small frame', () => {
    expect(posterArgs('in.mp4', 'out.jpg', 1)).toEqual(['-hide_banner', '-loglevel', 'error', '-y', '-ss', '1', '-i', 'in.mp4', '-frames:v', '1', '-vf', 'scale=320:-2', '-q:v', '5', 'out.jpg'])
  })
  it.skipIf(!ffmpeg)('makes a real JPEG from a real video, also from a clip shorter than a second', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'cd-r71-'))
    try {
      for (const [name, secs] of [['long.mp4', 3], ['short.mp4', 0.4]] as const) {
        execFileSync(ffmpeg!, ['-loglevel', 'error', '-f', 'lavfi', '-i', `testsrc2=size=640x360:rate=25`, '-t', String(secs), '-pix_fmt', 'yuv420p', join(dir, name)])
      }
      expect(await makePoster({ ffmpeg, input: join(dir, 'long.mp4'), thumbsDir: dir, id: 7, run: runProcess })).toBe('7.jpg')
      const jpg = readFileSync(join(dir, '7.jpg'))
      expect(jpg[0]).toBe(0xff); expect(jpg[1]).toBe(0xd8)
      expect(await makePoster({ ffmpeg, input: join(dir, 'short.mp4'), thumbsDir: dir, id: 8, run: runProcess })).toBe('8.jpg')
      expect((await stat(join(dir, '8.jpg'))).size).toBeGreaterThan(0)
      // Not a video: nothing made, no half file left behind.
      expect(await makePoster({ ffmpeg, input: join(dir, 'missing.mp4'), thumbsDir: dir, id: 9, run: runProcess })).toBeNull()
      expect((await readdir(dir)).filter((f) => f.startsWith('.') || f === '9.jpg')).toEqual([])
    } finally { await rm(dir, { recursive: true, force: true }) }
  })
  it('without ffmpeg, or when ffmpeg fails, there is simply no poster', async () => {
    expect(await makePoster({ ffmpeg: null, input: 'x', thumbsDir: tmpdir(), id: 1, run: runProcess })).toBeNull()
    const calls: string[][] = []
    const failing = async (_c: string, a: string[]) => { calls.push(a); return { code: 1, stdout: '', stderr: 'bad', failedToStart: false } }
    expect(await makePoster({ ffmpeg: 'ffmpeg', input: 'x', thumbsDir: tmpdir(), id: 2, run: failing })).toBeNull()
    expect(calls.map((a) => a[a.indexOf('-ss') + 1])).toEqual(['1', '0']) // one second in, then the start
  })
  it('one poster at a time per video, and a failure is not retried for 10 minutes', async () => {
    let n = 0, t = 0, ok = false
    const pm = new PosterMaker(async (id) => { n++; await new Promise((r) => setTimeout(r, 5)); return ok ? `${id}.jpg` : null }, () => t)
    expect(await Promise.all([pm.get(3), pm.get(3)])).toEqual([null, null])
    expect(n).toBe(1)
    ok = true
    expect(await pm.get(3)).toBeNull(); expect(n).toBe(1) // still waiting after the failure
    t = 11 * 60 * 1000
    expect(await pm.get(3)).toBe('3.jpg'); expect(n).toBe(2)
  })
  it('the phone thumbnail asks for it when the video has none, and the library remembers it', () => {
    const idx = src('src/main/index.ts')
    expect(idx).toContain('return posters.get(id).then(')
    expect(idx).toContain("mediaRepo.setThumbnail(db, id, `thumbs/${name}`)")
    expect(src('src/main/webServer.ts')).toMatch(/let file = small \? .* : await this\.deps\.media\(/)
  })
})

const st = (p: Partial<MediaState>): MediaState => ({ ...initialMedia, ...p })
const video = { id: 4, kind: 'video' as const, title: 'Youth camp' }

describe('Round 71: play, pause and stop the screen video from the phone', () => {
  it('the phone sees the video (not music, not nothing)', () => {
    expect(remoteVideo(st({}))).toBeNull()
    expect(remoteVideo(st({ asset: { id: 1, kind: 'audio', title: 'Song' }, status: 'playing', playing: true }))).toBeNull()
    expect(remoteVideo(st({ asset: video, status: 'playing', playing: true, positionMs: 12_345.6, durationMs: 60_000 }))).toEqual({ title: 'Youth camp', playing: true, positionMs: 12_346, durationMs: 60_000, ended: false, volume: 1, muted: false })
    expect(remoteVideo(st({ asset: video, status: 'ended', playing: true }))).toMatchObject({ playing: false, ended: true })
  })
  it('each button asks the player for the right thing', () => {
    const playing = st({ asset: video, status: 'playing', playing: true, positionMs: 25_000 })
    expect(videoCommands('toggle', playing)).toEqual([{ type: 'pause' }])
    expect(videoCommands('toggle', { ...playing, playing: false, status: 'paused' })).toEqual([{ type: 'play' }])
    expect(videoCommands('toggle', { ...playing, status: 'ended' })).toEqual([{ type: 'seek', ms: 0 }, { type: 'play' }])
    expect(videoCommands('back', playing)).toEqual([{ type: 'seek', ms: 15_000 }])
    expect(videoCommands('back', { ...playing, positionMs: 4000 })).toEqual([{ type: 'seek', ms: 0 }])
    expect(videoCommands('stop', playing)).toEqual([{ type: 'stop' }])
    expect(() => videoCommands('play', st({}))).toThrow(/No video is playing/)
  })
  it('the command is checked like every phone command and needs the screen permission', () => {
    expect(parseRemoteCommand({ type: 'video', op: 'toggle' })).toEqual({ type: 'video', op: 'toggle' })
    expect(parseRemoteCommand({ type: 'video', op: 'delete' })).toBeNull()
    expect(parseRemoteCommand({ type: 'video' })).toBeNull()
    expect(commandPermission({ type: 'video', op: 'stop' })).toBe('screen')
  })
  it('the server runs it on the main player and sends the video in the phone state; the phone draws the buttons', () => {
    const net = src('src/main/network.ts')
    expect(net).toContain('for (const c of videoCommands(cmd.op, this.d.media.get(), cmd.value)) this.d.media.dispatch(c)')
    expect(net).toContain('video: remoteVideo(this.d.media.get())')
    const pages = src('src/main/web/pages.ts')
    expect(pages).toMatch(/data-sec="video"><div id="videoSec"/); expect(pages).toContain('drawVideo(s.video)')
    expect(pages).toContain("send({type:'video',op:'toggle'})")
  })
})
