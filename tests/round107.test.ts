import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const read = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8')

describe('Round 107: touch on the designers, and the CI fixes', () => {
  it('every editable box keeps a finger drag for itself and ends it when the touch is cancelled', () => {
    for (const f of ['SlideCanvas', 'CountdownDesigner', 'StageEditor', 'AudienceEditor']) {
      const src = read(`src/renderer/src/operator/${f}.tsx`)
      expect(src, f).toMatch(/touchAction: (readOnly \? undefined : )?'none'/)
      expect(src, f).toContain('onPointerCancel={end}')
    }
    const handles = read('src/renderer/src/components/ResizeHandles.tsx')
    expect(handles).toContain("touchAction: 'none'")
    expect(handles).toContain('onPointerCancel')
  })

  it('pins semver 7.8.6 or later inside the packaging tools (npm audit, GHSA-rfgr-cjwv-66j6)', () => {
    const pkg = JSON.parse(read('package.json'))
    expect(pkg.overrides['app-builder-lib'].semver).toBe('^7.8.6')
    expect(pkg.overrides['electron-updater'].semver).toBe('^7.8.6')
    const lock = JSON.parse(read('package-lock.json'))
    for (const [path, v] of Object.entries<{ version?: string }>(lock.packages)) {
      if (!path.endsWith('node_modules/semver') || !v.version?.startsWith('7.')) continue
      const minor = Number(v.version.split('.')[1]), patch = Number(v.version.split('.')[2])
      expect(minor > 8 || (minor === 8 && patch >= 6), `${path} ${v.version}`).toBe(true)
    }
  })

  it('the UI test closes the first-service checklist before it can cover the window', () => {
    const e2e = read('e2e/app.e2e.mjs')
    expect(e2e).toContain("'Before your first service'")
    expect(e2e).toContain('the checklist did not open a second time')
  })
})
