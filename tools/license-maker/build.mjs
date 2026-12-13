/**
 * Packages the Licence Maker as a Windows app: npm run license-maker:dist
 * Output: dist-licence-maker/LeurCast Licence Maker <version>.exe (one portable file, nothing to install), plus an installer when built on Windows.
 * The app carries LeurCast's PUBLIC key (to check licences), never the private key: that stays in the folder you choose in the app
 * (by default Documents\LeurCast Licences). Build it on Windows for the LeurCast icon on the .exe; on Linux or macOS the .exe
 * gets Electron's default icon (the window still shows LeurCast's).
 *
 * Round 53: the app is sealed with Electron fuses, like LeurCast itself: it cannot be started as plain Node
 * (ELECTRON_RUN_AS_NODE), NODE_OPTIONS and --inspect are ignored, and it loads only its own checked app.asar. The Licence
 * Maker holds the signing key's folder, so nothing else may run code inside it.
 * `npm run license-maker:dist -- --dir` builds an unpacked copy for this computer instead (to check it).
 */
import { execFileSync } from 'child_process'
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { dirname, join, resolve } from 'path'
import { fileURLToPath } from 'url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '../..')
const stage = join(root, 'build', 'licence-maker-app')
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))

rmSync(stage, { recursive: true, force: true })
mkdirSync(join(stage, 'lib'), { recursive: true })
for (const f of ['preload.cjs', 'index.html', 'maker.css', 'maker.js']) cpSync(join(here, f), join(stage, f))
cpSync(join(root, 'tools', 'licenseCore.mjs'), join(stage, 'lib', 'licenseCore.mjs'))
writeFileSync(join(stage, 'main.mjs'), readFileSync(join(here, 'main.mjs'), 'utf8').replace("from '../licenseCore.mjs'", "from './lib/licenseCore.mjs'"))
writeFileSync(join(stage, 'package.json'), JSON.stringify({
  name: 'cuedeck-licence-maker', productName: 'LeurCast Licence Maker', version: pkg.version, description: 'Make, move and check LeurCast licences',
  author: pkg.author, main: 'main.mjs', type: 'module'
}, null, 2))

const onWindows = process.platform === 'win32'
const dirOnly = process.argv.includes('--dir')
const config = {
  appId: 'org.church.cuedeck.licencemaker', productName: 'LeurCast Licence Maker', copyright: `© ${new Date().getFullYear()} ${pkg.author ?? ''}`.trim(),
  electronVersion: pkg.devDependencies.electron.replace(/^[^\d]*/, ''),
  directories: { app: stage, output: join(root, 'dist-licence-maker'), buildResources: join(root, 'build') },
  files: ['**/*'],
  extraResources: [{ from: join(root, 'src/main/licenseKey.ts'), to: 'licenseKey.ts' }, { from: join(root, 'build/icon.png'), to: 'icon.png' }],
  win: { icon: join(root, 'build/icon.ico'), target: [{ target: 'portable', arch: ['x64'] }, ...(onWindows ? [{ target: 'nsis', arch: ['x64'] }] : [])], signAndEditExecutable: onWindows },
  portable: { artifactName: 'LeurCast Licence Maker ${version}.exe' },
  nsis: { artifactName: 'LeurCast Licence Maker Setup ${version}.exe', oneClick: false, allowToChangeInstallationDirectory: true, shortcutName: 'LeurCast Licence Maker' },
  asar: true,
  electronFuses: {
    runAsNode: false,
    enableCookieEncryption: true,
    enableNodeOptionsEnvironmentVariable: false,
    enableNodeCliInspectArguments: false,
    enableEmbeddedAsarIntegrityValidation: true,
    onlyLoadAppFromAsar: true
  },
  npmRebuild: false, publish: null
}
const cfgFile = join(root, 'build', 'licence-maker.builder.json')
writeFileSync(cfgFile, JSON.stringify(config, null, 2))
const bin = join(root, 'node_modules', '.bin', onWindows ? 'electron-builder.cmd' : 'electron-builder')
if (!existsSync(bin)) { console.error('electron-builder is missing: run npm install first.'); process.exit(1) }
const target = dirOnly ? ['--dir'] : ['--win', '--x64']
execFileSync(bin, [...target, '--config', cfgFile, '--publish', 'never'], { cwd: root, stdio: 'inherit', shell: onWindows })
console.log(`\nDone: ${join(root, 'dist-licence-maker')}`)
