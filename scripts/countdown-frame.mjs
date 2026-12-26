/**
 * Round 177: `npm run dev` builds only the main process, so the countdown frame of the stream page (stream-countdown.html) was
 * missing and the stream showed designed countdowns in their plain look. This builds that one page before the development run,
 * into node_modules/.cache (never packaged), and only when a source file is newer than the last build.
 */
import { existsSync, readdirSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(root, 'node_modules', '.cache', 'leurcast-frame'), page = join(out, 'stream-countdown.html')
const newest = (dir) => readdirSync(dir, { withFileTypes: true, recursive: true }).filter((e) => e.isFile()).reduce((m, e) => Math.max(m, statSync(join(e.parentPath, e.name)).mtimeMs), 0)
try {
  if (!existsSync(page) || statSync(page).mtimeMs < Math.max(newest(join(root, 'src', 'renderer')), newest(join(root, 'src', 'shared')))) {
    const [{ build }, react, tailwind] = await Promise.all([import('vite'), import('@vitejs/plugin-react'), import('@tailwindcss/vite')])
    await build({
      configFile: false, logLevel: 'warn', root: join(root, 'src', 'renderer'), base: './', plugins: [react.default(), tailwind.default()],
      resolve: { alias: { '@shared': join(root, 'src', 'shared'), '@': join(root, 'src', 'renderer', 'src') } },
      build: { outDir: out, emptyOutDir: true, chunkSizeWarningLimit: 5000, rollupOptions: { input: { 'stream-countdown': join(root, 'src', 'renderer', 'stream-countdown.html') } } }
    })
    console.log('Countdown designs for the stream: built.')
  }
} catch (e) {
  // The development run goes on: only designed countdowns on the stream keep their plain look.
  console.warn('Countdown designs for the stream could not be built:', e instanceof Error ? e.message : e)
}
