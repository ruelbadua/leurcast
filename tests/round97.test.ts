import { describe, expect, it } from 'vitest'
import { EventEmitter } from 'node:events'
import { outputPage } from '../src/main/web/pages'
import { DEFAULT_STREAM } from '../src/shared/stream'
import { StreamController, type ChildLike, type DirectCaptureEvents, type StreamDeps } from '../src/main/streamController'
import type { WebControlCommand } from '../src/shared/webControl'

/** User: "while playing websites like Canva, it does not stream the content" (the stream showed a card with canva.com). */
describe('round 97: web pages on a slide are drawn in the stream', () => {
  const page = outputPage('n')
  it('the stream page shows the page itself, in a sandboxed frame, only in LeurCast’s own stream window', () => {
    // Round 98: the copy is now the fallback when the audience screen's picture is not there (see round98.test.ts)
    expect(page).toContain("if(window.leurcastCapture){var f=document.createElement('iframe');f.setAttribute('data-shepherd-web','')") // the controls find the frame by this
    expect(page).toContain("f.setAttribute('sandbox','allow-scripts allow-same-origin allow-forms allow-presentation')")
    expect(page).toContain("protocol!=='https:'") // never anything but https
    // OBS and vMix browser sources (no bridge) keep the card
    expect(page).toContain("if(e.kind==='web'&&typeof liveWeb==='function'&&liveWeb(e)){b.style.background='transparent';return}")
    expect(page).toContain("if(e.kind==='web'||e.kind==='camera'){placeholder(b,e);if(e.kind===\'camera\'")
  })
  it('the address goes through the same embed rules as the audience screen (a Canva link opens its viewer)', () => {
    expect(page).toContain('var embedUrl=')
    expect(page).toContain('/view?embed')
  })
  it('the frames are kept between redraws, so a page does not load again when the slide is drawn again', () => {
    expect(page).toContain('webWant=[];var next=build(o.frame);var ww=webWant;webWant=null;syncWeb(ww);')
    expect(page).toContain("if(!keep[id]){var n=webNodes[id];clearTimeout(n.retry);clearInterval(n.watch);if(n.stop)n.stop.abort();if(n.im)n.im.src='';n.remove();delete webNodes[id]}")
  })

  it('a web control reaches the stream’s drawing while streaming, and not otherwise', () => {
    class FakeChild extends EventEmitter {
      stdin = Object.assign(new EventEmitter(), { write: () => true, end: () => {}, destroyed: false, writableLength: 0 })
      stdout = new EventEmitter(); stderr = new EventEmitter(); pid = 1
      kill() { return true }
    }
    const got: WebControlCommand[] = []
    let ev: DirectCaptureEvents | null = null
    const d: StreamDeps = {
      settings: () => ({ ...DEFAULT_STREAM, url: 'rtmp://127.0.0.1:1/live' }), key: () => 'K', platform: 'linux', findFfmpeg: () => 'ffmpeg',
      spawn: () => new FakeChild() as unknown as ChildLike,
      startCapture: () => ({ stop() {} }),
      startDirectCapture: (_w, _h, _f, _s, e) => { ev = e; return { stop() {}, web: (c: WebControlCommand) => got.push(c) } },
      emit: () => {}, schedule: () => 0 as never, cancel: () => {}
    }
    const c = new StreamController(d)
    c.webControl({ type: 'key', key: 'ArrowRight' })
    expect(got).toHaveLength(0)
    c.start()
    ev!.ready('tcp://127.0.0.1:1')
    c.webControl({ type: 'key', key: 'ArrowRight' })
    expect(got).toEqual([{ type: 'key', key: 'ArrowRight' }])
    c.stop()
  })
})
