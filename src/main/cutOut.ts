import { app, BrowserWindow, session } from 'electron'
import { promises as fs } from 'node:fs'
import { join } from 'node:path'

/**
 * Round 180: where the person is in a picture (MediaPipe Selfie Segmenter, Apache 2.0, resources/lips), for "Cut out the person" in the
 * slide designer. As with the lip sync check, the model runs in a hidden window of its own that can load nothing but its own files:
 * the picture never leaves this computer. The window is closed when it is done, so nothing stays in memory.
 */
const FILES: Record<string, [string, string]> = {
  '/vision.mjs': ['vision_bundle.mjs', 'text/javascript'],
  '/wasm/vision_wasm_internal.js': ['wasm/vision_wasm_internal.js', 'text/javascript'],
  '/wasm/vision_wasm_internal.wasm': ['wasm/vision_wasm_internal.wasm', 'application/wasm'],
  '/person.tflite': ['selfie_segmenter.tflite', 'application/octet-stream']
}
function part(name: string): string {
  if (app.isPackaged) return join(process.resourcesPath, 'lips', name)
  return name.endsWith('.tflite') ? join(app.getAppPath(), 'resources', 'lips', name) : join(app.getAppPath(), 'node_modules', '@mediapipe', 'tasks-vision', name)
}
const PAGE_JS = `import {FilesetResolver,ImageSegmenter} from './vision.mjs';
async function run(){
  const a=await fetch('/picture'),w=+a.headers.get('x-w'),h=+a.headers.get('x-h'),c=document.createElement('canvas');c.width=w;c.height=h;
  c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(await a.arrayBuffer()),w,h),0,0);
  const s=await ImageSegmenter.createFromOptions({wasmLoaderPath:'/wasm/vision_wasm_internal.js',wasmBinaryPath:'/wasm/vision_wasm_internal.wasm'},
    {baseOptions:{modelAssetBuffer:new Uint8Array(await (await fetch('/person.tflite')).arrayBuffer()),delegate:'CPU'},runningMode:'IMAGE',outputConfidenceMasks:true,outputCategoryMask:false});
  const m=s.segment(c).confidenceMasks[0],f=m.getAsFloat32Array();
  if(m.width!==w||m.height!==h)throw new Error('size');
  const out=new Uint8Array(f.length);for(let i=0;i<f.length;i++)out[i]=Math.round(Math.min(1,Math.max(0,f[i]))*255);
  await fetch('/mask',{method:'POST',body:out});return 'done';
}
window.result=run().catch((e)=>'error '+(e&&e.message||e));`
const CSP = "default-src 'none'; script-src lips: 'wasm-unsafe-eval'; connect-src lips:; img-src 'none'"
let busy = false

/** `rgba`: the small copy of the picture. Gives 0 (room) to 255 (person) for each of its points. */
export async function personMask(rgba: Uint8Array, w: number, h: number): Promise<Uint8Array> {
  if (busy) throw new Error('Another picture is being cut out. Try again in a moment.')
  busy = true
  let win: BrowserWindow | null = null, timer: ReturnType<typeof setTimeout> | null = null
  const ses = session.fromPartition('cut-out')
  try {
    let mask: Uint8Array | null = null
    const text = (body: string, type: string): Response => new Response(body, { headers: { 'content-type': type, 'content-security-policy': CSP } })
    ses.setPermissionRequestHandler((_w, _p, cb) => cb(false))
    ses.protocol.handle('lips', async (q) => {
      const path = new URL(q.url).pathname
      if (path === '/') return text('<!doctype html><meta charset="utf-8"><script type="module" src="/page.js"></script>', 'text/html')
      if (path === '/page.js') return text(PAGE_JS, 'text/javascript')
      if (path === '/picture') return new Response(new Uint8Array(rgba), { headers: { 'x-w': String(w), 'x-h': String(h) } })
      if (path === '/mask' && q.method === 'POST') { const b = new Uint8Array(await q.arrayBuffer()); if (b.length === w * h) mask = b; return new Response('ok') }
      const f = FILES[path]
      return f ? new Response(new Uint8Array(await fs.readFile(part(f[0]))), { headers: { 'content-type': f[1] } }) : new Response(null, { status: 404 })
    })
    win = new BrowserWindow({ show: false, width: 320, height: 200, webPreferences: { session: ses, sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } })
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    win.webContents.on('will-navigate', (e) => e.preventDefault())
    const gone = new Promise<string>((r) => { win!.webContents.on('render-process-gone', () => r('error it stopped')); timer = setTimeout(() => r('error it took too long'), 60_000) })
    await win.loadURL('lips://cut/')
    const r = await Promise.race([win.webContents.executeJavaScript('window.result') as Promise<string>, gone])
    if (/activeTexture|webgl/i.test(r)) throw new Error('Cutting out a person needs the graphics card, and it is not available to LeurCast on this computer now.')
    if (r !== 'done' || !mask) throw new Error(`The person could not be looked for (${r.replace(/^error /, '')}).`)
    return mask
  } finally {
    if (timer) clearTimeout(timer)
    if (win && !win.isDestroyed()) win.destroy()
    try { ses.protocol.unhandle('lips') } catch { /* not handled */ }
    busy = false
  }
}
