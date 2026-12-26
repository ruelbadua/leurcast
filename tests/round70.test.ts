import { describe, expect, it } from 'vitest'
import { mkdtemp, rm, writeFile } from 'fs/promises'
import { readFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { testDb } from './helpers'
import { ensureDirs, importFile } from '../src/main/mediaFiles'
import { trashAsset } from '../src/main/mediaRepo'
import { StorageCleanup } from '../src/main/storageCleanup'
import { diskUsage } from '../src/shared/storageCleanup'
import { CLOUD_SUBFOLDER, cloudCandidates, dropboxFromInfo } from '../src/shared/autoBackup'
import { OUTPUT2_FELL_BACK, OUTPUT2_ON_MAIN, output2MainAllowed, placeOutput2Target } from '../src/shared/output2'

const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082', 'hex')
const src = (p: string): string => readFileSync(p, 'utf8')

describe('Round 70: Quick show a video from the phone', () => {
  it('the phone lists videos with a play badge, the server relays a video, the operator plays it', () => {
    expect(src('src/main/mediaRepo.ts')).toMatch(/mime LIKE 'image\/%' OR mime LIKE 'video\/%'/)
    const net = src('src/main/network.ts')
    expect(net).toContain("type: p.kind === 'video' ? 'quickVideo' : 'quickPhoto'")
    expect(net).toContain("{ type: 'quickVideo'; assetId: number; name: string }")
    const op = src('src/renderer/src/operator/Operator.tsx')
    expect(op).toMatch(/c\.type === 'quickVideo'[\s\S]{0,200}kind: 'video'[\s\S]{0,80}autoplay: true/)
    const pages = src('src/main/web/pages.ts')
    expect(pages).toContain('A photo or video…'); expect(pages).toContain("p.kind==='video'"); expect(pages).toContain(".photos .play{")
    expect(src('src/preload/index.ts')).toContain("{ type: 'quickVideo'; assetId: number; name: string }")
  })
})

describe('Round 70: how much disk the media folder uses', () => {
  it('counts each kind from the real file sizes', () => {
    const u = diskUsage({
      assets: [
        { fileName: 'a.png', owner: null, deletedAt: null },
        { fileName: 'b.png', owner: 'slides', deletedAt: null },
        { fileName: 'c.mp4', owner: null, deletedAt: 5 },
        { fileName: 'gone.png', owner: null, deletedAt: null }, // missing on disk: 0
        { fileName: 'a.png', owner: null, deletedAt: null } // the same file twice counts once
      ],
      files: [{ name: 'a.png', bytes: 100 }, { name: 'b.png', bytes: 20 }, { name: 'c.mp4', bytes: 3000 }, { name: 'stray.bin', bytes: 7 }],
      thumbBytes: 50, free: 1e9
    })
    expect(u).toEqual({ library: 100, slides: 20, deleted: 3000, thumbs: 50, other: 7, total: 3177, free: 1e9 })
    expect(diskUsage({ assets: [], files: [], thumbBytes: -1 })).toMatchObject({ total: 0, free: null })
  })
  it('the cleanup status of a real library carries the usage, and the card shows it', async () => {
    const root = await mkdtemp(join(tmpdir(), 'cd-r70-'))
    try {
      const db = testDb()
      const dirs = await ensureDirs(join(root, 'media'))
      const pic = async (name: string, salt: number, forSlides = false) => {
        const p = join(root, name); await writeFile(p, Buffer.concat([PNG, Buffer.from([salt])])); return (await importFile(db, dirs, p, forSlides)).asset
      }
      await pic('lib.png', 1)
      await pic('slide.png', 2, true)
      const del = await pic('del.png', 3)
      trashAsset(db, del.id)
      await writeFile(join(dirs.root, 'stray.bin'), Buffer.alloc(1000))
      const c = new StorageCleanup(db, dirs, join(root, 'cl.json'), () => ({ auto: true }))
      const u = (await c.status()).usage!
      expect(u.library).toBe(PNG.length + 1); expect(u.slides).toBe(PNG.length + 1); expect(u.deleted).toBe(PNG.length + 1)
      expect(u.other).toBe(1000)
      expect(u.total).toBe(u.library + u.slides + u.deleted + u.thumbs + u.other)
      expect(u.free === null || u.free > 0).toBe(true)
    } finally { await rm(root, { recursive: true, force: true }) }
    const page = src('src/renderer/src/operator/ApplicationPages.tsx')
    expect(page).toContain('{st?.usage && <UsageBar u={st.usage} />}'); expect(page).toContain('data-cleanup-usage-total')
  })
})

describe('Round 70: cloud drive folders for automatic backups', () => {
  it('Windows: OneDrive from its variables, Dropbox from its info file, Google Drive letters, iCloud', () => {
    const c = cloudCandidates('win32', 'C:\\Users\\Pat', { OneDrive: 'C:\\Users\\Pat\\OneDrive', OneDriveConsumer: 'C:\\Users\\Pat\\OneDrive', OneDriveCommercial: 'C:\\Users\\Pat\\OneDrive - Grace Church' }, { dropboxPaths: ['D:\\Dropbox'] })
    expect(c.filter((x) => x.label === 'OneDrive').map((x) => x.path)).toEqual(['C:\\Users\\Pat\\OneDrive']) // no doubles
    expect(c).toContainEqual({ label: 'OneDrive (work or school)', path: 'C:\\Users\\Pat\\OneDrive - Grace Church' })
    expect(c).toContainEqual({ label: 'Dropbox', path: 'D:\\Dropbox' })
    expect(c).toContainEqual({ label: 'Google Drive', path: 'G:\\My Drive' })
    expect(c).toContainEqual({ label: 'iCloud Drive', path: 'C:\\Users\\Pat\\iCloudDrive' })
  })
  it('macOS: the CloudStorage folders and iCloud; Linux: the usual home folders', () => {
    const m = cloudCandidates('darwin', '/Users/pat', {}, { macCloudStorage: ['/Users/pat/Library/CloudStorage/GoogleDrive-pat@example.org', '/Users/pat/Library/CloudStorage/OneDrive-Personal', '/Users/pat/Library/CloudStorage/Other'] })
    expect(m).toContainEqual({ label: 'Google Drive', path: '/Users/pat/Library/CloudStorage/GoogleDrive-pat@example.org/My Drive' })
    expect(m).toContainEqual({ label: 'OneDrive', path: '/Users/pat/Library/CloudStorage/OneDrive-Personal' })
    expect(m).toContainEqual({ label: 'iCloud Drive', path: '/Users/pat/Library/Mobile Documents/com~apple~CloudDocs' })
    expect(m.some((x) => x.path.endsWith('/Other'))).toBe(false)
    const l = cloudCandidates('linux', '/home/pat', {})
    expect(l).toContainEqual({ label: 'Dropbox', path: '/home/pat/Dropbox' })
    expect(l.some((x) => x.path.includes('iCloud') || /^[A-Z]:/.test(x.path))).toBe(false)
  })
  it('reads Dropbox’s info file safely, and the app only offers folders that exist, inside a LeurCast Backups folder', () => {
    expect(dropboxFromInfo('{"personal":{"path":"C:\\\\Users\\\\Pat\\\\Dropbox"},"business":{"path":"E:\\\\Work Dropbox"}}')).toEqual(['C:\\Users\\Pat\\Dropbox', 'E:\\Work Dropbox'])
    expect(dropboxFromInfo('not json')).toEqual([]); expect(dropboxFromInfo('{"personal":{}}')).toEqual([])
    const ipc = src('src/main/ipc.ts')
    expect(ipc).toContain("'autoBackup:cloudFolders'"); expect(ipc).toMatch(/isDir\(c\.path\)/); expect(ipc).toContain('join(c.path, CLOUD_SUBFOLDER)')
    expect(CLOUD_SUBFOLDER).toBe('LeurCast Backups')
    expect(src('src/renderer/src/operator/ApplicationPages.tsx')).toContain('data-auto-backup-cloud={c.label}')
  })
})

describe('Round 70: a display unplugged never puts the second screen over the operator', () => {
  const two = [{ id: 1 }, { id: 2 }]
  it('only an explicit request, or being there already, uses the main display', () => {
    expect(output2MainAllowed(true, true, false)).toBe(true)
    expect(output2MainAllowed(true, false, true)).toBe(true)
    expect(output2MainAllowed(true, false, false)).toBe(false)
    expect(output2MainAllowed(false, true, true)).toBe(false)
  })
  it('second screen full screen on the projector, projector unplugged: a window on the main display, with a note', () => {
    const r = placeOutput2Target([{ id: 1 }], 1, null, null, null, false, { asked: true, explicit: false, onMainNow: false })
    expect(r).toEqual({ displayId: 1, fullscreen: false, warning: OUTPUT2_FELL_BACK })
    // The button then puts it on the main display, as asked.
    expect(placeOutput2Target([{ id: 1 }], 1, null, null, null, false, { asked: true, explicit: true, onMainNow: false })).toEqual({ displayId: 1, fullscreen: true, warning: OUTPUT2_ON_MAIN })
  })
  it('already full screen on the main display stays there; plugged back in, it goes to the free display', () => {
    expect(placeOutput2Target(two, 1, 2, null, null, false, { asked: true, explicit: false, onMainNow: true })).toMatchObject({ displayId: 1, fullscreen: true })
    expect(placeOutput2Target([{ id: 1 }, { id: 2 }, { id: 3 }], 1, 2, null, null, false, { asked: true, explicit: false, onMainNow: true })).toEqual({ displayId: 3, fullscreen: true, warning: null })
    expect(placeOutput2Target(two, 1, null, null, null, false, { asked: true, explicit: false, onMainNow: false })).toEqual({ displayId: 2, fullscreen: true, warning: null })
  })
  it('without a request nothing changes from before, and windows.ts places it this way', () => {
    expect(placeOutput2Target(two, 1, 2, null, null, false, { asked: false, explicit: false, onMainNow: false }).fullscreen).toBe(false)
    expect(placeOutput2Target(two, 1, 2, null, null, true, { asked: true, explicit: true, onMainNow: false }).fullscreen).toBe(false) // forced windowed wins
    const w = src('src/main/windows.ts')
    expect(w).toContain('if (this.output2) this.placeOutput2(true)')
    expect(w).toContain('{ asked: this.output2Asked, explicit, onMainNow: this.output2OnMain }')
    expect(w).toContain('this.output2OnMain = r.fullscreen && display.id === primary.id')
  })
})
