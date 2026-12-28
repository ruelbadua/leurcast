import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import vm from 'node:vm'
import { deskPage } from '../src/main/web/deskPage'
import { FULLSCREEN_JS, THUMB_CSS, remotePage, thumbJs } from '../src/main/web/pages'
import { isRemoteNavInfo, parseRemoteCommand } from '../src/shared/remote'
import { commandPermission } from '../src/shared/remoteUsers'
import { lookOf } from '../src/shared/slideLook'
import type { Slide } from '../src/shared/types'

const src = (p: string): string => readFileSync(join(__dirname, '..', p), 'utf8')
const scripts = (html: string): string[] => [...html.matchAll(/<script nonce="[^"]*">([\s\S]*?)<\/script>/g)].map((m) => m[1])
const desk = deskPage('N', 'Church')
const remote = remotePage('N', 'Church')

describe('Round 158: Next / Previous from the desk go on through every kind of slide', () => {
  it('a desk Next or Previous carries move, which the parser keeps (and nothing else)', () => {
    expect(parseRemoteCommand({ type: 'next', move: true })).toEqual({ type: 'next', move: true })
    expect(parseRemoteCommand({ type: 'previous', move: true })).toEqual({ type: 'previous', move: true })
    expect(parseRemoteCommand({ type: 'next' })).toEqual({ type: 'next' })
    expect(parseRemoteCommand({ type: 'next', move: 'yes' })).toEqual({ type: 'next' })
    expect(parseRemoteCommand({ type: 'previous', move: 1 })).toEqual({ type: 'previous' })
  })
  it('the desk sends move; the operator keeps page turning for its own keys, clickers and the phone', () => {
    expect(desk).toContain("cmd({type:'next',move:true})")
    expect(desk).toContain("cmd({type:'previous',move:true})")
    expect(desk).not.toContain("cmd({type:'next'})")
    const store = src('src/renderer/src/operator/store.ts')
    expect(store).toMatch(/cur0 === live0\.current && !live0\.black && !live0\.rehearsal && !opts\?\.move && webPresentationOf\(cur0\)/)
    const op = src('src/renderer/src/operator/Operator.tsx')
    expect(op).toContain("s.step(c.type === 'next' ? 1 : -1, { move: c.move === true })")
  })
  it('countdown and video items are where Next and Previous carry on from (the cue), and the desk sees it', () => {
    const store = src('src/renderer/src/operator/store.ts')
    expect(store).toMatch(/navSlide: \(\) =>/)
    expect(store).toContain('const cur0 = get().navSlide()')
    expect(store.match(/set\(\{ cue: \{ slide, liveId: get\(\)\.live\.current\?\.id \?\? null \} \}\)/g)?.length).toBe(2)
    // a countdown after a video item takes the video off
    expect(store).toMatch(/before\?\.slide\.action && before\.liveId === [\s\S]{0,60}window\.api\.media\.command\(\{ type: 'stop' \}\)/)
    const net = src('src/main/network.ts')
    expect(net).toContain('liveSlideId: this.nav.cueId ?? this.d.live.get().current?.id ?? null')
  })
})

describe('Round 158: Back to …', () => {
  it('back is a slides command', () => {
    expect(parseRemoteCommand({ type: 'back' })).toEqual({ type: 'back' })
    expect(parseRemoteCommand({ type: 'back', extra: 1 })).toEqual({ type: 'back' })
    expect(commandPermission({ type: 'back' })).toBe('slides')
    expect(commandPermission({ type: 'next', move: true })).toBe('slides')
  })
  it('the operator window tells the main process what to show (checked), and the state carries it', () => {
    expect(isRemoteNavInfo({ cueId: 's1', back: 'Sunday service' })).toBe(true)
    expect(isRemoteNavInfo({ cueId: null, back: null })).toBe(true)
    expect(isRemoteNavInfo({ cueId: null, back: null, x: 1 })).toBe(false)
    expect(isRemoteNavInfo({ cueId: 'x'.repeat(201), back: null })).toBe(false)
    expect(isRemoteNavInfo({ cueId: null, back: 'y'.repeat(121) })).toBe(false)
    expect(isRemoteNavInfo({ cueId: 3, back: null })).toBe(false)
    expect(isRemoteNavInfo(null)).toBe(false)
    const ipc = src('src/main/ipc.ts')
    expect(ipc).toMatch(/'remote:setNav'[\s\S]{0,120}operatorOnly\(e\)[\s\S]{0,120}isRemoteNavInfo\(raw\)/)
    expect(src('src/main/network.ts')).toContain('this.nav.back ? { ...st, back: this.nav.back } : st')
    expect(src('src/renderer/src/operator/Operator.tsx')).toContain("if (c.type === 'back') { void returnToFlow(); return }")
  })
  it('the desk shows Back to <title> only while the operator\'s own button shows', () => {
    expect(desk).toContain('id="back"')
    expect(desk).toContain('id="rback"')
    expect(desk).toContain("cmd({type:'back'})")
    expect(desk).toContain("$('backL').textContent='Back to '+bk")
  })
})

describe('Round 158: previews of every kind of slide', () => {
  it('a countdown item draws as its countdown: caption, length and its own background', () => {
    const s: Slide = { id: 'c', text: '', background: '#123456', countdown: { mode: 'duration', durationSec: 300, toTime: '10:00', caption: 'Service starts soon', look: { bgColor: '#224466', bgMotion: 'sunset-horizon', bgDim: 30 } } } as Slide
    const l = lookOf(s)
    expect(l.text).toBe('Service starts soon\n5:00')
    expect(l.background).toBe('#224466')
    expect(l.media).toMatchObject({ kind: 'motion', motion: 'sunset-horizon', dim: 30 })
    const plain = lookOf({ ...s, countdown: { mode: 'toTime', durationSec: 60, toTime: '09:30', caption: '', look: { bgColor: 'red' } } } as Slide)
    expect(plain.text).toBe('Countdown\n09:30')
    expect(plain.background).toBe('#000000')
    expect(plain.media).toBeNull()
  })
  it('the desk draws thumbnails with the phone remote\'s own code and CSS (one copy)', () => {
    for (const html of [desk, remote]) {
      expect(html).toContain('var drawThumb=(function(){')
      expect(html).toContain(THUMB_CSS)
    }
    expect(thumbJs('token')).toContain('encodeURIComponent(token)')
    expect(src('src/main/web/pages.ts').match(/\.th>\.tc\{/g)?.length).toBe(1)
    expect(desk).toContain("tc.appendChild(drawThumb(look))")
    expect(desk).toContain('function fitThumbs()')
  })
  it('a YouTube slide shows its own picture; only i.ytimg.com pictures are let in, for the phone and the desk', () => {
    const ws = src('src/main/webServer.ts')
    expect(ws).toContain("img-src 'self' data:${ytPictures ? ' https://i.ytimg.com https://i.vimeocdn.com' : ''}") // round 159 adds Vimeo's pictures
    // the YouTube id is read the same way in both pages
    const js = scripts(remote).join('\n;\n')
    const a = js.indexOf('function ytClean'), b = js.indexOf('function ytId'), e = js.indexOf('\n', js.indexOf('}catch', b))
    const ytId = new Function(js.slice(a, js.indexOf('\n', a)) + '\n' + js.slice(b, e) + '\nreturn ytId')() as (u: string) => string
    expect(ytId('https://www.youtube.com/watch?v=aqz-KE-bpKQ')).toBe('aqz-KE-bpKQ')
    expect(ytId('https://youtu.be/aqz-KE-bpKQ?t=3')).toBe('aqz-KE-bpKQ')
    expect(ytId('https://m.youtube.com/shorts/abcdefghijk')).toBe('abcdefghijk')
    expect(ytId('https://www.youtube.com/embed/aqz-KE-bpKQ')).toBe('aqz-KE-bpKQ')
    expect(ytId('https://vimeo.com/76979871')).toBe('')
    expect(ytId('https://www.youtube.com/watch?v=%22%3E')).toBe('')
  })
})

describe('Round 158: the pages still run', () => {
  it('every script on the desk and the phone remote compiles (a lost backslash once broke both)', () => {
    for (const html of [desk, remote]) for (const s of scripts(html)) expect(() => new vm.Script(s)).not.toThrow()
  })
  it('the desk script template has no backslashes', () => {
    const t = src('src/main/web/deskPage.ts')
    const body = t.slice(t.indexOf('<script nonce'), t.indexOf('</script>', t.indexOf('<script nonce')))
    expect(body.includes('\\')).toBe(false)
  })
})

describe('Round 158: desk Bible, web page box, times, full screen', () => {
  it('double-clicking a verse (or a search hit) sends it; one click still picks; Prev on phones', () => {
    expect(desk).toContain('if(vTap.n===x.verse&&now-vTap.t<450)')
    expect(desk).toContain('if(vTap.n===h.reference&&now-vTap.t<450)')
    expect(desk).toContain('<span class="lg">Preview</span><span class="sm">Prev</span>')
    expect(desk).toContain('html[data-device=phone] #bprev .lg{display:none}')
  })
  it('the web page box uses the phone remote\'s /api/web controls', () => {
    expect(desk).toContain("api('/api/web',{method:'POST',body:c})")
    expect(desk).toContain("webSend({type:'key',key:'ArrowRight'})")
    expect(desk).toContain("webSend({type:'media',action:'play'})")
  })
  it('audio and video times stay on one line', () => {
    expect(desk).toContain('.seek>span{flex:none;white-space:nowrap')
    expect(desk).toContain('.seek>input{flex:1 1 auto;min-width:40px')
  })
  it('double-tap full screen is the phone remote\'s code, on phones and tablets, with a button to leave', () => {
    expect(desk).toContain(FULLSCREEN_JS)
    expect(remote).toContain(FULLSCREEN_JS)
    expect(desk).toContain("var FS_TAP='button,a,input,select,textarea,label,summary,[role=button],iframe,[data-hold],.verse,.sl'")
    expect(desk).toContain("$('fsBtn').addEventListener('click',toggleFull)")
    expect(desk).toContain('#fullhint{')
  })
})
