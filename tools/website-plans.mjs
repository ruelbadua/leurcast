#!/usr/bin/env node
/**
 * Round 57: rewrites docs/website/cuedeck-plans.{json,md,html} (the Free, Pro and Studio list for LeurCast's website) from
 * src/shared/plans.ts. The work is done by tests/websitePlans.test.ts, which also fails in CI when the files are out of date.
 */
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const r = spawnSync(process.execPath, [join(root, 'node_modules', 'vitest', 'vitest.mjs'), 'run', 'tests/websitePlans.test.ts'], {
  cwd: root, stdio: 'inherit', env: { ...process.env, CUEDECK_WRITE_PLANS: '1' }
})
process.exit(r.status ?? 1)
