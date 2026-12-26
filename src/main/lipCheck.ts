import { app, BrowserWindow, session } from 'electron'
import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync, promises as fs, unlinkSync } from 'node:fs'
import { constants as osConstants, setPriority } from 'node:os'
import { basename, join } from 'node:path'
import { AUDIO_RATE, fit, type Fit, LIP_FPS, type Lips, type LipVerdict, shiftArgs, shiftedName, verdict } from '@shared/lipLag'
import { parseSavedFile } from '@shared/record'

/**
 * Round 178: checks the lip sync of a video file: a recording, or any other video with someone speaking. ffmpeg reads stretches of 10 s
 * spread over the file (short, so a change of camera costs little); a face tracker (MediaPipe, in a hidden window of its own without network, preload or Node) says how open the mouth
 * is in each picture; shared/lipLag.ts compares that with the voice. It stops once it has seen WANT_SEC of a
 * speaking face and has an answer; without one it looks at up to MOST_SEC.
 *
 * Everything runs at the lowest priority, and it does not start during a stream or a recording: the service always comes first.
 */
const STRETCH_SEC = 10
const WANT_SEC = 150
const MOST_SEC = 300
const MOST_STRETCHES = 90
const PROBES = [1, 5, 9] // seconds into a stretch where the speaker is looked for
const FACE_PX = 320 // the part around the face, as the tracker gets it

export interface LipProgress { file: string; done: number; faceSec: number }
export type LipCheckResult = { file: string; name: string; seconds: number } & LipVerdict

const low = (c: ChildProcess): void => { try { if (c.pid) setPriority(c.pid, osConstants.priority.PRIORITY_LOW) } catch { /* it runs as it is */ } }
/** The tracker's files: beside the app when installed, from node_modules and resources in development. */
function part(name: string): string {
  if (app.isPackaged) return join(process.resourcesPath, 'lips', name)
  return name.endsWith('.task') ? join(app.getAppPath(), 'resources', 'lips', name) : join(app.getAppPath(), 'node_modules', '@mediapipe', 'tasks-vision', name)
}
const FILES: Record<string, [string, string]> = {
  '/vision.mjs': ['vision_bundle.mjs', 'text/javascript'],
  '/wasm/vision_wasm_internal.js': ['wasm/vision_wasm_internal.js', 'text/javascript'],
  '/wasm/vision_wasm_internal.wasm': ['wasm/vision_wasm_internal.wasm', 'application/wasm'],
  '/face.task': ['face_landmarker.task', 'application/octet-stream']
}

/**
 * The page. First three whole, sharp pictures of a stretch (/probe): a face in a wide shot is small, so parts of the picture are looked at
 * as well. ffmpeg then cuts only the part around that face out of the full-size video (/follow, /next), so it stays sharp and is quick.
 */
