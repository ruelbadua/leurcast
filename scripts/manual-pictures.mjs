/**
 * Round 213: takes the pictures of the User Manual from the real app: npm run build, then npm run manual:pictures. It works in a new,
 * empty library with practice songs that is thrown away afterwards; your own library is not opened. The pictures go to
 * src/guide/manual/pictures. Names after the command take only those: npm run manual:pictures -- window songs
 * On Linux without a screen: xvfb-run -a -s "-screen 0 3200x2000x24" npm run manual:pictures
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const require = createRequire(import.meta.url)
const { _electron } = require('playwright-core')
const root = resolve(import.meta.dirname, '..'), out = join(root, 'src/guide/manual/pictures'), only = process.argv.slice(2)
const profile = mkdtempSync(join(tmpdir(), 'leurcast-pictures-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const WIDTH = 1366, HEIGHT = 768, WIDEST = 1400
mkdirSync(out, { recursive: true })
const film = join(profile, 'camera.y4m'); camera(film)

const app = await _electron.launch({ executablePath: require('electron'), args: [root, `--profile-dir=${profile}`, '--force-device-scale-factor=2', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${film}`, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])], env: { ...process.env, CUEDECK_E2E: '1' } })
let op = null, failed = 0
try {
  for (let i = 0; i < 120 && !op; i++) { op = app.windows().find((w) => w.url().includes('#/operator')) ?? null; if (!op) await sleep(250) }
  op.setDefaultTimeout(6000)
  await op.getByRole('button', { name: 'New song' }).waitFor({ timeout: 40_000 })
  await app.evaluate(({ BrowserWindow }, [w, h]) => { const b = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes('operator')); b.unmaximize(); b.setContentSize(w, h) }, [WIDTH, HEIGHT])
  await library()
  await pictures()
} finally {
  await app.evaluate(({ app: a }) => a.exit(0)).catch(() => {})
  await sleep(500)
  rmSync(profile, { recursive: true, force: true })
}
process.exit(failed ? 1 : 0)

/** A practice camera: someone at a pulpit, drawn with circles and boxes (nobody's picture). A short film in the plainest format there is. */
function camera(file) {
  const W = 640, H = 360, frames = 10, parts = [Buffer.from(`YUV4MPEG2 W${W} H${H} F10:1 Ip A1:1 C420jpeg\n`)]
  const yuv = ([r, g, b]) => [0.299 * r + 0.587 * g + 0.114 * b, 128 - 0.169 * r - 0.331 * g + 0.5 * b, 128 + 0.5 * r - 0.419 * g - 0.081 * b].map((v) => Math.max(0, Math.min(255, Math.round(v))))
  const at = (x, y, n) => {
    const cx = 330 + 3 * Math.sin(n / frames * 6.283), box = (l, t, r, b) => x >= l && x < r && y >= t && y < b, ball = (px, py, rx, ry) => ((x - px) / rx) ** 2 + ((y - py) / ry) ** 2 < 1
    if (box(262, 236, 398, 250) || (y >= 250 && Math.abs(x - 330) < 58 - (y - 250) * 0.12)) return y < 250 ? [150, 98, 56] : box(326, 272, 334, 330) || box(312, 286, 348, 294) ? [226, 190, 120] : [112, 70, 40] // the pulpit, with a cross
    if (ball(cx, 128, 27, 34)) return y < 112 - Math.abs(x - cx) * 0.2 || Math.abs(x - cx) > 23 ? [52, 36, 30] : ball(cx - 9, 126, 2.5, 3) || ball(cx + 9, 126, 2.5, 3) ? [40, 28, 26] : ball(cx, 144, 8, 2.5) ? [150, 70, 62] : [206, 156, 124]
    if (box(cx - 10, 150, cx + 10, 176)) return [190, 140, 110]
    if (y >= 168 && ball(cx, 236, 62, 70)) return Math.abs(x - cx) < 12 - (y - 168) * 0.12 ? [238, 240, 244] : [44, 62, 104]
    const lamp = [120, 520].reduce((s, l) => s + Math.max(0, 1 - Math.hypot((x - l) / 150, (y - 40) / 230)), 0), wall = y > 300 ? [70, 46, 40] : Math.floor(x / 40) % 2 ? [74, 58, 82] : [68, 53, 77]
    return wall.map((v, i) => v + lamp * [110, 80, 40][i])
  }
  for (let n = 0; n < frames; n++) {
    const Y = Buffer.alloc(W * H), U = Buffer.alloc(W * H / 4), V = Buffer.alloc(W * H / 4)
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const [a, u, v] = yuv(at(x, y, n)); Y[y * W + x] = a; if (!(x % 2) && !(y % 2)) { U[(y / 2) * W / 2 + x / 2] = u; V[(y / 2) * W / 2 + x / 2] = v } }
    parts.push(Buffer.from('FRAME\n'), Y, U, V)
  }
  writeFileSync(file, Buffer.concat(parts))
}

