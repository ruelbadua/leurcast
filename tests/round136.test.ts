import { afterEach, describe, expect, it } from 'vitest'
import { readFileSync, readdirSync } from 'fs'
import { join } from 'path'
import { testDb } from './helpers'
import { legacySourceToRename } from '../src/shared/legacyName'
import { ObsLink, type WsFactory, type WsLike } from '../src/main/obs'
import { VmixLink } from '../src/main/vmix'
import { DEFAULT_OBS, type ObsSettings } from '../src/shared/obs'
import { DEFAULT_VMIX, type VmixSettings } from '../src/shared/vmix'
import { startObsStandIn, type ObsStandIn } from './fixtures/obsStandIn.mjs'

const root = join(__dirname, '..')
const read = (p: string): string => readFileSync(join(root, p), 'utf8')
const ws: WsFactory = (url) => new (globalThis as unknown as { WebSocket: new (u: string) => WsLike }).WebSocket(url)

describe('Round 136: LeurCast, not CueDeck, in OBS and vMix', () => {
  it('finds the source added before the rename, and only then', () => {
    expect(legacySourceToRename(['Mic/Aux', 'CueDeck'], 'LeurCast')).toBe('CueDeck')
    expect(legacySourceToRename(['cuedeck '], 'LeurCast')).toBe('cuedeck ')
    expect(legacySourceToRename(['CueDeck', 'LeurCast'], 'LeurCast')).toBeNull() // LeurCast's source is already there
    expect(legacySourceToRename(['CueDeck'], 'Words')).toBeNull() // a name the operator chose
    expect(legacySourceToRename(['CueDeck', 'cuedeck'], 'LeurCast')).toBeNull() // not sure which one
    expect(legacySourceToRename([], 'LeurCast')).toBeNull()
  })

  it('migration 016 renames the saved OBS source and vMix input names, and leaves own names alone', () => {
    const db = testDb()
    const put = (k: string, v: unknown) => db.prepare("INSERT OR REPLACE INTO settings(key, value, updated_at) VALUES (?, ?, datetime('now'))").run(k, JSON.stringify(v))
    const get = (k: string) => JSON.parse((db.prepare('SELECT value FROM settings WHERE key = ?').get(k) as { value: string }).value)
    put('obs', { ...DEFAULT_OBS, enabled: true, sourceName: 'CueDeck' })
    put('vmix', { ...DEFAULT_VMIX, inputName: 'cuedeck' })
    db.exec(read('migrations/016_leurcast_source_names.sql'))
    expect(get('obs')).toMatchObject({ enabled: true, sourceName: 'LeurCast', port: 4455 })
    expect(get('vmix').inputName).toBe('LeurCast')
    put('obs', { ...DEFAULT_OBS, sourceName: 'Lyrics' })
    db.exec(read('migrations/016_leurcast_source_names.sql'))
    expect(get('obs').sourceName).toBe('Lyrics')
  })

  let srv: ObsStandIn | null = null
  let link: ObsLink | null = null
  afterEach(async () => { link?.dispose(); link = null; await srv?.close(); srv = null })

  it('renames the old CueDeck source in OBS to LeurCast when it connects (scenes keep it)', async () => {
    srv = await startObsStandIn({})
    srv.obs.inputs.push({ inputName: 'CueDeck', inputKind: 'browser_source' })
    srv.obs.scenes[0].items.push({ id: 99, source: 'CueDeck', enabled: true })
    const settings: ObsSettings = { ...DEFAULT_OBS, enabled: true, port: srv.port }
    const logs: string[] = []
    link = new ObsLink({ settings: () => settings, password: () => '', pageUrl: () => null, size: () => ({ width: 1920, height: 1080 }), emit: () => {}, ws, pollMs: 60_000, retryMs: 100, log: (_l, m) => logs.push(m) })
    link.apply()
    const end = Date.now() + 5000
    while (!link.state().connected) { if (Date.now() > end) throw new Error('timed out'); await new Promise((r) => setTimeout(r, 20)) }
    const st = link.state()
    expect(srv.obs.inputs.map((i) => i.inputName)).toContain('LeurCast')
    expect(srv.obs.inputs.map((i) => i.inputName)).not.toContain('CueDeck')
    expect(srv.obs.scenes[0].items.find((i) => i.id === 99)?.source).toBe('LeurCast')
    expect(st.sourceExists).toBe(true)
    expect(logs.some((m) => /renamed the source “CueDeck”/.test(m))).toBe(true)
  })

  it('renames the old CueDeck input in vMix to LeurCast', async () => {
    let xml = '<vmix><version>27.0.0.49</version><edition>4K</edition><inputs><input key="old-1" number="1" type="Browser" title="CueDeck">CueDeck</input></inputs><overlays><overlay number="1"/></overlays><active>1</active><preview>1</preview><streaming>False</streaming><recording>False</recording><fadeToBlack>False</fadeToBlack></vmix>'
    const calls: string[] = []
    const fetch = (async (u: string) => {
      const url = new URL(u); calls.push(url.search)
      if (url.searchParams.get('Function') === 'SetInputName') { xml = xml.replace(/title="CueDeck">CueDeck/, `title="${url.searchParams.get('Value')}">${url.searchParams.get('Value')}`); return new Response('Function completed successfully.') }
      return new Response(xml)
    }) as typeof globalThis.fetch
    const settings: VmixSettings = { ...DEFAULT_VMIX, enabled: true }
    const v = new VmixLink({ settings: () => settings, password: () => '', pageUrl: () => null, fetch, pollMs: 60_000 })
    const st = await v.refresh()
    expect(calls.some((c) => c.includes('Function=SetInputName') && c.includes('Input=old-1') && c.includes('Value=LeurCast'))).toBe(true)
    expect(st.input).toEqual({ number: 1, title: 'LeurCast' })
    v.dispose()
  })

  it('the Companion module is LeurCast, and connections made with the old id carry over', () => {
    const m = JSON.parse(read('tools/companion-module/companion/manifest.json'))
    expect(m).toMatchObject({ id: 'leurcast-presenter', name: 'leurcast-presenter', shortname: 'leurcast', legacyIds: ['cuedeck-presenter'], manufacturer: 'LeurCast' })
    const main = read('tools/companion-module/src/main.js')
    expect(main).not.toMatch(/CUEDECK|\$\(cuedeck:/)
    expect(main).toContain("const v = this.label || 'leurcast'")
  })

  it('the stream process, temporary files and page bridge are named LeurCast', () => {
    expect(read('src/shared/captureLink.ts')).toContain("'--leurcast-capture'")
    expect(read('src/preload/capture.ts')).toContain("exposeInMainWorld('leurcastCapture'")
    expect(read('src/main/captureHelper.ts')).toContain("'leurcast-capture-profile'")
    expect(read('electron-builder.yml')).toContain('include: build/leurcast-installer.nsh')
    // Every CueDeck left in the app's code is one kept on purpose (saved ids, file formats, old names still accepted, history).
    const kept = /accentTheme: 'cuedeck'|'cuedeck'|CUEDECK_COLORS|cuedeck-countdown|cuedeck\/bundled-bibles|cuedeck-license-v1|LEGACY_DATA_FOLDERS|LEGACY_SOURCE_NAMES|x-cuedeck-key|X-CueDeck-Key|cueDeckTo|CueDeck is now LeurCast|CueDeck has a new name, LeurCast|CUEDECK_(E2E|LICENSE_SERVER|PCO_BASE|FB_BASE|TWITCH_BASE|STREAM_IN_PROCESS)|cuedeck: foreign-keys-off|'CueDeck \(ping\)'|earlier name|old CueDeck|cuedeck leurcast|leurcast cuedeck|cuedeck-slide-background|cuedeck-background|case 'cuedeck'|cuedeck: 'LeurCast'|before the app was renamed|before the rename|Earlier versions were called CueDeck|'CueDeck'|foreign-keys-off|old white CueDeck|showed LeurCast as CueDeck|show LeurCast, not CueDeck|still called CueDeck/i
    const files = (dir: string): string[] => readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]))
    const left = files('src').flatMap((f) => read(f).split('\n').map((l, i) => ({ f, i, l }))).filter((x) => /cuedeck/i.test(x.l) && !kept.test(x.l))
    expect(left.map((x) => `${x.f}:${x.i + 1}: ${x.l.trim().slice(0, 120)}`)).toEqual([])
  })
})
