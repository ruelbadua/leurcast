import { describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { UsageClock, ffmpegFromPs, ffmpegFromTasklist, recentLog, redactReport, reportFileName, reportText, usageLine } from '../src/shared/serviceReport'
import { SourceLevelStore, dbOf, parseLevels } from '../src/shared/streamLevels'
import { deskPage } from '../src/main/web/deskPage'
import { WebServer } from '../src/main/webServer'
import { RemoteAuth } from '../src/main/remoteAuth'
import { DEFAULT_NETWORK } from '../src/shared/remote'
import { outputPage } from '../src/main/web/pages'

describe('Round 175: memory and processor use in the log', () => {
  it('reads after a minute, then every five minutes, and starts again with the next stream', () => {
    const c = new UsageClock(), m = 60_000
    expect(c.tick(false, 0)).toBeNull()
    expect(c.tick(true, 1000)).toBe('begin')
    expect(c.tick(true, 1000 + m - 1)).toBeNull()
    expect(c.tick(true, 1000 + m)).toBe('read')
    expect(c.tick(true, 1000 + 5 * m)).toBeNull()
    expect(c.tick(true, 1000 + 6 * m)).toBe('read')
    expect(c.minutes(1000 + 6 * m)).toBe(6)
    expect(c.tick(false, 1000 + 7 * m)).toBeNull()
    expect(c.tick(true, 1000 + 8 * m)).toBe('begin')
  })
  it('adds up everything LeurCast runs', () => {
    const line = usageLine({
      running: ['feed for OBS and vMix', 'recording'], minutes: 6, ffmpeg: { count: 2, memMB: 100 }, drawing: [{ memMB: 600, cpu: 12.5 }],
      app: { at: 0, jobs: [], totalCpu: 8, totalMemMB: 1000, rows: [{ role: 'operator', label: 'Operator window', pid: 1, cpu: 3, memMB: 990 }, { role: 'helper', label: 'Helper', pid: 2, cpu: 0, memMB: 10 }] },
      computer: { cpu: 41.6, memUsedMB: 8192, memTotalMB: 16384 }
    })
    expect(line).toBe('Memory and processor after 6 min (feed for OBS and vMix, recording): 1700 MB in all. Operator window 990 MB 3%, drawing process 600 MB 12.5%, ffmpeg 100 MB (2). Whole computer: processor 42%, memory 8.0 of 16.0 GB')
  })
  it('reads the ffmpeg programs from the system lists', () => {
    expect(ffmpegFromPs('  10   5  2048 /usr/bin/ffmpeg\n  11   9  4096 ffmpeg\n  12   5  1024 electron\n', 5)).toEqual({ count: 1, memMB: 2 })
    expect(ffmpegFromTasklist('"ffmpeg.exe","1234","Console","1","102,400 K"\r\n"ffmpeg.exe","99","Console","1","51.200 K"\r\n')).toEqual({ count: 2, memMB: 150 })
    expect(ffmpegFromTasklist('INFO: No tasks are running which match the specified criteria.\r\n')).toEqual({ count: 0, memMB: 0 })
  })
})

describe('Round 175: the report file', () => {
  it('takes out keys, passwords, stream addresses and the home folder', () => {
    const t = redactReport('push rtmps://a.example.com/live2/abcd-key-1 | http://127.0.0.1:8686/feed/program.ts?key=SECRET1&x=1 srt://10.0.0.5:9000?passphrase=SECRET2&mode=caller file C:\\Users\\Pat\\Videos\\a.mp4 C:/Users/Pat/x Authorization: Bearer SECRETSECRET', 'C:\\Users\\Pat')
    for (const s of ['abcd-key-1', 'SECRET', 'Pat']) expect(t).not.toContain(s)
    expect(t).toContain('rtmps://a.example.com/…'); expect(t).toContain('&x=1'); expect(t).toContain('~\\Videos\\a.mp4')
    expect(redactReport('rtmp://user:SECRET@host/app/KEY9')).toBe('rtmp://host/…')
  })
  it('holds the log of the last day, with lines that belong together', () => {
    const now = Date.parse('2026-12-25T12:00:00.000Z')
    const log = '2026-12-23T10:00:00.000Z [info] old\n2026-12-25T10:00:00.000Z [error] new\n    at line two\n2026-12-25T11:00:00.000Z [info] newest\n'
    expect(recentLog(log, now)).toBe('2026-12-25T10:00:00.000Z [error] new\n    at line two\n2026-12-25T11:00:00.000Z [info] newest')
    expect(recentLog(log, now, undefined, 50)).toMatch(/^\(older lines left out\)\n2026-12-25T11/)
    expect(recentLog('', now)).toBe('')
    expect(reportText({ diagnostics: 'D', settings: ['Stream: x'], log: '' })).toContain('(empty)')
    expect(reportFileName(new Date(2026, 11, 5, 9, 4))).toBe('LeurCast report 2026-12-05 0904.txt')
  })
})

describe('Round 175: levels of video, music and camera sound', () => {
  it('takes only well-formed reports and never logs them', () => {
    expect(parseLevels('LCLEVEL -12,-99,0')).toEqual([-12, -99, 0])
    for (const x of ['LCLEVEL -12,-99', 'LCLEVEL a,b,c', 'LCLEVEL 99,0,0']) expect(parseLevels(x)).toBeNull()
    let t = 0
    const s = new SourceLevelStore(() => t)
    expect(s.read(true)).toEqual({ video: -99, music: -99, camera: -99 })
    expect(s.take('LCLEVEL -40,-20,-99')).toBe(true); expect(s.take('LCLEVEL nonsense')).toBe(true); expect(s.take('camera opened')).toBe(false)
    s.video(0.5)
    expect(s.read(true)).toEqual({ video: -6, music: -20, camera: -99 })
    expect(s.read(false)).toEqual({ video: null, music: null, camera: null })
    t = 5000
    expect(s.read(true).video).toBe(-99)
    expect(dbOf(0)).toBe(-99); expect(dbOf(1)).toBe(0)
  })
  it('is read beside the sound path on the stream page, and shown on the desk with the stream picture', () => {
    const p = outputPage('n')
    expect(p).toContain('levels([vgain,mgain,cgain])')
    expect(p).not.toMatch(/createAnalyser\(\)[^}]*connect\(amix\)/)
    const d = deskPage('n', 'Church')
    expect(d).toContain("'/api/desk/stream.jpg?t='"); expect(d).toContain("tab!=='stream'||document.hidden")
  })
})