/** Practice songs and a service. The words were written for LeurCast; nothing here belongs to anyone else. */
async function library() {
  await op.evaluate(async () => {
    localStorage.setItem('shepherd.tourSeen', '1')
    await window.api.settings.set('setupChecklistDone', true)
    const A = window.api, base = await A.presentations.get((await A.presentations.list({ query: '', templates: true, trashed: false }))[0].id)
    const song = (title, author, key, background, tags, parts, arrangements) => A.songs.create({ title, author, copyright: '', licenseInfo: '', ccliNumber: '', language: 'English', tags, key, background, backgroundMedia: null, format: { ...base.format, fontFamily: 'Inter Variable' }, originalImport: null, arrangements,
      sections: parts.map(([kind, label, ...slides], i) => ({ id: `p${i}`, kind, label, slides: slides.map((body, j) => ({ id: `p${i}s${j}`, body, notes: '', background: null, media: null, format: null })) })) })
    const chorus = ['chorus', 'Chorus', '[C]Sing, all the [G]earth, sing [Am]joy to the [F]King\n[C]Every new [G]morning is His'], light = [
      ['verse', 'Verse 1', '[C]Morning light upon the [F]hills\n[C]Every voice be[G]gins to sing', '[Am]Over valley, over [F]sea\n[G]Hear the bells of morning [C]ring'], chorus,
      ['verse', 'Verse 2', '[C]Through the shadow and the [F]rain\n[C]You have led us [G]by the hand'], ['bridge', 'Bridge', '[Am]Day by day and [F]night by night\n[C]We will tell what You have [G]done']]
    const morning = await song('Morning Light', 'LeurCast practice song', 'C', '#16324f', 'Opening, Praise', light, [{ id: 'short', name: 'Short', order: ['Verse 1', 'Chorus', 'Bridge', 'Chorus'] }])
    await song('Children of the Day', 'LeurCast practice song', 'G', '#3b2f63', 'Youth', [['verse', 'Verse 1', 'We are children of the day\nWalking home along the way']])
    const evening = await song('Evening Prayer', 'LeurCast practice song', 'D', '#1f2a44', 'Closing', [['verse', 'Verse 1', 'Now the quiet evening falls\nLamps are burning in the halls'], ['chorus', 'Chorus', 'Stay with us until the dawn\nStay when all the light is gone']])
    await song('Gather Us In Song', 'LeurCast practice song', 'F', '#14463c', 'Opening', [['verse', 'Verse 1', 'Come from near and come from far\nCome exactly as you are']])
    // A presentation: a title, two points with a picture of nobody's making (shapes), and a slide with a list.
    const box = (id, x, y, w, h, text, format, more) => ({ id, kind: 'text', x, y, w, h, text, format, assetId: null, fit: 'contain', ...more }), shape = (id, x, y, w, h, kind, color, more) => ({ id, kind: 'shape', x, y, w, h, text: '', format: null, assetId: null, fit: 'cover', shape: kind, fill: { type: 'solid', color }, ...more })
    const slide = (id, name, background, elements, more) => ({ id, name, background, media: null, playback: null, notes: '', elements, ...more }), left = { align: 'left', fontFamily: 'Inter Variable' }
    const come = (type, delayMs, durationMs = 600) => ({ animation: { type, delayMs, durationMs, step: 0 } })
    const deck = { title: 'A Grateful Heart', category: 'sermon', isTemplate: false, background: '#16324f', backgroundMedia: null, format: { ...base.format, fontFamily: 'Inter Variable', color: '#ffffff' }, slides: [
      slide('d1', 'Title', '#16324f', [shape('d1a', 62, 22, 30, 53.3, 'ellipse', '#f0b04a', { name: 'Sun', ...come('zoom', 0, 900) }), shape('d1b', 8, 66, 20, 1.6, 'rect', '#f0b04a', { name: 'Line', ...come('wipe-from-left', 1500) }), box('d1c', 7, 26, 60, 36, 'A Grateful\nHeart', { ...left, fontScale: 150, weight: 800, bold: true }, { name: 'Title', ...come('slide-up', 500, 800) }), box('d1d', 7, 71, 50, 10, 'Psalm 100', { ...left, fontScale: 60, weight: 400, bold: false }, { name: 'Bible passage', ...come('fade', 2000) })]),
      slide('d2', 'First point', '#14463c', [box('d2a', 8, 12, 84, 18, '1. Say thank you', { ...left, fontScale: 95 }), box('d2b', 8, 38, 70, 46, 'For the morning\nFor each other\nFor daily bread', { ...left, fontScale: 72, weight: 400, bold: false, vAlign: 'top', list: 'bullet', lineHeight: 1.5 })], { notes: 'Tell the story of the harvest' }),
      slide('d3', 'Second point', '#4a2b3d', [box('d3a', 8, 12, 84, 18, '2. Share what you have', { ...left, fontScale: 95 }), shape('d3b', 40, 40, 20, 36, 'heart', '#e8788a')]),
      slide('d4', 'Closing', '#1f2a44', [box('d4a', 10, 32, 80, 36, 'Give thanks\nevery day', { fontScale: 130, weight: 800, bold: true })])] }
    await A.presentations.create(deck)
    await A.presentations.create({ ...deck, title: 'This Week', category: 'announcements', slides: [slide('w1', 'Youth evening', '#3b2f63', [box('w1a', 10, 30, 80, 40, 'Youth evening\nFriday at 7', { fontScale: 110 })])] })
    let p = await A.playlists.create({ name: 'Sunday Service', eventName: 'Morning', serviceDate: new Date().toLocaleDateString('en-CA'), isTemplate: false })
    const bible = (await A.bible.install('web')).abbreviation // a free one that comes with the app
    const text = (title, words, background) => ({ type: 'slide', title, text: words, background, media: null })
    const cue = { mode: 'duration', durationSec: 300, toTime: '10:00', caption: 'The service starts in' }
    for (const item of [{ type: 'slide', title: 'Countdown', text: '', background: '#0b1220', countdown: cue }, text('Welcome', 'Welcome\nWe are glad you are here', '#22315a'), { type: 'song', songId: morning.id }, { type: 'song', songId: evening.id },
      { type: 'bible', translation: bible, reference: 'Psalm 100:1-2', options: (await A.settings.get()).bible.options }, text('Sermon', 'A Grateful Heart', '#4a2b3d'), text('Offering', 'Offering', '#1d4036')]) p = await A.playlists.addItem(p.id, item)
    const at = (title) => p.items.find((i) => i.title === title)?.id
    for (const [title, min] of [['Welcome', 3], ['Morning Light', 5], ['Evening Prayer', 5], ['Sermon', 30], ['Offering', 4]]) if (at(title)) p = await A.playlists.updateItem(p.id, at(title), { plannedSec: min * 60, ...(title === 'Morning Light' ? { notes: 'Wait for the band', hotkey: 'G' } : {}) })
    p = await A.playlists.setItemGroup(p.id, [at('Morning Light'), at('Evening Prayer')], 'Worship')
    await A.sermon.save(p.id, { title: 'A Grateful Heart', body: '# Welcome\nThank everyone for coming\n- Read Psalm 100\n- A story about the harvest\n---\n# First point\nGive thanks **every day**' })
  })
  await op.reload()
  await op.getByRole('button', { name: 'New song' }).waitFor({ timeout: 20_000 })
  for (let calm = 0; calm < 4;) { // the welcome windows of a first start
    const open = await op.evaluate(() => { const d = [...document.querySelectorAll('.fixed.inset-0')].pop(); if (!d) return false; [...d.querySelectorAll('button')].find((b) => /skip|close|not now|later|got it|start free/i.test(`${b.textContent}${b.ariaLabel ?? ''}`))?.click(); return true })
    if (open) { await op.keyboard.press('Escape'); calm = 0 } else calm++
    await sleep(250)
  }
}

/** The box around some parts of the window, with a little room. */
async function around(selectors, room = 8) {
  const b = await op.evaluate((list) => {
    const r = list.flatMap((s) => [...document.querySelectorAll(s)]).map((e) => { // only what shows: a list that scrolls hides the rest
      const r = e.getBoundingClientRect(), b = { left: r.left, top: r.top, right: r.right, bottom: r.bottom }
      for (let p = e.parentElement; p; p = p.parentElement) if (getComputedStyle(p).overflow !== 'visible') { const q = p.getBoundingClientRect(); b.left = Math.max(b.left, q.left); b.top = Math.max(b.top, q.top); b.right = Math.min(b.right, q.right); b.bottom = Math.min(b.bottom, q.bottom) }
      return { ...b, width: b.right - b.left, height: b.bottom - b.top }
    }).filter((x) => x.width > 0 && x.height > 0)
    return r.length ? { l: Math.min(...r.map((x) => x.left)), t: Math.min(...r.map((x) => x.top)), r: Math.max(...r.map((x) => x.right)), b: Math.max(...r.map((x) => x.bottom)) } : null
  }, selectors)
  if (!b) throw new Error(`nothing shows for ${selectors.join(', ')}`)
  const x = Math.max(0, b.l - room), y = Math.max(0, b.t - room)
  return { x, y, width: Math.min(WIDTH, b.r + room) - x, height: Math.min(HEIGHT, b.b + room) - y }
}
/** Nothing of the computer the pictures are made on may show: secret keys, its hardware code and its folders are written over. */
async function tidy() { await op.evaluate(() => {
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), clean = (s) => s.replace(/key=[\w-]+/g, 'key=…').replace(/passphrase=[\w-]+/g, 'passphrase=…').replace(/\b[0-9A-Z]{4}(-[0-9A-Z]{4}){3}\b/g, '1A2B-3C4D-5E6F-7A8B').replace(/(\/[\w.-]+){2,}/g, (s) => /^\/(root|home|tmp)/.test(s) ? 'C:\\Users\\Church\\LeurCast' : s).replace('linux x64', 'win32 x64').replace(/[\w.]+@gmail\.com/g, 'the e-mail address')
  for (let n = w.nextNode(); n; n = w.nextNode()) { const c = clean(n.data); if (c !== n.data) n.data = c }
  for (const i of document.querySelectorAll('input[readonly],textarea[readonly]')) { const c = clean(i.value); if (c !== i.value) i.value = c }
}) }
/** One picture: the parts it shows (or the whole window), cut to a height if given, saved small. */
async function snap(name, selectors, { room, height, badges, rows = 1, other } = {}) {
  await op.mouse.move(WIDTH / 2, 2); await sleep(500); await tidy()
  if (badges) await op.evaluate((list) => list.forEach(([sel, dx, dy], i) => {
    const r = document.querySelector(sel).getBoundingClientRect(), b = document.createElement('div')
    b.className = 'picture-badge'; b.textContent = String(i + 1)
    b.style.cssText = `position:fixed;z-index:99999;left:${r.left + r.width * dx - 17}px;top:${r.top + r.height * dy - 17}px;width:34px;height:34px;border-radius:50%;background:#f5b301;color:#111;font:700 19px/34px sans-serif;text-align:center;box-shadow:0 0 0 3px #111`
    document.body.append(b)
  }), badges)
  const clip = selectors ? await around(selectors, room) : { x: 0, y: 0, width: WIDTH, height: HEIGHT }
  if (height) clip.height = Math.min(clip.height, height)
  const png = (await (other ?? op).screenshot(other ? {} : { clip, animations: 'disabled' })).toString('base64')
  await op.evaluate(() => document.querySelectorAll('.picture-badge').forEach((b) => b.remove()))
  const webp = await op.evaluate(async ([data, widest, rows]) => {
    const img = new Image(); img.src = `data:image/png;base64,${data}`; await img.decode()
    const w = img.width / rows, k = Math.min(1, widest / w), c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(img.height * k) * rows + 12 * (rows - 1)
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; for (let i = 0; i < rows; i++) g.drawImage(img, i * w, 0, w, img.height, 0, i * (Math.round(img.height * k) + 12), c.width, Math.round(img.height * k)) // a long bar: its halves under each other
    return c.toDataURL('image/webp', 0.82).split(',')[1]
  }, [png, WIDEST, rows])
  writeFileSync(join(out, `${name}.webp`), Buffer.from(webp, 'base64'))
  console.log(`  ${name}.webp  ${Math.round(webp.length * 0.75 / 1024)} KB  ${Math.round(clip.width)} × ${Math.round(clip.height)}`)
}

