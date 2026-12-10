import { describe, expect, it, vi } from 'vitest'
import { promises as fs } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'

type Handler = (r: Request) => Promise<Response>
let handler: Handler | null = null
vi.mock('electron', () => ({ protocol: { handle: (_s: string, fn: Handler) => { handler = fn }, registerSchemesAsPrivileged: () => undefined }, app: { getPath: () => tmpdir() } }))
vi.mock('../src/main/log', () => ({ log: () => undefined }))

const { handleMediaProtocol, fileStream, SMALL_FILE } = await import('../src/main/mediaProtocol')

describe('Round 82: video files are served with a stream that reads only when asked and closes on cancel', () => {
  it('answers ranges exactly, in full, with the right headers', async () => {
    const dir = await fs.mkdtemp(join(tmpdir(), 'r82-'))
    const size = 10 * 1024 * 1024 + 123
    const data = Buffer.alloc(size)
    for (let i = 0; i < size; i++) data[i] = (i * 31) & 255
    const file = join(dir, 'trailer.mp4')
    await fs.writeFile(file, data)
    handleMediaProtocol({} as never, { root: dir, thumbs: dir } as never, () => [dir])
    const url = `media://local/?p=${encodeURIComponent(file)}`
    const all = await handler!(new Request(url, { headers: { range: 'bytes=0-' } }))
    expect(all.status).toBe(206)
    expect(all.headers.get('content-range')).toBe(`bytes 0-${size - 1}/${size}`)
    expect(all.headers.get('content-length')).toBe(String(size))
    expect(all.headers.get('content-type')).toBe('video/mp4')
    expect(Buffer.from(await all.arrayBuffer()).equals(data)).toBe(true)
    const mid = await handler!(new Request(url, { headers: { range: 'bytes=5000000-5300000' } }))
    expect(Buffer.from(await mid.arrayBuffer()).equals(data.subarray(5000000, 5300001))).toBe(true)
    const tail = await handler!(new Request(url, { headers: { range: 'bytes=-100' } }))
    expect(Buffer.from(await tail.arrayBuffer()).equals(data.subarray(size - 100))).toBe(true)
    const whole = await handler!(new Request(url))
    expect(whole.status).toBe(200)
    expect(Buffer.from(await whole.arrayBuffer()).equals(data)).toBe(true)
    const bad = await handler!(new Request(url, { headers: { range: `bytes=${size}-` } }))
    expect(bad.status).toBe(416)
    await fs.rm(dir, { recursive: true, force: true })
  })
  it('reads only what the player asks for, and lets go of the file when it cancels', async () => {
    const dir = await fs.mkdtemp(join(tmpdir(), 'r82-'))
    const file = join(dir, 'big.mp4')
    await fs.writeFile(file, Buffer.alloc(20 * 1024 * 1024, 7))
    const reader = fileStream(file, 0, 20 * 1024 * 1024 - 1).getReader()
    const first = await reader.read()
    expect(first.value!.length).toBe(256 * 1024)
    await reader.cancel()
    await fs.rm(file) // the file is no longer held open (on Windows an open file could not be removed)
    await fs.rm(dir, { recursive: true, force: true })
    expect(SMALL_FILE).toBe(4 * 1024 * 1024)
  })
  it('a failure to serve a file is logged, not hidden; Node’s stream bridge is gone', async () => {
    const src = await fs.readFile('src/main/mediaProtocol.ts', 'utf8')
    expect(src).toContain("log('error', `Media file could not be served")
    expect(src).not.toContain('Readable.toWeb(')
    expect(await fs.readFile('src/main/ipc.ts', 'utf8')).toContain('Audience screen could not play')
  })
})
