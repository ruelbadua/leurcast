/**
 * LeurCast Licence Maker: a small desktop app for the issuer. Make, move and check LeurCast licences without the command line.
 * Run it with `npm run license-maker`. It uses tools/licenseCore.mjs, the same code as `npm run license`.
 * The private key never leaves this computer; this app has no network code.
 */
import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { existsSync, readFileSync, statSync, writeFileSync } from 'fs'
import { dirname, join } from 'path'
import { fileURLToPath } from 'url'
import * as core from '../licenseCore.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const configFile = () => join(app.getPath('userData'), 'maker.json')
const config = () => { try { return JSON.parse(readFileSync(configFile(), 'utf8')) } catch { return {} } }
const saveConfig = (c) => writeFileSync(configFile(), JSON.stringify(c, null, 2))
/** The folder with the private key and the ledger: the one chosen in the app, else keys/ in the LeurCast project. */
const keyDir = () => config().dir || (app.isPackaged ? join(app.getPath('documents'), 'LeurCast Licences') : core.DEFAULT_DIR)
/** LeurCast's public key: from the project, or the copy packed with a built Licence Maker. */
const appKeyFile = () => [core.APP_KEY_FILE, join(process.resourcesPath ?? '', 'licenseKey.ts')].find((f) => existsSync(f)) ?? null
const appPem = () => { const f = appKeyFile(); return f ? core.appPublicPem(f) : null }

function state() {
  const dir = keyDir()
  return { dir, key: core.keyStatus(dir, appPem()), appKeyKnown: !!appPem(), canKeygen: !app.isPackaged && existsSync(core.APP_KEY_FILE), major: Math.max(1, core.packageMajor()), issued: core.list(dir).length }
}

/** Every handler returns { ok, value } or { ok: false, error } so the page can show a plain message. */
const handle = (name, fn) => ipcMain.handle(`maker:${name}`, async (_e, ...a) => {
  try { return { ok: true, value: await fn(...a) } } catch (err) { return { ok: false, error: err instanceof Error ? err.message : String(err) } }
})

let win = null
function register() {
  handle('state', () => state())
  handle('chooseDir', async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Folder with license-private.pem', properties: ['openDirectory', 'createDirectory'], defaultPath: keyDir() })
    if (r.canceled || !r.filePaths[0]) return state()
    saveConfig({ ...config(), dir: r.filePaths[0] }); return state()
  })
  handle('keygen', async () => {
    const dir = keyDir()
    if (app.isPackaged || !existsSync(core.APP_KEY_FILE)) throw new Error('Make a new key from the LeurCast project (npm run license -- keygen), so LeurCast is built with it.')
    if (core.keyStatus(dir).hasKey) throw new Error('This folder already has a key. Choose another folder for a new key.')
    const r = await dialog.showMessageBox(win, {
      type: 'warning', buttons: ['Make a new key', 'Cancel'], defaultId: 1, cancelId: 1, title: 'New signing key',
      message: 'Make a new signing key?',
      detail: 'Only do this if you have lost your key. LeurCast copies already installed keep accepting only the OLD key: licences made with the new key are refused ("not genuine") until you rebuild and reinstall LeurCast. If you have license-private.pem, choose Cancel and use Change folder… instead.'
    })
    if (r.response !== 0) return state()
    const k = core.keygen(dir, { appKeyFile: core.APP_KEY_FILE })
    await dialog.showMessageBox(win, { type: 'info', title: 'New signing key', message: `New key ${k.keyId} made.`, detail: `Saved to ${k.file}. Back it up now.\n\nThe project's src/main/licenseKey.ts now has the new public key: build and install LeurCast again (npm run dist) before sending licences, or LeurCast will refuse them.` })
    return state()
  })
  handle('parseRequest', (code) => core.parseRequest(code))
  handle('issue', (o) => core.issue(keyDir(), { ...o, allowNewLid: false }))
  handle('release', (code) => core.release(keyDir(), code))
  handle('check', (text) => core.check(text, appPem()))
  handle('list', () => core.list(keyDir()))
  handle('issuedText', (lid, device) => core.issuedText(keyDir(), lid, device))
  handle('openFile', async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Open a licence', filters: [{ name: 'LeurCast licence', extensions: ['cdlic', 'txt'] }], properties: ['openFile'] })
    if (r.canceled || !r.filePaths[0]) return null
    if (statSync(r.filePaths[0]).size > 8192) throw new Error('That file is too big to be a licence.')
    return readFileSync(r.filePaths[0], 'utf8')
  })
  handle('saveAs', async (text, name) => {
    if (typeof text !== 'string' || !text.startsWith('CDLIC1.')) throw new Error('Nothing to save.')
    const r = await dialog.showSaveDialog(win, { title: 'Save the licence', defaultPath: String(name || 'LeurCast.cdlic').replace(/[^\w.-]+/g, '-'), filters: [{ name: 'LeurCast licence', extensions: ['cdlic'] }] })
    if (r.canceled || !r.filePath) return null
    writeFileSync(r.filePath, text + '\n'); shell.showItemInFolder(r.filePath); return r.filePath
  })
  handle('openFolder', async () => { const p = core.paths(keyDir()).issued; const r = await shell.openPath(existsSync(p) ? p : keyDir()); if (r) throw new Error(r) })
  // A reply to the customer with the licence in it. Only mailto: links, so nothing else can be opened from the page.
  handle('mail', async (to, subject, body) => {
    const addr = typeof to === 'string' && /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(to.trim()) ? to.trim() : ''
    await shell.openExternal(`mailto:${encodeURIComponent(addr).replace('%40', '@')}?subject=${encodeURIComponent(String(subject).slice(0, 200))}&body=${encodeURIComponent(String(body).slice(0, 6000))}`)
  })
}

app.whenReady().then(() => {
  register()
  win = new BrowserWindow({
    width: 1080, height: 780, minWidth: 760, minHeight: 560, backgroundColor: '#0e1117', title: 'LeurCast Licence Maker', autoHideMenuBar: true,
    icon: [join(here, '../../build/icon.png'), join(process.resourcesPath ?? '', 'icon.png')].find((f) => existsSync(f)),
    webPreferences: { preload: join(here, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false }
  })
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (e) => e.preventDefault())
  void win.loadFile(join(here, 'index.html'))
})
app.on('window-all-closed', () => app.quit())