const KEY = 'k'.repeat(32)
describe('Round 175: a file replaced during a stream', () => {
  it('is asked for again by the stream page, and sent only when it changed; phones keep theirs for an hour', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'lc-r175-')), file = join(dir, 'a.png')
    writeFileSync(file, 'first file'); utimesSync(file, 1000, 1000)
    const server = new WebServer({
      network: () => ({ ...DEFAULT_NETWORK, outputEnabled: true }), outputKey: () => KEY, outputAllowed: () => true, churchName: () => 'X', auth: new RemoteAuth(),
      media: async () => ({ path: file, mime: 'image/png' })
    } as unknown as ConstructorParameters<typeof WebServer>[0])
    try {
      const { port } = await server.start('127.0.0.1', 0)
      const get = (h: Record<string, string> = {}) => fetch(`http://127.0.0.1:${port}/media/5?key=${KEY}`, { headers: h })
      const a = await get(); const tag = a.headers.get('etag')!
      expect([a.status, await a.text(), a.headers.get('cache-control')]).toEqual([200, 'first file', 'private, no-cache'])
      expect((await get({ 'if-none-match': tag })).status).toBe(304)
      const part = await get({ range: 'bytes=0-4', 'if-range': tag })
      expect([part.status, await part.text(), part.headers.get('etag')]).toEqual([206, 'first', tag])
      writeFileSync(file, 'other file'); utimesSync(file, 2000, 2000) // the same length, another file
      const b = await get({ 'if-none-match': tag })
      expect([b.status, await b.text()]).toEqual([200, 'other file'])
      const mixed = await get({ range: 'bytes=0-4', 'if-range': tag }) // never a part of the new file behind the old one's
      expect([mixed.status, await mixed.text()]).toEqual([200, 'other file'])
    } finally { await server.stop(); rmSync(dir, { recursive: true, force: true }) }
  })
  it('gets another address on the page, because a browser keeps a video by its address', () => {
    const p = outputPage('n')
    expect(p).toContain("(mrev[id]?'&r='+mrev[id]:'')")
    expect(p.indexOf('noteReplaced(o.replaced)')).toBeLessThan(p.indexOf('  syncMedia(o.media)'))
  })
  it('lets the stream page fetch background music, never a phone', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'lc-r175m-')), file = join(dir, 'a.m4a')
    writeFileSync(file, 'music')
    const server = new WebServer({
      network: () => ({ ...DEFAULT_NETWORK, enabled: true, outputEnabled: true }), outputKey: () => KEY, outputAllowed: () => true, churchName: () => 'X', auth: new RemoteAuth(),
      media: async () => ({ path: file, mime: 'audio/mp4' })
    } as unknown as ConstructorParameters<typeof WebServer>[0])
    try {
      const { port } = await server.start('127.0.0.1', 0)
      expect((await fetch(`http://127.0.0.1:${port}/media/5?key=${KEY}`)).status).toBe(200)
      expect((await fetch(`http://127.0.0.1:${port}/media/5?t=nobody`)).status).toBe(404)
    } finally { await server.stop(); rmSync(dir, { recursive: true, force: true }) }
  })
})
