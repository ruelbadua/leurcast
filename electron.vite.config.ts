import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { resolve } from 'path'
import { execSync } from 'child_process'

/** Which build this is: the commit and the day it was built (shown in Settings > Application). */
const commit = (() => { try { return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() } catch { return '' } })()
const build = { __LEURCAST_BUILD__: JSON.stringify({ commit, date: new Date().toISOString().slice(0, 10) }) }

const shared = { '@shared': resolve('src/shared') }

export default defineConfig({
  main: { resolve: { alias: shared }, define: build },
  preload: { resolve: { alias: shared }, build: { rollupOptions: { input: { index: resolve('src/preload/index.ts'), capture: resolve('src/preload/capture.ts') } } } },
  renderer: {
    root: 'src/renderer',
    plugins: [react(), tailwindcss()],
    resolve: { alias: { ...shared, '@': resolve('src/renderer/src') } },
    // Round 146: stream-countdown.html is the countdown frame the web server serves inside the stream page (main/countdownFrame.ts).
    build: { rollupOptions: { input: { index: resolve('src/renderer/index.html'), 'stream-countdown': resolve('src/renderer/stream-countdown.html') } } }
  }
})