const PAGE_JS = `import {FilesetResolver,FaceLandmarker} from './vision.mjs';
const files={wasmLoaderPath:'/wasm/vision_wasm_internal.js',wasmBinaryPath:'/wasm/vision_wasm_internal.wasm'};
const c=document.createElement('canvas'),x=c.getContext('2d'),src=document.createElement('canvas'),sx=src.getContext('2d');
let fl,t=0;
async function put(a){const w=+a.headers.get('x-w'),h=+a.headers.get('x-h');if(src.width!==w||src.height!==h){src.width=w;src.height=h}sx.putImageData(new ImageData(new Uint8ClampedArray(await a.arrayBuffer()),w,h),0,0);return{x:0,y:0,w,h}}
function look(r){let p=src;if(r){c.width=c.height=384;x.drawImage(src,r.x,r.y,r.w,r.h,0,0,384,384);p=c}const f=fl.detectForVideo(p,t+=1000/${LIP_FPS});return f.faceLandmarks[0]?f:null}
function box(f,r){let a=1,b=0,p=1,q=0;for(const l of f.faceLandmarks[0]){a=Math.min(a,l.x);b=Math.max(b,l.x);p=Math.min(p,l.y);q=Math.max(q,l.y)}
return{cx:r.x+(a+b)/2*r.w,cy:r.y+(p+q)/2*r.h,s:Math.max((q-p)*r.h,(b-a)*r.w)}}
function find(all){let f=look(null);if(f)return box(f,all);
for(const k of [1,0.6,0.36]){const s=Math.round(all.h*k);for(let y=0;y+s<=all.h+1;y+=s/2)for(let X=0;X+s<=all.w+1;X+=s/2){const p={x:X,y,w:s,h:s};if((f=look(p)))return box(f,p)}}return null}
function lips(f){const L=f.faceLandmarks[0],d=(p,q)=>Math.hypot(L[p].x-L[q].x,L[p].y-L[q].y),tall=d(10,152);
const jaw=((f.faceBlendshapes[0]||{categories:[]}).categories.find((k)=>k.categoryName==='jawOpen')||{}).score||0;return[+(d(13,14)/tall).toFixed(5),+jaw.toFixed(5),+(d(0,17)/tall).toFixed(5)]}
async function run(){
  if(!document.createElement('canvas').getContext('webgl2'))throw new Error('it needs the graphics card, which this computer does not offer to LeurCast');
  fl=await FaceLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:'/face.task',delegate:'CPU'},runningMode:'VIDEO',numFaces:1,outputFaceBlendshapes:true});
  for(;;){
    const seen=[];
    for(let i=0;i<${PROBES.length};i++){const a=await fetch('/probe?'+i);if(a.status===410)return 'done';if(a.status!==200)continue;const b=find(await put(a));if(b)seen.push(b)}
    const out=[];
    if(seen.length){
      const near=seen.map((m)=>seen.filter((o)=>Math.hypot(o.cx-m.cx,o.cy-m.cy)<m.s*1.2)).sort((a,b)=>b.length-a.length)[0];
      const x0=Math.min(...near.map((o)=>o.cx-o.s)),x1=Math.max(...near.map((o)=>o.cx+o.s)),y0=Math.min(...near.map((o)=>o.cy-o.s)),y1=Math.max(...near.map((o)=>o.cy+o.s));
      const size=Math.max(x1-x0,y1-y0)*1.25;
      await fetch('/follow',{method:'POST',body:JSON.stringify([(x0+x1)/2-size/2,(y0+y1)/2-size/2,size])});
      let coming=fetch('/next');
      for(;;){
        const a=await coming;if(a.status!==200)break;
        const n=put(a);coming=fetch('/next');await n; // the next picture comes while this one is looked at
        const f=look(null);out.push(f?lips(f):null);
      }
    }
    await fetch('/stretch',{method:'POST',body:JSON.stringify(out)});
  }
}
window.result=run().catch((e)=>'error '+(e&&e.message||e));`
const CSP = "default-src 'none'; script-src lips: 'wasm-unsafe-eval'; connect-src lips:; img-src 'none'"

/** One ffmpeg's output, whole; '' ends early (cancelled). */
function read(ffmpeg: string, args: string[], kids: Set<ChildProcess>, max: number): Promise<{ out: Buffer; err: string }> {
  return new Promise((done) => {
    const c = spawn(ffmpeg, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }), a: Buffer[] = []
    let n = 0, err = ''
    kids.add(c); low(c)
    c.stdout.on('data', (b: Buffer) => { n += b.length; if (n <= max) a.push(b) })
    c.stderr.on('data', (b: Buffer) => { err = (err + b.toString('utf8')).slice(-6000) })
    const end = (): void => { kids.delete(c); done({ out: Buffer.concat(a), err }) }
    c.on('error', end); c.on('close', end)
  })
}

/** The pictures of one stretch, one at a time. ffmpeg waits while they are not asked for. */
class Pictures {
  private child: ChildProcess
  private buf: Buffer[] = []
  private have = 0
  private over = false
  private wake: (() => void) | null = null
  constructor(ffmpeg: string, args: string[], private size: number, private kids: Set<ChildProcess>) {
    const c = this.child = spawn(ffmpeg, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] })
    kids.add(c); low(c)
    c.stdout!.on('data', (b: Buffer) => { this.buf.push(b); this.have += b.length; if (this.have > size * 4) c.stdout!.pause(); this.wake?.() })
    const end = (): void => { this.over = true; kids.delete(c); this.wake?.() }
    c.on('error', end); c.stdout!.on('close', end)
  }
  async next(): Promise<Buffer | null> {
    while (this.have < this.size && !this.over) await new Promise<void>((r) => { this.wake = r })
    if (this.have < this.size) return null
    const all = this.buf.length === 1 ? this.buf[0] : Buffer.concat(this.buf), f = all.subarray(0, this.size), rest = all.subarray(this.size)
    this.buf = rest.length ? [rest] : []; this.have = rest.length
    this.child.stdout!.resume()
    return f
  }
  stop(): void { try { this.child.kill('SIGKILL') } catch { /* gone */ } this.kids.delete(this.child) }
}

/** Where to look: the stretches in an order that covers the whole file early (first, middle, quarters …), from second 0 on. */
export function stretches(sec: number): number[] {
  const n = Math.max(1, Math.min(MOST_STRETCHES, Math.floor(sec / STRETCH_SEC))), step = n > 1 ? (sec - STRETCH_SEC) / (n - 1) : 0
  const order: number[] = []
  for (let g = n; g >= 1; g = Math.floor(g / 2)) for (let i = Math.floor(g / 2); i < n; i += g) if (!order.includes(i)) order.push(i)
  for (let i = 0; i < n; i++) if (!order.includes(i)) order.push(i)
  return order.map((i) => Math.max(0, i * step))
}