async function pictures() {
  const click = (sel) => op.locator(sel).first().click(), escape = async () => { await op.keyboard.press('Escape'); await sleep(300) }
  const page = async (id) => { await click(`[data-module="${id}"]`); await sleep(400) }, name = (n) => op.getByRole('button', { name: n, exact: true }).first().click()
  const dialog = '[role="dialog"][aria-modal="true"]'
  // Each picture brings the window to its place by itself, so one alone can be taken again.
  const song = async () => { await page('songs'); await op.locator('[data-sidebar] li').filter({ hasText: 'Morning Light' }).first().click(); await sleep(500) }
  const service = async (item) => { await page('playlist'); const tab = op.locator('[data-part="tab-services"]'); if (await tab.count()) { await tab.first().click(); await sleep(300) } await op.locator('[data-sidebar] li').filter({ hasText: 'Sunday Service' }).first().click(); await sleep(600)
    if (item) { await op.locator('[data-sidebar] li').filter({ hasText: item }).last().click(); await sleep(500) } }
  const quiet = () => op.getByText('Opened the audience screen').waitFor({ state: 'hidden', timeout: 15_000 }) // the message goes away by itself
  const live = async () => { await song(); await click('[data-go-live]'); await sleep(900); await quiet() }
  const end = async () => { await op.evaluate(() => window.api.live.dispatch({ type: 'clearAll' })).catch(() => {}); await sleep(400) }
  const studio = async (tab) => { await song(); await click('[data-edit-song]'); await op.locator(`${dialog} aside`).first().waitFor(); await sleep(500); if (tab) { await op.locator(`${dialog} [role="tab"]`).filter({ hasText: tab }).first().click(); await sleep(400) } }
  const deck = async (n = 1) => { await page('presentation'); await op.locator('[data-sidebar] li').filter({ hasText: 'A Grateful Heart' }).first().click(); await sleep(500); await op.locator(`main button[aria-label^="${n}. "]`).first().click(); await sleep(400) }
  const design = async (tab, object) => { await deck(); await op.getByRole('button', { name: 'Open the slide designer…' }).first().click(); await op.locator('[data-design-canvas]').first().waitFor(); await sleep(500)
    if (object) await op.locator(`[data-object="${object}"]`).last().click(); if (tab && !(await op.locator(`[data-design-panel="${tab}"]`).count())) await click(`[data-rail="${tab}"]`); await sleep(700) }
  const leave = async () => { await op.locator(dialog).getByRole('button', { name: 'Done', exact: true }).first().click(); await sleep(400) }
  const bible = async (view = 'Browser') => { await page('scripture'); await op.getByRole('radio', { name: view, exact: true }).click(); await sleep(400) }
  const psalm = async () => { await bible(); const find = op.getByLabel('Search by reference or verse text'); await find.fill('Psalm 100:1-2'); await sleep(400); await find.press('Enter'); await sleep(600) }
  // Practice files, made here: skies drawn on a canvas, a short video of one, and a tone. Only the media pictures need them.
  let made = false
  const files = async () => {
    if (made) return
    const folder = join(profile, 'Church pictures'); mkdirSync(folder)
    const drawn = await op.evaluate(async () => {
      const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 1280; c.height = 720
      const sky = (top, low, hill, sun) => { const f = g.createLinearGradient(0, 0, 0, 720); f.addColorStop(0, top); f.addColorStop(1, low); g.fillStyle = f; g.fillRect(0, 0, 1280, 720)
        g.fillStyle = '#ffe9b0'; g.beginPath(); g.arc(sun, 300, 70, 0, 7); g.fill()
        for (const [k, y] of [[0.55, 470], [1, 560]]) { g.globalAlpha = k; g.fillStyle = hill; g.beginPath(); g.moveTo(0, 720); for (let x = 0; x <= 1280; x += 20) g.lineTo(x, y + 50 * Math.sin(x / 170 + y)); g.lineTo(1280, 720); g.fill() } g.globalAlpha = 1 }
      const out = {}, b64 = (blob) => new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result.split(',')[1]); f.readAsDataURL(blob) })
      for (const [name, ...a] of [['Sunrise hills', '#27406b', '#f0a860', '#1c3b32', 900], ['Evening sky', '#1d1b3a', '#b0567a', '#241a35', 380], ['Green valley', '#6fb0d8', '#d8ecd0', '#2f6b45', 1050], ['Winter morning', '#8fa9c4', '#eef3f7', '#5c7489', 240]]) { sky(...a); out[`${name}.png`] = await b64(await new Promise((r) => c.toBlob(r))) }
      const type = 'video/mp4;codecs=avc1.42E01F', rec = new MediaRecorder(c.captureStream(25), { mimeType: MediaRecorder.isTypeSupported(type) ? type : 'video/webm;codecs=vp8' }), parts = []; rec.ondataavailable = (e) => parts.push(e.data)
      let n = 0; const paint = setInterval(() => sky('#1b2c50', '#e39a63', '#20352f', 200 + n++ * 5), 40); rec.start(); await new Promise((r) => setTimeout(r, 6000)); clearInterval(paint); await new Promise((r) => { rec.onstop = r; rec.stop() })
      out[`Harvest film.${rec.mimeType.includes('mp4') ? 'mp4' : 'webm'}`] = await b64(new Blob(parts)); return out
    })
    for (const [n, data] of Object.entries(drawn)) writeFileSync(join(folder, n), Buffer.from(data, 'base64'))
    const wav = Buffer.alloc(44 + 16000 * 2 * 20); wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(16000, 24); wav.writeUInt32LE(32000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(wav.length - 44, 40)
    for (let i = 0; i < 320000; i++) wav.writeInt16LE(Math.round(900 * Math.sin(i / 11)), 44 + i * 2)
    writeFileSync(join(folder, 'Quiet tone.wav'), wav)
    const r = await op.evaluate((paths) => window.api.media.importPaths(paths), [...Object.keys(drawn).slice(0, 3), Object.keys(drawn).at(-1), 'Quiet tone.wav'].map((n) => join(folder, n)))
    if (r.errors.length) throw new Error(r.errors.join(' · '))
    const film = r.added.find((a) => a.type === 'video'); await op.evaluate((id) => window.api.media.setMarkers(id, [{ id: 'm1', name: 'Testimony', ms: 1500 }, { id: 'm2', name: 'Thank you', ms: 4000 }]), film.id)
    await app.evaluate(({ dialog: d }, path) => { d.showOpenDialog = async () => ({ canceled: false, filePaths: [path] }) }, folder) // “Add a folder…” gets this one
    made = true
    await page('songs'); await op.reload(); await op.getByRole('button', { name: 'New song' }).waitFor({ timeout: 20_000 }); await sleep(1500)
  }
  const media = async (kind = 'Media library') => { await files(); await op.getByRole('button', { name: 'Media library', exact: true }).first().click(); await op.getByRole('menuitem', { name: kind, exact: true }).click(); await sleep(900) }
  const file = (n) => op.locator('[data-asset]').filter({ hasText: n }).first()
  const more = async (n) => { await op.getByRole('button', { name: 'More', exact: true }).first().click(); await op.getByRole('menuitem', { name: n, exact: true }).click(); await sleep(500) }
  // The page of the timers, with practice timers, messages, props and a schedule; the audience and stage pages; and their editors.
  const fill = async () => {
    await op.evaluate(async () => {
      const A = window.api, set = (k, v) => A.settings.set(k, v), news = (await A.presentations.list({ query: 'This Week', templates: false, trashed: false }))[0].id
      const say = (id, name, text, target, more) => ({ id, name, text, target, position: 'lower', autoHideSec: 0, scroll: false, fontScale: 100, color: '#ffffff', background: '#000000', opacity: 70, ...more })
      const prop = (id, name, kind, x, y, w, h, more) => ({ id, name, kind, assetId: null, text: '', timerId: null, x, y, w, h, opacity: 100, color: '#ffffff', fontScale: 70, ...more })
      await set('timers', [{ id: 't1', name: 'Sermon', kind: 'countdown', durationSec: 1800, toTime: '09:30', overrun: 'continue' }, { id: 't2', name: 'Lunch starts in', kind: 'toTime', durationSec: 300, toTime: '12:15', overrun: 'stop' }])
      await set('messages', [say('m1', 'Nursery', 'Nursery: parents please come to the foyer', 'audience', { autoHideSec: 30 }), say('m2', 'Slow down', 'Slow down', 'stage', { autoHideSec: 15 })])
      await set('props', [prop('p1', 'Speaker', 'lowerThird', 5, 72, 60, 20, { text: 'Maria Santos', text2: 'Youth leader', accent: '#f0b04a' }), prop('p2', 'Scoreboard', 'scoreboard', 20, 3, 60, 14, { teams: [{ name: 'Lions', score: 3, color: '#3aa6ff' }, { name: 'Eagles', score: 2, color: '#f43f5e' }], period: '1st', accent: '#facc15' }), prop('p3', 'Announcements', 'slideshow', 0, 0, 100, 100, { presentationId: news, interval: 8 })])
      await set('schedule', [{ id: 's1', name: 'Countdown', enabled: true, time: '09:55', days: [0], date: null, do: { type: 'countdown' } }, { id: 's2', name: 'Announcements', enabled: true, time: '09:30', days: [0], date: null, do: { type: 'prop', op: 'show', propId: 'p3' } }])
      await set('extraOutputs', [{ id: 'left', name: 'Side wall left', displayId: null, width: 512, height: 1024, placement: 'fit', offsetX: 0, offsetY: 0, show: 'slides', place: 'middle-center', textWidth: 92, textSize: 100, align: 'center', background: 'live', own: { kind: 'color', color: '#000000', color2: '#1b3a6b', angle: 160, assetId: null, motion: null, dim: 0 }, messages: false, videos: 'cover' }])
    })
    await op.reload(); await op.getByRole('button', { name: 'New song' }).waitFor({ timeout: 20_000 }); await sleep(800)
  }
  const show = async (tab) => { await fill(); await page('overlays'); await click(`[data-part="timers-tab-${tab}"]`); await sleep(600) }
  const layout = async (which, button) => { await page(which); if (button) { await op.locator('main,section').getByRole('button', { name: button }).first().click(); await op.locator(dialog).first().waitFor(); await sleep(1200) } }
  const saved = async () => { await op.getByText('Changes saved', { exact: true }).last().waitFor({ state: 'hidden', timeout: 15_000 }); await sleep(300) }
  const countdown = async (tab) => { await show('countdown'); await op.getByRole('button', { name: 'Open the countdown editor' }).first().click(); await op.locator(dialog).first().waitFor(); if (tab) await op.locator(dialog).getByRole('tab', { name: tab, exact: true }).click(); await sleep(1500) }
  // A named camera for the pages about cameras and the stream, a practice mixer, and a key that is said to be saved (there is none).
  let named = false
  const cameras = async (more) => {
    if (!named) {
      await app.evaluate(({ ipcMain }) => { for (const [k, v] of [['stream:keyInfo', { hasKey: true, persistent: true }], ['stream:audioDevices', [{ id: 'Mixer (USB Audio)', label: 'Mixer (USB Audio)' }]], ['record:defaultFolder', 'C:\\Users\\Church\\Videos\\LeurCast Recordings']]) { ipcMain.removeHandler(k); ipcMain.handle(k, () => v) } })
      await app.context().addInitScript(() => { // the one practice camera as two: a capture card, and a USB camera
        const m = navigator.mediaDevices, list = m.enumerateDevices.bind(m), open = m.getUserMedia.bind(m); let real = ''
        m.enumerateDevices = async () => (await list()).flatMap((d) => { if (d.kind !== 'videoinput') return []; real = d.deviceId; const as = (deviceId, label) => ({ deviceId, groupId: label, kind: d.kind, label }); return [as(d.deviceId, 'HDMI capture card'), as('second', 'USB camera')] })
        m.getUserMedia = (c) => open(JSON.parse(JSON.stringify(c).replaceAll('"second"', JSON.stringify(real))))
      })
      await op.reload(); await op.getByRole('button', { name: 'New song' }).waitFor({ timeout: 20_000 })
      named = true
    }
    await op.evaluate(async (more) => {
      const A = window.api, s = await A.settings.get(), devices = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput'), scene = { corner: 'br', size: 28, side: 'right', ratio: 40 }
      const src = (id, name, i, mirror) => ({ id, name, deviceId: devices[i].deviceId, deviceLabel: ['HDMI capture card', 'USB camera'][i], mirror })
      await A.settings.set('camera', { ...s.camera, deviceId: devices[0].deviceId, deviceLabel: 'HDMI capture card', sources: [src('c1', 'Pulpit', 0, false), src('c2', 'Band', 1, true)], screen: { ...scene, layout: 'off' }, stream: { ...scene, layout: 'pip' } })
      await A.settings.set('stream', { ...s.stream, audioDevice: 'Mixer (USB Audio)', extras: [] })
      for (const [k, v] of Object.entries(more ?? {})) await A.settings.set(k, k === 'stream' ? { ...(await A.settings.get()).stream, ...v } : v)
    }, more)
    await op.reload(); await op.getByRole('button', { name: 'New song' }).waitFor({ timeout: 20_000 }); await sleep(800)
  }
  const control = async (tab) => { await more('Macros, audio, streaming'); await op.getByRole('tab', { name: tab, exact: true }).click(); await sleep(2500) }
  const top = async (sel) => { await op.locator(sel).first().evaluate((e) => e.scrollIntoView({ block: 'start' })); await sleep(500) }
  const look = { id: 'l1', name: 'Sermon', background: { kind: 'gradient', color: '#16324f', color2: '#3b2f63', angle: 135, assetId: null, motion: null, dim: 0 }, program: { size: 76, x: 21, y: 7, radius: 3, border: 4, borderColor: '#f0b04a', shadow: true }, layers: [
    { id: 'w1', kind: 'text', name: 'Welcome', visible: true, x: 2, y: 88, w: 60, h: 9, opacity: 100, text: 'Welcome to {church}', font: 'Inter', size: 5, color: '#ffffff', bold: true, align: 'left', shadow: true, plate: false, plateColor: '#000000' }, { id: 'w2', kind: 'text', name: 'Clock', visible: true, x: 80, y: 88, w: 17, h: 9, opacity: 100, text: '{time}', font: 'Inter', size: 5, color: '#f0b04a', bold: true, align: 'right', shadow: false, plate: false, plateColor: '#000000' }] }
  // The settings, the phone page and the other programs: practice addresses, people and scenes.
  const settings = async (tab, sel) => { await escape(); await click('[data-app-menu]'); await op.getByRole('menuitem', { name: 'Settings…' }).click(); await op.locator('[data-settings-nav] [role="tab"]').filter({ hasText: tab }).first().click(); await sleep(1500); if (sel) await top(sel) }
  const card = async (heading) => { await op.getByRole('heading', { name: heading }).first().evaluate((h) => { document.querySelectorAll('[data-picture-card]').forEach((e) => delete e.dataset.pictureCard); const e = h.closest('section') ?? h.parentElement; e.dataset.pictureCard = ''; e.scrollIntoView({ block: 'start' }) }); await sleep(400) }
  const network = async (more) => {
    await app.evaluate(({ ipcMain }) => { ipcMain.removeHandler('network:check'); ipcMain.handle('network:check', () => ({ items: [], findings: [], raw: { server: { running: false } } })); const os = process.getBuiltinModule('os'); os.networkInterfaces = () => ({ 'Wi-Fi': [{ address: '192.168.1.20', netmask: '255.255.255.0', family: 'IPv4', internal: false, mac: '00:00:00:00:00:00', cidr: '192.168.1.20/24' }] }) })
    await op.evaluate(async (more) => { const A = window.api, n = (await A.settings.get()).network; await A.settings.set('network', { ...n, remoteEnabled: true, outputEnabled: true, users: [], ...more }) }, more)
    await op.reload(); await op.getByRole('button', { name: 'New song' }).waitFor({ timeout: 20_000 }); await sleep(800)
  }
  const phones = async (more) => { await network(more); await control('Phone, OBS and vMix') }
  const people = [{ id: 'u1', name: 'Maria', role: 'presenter', permissions: ['slides', 'chat'], code: '402917', enabled: true }]
  const all = {
    window: async () => { await live(); await snap('window', null, { badges: [['[data-status-search],#global-search', 0.5, 1.1], ['[data-module="songs"]', 0.5, 1], ['[data-sidebar]', 0.5, 0.6], ['main', 0.5, 0.75], ['footer', 0.5, 0.1]] }); await end() },
    'bottom-bar': async () => { await live(); await snap('bottom-bar', ['footer'], { room: 0, rows: 2 }); await end() },
    'top-bar': async () => { await song(); await snap('top-bar', ['header'], { room: 0, height: 60, rows: 2 }) },
    'right-column': async () => { await live(); await snap('right-column', ['section[aria-label="Live"]', 'section[aria-label="Up next"]'], { room: 4 }); await end() },
    songs: async () => { await song(); await snap('songs', ['[data-sidebar]', 'main'], { room: 0 }) },
    'new-song': async () => { await page('songs'); await name('New song'); await op.locator('[data-part="song-title"]').fill('Walk With Us'); await op.locator('[data-part="song-words"]').fill('[Verse 1]\nWalk with us along the road\nCarry every heavy load\n\n[Chorus]\nLead us home, lead us home'); await snap('new-song', [dialog], { room: 0 }); await escape() },
    arrangement: async () => { await song(); const s = 'section[aria-label="Arrangements"]'; if (!(await op.locator(s).count())) await click('[data-help="arrangements"]'); if (!(await op.locator(s).getByText('Add:').count())) await op.locator(s).getByRole('button', { name: /^Short/ }).first().click(); await sleep(300); await snap('arrangement', [s], { room: 4 }) },
    print: async () => { await song(); await name('Print'); await op.locator(`${dialog} iframe`).first().waitFor(); await sleep(800); await snap('print', [dialog], { room: 0 }); await escape() },
    editor: async () => { await studio(); await snap('editor', [dialog], { room: 0, badges: [[`${dialog} input`, 0.5, 0.5], [`${dialog} aside`, 0.5, 0.75], [`${dialog} main`, 0.5, 0.3], [`${dialog} aside[aria-label="Slides"]`, 0.5, 0.75]] }); await escape() },
    style: async () => { await studio('style'); await snap('style', [`${dialog} aside[aria-label="Slide settings"]`], { room: 0 }); await escape() },
    motion: async () => { await studio('motion'); await snap('motion', [`${dialog} aside[aria-label="Slide settings"]`], { room: 0 }); await escape() },
    'slide-words': async () => { await studio(); await op.locator(`${dialog} main`).evaluate((m) => m.scrollTo(0, 260)); await snap('slide-words', [`${dialog} main`], { room: 0 }); await escape() },
    service: async () => { await service('Morning Light'); await snap('service', null) },
    'new-service': async () => { await page('playlist'); await op.locator('[data-part="tab-services"]').first().click().catch(() => {}); await name('New service'); await snap('new-service', [dialog], { room: 0 }); await escape() },
    order: async () => { await service('Morning Light'); await snap('order', ['[data-sidebar]'], { room: 0, height: 440 }) },
    slides: async () => { await service('Morning Light'); await snap('slides', ['main'], { room: 0 }) },
    item: async () => { await service('Morning Light'); await op.locator('aside[aria-label="Properties"]').last().evaluate((e) => e.scrollIntoView({ block: 'start' })); await snap('item', ['aside[aria-label="Properties"]'], { room: 0 }) },
    clock: async () => { await service('Welcome'); await click('[data-go-live]'); await sleep(1500); await op.locator('section[aria-label="Service clock"]').evaluate((e) => e.scrollIntoView({ block: 'center' })); await snap('clock', ['section[aria-label="Service clock"]'], { room: 0 }); await end() },
    sermon: async () => { await service(); await click('[data-help="sermon-notes"]'); await sleep(500); await snap('sermon', [dialog], { room: 0 }); await escape() },
    presentations: async () => { await deck(2); await snap('presentations', ['[data-sidebar]', 'main'], { room: 0 }) },
    'new-presentation': async () => { await page('presentation'); await name('New'); await op.locator(dialog).getByRole('textbox', { name: 'Title' }).fill('Harvest Sunday'); await snap('new-presentation', [dialog], { room: 0 }); await escape() },
    'import-slides': async () => { await page('presentation'); await click('[data-help="import-slides"]'); await sleep(1500); await snap('import-slides', [dialog], { room: 0 }); await escape() },
    'edit-slide': async () => { await deck(); await op.locator('[data-object="d1c"]').first().click(); await op.locator('[data-design-canvas]').first().evaluate((e) => e.scrollIntoView({ block: 'center' })); await op.locator('aside[aria-label="Properties"]').last().evaluate((e) => e.scrollIntoView({ block: 'start' })); await snap('edit-slide', ['main', 'aside[aria-label="Properties"]'], { room: 0 }) },
    'edit-content': async () => { await service('Welcome'); await op.locator('main [aria-label^="Edit content"]').first().click(); await sleep(500); await snap('edit-content', [dialog], { room: 0 }); await escape() },
    designer: async () => { await design('elements', 'd1c'); await snap('designer', [dialog], { room: 0, badges: [['[data-designer-live]', -0.3, 1.45], ['[data-rail="pictures"]', 0.5, 1], ['[data-context-toolbar]', 0.02, 1.1], ['[data-design-canvas]', 0.75, 0.75], ['[data-properties]', 0.9, 0.35], ['[data-slide-strip]', 0.6, 0.5]] }); await leave() },
    designs: async () => { await design('designs'); await snap('designs', ['[data-design-panel]'], { room: 0 }); await leave() },
    elements: async () => { await design('elements'); await snap('elements', ['[data-design-panel]'], { room: 0 }); await leave() },
    background: async () => { await design('background'); await snap('background', ['[data-design-panel]'], { room: 0 }); await leave() },
    'designer-bar': async () => { await design('text', 'd1c'); await snap('designer-bar', ['[data-context-toolbar]'], { room: 2 }); await leave() },
    animate: async () => { await design('animate', 'd1c'); await snap('animate', ['[data-design-panel]'], { room: 0 }); await leave() },
    'designer-timeline': async () => { await design('animate'); await click('[data-timeline-button]'); await sleep(400); await snap('designer-timeline', ['[data-timeline]'], { room: 0 }); await click('[data-timeline-button]'); await leave() },
    bible: async () => { await psalm(); await snap('bible', null) },
    'bible-standard': async () => { await bible('Standard'); await op.getByPlaceholder(/John|3:16/).first().fill('Psalm 100:1-4'); await name('Show passage'); await sleep(700); await snap('bible-standard', ['main'], { room: 0 }); await bible() },
    'bible-options': async () => { await psalm(); await name('Slide options'); await sleep(300); await snap('bible-options', ['main [role="dialog"]'], { room: 0 }); await escape() },
    'add-bible': async () => { await bible(); await op.getByLabel('Translation', { exact: true }).selectOption('__download'); await sleep(500); await snap('add-bible', [dialog], { room: 0, height: 460 }); await escape() },
    media: async () => { await media(); await file('Sunrise hills').click(); await snap('media', ['main'], { room: 0 }) },
    'media-details': async () => { await media(); await file('Harvest film').click(); await sleep(1200); await op.locator('aside[aria-label="Properties"]').last().evaluate((e) => e.scrollIntoView({ block: 'start' })); await snap('media-details', ['aside[aria-label="Properties"]'], { room: 0 }) },
    'media-computer': async () => { await media(); await op.getByRole('tab', { name: 'This computer' }).click(); await sleep(300); const add = op.getByRole('button', { name: 'Add a folder…' }); if (await op.getByText('Church pictures').count() === 0) await add.first().click(); await sleep(1500); await op.getByRole('button', { name: /Evening sky/ }).first().click(); await snap('media-computer', ['main'], { room: 0, height: 420 }); await op.getByRole('tab', { name: 'Library', exact: true }).click() },
    'motion-loops': async () => { await media('Motion loops'); await sleep(1500); await snap('motion-loops', ['main'], { room: 0 }) },
    'motion-choose': async () => { await deck(); await op.locator('main').getByRole('button', { name: 'Background…', exact: true }).first().click(); await sleep(500); await op.locator(dialog).getByRole('button', { name: /^Motion/ }).first().click(); await sleep(1800); await snap('motion-choose', ['[role="dialog"][aria-label="Motion loops"]'], { room: 0 }); await escape(); await escape() },
    'motion-design': async () => { await media('Motion loops'); await click('[data-open-motion-editor]'); await sleep(1500); await snap('motion-design', [dialog], { room: 0 }); await escape() },
    'quick-show': async () => { await song(); await click('[data-tool="quick"]'); await op.locator('[data-quick-text]').fill('Coffee and tea in the hall after the service'); await click('[data-quick-style="lower"]'); await snap('quick-show', ['[data-floating-panel="quick"]'], { room: 0 }); await escape() },
    'playback-bar': async () => { await media(); await file('Harvest film').click(); await name('Play on audience screen'); await sleep(2500); await op.locator('section[aria-label="Media playback"]').getByRole('button', { name: 'Pause' }).click(); await quiet(); await snap('playback-bar', ['section[aria-label="Media playback"]'], { room: 0, rows: 2 }); await op.evaluate(() => window.api.media.command({ type: 'stop' })); await end() },
    'web-page': async () => {
      await app.evaluate(({ session }) => { const p = session.defaultSession.protocol; if (!p.isProtocolHandled('https')) p.handle('https', () => new Response('<body style="margin:0;height:100vh;display:grid;place-content:center;text-align:center;font:26px sans-serif;background:#f4efe4;color:#24382f"><h1 style="font-size:64px;margin:0">Our church garden</h1><p>Come and help us on Saturday at ten.</p>', { headers: { 'content-type': 'text/html' } })) })
      await op.evaluate(async () => { const A = window.api, l = await A.presentations.list({ query: 'Church garden', templates: false, trashed: false }); if (l.length) return; const old = await A.presentations.get((await A.presentations.list({ query: 'This Week', templates: false, trashed: false }))[0].id)
        await A.presentations.create({ title: 'Church garden', category: 'announcements', isTemplate: false, background: '#000000', backgroundMedia: null, format: old.format, slides: [{ ...old.slides[0], id: 'g1', name: 'Web page', elements: [{ id: 'g1a', kind: 'web', x: 0, y: 0, w: 100, h: 100, text: 'https://example.com/garden', format: null, assetId: null, fit: 'contain' }] }] }) })
      await op.reload(); await op.getByRole('button', { name: 'New song' }).waitFor({ timeout: 20_000 }); await page('presentation'); await op.locator('[data-sidebar] li').filter({ hasText: 'Church garden' }).first().click(); await sleep(2500); await op.locator('section[aria-label="Web page preview"]').last().evaluate((e) => e.scrollIntoView({ block: 'start' })); await snap('web-page', ['section[aria-label="Web page preview"]'], { room: 0 }) },
    macros: async () => {
      await op.evaluate(async () => { const A = window.api; await A.settings.set('macros', [{ id: 'x1', name: 'Sermon', color: '#3b82f6', actions: [{ type: 'hideOverlays' }, { type: 'audio', op: 'fadeOut' }, { type: 'transition', transition: 'dissolve', ms: null }] }, { id: 'x2', name: 'Offering', color: '#f0b04a', actions: [{ type: 'audio', op: 'resume' }] }]) })
      await op.reload(); await op.getByRole('button', { name: 'New song' }).waitFor({ timeout: 20_000 }); await sleep(800); await more('Macros, audio, streaming'); await op.getByRole('tab', { name: 'Macros', exact: true }).click(); await op.locator('main').getByRole('button', { name: 'Sermon', exact: true }).click(); await snap('macros', ['main'], { room: 0, height: 420 }); await op.evaluate(() => window.api.settings.set('macros', [])); await op.reload(); await sleep(1500) },
    screens: async () => { await layout('audience'); await snap('screens', ['main'], { room: 0, height: 330 }) },
    'audience-editor': async () => { await fill(); await op.evaluate(async () => window.api.settings.set('props', (await window.api.settings.get()).props.filter((p) => p.id === 'p2'))); await layout('audience', /^Edit the audience layout/); await op.locator(dialog).getByRole('button', { name: 'Lower third', exact: true }).last().click(); await saved(); await snap('audience-editor', [dialog], { room: 0 }); await op.evaluate(() => window.api.settings.set('audienceLayout', { textArea: null, creditArea: null })); await leave() },
    'stage-editor': async () => { await layout('stage', /^Edit the stage layout/); await op.locator(dialog).getByRole('button', { name: /^Framed: current/ }).first().click(); await sleep(300); await op.locator(dialog).getByRole('button', { name: 'Edit a copy' }).click(); await sleep(500); await op.getByRole('button', { name: 'Clock box' }).first().click(); await sleep(500); await op.locator(`${dialog} aside`).first().evaluate((e) => e.scrollTo(0, 0)); await saved(); await snap('stage-editor', [dialog], { room: 0 }); await op.evaluate(() => window.api.settings.set('stageLayouts', [])); await leave() },
    'second-screen': async () => { await layout('audience', /^Edit the second screen/); await click('[data-output2-look="words"]'); await sleep(500); await saved(); await snap('second-screen', [dialog], { room: 0 }); await click('[data-output2-look="mirror"]'); await leave() },
    'extra-outputs': async () => { await fill(); await layout('audience', /^Set up extra outputs/); await snap('extra-outputs', [dialog], { room: 0 }); await leave() },
    'output-mapping': async () => { await page('audience'); await name('Display settings…'); await sleep(800); await click('[data-help="shape-tab"]'); await sleep(400); await op.getByLabel('Picture shape').selectOption('rounded'); await op.getByLabel('Picture area').selectOption({ label: 'Centre, with a border' }); await sleep(400)
      const card = '[data-picture-card]'; await op.getByRole('heading', { name: /^Output mapping/ }).evaluate((h) => { let e = h; while (!e.querySelector('[aria-label="Picture shape"]')) e = e.parentElement; e.dataset.pictureCard = ''; e.scrollIntoView({ block: 'start' }) }); await op.getByText('Settings saved', { exact: true }).last().waitFor({ state: 'hidden', timeout: 15_000 }); await sleep(300); await snap('output-mapping', [card], { room: 0 }); await op.getByRole('button', { name: 'Reset this screen' }).click(); await sleep(200); await escape() },
    timers: async () => { await show('timers'); await snap('timers', ['main'], { room: 0, height: 420 }) },
    messages: async () => { await show('messages'); await snap('messages', ['main'], { room: 0, height: 420 }) },
    props: async () => { await show('props'); await snap('props', ['main'], { room: 0 }) },
    schedule: async () => { await show('schedule'); await snap('schedule', ['main'], { room: 0, height: 400 }) },
    'timers-panel': async () => { await fill(); await song(); await click('[data-tool="overlays"]'); await op.locator('#quick-msg').fill('Coffee and tea in the hall after the service'); await sleep(400); await snap('timers-panel', ['[data-floating-panel="overlays"]'], { room: 0 }); await escape() },
    'chat-message': async () => { await op.evaluate(() => window.api.settings.set('readyMessages', ['Five minutes left', 'Please wrap up', 'Please come closer to the microphone'])); await song(); await click('[data-tool="chat"]'); await op.getByLabel('Reply to phones').fill('Please pray for the next song'); await op.getByLabel('How it looks on the stage').selectOption('big'); await sleep(400); await snap('chat-message', ['[data-floating-panel="chat"]'], { room: 0 }); await escape() },
    'countdown-editor': async () => { await countdown('Timer'); await snap('countdown-editor', [dialog], { room: 0 }); await escape() },
    'countdown-templates': async () => { await countdown('Template'); await op.getByRole('radio', { name: 'Ring countdown template' }).click(); await saved(); await snap('countdown-templates', [dialog], { room: 0 }); await escape(); await op.evaluate(async () => window.api.settings.set('countdown', { ...(await window.api.settings.get()).countdown, design: null })) },
    'countdown-designer': async () => { await countdown('Template'); await op.getByRole('button', { name: 'Countdown designer…' }).click(); await sleep(1200); await op.locator('[title^="New design from “Changing message”"]').click(); await sleep(800); await op.locator('[data-cd-box="timer"]').first().click(); await sleep(400); await op.locator(`${dialog} aside`).first().evaluate((e) => e.scrollTo(0, 0)); await saved(); await snap('countdown-designer', [dialog], { room: 0 }); await escape(); await escape() },
    cameras: async () => { await cameras(); await control('Camera'); await snap('cameras', ['main'], { room: 0 }) },
    'camera-panel': async () => { await cameras(); await song(); await click('[data-tool="camera"]'); await op.getByRole('button', { name: 'Show pictures' }).click(); await sleep(4000); await snap('camera-panel', ['[data-floating-panel="camera"]'], { room: 0 }); await op.getByRole('button', { name: 'Hide pictures' }).click(); await escape() },
    'add-camera': async () => { await cameras(); await service(); await op.locator('[data-add-row] [aria-haspopup="menu"]').first().click(); await op.locator('[role="menuitem"][data-part="add-camera"]').first().click(); await op.getByRole('button', { name: 'Add camera' }).waitFor(); await op.locator(dialog).getByRole('textbox').first().fill('Children on stage'); await sleep(2500); await snap('add-camera', [dialog], { room: 0 }); await escape() },
    streaming: async () => { await cameras(); await control('Streaming'); await snap('streaming', ['main'], { room: 0 }) },
    'stream-more': async () => { await cameras({ stream: { extras: [{ id: 'a1', label: 'Facebook', url: 'rtmps://live-api-s.facebook.com:443/rtmp/', enabled: true }] }, streamSchedule: [{ id: 's1', name: 'Weekly service', enabled: true, days: [0], date: '', start: '09:55', stopAfterMin: 90 }], viewerChat: { on: true, youtube: '@yourchurch', twitch: '', facebook: false } }); await control('Streaming'); await top('[aria-label="More destinations"]'); await snap('stream-more', ['[aria-label="More destinations"]', '[aria-label="Stream schedule"]', '[aria-label="Viewer chat settings"]'], { room: 6 }) },
    recording: async () => { await cameras(); await control('Streaming'); await top('[aria-label="Recording"]'); await snap('recording', ['section[aria-label="Recording"]'], { room: 6 }) },
    'stream-page': async () => { await cameras({ cameraPresets: [] }); await live(); await page('streaming'); await sleep(2500); await snap('stream-page', ['main'], { room: 0 }); await end() },
    'stream-bar': async () => { await cameras({ streamScenes: [{ id: 's1', name: 'Before the service', followAtZero: true, items: [{ kind: 'countdown', seconds: 30 }] }], transitionPresets: [{ id: 'tp1', name: 'Soft', transition: { type: 'crossfade', ms: 1000 } }, { id: 'tp2', name: 'Glide', transition: { type: 'move', ms: 750 } }] }); await song(); await op.getByRole('button', { name: 'Send to stream' }).first().click(); await sleep(1500); await top('[data-stream-program]'); await snap('stream-bar', ['[data-stream-program]'], { room: 4 }); await op.getByRole('button', { name: 'Follow audience' }).first().click() },
    'stream-layout': async () => { await cameras({ churchName: 'Grace Church', streamLayouts: [look] }); await page('streaming'); await click('[data-streaming-open-layouts]'); await sleep(1000); await click('[data-layout-pick="program"]'); await sleep(500); await snap('stream-layout', [dialog], { room: 0 }); await escape(); await op.evaluate(() => window.api.settings.set('streamLayouts', [])) },
    'stream-scenes': async () => { await files(); const ids = await op.evaluate(async () => ({ v: (await window.api.media.list({ query: '', type: 'video', category: null, trashed: false }))[0], p: (await window.api.presentations.list({ query: 'This Week', templates: false, trashed: false }))[0] })); await cameras({ streamScenes: [{ id: 's1', name: 'Before the service', followAtZero: true, items: [{ kind: 'countdown', seconds: 30 }, { kind: 'video', assetId: ids.v.id, title: ids.v.name }, { kind: 'slides', presentationId: ids.p.id, title: ids.p.title, seconds: 8 }] }] }); await page('streaming'); await click('[data-streaming-open-scenes]'); await sleep(1000); await snap('stream-scenes', [dialog], { room: 0 }); await escape() },
    'music-player': async () => { await files(); await song(); await op.locator('[data-help="music"]').first().click(); await sleep(600); await snap('music-player', ['[role="dialog"][aria-label="Background music"]'], { room: 0 }); await escape() },
    'music-dock': async () => { await files(); await song(); await op.locator('[data-help="music"]').first().click(); await name('Mini player'); await sleep(600); await op.getByRole('button', { name: 'Unfold the music dock' }).click().catch(() => {}); await sleep(600); await snap('music-dock', ['[aria-label="Music dock"]'], { room: 0 }); await op.getByRole('button', { name: 'Hide dock' }).click() },
    'audio-page': async () => { await files(); const id = await op.evaluate(async () => { const a = (await window.api.media.list({ query: '', type: 'audio', category: null, trashed: false }))[0].id; await window.api.settings.set('audioPlaylists', [{ id: 'q1', name: 'Before the service', trackIds: [a], loop: 'all', shuffle: false, fadeOutSec: 4 }]); return a }); if (!id) throw new Error('no sound file'); await op.reload(); await op.getByRole('button', { name: 'New song' }).waitFor({ timeout: 20_000 }); await sleep(800); await control('Audio'); await snap('audio-page', ['main'], { room: 0 }) },
    'audio-settings': async () => { await settings('Audio'); await card('Where each sound goes'); await snap('audio-settings', [dialog], { room: 0 }); await escape() },
    'phone-page': async () => { await phones(); await snap('phone-page', ['main'], { room: 0 }) },
    'phone-people': async () => { await phones({ users: people }); await top('[data-remote-users]'); await snap('phone-people', ['[data-remote-users]'], { room: 6 }) },
    'phone-design': async () => { await phones(); await name('Design the phone remote…'); await sleep(2500); await snap('phone-design', [dialog], { room: 0 }); await escape() },
    'desk-settings': async () => { await phones({ users: people, deskEnabled: true }); await top('[data-desk-card]'); await snap('desk-settings', ['[data-desk-card]'], { room: 6 }) },
    desk: async () => {
      await cameras(); await network({ deskEnabled: true, deskApproval: false, pin: '482130' }); await live()
      const port = await op.evaluate(async () => (await window.api.network.info()).port), before = app.windows().length
      await app.evaluate(({ BrowserWindow }, url) => { const w = new BrowserWindow({ width: 1366, height: 860, show: true, webPreferences: { partition: 'desk' } }); void w.loadURL(url) }, `http://127.0.0.1:${port}/desk`)
      for (let i = 0; i < 40 && app.windows().length === before; i++) await sleep(250)
      const web = app.windows().at(-1); await web.locator('#dcode').fill('482130'); await web.locator('#dname').fill('Sound desk laptop'); await web.locator('#go').click(); await sleep(5000)
      await web.locator('[data-tab="stream"]').first().click(); await sleep(2500); await snap('desk', null, { other: web }); await web.close(); await end()
    },
    'obs-addresses': async () => { await phones(); await top('[data-program-feed]'); await snap('obs-addresses', ['[data-program-feed]'], { room: 6 }) },
    'obs-control': async () => {
      await app.evaluate(({ ipcMain }) => { for (const [k, v] of [['obs:state', { enabled: true, connected: true, error: null, version: '30.2.0', scenes: ['Camera', 'Camera with words', 'Welcome'], program: 'Camera with words', preview: '', studioMode: false, streaming: false, recording: false, inScene: true, sourceOn: true, sourceExists: true }], ['obs:passwordInfo', { hasPassword: true, canBeStored: true }]]) { ipcMain.removeHandler(k); ipcMain.handle(k, () => v) } })
      await app.evaluate(({ BrowserWindow }) => { for (const w of BrowserWindow.getAllWindows()) { const send = w.webContents.send.bind(w.webContents); w.webContents.send = (c, ...a) => { if (c !== 'obs:state') send(c, ...a) } } }) // the real link finds no OBS here
      await op.evaluate(async () => window.api.settings.set('obs', { ...(await window.api.settings.get()).obs, enabled: true })); await phones(); await top('[data-obs-card]'); await snap('obs-control', ['[data-obs-card]'], { room: 6 }); await op.evaluate(async () => window.api.settings.set('obs', { ...(await window.api.settings.get()).obs, enabled: false }))
    },
    settings: async () => { await op.evaluate(() => window.api.settings.set('churchName', 'Grace Church')); await settings('General'); await snap('settings', [dialog], { room: 0 }); await escape() },
    'settings-look': async () => { await settings('Look'); await snap('settings-look', [dialog], { room: 0 }); await escape() },
    themes: async () => { await more('Themes and templates'); await name('New theme'); await sleep(600); await top('aside[aria-label="Properties"]'); await snap('themes', ['[data-sidebar]', 'main', 'aside[aria-label="Properties"]'], { room: 0 }) },
    performance: async () => { await settings('Performance'); await sleep(1500); await snap('performance', [dialog], { room: 0 }); await escape() },
    backup: async () => { await settings('Backup & import'); await snap('backup', [dialog], { room: 0 }); await escape() },
    transfer: async () => { await settings('Backup & import'); await name('Backup, restore and songs…'); await sleep(600); await snap('transfer', [dialog], { room: 0 }); await escape() },
    licence: async () => { await settings('Licence'); await snap('licence', [dialog], { room: 0 }); await escape() },
    updates: async () => { await app.evaluate(({ ipcMain }) => { ipcMain.removeHandler('updates:state'); ipcMain.handle('updates:state', () => ({ status: 'idle', current: '1.0.0', version: null, notes: null, percent: 0, checkedAt: Date.now(), error: null, source: null })) }); await settings('Application'); await snap('updates', [dialog], { room: 0 }); await escape() },
    help: async () => { await escape(); await song(); await click('[data-help-menu]'); await op.getByRole('menuitem', { name: 'Help topics' }).click(); await sleep(800); await snap('help', [dialog], { room: 0 }); await escape() },
    checklist: async () => { await escape(); await click('[data-help-menu]'); await op.getByRole('menuitem', { name: 'Setup checklist' }).click(); await sleep(800); await snap('checklist', [dialog], { room: 0 }); await escape() },
  }
  for (const [id, take] of Object.entries(all)) {
    if (only.length && !only.includes(id)) continue
    try { await take() } catch (e) { failed++; console.error(`  ${id}: ${String(e).split('\n')[0]}`); if (process.env.PICTURES_DEBUG) await op.screenshot({ path: join(process.env.PICTURES_DEBUG, `${id}.png`) }); await op.keyboard.press('Escape'); await op.keyboard.press('Escape'); await sleep(300) }
  }
}
