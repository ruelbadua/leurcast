import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import react from '@vitejs/plugin-react'
import tailwindcss from 'tailwindcss'
import autoprefixer from 'autoprefixer'
import { resolve } from 'path'
import { execSync } from 'child_process'

/** Which build this is: the commit and the day it was built (shown in Settings > Application). */
const commit = (() => { try { return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() } catch { return '' } })()
const build = { __CUEDECK_BUILD__: JSON.stringify({ commit, date: new Date().toISOString().slice(0, 10) }) }

const shared = { '@shared': resolve('src/shared') }

export default defineConfig({
  main: { plugins: [externalizeDepsPlugin()], resolve: { alias: shared }, define: build },
  preload: { plugins: [externalizeDepsPlugin()], resolve: { alias: shared }, build: { rollupOptions: { input: { index: resolve('src/preload/index.ts'), capture: resolve('src/preload/capture.ts') } } } },
  renderer: {
    root: 'src/renderer',
    plugins: [react()],
    resolve: { alias: { ...shared, '@': resolve('src/renderer/src') } },
    css: { postcss: { plugins: [tailwindcss({ config: resolve('tailwind.config.js') }), autoprefixer()] } },
    build: { rollupOptions: { input: resolve('src/renderer/index.html') } }
  }
})