export class LipCheck {
  private job: { cancel(): void; file: string } | null = null
  constructor(private d: { ffmpeg(): string | null; /** Why it must not run now, or null. */ busy(): string | null; progress(p: LipProgress): void; log(level: 'info' | 'warn', m: string): void }) {}
  get running(): boolean { return this.job !== null }
  cancel(): void { this.job?.cancel() }

  async check(file: string): Promise<LipCheckResult> {
    const ffmpeg = this.d.ffmpeg()
    if (!ffmpeg) throw new Error('This needs ffmpeg (Stream › Settings shows how to add it).')
    const busy = this.d.busy()
    if (busy) throw new Error(busy)
    if (this.job) throw new Error('Another file is being checked.')
    if (!existsSync(file)) throw new Error('The file is not there any more.')
    const kids = new Set<ChildProcess>()
    let win: BrowserWindow | null = null, stopped = false, interrupted = false, pics: Pictures | null = null
    const cancel = (): void => { stopped = true; for (const k of [...kids]) try { k.kill('SIGKILL') } catch { /* gone */ } if (win && !win.isDestroyed()) win.destroy() }
    this.job = { cancel, file }
    const name = basename(file), began = Date.now()
    try {
      const info = (await read(ffmpeg, ['-hide_banner', '-nostdin', '-i', file], kids, 0)).err
      const sec = parseSavedFile(info).durationSec, size = /Video:.*?[ ,](\d{2,5})x(\d{2,5})/.exec(info)
      if (!sec || !size) throw new Error('This file has no picture LeurCast can read.')
      if (!/Audio:/.test(info)) throw new Error('This file has no sound.')
      // A picture turned by a phone is turned upright by ffmpeg: its size changes places.
      const turned = /rotation of -?(90|270)/.test(info), W = +size[turned ? 2 : 1], H = +size[turned ? 1 : 2]
      const list = stretches(sec), fits: Fit[] = []
      let at = -1, faces = 0, pcm: Promise<{ out: Buffer; err: string }> | null = null
      const enough = (): boolean => stopped || at >= list.length - 1 || faces >= MOST_SEC * LIP_FPS || (faces >= WANT_SEC * LIP_FPS && verdict(fits).found)
      const raw = ['-pix_fmt', 'rgba', '-f', 'rawvideo', 'pipe:1']
      const follow = (left: number, top: number, size: number): void => {
        const side = Math.max(32, Math.min(W, H, Math.round(size))), x = Math.round(Math.max(0, Math.min(W - side, left))), y = Math.round(Math.max(0, Math.min(H - side, top)))
        const ss = ['-ss', list[at].toFixed(3), '-t', String(STRETCH_SEC), '-i', file]
        // Both from the same moment of the file, also when one of them begins later.
        pics = new Pictures(ffmpeg, ['-v', 'error', '-nostdin', ...ss, '-map', '0:v:0', '-vf', `fps=${LIP_FPS}:start_time=0,crop=${side}:${side}:${x}:${y}:exact=1,scale=${FACE_PX}:${FACE_PX}`, ...raw], FACE_PX * FACE_PX * 4, kids)
        pcm = read(ffmpeg, ['-v', 'error', '-nostdin', ...ss, '-map', '0:a:0', '-af', 'aresample=async=1:first_pts=0', '-ac', '1', '-ar', String(AUDIO_RATE), '-f', 'f32le', 'pipe:1'], kids, AUDIO_RATE * 4 * (STRETCH_SEC + 2))
      }
      const picture = (b: Buffer, w: number, h: number): Response => new Response(new Uint8Array(b), { headers: { 'x-w': String(w), 'x-h': String(h) } })
      const none = (status: number): Response => new Response(null, { status })
      const ses = session.fromPartition('lip-check')
      const text = (body: string, type: string): Response => new Response(body, { headers: { 'content-type': type, 'content-security-policy': CSP } })
      if (!ses.protocol.isProtocolHandled('lips')) ses.protocol.handle('lips', (q) => this.serve(q))
      ses.setPermissionRequestHandler((_w, _p, cb) => cb(false))
      this.serve = async (q) => {
        const u = new URL(q.url)
        if (u.pathname === '/') return text('<!doctype html><meta charset="utf-8"><script type="module" src="/page.js"></script>', 'text/html')
        if (u.pathname === '/page.js') return text(PAGE_JS, 'text/javascript')
        const f = FILES[u.pathname]
        if (f) return new Response(new Uint8Array(await fs.readFile(part(f[0]))), { headers: { 'content-type': f[1] } })
        if (this.d.busy()) { interrupted = true; cancel(); return none(410) } // a stream or a recording began: it comes first
        if (u.pathname === '/probe') {
          const i = Number(u.search.slice(1))
          if (i === 0) { if (enough()) return none(410); at++ }
          const b = (await read(ffmpeg, ['-v', 'error', '-nostdin', '-ss', Math.min(sec - 0.2, list[at] + (PROBES[i] ?? 0)).toFixed(3), '-i', file, '-map', '0:v:0', '-frames:v', '1', ...raw], kids, W * H * 4)).out
          return b.length === W * H * 4 ? picture(b, W, H) : none(204)
        }
        if (u.pathname === '/follow' && q.method === 'POST') {
          const r = JSON.parse(await q.text()) as unknown[]
          if (r.length !== 3 || !r.every((n) => Number.isFinite(n))) return none(400)
          follow(r[0] as number, r[1] as number, r[2] as number)
          return none(204)
        }
        if (u.pathname === '/next') {
          const b = pics ? await pics.next() : null
          return b ? picture(b, FACE_PX, FACE_PX) : none(204)
        }
        if (u.pathname === '/stretch' && q.method === 'POST') {
          const lips = (JSON.parse(await q.text()) as unknown[]).map((x): Lips => (Array.isArray(x) && x.length === 3 && x.every((n) => Number.isFinite(n)) ? [x[0], x[1], x[2]] as Lips : null))
          const a = pcm ? (await pcm).out : Buffer.alloc(0)
          pics?.stop(); pics = null; pcm = null
          const got = fit(lips, new Float32Array(a.buffer.slice(a.byteOffset, a.byteOffset + (a.length & ~3))))
          fits.push(...got); faces += got.reduce((n, x) => n + x.faces, 0)
          this.d.progress({ file: name, done: Math.min(0.99, Math.max((at + 1) / list.length, faces / (WANT_SEC * LIP_FPS))), faceSec: Math.round(faces / LIP_FPS) })
          return new Response('ok')
        }
        return none(404)
      }
      win = new BrowserWindow({ show: false, width: 320, height: 200, webPreferences: { session: ses, sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } })
      win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
      win.webContents.on('will-navigate', (e) => e.preventDefault())
      this.d.progress({ file: name, done: 0, faceSec: 0 })
      await win.loadURL('lips://check/')
      const gone = new Promise<string>((r) => { win!.on('closed', () => r('closed')); win!.webContents.on('render-process-gone', () => r('error the face tracker stopped')) })
      const r = await Promise.race([win.webContents.executeJavaScript('window.result') as Promise<string>, gone]).catch((e: Error) => `error ${e.message}`)
      if (stopped) throw new Error(interrupted ? 'Stopped, because a stream or a recording began. Check the file again afterwards.' : 'Stopped.')
      if (r !== 'done') throw new Error(`The check could not run (${r.replace(/^error /, '')}).`)
      const v = verdict(fits)
      this.d.log('info', `Lip sync check of a video file: ${v.found ? `the sound is ${Math.abs(v.ms)} ms ${v.ms >= 0 ? 'after' : 'before'} the lips (${v.sure ? 'sure' : 'likely'})` : `no answer (${v.why})`}, from ${v.faceSec} s of a speaking face, in ${Math.round((Date.now() - began) / 1000)} s`)
      return { file, name, seconds: Math.round(sec), ...v }
    } finally { cancel(); this.job = null }
  }
  private serve: (q: Request) => Promise<Response> = async () => new Response(null, { status: 404 })

  /** Writes a corrected copy beside the file (the original is never changed) and returns its path. */
  async fix(file: string, ms: number): Promise<string> {
    const ffmpeg = this.d.ffmpeg()
    if (!ffmpeg) throw new Error('This needs ffmpeg.')
    const busy = this.d.busy()
    if (busy) throw new Error(busy)
    if (!Number.isInteger(ms) || ms === 0 || Math.abs(ms) > 2000) throw new Error('There is nothing to correct.')
    let n = 1
    while (existsSync(shiftedName(file, n))) n++
    const out = shiftedName(file, n)
    const r = await read(ffmpeg, shiftArgs(file, out, ms), new Set(), 0)
    const made = await fs.stat(out).then((s) => s.size, () => 0), was = await fs.stat(file).then((s) => s.size, () => 0)
    if (made < was * 0.9) { try { if (existsSync(out)) unlinkSync(out) } catch { /* left as it is */ } throw new Error(`The corrected copy could not be written${r.err ? `: ${r.err.trim().split('\n').pop()}` : ''}`) }
    return out
  }
}
