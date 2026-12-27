import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import vm from 'node:vm'
import { deskPage } from '../src/main/web/deskPage'
import { remotePage } from '../src/main/web/pages'
import { KEEP_AWAKE_JS } from '../src/main/web/keepAwake'

const src = (p: string): string => readFileSync(join(__dirname, '..', p), 'utf8')
const scripts = (html: string): string[] => [...html.matchAll(/<script nonce="[^"]*">([\s\S]*?)<\/script>/g)].map((m) => m[1])
const desk = deskPage('N', 'Church')
const remote = remotePage('N', 'Church')

describe('Round 160: built-in moving pictures in previews are their stills', () => {
  it('every built-in moving picture has a still', () => {
    const dir = join(__dirname, '..', 'resources', 'motion')
    const svgs = readdirSync(dir).filter((f) => /^svg-.*\.svg$/.test(f))
    expect(svgs.length).toBeGreaterThan(10)
    for (const f of svgs) expect(existsSync(join(dir, 'thumbs', f.replace(/\.svg$/, '.jpg')))).toBe(true)
  })
  it('thumbnails use the still (the SVG only if the still fails); screens keep the moving SVG', () => {
    for (const page of [desk, remote]) {
      // Round 165: the shared slide code (phone, stream page) plays the loop's video on screens when LeurCast has made one, else draws as before
      expect(page).toContain("if(/^svg-[a-z0-9-]+$/.test(mid)){if(THUMB){stillLoop(L,mid,null);return}drawOrPlay(L,mid,undefined,null,function(){return svgLoop(L,'/builtin-motion/'+mid+'.svg?'+credQ())});return}")
      expect(page).toContain("p.src='/builtin-motion/thumbs/'+mid+'.jpg?'+credQ()")
      expect(page).toContain("p.onerror=function(){p.onerror=null;p.src='/builtin-motion/'+mid+'.svg?'+credQ()}")
      expect(page).toContain('else if(b.svg&&THUMB&&!b.changed)stillLoop(box,b.svg,look);')
    }
  })
  it('the server gives the stills (signed in, names checked) from the motion folder\'s thumbs', () => {
    const ws = src('src/main/webServer.ts')
    expect(ws).toMatch(/\/\^\\\/builtin-motion\\\/thumbs\\\/\(svg-\[a-z0-9-\]\{1,60\}\\\.jpg\)\$\/[\s\S]{0,120}if \(!this\.keyOrPhone\(url\)\) return this\.fail\(res, 404/)
    expect(src('src/main/index.ts')).toContain("const t = /^thumbs\\/(.+\\.jpg)$/.exec(f); const name = t ? t[1] : f")
  })
})

describe('Round 160: web pages show their own picture', () => {
  it('the thumbnail tries YouTube\'s picture, then the kept picture, then Vimeo\'s; the card stays if none loads', () => {
    for (const page of [desk, remote]) {
      expect(page).toContain("if(yt)list.push('https://i.ytimg.com/vi/'+yt+'/hqdefault.jpg');")
      expect(page).toContain("list.push('/api/webpic?u='+encodeURIComponent(e.text)+'&'+credQ());")
      expect(page).toContain('im.onerror=function(){im.remove();webPic(b,i,t,list.slice(1),last)};')
    }
  })
  it('the main computer keeps a picture only of the page live on screen, settled, from the shared screen picture', () => {
    const ws = src('src/main/webServer.ts')
    expect(ws).toContain('static readonly WEBPIC_SETTLE_MS = 2500')
    expect(ws).toContain('static readonly WEBPIC_MAX = 40')
    expect(ws).toMatch(/if \(live === u && this\.liveWebSeen && now - this\.liveWebSeen\.since >= WebServer\.WEBPIC_SETTLE_MS[\s\S]{0,120}const jpg = await this\.snapshot\(\)/)
    expect(ws).toMatch(/\(this\.deps\.liveWebUrl\?\.\(\) \?\? null\) === u && !this\.deps\.plainPicture\?\.\(jpg\)\)/)
    // signed in (a picture element sends the token in the address), and a miss is never cached
    expect(ws).toMatch(/path === '\/api\/webpic'[\s\S]{0,900}this\.accessFor\(/)
    expect(ws).toContain("res.writeHead(404, this.baseHeaders({ 'Cache-Control': 'no-store' }))")
    const net = src('src/main/network.ts')
    expect(net).toMatch(/liveWebUrl: \(\) => \{[\s\S]{0,120}if \(l\.black \|\| !l\.current\?\.elements\) return null/)
  })
  it('the desk draws a web card again after its page went live', () => {
    expect(desk).toContain("webT=setTimeout(function(){if(lastActive===was){slideSig='';render()}},3500)")
  })
})

describe('Round 160: the desk keeps a phone or tablet screen on', () => {
  it('uses the phone remote\'s keep-awake, only on phones and tablets while signed in, with a status pill', () => {
    expect(desk).toContain("navigator.wakeLock.request('screen')")
    expect(desk).toContain("function wakeWanted(){return !!token&&(device==='phone'||device==='tablet')&&!$('app').classList.contains('hidden')}")
    expect(desk).toContain('id="wake"')
    expect(desk).toContain("window.addEventListener('pagehide',function(){if(awake.want)awakeOff()});")
    expect(src('src/main/webServer.ts')).toContain("if (!net.remoteEnabled && !deskOn(net) && !this.deps.outputAllowed()) return this.fail(res, 404, 'Not found.') // round 160")
  })
  it('the script: wake lock where allowed, the video otherwise, says when it cannot, and lets go', async () => {
    const said: string[] = []
    const listeners: Record<string, ((e?: unknown) => void)[]> = {}
    let released = 0
    const video = { paused: true, style: {}, setAttribute() {}, play() { this.paused = false; return Promise.resolve() }, pause() { this.paused = true } }
    const doc = { hidden: false, body: { appendChild() {} }, createElement: () => video, addEventListener: (t: string, f: (e?: unknown) => void) => { (listeners[t] ||= []).push(f) } }
    const lockApi = { request: () => Promise.resolve({ release() { released++ }, addEventListener() {} }) }
    const ctx: Record<string, unknown> = { document: doc, navigator: { wakeLock: lockApi }, window: { isSecureContext: true, onAwake: (k: string) => said.push(k) } }
    vm.runInNewContext(KEEP_AWAKE_JS + ';keepAwake();this.off=awakeOff;this.again=keepAwake', ctx)
    await new Promise((r) => setTimeout(r, 0))
    expect(said).toEqual(['lock'])
    ;(ctx.off as () => void)()
    expect(released).toBe(1)
    expect(said.at(-1)).toBe('off')
    // plain http (no secure page): the silent video
    const said2: string[] = []
    const ctx2: Record<string, unknown> = { document: doc, navigator: {}, window: { isSecureContext: false, onAwake: (k: string) => said2.push(k) } }
    video.paused = true
    vm.runInNewContext(KEEP_AWAKE_JS + ';keepAwake()', ctx2)
    await new Promise((r) => setTimeout(r, 0))
    expect(said2).toEqual(['video'])
    // a browser that refuses to play before a tap, and after it
    const said3: string[] = []
    const refuse = { ...video, paused: true, play: () => Promise.reject(new Error('no')) }
    const doc3 = { ...doc, createElement: () => refuse, addEventListener: (t: string, f: (e?: unknown) => void) => { (listeners['3' + t] ||= []).push(f) } }
    const ctx3: Record<string, unknown> = { document: doc3, navigator: {}, window: { isSecureContext: false, onAwake: (k: string) => said3.push(k) } }
    vm.runInNewContext(KEEP_AWAKE_JS + ';keepAwake()', ctx3)
    await new Promise((r) => setTimeout(r, 0))
    expect(said3).toEqual(['tap'])
    listeners['3touchend'][0]({ type: 'touchend' })
    await new Promise((r) => setTimeout(r, 0))
    expect(said3).toEqual(['tap', 'none'])
  })
  it('the phone remote no longer says the screen stays on when it cannot', () => {
    expect(remote).toContain("w.classList.toggle('on',ok)")
    expect(remote).toContain('Tap anywhere to keep the screen on')
  })
})

describe('Round 160: the pages still run', () => {
  it('every script on the desk and the phone remote compiles', () => {
    for (const s of [...scripts(desk), ...scripts(remote)]) expect(() => new vm.Script(s)).not.toThrow()
  })
  it('the desk script template has no backslashes', () => {
    const t = src('src/main/web/deskPage.ts')
    const js = t.slice(t.indexOf('<script nonce'), t.lastIndexOf('</script>'))
    expect(js.includes('\\')).toBe(false)
  })
})

describe('Round 160: the countdown time on the phone remote\'s live card', () => {
  it('shows the countdown timer on the live countdown card and keeps it current', () => {
    expect(remote).toContain("if(sl.countdown&&id===active){var cl=mk('div','cdl',cdText(),th);cl.id='cdLive';if(!cl.textContent)cl.style.display='none'}")
    expect(remote).toContain("function cdText(){var t=(state&&state.timers||[]).filter(function(x){return x.id==='cd:main'})[0];return t&&t.text?(t.running?'':'Paused · ')+t.text:''}")
    expect(remote).toContain("if(tab==='slides'){drawSlides(gs,gi,L.liveSlideId);tickCountdown()}")
    expect(remote).not.toMatch(/<[^>]+ style="/)
  })
})
