import { WALL_WIDTH } from '../../shared/cameraWall'
import { BRAND_ICON_URI } from '@shared/brand'
import { ANIMATION_KEYFRAMES_CSS, makeTimeline } from '../../shared/animation'
import { makeElementDraw } from '../../shared/elementDraw'
import { ICONS as SLIDE_ICONS } from '../../shared/slideIcons'
import { MOTION_CSS, MOTION_LOOPS, motionLayers } from '../../shared/motionLoops'
import { parseRich } from '../../shared/richText'
import { embedUrl } from '../../shared/web'
import { startChromaKey } from '../../shared/chromaKey'
import { TEXT_MOTION_CSS } from '../../shared/textMotion'
import { DEFAULT_FORMAT } from '../../shared/format'
import { fullDesign, remoteDesignCss, type RemoteDesign } from '../../shared/remoteDesign'
import { KEEP_AWAKE_JS } from './keepAwake'
import { QUICK_DURATIONS } from '../../shared/chat'
import { COUNTDOWN_CSS, PER_SECOND } from '../../shared/countdownFx'
import { effectFor } from '../../shared/streamTransition'
import { camRateText } from '@shared/camRate'

/** Built-in motion loops as style strings, applied through the CSSOM (inline style attributes are blocked by the page's policy). */
const MOTION_JSON = JSON.stringify(Object.fromEntries(MOTION_LOOPS.map((m) => [m.id, motionLayers(m.id)])))

// Two small pages served by the built-in web server. They use no libraries and make no outside requests.
// All text from songs, messages or names is inserted with textContent, never as HTML.

const HEAD = (title: string, nonce: string, css: string, app = false): string => `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex">${app ? APP_META : ''}
<title>${title}</title>
<link rel="icon" type="image/svg+xml" href="${BRAND_ICON_URI}">
<style nonce="${nonce}">${css}</style></head>`

/**
 * The phone remote and the stage display can be added to the Home Screen: opened from that icon they fill the whole screen (the
 * only way an iPhone allows it; Android and iPad also go full screen from the page itself, by a double-tap).
 */
const APP_META = `
<meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"><meta name="apple-mobile-web-app-title" content="LeurCast">
<meta name="theme-color" content="#0b1220"><link rel="manifest" href="/app.webmanifest"><link rel="apple-touch-icon" href="/app-icon.png">`

/**
 * Round 157: the technician desk's own Home Screen icon. It opens the desk (not the phone remote) in its own window without the
 * browser's address bar; the phone's status bar stays, as the desk shows the clock and the pills under it.
 */
export function deskManifest(): string {
  return JSON.stringify({ name: 'LeurCast desk', short_name: 'LC Desk', id: '/desk', start_url: '/desk', scope: '/desk', display: 'standalone', orientation: 'any', background_color: '#0b1220', theme_color: '#0b1220', icons: [{ src: '/app-icon.png', sizes: '180x180', type: 'image/png', purpose: 'any' }] })
}

/** The web app manifest for the Home Screen icon: full screen, dark, starting at the page it was added from. */
export function appManifest(): string {
  return JSON.stringify({ name: 'LeurCast', short_name: 'LeurCast', start_url: '.', scope: '/', display: 'fullscreen', orientation: 'any', background_color: '#0b1220', theme_color: '#0b1220', icons: [{ src: '/app-icon.png', sizes: '180x180', type: 'image/png' }] })
}

// ---------------------------------------------------------------- Output (OBS / vMix browser source, and the streaming renderer)

const OUTPUT_CSS = `
html,body{margin:0;height:100%;overflow:hidden;background:#000;color:#fff;font-family:"Segoe UI",system-ui,sans-serif;font-feature-settings:'cv11','ss01'}
html.transparent,body.transparent{background:transparent}
#stage{position:absolute;inset:0;overflow:hidden}
#cbg{position:absolute;inset:0;overflow:hidden;display:none}
.layer{position:absolute;inset:0;overflow:hidden}
.layer>.media{position:absolute;inset:0;width:100%;height:100%}
.dim{position:absolute;inset:0}
.text{position:absolute;inset:0;display:flex;box-sizing:border-box}
.box{position:absolute;display:flex;justify-content:center}
.t{white-space:pre-wrap;overflow-wrap:anywhere;width:100%}
#slides{position:absolute;left:0;top:0;width:100%;height:100%;overflow:hidden;isolation:isolate}
#cam{position:absolute;display:none;overflow:hidden;background:#000}
#cam.round{border-radius:1.2vw;box-shadow:0 .6vw 2vw rgba(0,0,0,.55)}
#cam2{position:absolute;display:none;overflow:hidden;background:#000;border-radius:1.2vw;box-shadow:0 .6vw 2vw rgba(0,0,0,.55)}
#fg{position:absolute;inset:0;pointer-events:none}
#black{position:absolute;inset:0;background:#000;opacity:0;pointer-events:none;transition:opacity 120ms linear}
#msgs{position:absolute;inset:0;pointer-events:none}
#props{position:absolute;inset:0;pointer-events:none}
#cd{position:absolute;inset:0;overflow:hidden;display:none;pointer-events:none}
#cd.on{display:block}
#bgl{position:absolute;inset:0;overflow:hidden;display:none}
#prog{position:absolute;left:0;top:0;width:100%;height:100%;transform-origin:0 0}
#prog.boxed{overflow:hidden;isolation:isolate}
#lay{position:absolute;inset:0;pointer-events:none;overflow:hidden}
#lay .ly{position:absolute;display:flex;align-items:center;box-sizing:border-box;overflow:hidden}
#cdf{position:absolute;left:0;top:0;width:100%;height:100%;border:0;background:transparent;pointer-events:none;display:none}
${COUNTDOWN_CSS}
.prop{position:absolute;display:flex;align-items:center;justify-content:center;box-sizing:border-box}
.prop .pt{font-weight:700;text-align:center;white-space:pre-wrap;text-shadow:0 3px 10px rgba(0,0,0,.7)}
.lt{display:flex;background:rgba(8,12,22,.86);border-radius:.18em;overflow:hidden;box-shadow:0 8px 30px rgba(0,0,0,.45);animation:lt-in .5s cubic-bezier(.2,.8,.2,1) both}
@keyframes lt-in{from{transform:translateX(-6%);opacity:0}to{transform:none;opacity:1}}
.sb{display:flex;align-items:stretch;background:rgba(8,12,22,.88);border-radius:.2em;padding:.2em .15em;box-shadow:0 8px 30px rgba(0,0,0,.45)}
.sb .tm{display:flex;align-items:center;gap:.35em;padding:0 .4em}
.sb .mid{display:flex;flex-direction:column;align-items:center;justify-content:center;padding:0 .45em;border-left:1px solid rgba(255,255,255,.15);border-right:1px solid rgba(255,255,255,.15)}
.msg{position:absolute;left:0;right:0;text-align:center;padding:.4em 1em;font-weight:600;overflow:hidden;white-space:nowrap}
.msg.lower{bottom:4%}.msg.top{top:4%}.msg.center{top:50%;transform:translateY(-50%)}
.msg span.tick{display:inline-block;animation:ticker 14s linear infinite}
@keyframes ticker{from{transform:translateX(60%)}to{transform:translateX(-100%)}}
#cap{position:absolute;left:0;right:0;display:flex;justify-content:center;padding:0 6%;box-sizing:border-box;opacity:0;transition:opacity 250ms ease}
#cap.on{opacity:1}
#cap .line{max-width:100%;text-align:center;font-weight:700;white-space:pre-wrap;overflow-wrap:anywhere;text-shadow:0 2px 8px rgba(0,0,0,.85);line-height:1.2}
#cap.plate .line{background:rgba(0,0,0,.6);border-radius:.3em;padding:.2em .6em;text-shadow:none}
${ANIMATION_KEYFRAMES_CSS}
${TEXT_MOTION_CSS}
${MOTION_CSS}`

/**
 * Draws one slide as a layer of plain elements: background colour, picture, video or motion loop, then the words or the designed
 * objects. Shared by the browser output (OBS / vMix, the phone's live screen) and the phone's slide thumbnails. It expects the page
 * to define H(), W(), mediaUrl(id), thumbUrl(id), MOTION, parseRich, transparent, layoutA, altStyle, creditScale and THUMB (true
 * for a still thumbnail: video shows its poster picture and nothing animates).
 */
const SLIDE_JS = `var ICON_GLOBE='<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>';
var ICON_CAM='<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m22 8-6 4 6 4V8z"/><rect x="2" y="6" width="14" height="12" rx="2"/></svg>';
// A web page or a camera cannot be drawn here: a calm card says what is there (the page's site, or "Camera").
function placeholder(b,e){
  b.style.background='linear-gradient(160deg,#16233a,#0b1220)';b.style.flexDirection='column';b.style.alignItems='center';b.style.justifyContent='center';b.style.color='#cbd5e1';b.style.overflow='hidden';b.style.fontSize=Math.max(9,Math.round(H()/22))+'px';b.style.borderRadius=Math.round(H()/90)+'px';
  var i=el('div','font-size:2.2em;line-height:1;opacity:.9',b);i.innerHTML=e.kind==='web'?ICON_GLOBE:ICON_CAM;
  var host='';if(e.kind==='web'){try{host=new URL(e.text).host.replace(/^www\\./,'')}catch(x){}}
  var t=el('div','margin-top:.35em;font-weight:600;max-width:90%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis',b);t.textContent=e.kind==='web'?(host||'Web page'):((e.input&&e.input.label)||'Camera');
  // Round 158–160: a web page's own picture in a thumbnail, the first that loads of: YouTube's picture of the video, the picture
  // the main computer kept of the page when it was on screen (any site: Canva, Vimeo, Google Slides…), Vimeo's picture of the
  // video. The card with the site's name stays when none loads (a page not yet shown, no internet on the phone).
  if(!THUMB||e.kind!=='web')return;
  b.setAttribute('data-web',e.text);
  var yt=ytId(e.text),vm=yt?'':vmRef(e.text),list=[];
  if(yt)list.push('https://i.ytimg.com/vi/'+yt+'/hqdefault.jpg');
  list.push('/api/webpic?u='+encodeURIComponent(e.text)+'&'+credQ());
  webPic(b,i,t,list,vm?function(){vmPic(vm).then(function(src){if(src)webPic(b,i,t,[src],null)})}:null);
}
function webPic(b,i,t,list,last){
  if(!list.length){if(last)last();return}
  b.style.position=b.style.position||'absolute';
  var im=el('img','position:absolute;inset:0;width:100%;height:100%;object-fit:cover',null);im.alt='';im.referrerPolicy='no-referrer';
  im.onerror=function(){im.remove();webPic(b,i,t,list.slice(1),last)};
  im.onload=function(){i.style.position='relative';i.style.filter='drop-shadow(0 2px 6px rgba(0,0,0,.7))';t.style.position='relative';t.style.background='rgba(0,0,0,.6)';t.style.padding='.1em .5em';t.style.borderRadius='.4em'};
  im.src=list[0];b.insertBefore(im,b.firstChild);
}
// Round 159: 'id' or 'id/hash' (an unlisted video's hash), from vimeo.com/ID[/HASH], vimeo.com/channels/NAME/ID or player.vimeo.com/video/ID?h=HASH.
function vmRef(u){try{var x=new URL(u),h=x.hostname.replace(/^www[.]/,'');if(h!=='vimeo.com'&&h!=='player.vimeo.com')return '';
  var p=x.pathname.split('/').filter(function(s){return s}),id='',hs='';
  for(var k=0;k<p.length;k++){if(/^[0-9]{5,12}$/.test(p[k])){id=p[k];hs=p[k+1]||'';break}}
  if(!id)return '';hs=x.searchParams.get('h')||hs;return /^[0-9a-f]{6,20}$/.test(hs)?id+'/'+hs:id
 }catch(x2){}return ''}
var VM_PICS={};
function vmPic(ref){
  if(VM_PICS[ref])return VM_PICS[ref];
  var key='leurcast.vm.'+ref;try{var c=sessionStorage.getItem(key);if(c!==null){VM_PICS[ref]=Promise.resolve(c);return VM_PICS[ref]}}catch(x){}
  var ok=function(v){return typeof v==='string'&&v.indexOf('https://i.vimeocdn.com/')===0&&v.length<400?v:''};
  VM_PICS[ref]=(typeof fetch==='function'?fetch('https://vimeo.com/api/oembed.json?width=640&url='+encodeURIComponent('https://vimeo.com/'+ref),{credentials:'omit',referrerPolicy:'no-referrer',cache:'force-cache'})
    .then(function(r){return r.ok?r.json():null}).then(function(j){var v=ok(j&&j.thumbnail_url);try{sessionStorage.setItem(key,v)}catch(x){}return v}):Promise.resolve(''))
    .catch(function(){return ''});
  return VM_PICS[ref];
}
function ytClean(v){return /^[A-Za-z0-9_-]{6,20}$/.test(v||'')?v:''}
function ytId(u){try{var x=new URL(u),h=x.hostname.replace(/^(www|m)\\./,'');
  if(h==='youtu.be')return ytClean(x.pathname.slice(1));
  if(h==='youtube.com'||h==='youtube-nocookie.com'){if(x.searchParams.get('v'))return ytClean(x.searchParams.get('v'));var m=/^\\/(embed|shorts|live)\\/([A-Za-z0-9_-]{6,20})/.exec(x.pathname);if(m)return m[2]}
 }catch(x2){}return ''}
// Round 179: objects are drawn by the app's own code (shared/elementDraw, shared/animation), so a slide looks and moves here as on
// the audience screen: shapes, borders, shadows, glow, picture filters, lines, icons, curved words and every click animation.
var ED=(${makeElementDraw.toString()})();
var TIMELINE=(${makeTimeline.toString()})();
var EL_ICONS=${JSON.stringify(SLIDE_ICONS)};
var drawSeq=0;
function put(n,css){for(var k in css){var v=String(css[k]);if(k.indexOf('--')===0)n.style.setProperty(k,v);else n.style[k]=v}}
function drawingInto(b,svg){if(!svg)return;var d=el('div','position:absolute;inset:0;pointer-events:none',b);d.innerHTML=svg}
function fillMedia(b,f){
  if(!f||!f.assetId)return;
  var at='position:absolute;inset:0;width:100%;height:100%;object-fit:'+(f.type==='image'&&f.fit==='contain'?'contain':'cover');
  if(f.type==='image'){var im=el('img',at,b);im.src=mediaUrl(f.assetId)}
  else if(f.type==='video'){var v;if(THUMB){v=el('img',at,b);v.src=thumbUrl(f.assetId);if(typeof deskVideo==='function')deskVideo(v,f.assetId)}else{v=el('video',at,b);v.src=mediaUrl(f.assetId);v.muted=true;v.loop=true;v.autoplay=true;v.playsInline=true;v.setAttribute('muted','')}}
}
function el(tag,css,parent){var e=document.createElement(tag);if(css)e.style.cssText=css;if(parent)parent.appendChild(e);return e}
// Round 180: the letter size as the projector works it out: whole pixels at the size of the audience screen, then scaled. Rounding at
// the page's own size (720 lines) made words up to 1 % wider, enough to push one onto a line of its own.
function textPx(part){var O=(typeof lastO!=='undefined'&&lastO&&lastO.height>0)?lastO.height:1080;return Math.round(Math.round(O/13*part)*H()/O*1000)/1000}
function fmtStyle(f){return 'color:'+f.color+';font-family:"'+String(f.fontFamily).replace(/"/g,'')+'","Segoe UI",system-ui,sans-serif;font-size:'+textPx(f.fontScale/100)+'px;line-height:'+f.lineHeight+';font-weight:'+(f.bold?700:400)+';text-align:'+f.align+';text-shadow:'+(f.shadow?'0 3px 10px rgba(0,0,0,.7)':'none')+xStyle(f)}
function xStyle(f){var s='';if(f.italic)s+=';font-style:italic';var d=(f.underline?'underline ':'')+(f.strike?'line-through':'');if(d)s+=';text-decoration:'+d;if(f.letterSpacing)s+=';letter-spacing:'+(f.letterSpacing/100)+'em';var c={upper:'uppercase',lower:'lowercase',title:'capitalize'}[f.caps];if(c)s+=';text-transform:'+c;if(f.weight)s+=';font-weight:'+f.weight;if(f.noWrap)s+=';white-space:pre;overflow-wrap:normal';if(f.opacity!=null&&f.opacity<100)s+=';opacity:'+(f.opacity/100);var o=f.orient||(f.vertical?'ttb':f.dir==='rtl'?'rtl':f.dir==='ltr'?'ltr':'');if(o==='ltr'||o==='rtl')s+=';direction:'+o+';unicode-bidi:bidi-override';if(o==='ttb'||o==='btt'||o==='up'||o==='down')s+=';writing-mode:vertical-rl;text-orientation:mixed';if(o==='stacked')s+=';writing-mode:vertical-lr;text-orientation:upright';if(o==='vertical')s+=';writing-mode:vertical-rl;text-orientation:upright';var r={angleCcw:-45,angleCw:45,up:180,btt:180}[o];if(r)s+=';transform:rotate('+r+'deg);transform-origin:center';if(f.justify)s+=';text-align:justify;text-align-last:'+f.align;s+=fx(f);return s}
// Round 45: vertical directions run along the box's height in its middle; the 45° ones are drawn narrower to stay inside the box.
function orientBox(f){var o=f.orient||(f.vertical?'ttb':'');if(/^(ttb|btt|stacked|vertical|up|down)$/.test(o))return ';width:auto;max-width:100%;height:100%;margin:0 auto';if(o==='angleCcw'||o==='angleCw')return ';width:72%;margin:0 auto';return ''}
function fx(f){var c=f.color,e=f.effectColor||'#ff3cac';switch(f.effect){case 'lift':return ';text-shadow:0 .08em .4em rgba(0,0,0,.55)';case 'hollow':return ';color:transparent;-webkit-text-stroke:.035em '+c+';text-shadow:none';case 'splice':return ';color:transparent;-webkit-text-stroke:.035em '+c+';text-shadow:.07em .07em 0 '+e;case 'outline':return ';-webkit-text-stroke:.08em '+e+';paint-order:stroke fill;text-shadow:none';case 'echo':var r='rgba('+hex(c)+',';return ';text-shadow:.06em .06em 0 '+r+'.5),.12em .12em 0 '+r+'.3),.18em .18em 0 '+r+'.15)';case 'glitch':return ';text-shadow:-.05em 0 0 rgba(0,255,255,.85),.05em 0 0 rgba(255,0,200,.85)';case 'neon':return ';text-shadow:0 0 .05em #fff,0 0 .15em '+e+',0 0 .35em '+e+',0 0 .7em '+e;case 'glow':return ';text-shadow:0 0 .2em '+e+',0 0 .5em '+e+',0 0 .9em '+e;case 'block':return ';text-shadow:'+[15,30,45,60,75,90].map(function(i){return '.0'+i+'em .0'+i+'em 0 '+e}).join(',');case 'cast':return ';text-shadow:'+[15,30,45,60,75,90,105,120,135,150,165,180,195,210,225,240].map(function(i){var d='.'+('00'+i).slice(-3)+'em';return d+' '+d+' 0 rgba(0,0,0,'+(250-i)/1000+')'}).join(',');case 'sticker':return ';-webkit-text-stroke:.16em '+e+';paint-order:stroke fill;text-shadow:0 .1em .18em rgba(0,0,0,.45)';case 'press':return ';text-shadow:0 -.025em 0 rgba(0,0,0,.55),0 .03em 0 rgba(255,255,255,.45)';default:return ''}}
function listText(t,l){if(!l||l==='none')return t;var n=0;return String(t).split('\\n').map(function(x){return x.replace(/<[^>]*>/g,'').trim()?(l==='bullet'?'\u2022':(++n)+'.')+'\u00a0'+x:x}).join('\\n')}
function boxBg(f){if(!f.boxColor&&f.effect==='background')return f.effectColor||'#ff3cac';if(!f.boxColor)return null;var op=f.boxOpacity==null?70:f.boxOpacity;if(op<=0)return null;return 'rgba('+hex(f.boxColor)+','+(op/100)+')'}
function words(t,text,f,rich){
  text=listText(text,f.list);var bg=boxBg(f),target=t;
  if(bg&&(f.boxStyle==='lines'||(!f.boxColor&&f.effect==='background'))){target=el('span','background:'+bg+';padding:.05em '+((f.boxPad==null?30:f.boxPad)/100)+'em;border-radius:'+((f.boxRadius==null?20:f.boxRadius)/100)+'em;box-decoration-break:clone;-webkit-box-decoration-break:clone',t)}
  else if(bg){t.style.display='inline-block';t.style.maxWidth='100%';t.style.boxSizing='border-box';t.style.background=bg;t.style.padding=((f.boxPad==null?30:f.boxPad)/100)+'em';t.style.borderRadius=((f.boxRadius==null?20:f.boxRadius)/100)+'em'}
  if(rich&&text.indexOf('<')>=0){parseRich(text).forEach(function(r){var c='';if(r.b)c+='font-weight:700;';if(r.i)c+='font-style:italic;';if(r.u||r.s)c+='text-decoration:'+(r.u?'underline ':'')+(r.s?'line-through':'')+';';if(r.color)c+='color:'+r.color+';';if(r.mark)c+='background:'+r.mark+';padding:0 .12em;border-radius:.15em;box-decoration-break:clone;-webkit-box-decoration-break:clone;';var sp=el('span',c,target);sp.textContent=r.text})}
  else target.textContent=text;
}
function va(f){return f.vAlign==='top'?'flex-start':f.vAlign==='bottom'?'flex-end':'center'}
// An object's words come in piece by piece (typewriter, word by word, rising letters): each piece gets its own moment.
// The same moments as shared/textMotion motionCss() gives the app (tests/round179 compares them).
function pieceCss(type,dur,delay,i,n){
  var on=type==='typewriter',piece=on?Math.max(30,dur/n):Math.max(120,dur*2.2/(n+1.2)),step=n===1?0:(dur-piece)/(n-1);
  return (on?'tm-type':type==='words'?'tm-rise':type==='words-fade'?'tm-fade':'tm-cascade')+' '+Math.round(piece)+'ms '+(on?'steps(1, end)':'cubic-bezier(.2,.7,.2,1)')+' '+Math.round(delay+Math.max(0,step)*i)+'ms 1 normal both';
}
function wordsIn(t,w){
  var byWord=w.type==='words'||w.type==='words-fade',list=[],parts=[];
  var walk=document.createTreeWalker(t,NodeFilter.SHOW_TEXT),n;while((n=walk.nextNode()))list.push(n);
  list.forEach(function(x){
    var hold=document.createDocumentFragment();
    x.nodeValue.split(/(\\s+)/).forEach(function(q){
      if(!q)return;
      if(/^\\s+$/.test(q)){hold.appendChild(document.createTextNode(q));return}
      var o=el('span',byWord?'':'display:inline-block;white-space:nowrap',hold);
      if(byWord){o.className='tm-u';o.textContent=q;parts.push(o)}
      else Array.from(q).forEach(function(c){var y=el('span',null,o);y.className='tm-u';y.textContent=c;parts.push(y)});
    });
    x.parentNode.replaceChild(hold,x);
  });
  parts.forEach(function(y,i){y.style.animation=pieceCss(w.type,w.durationMs,w.delayMs,i,parts.length)});
}
// One object: its place and movement on the outer box, its look on the inner one (as in the app's SlideElementsView).
function drawElement(L,frame,e){
  var o=el('div','position:absolute;left:'+e.x+'%;top:'+e.y+'%;width:'+e.w+'%;height:'+e.h+'%',L);
  paintElement(o,frame,e,buildOf(frame),!THUMB);
  return {o:o,e:e,frame:frame};
}
// How many clicks have played. A thumbnail, and a frame that carries no count, shows the finished slide.
function buildOf(frame){return THUMB||typeof frame.build!=='number'?Infinity:frame.build}
function paintElement(o,frame,e,step,move){
  var ts=TIMELINE(e.animation,step,e,move),ef=Object.assign({},frame.format,e.format||{}),k=H()/1080,pw=W()*e.w/100,ph=H()*e.h/100;
  put(o,ED.outerCss(e,ts));
  var b=el('div','position:relative;left:0;top:0;width:100%;height:100%;box-sizing:border-box;align-items:'+va(ef),o);b.className='box';
  if(ts.underline)b.style.textDecoration='underline .08em';
  put(b,ED.innerCss(e,k));
  if(e.kind==='web'&&typeof liveWeb==='function'&&liveWeb(e)){b.style.background='transparent';return}
  if(e.kind==='web'||e.kind==='camera'){placeholder(b,e);if(e.kind==='camera'&&typeof slideCam==='function')slideCam(b,e);return}
  if(e.kind==='text'){
    if(ts.color)ef.color=ts.color;if(ts.italic)ef.italic=true;if(ts.font)ef.fontFamily=ts.font;
    if(e.fx&&e.fx.curve){drawingInto(b,ED.curvedSvg(e,ef,parseRich(String(e.text)),pw,ph,H(),'c'+(++drawSeq),(/text-shadow:([^;]+)/.exec(ef.effect?fx(ef)||'':'')||[])[1]));var soft=b.querySelector('[data-soft]');if(soft)soft.style.textShadow=soft.getAttribute('data-soft');return}
    var tw=el('div','width:100%;text-align:'+ef.align+(orientBox(ef)?';height:100%':''),b);
    var t=el('div',fmtStyle(ef)+(boxBg(ef)&&ef.boxStyle!=='lines'?'':';width:100%')+orientBox(ef),tw);t.className='t';
    if(e.fx&&(!ef.effect||ef.effect==='none'||ef.effect==='background')){var tc=ED.textCss(e.fx,!!ef.shadow,k);t.style.textShadow=tc.textShadow;if(tc.WebkitTextStroke){t.style.webkitTextStroke=tc.WebkitTextStroke;t.style.paintOrder=tc.paintOrder}}
    words(t,e.text,ef,true);
    if(ts.words)wordsIn(t,ts.words);
    return;
  }
  var shown=ts.color&&e.kind==='shape'?Object.assign({},e,{fill:{type:'solid',color:ts.color}}):e;
  if(e.kind==='shape'&&(e.shape==='line'||e.shape==='icon')){drawingInto(b,ED.overlaySvg(shown,pw,ph,k,EL_ICONS,'c'+(++drawSeq)));return}
  if(e.kind==='image'&&!e.assetId)return;
  var c=el('div','position:relative;width:100%;height:100%;overflow:hidden'+(e.kind==='shape'?';background:'+ED.fillCss(shown.fill):''),b);
  put(c,ED.clipCss(e.shape,e.fx,pw,ph,k));
  if(e.kind==='shape')fillMedia(c,shown.fill);
  else{var cr=e.crop,im;
    if(cr&&typeof cr.l==='number'){var kw=Math.max(.02,1-cr.l-cr.r),kh=Math.max(.02,1-cr.t-cr.b);
      im=el('img','position:absolute;max-width:none;object-fit:fill;left:'+(-cr.l/kw*100)+'%;top:'+(-cr.t/kh*100)+'%;width:'+(100/kw)+'%;height:'+(100/kh)+'%',c)}
    else im=el('img','display:block;width:100%;height:100%;object-fit:'+(e.fit==='contain'?'contain':'cover'),c);
    im.src=mediaUrl(e.assetId)}
  drawingInto(b,ED.overlaySvg(shown,pw,ph,k,EL_ICONS,'c'+(++drawSeq)));
}
// A click on the same slide: only the objects whose look changes are drawn again. The background, videos and the others play on.
function stepLayer(L,frame){
  if(!L||!L.els)return;
  var was=L.build,now=buildOf(frame);if(was===now)return;L.build=now;
  L.els.forEach(function(x){
    var a=x.e.animation;if(!a)return;
    var t0=TIMELINE(a,was,x.e,true),t1=TIMELINE(a,now,x.e,true);
    if(JSON.stringify(t0)===JSON.stringify(t1))return;
    if(x.e.kind==='web'){x.o.style.visibility=t1.hidden?'hidden':'visible';return}
    var old=x.o,n=el('div','position:absolute;left:'+x.e.x+'%;top:'+x.e.y+'%;width:'+x.e.w+'%;height:'+x.e.h+'%',null);
    paintElement(n,x.frame,x.e,now,true);
    // A playing video inside a shape is carried over, not started again.
    var ov=old.querySelectorAll('video'),nv=n.querySelectorAll('video');
    for(var i=0;i<nv.length&&i<ov.length;i++)nv[i].parentNode.replaceChild(ov[i],nv[i]);
    old.parentNode.replaceChild(n,old);x.o=n;
    n.querySelectorAll('video').forEach(function(v){var pr=v.play&&v.play();if(pr&&pr.catch)pr.catch(function(){})});
  });
}
// Round 124: a moving SVG is painted into a canvas at half size, at most 30 times a second (like the audience screen, round 79).
// Chromium redraws an animated SVG picture in full on every frame; at 1280 × 720 that alone kept the stream page's painter busy and
// took frames from the camera and the encoder. The picture stays in the page as one invisible pixel, because Chromium only moves an
// SVG's animation while it is on screen. When the canvas leaves the page (the next slide), the loop stops and the pixel is removed.
// Full size and cut to fit wherever the loop sits (the .layer>.media rule only reaches a layer's own children, not a design's).
var FILL='position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover';
// look: an own design's colour filter, mirror and slow zoom, painted in with the picture (as the audience screen does, round 124).
function hasLook(k){return !!(k&&(k.filter||k.mirror||k.zoomSec>0))}
function lookBox(parent,k){if(!hasLook(k))return parent;var f=el('div','position:absolute;inset:0'+(k.filter?';filter:'+k.filter:'')+(k.mirror?';transform:scaleX(-1)':''),parent);return el('div','position:absolute;inset:0'+(k.zoomSec>0?';animation:ml-zoom '+k.zoomSec+'s ease-in-out infinite':''),f)}
function zoomAt(ms,sec){return sec>0?1+0.07*(1-Math.cos(2*Math.PI*((ms/1000)%sec)/sec)):1}
function svgLoop(parent,src,onFail,look){
  if(THUMB||!window.requestAnimationFrame){var p=el('img',FILL,lookBox(parent,look));p.className='media';p.src=src;return p}
  var c=el('canvas',FILL+';display:block',parent);c.className='media';var g=null;try{g=c.getContext('2d',{alpha:false})}catch(e){}
  if(!g){parent.removeChild(c);var p2=el('img',FILL,lookBox(parent,look));p2.className='media';p2.src=src;return p2}
  var img=new Image();img.decoding='async';img.alt='';img.style.cssText='position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none';
  var seen=false,last=0,stop=false,born=Date.now(),buf=null,bg=null;
  function size(){var w=Math.max(64,Math.round((c.clientWidth||W())*(window.devicePixelRatio||1)*0.5)),h=Math.max(36,Math.round((c.clientHeight||H())*(window.devicePixelRatio||1)*0.5));if(c.width!==w||c.height!==h){c.width=w;c.height=h}}
  function end(){stop=true;buf=null;img.onload=null;img.onerror=null;if(img.parentNode)img.parentNode.removeChild(img)}
  function tick(now){
    if(stop)return;
    if(c.isConnected)seen=true;else if(seen||Date.now()-born>10000){end();return}
    requestAnimationFrame(tick);
    if(!seen||now-last<1000/30-2)return;last=now;
    try{size();var iw=img.naturalWidth||1920,ih=img.naturalHeight||1080,k=Math.max(c.width/iw,c.height/ih),dw=iw*k,dh=ih*k;if(!hasLook(look))g.drawImage(img,(c.width-dw)/2,(c.height-dh)/2,dw,dh);else{var z=zoomAt(now,look.zoomSec),src2=img;
      // The SVG is drawn at one fixed size, then zoomed: drawn at a new size each frame, the browser kept a new picture of it
      // every frame (hundreds of MB until cleared).
      if(look.zoomSec>0){if(!buf){buf=document.createElement('canvas');bg=buf.getContext('2d',{alpha:false})}if(buf.width!==c.width||buf.height!==c.height){buf.width=c.width;buf.height=c.height}bg.drawImage(img,(c.width-dw)/2,(c.height-dh)/2,dw,dh);src2=buf;dw=c.width;dh=c.height}
      g.save();g.filter=look.filter||'none';g.translate(c.width/2,c.height/2);g.scale(look.mirror?-z:z,z);g.drawImage(src2,-dw/2,-dh/2,dw,dh);g.restore()}}catch(e){end();var p3=el('img',FILL,null);p3.className='media';p3.src=src;if(c.parentNode){var lb=lookBox(c.parentNode,look);c.parentNode.removeChild(c);lb.appendChild(p3)}}
  }
  img.onload=function(){if(!stop)requestAnimationFrame(tick)};
  img.onerror=function(){end();if(onFail){if(c.parentNode)c.parentNode.removeChild(c);onFail()}};
  document.body.appendChild(img);img.src=src;
  return c;
}
// Round 165: a built-in moving picture (or an own design on one) that LeurCast has drawn once into a seamless video plays that
// video here too (the stream page, the feed for OBS and vMix, and the OBS / vMix pages; key= only, never a phone). Drawing it into
// the canvas above cost the stream page's process a large part of a core next to the encoder; the video is decoded by the graphics
// chip, at 1280 × 720 (the drawing was half size). The loop is drawn as before until the video really plays, then the video fades
// in over it and the drawing stops; a video that fails is removed and the loop is drawn again, so a loop never goes blank.
var LOOPV={},LOOPW=[];
function loadLoopVideos(){
  if(THUMB||typeof fetch!=='function')return;
  fetch('/loop-videos?'+credQ(),{cache:'no-store'}).then(function(r){return r.ok?r.json():null}).then(function(j){if(j&&typeof j==='object'){LOOPV=j;upgradeLoops()}}).catch(function(){});
}
// The made video for loop or design id, or null. A built-in loop's video has no sig; a design's video only while its sig is the
// design's look now (vs), so an edited design is never shown from its old video.
function loopVideoFor(id,vs){
  if(THUMB||!window.requestAnimationFrame)return null;
  var e=LOOPV[id];if(!e||typeof e.file!=='string'||!(e.rate>0))return null;
  if(vs===undefined?e.sig!==undefined:e.sig!==vs)return null;
  return e;
}
// A loop to draw: its video when there is one; else it is drawn and remembered, so that a video known later (the list arrives a
// moment after the page opens; a pre-service loop can stay up for half an hour) takes over at the same place in the loop.
function drawOrPlay(parent,id,vs,look,draw0){
  if(THUMB){draw0();return}
  // Round 167: the drawing is marked with the loop's id, so the stream window can tell LeurCast whether it draws or plays it.
  var draw=function(){var x=draw0();try{if(x&&x.setAttribute)x.setAttribute('data-loop-drawn',id)}catch(e){}return x};
  var e=loopVideoFor(id,vs),born=performance.now();
  if(e){videoLoop(parent,e,look,draw,null,born);return}
  var w={parent:parent,id:id,vs:vs,look:look,draw:draw,el:draw(),born:born};
  LOOPW=LOOPW.filter(function(x){return x.el&&x.el.isConnected});LOOPW.push(w);
}
function upgradeLoops(){
  LOOPW=LOOPW.filter(function(x){return x.el&&x.el.isConnected});
  LOOPW.slice().forEach(function(w){var e=loopVideoFor(w.id,w.vs);if(!e)return;LOOPW.splice(LOOPW.indexOf(w),1);videoLoop(w.parent,e,w.look,w.draw,w.el,w.born)});
}
function videoLoop(parent,e,look,draw,drawn,born){
  if(!drawn)drawn=draw();
  var shown=false,failed=false;
  // The video's own colours are drawn in; only mirror and the slow zoom go on top (as on the audience screen).
  var vl=look?{filter:'',mirror:look.mirror,zoomSec:look.zoomSec}:null;
  var before=parent.lastChild,vb=lookBox(parent,vl),v=el('video',FILL+';opacity:0;transition:opacity .6s ease-in-out',vb);
  // The slow zoom at the same point as the drawing's (which follows the page's clock, zoomAt).
  if(vl&&vl.zoomSec>0)vb.style.animationDelay=(-((performance.now()/1000)%vl.zoomSec)).toFixed(3)+'s';
  // Straight above the drawing, so a design's extra layer (stars, rays…) stays on top of the video.
  var top=before?before.nextSibling:parent.firstChild,at=drawn;while(at&&at.parentNode!==parent)at=at.parentNode;
  if(top&&at&&at.nextSibling!==top)parent.insertBefore(top,at.nextSibling);
  v.className='media';v.muted=true;v.loop=true;v.autoplay=true;v.playsInline=true;v.preload='auto';v.setAttribute('muted','');v.setAttribute('data-loop-video','stream');
  v.disablePictureInPicture=true;v.defaultPlaybackRate=e.rate;v.playbackRate=e.rate;
  // Start where the loop is now (the drawing started at born), so taking over shows no jump.
  v.addEventListener('loadedmetadata',function(){var d=v.duration;if(isFinite(d)&&d>0){var t=((performance.now()-born)/1000*e.rate)%d;if(t>0.05)try{v.currentTime=t}catch(x){}}},{once:true});
  v.addEventListener('playing',function(){
    if(shown||failed)return;shown=true;v.style.opacity='1';
    // The drawing goes once the video covers it (its canvas stops by itself when it leaves the page).
    setTimeout(function(){if(!failed&&drawn&&drawn.parentNode)drawn.parentNode.removeChild(drawn);drawn=null},700);
  });
  v.addEventListener('error',function(){
    if(failed)return;failed=true;if(v.parentNode)v.parentNode.removeChild(v);
    if(!drawn&&parent.isConnected)drawn=draw();
  });
  v.src='/loop-video/'+e.file+'?'+credQ();
  var pr=v.play&&v.play();if(pr&&pr.catch)pr.catch(function(){});
  return v;
}
// Round 167: in LeurCast's own stream window only (it has the leurcastCapture bridge), which moving pictures are on the page and
// whether each plays its made video or is drawn, for the System page. Looked up every 2 s (a few elements), told when it changes
// and every 10 s; the designed countdown's frame (same site) is looked into as well.
function loopIdOf(v){var s=v.getAttribute('src')||'',i=s.indexOf('loop-video/');if(i<0)return null;s=s.slice(i+11);var j=s.indexOf('.');return j>0?s.slice(0,j):null}
function loopReport(){
  var docs=[document],vid={},drw={};
  try{var fs=document.querySelectorAll('iframe');for(var i=0;i<fs.length;i++){try{var dd=fs[i].contentDocument;if(dd&&dd.body)docs.push(dd)}catch(e){}}}catch(e){}
  docs.forEach(function(d){
    var vs=d.querySelectorAll('video[data-loop-video]');
    for(var k=0;k<vs.length;k++){var v=vs[k],id=loopIdOf(v);if(id&&!v.paused&&v.readyState>=2&&v.style.opacity!=='0')vid[id]=1}
    var ds=d.querySelectorAll('[data-loop-drawn]');
    for(var m=0;m<ds.length;m++){var x=ds[m].getAttribute('data-loop-drawn');if(x)drw[x]=1}
  });
  var vl=Object.keys(vid).sort().slice(0,8),dl=Object.keys(drw).filter(function(x){return !vid[x]}).sort().slice(0,8);
  return {v:vl,d:dl};
}
var LREP='',LREPAT=0;
function sendLoopReport(){
  var cq=window.leurcastCapture;if(!cq||!cq.status)return;
  var r;try{r=JSON.stringify(loopReport())}catch(e){return}
  var t=Date.now();if(r===LREP&&t-LREPAT<10000)return;LREP=r;LREPAT=t;
  try{cq.status('LCLOOP '+r)}catch(e){}
}
// An imported loop: a picture (GIF, WebP, SVG…) or, when the file is not a picture, a video. The kind comes from the server.
function fileLoop(parent,id,svgSrc,look){
  // A design's changed picture only exists for an SVG; anything else is shown as it is (like the audience screen).
  if(svgSrc)return svgLoop(parent,svgSrc,function(){fileLoop(parent,id,null,look)},look);
  var mi=el('img',FILL,lookBox(parent,look));mi.className='media';
  mi.onerror=function(){var v=el('video',FILL,null);v.muted=true;v.loop=true;v.autoplay=true;v.playsInline=true;v.setAttribute('muted','');v.className='media';v.src=mediaUrl(id);if(mi.parentNode){mi.parentNode.replaceChild(v,mi);var pr=v.play&&v.play();if(pr&&pr.catch)pr.catch(function(){})}};
  mi.src=mediaUrl(id);return mi;
}
// The sign-in part of this page's file links (key= for the stream and OBS, t= for a phone), taken from mediaUrl.
function credQ(){var u=mediaUrl(0),i=u.indexOf('?');return i<0?'':u.slice(i+1).split('&')[0]}
function layersInto(parent,l){var r=el('div',l.root,parent);l.layers.forEach(function(c){el('div',c,r)})}
// Round 160: a thumbnail shows a built-in moving picture as its still (a small JPEG), not the moving SVG: some of those SVGs are
// 2 MB with hundreds of animations and blurs, which phones drew black and which cost every phone the whole file per card.
function stillLoop(parent,mid,look){
  var p=el('img',FILL,lookBox(parent,look));p.className='media';p.alt='';
  p.onerror=function(){p.onerror=null;p.src='/builtin-motion/'+mid+'.svg?'+credQ()};
  p.src='/builtin-motion/thumbs/'+mid+'.jpg?'+credQ();return p;
}
function motionInto(L,mid,d){
  var ml=MOTION[mid],ma=/^a-(\\d+)$/.exec(mid);
  if(ml){layersInto(L,ml);return}
  if(/^svg-[a-z0-9-]+$/.test(mid)){if(THUMB){stillLoop(L,mid,null);return}drawOrPlay(L,mid,undefined,null,function(){return svgLoop(L,'/builtin-motion/'+mid+'.svg?'+credQ())});return}
  if(ma){fileLoop(L,ma[1],null);return}
  // An own design (motion loop editor): the base with its colours and speed, the colour filter, mirror, slow zoom, extra layer.
  if(!d||d.id!==mid||!d.base)return;
  var box=el('div','position:absolute;inset:0;overflow:hidden',L),look={filter:d.filter,mirror:d.mirror,zoomSec:d.zoomSec};
  var b=d.base,dsrc='/motion-design/'+d.id+'.svg?'+credQ()+'&v='+encodeURIComponent(d.v||'');
  if(b.layers)layersInto(lookBox(box,look),b.layers);
  else if(b.svg&&THUMB&&!b.changed)stillLoop(box,b.svg,look);
  else if(b.svg){var dd=function(){return svgLoop(box,b.changed?dsrc:'/builtin-motion/'+b.svg+'.svg?'+credQ(),null,look)};if(d.vs)drawOrPlay(box,d.id,d.vs,look,dd);else dd()}
  else if(b.asset)fileLoop(box,String(b.asset),b.changed?dsrc:null,look);
  if(d.over&&d.over.length){var ov=el('div','position:absolute;inset:0',box);d.over.forEach(function(c){el('div',c,ov)})}
}
function build(frame){
  var L=el('div',null,null);L.className='layer';
  if(!transparent){
    L.style.background=frame.background;
    if(frame.media&&frame.media.kind==='motion'){
      // Round 124: one function draws every kind of loop (layered, built-in moving pictures, imported files and own designs).
      motionInto(L,String(frame.media.motion||''),frame.media.design||null);
      if(frame.media.dim>0)el('div','background:'+ED.dimCss(frame.media),L).className='dim';
    } else if(frame.media){
      var m=frame.media, fit=m.fit==='contain'?'contain':'cover', node;
      if(m.kind==='video'&&THUMB){node=el('img','object-fit:'+fit,L);node.src=thumbUrl(m.assetId)}
      else if(m.kind==='video'){node=el('video','object-fit:'+fit,L);node.src=mediaUrl(m.assetId);node.muted=true;node.loop=true;node.autoplay=true;node.playsInline=true;node.setAttribute('muted','')}
      else{node=el('img','object-fit:'+fit,L);node.src=mediaUrl(m.assetId)}
      node.className='media';put(node,ED.bgCss(m,H()/1080));
      if(m.kind==='video'&&THUMB&&typeof deskVideo==='function')deskVideo(node,m.assetId);
      if(m.dim>0)el('div','background:'+ED.dimCss(m),L).className='dim';
    }
  }
  var f=frame.format;
  if(frame.elements){
    L.els=frame.elements.map(function(e){return drawElement(L,frame,e)});L.build=buildOf(frame);
  } else if(frame.text){
    var ta=layoutA&&layoutA.textArea, px=Math.round(W()*f.margin/100), py=Math.round(H()*f.margin/100);
    var T=ta?el('div','left:'+ta.x+'%;top:'+ta.y+'%;width:'+ta.w+'%;height:'+ta.h+'%;right:auto;bottom:auto;overflow:hidden;align-items:'+va(f)+';justify-content:center;padding:'+Math.round(H()*0.012)+'px',L)
            :el('div','align-items:'+va(f)+';justify-content:center;padding:'+py+'px '+px+'px',L);T.className='text';
    var wrap=el('div','width:100%',T);
    var tt=el('div',fmtStyle(f),wrap);tt.className='t';words(tt,frame.text,f,false);
    if(frame.alt){var al=altStyle||{scale:70,color:'#ffe08a',italic:true};var ta=el('div',fmtStyle(f)+';font-size:'+textPx(f.fontScale/100*al.scale/100)+'px;color:'+al.color+';font-style:'+(al.italic?'italic':'normal')+';font-weight:400;margin-top:.4em',wrap);ta.className='t';ta.textContent=frame.alt}
  }
  if(frame.footer&&!transparent){
    var ca=layoutA&&layoutA.creditArea;
    var fo=el('div',(ca?'position:absolute;left:'+ca.x+'%;top:'+ca.y+'%;width:'+ca.w+'%;height:'+ca.h+'%;display:flex;align-items:center;justify-content:center;':'position:absolute;left:4%;right:4%;bottom:2%;')+'text-align:center;opacity:.85;color:'+f.color+';font-family:"'+String(f.fontFamily).replace(/"/g,'')+'","Segoe UI",system-ui,sans-serif;font-size:'+Math.max(10,Math.round(H()/48*(creditScale||100)/100))+'px;text-shadow:0 1px 4px rgba(0,0,0,.75);white-space:nowrap;overflow:hidden;text-overflow:ellipsis',L);
    fo.textContent=frame.footer;
  }
  return L;
}
function hex(c){var m=/^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c||'');return m?parseInt(m[1],16)+','+parseInt(m[2],16)+','+parseInt(m[3],16):'0,0,0'}
`

/**
 * Round 128: keeps the stream's sound with its video. The user's YouTube copy shows that after a short stall of the PC, the video's
 * sound reached the stream about half a second later than its picture, for the rest of the stream: the page's sound processing
 * (the AudioContext) had stopped for longer than the video itself, and the video's sound waiting for it was then played late
 * instead of being dropped. Every 250 ms the page compares how far each playing video (and music track) moved with how far the
 * sound processing moved. In normal play both move together (the video's sound is what drives it); a video that waits for data
 * pauses its own clock, which keeps them together too. Only when the sound processing has fallen behind the video by more than
 * 80 ms for a whole second is the video re-seated where it is: a seek to its own position makes Chromium restart its sound
 * exactly with its picture. A slow drift between the two clocks is followed (over about a minute) and never acted on.
 * swStep(state, wallSeconds, soundSeconds, videoSeconds) returns the milliseconds to correct, or 0.
 */
/**
 * Round 158: slide thumbnails drawn by the same code as the browser output, at 640 × 360 and scaled to the card (written for the
 * phone remote in round 41, shared with the technician desk). tokVar: the page's variable that holds its sign-in token.
 * Motion loops stand still except on the live card, so a page of thumbnails costs no more than pictures.
 */
export const THUMB_CSS = `.th>.tc{position:absolute;left:0;top:0;width:640px;height:360px;transform-origin:0 0;pointer-events:none}
.th>.tc *{animation-play-state:paused !important}.sl.cur .th>.tc *{animation-play-state:running !important}
.tc .layer{position:absolute;inset:0;overflow:hidden}.tc .layer>.media{position:absolute;inset:0;width:100%;height:100%}.tc .dim{position:absolute;inset:0}.tc .text{position:absolute;inset:0;display:flex;box-sizing:border-box}.tc .box{position:absolute;display:flex;justify-content:center}.tc .t{white-space:pre-wrap;overflow-wrap:anywhere;width:100%}`
export const thumbJs = (tokVar: string): string => `var THUMB_W=640,THUMB_H=360,DEF_FMT=${JSON.stringify(DEFAULT_FORMAT)};
var drawThumb=(function(){
  var MOTION=${MOTION_JSON};var parseRich=${parseRich.toString()};
  var transparent=false,layoutA=null,altStyle=null,creditScale=100,THUMB=true;
  function H(){return THUMB_H}function W(){return THUMB_W}
  function mediaUrl(id){return '/media/'+id+'?t='+encodeURIComponent(${tokVar})}function thumbUrl(id){return mediaUrl(id)+'&thumb=1'}
  ${SLIDE_JS}
  return function(look){return build({background:look.background||'#000000',media:look.media||null,format:look.format||DEF_FMT,text:look.text||'',elements:look.elements||null,alt:look.alt||''})};
})();`

/** Round 158: double-tap full screen, written for the phone remote in round 43 and shared with the technician desk. */
export const FULLSCREEN_JS = `// ---- Double-tap anywhere that is not a button: the whole page fills the screen; double-tap again to leave (round 43; shared with the
// technician desk in round 158). The page defines $, mk, FS_TAP (what a double-tap ignores), fsSay(text) and fsAllowed().
// Android and iPad browsers allow this from a page. An iPhone does not: there the remote opens full screen from its Home Screen icon.
var lastTap=0, lastTapX=0, lastTapY=0, lastTouchToggle=0;
var TAPPABLE=FS_TAP;
function isFull(){return !!(document.fullscreenElement||document.webkitFullscreenElement)}
function canFull(){var d=document.documentElement;return !!(d.requestFullscreen||d.webkitRequestFullscreen)&&document.fullscreenEnabled!==false}
function standalone(){return (window.matchMedia&&matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches)||navigator.standalone===true}
function fullHint(text){var h=$('fullhint');if(!h){h=mk('div','',undefined,document.body);h.id='fullhint'}h.textContent=text;h.classList.remove('gone');clearTimeout(fullHint.t);fullHint.t=setTimeout(function(){h.classList.add('gone')},1800)}
function toggleFull(){
  if(standalone()&&!canFull())return;
  if(!canFull()){fsSay('This phone cannot fill the screen from a web page. In Safari tap Share, then Add to Home Screen, and open LeurCast from that icon: it opens full screen.');return}
  var d=document.documentElement;
  if(isFull()){var x=(document.exitFullscreen||document.webkitExitFullscreen).call(document);if(x&&x.catch)x.catch(function(){});return}
  var p=(d.requestFullscreen||d.webkitRequestFullscreen).call(d,{navigationUI:'hide'});
  if(p&&p.then)p.then(function(){fullHint('Full screen · double-tap to leave')},function(){fsSay('The browser did not allow full screen just now. Try again.')});
}
window.cdToggleFull=toggleFull;
document.addEventListener('touchend',function(e){
  if(!fsAllowed())return;
  if(e.touches&&e.touches.length)return;
  var t=e.changedTouches&&e.changedTouches[0];if(!t)return;
  if(e.target.closest&&e.target.closest(TAPPABLE)){lastTap=0;return}
  var now=Date.now();
  if(now-lastTap<350&&Math.abs(t.clientX-lastTapX)<40&&Math.abs(t.clientY-lastTapY)<40){e.preventDefault();lastTap=0;lastTouchToggle=now;toggleFull()}
  else{lastTap=now;lastTapX=t.clientX;lastTapY=t.clientY}
},{passive:false});
document.addEventListener('dblclick',function(e){if(!fsAllowed())return;if(Date.now()-lastTouchToggle<800)return;if(e.target.closest&&e.target.closest(TAPPABLE))return;toggleFull()});
['fullscreenchange','webkitfullscreenchange'].forEach(function(ev){document.addEventListener(ev,function(){document.body.classList.toggle('isfull',isFull());if(!isFull())fullHint('Full screen off')})});
`

export const SOUND_WATCH_JS = `function swStep(s,w,c,m){
  if(s.w==null||w<s.w){s.w=w;s.c=c;s.m=m;s.lag=0;s.base=0;s.hi=0;s.cool=0;return 0}
  var dw=w-s.w,dc=c-s.c,dm=m-s.m;s.w=w;s.c=c;s.m=m;
  if(w<s.cool)return 0;
  if(Math.abs(dm-dw)>1.5&&Math.abs(dm-dc)>1.5){s.hi=0;return 0}
  s.lag=Math.max(0,s.lag+dm-dc);
  s.base+=(s.lag-s.base)*0.004;
  if(s.lag-s.base>0.08){if(++s.hi>=4){var ms=Math.round((s.lag-s.base)*1000);s.lag=0;s.base=0;s.hi=0;s.cool=w+5;return ms}}
  else s.hi=0;
  return 0
}`

const OUTPUT_JS = `
(function(){
var MOTION=${MOTION_JSON};
var parseRich=${parseRich.toString()};
var startChromaKey=${startChromaKey.toString()};
var q=new URLSearchParams(location.search), key=q.get('key')||'', tok=q.get('t')||'';
// A phone's live screen signs in with the phone's own token (t=) instead of the browser-source key, and never opens a camera.
// Round 85: it also never streams a video file from this computer. Over Wi-Fi the phone pulled whole videos through LeurCast and
// kept seeking to stay in step, and that work came out of the same process that feeds the audience screen its video, so the room's
// video stuttered whenever a phone was connected. A phone shows each video's poster picture instead (its remote has the play bar).
var cred=tok?'t='+encodeURIComponent(tok):'key='+encodeURIComponent(key), phone=!!tok, THUMB=phone;
// Round 208: the technician desk's monitor (desk=1) is a phone's live screen that also moves: a video plays in its small copy, and a
// web page shows the audience screen's own picture of it, so a page turned there (Canva, Slides) turns here too.
var DESK=phone&&q.get('desk')==='1';
var mode=q.get('mode')==='lyrics'?'lyrics':'frame';
var transparent=q.get('bg')==='transparent'||mode==='lyrics';
var plate=q.get('plate')==='1', pos=q.get('pos')||'bottom', size=Number(q.get('size'))||100;
// Round 138: view=audience is the audience screen as the room sees it: the slides, videos, messages and props, without the
// stream's camera layout (which the full output shows, because it is the stream's picture).
var AUDIENCE=q.get('view')==='audience';
if(transparent)document.documentElement.className=document.body.className='transparent'; // round 179: both, or the black of the outer one shows in OBS
var fgEl=document.getElementById('fg'), fgVid=null, fgId=null, fgSeek=0, fgSeekAt=0;
// Round 130: in LeurCast's own stream window the video's SOUND comes from a separate audio-only player of the same file (fgAud),
// and the picture (fgVid, muted) follows it. Before, one video player gave both: whenever this busy PC could not decode the
// picture fast enough, Chromium paused that player (picture AND sound) until it had caught up, many times a second. The stream
// then had 0.2-0.3 s silences about every second, the video ran at about two thirds of its speed, and every 10 s it jumped
// ahead by 1.5-3.5 s to catch up with the room (measured on the user's recording, and reproduced here by loading the processor).
// Sound alone is cheap to decode and never waits for the picture, so it stays whole; the picture keeps up by playing a little
// faster or slower (it is muted, so no sound is stretched), and only jumps if it is more than 0.75 s away (at most every 3 s).
var fgAud=null, fgAudNode=null, fgVSeekAt=0, fgFollowT=null, fgWaits=0, fgWaitLog=0;
// Round 131: lip sync, measured. The picture is held fgHold seconds behind the sound player, because the sound needs that much
// longer than the picture to reach the stream. LeurCast measures it by matching the stream's sound against the video file (see
// shared/avSync.ts) and tells this page (__lcHoldBack); the page reports which moment its picture shows (LCSYNC, every 2 s).
var fgHold=0, fgK=0, fgRepAt=0, fgShown=null;
// Round 132: in the stream's own drawing process (vsnd=1) the page plays no video sound at all. LeurCast decodes the video's sound
// from the file and puts it on the stream's timeline by its video clock (shared/videoClock.ts); this page's muted picture follows
// the same clock (__lcVideoClock: the video moment p at the time w, moving on or not). On the user's Windows PC the sound through
// this page's player reached the stream 1.7-3 s after its picture, by an amount that kept changing.
var VSND=q.get('vsnd')==='1', fgClock=null;
window.__lcVideoClock=function(c){fgClock=c&&typeof c==='object'?c:null};
function fgClockPos(c,t){var x=c.on?c.p+(t-c.w)/1000:c.p,d=c.dur>0?c.dur:(fgVid&&isFinite(fgVid.duration)?fgVid.duration:0);if(d>0){if(c.loop)x=((x%d)+d)%d;else x=Math.min(x,d)}return Math.max(0,x)}
function fgClockNow(){return VSND&&fgClock&&fgClock.id===fgId?fgClockPos(fgClock,Date.now()):null}
// The picture keeps to the clock (or, until LeurCast has sent one, to the room's video): a little faster or slower for small
// differences (it is muted, nothing is heard), one jump for more than 0.75 s (at most every 3 s).
function fgFollowClock(){
  var v=fgVid;if(!v||v.readyState<1||v.seeking)return;
  var c=fgClock&&fgClock.id===fgId?fgClock:null,t=Date.now(),tg;
  if(c){tg=fgClockPos(c,t);if(!c.on){if(v.playbackRate!==1)v.playbackRate=1;if(!v.paused)v.pause();if(Math.abs(v.currentTime-tg)>0.1){try{v.currentTime=tg}catch(e){}}return}}
  else if(fgLast&&fgLast.playing)tg=fgWant(fgLast);else return;
  var dur=v.duration,d=v.currentTime-tg;
  if(v.loop&&isFinite(dur)&&dur>0){if(d>dur/2)d-=dur;else if(d<-dur/2)d+=dur}
  if(Math.abs(d)>0.75){v.playbackRate=1;if(t-fgVSeekAt>3000){fgVSeekAt=t;fgK++;try{v.currentTime=tg+(d<0?0.15:0)}catch(e){}}}
  else{var r=Math.abs(d)<0.03?1:Math.max(0.85,Math.min(1.25,1-d*1.5));if(Math.abs(v.playbackRate-r)>0.004)v.playbackRate=r}
  if(v.paused){var p=v.play();if(p&&p.catch)p.catch(function(){})}
  else if(c&&v.readyState>=3&&t-fgRepAt>=2000&&fgShown&&fgShown.k===fgK&&t-fgShown.w<500){fgRepAt=t;try{var cq=window.leurcastCapture;cq&&cq.status&&cq.status('LCSYNC '+JSON.stringify({w:Math.round(fgShown.w),p:fgShown.p,id:fgId,k:fgK,e:fgShown.e}))}catch(e){}}
  if(fgWaits>=3&&t-fgWaitLog>30000){fgWaitLog=t;try{var cp=window.leurcastCapture;cp&&cp.status&&cp.status('Stream: this computer could not decode the video picture fast enough ('+fgWaits+' short waits); the sound of the video went on and the picture caught up')}catch(e){}fgWaits=0}
}
// Which picture of the video was really put on screen, and when (requestVideoFrameCallback): currentTime runs about 0.1 s ahead
// of the frame actually drawn, which made the measured lip sync 0.1 s off (measured here).
// Round 132: Date.now() less how long ago the frame was due, not performance.timeOrigin + that time: the two clocks can differ by
// seconds on Windows, and LeurCast compares these times with its own Date.now().
function fgWatchFrames(v){if(!v.requestVideoFrameCallback)return;var cb=function(now,md){if(fgVid!==v)return;var pn=performance.now();fgShown={w:Date.now()-(pn-(md.expectedDisplayTime||now)),p:md.mediaTime,k:fgK,e:Math.round((md.expectedDisplayTime||now)-pn)};v.requestVideoFrameCallback(cb)};v.requestVideoFrameCallback(cb)}
window.__lcHoldBack=function(x){x=Number(x);if(isFinite(x)&&x>=0&&x<=2.5)fgHold=x};
function fgStopAud(){if(fgAudNode){try{fgAudNode.disconnect()}catch(e){}fgAudNode=null}if(fgAud){try{fgAud.pause();fgAud.removeAttribute('src');fgAud.load()}catch(e){}fgAud=null}}
function fgFollow(){
  var a=fgAud,v=fgVid;if(!a||!v)return;
  if(a.paused||a.seeking||v.seeking||a.readyState<2||v.readyState<1){if(v.playbackRate!==1)v.playbackRate=1;return}
  // The tapped sound is the sound worked on now, which is ahead of what this page would play to speakers by the output buffer
  // (about 0.1 s, see latencyHint); the picture is lined up with the sound as it is taken, not as it would be heard.
  var dur=a.duration,tg=a.currentTime-fgHold;
  if(tg<0){
    if(a.loop&&isFinite(dur)&&dur>0)tg+=dur;
    else{if(!v.paused)v.pause();if(v.currentTime>0.05){try{v.currentTime=0}catch(e){}}return} // the first picture waits for its sound
  }
  var d=v.currentTime-tg;
  if(a.loop&&isFinite(dur)&&dur>0){if(d>dur/2)d-=dur;else if(d<-dur/2)d+=dur}
  var t=Date.now();
  if(Math.abs(d)>0.75){v.playbackRate=1;if(t-fgVSeekAt>3000){fgVSeekAt=t;fgK++;try{v.currentTime=tg+(d<0?0.15:0)}catch(e){}}return}
  var r=Math.abs(d)<0.03?1:Math.max(0.85,Math.min(1.25,1-d*1.5));
  if(Math.abs(v.playbackRate-r)>0.004)v.playbackRate=r;
  if(v.paused){var p=v.play();if(p&&p.catch)p.catch(function(){})}
  else if(v.playbackRate===1&&v.readyState>=3&&t-fgRepAt>=2000&&fgShown&&fgShown.k===fgK&&t-fgShown.w<500){fgRepAt=t;try{var cq=window.leurcastCapture;cq&&cq.status&&cq.status('LCSYNC '+JSON.stringify({w:Math.round(fgShown.w),p:fgShown.p,id:fgId,k:fgK,e:fgShown.e}))}catch(e){}}
  if(fgWaits>=3&&t-fgWaitLog>30000){fgWaitLog=t;try{var cp=window.leurcastCapture;cp&&cp.status&&cp.status('Stream: this computer could not decode the video picture fast enough ('+fgWaits+' short waits); its sound went on without gaps and the picture caught up')}catch(e){}fgWaits=0}
}
var fgLast=null;
// Round 131: how far the stream's copy of a video may drift from the room's before it jumps to it. It was 1.5 s: on the user's
// busy PC the audience screen's video fell 1.7 s behind in two minutes, and the stream (whose own sound kept perfect time) jumped
// back 1.7 s to meet it, mid-song: a 0.9 s silence and the same two seconds again. Pausing, seeking and starting a video still
// line the stream up at once (seekToken, play, pause); only drift is let go up to this much.
var FG_GAP=5;
// Where the room's video is now: its last report plus the time since (while it plays).
function fgWant(m){if(!m)return 0;var age=m.at?Date.now()-m.at:0;return m.positionMs/1000+(m.playing&&age>0&&age<5000?age/1000:0)}
var slidesEl=document.getElementById('slides'), camEl=document.getElementById('cam'), camVid=null, camStream=null, camKey='', camState='off', camTimer=null, lastO=null, areaSig='', camCanvas=null, camKeyStop=null, camChroma=null;
var stage=document.getElementById('stage'), blackEl=document.getElementById('black'), msgs=document.getElementById('msgs'), propsEl=document.getElementById('props'), cap=document.getElementById('cap'), capLine=cap.querySelector('.line');
var prevTextAnim=null, creditScale=100, altStyle=null, layoutA=null, lastSig='', layer=null, H=function(){return slidesEl.clientHeight||window.innerHeight}, W=function(){return slidesEl.clientWidth||window.innerWidth}, SH=function(){return window.innerHeight};
// Round 175: a file replaced while this page is open gets another address: the browser keeps a video by its address for minutes.
var mrev={};function mediaUrl(id){return '/media/'+id+'?'+cred+(mrev[id]?'&r='+mrev[id]:'')}
function noteReplaced(r){if(!r)return;if(fgNextId!==null&&(r[fgNextId]||0)!==(mrev[fgNextId]||0))fgPreload(null);mrev=r}
function thumbUrl(id){return '/media/'+id+'?'+cred+'&thumb=1'}
// Round 97: in LeurCast's own stream window (it has the leurcastCapture bridge) a web page on the slide is shown for real, in a
// sandboxed frame; LeurCast lets the sites that forbid framing into it there. Round 98: that copy followed LeurCast's controls but
// not everything done on the audience screen (it stayed on Canva's first slide), so the stream, OBS and vMix now show a live
// picture of the page on the audience screen itself (/api/output/webmirror, a moving JPEG). Only when no audience screen shows the
// page does the stream window fall back to its own copy, and a browser source in OBS or vMix to the calm card. A phone's live
// screen keeps the card. The pictures and frames sit in their own layer and are kept between redraws.
var embedUrl=${embedUrl.toString()};
var webWant=null, webRoot=null, webNodes={}, mirrorSeq=0;
function liveWeb(e){
  if((THUMB&&!DESK)||!webWant)return false;
  try{if(new URL(e.text).protocol!=='https:')return false}catch(x){return false}
  webWant.push({url:embedUrl(e.text),x:e.x,y:e.y,w:e.w,h:e.h,e:e});return true;
}
// What shows when the audience screen's picture is not there: the stream window's own copy, or the card.
function webFallback(n){
  if(n.fb)return;
  if(window.leurcastCapture){var f=document.createElement('iframe');f.setAttribute('data-shepherd-web','');f.setAttribute('sandbox','allow-scripts allow-same-origin allow-forms allow-presentation');f.setAttribute('referrerpolicy','strict-origin-when-cross-origin');f.setAttribute('allow','autoplay; fullscreen; encrypted-media');f.setAttribute('scrolling','no');f.title='Web page';f.style.cssText='position:absolute;inset:0;width:100%;height:100%;border:0;background:#fff';f.src=n.url;n.fb=f;n.appendChild(f)}
  else{var c=document.createElement('div');c.className='box';c.style.cssText='position:absolute;inset:0';placeholder(c,n.e);n.fb=c;n.appendChild(c)}
}
// The audience screen's picture of the page. The first try comes as the slide changes there too, so a miss is tried again soon;
// after that the fallback shows and the picture is tried every few seconds. A tiny picture means the audience page has gone.
function webMirror(n){
  if(!n.isConnected)return;
  var im=document.createElement('img');im.alt='';im.style.cssText='position:absolute;inset:0;width:100%;height:100%;object-fit:fill;opacity:0';
  im.onload=function(){if(!n.isConnected)return;n.tries=0;im.style.opacity='1';if(n.fb){n.fb.remove();n.fb=null}
    clearInterval(n.watch);n.watch=setInterval(function(){if(!n.isConnected){clearInterval(n.watch);return}
      if(im.naturalWidth>0&&im.naturalWidth<=4){clearInterval(n.watch);im.remove();n.im=null;webFallback(n);n.retry=setTimeout(function(){webMirror(n)},1500)}},500)};
  im.onerror=function(){im.remove();if(n.im===im)n.im=null;if(!n.isConnected)return;n.tries=(n.tries||0)+1;if(n.tries>=2)webFallback(n);n.retry=setTimeout(function(){webMirror(n)},n.tries<2?700:3000)};
  if(n.im)n.im.remove();n.im=im;n.appendChild(im);
  im.src='/api/output/webmirror?'+cred+'&n='+(++mirrorSeq);
}
// Round 208: the desk asks for one picture at a time and gets it when there is a newer one: this works in every tablet's browser (moving
// JPEGs do not), and a still page sends nothing. Its card stands until the first picture, and again when no audience screen is open.
function webPoll(n,seen){
  if(!n.isConnected)return;
  var again=function(ms,x){n.retry=setTimeout(function(){webPoll(n,x)},ms)};
  if(document.hidden)return again(1000,seen);
  var a=window.AbortController?new AbortController():null;n.stop=a;var t=setTimeout(function(){if(a)a.abort()},20000);
  fetch('/api/stage/web.jpg?'+cred+'&n='+seen,{cache:'no-store',signal:a?a.signal:undefined}).then(function(r){
    clearTimeout(t);
    if(r.status===204)return again(150,seen);
    if(r.status!==200){if(n.im){n.im.remove();n.im=null}webFallback(n);return again(3000,'')}
    var no=r.headers.get('X-Picture')||'';
    return r.blob().then(function(b){var f=new FileReader();f.onload=function(){
      if(!n.isConnected)return;
      if(!n.im){n.im=document.createElement('img');n.im.alt='';n.im.style.cssText='position:absolute;inset:0;width:100%;height:100%;object-fit:fill';n.appendChild(n.im)}
      n.im.onload=function(){if(n.fb){n.fb.remove();n.fb=null}};n.im.src=f.result;
      try{if(window.parent!==window&&window.parent.lcWebPic)window.parent.lcWebPic(n.e.text,f.result)}catch(x){}
      again(120,no);
    };f.onerror=function(){again(1000,seen)};f.readAsDataURL(b)});
  }).catch(function(){clearTimeout(t);if(n.isConnected)again(2000,seen)});
}
// Round 208: the desk's monitor plays a video's small copy over its poster. The poster stays when there is no copy (yet) or the tablet
// does not play it (its low-power mode). The live video (at) follows the room's; one that slips more than 1.5 s jumps, at most every 6 s.
var deskVids=[];
function deskVideo(im,id){
  if(!DESK)return null;
  var d={im:im,id:id,v:null,m:null,got:0,sought:0,next:0};deskVids.push(d);deskStep(d);return d;
}
function deskFree(d){if(!d.v)return;var v=d.v;d.v=null;v.onerror=null;v.pause();v.removeAttribute('src');v.load();v.remove()}
function deskStep(d){
  if(document.hidden||W()<2){deskFree(d);return}
  if(!d.v){
    if(!d.im.parentNode||Date.now()<d.next)return;
    var v=d.v=document.createElement('video');v.muted=true;v.playsInline=true;v.setAttribute('muted','');v.setAttribute('playsinline','');v.style.visibility='hidden';
    v.onplaying=v.onseeked=function(){if(d.v!==v||v.readyState<2)return;v.className=d.im.className;v.style.cssText=d.im.style.cssText};
    v.onerror=function(){deskFree(d);d.next=Date.now()+20000};
    v.src='/media/'+d.id+'?'+cred+'&small=1'+(mrev[d.id]?'&r='+mrev[d.id]:'');
    d.im.parentNode.insertBefore(v,d.im.nextSibling);
  }
  var x=d.v,m=d.m;x.loop=m?!!m.loop:true;
  if(m&&x.readyState>0){
    // The time since the report came is counted on this device's own clock: a tablet's clock is often seconds away from the computer's.
    var want=(m.positionMs+(m.playing?Date.now()-d.got:0))/1000,dur=x.duration;
    if(isFinite(dur)&&dur>0)want=m.loop?want%dur:Math.min(want,Math.max(0,dur-0.1));
    if(Math.abs(x.currentTime-want)>(m.playing?1.5:0.15)&&Date.now()-d.sought>(m.playing?6000:700)){d.sought=Date.now();try{x.currentTime=want}catch(e){}}
  }
  if(m&&!m.playing){if(!x.paused)x.pause()}
  else if(x.paused&&!x.ended){var p=x.play();if(p&&p.catch)p.catch(function(){})}
}
if(DESK)setInterval(function(){deskVids=deskVids.filter(function(d){if(d.im.isConnected){deskStep(d);return true}deskFree(d);return false})},1000);
function syncWeb(list){
  if(!webRoot){webRoot=document.createElement('div');webRoot.id='wroot';webRoot.style.cssText='position:absolute;inset:0;z-index:1;pointer-events:none';slidesEl.appendChild(webRoot)}
  var keep={};
  list.forEach(function(w,i){
    var id=i+'|'+w.url,n=webNodes[id];keep[id]=1;
    if(!n){n=document.createElement('div');n.style.cssText='position:absolute;overflow:hidden';n.url=w.url;n.e=w.e;webRoot.appendChild(n);webNodes[id]=n;
      // Only the first page on a slide can be pictured (the audience screen's first one); any other shows the fallback.
      if(i===0&&DESK){webFallback(n);webPoll(n,'')}else if(i===0)webMirror(n);else webFallback(n)}
    n.style.left=w.x+'%';n.style.top=w.y+'%';n.style.width=w.w+'%';n.style.height=w.h+'%';
  });
  Object.keys(webNodes).forEach(function(id){if(!keep[id]){var n=webNodes[id];clearTimeout(n.retry);clearInterval(n.watch);if(n.stop)n.stop.abort();if(n.im)n.im.src='';n.remove();delete webNodes[id]}});
}
${SLIDE_JS}
// Round 165: which motion loops have their seamless video (asked at the start and once a minute; nothing for a phone).
loadLoopVideos();setInterval(loadLoopVideos,60000);if(!THUMB&&window.leurcastCapture)setInterval(sendLoopReport,2000);
// Round 149: the next video of a scene, loaded (not played) while the current step runs, so the change from one video to the next
// shows the new video's first picture at once instead of waiting for the file to open and the decoder to start.
var fgNext=null,fgNextId=null;
function fgPreload(id){
  if(id===fgNextId)return;
  if(fgNext){try{fgNext.removeAttribute('src');fgNext.load()}catch(e){}fgNext=null}
  fgNextId=null;
  if(id===null||id===undefined||phone||transparent||id===fgId)return;
  var v=document.createElement('video');v.muted=true;v.playsInline=true;v.preload='auto';v.src=mediaUrl(id);
  fgNext=v;fgNextId=id;
}
// Round 172: a video leaving the program is stopped and let go only after the transition: under the copy it is not seen, and stopping
// a player takes up to 0.1 s, which held the whole picture still just as the transition began.
function fgRelease(v){
  if(!v)return;
  var end=function(){try{v.pause();v.removeAttribute('src');v.load()}catch(e){}};
  if(ptEl)setTimeout(end,ptFadeMs+250);else end();
}
var fgDesk=null;
function syncMedia(m){
  // The full-screen video the operator plays from the media bar. Muted: browser sources carry no sound.
  if(transparent||!m){
    if(fgVid){fgRelease(fgVid);fgVid=null}
    fgStopAud();
    if(fgId!==null){fgEl.textContent='';fgId=null;fgDesk=null}
    return;
  }
  if(phone){
    // Round 85: a phone's live screen shows the video's poster, not the video (see THUMB above).
    if(fgId!==m.assetId){fgEl.textContent='';var pi=el('img','position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#000',fgEl);pi.alt='';pi.onerror=function(){pi.style.visibility='hidden'};pi.src=thumbUrl(m.assetId);fgId=m.assetId;fgDesk=deskVideo(pi,m.assetId)}
    if(fgDesk){if(!fgDesk.m||fgDesk.m.seekToken!==m.seekToken||fgDesk.m.playing!==m.playing)fgDesk.sought=0;fgDesk.m=m;fgDesk.got=Date.now();deskStep(fgDesk)}
    return;
  }
  fgLast=m;
  if(!fgVid||fgId!==m.assetId){
    fgRelease(fgVid);fgEl.textContent='';fgStopAud();
    // Round 149: a scene's next video was loaded in advance (fgPreload): it is used as it is, with its first picture ready.
    if(fgNext&&fgNextId===m.assetId){fgVid=fgNext;fgNext=null;fgNextId=null;fgVid.style.cssText='position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#000';fgEl.appendChild(fgVid)}
    else{fgVid=el('video','position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#000',fgEl);fgVid.src=mediaUrl(m.assetId)}
    fgVid.muted=true;fgVid.playsInline=true;fgId=m.assetId;fgSeek=m.seekToken;fgK++;
    if(VSND){fgVid.addEventListener('waiting',function(){fgWaits++});fgWatchFrames(fgVid);if(!fgFollowT)fgFollowT=setInterval(fgFollowClock,200)}
    else if(window.leurcastCapture&&soundOn()){
      fgAud=document.createElement('audio');fgAud.preload='auto';fgAud.src=mediaUrl(m.assetId);fgAudNode=tapSound(fgAud);
      if(!fgAudNode){fgStopAud()}
      else{fgVid.addEventListener('waiting',function(){fgWaits++});fgWatchFrames(fgVid);if(!fgFollowT)fgFollowT=setInterval(fgFollow,200)}
    }
    // Round 123: start where the room's video is NOW (its report plus the time since), not where it was when loading began: the
    // stream's copy used to start a few hundred ms behind and then had to be sped up to catch up (see below).
    var v=fgVid,a=fgAud,lead=a||v;
    var atStart=function(){var cp=fgClockNow();try{v.currentTime=cp!==null?cp:Math.max(0,fgWant(fgLast)-(fgAud?fgHold:0))}catch(e){}};
    if(v.readyState>=1)atStart();else v.addEventListener('loadedmetadata',atStart,{once:true});
    if(a)a.addEventListener('loadedmetadata',function(){try{a.currentTime=fgWant(fgLast)}catch(e){}},{once:true});
    if(window.leurcastCapture&&!VSND)lead.addEventListener('playing',function(){setTimeout(function(){
      // One quiet correction right after the start (a seek in the first second and a half is not heard as a jump in the song).
      if((fgAud||fgVid)===lead&&fgLast&&fgLast.playing&&!lead.paused&&Math.abs(lead.currentTime-fgWant(fgLast))>0.12){try{lead.currentTime=fgWant(fgLast)}catch(e){}}
    },700)},{once:true});
  } else if(m.seekToken!==fgSeek&&VSND){fgSeek=m.seekToken;fgK++;var cs=fgClockNow();fgVid.currentTime=cs!==null?cs:m.positionMs/1000
  } else if(m.seekToken!==fgSeek){fgSeek=m.seekToken;fgK++;fgVid.currentTime=Math.max(0,m.positionMs/1000-(fgAud?fgHold:0));if(fgAud)fgAud.currentTime=m.positionMs/1000}
  fgVid.loop=m.loop;if(fgAud)fgAud.loop=m.loop;
  if(VSND){
    // The picture follows LeurCast's clock (fgFollowClock); here only started or stopped with the room.
    if(m.playing){var pv=fgVid.play();if(pv&&pv.catch)pv.catch(function(){})}else fgVid.pause();
  } else if(m.playing){
    // Follow the room's video gently, as a video mixer does: a small difference is evened out by playing a touch faster or
    // slower; only a big one (over 4 s) jumps, and at most every 10 s, so a slower computer never gets stuck seeking.
    var lead2=fgAud||fgVid;
    if(lead2.readyState>0){
      var want=fgWant(m), d=lead2.currentTime-want, t=Date.now();
      if(window.leurcastCapture){
        // Round 123: the stream's own copy carries the sound, so it always plays at exactly normal speed. Playing it 4% faster or
        // slower to follow the room made Chromium time-stretch the sound (to keep its pitch), which cuts and splices the waveform
        // many times a second: heard on music as a crinkling, crumpled-paper noise (measured: 106 glitches a minute on a pure tone,
        // 0 with this). Only a real gap to the room (over FG_GAP: 5 s since round 131, 1.5 s before) is closed, with one jump, at most every 10 s. Round 130: the
        // sound player is the one that follows the room; the picture follows the sound (fgFollow).
        if(lead2.playbackRate!==1)lead2.playbackRate=1;
        if(Math.abs(d)>FG_GAP&&t-fgSeekAt>10000){fgSeekAt=t;fgK++;lead2.currentTime=want;if(fgAud){fgVSeekAt=t;fgVid.currentTime=Math.max(0,want-fgHold)}}
      } else {
        // A browser source in OBS or vMix (no sound): the picture follows gently by playing a touch faster or slower.
        if(Math.abs(d)>4&&t-fgSeekAt>10000){fgSeekAt=t;fgVid.currentTime=want;fgVid.playbackRate=1}
        else fgVid.playbackRate=Math.abs(d)>0.25?(d>0?0.96:1.04):1;
      }
    }
    var p=fgVid.play();if(p&&p.catch)p.catch(function(){});
    if(fgAud){var pa=fgAud.play();if(pa&&pa.catch)pa.catch(function(){})}
  } else {fgVid.pause();if(fgAud)fgAud.pause()}
}
// Inside LeurCast's own stream window only (it has the leurcastCapture bridge): the video's sound goes to the stream. Browser
// sources in OBS or vMix do not have the bridge, so their video stays muted as before.
var actx=null,amix=null,aproc=null,vgain=null,mgain=null,cgain=null,soundLv={video:1,music:0,camera:0};
function soundOn(){
  var cap=window.leurcastCapture;if(!cap||!cap.audio)return false;
  if(!actx){
      // Round 130: a 0.1 s output buffer (latencyHint) instead of the default ~10 ms. The page's whole sound (and with it the clock
      // its videos play by) is made in small pieces on an audio thread that must be served on time; with 10 ms pieces a busy computer
      // missed many of those turns, and each missed turn was simply lost: the page's sound clock then ran at 0.74-0.87 of real time
      // (measured here under load), the video played at about two thirds of its speed, the stream's sound had a 0.2-0.3 s silence
      // about every second and the picture jumped ahead every 10 s: exactly the user's recording. With 0.1 s pieces the same load
      // left the clock at 0.97-1.02 and no silences. Nothing is heard from this page (its output is silent), so the longer buffer
      // costs nothing; the sound is taken before it (the worklet) and lip sync was measured unchanged.
      actx=new AudioContext({sampleRate:48000,latencyHint:0.1});amix=actx.createGain();
      // Round 55: the stream mixer. Video sound and background music each pass their own level on the way in.
      vgain=actx.createGain();mgain=actx.createGain();vgain.gain.value=soundLv.video;mgain.gain.value=soundLv.music;vgain.connect(amix);mgain.connect(amix);
      cgain=actx.createGain();cgain.gain.value=soundLv.camera;cgain.connect(amix); // Round 56: the camera's own microphone
      levels([vgain,mgain,cgain]);
      // Round 123: the sound is taken on the audio thread itself (an AudioWorklet), 1024 samples (21 ms) at a time, and handed over
      // without waiting for this page's busy main thread. The ScriptProcessor used before ran its code on the main thread (which also
      // draws every frame of the stream); whenever that thread was still busy, Chromium left a 128-sample piece of the sound out and
      // kept stale sound from 4096 samples earlier in its place: a click each time (measured: about 21 a minute on a pure tone),
      // heard on music as crackle. Its 2 x 2048-sample buffering also made the sound 85 ms late, which the stream had to guess.
      // Only if the worklet cannot start does the old processor take over.
      var useProc=function(e){
        if(aproc)return;
        try{cap.status&&cap.status('The stream takes its sound with the older sound processor ('+((e&&(e.name+': '+e.message))||'no audio worklet')+')')}catch(x){}
        aproc=actx.createScriptProcessor(2048,2,2);amix.connect(aproc);aproc.connect(actx.destination);
        aproc.onaudioprocess=function(e){
          var L=e.inputBuffer.getChannelData(0),R=e.inputBuffer.getChannelData(1),n=L.length,out=new Float32Array(n*2);
          for(var i=0;i<n;i++){out[2*i]=L[i];out[2*i+1]=R[i]}
          cap.audio(out);
          e.outputBuffer.getChannelData(0).fill(0);e.outputBuffer.getChannelData(1).fill(0); // nothing to this computer's speakers
        };
      };
      try{
        actx.audioWorklet.addModule('/output/sound-tap.js').then(function(){
          if(aproc)return;
          var n=new AudioWorkletNode(actx,'leurcast-tap',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[2],channelCount:2,channelCountMode:'explicit',channelInterpretation:'speakers'});
          n.port.onmessage=function(e){cap.audio(e.data)};
          amix.connect(n);n.connect(actx.destination);aproc=n; // its output is silence: nothing to this computer's speakers
          try{cap.status&&cap.status('The stream takes its sound on the audio thread (audio worklet, '+actx.sampleRate+' Hz, '+Math.round((actx.baseLatency||0)*1000)+' ms)')}catch(x){}
          // Round 128: how far ahead of what is heard the page's sound is worked on (for the log; the picture follows what is heard).
          setTimeout(function(){try{var ts=actx.getOutputTimestamp?actx.getOutputTimestamp():null;cap.status&&cap.status('Stream sound timing: output latency '+Math.round((actx.outputLatency||0)*1000)+' ms, worked on '+(ts&&ts.contextTime?Math.round((actx.currentTime-ts.contextTime)*1000):'?')+' ms ahead of what is heard')}catch(x){}},5000);
        }).catch(useProc);
      }catch(e){useProc(e)}
  }
  if(actx.state==='suspended')actx.resume();
  return true;
}
// Round 175: how loud each source goes into the stream, for the technician desk: read beside the sound's path, never in it.
function levels(list){
  var cap=window.leurcastCapture,last='',quiet='-99,-99,-99';if(!cap||!cap.status)return;
  try{
    var an=list.map(function(g){var a=actx.createAnalyser();a.fftSize=8192;g.connect(a);return a}),buf=new Float32Array(8192);
    setInterval(function(){
      var t=an.map(function(a){a.getFloatTimeDomainData(buf);var m=0,i,x;for(i=0;i<8192;i++){x=buf[i];if(x<0)x=-x;if(x>m)m=x}return m>0.00002?Math.max(-99,Math.round(20*Math.log10(m))):-99}).join(',');
      if(t===quiet&&last===quiet)return;
      last=t;cap.status('LCLEVEL '+t);
    },200);
  }catch(e){}
}
function tapSound(v){
  try{
    if(!soundOn())return;
    v.muted=false;v.removeAttribute('muted');var n=actx.createMediaElementSource(v);n.connect(vgain);watchSound(v);return n;
  }catch(e){}
  return null;
}
// Round 128: the stream's sound kept with its video (see SOUND_WATCH_JS in pages.ts).
${SOUND_WATCH_JS}
var swEls=[],swT=null;
function watchSound(e){
  if(swEls.indexOf(e)<0)swEls.push(e);
  if(swT)return;
  swT=setInterval(function(){
    if(!actx)return;
    var w=performance.now()/1000,c=actx.currentTime;
    swEls=swEls.filter(function(x){return !!x.getAttribute('src')});
    swEls.forEach(function(x){
      if(x.paused||x.seeking||x.readyState<3||x.playbackRate!==1||actx.state!=='running'){x.lcSw={};return}
      var st=x.lcSw||(x.lcSw={}),ms=swStep(st,w,c,x.currentTime);
      if(ms>0){
        try{x.currentTime=x.currentTime}catch(e){}
        try{var cp=window.leurcastCapture;cp&&cp.status&&cp.status('Stream sound had fallen '+ms+' ms behind its video (this computer paused the sound for a moment); lined up again')}catch(e){}
      }
    });
  },250);
}
// Background music for the stream, following the player in the room (the audio playlist, or an audio file from the media bar).
var music={};
function syncMusic(ss){
  if(!window.leurcastCapture||!ss)return;
  try{
    if(!soundOn())return;
    soundLv={video:ss.video,music:ss.music,camera:ss.camera||0};
    vgain.gain.setTargetAtTime(ss.video,actx.currentTime,0.05);mgain.gain.setTargetAtTime(ss.music,actx.currentTime,0.05);
    var want={};
    (ss.tracks||[]).forEach(function(t){
      want[t.key]=1;var m=music[t.key];
      if(m&&(m.id!==t.assetId||m.token!==t.token)){dropMusic(t.key);m=null}
      if(!m){
        var a=new Audio();a.preload='auto';a.src=mediaUrl(t.assetId);
        var g=actx.createGain();actx.createMediaElementSource(a).connect(g);g.connect(mgain);watchSound(a);
        m=music[t.key]={el:a,g:g,id:t.assetId,token:t.token,fading:false,seek:t.seek,duck:1};
        var start=t.positionMs/1000;a.addEventListener('loadedmetadata',function(){try{a.currentTime=start}catch(e){}},{once:true});
      }
      m.el.loop=!!t.loop;
      if(t.fadeMs>0&&!m.fading){m.fading=true;m.g.gain.cancelScheduledValues(actx.currentTime);m.g.gain.setValueAtTime(m.g.gain.value,actx.currentTime);m.g.gain.linearRampToValueAtTime(0,actx.currentTime+t.fadeMs/1000)}
      else if(!t.fadeMs){m.fading=false;var dk=t.duck===undefined?1:t.duck;m.g.gain.setTargetAtTime(t.volume*dk,actx.currentTime,dk!==m.duck&&t.duckMs?t.duckMs/3000:0.05);m.duck=dk}
      if(t.playing){
        if(m.el.readyState>0){var age=Date.now()-t.at,want2=t.positionMs/1000+(age>0&&age<5000?age/1000:0);// Round 176: a jump by the operator is followed exactly; at the join of a repeated song the two may be on either side of it.
          var df=Math.abs(m.el.currentTime-want2),du=m.el.duration;if(m.el.loop&&du>0&&df>du/2)df=Math.abs(du-df);
          if(df>2||(m.seek!==t.seek&&df>0.3))m.el.currentTime=want2;m.seek=t.seek}
        var p=m.el.play();if(p&&p.catch)p.catch(function(){});
      } else m.el.pause();
    });
    Object.keys(music).forEach(function(k){if(!want[k])dropMusic(k)});
  }catch(e){}
}
// Round 56: camera sound. The microphone of the camera on the stream (the audio input in the same device group as the camera), only
// while that camera is shown and its channel is up; its sound goes to the stream only, like the rest of this page.
var camAud=null,camAudSrc=null,camAudKey='';
function syncCamSound(ss){
  if(!window.leurcastCapture||!ss)return;
  try{
    if(!soundOn())return;
    cgain.gain.setTargetAtTime(ss.camera||0,actx.currentTime,0.05);
    var want=(ss.camera>0&&camStream&&camState==='ok'&&!cdCam)?camKey:''; // Round 147: never the microphone of the camera behind the countdown
    if(want===camAudKey)return;
    stopCamSound();if(!want)return;
    camAudKey=want;
    var tr=camStream.getVideoTracks()[0],gid=tr&&tr.getSettings?tr.getSettings().groupId:'';
    navigator.mediaDevices.enumerateDevices().then(function(list){
      if(camAudKey!==want)return;
      var mic=null;list.forEach(function(d){if(!mic&&d.kind==='audioinput'&&gid&&d.groupId===gid)mic=d});
      if(!mic)return;
      return navigator.mediaDevices.getUserMedia({audio:{deviceId:{exact:mic.deviceId},echoCancellation:false,noiseSuppression:false,autoGainControl:false},video:false}).then(function(s){
        if(camAudKey!==want){s.getTracks().forEach(function(t){t.stop()});return}
        camAud=s;camAudSrc=actx.createMediaStreamSource(s);camAudSrc.connect(cgain);
      });
    }).catch(function(){});
  }catch(e){}
}
function stopCamSound(){
  camAudKey='';
  if(camAudSrc){try{camAudSrc.disconnect()}catch(e){}camAudSrc=null}
  if(camAud){camAud.getTracks().forEach(function(t){t.stop()});camAud=null}
}
function dropMusic(k){var m=music[k];if(!m)return;delete music[k];try{m.el.pause();m.el.removeAttribute('src');m.el.load();m.g.disconnect()}catch(e){}}
function setCaption(words,withPlate,where,scale){
  cap.style.fontSize=Math.round(SH()/16*scale/100)+'px';
  cap.className=(withPlate?'plate ':'')+(words?'on':'');
  cap.style.top=where==='top'?'6%':where==='center'?'50%':'auto';
  cap.style.bottom=where==='bottom'?'6%':'auto';
  cap.style.transform=where==='center'?'translateY(-50%)':'none';
  if(words)capLine.textContent=words; // keep the last words on screen while fading out
}
function stopCam(){
  stopCamSound();
  if(camStream){camStream.getTracks().forEach(function(t){t.onended=null;t.stop()});camStream=null}
  if(camVid)camVid.srcObject=null;
  setKeying(false);
  camKey='';camState='off';camIdleSince=0;camDev='';camHeld='';
}
function camEnded(){stopCam();camState='lost';retryCam();if(lastO)render(lastO)}
// Round 141: the camera the stream stopped showing stays open, hidden, for a quick way back (camera on, slides, camera again during a
// service). Opening a USB camera takes 0.5-2 s on Windows, and another program can take it meanwhile; the stream showed the slides
// alone until then. Kept for at most 15 minutes, and given up at once when the projector wants the camera (LeurCast's own window may
// not be able to open it while this page has it).
var camIdleSince=0,camDev='',camHeld='';
function keepCam(k){
  var key=k?[k.deviceId,k.deviceLabel,k.width,k.height,k.fps].join('|'):'';
  if(!camStream||camState!=='ok'||key!==camKey){stopCam();return}
  if(!camIdleSince)camIdleSince=Date.now();
  if(Date.now()-camIdleSince>900000)stopCam();
}
// Round 124: a camera that stays open but stops sending pictures (a USB hiccup, Windows power saving, another program taking it) left
// the stream showing one frozen picture of the camera, and the stream page painted nothing new for as long as 35 s (the user's log:
// "painted 0"). Every new camera picture is noted; when none came for 4 s while the camera is shown, it is closed and opened again
// (at most every 15 s) and the log says so.
// Round 178: how old the camera's picture is when it is shown: from its arrival at this computer (captureTime) to the screen. The middle
// of 3 s goes to LeurCast every 3 s while the camera is shown (LCCAM), which places the picture that much earlier, so it meets the voice.
var camAge=[],camAgeAt=0,camAgeN=0,camAgeOn=0;
function camAged(now,md){camAgeN++;if(md&&md.captureTime>0){var a=(md.expectedDisplayTime||now)-md.captureTime;if(a>=0&&a<2000&&camAge.length<400)camAge.push(a)}}
function camAgeOut(){
  var q=window.leurcastCapture,t=Date.now(),on=camState==='ok'&&camStream&&camVid&&camEl.style.display!=='none'?1:0;
  if(!q||!q.status)return;
  if(!on){if(camAgeOn){camAgeOn=0;try{q.status('LCCAM {"on":0,"ms":0,"fps":0}')}catch(e){}}camAge=[];camAgeN=0;camAgeAt=0;return}
  if(!camAgeAt){camAgeAt=t;camAge=[];camAgeN=0;return}
  if(t-camAgeAt<3000)return;
  var a=camAge.sort(function(x,y){return x-y}),f=camAgeN*1000/(t-camAgeAt);camAge=[];camAgeN=0;camAgeAt=t;
  if(a.length>=10){camAgeOn=1;try{q.status('LCCAM '+JSON.stringify({on:1,ms:Math.round(a[a.length>>1]),fps:Math.round(f*10)/10}))}catch(e){}}
}
var camLastFrame=0,camReopenAt=0,camWatch=null,camFails=0,camFrames=0,camRateT=null,camHoldUntil=0;
function watchCamFrames(){
  if(!camVid)return;
  if(camVid.requestVideoFrameCallback&&!camVid.__rvfc){camVid.__rvfc=true;var tick=function(now,md){camLastFrame=Date.now();camFrames++;camAged(now,md);if(camVid)camVid.requestVideoFrameCallback(tick)};camVid.requestVideoFrameCallback(tick)}
  if(!camWatch)camWatch=setInterval(function(){
    camAgeOut();
    if(camIdleSince&&Date.now()-camIdleSince>900000){stopCam();return}
    if(camState!=='ok'||!camStream||!camVid||camEl.style.display==='none'||document.hidden)return;
    var still=Date.now()-camLastFrame;
    if(camVid.requestVideoFrameCallback&&still>4000&&Date.now()-camReopenAt>15000){
      camReopenAt=Date.now();camSay('The camera sent no new picture for '+Math.round(still/1000)+' s; opening it again');
      // Round 149: closed, then opened again 1.5 s later. Opened at once, a Windows camera driver that has just hung is still busy
      // and answers "NotReadableError: Could not start video source" (the user's log: the camera stayed away for 6 minutes).
      stopCam();camLastFrame=Date.now();camHoldUntil=Date.now()+1500;if(camTimer){clearTimeout(camTimer);camTimer=null}
      camTimer=setTimeout(function(){camTimer=null;camKey='';if(lastO)render(lastO)},1600);if(lastO)render(lastO);
    }
  },1000);
}
function retryCam(){
  if(camTimer)return;
  // Round 149: every 5 s for the first minute, then every 10 s (a camera another program holds can be free again at any time).
  // Round 180: the first time after 1.5 s: LeurCast's own window may just be letting go of it (the preview in Settings).
  camTimer=setTimeout(function(){camTimer=null;camKey='';if(lastO)render(lastO)},camFails>12?10000:camFails===1?1500:5000);
}
// Round 149: the camera's real picture rate, measured, in the log (another computer's camera can send 15 or 20 a second, not 30:
// most often its low-light setting, which lengthens each picture's exposure when the room is dim).
// ---- Round 152: a second camera in the "equal" layout (two cameras side by side). It has its own picture (#cam2, in the slides'
// place) and is shown only once it plays: until then, or when it fails or stops sending pictures, the slides stay in that picture,
// so the stream never shows an empty box. It is opened only while the stream shows it, and tried again every 5 s after a failure.
var cam2El=document.getElementById('cam2'),cam2Vid=null,cam2Stream=null,cam2Key='',cam2State='off',cam2Last=0,cam2Frames=0,cam2Watch=null,cam2Fails=0,cam2Hold=0,cam2RateT=null;
function stopCam2(){
  if(cam2Stream){cam2Stream.getTracks().forEach(function(t){t.onended=null;t.stop()});cam2Stream=null}
  if(cam2Vid)cam2Vid.srcObject=null;
  if(cam2RateT){clearTimeout(cam2RateT);cam2RateT=null}
  cam2Key='';cam2State='off';
}
function watchCam2(){
  if(cam2Vid&&cam2Vid.requestVideoFrameCallback&&!cam2Vid.__rvfc){cam2Vid.__rvfc=true;var tick=function(){cam2Last=Date.now();cam2Frames++;if(cam2Vid)cam2Vid.requestVideoFrameCallback(tick)};cam2Vid.requestVideoFrameCallback(tick)}
  if(!cam2Watch)cam2Watch=setInterval(function(){
    if(cam2State!=='ok'||!cam2Vid||!cam2Vid.requestVideoFrameCallback||cam2El.style.display==='none'||document.hidden)return;
    var still=Date.now()-cam2Last;
    if(still>4000){camSay('The second camera sent no new picture for '+Math.round(still/1000)+' s; opening it again (the slides show meanwhile)');
      stopCam2();cam2Hold=Date.now()+1500;setTimeout(function(){if(lastO)render(lastO)},1600);if(lastO)render(lastO)}
  },1000);
}
function openCam2(c){
  var key=[c.deviceId,c.deviceLabel,c.width,c.height,c.fps].join('|');
  if(key===cam2Key||Date.now()<cam2Hold)return;
  stopCam2();cam2Key=key;
  if(!window.isSecureContext||!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){cam2State='unavailable';return}
  cam2State='opening';var mine=key;
  camFind(c).then(function(id){
    var dev=id?{deviceId:{exact:id}}:{};
    var full={width:{ideal:c.width},height:{ideal:c.height},frameRate:{ideal:c.fps}};for(var k in dev)full[k]=dev[k];
    return navigator.mediaDevices.getUserMedia({video:full,audio:false})
      .catch(function(e){if(e&&(e.name==='OverconstrainedError'||e.name==='NotReadableError'||e.name==='AbortError'))return navigator.mediaDevices.getUserMedia({video:dev,audio:false});throw e});
  }).then(function(s){
    if(cam2Key!==mine){s.getTracks().forEach(function(t){t.stop()});return}
    var a=camStream&&camStream.getVideoTracks()[0],b=s.getVideoTracks()[0];
    if(a&&b&&a.label&&a.label===b.label){s.getTracks().forEach(function(t){t.stop()});cam2State='same';camSay('The second camera is the camera already on the stream ('+b.label+'); the slides stay in that picture');return}
    cam2Stream=s;
    if(!cam2Vid){cam2Vid=document.createElement('video');cam2Vid.muted=true;cam2Vid.autoplay=true;cam2Vid.playsInline=true;cam2Vid.style.cssText='width:100%;height:100%;display:block;object-fit:cover';cam2El.appendChild(cam2Vid)}
    cam2Vid.srcObject=s;var p=cam2Vid.play();if(p&&p.catch)p.catch(function(){});
    b.onended=function(){stopCam2();cam2State='lost';cam2Hold=Date.now()+5000;setTimeout(function(){if(lastO)render(lastO)},5100);if(lastO)render(lastO)};
    cam2Last=Date.now();watchCam2();cam2State='ok';cam2Fails=0;
    var f0=cam2Frames,st=b.getSettings?b.getSettings():{};
    cam2RateT=setTimeout(function(){cam2RateT=null;if(cam2Stream!==s)return;camSay('Second stream camera: '+(st.width||'?')+'x'+(st.height||'?')+', it sent '+Math.round((cam2Frames-f0)/10)+' pictures a second (asked '+Math.round(st.frameRate||c.fps||30)+')')},10000);
    camSay('The stream shows a second camera '+(b.label||c.deviceLabel||''));if(lastO)render(lastO);
  }).catch(function(e){if(cam2Key===mine){stopCam2();cam2State='failed';cam2Fails++;cam2Hold=Date.now()+5000;
    if(cam2Fails===1||cam2Fails%12===0)camSay('The stream could not open the second camera '+(c.deviceLabel||'')+': '+((e&&(e.name+' '+(e.message||'')))||'unknown')+' (the slides stay in that picture; trying again every 5 s)');
    setTimeout(function(){if(lastO)render(lastO)},5100)}});
}
// Round 172: how many pictures the camera itself has delivered (null when Chromium does not say), next to how many the page showed.
var camText=${camRateText.toString()};
function camSent(tr){try{var x=tr&&tr.stats,n=x&&x.totalFrames;return typeof n==='number'?n:null}catch(e){return null}}
function camRate(s,c){
  if(camRateT)clearTimeout(camRateT);
  var tr=s.getVideoTracks()[0],st=tr&&tr.getSettings?tr.getSettings():{},f0=camFrames,n0=camSent(tr);
  camRateT=setTimeout(function(){camRateT=null;if(camStream!==s)return;
    var got=Math.round((camFrames-f0)/10),want=Math.round(st.frameRate||c.fps||30),n1=camSent(tr);
    camSay(camText('Stream camera',(st.width||'?')+'x'+(st.height||'?'),want,got,n0===null||n1===null?null:Math.round((n1-n0)/10)));
  },10000);
}
function openCam(c){
  // The camera is opened only while a scene needs it, so its light is off the rest of the time.
  var key=[c.deviceId,c.deviceLabel,c.width,c.height,c.fps].join('|');
  camIdleSince=0;
  if(key===camKey||Date.now()<camHoldUntil)return;
  if(camHeld&&key===camHeld){camKey=key;camHeld='';camFails=0;if(camTimer){clearTimeout(camTimer);camTimer=null}return}
  // Round 141: switching to another camera keeps the one on screen until the new one plays (before, the slides filled the picture
  // for as long as the new camera took to open). The same camera at another size is closed first, as before.
  var dev=[c.deviceId,c.deviceLabel].join('|');
  var prev=(camState==='ok'&&camStream&&camDev&&camDev!==dev)?camStream:null;
  // Round 180: a camera that cannot be opened (another program has it) no longer takes the working one off the stream: that one stays
  // until the new one plays (in the user's log the slides stood alone for 80 s after such a switch).
  var was=prev?(camHeld||prev.lcKey||''):'',wasDev=camDev;
  if(prev){prev.getVideoTracks().forEach(function(t){t.onended=null});if(!camHeld)stopCamSound();camKey=key}
  else{stopCam();camKey=key}
  camDev=dev;
  if(!window.isSecureContext||!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){camState='unavailable';return}
  if(!prev)camState='opening';
  var mine=key;
  // Round 123: the camera is found by its name. Its saved id was made by LeurCast's own window, and a browser gives every site and
  // every profile its own ids for the same camera: the stream's page (its own process and profile since Round 90, and another
  // site, the built-in server) never had a camera with that id, so opening it always failed and the stream and the recording
  // showed the slides alone, whatever the camera layout. The id is still tried first (a browser source on this same computer).
  camFind(c).then(function(id){
   var dev=id?{deviceId:{exact:id}}:{};
   var full={width:{ideal:c.width},height:{ideal:c.height},frameRate:{ideal:c.fps}};for(var k in dev)full[k]=dev[k];
   // Round 149: a camera that refuses this size and rate ("NotReadableError: Could not start video source" on some Windows drivers,
   // or a mode another program has it in) is asked again without them: the camera's own default mode.
   return navigator.mediaDevices.getUserMedia({video:full,audio:false})
    .catch(function(e){if(e&&(e.name==='OverconstrainedError'||e.name==='NotReadableError'||e.name==='AbortError'))return navigator.mediaDevices.getUserMedia({video:dev,audio:false});throw e});
  })
   .then(function(s){
     if(camKey!==mine){s.getTracks().forEach(function(t){t.stop()});return}
     // Round 149: another camera replacing the one on the stream: the old picture is copied first, so the new one comes in with
     // the stream's transition (progTransition then sees the new stream and uses this copy).
     if(prev&&camStream&&camState==='ok'&&camEl.style.display!=='none'&&streamPage()&&lastO&&!(lastO.streamTransition&&lastO.streamTransition.type==='cut')){ptSnap([bglEl,progEl,layEl],false);ptPre=true}
     var old=camStream;camStream=s;s.lcKey=mine;camHeld='';
     if(old&&old!==s)old.getTracks().forEach(function(t){t.onended=null;t.stop()});
     if(!camVid){camVid=document.createElement('video');camVid.muted=true;camVid.autoplay=true;camVid.playsInline=true;camVid.style.cssText='width:100%;height:100%;display:block';camEl.appendChild(camVid)}
     camVid.srcObject=s;var p=camVid.play();if(p&&p.catch)p.catch(function(){});
     s.getVideoTracks()[0].onended=camEnded;
     camLastFrame=Date.now();watchCamFrames();
     camState='ok';camSay('The stream shows the camera '+(s.getVideoTracks()[0].label||c.deviceLabel||'')+(camFails?' (after '+camFails+' tries)':''));camFails=0;camRate(s,c);if(lastO)render(lastO);
   })
   .catch(function(e){if(camKey===mine){
     var on=prev&&camStream===prev&&prev.getVideoTracks()[0]&&prev.getVideoTracks()[0].readyState==='live';
     if(on){camHeld=was;camDev=wasDev;prev.getVideoTracks()[0].onended=camEnded}else{stopCam();camState='failed'}
     camFails++;
     // Round 149: each try is counted, and said again once a minute (the same words were said once only, so six minutes of
     // tries looked like none). NotReadableError: the camera is busy (another program, or its driver hung).
     var why=(e&&(e.name+' '+(e.message||'')))||'unknown';
     if(camFails===1||camFails%12===0)camSay('The stream could not open the camera '+(c.deviceLabel||'')+': '+why+' ('+(on?'the camera before it stays on the stream':'the slides fill the picture')+'; '+(camFails===1?'trying again':'still trying: '+camFails+' tries'+(e&&e.name==='NotReadableError'?'. Another program may be using the camera; close it, or unplug the camera and plug it in again':''))+')');
     retryCam()}});
}
// The camera's id here: the saved one if this page knows it, else the camera with the saved name. Names carry a USB id in brackets
// on Windows ("HD Webcam (0c45:6713)"), which are compared too; without a match, the computer's first camera is used only when no
// camera was chosen at all.
function camFind(c){
  if(!navigator.mediaDevices.enumerateDevices)return Promise.resolve(c.deviceId||'');
  return navigator.mediaDevices.enumerateDevices().then(function(list){
    var cams=list.filter(function(d){return d.kind==='videoinput'});
    var norm=function(x){return String(x||'').toLowerCase().replace(/\\s+/g,' ').trim()};
    var base=function(x){return norm(x).replace(/\\s*\\([0-9a-f]{4}:[0-9a-f]{4}\\)$/,'')};
    var hit=cams.filter(function(d){return c.deviceId&&d.deviceId===c.deviceId})[0]
      ||cams.filter(function(d){return c.deviceLabel&&norm(d.label)===norm(c.deviceLabel)})[0]
      ||cams.filter(function(d){return c.deviceLabel&&d.label&&base(d.label)===base(c.deviceLabel)})[0];
    if(hit)return hit.deviceId;
    if(c.deviceLabel&&cams.some(function(d){return d.label}))camSay('No camera named '+c.deviceLabel+' here; cameras found: '+cams.map(function(d){return d.label||'(unnamed)'}).join(', '));
    return c.deviceId||'';
  },function(){return c.deviceId||''});
}
// Round 198: a small picture of each camera this page has open, for the technician desk (LeurCast asks a few times a second, and only while
// a desk looks at its cameras). A camera without a picture yet is named too: LeurCast then leaves it to this page.
var shotCv=null;
window.lcCams=function(){
  var l=[];function add(k,s,v){var t=s&&s.getVideoTracks()[0];if(t&&t.readyState==='live'&&!l.some(function(x){return x.t.label===t.label}))l.push({k:k,t:t,v:v})}
  add(camDev,camStream,camVid);add(cam2Key.split('|').slice(0,-3).join('|'),cam2Stream,cam2Vid);
  Object.keys(objCams).forEach(function(k){var q=objCams[k];if(!q.s)return;add(k,q.s,[].filter.call(document.querySelectorAll('[data-slide-cam]'),function(v){return v.srcObject===q.s})[0])});
  return Promise.all(l.map(function(x){return new Promise(function(done){
    function end(j){done({k:x.k,label:x.t.label||'',jpg:j})}
    try{
      if(!x.v||x.v.readyState<2||!x.v.videoWidth)return end('');
      var w=${WALL_WIDTH},h=Math.max(2,Math.round(w*x.v.videoHeight/x.v.videoWidth));
      if(!shotCv)shotCv=document.createElement('canvas');if(shotCv.width!==w)shotCv.width=w;if(shotCv.height!==h)shotCv.height=h;
      shotCv.getContext('2d',{alpha:false,willReadFrequently:true}).drawImage(x.v,0,0,w,h);
      shotCv.toBlob(function(b){if(!b)return end('');var f=new FileReader();f.onload=function(){end(String(f.result).split(',')[1]||'')};f.onerror=function(){end('')};f.readAsDataURL(b)},'image/jpeg',0.6);
    }catch(e){end('')}
  })})).then(function(r){return JSON.stringify(r)});
};
// Round 123: what happened to the stream's camera goes to LeurCast's log (only in LeurCast's own stream window).
var camSaid='';
// ---- Round 180: a camera placed on a slide. The stream page showed only its name; now it shows the camera, when no audience or second
// screen is open (o.slideCamera; that screen comes first) or when the stream has this camera already. The card with the name stays
// underneath until the picture plays. One stream for each camera, let go 3 s after the last slide with it has left the page.
var objCams={},objCamT=null;
function slideCam(b,e){
  if(THUMB||!streamPage()||!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia)return;
  var d=(lastO&&lastO.slideCamera)||{},c=e.input||d,k=(c.deviceId||'')+'|'+(c.deviceLabel||''),v=document.createElement('video');
  var m=e.input&&e.input.mirror!==undefined?e.input.mirror:d.mirror;
  v.muted=true;v.autoplay=true;v.playsInline=true;v.setAttribute('data-slide-cam',k);
  v.style.cssText='position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity .2s'+(m?';transform:scaleX(-1)':'');
  v.onplaying=function(){v.style.opacity='1'};b.appendChild(v);
  if(!objCams[k])objCams[k]={c:c,s:null,busy:false,at:0,gone:0,said:''};
  if(!objCamT)objCamT=setInterval(objCamTick,500);
  setTimeout(objCamTick,0);
}
function objCamTick(){
  var any=false,may=!!(lastO&&lastO.slideCamera),now=Date.now();
  Object.keys(objCams).forEach(function(k){
    any=true;
    var q=objCams[k],l=[].filter.call(document.querySelectorAll('[data-slide-cam]'),function(v){return v.getAttribute('data-slide-cam')===k});
    var own=camStream&&camState==='ok'&&camDev===k?camStream:null; // the stream's camera scene has it: the same picture
    if(l.length)q.gone=0;else if(!q.gone)q.gone=now;
    if(q.s&&(own||!may||q.s.getVideoTracks()[0].readyState!=='live')){q.s.getTracks().forEach(function(t){t.stop()});q.s=null;q.at=now}
    if(!l.length){if(!q.busy&&now-q.gone>3000){if(q.s)q.s.getTracks().forEach(function(t){t.stop()});delete objCams[k]}return}
    var s=own||q.s;
    l.forEach(function(v){if(v.srcObject===s)return;v.srcObject=s;if(s){var p=v.play();if(p&&p.catch)p.catch(function(){})}else v.style.opacity='0'});
    if(s||!may||q.busy||now-q.at<(q.at?5000:0))return;
    q.busy=true;q.at=now;var d=lastO.slideCamera;
    camFind(q.c).then(function(id){
      var full={width:{ideal:d.width},height:{ideal:d.height},frameRate:{ideal:d.fps}};if(id)full.deviceId={exact:id};
      return navigator.mediaDevices.getUserMedia({video:full,audio:false});
    }).then(function(x){
      q.busy=false;if(objCams[k]!==q){x.getTracks().forEach(function(t){t.stop()});return}
      q.s=x;q.said='';camSay('The stream shows the camera on the slide: '+(x.getVideoTracks()[0].label||''));objCamTick();
    }).catch(function(e){
      q.busy=false;q.at=Date.now();var w='The camera on the slide did not open for the stream: '+((e&&(e.name+' '+(e.message||'')))||'unknown')+' (its name shows instead; trying again every 5 s)';
      if(q.said!==w){q.said=w;camSay(w)}
    });
  });
  if(!any){clearInterval(objCamT);objCamT=null}
}
function camSay(t){if(t===camSaid)return;camSaid=t;var b=window.leurcastCapture;if(b&&b.status)try{b.status(String(t).slice(0,400))}catch(e){}}
// Green screen: the camera is drawn through the keyer onto a canvas, and the video itself is hidden.
function setKeying(on){
  if(on&&camVid&&!camKeyStop){
    if(!camCanvas){camCanvas=document.createElement('canvas');camCanvas.style.cssText='width:100%;height:100%;display:block';camEl.appendChild(camCanvas)}
    camKeyStop=startChromaKey(camVid,camCanvas,function(){return camChroma});
    if(!camKeyStop){camCanvas.style.display='none';return}
  }
  if(!on&&camKeyStop){camKeyStop();camKeyStop=null}
  var keyed=!!camKeyStop;
  if(camCanvas)camCanvas.style.display=keyed?'block':'none';
  if(camVid)camVid.style.visibility=keyed?'hidden':'visible';
  if(camVid)camVid.style.position=keyed?'absolute':'static';
}
// Round 147: the camera behind the countdown (its plain look) is opened by the same code as the stream's camera scene, filling the
// program; the countdown is drawn over it with a see-through background once it plays (until then, and if it fails, its colour).
var CD_CAM_RECTS={camera:{x:0,y:0,w:100,h:100},slides:{x:0,y:0,w:100,h:100},slidesVisible:false,lowerThird:false,fit:'cover',rounded:false};
var cdCam=null;
function cdCamOf(o){
  var k=streamPage()&&o.countdown&&o.countdown.camera&&!o.frame.black?o.countdown.camera:null;
  return k?{deviceId:k.deviceId,deviceLabel:k.deviceLabel,width:k.width,height:k.height,fps:k.fps,mirror:k.mirror,rects:CD_CAM_RECTS,chroma:null}:null;
}
var cbgEl=document.getElementById('cbg'),cbgSig='';
function drawCamBg(b){
  if(!cbgEl)return;
  var sig=b?JSON.stringify(b):'';if(sig===cbgSig)return;cbgSig=sig;
  if(!b){cbgEl.textContent='';cbgEl.style.display='none';return}
  cbgEl.style.display='block';paintBg(cbgEl,b);
}
function applyCamera(o){
  // If the camera is missing or has failed, the slides simply fill the screen again: the stream never shows a black hole.
  var c=cdCam||((mode==='frame'&&!transparent&&!phone&&!AUDIENCE)?o.camera:null);
  if(c)openCam(c);else if(camStream||camState!=='off'){if(o.cameraKeep&&!(mode!=='frame'||transparent||phone||AUDIENCE))keepCam(o.cameraKeep);else stopCam()}
  var r=(c&&camState==='ok')?c.rects:null;
  var sr=r?r.slides:{x:0,y:0,w:100,h:100};
  // Round 152: a second camera in the slides' picture ("equal" with two cameras), shown once it plays.
  var c2=(c&&r&&r.secondCamera&&c.second)?c.second:null;
  if(c2)openCam2(c2);else if(cam2Stream||cam2State!=='off')stopCam2();
  var two=!!(c2&&cam2State==='ok');
  var z=(mode==='frame'&&o.zoom&&o.zoom.scale>1)?o.zoom:null; // live zoom magnifies only the slides, not the messages or the camera
  slidesEl.style.cssText='position:absolute;overflow:hidden;left:'+sr.x+'%;top:'+sr.y+'%;width:'+sr.w+'%;height:'+sr.h+'%;visibility:'+((!r||r.slidesVisible)&&!two?'visible':'hidden')+(z?';transform:scale('+z.scale+');transform-origin:'+z.x+'% '+z.y+'%':'')+(ptMoveMs?ptMoveCss()+',transform 150ms ease-out':';transition:transform 150ms ease-out');
  // Round 123: a video from the media bar takes the slides' place in the camera layout (same area, shown when they are), instead of
  // covering everything: with "camera in a corner" the stream and the recording showed the video alone, without the camera.
  fgEl.style.cssText='position:absolute;pointer-events:none;overflow:hidden;left:'+sr.x+'%;top:'+sr.y+'%;width:'+sr.w+'%;height:'+sr.h+'%;visibility:'+((!r||r.slidesVisible)&&!two?'visible':'hidden')+ptMoveCss();
  // Slides in a corner over the camera: the camera goes behind them (and the video), and the small slides get rounded corners and a shadow.
  var onTop=!!(r&&r.slidesOnTop);
  var order=onTop?[camEl,slidesEl,fgEl]:[slidesEl,fgEl,camEl], st=slidesEl.parentNode;
  if(st.firstChild!==order[0]||order[0].nextSibling!==order[1]||order[1].nextSibling!==order[2])order.forEach(function(e){st.appendChild(e)});
  if(onTop)slidesEl.style.cssText+=';border-radius:'+Math.round(window.innerWidth*0.008)+'px;box-shadow:0 8px 30px rgba(0,0,0,.55)';
  // Round 150: "two equal pictures": the scene's own background around them, and both pictures with rounded corners and a shadow.
  var bd=!!(r&&r.backdrop&&c.bg);
  if(bd){var rr=';border-radius:'+Math.round(window.innerWidth*0.012)+'px';slidesEl.style.cssText+=rr+';box-shadow:0 .6vw 2vw rgba(0,0,0,.55)';fgEl.style.cssText+=rr}
  drawCamBg(bd?c.bg:null);
  if(r&&r.camera){
    var cr=r.camera;
    camChroma=c.chroma||null;
    setKeying(!!camChroma);
    camEl.style.cssText='position:absolute;display:block;overflow:hidden;background:'+(camChroma?'transparent':'#000')+';left:'+cr.x+'%;top:'+cr.y+'%;width:'+cr.w+'%;height:'+cr.h+'%'+ptMoveCss();
    camEl.className=r.rounded?'round':'';
    if(camVid){camVid.style.objectFit=r.fit;camVid.style.transform=c.mirror?'scaleX(-1)':'none'}
    if(camCanvas){camCanvas.style.objectFit=r.fit;camCanvas.style.transform=c.mirror?'scaleX(-1)':'none'}
  } else camEl.style.display='none';
  if(two){var q=c2.rect;cam2El.style.cssText='display:block;left:'+q.x+'%;top:'+q.y+'%;width:'+q.w+'%;height:'+q.h+'%'+ptMoveCss();if(cam2Vid)cam2Vid.style.transform=c2.mirror?'scaleX(-1)':'none'}
  else cam2El.style.display='none';
  var asig=slidesEl.clientWidth+'x'+slidesEl.clientHeight; // the slides were laid out for another size: draw them again
  if(asig!==areaSig){areaSig=asig;lastSig=''}
  return !!(r&&r.lowerThird);
}
// Fonts the app added for imported presentations, loaded once each (FontFace needs no style tags, which the page's policy forbids).
var fontSig='',fontList=[];
function loadFonts(list){
  var sig=JSON.stringify(list||[]);if(sig===fontSig||!window.FontFace||!document.fonts)return;fontSig=sig;fontList=list||[];
  (list||[]).forEach(function(f){
    if(!/^[a-z0-9-]{1,80}\\.(woff2|woff|ttf|otf)$/.test(f.file))return;
    try{var ff=new FontFace(f.family,'url(/fonts/'+f.file+'?'+cred+')',{weight:String(f.weight),style:f.style,unicodeRange:f.range||'U+0-10FFFF'});document.fonts.add(ff);ff.load().then(function(){lastSig='';if(lastO)render(lastO)}).catch(function(){})}catch(e){}
  });
}
// Round 142: the stream page (LeurCast's stream, the feed for OBS and vMix, the recording, and the stream page in OBS or vMix) draws
// the stream's own content when the operator sent some ("Send to stream"); the audience page, the lyrics page and phones never do.
// Round 143: with it, the stream's own video (so.media, on a clock kept by LeurCast) in place of the audience screen's.
function streamPage(){return mode==='frame'&&!transparent&&!phone&&!AUDIENCE}
// ---- Round 149: the program transition (shared/streamTransition.ts). When the program changes (camera on or off, the camera's place
// or the camera itself, the stream layout, own content or following, the countdown, one video for another) the old picture is
// copied into a layer over everything (slides as they are, videos and other cameras as their last picture, the same camera live),
// the new program is put in place under it at once, and only the copy moves or fades away. A video still loading or a camera still
// opening keeps the copy fully on top until its first picture is there, so the stream never shows black or an empty box between
// two pictures. The sound is mixed apart from the picture and is not touched.
var ptEffect=${effectFor.toString()};
var ptKey=null,ptEl=null,ptAnim=null,ptHoldT=null,ptPre=false,ptMoveT=null,ptMoveMs=0,ptFadeMs=0,ptAt=0;var ptStepKey=null;
function ptCopy(node,liveCam,takeVid){
  var c=node.cloneNode(true);
  c.querySelectorAll('iframe').forEach(function(f){f.parentNode.removeChild(f)});
  var oc=node.querySelectorAll('canvas'),cc=c.querySelectorAll('canvas');
  for(var j=0;j<cc.length&&j<oc.length;j++){try{cc[j].getContext('2d').drawImage(oc[j],0,0)}catch(e){}}
  var ov=node.querySelectorAll('video'),cv=c.querySelectorAll('video');
  for(var i=0;i<cv.length&&i<ov.length;i++){
    var o=ov[i],k=cv[i];k.removeAttribute('src');k.removeAttribute('autoplay');
    // Round 172: a video leaving the program goes into the copy itself and plays on while it fades. Taking a picture of it stopped the
    // page for up to 0.2 s, and with it the camera, just as the transition began.
    if(takeVid&&o===fgVid){k.parentNode.replaceChild(o,k);continue}
    var n=document.createElement('canvas');n.style.cssText=o.style.cssText;n.className=o.className;
    if(o.readyState>=2&&o.videoWidth){
      // Round 172: no larger than it is shown. A 1080p camera shown in half the picture needs a quarter of the copying.
      var q=Math.min(1,Math.max((o.clientWidth||o.videoWidth)/o.videoWidth,(o.clientHeight||o.videoHeight)/o.videoHeight));
      n.width=Math.max(2,Math.round(o.videoWidth*q));n.height=Math.max(2,Math.round(o.videoHeight*q));
      try{n.getContext('2d').drawImage(o,0,0,n.width,n.height)}catch(e){}
    }else{n.width=2;n.height=2;n.style.visibility='hidden'}
    // The same camera stays live in the copy; its still lies under it until the copy shows its own first picture (no black box).
    // Round 172: both fill the box, one over the other. They were laid out one after the other, so the live one was below the box,
    // out of sight, and the camera stood still for as long as a new video took to load (0.9 s in a user's recording).
    if(liveCam&&o.srcObject){n.style.position=k.style.position='absolute';n.style.inset=k.style.inset='0';k.parentNode.insertBefore(n,k);k.srcObject=o.srcObject;k.muted=true;var p=k.play();if(p&&p.catch)p.catch(function(){});continue}
    k.parentNode.replaceChild(n,k);
  }
  return c;
}
function ptSync(o,c){try{var a=o.getAnimations({subtree:true}),b=c.getAnimations({subtree:true});if(a.length!==b.length)return;for(var i=0;i<a.length;i++){if(a[i].currentTime!==null)b[i].currentTime=a[i].currentTime}}catch(e){}}
function ptDrop(){
  if(ptHoldT){clearTimeout(ptHoldT);ptHoldT=null}
  if(ptAnim){try{ptAnim.cancel()}catch(e){}ptAnim=null}
  if(ptEl){ptEl.querySelectorAll('video').forEach(function(v){if(v.srcObject)try{v.pause();v.srcObject=null}catch(e){}});if(ptEl.parentNode)ptEl.parentNode.removeChild(ptEl);ptEl=null}
  ptFadeMs=0;
}
// A copy of the parts named (the background, the program, the layout's layers), over them and under props, messages and black.
function ptSnap(parts,liveCam,takeVid){
  ptDrop();
  var r=document.createElement('div');r.style.cssText='position:absolute;inset:0;pointer-events:none;overflow:hidden';
  var pairs=[];
  // A designed countdown is drawn in a frame, which cannot be copied: the frame stays and fades out by itself (frameCountdown),
  // and the copy leaves its place open (nothing of the old program under it shows in the copy).
  var frameOn=!!(cdFrame&&cdFrameReady&&cdFrame.style.display==='block');
  parts.forEach(function(p){if(!p||getComputedStyle(p).display==='none')return;var c=ptCopy(p,liveCam,takeVid);
    if(frameOn&&p===progEl){var s=c.querySelector('#stage'),d=c.querySelector('#cd');if(s)s.style.visibility='hidden';if(d)d.style.visibility='hidden'}
    r.appendChild(c);pairs.push([p,c])});
  propsEl.parentNode.insertBefore(r,propsEl);
  pairs.forEach(function(x){ptSync(x[0],x[1])});
  ptEl=r;ptAt=Date.now();
  return r;
}
// Wait for a video's first picture (a new video in the program, or the camera just opened), at most 4 s.
function ptWaitPic(v,go){
  if(!v){go();return}
  var done=false,once=function(){if(done)return;done=true;go()};
  if(v.requestVideoFrameCallback)v.requestVideoFrameCallback(function(){once()});
  v.addEventListener('playing',function(){setTimeout(once,40)},{once:true});
  v.addEventListener('seeked',function(){if(v.paused)setTimeout(once,40)},{once:true});
  if(v.readyState>=2&&v.paused)setTimeout(once,60);
}
function ptRun(eff,ms,waitFor){
  var r=ptEl;if(!r)return;
  ptFadeMs=eff==='cut'?0:ms;
  var go=function(){
    if(ptEl!==r||ptAnim)return;
    if(ptHoldT){clearTimeout(ptHoldT);ptHoldT=null}
    if(eff==='cut'){ptDrop();return}
    var ease={duration:ms,easing:'ease-in-out',fill:'forwards'};
    if(eff==='dip'){var b=el('div','position:absolute;inset:0;background:#000;opacity:0',r);b.animate([{opacity:0},{opacity:1}],{duration:ms/2,fill:'forwards',easing:'ease-in'});ptAnim=r.animate([{opacity:1},{opacity:1,offset:0.5},{opacity:0}],{duration:ms,fill:'forwards',easing:'linear'})}
    else if(eff==='slide')ptAnim=r.animate([{transform:'translateX(0)'},{transform:'translateX(-100%)'}],ease);
    else if(eff==='wipe')ptAnim=r.animate([{clipPath:'inset(0 0 0 0)'},{clipPath:'inset(0 0 0 100%)'}],ease);
    else if(eff==='zoom')ptAnim=r.animate([{transform:'scale(1)',opacity:1},{transform:'scale(1.12)',opacity:0}],ease);
    else ptAnim=r.animate([{opacity:1},{opacity:0}],ease);
    ptAnim.onfinish=function(){if(ptEl===r)ptDrop()};
  };
  // The new video is made by syncMedia and a camera's new stream by openCam, both after this: looked for once render is done.
  if(waitFor){ptHoldT=setTimeout(go,4000);setTimeout(function(){if(ptEl===r)ptWaitPic(waitFor==='fg'?fgVid:camVid,go)},0)}else go();
}
// Move: the camera, the slides and the video glide to their new places, and the program box to its new place in the layout.
function ptMoveCss(){return ptMoveMs?';transition:left '+ptMoveMs+'ms ease-in-out,top '+ptMoveMs+'ms ease-in-out,width '+ptMoveMs+'ms ease-in-out,height '+ptMoveMs+'ms ease-in-out':''}
function ptMove(ms){
  ptMoveMs=ms;if(ptMoveT)clearTimeout(ptMoveT);
  progEl.style.transition='transform '+ms+'ms ease-in-out,border-radius '+ms+'ms ease-in-out';
  ptMoveT=setTimeout(function(){ptMoveT=null;ptMoveMs=0;progEl.style.transition='';[camEl,fgEl].forEach(function(e){e.style.transition=''});slidesEl.style.transition='transform 150ms ease-out'},ms+80);
}
function ptKeyOf(o,own){
  var c=cdCamOf(o)||o.camera,r=(c&&camState==='ok'&&!o.frame.black)?c.rects:null,L=o.streamLayout||null;
  return {camera:r?[c.deviceId,c.deviceLabel,r.slidesVisible?1:0,r.slidesOnTop?1:0,c.bg?JSON.stringify(c.bg).replace(/#/g,''):'',c.second&&cam2State==='ok'?'2:'+c.second.deviceId+':'+c.second.deviceLabel:''].join('|')+'#'+JSON.stringify([r.camera,r.slides]):'',
    camStream:r&&camStream?String(camStream.id):'',video:o.media?String(o.media.assetId):'',
    layout:L?JSON.stringify([L.background,L.program,L.layers]):'',source:own?'own':'follow',countdown:o.countdown&&!o.frame.black?'1':'',
    step:own&&o.streamOwn.stepTransition&&o.streamOwn.step?o.streamOwn.step:''};
}
// Called by render before anything changes on the page; true when a transition started (the slides then change at once, under it).
function progTransition(o,own){
  if(!streamPage()){ptKey=null;return false}
  var T=o.streamTransition||{type:'crossfade',ms:500},k=ptKeyOf(o,own),prev=ptKey;ptKey=k;
  // Round 150: a scene step with a transition of its own uses it on the way into the step; other changes during the step (the
  // camera moved, a layout) keep the stream's transition.
  var so=own?o.streamOwn:null,sk=so&&so.step?so.step:null;
  if(so&&so.stepTransition&&sk!==ptStepKey)T=so.stepTransition;
  ptStepKey=sk;
  var eff=ptEffect(T,prev,k);
  if(!eff){ptPre=false;return false}
  var newVid=k.video&&k.video!==prev.video,camNew=k.camera&&(k.camera!==prev.camera||k.camStream!==prev.camStream);
  // Changes coming one after another (a layout being edited): the copy already on screen is kept, and the rest happens under it.
  if(ptEl&&!ptPre&&Date.now()-ptAt<120&&!newVid){return true}
  if(eff==='move'){
    ptPre=false;ptDrop();ptMove(T.ms);
    if(k.layout!==prev.layout){ptSnap([bglEl,layEl],true);ptRun('crossfade',T.ms,null)}
    return true;
  }
  if(!ptPre)ptSnap([bglEl,progEl,layEl],k.camStream===prev.camStream,!!prev.video&&k.video!==prev.video);
  ptPre=false;
  // A new video or a camera that is not showing pictures yet: the copy stays until it shows one (a cut too).
  ptRun(eff,T.ms,newVid?'fg':camNew?'cam':null);
  return true;
}
// Round 177: short notes for LeurCast's log about a change of program, so a picture that stands still can be explained (shared/pictureGap.ts).
var pnMv=null,pnObs=false;
function pageNoteOut(x){var q=window.leurcastCapture;if(q&&q.status)try{q.status('LCCHG '+JSON.stringify(x))}catch(e){}}
function pageMoves(){return !!((camState==='ok'&&camEl.style.display!=='none')||Object.keys(objCams).some(function(k){return !!objCams[k].s})||(fgVid&&!fgVid.paused&&!fgVid.ended&&fgVid.readyState>=2))}
function noteChange(o,t0,t1,changed){
  if(!streamPage()||!window.leurcastCapture)return;
  if(!pnObs){pnObs=true;try{new PerformanceObserver(function(l){l.getEntries().forEach(function(e){if(e.duration>=200)pageNoteOut({busy:e.duration})})}).observe({entryTypes:['longtask']})}catch(e){}}
  var mv=pageMoves();if(!changed&&mv===pnMv)return;pnMv=mv;
  if(!changed){pageNoteOut({mv:mv});return}
  var m=o.frame&&o.frame.media,t2=performance.now();
  pageNoteOut({mv:mv,what:o.countdown?'a countdown':m?'a slide with a '+(m.kind==='motion'?'motion loop':m.kind==='video'?'video':'picture'):'a slide',copy:t1-t0,all:t2-t0});
  var im=m&&layer?layer.querySelector('img.media'):null;
  if(im&&!im.complete)im.addEventListener('load',function(){pageNoteOut({img:[im.naturalWidth,im.naturalHeight],ms:performance.now()-t2})},{once:true});
}
function render(o){
  lastO=o;var pnT0=performance.now(),pnT1=pnT0,pnSig=lastSig;
  var ownNow=!!(o.streamOwn&&streamPage());
  var nextVid=ownNow&&o.streamOwn.nextVideo!==undefined?o.streamOwn.nextVideo:null;
  if(o.streamOwn&&streamPage()){var so=o.streamOwn;o=Object.assign({},o,{frame:so.frame,transition:{type:o.transition.type,ms:o.transition.ms,cut:so.cut},lyrics:so.lyrics,label:so.label,media:so.media||null,design:so.design,textAnim:undefined,zoom:undefined,countdown:so.countdown||null})}
  // Round 179: the transition chosen for this slide (not under the stream's own content, which has none).
  var ft=o.ownAnim&&o.frame&&o.frame.transition;
  if(ft)o=Object.assign({},o,{transition:{type:ft.type,ms:ft.durationMs,cut:!!o.transition.cut},anim:o.ownAnim});
  noteReplaced(o.replaced);
  loadFonts(o.fonts);
  creditScale=o.creditScale||100;altStyle=o.altStyle||null;layoutA=o.layout||null;
  if(o.design&&o.frame&&o.frame.media)o.frame.media.design=o.design;
  // Round 179: the clicks played are not part of it: a click moves the objects of the slide that is up (stepLayer), it is no new slide.
  var sig=JSON.stringify([Object.assign({},o.frame,{build:0}),o.transition.type,o.transition.ms,o.transition.cut,creditScale,altStyle,layoutA]);
  if(mode==='lyrics'){ setCaption(o.lyrics||'',plate,pos,size); return; }
  var ptOn=progTransition(o,ownNow);pnT1=performance.now();
  syncMedia(o.media);
  fgPreload(nextVid); // after syncMedia: the video it may have just taken over is not dropped first
  syncMusic(o.streamSound);
  cdCam=cdCamOf(o);
  syncCamSound(o.streamSound);
  var lower=applyCamera(o);
  setCaption(lower?(o.lyrics||''):'',true,'bottom',100);
  if(sig!==lastSig){
    lastSig=sig;
    webWant=[];var next=build(o.frame);var ww=webWant;webWant=null;syncWeb(ww);
    var old=layer, tr=o.transition, ta=o.textAnim, pta=prevTextAnim;
    slidesEl.appendChild(next);
    var ms=tr.cut||ptOn?0:tr.ms; // round 149: under a program transition the slides change at once
    var a=ms>0?o.anim:null;next.style.setProperty('--sw',W()); // how deep the turning effects look goes with the size (Round 193)
    // The words' own IN / OUT effects (whole text): the new words arrive with theirs, the old ones leave with theirs.
    if(ta&&ta.in)next.querySelectorAll('.t').forEach(function(t){t.style.animation=ta.in});
    var keep=(!tr.cut&&!ptOn&&pta&&pta.out)?pta.outMs:0;
    if(old&&keep)old.querySelectorAll('.t').forEach(function(t){t.style.animation=pta.out});
    if(old&&(a||keep)){
      if(a&&a.out)old.style.animation=a.out;
      if(a&&a.in)next.style.animation=a.in;
      setTimeout(function(){if(old.parentNode)old.parentNode.removeChild(old)},Math.max(a?ms:0,keep)+60);
    } else if(old){old.parentNode.removeChild(old)}
    layer=next;prevTextAnim=ta||null;
  } else stepLayer(layer,o.frame);
  blackEl.style.opacity=(o.frame.black&&!transparent)?1:0;
  if(o.frame.black&&transparent&&layer)layer.style.visibility='hidden';else if(layer)layer.style.visibility='visible';
  if(webRoot)webRoot.style.visibility=o.frame.black&&transparent?'hidden':'visible';
  // Round 142: a prop shows where it is meant to: "stream" ones only here on the stream page, "audience" ones everywhere else.
  var sp=streamPage();
  drawProps(o.frame.black?[]:(o.props||[]).filter(function(p){return !p.target||p.target==='both'||p.target===(sp?'stream':'audience')})); // Black screen covers props here too
  // Round 145: the countdown screen, over the slide as on the projector (the stream's own one while it shows its own content).
  drawCountdown(o.frame.black||transparent?null:(o.countdown||null));
  // Round 146: the stream layout (background, the program in a box, logo and words), on the stream page only.
  drawLayout(sp?(o.streamLayout||null):null);
  msgs.textContent='';
  o.messages.forEach(function(m){
    var d=el('div','font-size:'+Math.round(SH()/16*m.fontScale/100)+'px;color:'+m.color+';background:rgba('+hex(m.background)+','+(m.opacity/100)+')',msgs);
    d.className='msg '+m.position;
    if(m.scroll){var s=el('span',null,d);s.className='tick';s.textContent=m.text}else d.textContent=m.text;
  });
  noteChange(o,pnT0,pnT1,ptOn||pnSig!==lastSig);
}
// ---- Round 146: the stream layout (shared/streamLayout.ts). The program (slides, camera, web page, countdown) is drawn at full
// size as always and the whole of it is scaled into its box, so nothing inside has to know; the background is under it and the
// layers (a logo, words) over it. Props, messages and stream black stay over the whole canvas.
var bglEl=document.getElementById('bgl'),progEl=document.getElementById('prog'),layEl=document.getElementById('lay'),laySig='',layTexts=[],layTicker=null;
function layFill(t){
  var d=new Date();
  return t.replace(/\\{time\\}/gi,d.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})).replace(/\\{date\\}/gi,d.toLocaleDateString([],{weekday:'long',day:'numeric',month:'long'}));
}
function tickLayout(){for(var i=0;i<layTexts.length;i++){var x=layTexts[i],t=layFill(x.text);if(x.el.textContent!==t)x.el.textContent=t}}
// A background (stream layout, Round 146; the "equal" camera layout, Round 150): a colour or blend, a picture, a silent looping video or a motion loop.
function paintBg(box,b){
  var fill='position:absolute;inset:0;width:100%;height:100%;object-fit:cover';
  box.textContent='';
  box.style.background=b.kind==='gradient'?'linear-gradient('+b.angle+'deg,'+b.color+','+b.color2+')':b.color;
  if(b.kind==='image'&&b.assetId){var im=el('img',fill,box);im.src=mediaUrl(b.assetId)}
  else if(b.kind==='video'&&b.assetId){var v=el('video',fill,box);v.muted=true;v.loop=true;v.autoplay=true;v.playsInline=true;v.setAttribute('muted','');v.src=mediaUrl(b.assetId)}
  else if(b.kind==='motion'&&b.motion){var M=el('div','position:absolute;inset:0;overflow:hidden',box);motionInto(M,b.motion,b.design||null)}
  if(b.kind!=='color'&&b.kind!=='gradient'&&b.dim>0)el('div','position:absolute;inset:0;background:rgba(0,0,0,'+(b.dim/100)+')',box);
}
function drawLayout(L){
  if(!progEl||!bglEl||!layEl)return;
  var sig=L?JSON.stringify([L,W(),H()]):'';
  if(sig===laySig)return;laySig=sig;
  bglEl.textContent='';layEl.textContent='';layTexts=[];
  if(layTicker){clearInterval(layTicker);layTicker=null}
  if(!L){bglEl.style.display='none';progEl.className='';progEl.style.transform='';progEl.style.borderRadius='';progEl.style.boxShadow='';return}
  bglEl.style.display='block';
  paintBg(bglEl,L.background);
  var p=L.program,s=Math.max(0.2,Math.min(1,p.size/100));
  if(s<1){
    progEl.className='boxed';
    progEl.style.transform='translate('+(p.x*W()/100)+'px,'+(p.y*H()/100)+'px) scale('+s+')';
    progEl.style.borderRadius=(p.radius*H()/100)+'px';
    var bw=p.border>0?Math.max(1,p.border*H()/1080/s):0,sh=[];
    if(bw)sh.push('0 0 0 '+bw+'px '+p.borderColor);
    if(p.shadow)sh.push('0 '+(H()*0.02/s)+'px '+(H()*0.05/s)+'px rgba(0,0,0,.55)');
    progEl.style.boxShadow=sh.join(',');
  }else{progEl.className='';progEl.style.transform='';progEl.style.borderRadius='';progEl.style.boxShadow=''}
  L.layers.forEach(function(x){
    var d=el('div','left:'+x.x+'%;top:'+x.y+'%;width:'+x.w+'%;height:'+x.h+'%;opacity:'+(x.opacity/100),layEl);d.className='ly';
    if(x.kind==='image'){if(x.assetId){var i=el('img','width:100%;height:100%;object-fit:'+(x.fit==='cover'?'cover':'contain'),d);i.src=mediaUrl(x.assetId)}return}
    d.style.justifyContent=x.align==='left'?'flex-start':x.align==='right'?'flex-end':'center';
    var t=el('div','max-width:100%;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.15;text-align:'+x.align+';font-family:"'+String(x.font).replace(/["\\\\<>]/g,'')+'","Segoe UI",system-ui,sans-serif;font-size:'+(x.size*H()/100)+'px;color:'+x.color+';font-weight:'+(x.bold?700:400)+(x.shadow?';text-shadow:0 2px 10px rgba(0,0,0,.7)':'')+(x.plate?';background:'+x.plateColor+';padding:.15em .5em;border-radius:.2em':''),d);
    layTexts.push({el:t,text:x.text});
  });
  tickLayout();
  if(layTexts.some(function(x){return /\\{(time|date)\\}/i.test(x.text)}))layTicker=setInterval(tickLayout,1000);
}
// ---- Round 145: the countdown screen (shared/streamCountdown.ts): background, caption, the big time with its movement and ring.
var cdEl=document.getElementById('cd'),cdSig='',cdData=null,cdAt=0,cdShown='',cdForm='',cdCap=null,cdHold=null,cdTime=null,cdArc=null,cdTicker=null;
var CD_PER_SECOND=${JSON.stringify(PER_SECOND)};
// Round 146: a countdown with a design (built-in, premium, live or your own) is drawn by LeurCast's own countdown code in a frame
// (/stream-countdown), the same code as the projector's, so the stream shows the design. Until the frame has loaded, and on a phone's
// small live screen, the plain look below is drawn instead.
var cdFrame=null,cdFrameReady=false,cdFrameSig='',cdFrameMsg=null;
function postFrame(){if(cdFrame&&cdFrameReady&&cdFrameMsg&&cdFrame.contentWindow)cdFrame.contentWindow.postMessage(cdFrameMsg,location.origin)}
window.addEventListener('message',function(e){
  if(!cdFrame||e.source!==cdFrame.contentWindow||e.origin!==location.origin||!e.data||e.data.type!=='ready')return;
  cdFrameReady=true;postFrame();lastSig='';if(lastO)render(lastO);
});
function frameCountdown(c){
  if(!c||!c.design||phone){
    if(cdFrame&&cdFrameSig){
      cdFrameSig='';
      // Round 149: under a program transition the designed countdown fades out with it (a frame cannot be copied, see ptSnap).
      var f=cdFrame;
      if(ptFadeMs>0&&f.style.display==='block'&&f.animate){var fa=f.animate([{opacity:1},{opacity:0}],{duration:ptFadeMs,fill:'forwards',easing:'ease-in-out'});fa.onfinish=function(){if(!cdFrameSig){f.style.display='none';cdFrameMsg={type:'cd',d:null};postFrame()}fa.cancel()}}
      else{cdFrameMsg={type:'cd',d:null};postFrame();f.style.display='none'}
    }
    return false;
  }
  if(!cdFrame){cdFrame=document.createElement('iframe');cdFrame.id='cdf';cdFrame.title='Countdown';cdFrame.src='/stream-countdown?'+cred;cdEl.parentNode.insertBefore(cdFrame,cdEl.nextSibling)}
  var d=c.design,sig=JSON.stringify([d.cd,d.custom,d.motionDesigns,d.timerId,d.rt,fontSig,mrev]);
  if(sig!==cdFrameSig){cdFrameSig=sig;cdFrameMsg={type:'cd',d:d,offset:d.at-Date.now(),fonts:fontList,replaced:mrev};postFrame()}
  cdFrame.style.display=cdFrameReady?'block':'none';
  return cdFrameReady;
}
function drawCountdown(c){
  if(!cdEl)return;
  if(frameCountdown(c))c=null;
  if(!c){if(cdData||cdSig){cdEl.textContent='';cdEl.className='';cdEl.style.cssText='';cdSig='';cdData=null;cdShown='';cdForm=''}if(cdTicker){clearInterval(cdTicker);cdTicker=null}return}
  cdData=c;cdAt=Date.now();
  var camOn=!!(c.camera&&cdCam&&camState==='ok');
  var sig=JSON.stringify([c.bg,c.animateBlend,c.assetId,c.assetKind,c.motion,c.motionDesign||null,c.dim,c.font,c.color,c.bold,c.shadow,c.captionScale,c.timeScale,c.caption,camOn,W(),H()]);
  if(sig!==cdSig){cdSig=sig;buildCountdown(c,camOn)}
  if(!cdTicker)cdTicker=setInterval(tickCountdown,200);
  tickCountdown();
}
function buildCountdown(c,camOn){
  cdEl.textContent='';cdShown='';cdForm='';cdTime=null;cdArc=null;
  cdEl.className=c.animateBlend&&!camOn?'on cd-grad':'on';
  cdEl.style.background=camOn?'transparent':c.bg;cdEl.style.color=c.color;cdEl.style.fontFamily='"'+c.font+'","Segoe UI",system-ui,sans-serif';
  var fill='position:absolute;inset:0;width:100%;height:100%;object-fit:cover';
  if(c.motion){var L=el('div','position:absolute;inset:0;overflow:hidden',cdEl);motionInto(L,c.motion,c.motionDesign||null)}
  else if(c.assetId!==null){
    var vid=function(){var v=el('video',fill,cdEl);v.muted=true;v.loop=true;v.autoplay=true;v.playsInline=true;v.setAttribute('muted','');v.src=mediaUrl(c.assetId);return v};
    if(c.assetKind==='video')vid();
    else{var im=el('img',fill,cdEl);im.onerror=function(){if(c.assetKind)return;if(im.parentNode)im.parentNode.removeChild(im);var v=vid();if(cdEl.firstChild!==v)cdEl.insertBefore(v,cdEl.firstChild)};im.src=mediaUrl(c.assetId)}
  }
  if(c.dim>0&&(camOn||!c.camera))el('div','position:absolute;inset:0;background:rgba(0,0,0,'+(c.dim/100)+')',cdEl);
  var unit=H()/13,sh=c.shadow?'0 4px 18px rgba(0,0,0,0.65)':'none';
  var box=el('div','position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:'+(unit*0.4)+'px;text-align:center;padding:4%;box-sizing:border-box',cdEl);
  cdCap=el('div','font-size:'+Math.round(unit*0.9*c.captionScale/100)+'px;font-weight:'+(c.bold?700:400)+';text-shadow:'+sh+';line-height:1.15;white-space:pre-wrap',box);cdCap.textContent=c.caption;
  cdHold=el('div','position:relative;display:grid;place-items:center;flex-shrink:0',box);
}
function cdText(c,ms){
  if(c.mode==='clock')return c.clock;
  var neg=ms<0,t=Math.ceil(Math.abs(ms)/1000),h=Math.floor(t/3600),m=Math.floor((t%3600)/60),x=t%60,p=function(n){return (n<10?'0':'')+n};
  var b=h>0?h+':'+p(m)+':'+p(x):m+':'+p(x);return neg&&t>0?'-'+b:b;
}
function tickCountdown(){
  var c=cdData;if(!c||!cdHold)return;
  var now=Date.now(),ms=c.running?c.ms-(now-cdAt):c.ms;
  if(c.mode!=='clock'&&c.stopAtZero&&ms<0)ms=0;
  var ended=c.mode!=='clock'&&c.stopAtZero&&ms<=0&&c.started;
  var text=ended?c.endText:cdText(c,ms);
  var alert=c.finalAlert&&!ended&&c.mode!=='clock'&&ms>0&&ms<=10000;
  var anim=ended?'none':c.anim, ring=anim==='ring';
  var perSec=CD_PER_SECOND.indexOf(anim)>=0||alert;
  var second=c.mode==='clock'?Math.floor(now/1000):Math.ceil(ms/1000);
  var color=alert?'#ff4d4f':c.color;
  var Wd=W(),Hd=H(),unit=Hd/13,d=Math.min(Hd*0.62,Wd*0.5)*(c.timeScale/100);
  var size=ring?Math.round(d*(text.length>5?0.2:0.27)):Math.round(unit*(ended?2.2:4.6)*(c.timeScale/100));
  cdCap.style.display=c.caption&&!ended?'':'none';
  var form=[anim,alert,ended,ring,perSec?second:''].join('|');
  if(form!==cdForm){
    cdForm=form;cdHold.textContent='';cdArc=null;
    if(ring){
      cdHold.style.width=d+'px';cdHold.style.height=d+'px';
      var NS='http://www.w3.org/2000/svg',sv=document.createElementNS(NS,'svg'),st=Math.max(3,d*0.028),r=(d-st)/2,ci=2*Math.PI*r;
      sv.setAttribute('width',d);sv.setAttribute('height',d);sv.setAttribute('viewBox','0 0 '+d+' '+d);sv.style.cssText='position:absolute;inset:0;transform:rotate(-90deg)'+(c.shadow?';filter:drop-shadow(0 3px 10px rgba(0,0,0,.5))':'');
      var mk2=function(cls,op){var e=document.createElementNS(NS,'circle');e.setAttribute('cx',d/2);e.setAttribute('cy',d/2);e.setAttribute('r',r);e.setAttribute('fill','none');e.setAttribute('stroke',color);e.setAttribute('stroke-width',st);if(op)e.setAttribute('stroke-opacity',op);if(cls){e.setAttribute('class',cls);e.setAttribute('stroke-linecap','round');e.setAttribute('stroke-dasharray',ci)}sv.appendChild(e);return e};
      mk2('','0.22');cdArc=mk2('cd-ring-arc','');cdArc.dataset.c=ci;cdHold.appendChild(sv);
    } else {cdHold.style.width='';cdHold.style.height=''}
    cdTime=el('div','font-weight:'+(c.bold?800:500)+';text-shadow:'+(c.shadow?'0 4px 18px rgba(0,0,0,0.65)':'none')+';line-height:1;font-variant-numeric:tabular-nums;display:inline-block;position:relative;white-space:nowrap',cdHold);
    var cls=alert?'cd-alert':anim!=='none'&&anim!=='ring'?'cd-'+anim:'';if(cls)cdTime.className=cls;
  }
  cdTime.style.color=color;cdTime.style.fontSize=size+'px';
  if(cdTime.textContent!==text)cdTime.textContent=text;
  if(cdArc){
    var left=c.mode==='duration'?Math.max(0,Math.min(1,ms/(c.durationSec*1000))):c.mode==='toTime'?(ms<=0?0:((ms-1)%60000)/60000):1-(now%60000)/60000;
    cdArc.setAttribute('stroke-dashoffset',Number(cdArc.dataset.c)*(1-left));
  }
}
// Round 173: announcement loops. Each keeps its own box between redraws (the page redraws its props every time a clock ticks), so a slide's
// video or moving background plays on. The turn is worked out from the clock, as on the audience screen: both show the same slide.
var shows={};
function showTurn(s){
  clearTimeout(s.timer);
  var n=s.slides?s.slides.length:0;if(!n||!s.box.isConnected)return;
  var ms=Math.max(1,s.sec)*1000,now=Date.now(),i=Math.floor(now/ms)%n,w=s.box.clientWidth,h=s.box.clientHeight,sig=i+'|'+w+'|'+h;
  if(sig!==s.sig&&w&&h){
    // Built at the size of a full screen of the box's shape, then scaled into it: it looks as it does when shown full screen.
    var fh=Math.round(1920*h/w),oW=W,oH=H,oL=layoutA,old=s.box.firstChild,next=null;
    W=function(){return 1920};H=function(){return fh};layoutA=null;
    try{next=build(s.slides[i])}catch(e){}
    W=oW;H=oH;layoutA=oL;
    if(next){
      var sc=el('div','position:absolute;left:0;top:0;width:1920px;height:'+fh+'px;transform-origin:0 0;transform:scale('+(w/1920)+')',null);sc.appendChild(next);
      var f=el('div','position:absolute;inset:0;overflow:hidden',s.box);f.appendChild(sc);
      if(old&&f.animate){f.animate([{opacity:0},{opacity:1}],{duration:800,easing:'ease'});setTimeout(function(){if(old.parentNode)old.parentNode.removeChild(old)},850)}
      else if(old)old.parentNode.removeChild(old);
    }
    s.sig=sig;
  }
  if(n>1)s.timer=setTimeout(function(){showTurn(s)},ms-Date.now()%ms+15);
}
function drawShow(p,z){
  var s=shows[p.id],k=p.show.id+'|'+p.show.rev;
  if(!s){s=shows[p.id]={box:el('div',null,propsEl),slides:null,k:''};s.box.className='prop show'}
  s.used=1;s.sec=p.show.sec;
  s.box.style.cssText='left:'+p.x+'%;top:'+p.y+'%;width:'+p.w+'%;height:'+p.h+'%;opacity:'+(p.opacity/100)+';overflow:hidden;z-index:'+z;
  if(s.k!==k){
    s.k=k;
    fetch('/api/output/slideshow?id='+p.show.id+'&'+cred).then(function(r){return r.ok?r.json():null}).then(function(j){
      if(shows[p.id]!==s||s.k!==k)return;
      if(!j){s.k='';return}
      s.slides=j.slides;s.sig='';showTurn(s);
    }).catch(function(){if(s.k===k)s.k=''});
  } else showTurn(s);
}
function drawProps(list){
  Array.prototype.slice.call(propsEl.childNodes).forEach(function(n){if(!n.classList||!n.classList.contains('show'))propsEl.removeChild(n)});
  Object.keys(shows).forEach(function(id){shows[id].used=0});
  var anyShow=list.some(function(p){return p.show});
  propsEl.style.isolation=anyShow?'isolate':'';
  list.forEach(function(p,z){
    if(p.kind==='slideshow'){if(p.show)drawShow(p,z);return}
    var b=el('div','left:'+p.x+'%;top:'+p.y+'%;width:'+p.w+'%;height:'+p.h+'%;opacity:'+(p.opacity/100)+';color:'+p.color+';font-size:'+Math.round(SH()/13*p.fontScale/100)+'px'+(anyShow?';z-index:'+z:''),propsEl);b.className='prop';
    if(p.kind==='image'){if(p.assetId){var im=el('img','width:100%;height:100%;object-fit:contain',b);im.src=mediaUrl(p.assetId)}return}
    if(p.kind==='lowerThird'){
      b.style.alignItems='flex-end';b.style.justifyContent='flex-start';
      var lt=el('div',null,b);lt.className='lt';
      el('div','width:.14em;flex:none;background:'+(p.accent||'#3aa6ff'),lt);
      var tx=el('div','padding:.28em .6em',lt);
      var l1=el('div','font-weight:700;line-height:1.15;white-space:pre-wrap',tx);l1.textContent=p.text;
      if(p.text2){var l2=el('div','font-size:.6em;font-weight:500;margin-top:.08em;color:'+(p.accent||'#3aa6ff'),tx);l2.textContent=p.text2}
      return;
    }
    if(p.kind==='scoreboard'){
      var sb=el('div','border-top:.06em solid '+(p.accent||'#facc15'),b);sb.className='sb';
      var teams=p.teams||[],half=Math.ceil(teams.length/2);
      function team(t){var d=el('div',null,sb);d.className='tm';el('span','width:.22em;align-self:stretch;border-radius:3px;background:'+t.color,d);var n=el('span','font-size:.62em;font-weight:700;text-transform:uppercase;letter-spacing:.04em;white-space:nowrap',d);n.textContent=t.name;var s=el('span','font-weight:800;font-variant-numeric:tabular-nums;min-width:1.1em;text-align:center',d);s.textContent=String(t.score)}
      teams.slice(0,half).forEach(team);
      if(p.clock||p.period){var m=el('div',null,sb);m.className='mid';if(p.clock){var c=el('span','font-size:.7em;font-weight:700;font-variant-numeric:tabular-nums',m);c.textContent=p.clock}if(p.period){var pr=el('span','font-size:.42em;font-weight:600;opacity:.8;text-transform:uppercase',m);pr.textContent=p.period}}
      teams.slice(half).forEach(team);
      return;
    }
    var t=el('div',null,b);t.className='pt';t.textContent=p.text;
  });
  Object.keys(shows).forEach(function(id){var s=shows[id];if(!s.used){clearTimeout(s.timer);if(s.box.parentNode)s.box.parentNode.removeChild(s.box);delete shows[id]}});
}
function connect(){
  var es=new EventSource('/api/output/events?'+cred);
  es.onmessage=function(ev){try{render(JSON.parse(ev.data))}catch(e){}};
  es.onerror=function(){es.close();setTimeout(connect,2000)};
}
// Words are sized from the window's height: a new size (a phone turned sideways) draws the slide again.
var rsT=null;window.addEventListener('resize',function(){clearTimeout(rsT);rsT=setTimeout(function(){lastSig='';if(lastO){var t=lastO.transition;lastO.transition={type:t.type,ms:t.ms,cut:true};render(lastO);lastO.transition=t}},120)});
connect();
})();`

/**
 * Round 123: the stream's sound tap, run on the audio thread (an AudioWorklet), served as /output/sound-tap.js: the page's security
 * rules let scripts run only with the page's nonce, which a worklet cannot carry, so exactly this one file is allowed besides.
 * Stereo, interleaved, 1024 samples per message (the buffer is handed over, not copied). A missing input (nothing playing) is
 * sent as silence, so the stream's sound never has holes.
 */
export const SOUND_TAP_JS = `class T extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(2048);this.n=0}
process(ins){var i=ins[0],L=i&&i[0],R=i&&(i[1]||i[0]),k=L?L.length:128,b=this.b,n=this.n;
for(var j=0;j<k;j++){b[n++]=L?L[j]:0;b[n++]=R?R[j]:0;if(n===2048){this.port.postMessage(b,[b.buffer]);b=this.b=new Float32Array(2048);n=0}}
this.n=n;return true}}
registerProcessor('leurcast-tap',T)
`

export function outputPage(nonce: string): string {
  return `${HEAD('LeurCast output', nonce, OUTPUT_CSS)}<body>
<div id="bgl"></div><div id="prog"><div id="cbg"></div><div id="stage"><div id="slides"></div><div id="fg"></div><div id="cam"></div><div id="cam2"></div></div><div id="cd"></div></div><div id="lay"></div><div id="props"></div><div id="msgs"></div>
<div id="cap"><div class="line"></div></div><div id="black"></div>
<script nonce="${nonce}">${OUTPUT_JS}</script></body></html>`
}


// ---------------------------------------------------------------- Stage display (tablets for the band and speaker)

const STAGE_CSS = `
html,body{margin:0;height:100%;overflow:hidden;background:#000;color:#fff;font-family:"Segoe UI",system-ui,sans-serif;font-feature-settings:'cv11','ss01'}
#root{position:absolute;inset:0}
.box{position:absolute;box-sizing:border-box;overflow:hidden}
.fit{width:100%;height:100%;overflow:hidden;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.15;display:flex;align-items:center}
.fit>span{width:100%}
.cap{flex:none;font-weight:700;letter-spacing:1px}
.col{display:flex;flex-direction:column;width:100%;height:100%}
.col>.body{flex:1;min-height:0}
.big{border:.4vmin solid #fff;border-radius:2vmin;padding:1% 2%;z-index:6}
.flash{animation:flash 1s linear infinite}
@keyframes flash{0%,49%{background-color:#c2410c}50%,100%{background-color:#111827}}
@media (prefers-reduced-motion:reduce){.flash{animation:none}}
.ticker{display:inline-block;white-space:nowrap;font-weight:700;animation:ticker 14s linear infinite}
@keyframes ticker{from{transform:translateX(100%)}to{transform:translateX(-100%)}}
#idle{position:absolute;left:0;right:0;bottom:2%;text-align:center;color:#5c6680;display:none}
#st{position:absolute;left:10px;top:10px;z-index:9;display:flex;align-items:center;gap:7px;padding:5px 11px;border-radius:999px;background:rgba(10,14,20,.82);color:#cfd8e3;font-size:13px;transition:opacity .6s}
#st i{width:8px;height:8px;border-radius:50%;background:#e5a50a}#st.ok i{background:#30a46c}#st.bad{color:#ffb4b4}#st.bad i{background:#e5484d}#st.ok.quiet{opacity:0}
#mroot{position:absolute;inset:0;pointer-events:none;z-index:2}#mroot iframe{pointer-events:auto}
#hint{position:absolute;right:8px;top:6px;font-size:12px;color:#5c6680;opacity:.7}
.framed{border:2px solid;border-radius:10px;padding:1.2% 2% 2.2%}
.fcap{position:absolute;left:50%;bottom:0;transform:translate(-50%,55%);padding:0 .7em;font-weight:800;letter-spacing:.12em;white-space:nowrap;line-height:1}
.song{width:100%;height:100%;overflow:hidden;column-gap:1.2em;column-fill:auto;line-height:1.18;overflow-wrap:anywhere}.song>div{break-inside:avoid;padding:.15em .4em .25em;margin-bottom:.3em;border-left:.16em solid transparent;opacity:.72}.song>div.on{border-color:#3aa6ff;background:rgba(58,166,255,.16);opacity:1}.song b{display:block;font-size:.62em;letter-spacing:.04em;color:#9aa4b8}.song .live>b{color:#3aa6ff}.song p{margin:0;white-space:pre-wrap}.song .on p{opacity:.75}.song .on p.now{opacity:1;color:#fff}
#cm{position:absolute;right:8px;bottom:8px;z-index:5;font-size:14px;padding:8px 12px;border-radius:8px;border:1px solid #394150;background:#161b26;color:#e6e9f0}`

const STAGE_JS = `
(function(){
var key=new URLSearchParams(location.search).get('key')||'';
${KEEP_AWAKE_JS}
keepAwake();
var root=document.getElementById('root'), idle=document.getElementById('idle'), last='', current=null;
// Round 40: pictures, videos and web pages on air sit in their own layer, kept between redraws (the words redraw every second for
// the clock; a video or web page must not restart each time). A video item follows the audience screen's position.
var mroot=document.getElementById('mroot'), mnodes={};
function msig(m){return m.kind+':'+(m.kind==='web'?m.url:m.assetId)}
function mediaSrc(id){return '/media/'+id+'?key='+encodeURIComponent(key)}
// Round 195: a web page is the audience screen's own page as a picture, so the tablet shows the page the audience is on. It asks for the
// next picture and is answered when there is one. Only while no audience screen is open does the tablet load the page itself.
function webPic(n,hold,m){
  var im=mk('img','position:absolute;inset:0;width:100%;height:100%;object-fit:contain;display:none',null),seen='',own=null;im.alt='';hold.style.background='#0b1220';
  var card=mk('div','color:#cbd5e1;font-size:4vh;text-align:center;padding:4%',hold);card.textContent='Web page · '+m.label;hold.appendChild(im);
  function later(ms){n._t=setTimeout(ask,ms)}
  function ask(){
    if(!n.isConnected)return;
    n._stop=window.AbortController?new AbortController():null;
    fetch('/api/stage/web.jpg?key='+encodeURIComponent(key)+'&n='+seen,{cache:'no-store',signal:n._stop?n._stop.signal:undefined}).then(function(r){
      if(r.status===200){var s=r.headers.get('X-Picture')||'';return r.blob().then(function(b){show(b,s)})}
      if(r.status===204)return later(50);
      if(r.status===404&&!own){im.style.display='none';seen='';own=mk('iframe','position:absolute;inset:0;width:100%;height:100%;border:0;background:#fff',hold);own.setAttribute('sandbox','allow-scripts allow-same-origin allow-presentation');own.setAttribute('referrerpolicy','strict-origin-when-cross-origin');own.setAttribute('allow','autoplay; fullscreen; encrypted-media');own.title=m.label;own.src=m.url}
      later(3000);
    }).catch(function(){if(n.isConnected)later(3000)});
  }
  function show(b,s){
    var f=new FileReader();
    f.onerror=function(){later(1000)};
    f.onload=function(){var t=new Image();t.onerror=function(){later(1000)};
      t.onload=function(){if(!n.isConnected)return;seen=s;im.src=t.src;im.style.display='block';card.style.display='none';if(own){own.remove();own=null}later(90)};t.src=f.result};
    f.readAsDataURL(b);
  }
  ask();
}
function drawMedia(p){
  var keep={};
  p.items.forEach(function(it){
    if(!it.media)return;var m=it.media,id=it.id+'|'+msig(m),n=mnodes[id];keep[id]=1;
    if(!n){
      n=mk('div','position:absolute',mroot);
      var hold=mk('div','position:absolute;overflow:hidden;display:grid;place-items:center;inset:0',n),inner;
      if(m.kind==='image'){inner=mk('img','width:100%;height:100%;object-fit:'+(m.fit||'contain'),hold);inner.src=mediaSrc(m.assetId);inner.alt=''}
      else if(m.kind==='video'){inner=mk('video','width:100%;height:100%;object-fit:contain;background:#000',hold);inner.muted=true;inner.playsInline=true;inner.setAttribute('playsinline','');inner.autoplay=true;inner.loop=!!m.loop;inner.src=mediaSrc(m.assetId)}
      else{webPic(n,hold,m)}
      n._inner=inner;n._hold=hold;mnodes[id]=n;
    }
    n.style.left=it.x+'%';n.style.top=it.y+'%';n.style.width=it.w+'%';n.style.height=it.h+'%';
    n._hold.style.inset=it.frame?'2% 3% 4% 3%':'0'; // each time: the same picture may move into a framed layout
    if(m.kind==='video'){var v=n._inner;
      if(m.positionSec!==null&&isFinite(v.duration)&&Math.abs(v.currentTime-m.positionSec)>1.5)try{v.currentTime=m.positionSec+0.5}catch(e){}
      if(m.playing&&v.paused)v.play().catch(function(){});if(!m.playing&&!v.paused)v.pause();
      v.onloadedmetadata=function(){if(m.positionSec)try{v.currentTime=m.positionSec+0.5}catch(e){}};
    }
  });
  Object.keys(mnodes).forEach(function(id){if(!keep[id]){var n=mnodes[id];if(n._inner&&n._inner.pause)try{n._inner.pause();n._inner.removeAttribute('src');n._inner.load()}catch(e){};clearTimeout(n._t);if(n._stop)n._stop.abort();n.remove();delete mnodes[id]}});
}
function mk(tag,css,parent){var e=document.createElement(tag);if(css)e.style.cssText=css;if(parent)parent.appendChild(e);return e}
function justify(a){return a==='left'?'flex-start':a==='right'?'flex-end':'center'}
function fit(box,px){
  var size=Math.max(10,Math.round(px));box.style.fontSize=size+'px';
  for(var i=0;i<40&&size>10&&(box.scrollHeight>box.clientHeight+1||box.scrollWidth>box.clientWidth+1);i++){size=Math.max(10,Math.floor(size*0.93));box.style.fontSize=size+'px'}
}
// Round 190: the whole song in two columns (one on an upright box), as large as fits; the part being sung is marked.
function drawSong(it,host){
  var s=it.song,d=mk('div','color:'+it.color+';font-weight:'+(it.bold?700:400),host);d.className='song';d.style.columnCount=host.clientWidth<host.clientHeight*0.9?1:2;
  s.parts.forEach(function(p,i){
    var q=mk('div',null,d),w=i===s.words;q.className=(i===s.part?'live ':'')+(w||i===s.part?'on':'');
    if(p.label)mk('b',null,q).textContent=p.label.toUpperCase();
    p.slides.forEach(function(t,n){var l=mk('p',null,q);l.textContent=t;if(w&&n===s.slide)l.className='now'});
  });
  return d;
}
function fitSong(d,px){
  function over(){return d.scrollWidth>d.clientWidth+1||d.scrollHeight>d.clientHeight+1}
  var lo=8,hi=Math.max(9,Math.round(px));d.style.fontSize=hi+'px';if(!over())return;
  while(hi-lo>1){var m=(lo+hi)>>1;d.style.fontSize=m+'px';if(over())hi=m;else lo=m}
  d.style.fontSize=lo+'px';
}
function draw(p){
  var H=window.innerHeight, base=H/13, fits=[], songs=[];
  document.body.style.background=p.background;
  root.textContent='';
  p.items.forEach(function(it){
    if(!it.text&&!it.caption&&!it.frame&&!it.media&&!it.song)return;
    var box=mk('div','left:'+it.x+'%;top:'+it.y+'%;width:'+it.w+'%;height:'+it.h+'%'+(it.fill?';background:'+it.fill+';padding:0 2%':''),root);box.className='box';
    var size=base*it.sizePct/100, host=box;
    if(it.over)box.className='box big'+(it.over==='flash'?' flash':'');
    if(it.frame){
      // The outline and its caption sit outside the clipped box, so the caption can cut into the line.
      box.style.overflow='visible';var fr=mk('div','position:absolute;inset:0;border-color:'+it.frame.color,box);fr.className='framed';
      var fc=mk('div','color:'+it.frame.color+';background:'+p.background+';font-size:'+Math.max(9,Math.round(base*0.32))+'px',box);fc.className='fcap';fc.textContent=it.frame.caption;
      host=mk('div','position:absolute;inset:0;overflow:hidden;padding:2% 3% 4%;box-sizing:border-box;display:flex',box);
      if(!it.text&&!it.caption&&!it.song)return;
    }
    if(it.song){songs.push([drawSong(it,host),size]);return}
    if(it.caption){
      host=mk('div',null,box);host.className='col';
      var c=mk('div','font-size:'+Math.max(10,size*0.45)+'px;color:#7f8aa3',host);c.className='cap';c.textContent=it.caption;
      var body=mk('div',null,host);body.className='body';host=body;
    }
    if(it.scroll){
      var t=mk('div','width:100%;height:100%;display:flex;align-items:center;overflow:hidden',host);
      var s=mk('span','font-size:'+size+'px;color:'+it.color,t);s.className='ticker';s.textContent=it.text;return;
    }
    var f=mk('div','color:'+it.color+';font-weight:'+(it.bold?700:400)+';text-align:'+it.align+';justify-content:'+justify(it.align)+(it.mono?';font-family:ui-monospace,Menlo,Consolas,\"Courier New\",monospace;white-space:pre;overflow-wrap:normal':''),host);f.className='fit';
    var sp=mk('span',null,f);sp.textContent=(it.mono&&it.alt&&modeOf(it)==='numbers')?it.alt:it.text;fits.push([f,size]);
    if(it.zoom&&it.zoom.scale>1){f.style.transform='scale('+it.zoom.scale+')';f.style.transformOrigin=it.zoom.x+'% '+it.zoom.y+'%'}
  });
  fits.forEach(function(x){fit(x[0],x[1])});
  songs.forEach(function(x){fitSong(x[0],x[1])});
  drawMedia(p);
  syncCm(p);
  idle.style.display=p.hasLive?'none':'block';idle.style.fontSize=(base*0.5)+'px';
}
var chordPick=null;try{var cp=localStorage.getItem('chordMode');chordPick=(cp==='numbers'||cp==='letters')?cp:null}catch(e){}
function modeOf(it){return chordPick||it.pref||'letters'} // this tablet's own choice wins, else what the song asks for
function setChordMode(m){chordPick=m;try{localStorage.setItem('chordMode',m)}catch(e){}if(current)draw(current)}
window.setChordMode=setChordMode;
var cmBtn=document.getElementById('cm');
function firstChords(p){for(var i=0;i<p.items.length;i++){if(p.items[i].mono&&p.items[i].alt)return p.items[i]}return null}
cmBtn.addEventListener('click',function(ev){ev.stopPropagation();var f=current&&firstChords(current);setChordMode(f&&modeOf(f)==='numbers'?'letters':'numbers')});
function syncCm(p){var f=firstChords(p);cmBtn.hidden=!f;cmBtn.textContent='Chords: '+(f&&modeOf(f)==='numbers'?'Numbers':'Letters')}
function render(p){var j=JSON.stringify(p);if(j===last)return;last=j;current=p;draw(p)}
window.addEventListener('resize',function(){if(current)draw(current)});
document.addEventListener('click',function(){var d=document.documentElement;if(!document.fullscreenElement&&d.requestFullscreen)d.requestFullscreen().catch(function(){});document.getElementById('hint').style.display='none'});
// Connection status (round 41): green when connected (it fades after a few seconds), amber while it reconnects, red
// when the address is no longer valid (the operator made a new key), so the tablet knows to scan the new QR code.
var st=document.getElementById('st'), stTx=st.querySelector('span'), quietT=0;
function status(k,t){st.className=k;stTx.textContent=t;clearTimeout(quietT);if(k==='ok')quietT=setTimeout(function(){st.classList.add('quiet')},4000)}
function connect(){
  var es=new EventSource('/api/stage/events?key='+encodeURIComponent(key));
  es.onopen=function(){status('ok','Connected to LeurCast')};
  es.onmessage=function(ev){if(st.className.indexOf('ok')<0)status('ok','Connected to LeurCast');try{render(JSON.parse(ev.data))}catch(e){}};
  es.onerror=function(){es.close();
    fetch(location.pathname+location.search,{method:'HEAD',cache:'no-store'}).then(function(r){
      if(r.status===404){status('bad','This address has expired. Scan the new QR code on the LeurCast computer.');setTimeout(connect,10000)}
      else{status('','Reconnecting to LeurCast…');setTimeout(connect,2000)}
    },function(){status('','Reconnecting to LeurCast… (is this tablet on the same Wi-Fi?)');setTimeout(connect,2000)})};
}
status('','Connecting to LeurCast…');
connect();
})();`

export function stagePage(nonce: string): string {
  return `${HEAD('LeurCast stage display', nonce, STAGE_CSS)}<body>
<div id="root"></div><div id="mroot"></div><div id="idle">Nothing is live yet</div><div id="hint">Tap for full screen</div><div id="st" role="status" aria-live="polite"><i></i><span></span></div><button id="cm" hidden>Chords: Letters</button>
<script nonce="${nonce}">${STAGE_JS}</script></body></html>`
}

// ---------------------------------------------------------------- Remote (phone / tablet)

// The phone remote works like a small app: a header with who is signed in and whether LeurCast is live, a picture of the
// audience screen, and tabs along the bottom (Actions, Stage, Flow, Slides, Bible, Chat). Its colours come from the
// remote design (CSS variables written by remoteDesignCss).

const REMOTE_CSS = `
*{box-sizing:border-box}html,body{margin:0;background:var(--bg,#0f1419);color:var(--text,#e8edf2);font-family:system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-tap-highlight-color:transparent}body{overflow-wrap:anywhere}
button{font:inherit;color:inherit;border:0;border-radius:12px;background:var(--btn,#243040);padding:8px 10px;min-height:44px;touch-action:manipulation;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px}
button:active{filter:brightness(1.25);transform:scale(.98)}button:disabled{opacity:.4}
button.on{background:#2f6f4f;color:#fff}button.pre{box-shadow:inset 0 0 0 2px #2f6f4f}button.warn{background:#7a2b2b;color:#fff}button.go{background:var(--accent,#2a5db0);color:#fff;font-weight:700}
input,select,textarea{font:inherit;font-size:16px;color:var(--text);background:var(--card,#171e27);border:1px solid var(--border,#243040);border-radius:10px;padding:9px 10px;width:100%;min-width:0}
select{padding:8px 6px}
/* Round 209: the ready-made messages and how they look on the stage. */
.qopts{display:flex;flex-wrap:wrap;gap:6px 16px;align-items:center}.qready{display:flex;flex-wrap:wrap;gap:8px}.qopts[hidden],.qready[hidden]{display:none}.qready button{width:auto;flex:0 1 auto;max-width:100%;overflow-wrap:anywhere;text-align:left}
select.inline{width:auto;display:inline-block;padding:2px 6px;font-size:15px}
h1{font-size:15px;margin:14px 0 8px;color:var(--head);font-weight:600;letter-spacing:.04em;text-transform:uppercase}
#login{max-width:340px;margin:16vh auto 0;text-align:center;padding:0 16px}#login img{border-radius:14px}
#pin{font-size:28px;letter-spacing:.3em;text-align:center;border-width:2px;padding:14px}#err{color:#ff8a8a;min-height:1.4em;margin:8px 0}
.cwall{display:grid;gap:8px;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));font-size:13px}.cwall[hidden]{display:none}
.cw{border:2px solid var(--line,#2a3644);border-radius:12px;overflow:hidden;min-width:0;display:flex;flex-direction:column}.cw.on{border-color:var(--accent,#2a5db0)}.cw.air{border-color:#d92d20}
.cw .cp{position:relative;display:block;width:100%;aspect-ratio:16/9;min-height:0;padding:0;border:0;border-radius:0;background:#000;overflow:hidden}.cw .cp:disabled{opacity:1}
.cw img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}.cw img.mir{transform:scaleX(-1)}.cw.old img{opacity:.35}
.cw .cs{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:8px;font-size:12px;line-height:1.3;color:#fff;white-space:normal;text-align:center}
.cw .ct{position:absolute;left:6px;top:6px;background:#c4281c;color:#fff;font-size:11px;font-weight:700;border-radius:5px;padding:2px 6px}.cw .ct[hidden]{display:none}
.cw .cn{position:absolute;left:0;right:0;bottom:0;padding:3px 8px;background:rgba(0,0,0,.65);color:#fff;font-size:13px;font-weight:600;text-align:start;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cw .cf{border-radius:0;width:100%}
.full{width:100%}.muted{color:var(--muted,#8798a8);font-size:12px}.gap{margin-top:8px}.tight{margin-top:6px}
#app{min-height:100vh}
.ico{width:20px;height:20px;flex:none}
/* ---- Pinned on top of every tab: the header, the audience screen and one line of time (round 41) */
#pinned{position:sticky;top:0;z-index:6;background:var(--bg);box-shadow:0 6px 14px -10px rgba(0,0,0,.7)}
#top{display:flex;align-items:center;gap:8px;padding:calc(env(safe-area-inset-top) + 6px) 10px 6px}
#top img{width:26px;height:26px;border-radius:7px;flex:none}.grow{flex:1;min-width:0}
#hname{display:block;font-weight:800;font-size:14px;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#who{display:block;font-size:11px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.badge{flex:none;font-size:10px;font-weight:800;letter-spacing:.08em;padding:4px 8px;border-radius:99px;background:var(--btn);color:var(--muted);display:inline-flex;align-items:center;gap:5px;text-transform:uppercase}
.badge i{width:6px;height:6px;border-radius:50%;background:currentColor;display:block}
.badge.live{background:#d13438;color:#fff}.badge.live i{animation:pulse 1.4s infinite}.badge.black{background:#000;color:#fff;box-shadow:inset 0 0 0 1px #555}
@keyframes pulse{50%{opacity:.25}}
#gear{flex:none;min-height:34px;width:34px;padding:0;border-radius:10px;position:relative}#gear .ico{width:18px;height:18px}
[data-hold]{position:relative;overflow:hidden;-webkit-touch-callout:none;user-select:none;-webkit-user-select:none}[data-hold].holding::after{content:'';position:absolute;inset:0;background:currentColor;opacity:.28;transform-origin:left center;animation:holdfill 1s linear forwards;animation-delay:var(--hd,0ms);pointer-events:none}@keyframes holdfill{from{transform:scaleX(0)}to{transform:scaleX(1)}}
#reconn{position:fixed;left:10px;right:10px;top:calc(env(safe-area-inset-top) + 50px);z-index:9;background:#8a5a00;color:#fff;border-radius:12px;padding:8px 12px;font-size:13px;box-shadow:0 8px 20px rgba(0,0,0,.4)}#reconn[hidden]{display:none}#pic img.stale{filter:grayscale(.6) brightness(.8)}
#conn{position:absolute;right:2px;top:2px;width:7px;height:7px;border-radius:50%;background:#e5a50a}#conn.ok{background:#30a46c}
#dock{padding:0 10px 6px}
.pic{position:relative;aspect-ratio:16/9;border-radius:12px;overflow:hidden;background:#000;border:1px solid var(--border);margin:0 auto;height:min(calc((100vw - 20px) * .5625),26vh);max-width:100%}
.pic img,.pic iframe{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;border:0;pointer-events:none}
.pic iframe{background:#000}
.pic .fb{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;text-align:center;padding:12px;color:#fff;white-space:pre-wrap;font-size:14px;line-height:1.3;overflow:hidden}
.pic .sb{position:absolute;left:8px;top:8px;font-size:10px;font-weight:800;letter-spacing:.08em;background:rgba(0,0,0,.65);color:#fff;border-radius:7px;padding:3px 7px;z-index:2}
.pic .st{position:absolute;right:8px;top:8px;display:flex;gap:5px;z-index:2}.pic .st span{font-size:10px;font-weight:800;letter-spacing:.06em;border-radius:7px;padding:3px 7px;background:rgba(0,0,0,.65);color:#fff}
.pic .st span.red{background:#d13438}
.pic .cap{position:absolute;left:0;right:0;bottom:0;z-index:2;padding:14px 10px 6px;font-size:12px;font-weight:700;color:#fff;background:linear-gradient(transparent,rgba(0,0,0,.75));white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#dock.small .pic{display:none}
/* Double-tap anywhere (not on a button) fills the whole screen with the remote (round 43). */
html{touch-action:manipulation}
#fullhint{white-space:nowrap;position:fixed;left:50%;top:max(10px,env(safe-area-inset-top));transform:translateX(-50%);z-index:80;background:rgba(0,0,0,.78);color:#fff;border-radius:999px;padding:6px 14px;font-size:13px;pointer-events:none;transition:opacity .4s}
#fullhint.gone{opacity:0}
#timebar{display:flex;align-items:center;gap:6px;margin-top:6px;min-height:30px}
#clock{font-size:18px;font-weight:800;font-variant-numeric:tabular-nums;line-height:1;display:flex;align-items:center;gap:5px;flex:none}#clock .ico{width:16px;height:16px;color:var(--muted)}
.selapsed{display:inline-flex;align-items:center;gap:5px;padding:4px 8px;border-radius:8px;background:var(--btn);flex:none}.selapsed small{font-size:10px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}.selapsed b{font-size:14px;font-weight:800;font-variant-numeric:tabular-nums;line-height:1}
.selapsed.over{background:#d93f3f;color:#fff}.selapsed.over small{color:rgba(255,255,255,.85)}.selapsed.ended b{color:var(--muted)}.selapsed.soon{background:#1a7f45;color:#fff}.selapsed.soon small{color:rgba(255,255,255,.85)}
#ttimers{display:flex;gap:5px;overflow-x:auto;flex:1;min-width:0;scrollbar-width:none}#ttimers::-webkit-scrollbar{display:none}
#ttimers span{flex:none;font-size:12px;font-weight:700;border-radius:8px;padding:4px 7px;background:var(--btn);font-variant-numeric:tabular-nums;white-space:nowrap}#ttimers span.run{background:#1a7f45;color:#fff}#ttimers span.over{background:#d93f3f;color:#fff}
#shrink{flex:none;min-height:30px;width:30px;padding:0;border-radius:8px;margin-left:auto}#shrink .ico{width:16px;height:16px}
main{padding:8px 10px calc(84px + env(safe-area-inset-bottom))}
#tabs{position:fixed;left:0;right:0;bottom:0;z-index:6;display:flex;gap:2px;background:var(--card);border-top:1px solid var(--border);padding:4px 4px calc(4px + env(safe-area-inset-bottom))}
#tabs button{position:relative;flex:1;background:transparent;min-height:48px;padding:2px 0;border-radius:10px;flex-direction:column;gap:2px;font-size:10px;font-weight:700;color:var(--muted)}
#tabs button.cur{color:var(--text);color:color-mix(in srgb,var(--accent) 45%,var(--text));background:var(--btn)}#tabs svg{width:21px;height:21px}
#tabs .dot{position:absolute;top:3px;right:calc(50% - 18px);min-width:15px;height:15px;border-radius:8px;background:#d13438;color:#fff;font-size:9px;line-height:15px;padding:0 4px}
.ttl{margin:8px 2px 0;font-weight:700;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.nx{margin:2px 2px 0;font-size:12px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.h{font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--head);margin:12px 2px 6px;display:flex;align-items:center;gap:6px}.h .ico{width:14px;height:14px}
.card{background:var(--card);border:1px solid var(--border);border-radius:14px;padding:10px}
.g1{display:grid;grid-template-columns:minmax(0,1fr)}textarea{resize:vertical}.photos{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:6px;max-height:50vh;overflow:auto}.photos button{padding:0;aspect-ratio:16/9;overflow:hidden;position:relative}.photos img{width:100%;height:100%;object-fit:cover;display:block}.photos .play{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:30px;height:30px;border-radius:50%;background:rgba(0,0,0,.6);color:#fff;font-size:13px;line-height:30px;text-align:center}.photos .nm{position:absolute;left:0;right:0;bottom:0;padding:2px 4px;font-size:10px;background:rgba(0,0,0,.55);color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-align:left}.g2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px}.g3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.g4{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}.g5{display:grid;grid-template-columns:repeat(5,1fr);gap:6px}.g5 button{padding:0}
.row{display:grid;gap:6px;grid-template-columns:repeat(auto-fill,minmax(96px,1fr))}.row.two{grid-template-columns:1fr 1fr}.row.three{grid-template-columns:1fr 1fr 1fr}.row.four{grid-template-columns:repeat(4,1fr)}
.row button{min-height:40px;font-size:13px;padding:6px 8px}
.act{min-height:58px;font-size:15px;font-weight:800;flex-direction:column;gap:2px;color:#fff;border-radius:14px;padding:6px 8px;text-align:center;line-height:1.15}
.act .ico{width:22px;height:22px}
.act small{font-weight:600;font-size:10px;opacity:.85;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-transform:uppercase;letter-spacing:.04em}
.act.g{background:#1a7f45}.act.r{background:#d93f3f}.act.br{background:#8d5a2b}.act.bl{background:#2f6fdb}.act.n{background:var(--btn);color:var(--text)}
.act.sel{box-shadow:inset 0 0 0 3px rgba(255,255,255,.9)}.act.short{min-height:48px;font-size:13px;flex-direction:row;gap:8px}.act.short .ico{width:18px;height:18px}
.tool{min-height:52px;flex-direction:column;gap:3px;font-size:11px;font-weight:700;padding:6px 4px;border-radius:12px}.tool .ico{width:20px;height:20px}.tool.r{background:#d93f3f;color:#fff}.tool.br{background:#8d5a2b;color:#fff}.tool.sel{box-shadow:inset 0 0 0 2px rgba(255,255,255,.9)}
.zrow{display:grid;grid-template-columns:44px 1fr 44px;gap:6px;align-items:center}.zrow button{min-height:40px;padding:0}.zrow b{font-size:15px;font-variant-numeric:tabular-nums}
.list button{display:flex;align-items:center;justify-content:flex-start;gap:10px;width:100%;text-align:left;margin-bottom:6px;background:var(--card);border:1px solid var(--border);padding:8px 10px;min-height:48px}
.list button.cur{border-color:#e5484d;box-shadow:0 0 0 1px #e5484d}.list button.pick{border-color:var(--accent);box-shadow:0 0 0 1px var(--accent)}
.list .go2{flex:none;color:var(--muted)}.list .go2 .ico{width:18px;height:18px}
.num{flex:none;width:26px;height:26px;border-radius:8px;background:var(--btn);display:grid;place-items:center;font-weight:800;font-size:12px}
.cur .num{background:#d13438;color:#fff}
.fl{flex:1;min-width:0}.fl b{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:14px}.fl span{font-size:11px;color:var(--muted)}
.livetag{flex:none;font-size:9px;font-weight:800;letter-spacing:.08em;color:#fff;background:#d13438;border-radius:99px;padding:2px 7px}
.pvtag{flex:none;font-size:9px;font-weight:800;letter-spacing:.08em;color:#fff;background:var(--accent);border-radius:99px;padding:2px 7px}
/* Slides: real thumbnails, drawn like the screen */
#sendTo{margin-bottom:8px}.shead{display:grid;grid-template-columns:40px 1fr 40px;gap:6px;align-items:center;margin-bottom:8px}.shead button{min-height:38px;padding:0}.shead .ico{width:18px;height:18px}
.shead div{min-width:0;text-align:center}.shead b{display:block;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.shead span{font-size:11px;color:var(--muted)}
.slides{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;padding-bottom:64px}
.sl{display:block;padding:0;min-height:0;border-radius:10px;background:var(--card);border:1px solid var(--border);overflow:hidden;text-align:left}
.longs{flex:none;padding:2px 7px;border-radius:5px;background:#fbbf24;color:#000;font-size:11px;font-weight:700;line-height:1.35;white-space:nowrap}
.sl .th .long{position:absolute;left:5px;top:5px;z-index:2;padding:1px 6px;border-radius:5px;background:#fbbf24;color:#000;font-size:10px;font-weight:700;line-height:1.4}
.sl.nost .th{opacity:.45}.nostag{flex:none;font-size:9px;font-weight:700;color:var(--warn,#e0a030);white-space:nowrap}
.sl.cur{border-color:#e5484d;box-shadow:0 0 0 2px #e5484d}
.sl .th{position:relative;aspect-ratio:16/9;overflow:hidden;background:#000}
.sl .th .cdl{position:absolute;right:5px;bottom:5px;z-index:2;padding:2px 7px;border-radius:6px;background:rgba(0,0,0,.72);color:#fff;font-weight:700;font-variant-numeric:tabular-nums;font-size:13px}
${THUMB_CSS}
.sl .th .play{position:absolute;inset:0;display:grid;place-items:center;color:#fff}.sl .th .play .ico{width:30px;height:30px;filter:drop-shadow(0 2px 6px rgba(0,0,0,.6))}
.sl .meta{display:flex;align-items:center;gap:6px;padding:5px 7px}.sl .n{font-size:11px;font-weight:800;color:var(--muted)}.sl .lab{font-size:10px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:var(--head);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1}
.sl .tx{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;text-align:center;padding:8px;color:#fff;font-size:12px;line-height:1.25;white-space:pre-wrap;overflow:hidden}
#fpager{position:fixed;right:12px;bottom:calc(68px + env(safe-area-inset-bottom));z-index:5;display:flex;gap:8px}
#fpager button{width:52px;height:52px;min-height:0;padding:0;border-radius:50%;background:#1a7f45;color:#fff;box-shadow:0 6px 18px rgba(0,0,0,.4)}#fpager .ico{width:24px;height:24px}
/* Chat */
.chathead{display:flex;align-items:center;gap:8px;margin-bottom:8px}.chathead b{flex:1;font-size:15px}.chathead .ci{width:30px;height:30px;border-radius:9px;background:var(--accent);color:#fff;display:grid;place-items:center}.chathead .ci .ico{width:17px;height:17px}
#chatlog{min-height:24vh;max-height:40vh;overflow:auto;padding:2px}
.bub{max-width:82%;width:fit-content;padding:7px 11px;border-radius:14px;margin:5px 0;background:var(--btn);font-size:14px;line-height:1.3;word-break:break-word}
.bub b{display:block;font-size:10px;opacity:.75;margin-bottom:2px}.bub.me{margin-left:auto;background:var(--accent);color:#fff}
.empty{text-align:center;padding:20px 10px;color:var(--muted);font-size:13px}.empty b{display:block;color:var(--text);font-size:15px;margin-bottom:4px}
.chips{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0;padding:0}.chips::-webkit-scrollbar{display:none}
.chips button{flex:none;min-height:32px;padding:4px 11px;border-radius:99px;font-size:12px;white-space:nowrap;background:var(--card);border:1px solid var(--border)}
.sendrow{display:flex;gap:6px}.sendrow button{flex:none;width:44px;padding:0}#bver{width:92px;flex:none}#cname{width:32%;flex:none}
.act.short .lw{display:flex;flex-direction:column;align-items:flex-start;min-width:0}
/* Stage */
.snow{white-space:pre-wrap;font-size:22px;line-height:1.3;font-weight:600}.snext{white-space:pre-wrap;font-size:15px;line-height:1.3;color:var(--muted)}
.notes{background:#3a3318;border-color:#6b5b1e;color:#fff4c2;white-space:pre-wrap;font-size:16px;line-height:1.4}
.lab2{font-size:10px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--head);margin-bottom:5px;display:flex;align-items:center;gap:5px}.lab2 .nw{flex:none;white-space:nowrap}.lab2>span{min-width:0}.lab2 .ico{width:13px;height:13px}
.clicker{position:sticky;bottom:calc(60px + env(safe-area-inset-bottom));margin-top:10px;padding:6px 0;background:var(--bg);box-shadow:0 -12px 16px -8px var(--bg)}.act span{max-width:100%}
#sheet{position:fixed;inset:0;z-index:9;background:rgba(0,0,0,.55);display:flex;align-items:flex-end}
#sheet .card{width:100%;border-radius:18px 18px 0 0;padding:14px 14px calc(18px + env(safe-area-inset-bottom))}
/* Bible: the passage as verses; the one picked for Preview in the accent colour, the ones on the output in red with a Bible mark */
.verse{display:block;width:100%;text-align:left;margin:0 0 4px;padding:7px 9px;border-radius:10px;background:transparent;border:1px solid transparent;line-height:1.4;font-size:14px;min-height:0}
.verse sup{color:var(--muted);font-weight:700;margin-right:4px}
.verse.pick{background:rgba(42,93,176,.18);border-color:var(--accent)}.verse.pick sup{color:var(--accent)}
.verse.live{background:rgba(229,72,77,.14);border-color:#e5484d}.verse .vb{display:inline-flex;vertical-align:-2px;color:#e5484d;margin-right:4px}.verse .vb .ico{width:14px;height:14px}
.bnow{display:flex;align-items:center;gap:6px;font-size:12px;padding:6px 9px;border-radius:10px;background:rgba(229,72,77,.14);color:var(--text);margin-top:8px}.bnow .ico{width:15px;height:15px;color:#e5484d}
.bacts{position:sticky;bottom:calc(60px + env(safe-area-inset-bottom));padding:6px 0;background:var(--bg);z-index:2}
@media (max-height:560px){.bacts{position:static}.pic .sb{display:none}.pic .cap{font-size:10px;padding:8px 6px 3px}}
.hit{display:block;width:100%;text-align:left;margin-bottom:6px;background:var(--card);border:1px solid var(--border);font-size:13px}.hit b{display:block;font-size:11px;color:var(--head)}
#sermontext{white-space:pre-wrap;font-size:17px;line-height:1.45;padding:10px;border-radius:12px;background:rgba(127,127,127,.12);max-height:50vh;overflow:auto}#sermonpage{opacity:.7;margin:-4px 0 6px}
.hold{touch-action:none;user-select:none;-webkit-user-select:none}
.tag{display:inline-block;font-size:11px;padding:1px 7px;border-radius:99px;background:var(--btn);margin-right:6px}
#flash{position:fixed;left:10px;right:10px;top:calc(env(safe-area-inset-top) + 50px);z-index:8;background:#7a2b2b;color:#fff;border:0;padding:8px 12px;font-size:14px;box-shadow:0 8px 20px rgba(0,0,0,.4)}#flash.ok{background:#1f7a4d}
input[type=range]{padding:0;border:0;height:30px;background:transparent}
@media (min-width:600px){main,#dock,#top{max-width:760px;margin-left:auto;margin-right:auto}}
[hidden]{display:none !important}.deny{display:none !important}`

// Small line icons (24×24, drawn with the text colour).
export const svg = (d: string): string => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`
export const ICONS = {
  actions: svg('<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/>'),
  stage: svg('<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>'),
  flow: svg('<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>'),
  slides: svg('<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>'),
  bible: svg('<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M12 7v6M9 10h6"/>'),
  chat: svg('<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M8 9h8M8 13h5"/>'),
  gear: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  send: svg('<path d="m22 2-7 20-4-9-9-4z"/><path d="M22 2 11 13"/>'),
  left: svg('<path d="m15 18-6-6 6-6"/>'),
  globe: svg('<circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>'),
  pointer: svg('<path d="m4 4 7.07 17 2.51-7.39L21 11.07z"/>'),
  right: svg('<path d="m9 18 6-6-6-6"/>'),
  up: svg('<path d="m18 15-6-6-6 6"/>'),
  down: svg('<path d="m6 9 6 6 6-6"/>'),
  skipBack: svg('<path d="M19 20 9 12l10-8z"/><path d="M5 19V5"/>'),
  skipFwd: svg('<path d="m5 4 10 8-10 8z"/><path d="M19 5v14"/>'),
  blank: svg('<path d="M17 17H4a2 2 0 0 1-2-2V5c0-1.5 1-2 1-2"/><path d="M22 15V5a2 2 0 0 0-2-2H9"/><path d="M8 21h8M12 17v4"/><path d="m2 2 20 20"/>'),
  screen: svg('<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>'),
  hideText: svg('<path d="M9.9 9.9a3 3 0 1 0 4.2 4.2"/><path d="M10.7 5.1A10.4 10.4 0 0 1 12 5c7 0 10 7 10 7a13.2 13.2 0 0 1-1.7 2.7"/><path d="M6.6 6.6A13.5 13.5 0 0 0 2 12s3 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/><path d="m2 2 20 20"/>'),
  showText: svg('<path d="M4 7V4h16v3M9 20h6M12 4v16"/>'),
  clear: svg('<path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21"/><path d="M22 21H7M5 11l9 9"/>'),
  zoomIn: svg('<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3M11 8v6M8 11h6"/>'),
  zoomOut: svg('<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3M8 11h6"/>'),
  clock: svg('<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>'),
  play: svg('<path d="M6 3 20 12 6 21z"/>'),
  pause: svg('<rect x="14" y="4" width="4" height="16" rx="1"/><rect x="6" y="4" width="4" height="16" rx="1"/>'),
  stop: svg('<rect x="5" y="5" width="14" height="14" rx="2"/>'),
  sound: svg('<path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a10 10 0 0 1 0 14"/>'),
  soundOff: svg('<path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="m22 9-6 6M16 9l6 6"/>'),
  fade: svg('<path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/>'),
  stream: svg('<circle cx="12" cy="12" r="2"/><path d="M16.2 7.8a6 6 0 0 1 0 8.5m-8.4 0a6 6 0 0 1 0-8.5m11.3-2.8a10 10 0 0 1 0 14.1m-14.2 0a10 10 0 0 1 0-14.1"/>'),
  record: svg('<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="3" fill="currentColor"/>'),
  camera: svg('<path d="m22 8-6 4 6 4V8z"/><rect x="2" y="6" width="14" height="12" rx="2"/>'),
  timer: svg('<path d="M10 2h4M12 14l3-3"/><circle cx="12" cy="14" r="8"/>'),
  message: svg('<path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>'),
  layers: svg('<path d="m12.8 2.2a2 2 0 0 0-1.6 0L2.6 6.1a1 1 0 0 0 0 1.8l8.6 3.9a2 2 0 0 0 1.6 0l8.6-3.9a1 1 0 0 0 0-1.8z"/><path d="m22 17.6-9.2 4.2a2 2 0 0 1-1.6 0L2 17.6M22 12.6l-9.2 4.2a2 2 0 0 1-1.6 0L2 12.6"/>'),
  music: svg('<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>'),
  notes: svg('<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7z"/><path d="M14 2v4a2 2 0 0 0 2 2h4M16 13H8M16 17H8M10 9H8"/>'),
  eye: svg('<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>'),
  search: svg('<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>'),
  reset: svg('<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>'),
  megaphone: svg('<path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>'),
  user: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>')
}

const REMOTE_JS = `
(function(){
var tok=sessionStorage.getItem('shepherd-token')||'', poll=null, picT=null, chatT=null, clockT=null, es=null, state=null, outRev=-1, outline=[], chatId=0, chatEpoch=null, chatFirst=true, unread=0;
var toStream=false, scSig='' // round 144: Slides send to the stream only; what the stream-content card last drew
var tab=null, picBusy=false, picN=0, slideSig='', flowSig='', lastActive=null, bibleLoaded=false, bref='', queue=Promise.resolve();
var $=function(id){return document.getElementById(id)};
${KEEP_AWAKE_JS}
window.onAwake=function(k){var w=$('wake');if(!w||k==='off')return;var ok=k==='lock'||k==='video';w.textContent=k==='lock'?'Screen stays on ✓':ok?'Screen stays on ✓ (while LeurCast is open)':k==='tap'?'Tap anywhere to keep the screen on':'This browser may let the screen turn off: set a longer screen timeout on the phone';w.classList.toggle('on',ok)};
function mk(tag,cls,text,parent){var e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;if(parent)parent.appendChild(e);return e}
// An icon from the page's own set (constant SVG, never text from the network).
function ic(name){var t=document.createElement('span');t.innerHTML=IC[name]||'';return t.firstChild||document.createTextNode('')}
// Slide thumbnails are drawn by the same code as the browser output, at 640×360, then scaled to the card (round 41).
${thumbJs('tok')}
function api(path,body){
  if(PREVIEW){
    if(path==='/api/state')return Promise.resolve(PREVIEW.state);
    if(path==='/api/outline')return Promise.resolve(PREVIEW.outline);
    if(path.indexOf('/api/chat')===0)return Promise.resolve(body?{ok:true}:{messages:[{id:1,from:'operator',name:'Operator',text:'Welcome! This is how chat looks.'}],lastId:1,epoch:1});
    if(path.indexOf('/api/bible')===0)return Promise.resolve({versions:[]});
    flash('Preview: the buttons do nothing here.');return Promise.resolve({ok:true});
  }
  var o={method:body?'POST':'GET',headers:{'Authorization':'Bearer '+tok}};
  if(body){o.headers['Content-Type']='application/json';o.body=JSON.stringify(body)}
  return fetch(path,o).then(function(r){if(r.status===401){logout();throw new Error('auth')}return r.json().then(function(j){if(!r.ok)throw new Error(j.error||'Failed');return j})});
}
function stopAll(){camStop();clearInterval(webT);webT=null;clearInterval(poll);clearInterval(picT);clearInterval(chatT);clearInterval(clockT);poll=picT=chatT=clockT=null;if(es){es.close();es=null}var fr=$('pic').querySelector('iframe');if(fr)fr.remove()}
function logout(){tok='';sessionStorage.removeItem('shepherd-token');stopAll();$('app').hidden=true;$('login').hidden=false;$('sheet').hidden=true}
function login(code){
  if(PREVIEW){start();return}
  var pin=typeof code==='string'?code:$('pin').value.trim();$('err').textContent='';
  fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pin:pin})})
   .then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j.error||'Could not sign in');return j})})
   .then(function(j){tok=j.token;sessionStorage.setItem('shepherd-token',tok);$('pin').value='';start()})
   .catch(function(e){$('err').textContent=e.message});
}
// Commands go one after another (two quick taps on Next are two slides), and the state follows by itself.
function send(cmd){
  if(navigator.vibrate)try{navigator.vibrate(12)}catch(e){}
  queue=queue.then(function(){return api('/api/command',cmd).then(function(){if(!es||es.readyState!==1)return refresh()}).catch(function(e){if(e.message!=='auth')flash(e.message)})});
}
// ok: a confirmation (green); otherwise a problem (red).
// Round 76: how long To audience / To stage stays, as the operator chose it (Phone, OBS and vMix).
// Round 77: the phone may pick a shorter time (remembered on this phone); never longer than the operator's.
var readyKey='',quickSecs=20,quickMax=0,QUICK_DURS=${JSON.stringify(QUICK_DURATIONS)};
function secsText(n){return n>=60&&n%60===0?(n===60?'1 minute':(n/60)+' minutes'):n+' seconds'}
function quickPick(){var v=0;try{v=Number(localStorage.getItem('cd.quickSecs'))||0}catch(e){}return v}
function quickTimes(max){if(max===quickMax)return;quickMax=max;var sel=$('qSecSel'),want=quickPick()||max;sel.textContent='';
  QUICK_DURS.forEach(function(n){if(n>max)return;var o=document.createElement('option');o.value=String(n);o.textContent=secsText(n)+(n===max?' (longest)':'');sel.appendChild(o)});
  quickSecs=want<=max&&QUICK_DURS.indexOf(want)>=0?want:max;sel.value=String(quickSecs);$('qSecs').textContent=secsText(max)}
function flash(m,ok){var f=$('flash');f.textContent=m;f.className='card'+(ok?' ok':'');f.hidden=false;clearTimeout(flash.t);flash.t=setTimeout(function(){f.hidden=true},ok?2200:3500)}
function btn(label,cls,fn,parent){var b=mk('button',cls,label,parent);b.onclick=fn;return b}
function act(label,sub,cls,fn,parent,icon){var b=mk('button','act '+cls,undefined,parent);if(icon)b.appendChild(ic(icon));var w=icon&&cls.indexOf('short')>=0?mk('span','lw',undefined,b):b;mk('span',undefined,label,w);if(sub)mk('small',undefined,sub,w);b.onclick=fn;return b}
function tool(icon,label,cls,fn,parent){var b=mk('button','tool '+cls,undefined,parent);b.appendChild(ic(icon));mk('span',undefined,label,b);b.onclick=fn;return b}
function ibtn(icon,label,cls,fn,parent){var b=mk('button',cls,undefined,parent);b.appendChild(ic(icon));if(label)mk('span',undefined,label,b);b.onclick=fn;return b}
function fmt(ms){var s=Math.floor(ms/1000);return Math.floor(s/60)+':'+('0'+(s%60)).slice(-2)}
// Round 157: on a phone, Start stream, Stop stream and Blank need a press held for one second, with a bar filling up while
// the finger stays on (a pocket, a slip or a stray tap cannot do them). The press is followed on the page, not on one
// button, so a button rebuilt by a new state during the hold keeps its bar. A keyboard still works as before.
var HOLD_MS=1000,held=null,heldAt=0;
function holdPaint(){var all=document.querySelectorAll('[data-hold]');for(var i=0;i<all.length;i++){var b=all[i],on=!!(held&&b.dataset.hold===held.key);b.classList.toggle('holding',on);if(on)b.style.setProperty('--hd',(held.at-Date.now())+'ms')}}
function holdEnd(){if(!held)return;clearTimeout(held.t);held=null;holdPaint()}
document.addEventListener('pointerdown',function(e){var b=e.target&&e.target.closest&&e.target.closest('[data-hold]');if(!b||b.disabled||!holdOn()||!b._hold)return;holdEnd();
  var fn=b._hold;held={key:b.dataset.hold,at:Date.now(),t:setTimeout(function(){held=null;heldAt=Date.now();holdPaint();if(navigator.vibrate)try{navigator.vibrate(30)}catch(x){}fn()},HOLD_MS)};holdPaint()});
document.addEventListener('pointerup',holdEnd);document.addEventListener('pointercancel',holdEnd);
document.addEventListener('contextmenu',function(e){if(held)e.preventDefault()});
function holdBtn(b,key,fn,kb,say){b.dataset.hold=key;b._hold=fn;b.onclick=function(e){if(holdOn()&&e.detail!==0){if(Date.now()-heldAt>800)say();return}(kb||fn)()};if(held&&held.key===key)holdPaint();return b}
function holdOn(){return !!(window.matchMedia&&window.matchMedia('(pointer: coarse)').matches)}
function holdSay(){flash('Press and hold to confirm')}
// Round 157: when the Wi-Fi drops, a banner says so after two seconds (a short blip shows nothing) and the last picture stays.
var online=true,reconnT=0;
function setConn(ok){ok=!!ok;$('conn').classList.toggle('ok',ok);if(ok===online)return;online=ok;clearTimeout(reconnT);
  if(ok){$('reconn').hidden=true;var o=$('pic').querySelector('img.stale');if(o)o.classList.remove('stale')}
  else reconnT=setTimeout(function(){if(!online)$('reconn').hidden=false},2000)}

// ---- PTZ: hold a button to move or zoom, let go to stop (built once, so the finger lift is always heard)
var ptzHeld=null,ptzSig='';
function ptzSend(c){api('/api/command',{type:'ptz',cmd:c}).catch(function(e){if(e.message!=='auth')flash(e.message)})}
function ptzStop(){if(!ptzHeld)return;var h=ptzHeld;ptzHeld=null;ptzSend(h==='zoom'?{op:'zoom',dir:'stop'}:{op:'move',dir:'stop'})}
document.addEventListener('pointerup',ptzStop);document.addEventListener('pointercancel',ptzStop);
window.addEventListener('blur',ptzStop);document.addEventListener('visibilitychange',function(){if(document.hidden)ptzStop()});
function ptzHold(label,cmd,parent){var b=mk('button','',label,parent);b.onpointerdown=function(e){e.preventDefault();ptzStop();ptzHeld=cmd.op;ptzSend(cmd)};b.oncontextmenu=function(e){e.preventDefault()};return b}
function buildPtz(c){
  var box=$('ptz');box.hidden=!c.ptz;if(!c.ptz)return;
  var pad=$('ptzpad');
  if(!pad.firstChild){
    [['↖','upleft'],['↑','up'],['↗','upright'],['←','left'],['⌂','home'],['→','right'],['↙','downleft'],['↓','down'],['↘','downright']].forEach(function(d){
      if(d[1]==='home'){btn(d[0],'',function(){ptzSend({op:'home'})},pad);return}
      ptzHold(d[0],{op:'move',dir:d[1]},pad);
    });
    var z=$('ptzzoom');ptzHold('Zoom −',{op:'zoom',dir:'out'},z);ptzHold('Zoom +',{op:'zoom',dir:'in'},z);
  }
  var sig=JSON.stringify(c.presets);if(sig===ptzSig)return;ptzSig=sig;
  var pr=$('ptzpre');pr.textContent='';
  c.presets.forEach(function(p){btn(p.name,'',function(){ptzSend({op:'preset',action:'recall',slot:p.slot})},pr)});
}

// ---- Round 201: the live picture of every camera, as on the technician desk. Off until asked for on this phone; asked only while this
// part is on the screen, one question at a time, so nothing is sent and no camera is open for a phone nobody looks at.
var camOn=false,camBusy=null,camAt=0,camSeen={},camUi={},camIds='';try{camOn=localStorage.getItem('cd-campics')==='1'}catch(e){}
function camMay(){return !PREVIEW&&!!state&&state.camera.pictures===true&&state.camera.configured&&can('camera')}
function camLook(){if(!camOn||!camMay()||!tok||tab!=='actions'||document.hidden)return false;var r=$('camera').parentNode.getBoundingClientRect();return r.height>0&&r.bottom>0&&r.top<innerHeight}
function camStop(){if(camBusy){camBusy.abort();camBusy=null}}
function camAsk(){
  if(!camLook()){camStop();return}
  if(camBusy)return;
  var a=camBusy=new AbortController();camAt=Date.now();
  var n=Object.keys(camSeen).map(function(k){return k+'.'+camSeen[k]}).join(',');
  fetch('/api/cameras?n='+n,{headers:{Authorization:'Bearer '+tok},cache:'no-store',signal:a.signal}).then(function(r){if(r.status!==200)throw 0;return r.json()}).then(function(j){
    if(camBusy!==a)return;camBusy=null;camDraw(j.cams||[]);setTimeout(camAsk,150);
  }).catch(function(){if(camBusy===a)camBusy=null});
}
// Also starts again after an error, and gives up on a question that never got an answer.
setInterval(function(){if(camBusy&&Date.now()-camAt>8000)camStop();camAsk()},1000);
function camPick(id,full){
  if(id!=='main'&&state.camera.active!==id)send({type:'cameraSource',id:id});
  if(full)send({type:'camera',target:'stream',layout:'full'});
}
function camDraw(cams){
  var box=$('camwall'),ids=cams.map(function(c){return c.id}).join(',');
  if(ids!==camIds){camIds=ids;box.textContent='';camUi={};camSeen={};cams.forEach(function(c){
    var w=mk('div','cw',undefined,box),b=mk('button','cp',undefined,w),im=mk('img',undefined,undefined,b);im.alt='';im.hidden=true;
    var say=mk('span','cs','',b),tag=mk('span','ct','STREAM',b),nm=mk('span','cn','',b);b.onclick=function(){camPick(c.id,false)};b.disabled=c.id==='main';
    var f=btn('Full on stream','cf',function(){camPick(c.id,true)},w);camUi[c.id]={w:w,b:b,im:im,say:say,tag:tag,nm:nm,f:f};
  })}
  cams.forEach(function(c){var u=camUi[c.id];if(!u)return;
    if(c.jpg){u.im.src='data:image/jpeg;base64,'+c.jpg;u.im.hidden=false;camSeen[c.id]=c.n}
    u.im.classList.toggle('mir',!!c.mirror);u.w.classList.toggle('old',c.state!=='live');u.say.textContent=c.state==='live'?'':c.note;u.nm.textContent=c.name;u.name=c.name;
  });
  camMark();
}
function camMark(){
  var c=state.camera;Object.keys(camUi).forEach(function(id){
    var u=camUi[id],act=id==='main'||c.active===id,air=c.stream!=='off'&&(act||c.streamSecond===id);
    u.w.classList.toggle('on',act);u.w.classList.toggle('air',air);u.tag.hidden=!air;u.b.setAttribute('aria-pressed',act?'true':'false');
    u.b.setAttribute('aria-label',(u.name||'Camera')+(air?', on the stream':act?', chosen':''));u.f.disabled=act&&c.stream==='full';
  });
}
function camWall(){
  var may=camMay(),b=$('campics'),on=may&&camOn;b.hidden=!may;b.textContent=camOn?'Hide the camera pictures':'Show the camera pictures';b.setAttribute('aria-expanded',on?'true':'false');
  b.onclick=function(){camOn=!camOn;try{localStorage.setItem('cd-campics',camOn?'1':'0')}catch(e){}if(!camOn){camStop();camIds='';camUi={};camSeen={};$('camwall').textContent=''}camWall()};
  $('camwall').hidden=!on;if(on){$('camsrc').hidden=true;if(!camIds)$('camwall').textContent='Opening the cameras…';camMark()}
  camAsk();
}

// ---- Who may do what. A part this person may not use is hidden (the server refuses it anyway).
var NEED={controls:'slides',slides:'slides',flow:'slides',bible:'slides',sclick:'slides',zoom:'slides',screen:'screen',video:['screen','announce'],camera:'camera',macros:'macros',timers:'overlays',messages:'overlays',props:'overlays',quick:'announce',chat:'chat',audio:'audio',stream:'stream',stage:'stage',vmix:'camera',obs:'camera',streamContent:'screen'};
var can=function(p){var a=state&&state.access;return !a||(a.permissions||[]).indexOf(p)>=0};
function applyAccess(a){
  var p=(a&&a.permissions)||[];
  // Round 73: a part may need one of several permissions (the screen video: Screen, or Announce that can start one).
  Object.keys(NEED).forEach(function(k){var need=[].concat(NEED[k]),ok=need.some(function(n){return p.indexOf(n)>=0});var els=document.querySelectorAll('[data-sec="'+k+'"]');for(var i=0;i<els.length;i++)els[i].classList.toggle('deny',!ok)});
  $('sermon').classList.toggle('deny',p.indexOf('slides')<0);
  // A presenter gets their own view first and no Bible or Actions clutter; everyone else starts on Actions.
  var presenter=a&&a.roleId==='presenter';
  document.querySelector('[data-tabbtn="bible"]').classList.toggle('deny',presenter||p.indexOf('slides')<0);
  document.querySelector('[data-tabbtn="actions"]').classList.toggle('deny',!!presenter);
  $('who').textContent=a&&a.name?(a.name+' · '+a.role):(a?a.role:'');
  $('cname').hidden=!!(a&&a.name);
  if(!tab||!visibleTab(tab))show(firstTab(presenter));
}
function visibleTab(t){var b=document.querySelector('[data-tabbtn="'+t+'"]');return b&&!b.classList.contains('deny')&&!b.classList.contains('off')&&!b.hidden}
function firstTab(presenter){
  var saved='';try{saved=sessionStorage.getItem('cd-tab')||''}catch(e){}
  if(saved&&visibleTab(saved))return saved;
  return presenter?'stage':visibleTab('actions')?'actions':'stage';
}
function show(t){
  tab=t;try{sessionStorage.setItem('cd-tab',t)}catch(e){}
  camAsk();
  if(t!=='actions'&&webUi&&webUi.pad)webPad(false); // round 86: no pictures of the page while its pad is out of sight
  var secs=document.querySelectorAll('[data-tab]');for(var i=0;i<secs.length;i++)secs[i].hidden=secs[i].getAttribute('data-tab')!==t;
  var bs=document.querySelectorAll('[data-tabbtn]');for(var j=0;j<bs.length;j++){var on=bs[j].getAttribute('data-tabbtn')===t;bs[j].classList.toggle('cur',on);bs[j].setAttribute('aria-current',on?'page':'false')}
  $('fpager').hidden=t!=='slides'||!can('slides');
  if(t==='chat'){unread=0;drawUnread();var l=$('chatlog');l.scrollTop=l.scrollHeight}
  if(t==='bible')loadBible();
  slideSig='';flowSig='';if(state)draw(state);
  window.scrollTo(0,0);
}

// ---- The pinned audience screen (round 41). Normally LeurCast's own output page in a frame, drawn on the phone from the slide data.
// A web page or a camera cannot be drawn there, so for those (and while the frame cannot be used) a small picture of the real
// screen comes every half second instead. Round 85: a video shows as its poster picture in both cases, so a phone never makes the
// computer stream video files or capture the audience window while the room's video plays.
var small=false;try{small=localStorage.getItem('cd-small')==='1'}catch(e){}
var snapMode=true;
function setSmall(v){small=v;try{localStorage.setItem('cd-small',v?'1':'0')}catch(e){}$('dock').classList.toggle('small',v);var b=$('shrink');b.textContent='';b.appendChild(ic(v?'down':'up'));b.setAttribute('aria-expanded',v?'false':'true');b.setAttribute('aria-label',v?'Show the screen picture':'Hide the screen picture');syncScreen()}
function syncScreen(){
  var host=$('pic');if(!host)return;
  var off=!!(host.parentNode&&host.parentNode.classList.contains('off'));
  var want=!small&&!off&&!PREVIEW&&!!tok&&!document.hidden&&!!state&&!(state.screen&&state.screen.snap);
  var fr=host.querySelector('iframe');
  if(want&&!fr){fr=document.createElement('iframe');fr.title='Audience screen';fr.setAttribute('aria-hidden','true');fr.tabIndex=-1;fr.setAttribute('scrolling','no');fr.src='/output?t='+encodeURIComponent(tok);host.insertBefore(fr,host.firstChild)}
  else if(!want&&fr)fr.remove();
  snapMode=!want;
  var im=host.querySelector('img');if(!snapMode&&im)im.remove();
  if(!snapMode)host.querySelector('.fb').hidden=true;else if(!host.querySelector('img'))host.querySelector('.fb').hidden=false;
}
var FS_TAP='button,a,input,select,textarea,label,summary,[role=button],.hold,.tile,.chip';
function fsSay(t){flash(t)}function fsAllowed(){return true}
${FULLSCREEN_JS}function tickPic(){
  var host=$('pic');if(small||!snapMode||document.hidden||picBusy||PREVIEW||!tok)return;
  picBusy=true;var im=new Image();
  im.onload=function(){picBusy=false;if(!snapMode)return;var old=host.querySelector('img');im.alt='';if(old)host.replaceChild(im,old);else host.insertBefore(im,host.firstChild);host.querySelector('.fb').hidden=true};
  im.onerror=function(){picBusy=false;var old=host.querySelector('img');if(old&&!online){old.classList.add('stale');return}if(old)old.remove();host.querySelector('.fb').hidden=false};
  im.src='/api/live.jpg?t='+encodeURIComponent(tok)+'&n='+(++picN);
}
function drawPic(host,s){
  var L=s.live, fb=host.querySelector('.fb');
  // Round 72: a video playing with no slide live (Quick show, the media bar, the phone) is named instead of "Nothing live".
  var vid=!L.hasLive&&s.video?s.video:null;
  fb.textContent=L.black?'Blank output':L.hasLive?(L.textCleared?'(lyrics hidden)':(L.current||L.title||'')):vid?vid.title:'Nothing on screen';
  var m=/^(\\d+)/.exec(L.position||'');var sb=host.querySelector('.sb');sb.hidden=!m||!L.hasLive;if(m)sb.textContent='SLIDE '+m[1];
  var st=host.querySelector('.st');st.textContent='';
  if(L.black)mk('span','red','BLANK',st);if(L.textCleared&&!L.black)mk('span','','LYRICS HIDDEN',st);if(L.frozen)mk('span','','FROZEN',st);
  $('title').textContent=L.hasLive?(L.title+(L.section?' · '+L.section:'')+(L.position?'  ('+L.position+')':'')):vid?('Video: '+vid.title+(vid.ended?' (ended)':vid.playing?'':' (paused)')):'Nothing live';
  syncScreen();
}
function drawTimebar(s){
  var tb=$('ttimers');tb.textContent='';
  (s.timers||[]).forEach(function(t){if(!t.text||(!t.running&&t.text.charAt(0)!=='-'))return;mk('span',t.text.charAt(0)==='-'?'over':t.running?'run':'',t.name+' '+t.text,tb)});
}

// ---- The service: items (groups of the slide list) and the item that is live
function groups(){
  var out=[],at={};
  outline.forEach(function(sl,i){var g=sl.group||'Slides';if(!(g in at)||out[at[g]].last!==i-1){at[g]=out.length;out.push({name:g,first:sl.id,ids:[],last:i,long:0})}var o=out[at[g]];o.ids.push(sl.id);o.last=i;if(sl.tooLong)o.long++});
  return out;
}
function liveGroup(gs,active){for(var i=0;i<gs.length;i++)if(gs[i].ids.indexOf(active)>=0)return i;return -1}

function draw(s){
  var L=s.live;
  applyAccess(s.access);drawStage(s.stage);drawPic($('pic'),s);drawTimebar(s);
  var lb=$('livebadge');
  var vidOn=!L.hasLive&&s.video&&s.video.playing;
  lb.className='badge'+(L.black?' black':(L.hasLive||vidOn)?' live':'');
  lb.lastChild.textContent=L.black?'Blank':L.hasLive?'Live':vidOn?'Video':(s.stream.state==='live'?'Streaming':'Off air');
  var gs=groups(), gi=liveGroup(gs,L.liveSlideId);
  var prevName=gi>0?gs[gi-1].name:'', nextName=gi>=0&&gi<gs.length-1?gs[gi+1].name:(L.nextItem||'');
  // Actions
  if(tab==='actions'){
    $('nextTxt').textContent=L.next?('Next: '+L.next.split('\\n')[0]):(L.nextItem?('Next item: '+L.nextItem):'');
    var c=$('ctl');c.textContent='';
    var bk=tool(L.black?'screen':'blank',L.black?'Show output':'Blank output','r'+(L.black?' sel':''),function(){send({type:'black',state:'toggle'})},c);
    if(!L.black)holdBtn(bk,'blank',function(){send({type:'black',state:'on'})},function(){send({type:'black',state:'toggle'})},holdSay);
    tool(L.textCleared?'showText':'hideText',L.textCleared?'Show lyrics':'Hide lyrics','br'+(L.textCleared?' sel':''),function(){
      if(state.live.textCleared&&state.live.liveSlideId)send({type:'goto',slideId:state.live.liveSlideId});else send({type:'clear',what:'text'})},c);
    tool('clear','Clear all','',function(){if(confirm('Clear everything from the audience screen?'))send({type:'clear',what:'all'})},c);
    var it=$('items');it.textContent='';
    act('Back to',prevName||'Previous item','bl short',function(){send({type:'item',op:'previous'})},it,'skipBack');
    act('Next item',nextName||'Next item','bl short',function(){send({type:'item',op:'next'})},it,'skipFwd');
    $('nextSub').textContent=L.next?L.next.split('\\n')[0]:'';
    var cb=$('camera');cb.parentNode.hidden=!s.camera.configured;cb.textContent='';
    [['off','Slides'],['full','Camera'],['pip','Corner'],['slides','Slides in corner'],['split','Side by side'],['equal','Equal'],['lower','Words on camera']].forEach(function(p){btn(p[1],s.camera.stream===p[0]?'on':'',function(){send({type:'camera',target:'stream',layout:p[0]})},cb)});
    var sv=$('camsaved'),saved=s.camera.saved||[];sv.hidden=!saved.length;sv.textContent='';
    saved.forEach(function(p){btn(p.name,s.camera.savedStream===p.id?'on':'',function(){send({type:'cameraPreset',id:p.id,target:'stream'})},sv)});
    var cs=$('camsrc');cs.hidden=s.camera.sources.length<2;cs.textContent='';
    s.camera.sources.forEach(function(c){btn(c.name,s.camera.active===c.id?'on':'',function(){send({type:'cameraSource',id:c.id})},cs)});
    camWall();
    buildPtz(s.camera);
    var sm=$('sermon');sm.hidden=!s.sermon.on;if(s.sermon.on){$('sermonpage').textContent=s.sermon.page;$('sermontext').textContent=s.sermon.text}
    section('macros',s.macros,function(m,p){var b=btn(m.name,'',function(){send({type:'macro',id:m.id})},p);b.style.borderLeft='6px solid '+m.color});
    section('timers',s.timers,function(t,p){btn((t.running?'Pause ':'Start ')+t.name+(t.text?' · '+t.text:''),t.running?'on':'',function(){send({type:'timer',op:t.running?'pause':'start',id:t.id})},p)});
    section('messages',s.messages,function(m,p){btn(m.name,m.showing?'on':'',function(){send({type:'message',op:m.showing?'hide':'show',id:m.id})},p)});
    section('props',s.props,function(m,p){btn(m.name,m.showing?'on':'',function(){send({type:'prop',op:'toggle',id:m.id})},p)});
    $('quickBox').hidden=!(s.quick&&s.quick.allowed);
    if(s.quick&&s.quick.seconds)quickTimes(s.quick.seconds);
    var rd=(s.quick&&s.quick.ready)||[],rk=JSON.stringify(rd);
    if(rk!==readyKey){readyKey=rk;var rb=$('qReady');rb.textContent='';rb.hidden=$('qToBox').hidden=!rd.length;rd.forEach(function(t){btn(t,'',function(){sendQuick($('qTo').value,false,t)},rb)})}
    // Round 74: take down what Announce on screen put up (the announcements over the screen, a full-screen text or photo).
    var qs=s.quickShown||{slide:false,announcements:0},qt=$('qTake');qt.hidden=!(qs.slide||qs.announcements>0);
    qt.lastChild.textContent=qs.slide&&qs.announcements?'Take down the announcement and the full screen':qs.slide?'Take down the full screen':(qs.announcements>1?'Take down the announcements':'Take down the announcement');
    var zm=s.zoom||{scale:1,x:50,y:50}, zoomed=zm.scale>1;
    $('zLabel').textContent=Math.round(zm.scale*100)+'%';
    $('zPad').hidden=!zoomed;$('zOut').disabled=!zoomed;$('zIn').disabled=zm.scale>=2||!L.hasLive;$('zReset').disabled=!zoomed;
    drawAudio(s.audio);drawVideo(s.video);drawWeb(s.web);drawStream(s);drawStreamContent(s);drawVmix(s);drawObs(s);
  }
  if(tab==='stage')drawStageView(s);
  if(tab==='flow')drawFlow(gs,gi,L.liveSlideId);
  if(tab==='slides'){drawSlides(gs,gi,L.liveSlideId);tickCountdown()}
  if(tab==='chat'){var cl=$('chatlive');cl.className='badge'+(L.black?' black':L.hasLive?' live':'');cl.lastChild.textContent=L.black?'Blank':L.hasLive?'Live':'Off air'}
}
function drawStage(st){
  var box=$('stagebtns');box.parentNode.hidden=!st||st.layouts.length===0;box.textContent='';
  if(st)st.layouts.forEach(function(l){btn(l.name,st.active===l.id?'on':'',function(){if(st.active!==l.id)send({type:'stageLayout',id:l.id})},box)});
}
function drawAudio(a){
  var ac=$('audio');ac.textContent='';
  mk('div','muted',a.track?(a.track+(a.playlist?' — '+a.playlist:'')+'  '+fmt(a.positionMs)+' / '+fmt(a.durationMs)):'No audio playing',ac);
  if(a.error)mk('div','muted',a.error,ac);
  var r=mk('div','g5 gap',undefined,ac);
  ibtn('skipBack','','',function(){send({type:'audio',request:{type:'previous'}})},r).setAttribute('aria-label','Previous track');
  ibtn(a.status==='playing'?'pause':'play','','go',function(){send({type:'audio',request:{type:a.status==='playing'?'pause':'resume'}})},r).setAttribute('aria-label',a.status==='playing'?'Pause':'Play');
  ibtn('skipFwd','','',function(){send({type:'audio',request:{type:'next'}})},r).setAttribute('aria-label','Next track');
  ibtn('fade','','',function(){send({type:'audio',request:{type:'fadeOut'}})},r).setAttribute('aria-label','Fade out');
  ibtn('stop','','',function(){send({type:'audio',request:{type:'stop'}})},r).setAttribute('aria-label','Stop');
  var v=mk('input',undefined,undefined,ac);v.type='range';v.min=0;v.max=100;v.value=Math.round(a.volume*100);v.setAttribute('aria-label','Volume');
  v.onchange=function(){send({type:'audio',request:{type:'volume',value:Number(v.value)/100}})};
}
// Round 71: the video playing on the audience screen (from the operator, Quick show or this phone): play/pause, 10 s back, stop.
// Round 72: sound on/off and volume. Built once per video and then updated in place, so the slider is not rebuilt under a finger.
var vidUi=null;
// Round 86: Control the audience screen. While a web page (Canva, Google Slides, a website) is live, the phone has the same controls
// as the operator under Live, and they act on the audience screen's own page, not on the phone: previous and next (the arrow keys
// presentation sites use), scrolling, play and pause, sound, reload, and a live picture of the page to tap and swipe on.
var webUi=null,webT=null;
function webSend(c){if(navigator.vibrate)try{navigator.vibrate(12)}catch(e){}
  return api('/api/web',c).then(function(r){if(r&&r.ok===false)flash(r.message||'That did not reach the page.');webPic()}).catch(function(e){if(e.message!=='auth')flash(e.message)})}
function webPic(){if(!webUi||!webUi.pad||webUi.busy||document.hidden)return;webUi.busy=true;
  var im=new Image();im.onload=function(){webUi&&(webUi.busy=false);if(!webUi||!webUi.pad)return;webUi.img.src=im.src;webUi.img.hidden=false;webUi.wait.hidden=true};
  im.onerror=function(){webUi&&(webUi.busy=false);if(webUi&&webUi.pad){webUi.img.hidden=true;webUi.wait.hidden=false;webUi.wait.textContent='The audience screen is not showing the page right now.'}};
  im.src='/api/web.jpg?t='+encodeURIComponent(tok)+'&n='+Date.now()}
function webPad(on){if(!webUi)return;webUi.pad=on;webUi.box.hidden=!on;webUi.ctl.classList.toggle('on',on);webUi.ctl.lastChild.textContent=on?'Controlling the audience screen':'Control the audience screen';
  clearInterval(webT);webT=null;if(on){webUi.wait.hidden=false;webUi.wait.textContent='Looking for the page…';webPic();webT=setInterval(webPic,500);setTimeout(function(){webUi&&webUi.box.scrollIntoView({behavior:'smooth',block:'center'})},60)}}
function drawWeb(w){
  var sec=$('webSec'),wc=$('web');sec.hidden=!w||PREVIEW;
  if(!w){if(webUi){webPad(false);wc.textContent='';webUi=null}return}
  $('webName').textContent='Web page on the screen: '+w.label;
  if(!webUi){
    wc.textContent='';webUi={pad:false,m:null};
    var r=mk('div','g4',undefined,wc);
    ibtn('left','Back','',function(){webSend({type:'key',key:'ArrowLeft'})},r).setAttribute('aria-label','Previous on the page');
    ibtn('right','Next','go',function(){webSend({type:'key',key:'ArrowRight'})},r).setAttribute('aria-label','Next on the page');
    webUi.mute=ibtn('sound','','',function(){webSend({type:'mute',muted:!webUi.m})},r);
    ibtn('reset','','',function(){webSend({type:'reload'})},r).setAttribute('aria-label','Reload the page');
    var r2=mk('div','g4 gap',undefined,wc);
    ibtn('up','','',function(){webSend({type:'wheel',x:0.5,y:0.5,dy:-500})},r2).setAttribute('aria-label','Scroll up');
    ibtn('down','','',function(){webSend({type:'wheel',x:0.5,y:0.5,dy:500})},r2).setAttribute('aria-label','Scroll down');
    ibtn('play','','',function(){webSend({type:'media',action:'play'})},r2).setAttribute('aria-label','Play the video on the page');
    ibtn('pause','','',function(){webSend({type:'media',action:'pause'})},r2).setAttribute('aria-label','Pause the video on the page');
    webUi.ctl=ibtn('pointer','Control the audience screen','full gap',function(){webPad(!webUi.pad)},wc);webUi.ctl.id='webCtl';
    var box=mk('div','gap',undefined,wc);box.hidden=true;webUi.box=box;
    var frame=mk('div',undefined,undefined,box);frame.style.cssText='position:relative;border:2px solid var(--accent,#2a5db0);border-radius:10px;overflow:hidden;background:#000;min-height:80px';
    var img=mk('img',undefined,undefined,frame);img.alt='The page on the audience screen';img.hidden=true;img.draggable=false;img.id='webImg';
    img.style.cssText='display:block;width:100%;touch-action:none;user-select:none;-webkit-user-select:none';webUi.img=img;
    webUi.wait=mk('div','muted','Looking for the page…',frame);webUi.wait.style.cssText='padding:24px;text-align:center';
    // A tap clicks there; a swipe up or down scrolls the page (a finger moving up scrolls down, as on the phone itself).
    var down=null;
    img.onpointerdown=function(e){down={x:e.clientX,y:e.clientY};try{img.setPointerCapture(e.pointerId)}catch(x){}};
    img.onpointerup=function(e){if(!down)return;var b=img.getBoundingClientRect(),dy=e.clientY-down.y,dx=e.clientX-down.x;
      var at={x:Math.min(1,Math.max(0,(down.x-b.left)/b.width)),y:Math.min(1,Math.max(0,(down.y-b.top)/b.height))};down=null;
      if(Math.abs(dy)>24&&Math.abs(dy)>Math.abs(dx))webSend({type:'wheel',x:at.x,y:at.y,dy:Math.max(-1200,Math.min(1200,-dy*3))});
      else if(Math.abs(dx)>40)webSend({type:'key',key:dx<0?'ArrowRight':'ArrowLeft'});
      else webSend({type:'click',x:at.x,y:at.y})};
    img.onpointercancel=function(){down=null};
    var keys=mk('div','g4 gap',undefined,box);
    [['Space','Space'],['Enter','Enter'],['PageUp','Page up'],['PageDown','Page down'],['Home','Start'],['End','End'],['Escape','Esc'],['back','Page back']].forEach(function(k){
      btn(k[1],'',function(){webSend(k[0]==='back'?{type:'back'}:{type:'key',key:k[0]})},keys)});
    mk('div','muted gap','Tap the picture to click there, swipe up or down to scroll, swipe left or right for the previous or next slide. It all happens on the audience screen, without a mouse pointer showing there.',box);
  }
  if(webUi.m!==w.muted){webUi.m=w.muted;var mb=webUi.mute;mb.replaceChild(ic(w.muted?'soundOff':'sound'),mb.firstChild);mb.setAttribute('aria-label',w.muted?'Turn the page sound on':'Mute the page');mb.classList.toggle('warn',w.muted)}
}
function drawVideo(v){
  var sec=$('videoSec'),vc=$('video');sec.hidden=!v;
  if(!v){vc.textContent='';vidUi=null;return}
  if(!vidUi||vidUi.title!==v.title){
    vc.textContent='';vidUi={title:v.title,drag:false};
    vidUi.info=mk('div','muted','',vc);vidUi.info.id='videoInfo';
    // Round 73: the position as a slider; a tap or a drag (on release) jumps there.
    var pos=mk('input',undefined,undefined,vc);pos.type='range';pos.min=0;pos.max=1000;pos.id='videoPos';pos.className='tight full';pos.setAttribute('aria-label','Video position');
    pos.oninput=function(){vidUi.seeking=true;if(vidUi.dur)vidUi.info.textContent=vidUi.title+'  '+fmt(Number(pos.value)/1000*vidUi.dur)+' / '+fmt(vidUi.dur)};
    pos.onchange=function(){vidUi.seeking=false;if(vidUi.dur)send({type:'video',op:'seek',value:Math.round(Number(pos.value)/1000*vidUi.dur)})};
    // A drag that ends where it began fires no change: let updates move it again after the finger lifts.
    pos.onpointerup=pos.onblur=function(){setTimeout(function(){vidUi&&(vidUi.seeking=false)},300)};
    vidUi.pos=pos;
    var r=mk('div','g4 gap',undefined,vc);
    ibtn('skipBack','10 s','',function(){send({type:'video',op:'back'})},r).setAttribute('aria-label','Back 10 seconds');
    vidUi.play=ibtn('play','','go',function(){send({type:'video',op:'toggle'})},r);
    ibtn('stop','','',function(){if(confirm('Stop the video on the screen?'))send({type:'video',op:'stop'})},r).setAttribute('aria-label','Stop the video');
    vidUi.mute=ibtn('sound','','',function(){send({type:'video',op:'mute'})},r);
    mk('div','muted gap','Volume',vc);
    var vol=mk('input',undefined,undefined,vc);vol.type='range';vol.min=0;vol.max=100;vol.id='videoVol';vol.className='full';vol.setAttribute('aria-label','Video volume');
    vol.oninput=function(){vidUi.drag=true};
    vol.onchange=function(){vidUi.drag=false;send({type:'video',op:'volume',value:Number(vol.value)/100})};
    vidUi.vol=vol;vidUi.p=null;vidUi.m=null;
  }
  vidUi.dur=v.durationMs;
  if(!vidUi.seeking)vidUi.pos.value=v.durationMs>0?Math.round(v.positionMs/v.durationMs*1000):0;
  vidUi.pos.disabled=!(v.durationMs>0);
  if(!vidUi.seeking)vidUi.info.textContent=v.title+'  '+fmt(v.positionMs)+' / '+fmt(v.durationMs)+(v.ended?' · ended':'')+(v.muted?' · sound off':'');
  if(vidUi.p!==v.playing){vidUi.p=v.playing;var pb=vidUi.play;pb.replaceChild(ic(v.playing?'pause':'play'),pb.firstChild);pb.setAttribute('aria-label',v.playing?'Pause the video':'Play the video')}
  if(vidUi.m!==v.muted){vidUi.m=v.muted;var mb=vidUi.mute;mb.replaceChild(ic(v.muted?'soundOff':'sound'),mb.firstChild);mb.setAttribute('aria-label',v.muted?'Sound on':'Sound off');mb.classList.toggle('warn',v.muted)}
  if(!vidUi.drag&&document.activeElement!==vidUi.vol)vidUi.vol.value=Math.round(v.volume*100);
}
// Round 144: what the stream shows (the stream, the feed for OBS and vMix and the recording): following the audience screen, or
// its own content; Follow audience, the stream's own black, and its own video. Slides can send a slide to the stream only.
function drawStreamContent(s){
  var c=s.streamContent,box=$('scont');box.parentNode.hidden=!c;$('sendTo').hidden=!c;
  if(!c){if(toStream){toStream=false;slideSig=''}return}
  var v=c.video,ended=v&&!v.playing&&v.durationMs>0&&v.positionMs>=v.durationMs;
  var sig=JSON.stringify([c.mode,c.black,c.label,v&&[v.title,v.playing,v.loop,Math.floor(v.positionMs/1000),v.durationMs],c.countdown,c.scene||null,c.scenes||[]]);
  if(sig===scSig)return;scSig=sig;box.textContent='';
  var st=mk('div','muted',c.mode==='own'?(c.black?'Black (its own content)':'Its own content: '+c.label):'Follows the audience screen',box);st.id='scState';
  var r=mk('div','g2 gap',undefined,box);
  btn('Follow audience',c.mode==='follow'?'on':'',function(){send({type:'streamContent',op:'follow'})},r).id='scFollow';
  var bb=btn('Stream black',c.black?'warn':'',function(){send({type:'streamContent',op:'black'})},r);bb.id='scBlack';bb.disabled=c.mode!=='own';
  // Round 145: the countdown screen on the stream only, and pre-service scenes.
  var r3=mk('div','g2 gap',undefined,box);
  btn('Countdown',c.countdown?'on':'',function(){send({type:'streamContent',op:'countdown'})},r3).id='scCountdown';
  if(c.scene){var ss=btn('Stop scene','warn',function(){send({type:'streamContent',op:'stopScene'})},r3);ss.id='scStopScene';mk('div','muted gap','Scene: '+c.scene.name+' · '+c.scene.step+'/'+c.scene.steps+' · '+c.scene.label,box).id='scScene'}
  else if(c.scenes&&c.scenes.length){var sl=mk('div','g2 gap',undefined,box);sl.id='scScenes';c.scenes.forEach(function(x){btn('Play '+x.name,'',function(){send({type:'streamScene',id:x.id})},sl).setAttribute('data-scene',x.id)})}
  // Round 147: the saved stream layouts (background, the program in a box, logo and words): one tap puts one on the stream.
  if(c.layouts&&c.layouts.length){
    mk('div','muted gap','Stream layout',box);
    var lr=mk('div','g3 gap',undefined,box);lr.id='scLayouts';
    btn('Off',!c.layout?'on':'',function(){send({type:'streamLayout',id:null})},lr).setAttribute('data-layout','');
    c.layouts.forEach(function(x){var lb=btn(x.name,c.layout===x.id?'on':'',function(){send({type:'streamLayout',id:x.id})},lr);lb.setAttribute('data-layout',x.id);lb.setAttribute('aria-pressed',c.layout===x.id?'true':'false')});
  }
  if(v){
    mk('div','muted gap',v.title+'  '+fmt(v.positionMs)+' / '+(v.durationMs>0?fmt(v.durationMs):'?')+(ended?' · ended':''),box).id='scVideo';
    var r2=mk('div','g3 gap',undefined,box);
    var pb=ibtn(v.playing?'pause':'play','','go',function(){send({type:'streamContent',op:'playPause'})},r2);pb.id='scPlay';pb.setAttribute('aria-label',v.playing?'Pause the stream video':'Play the stream video');
    ibtn('reset','','',function(){send({type:'streamContent',op:'restart'})},r2).setAttribute('aria-label','The stream video from the start');
    btn('Loop',v.loop?'on':'',function(){send({type:'streamContent',op:'loop'})},r2).setAttribute('aria-pressed',v.loop?'true':'false');
  }
  mk('div','muted gap','The audience screen goes on as it is. In Slides, choose Stream only to send a slide to the stream.',box);
}
function setSendTo(on){toStream=on;$('toScreen').classList.toggle('on',!on);$('toStream').classList.toggle('on',on);slideSig='';if(state)draw(state)}
function drawStream(s){
  var sc=$('stream');sc.textContent='';sc.parentNode.hidden=!s.stream.allowed;
  if(!s.stream.allowed)return;
  var live=s.stream.state==='live'||s.stream.state==='starting'||s.stream.state==='reconnecting';
  holdBtn(ibtn('stream',live?'Stop streaming':'Start streaming',live?'warn full':'go full',null,sc),live?'streamStop':'streamStart',function(){send({type:'stream',op:live?'stop':'start'})},function(){if(!live||confirm('Stop the live stream?'))send({type:'stream',op:live?'stop':'start'})},holdSay);
  if(s.stream.message)mk('div','muted',s.stream.message,sc);
  var rec=s.record.state==='recording'||s.record.state==='starting';
  ibtn('record',rec?'Stop recording':'Start recording',rec?'warn full gap':'full gap',function(){if(!rec||confirm('Stop recording?'))send({type:'record',op:rec?'stop':'start'})},sc);
  if(s.record.message)mk('div','muted',s.record.message,sc);
}
// Round 58: vMix, when the operator linked LeurCast to it. Overlay and transitions need the Camera permission; vMix's stream and
// recording also need the stream switch, like LeurCast's own.
function drawVmix(s){
  var v=s.vmix,box=$('vmix'),rec=$('vmixrec'),st=$('vmixst');box.parentNode.hidden=!v;if(!v)return;
  box.textContent='';rec.textContent='';
  st.textContent=v.connected?('Program: '+(v.program||'-')+' · Preview: '+(v.previewTitle||'-')+(v.streaming?' · Streaming':'')+(v.recording?' · Recording':'')):(v.error||'Connecting to vMix…');
  if(!v.connected)return;
  var go=function(a,ask){return function(){if(ask&&!confirm(ask))return;send({type:'vmix',action:a})}};
  if(v.input){
    btn('LeurCast overlay',v.overlayOn?'on':'',go('overlayToggle'),box);
    btn('LeurCast to preview',v.onPreview?'on':'',go('cueDeckToPreview'),box);
    btn('LeurCast full screen',v.onProgram?'on':'',go('cueDeckToProgram'),box);
  }
  btn('Cut','',go('cut'),box);btn('Fade','',go('fade'),box);btn('Fade to black',v.fadeToBlack?'on':'',go('fadeToBlack'),box);
  if(s.stream.allowed){
    btn(v.streaming?'Stop vMix stream':'Start vMix stream',v.streaming?'warn':'',go(v.streaming?'stopStreaming':'startStreaming',v.streaming?'Stop the vMix stream?':'Start streaming in vMix?'),rec);
    btn(v.recording?'Stop vMix recording':'Start vMix recording',v.recording?'warn':'',go(v.recording?'stopRecording':'startRecording',v.recording?'Stop the vMix recording?':null),rec);
  }
}
// Round 59: OBS, when the operator linked LeurCast to it: scenes, LeurCast's source, Studio Mode's transition (Camera permission);
// OBS's stream and recording also need the stream switch.
function drawObs(s){
  var o=s.obs,box=$('obs'),sc=$('obsscenes'),rec=$('obsrec'),st=$('obsst');box.parentNode.hidden=!o;if(!o)return;
  box.textContent='';sc.textContent='';rec.textContent='';
  st.textContent=o.connected?('Program: '+(o.program||'-')+(o.studioMode?' · Preview: '+(o.preview||'-'):'')+(o.streaming?' · Streaming':'')+(o.recording?' · Recording':'')):(o.error||'Connecting to OBS…');
  if(!o.connected)return;
  var go=function(a,scene,ask){return function(){if(ask&&!confirm(ask))return;var c={type:'obs',action:a};if(scene)c.scene=scene;send(c)}};
  if(o.inScene)btn('LeurCast source',o.sourceOn?'on':'',go('sourceToggle'),box);
  if(o.studioMode)btn('Transition','',go('transition'),box);
  o.scenes.forEach(function(n){btn(n,o.program===n?'on':(o.studioMode&&o.preview===n?'pre':''),go(o.studioMode?'previewScene':'programScene',n),sc)});
  if(s.stream.allowed){
    btn(o.streaming?'Stop OBS stream':'Start OBS stream',o.streaming?'warn':'',go(o.streaming?'stopStreaming':'startStreaming',null,o.streaming?'Stop the OBS stream?':'Start streaming in OBS?'),rec);
    btn(o.recording?'Stop OBS recording':'Start OBS recording',o.recording?'warn':'',go(o.recording?'stopRecording':'startRecording',null,o.recording?'Stop the OBS recording?':null),rec);
  }
}
function section(id,items,make){var box=$(id);box.parentNode.hidden=items.length===0;box.textContent='';items.forEach(function(i){make(i,box)})}

// ---- Stage: what a presenter needs on the phone (the stage display, in the hand) and a clicker
function drawStageView(s){
  var L=s.live;
  $('ssec').textContent=L.hasLive?((L.title||'')+(L.section?' · '+L.section:'')+(L.position?'  '+L.position:'')):(!L.hasLive&&s.video)?('Video: '+s.video.title):'Nothing live';
  $('snow').textContent=L.black?'(blank output)':L.textCleared?'(lyrics hidden)':(L.current||'');
  $('snext').textContent=L.next||(L.nextItem?('Next item: '+L.nextItem):'—');
  $('snotesBox').hidden=!L.notes;$('snotes').textContent=L.notes||'';
  $('ssermon').hidden=!s.sermon.on;if(s.sermon.on){$('ssermonpage').textContent=s.sermon.page;$('ssermontext').textContent=s.sermon.text}
}
// Round 40: the time and the service clock come from the computer running LeurCast (skew allows for this phone's own clock), so the
// phone, LeurCast and the stage show the same numbers. Elapsed stands still after End Live; before the start it says "Starts in".
var skew=0;
function dur(ms){var t=Math.max(0,Math.floor(ms/1000)),h=Math.floor(t/3600),m=Math.floor(t%3600/60),x=t%60;return (h?h+':'+(m<10?'0':''):'')+m+':'+(x<10?'0':'')+x}
function tickClock(){var now=Date.now()+skew,d=new Date(now);$('clockv').textContent=d.toLocaleTimeString([], {hour:'numeric',minute:'2-digit'});
  var sv=state&&state.service,box=$('selapsed');if(!box)return;
  if(sv&&sv.startedAt!==null){box.hidden=false;box.className='selapsed'+(sv.endedAt?' ended':'');$('selapsedl').textContent=sv.rehearsal?'Rehearsal':sv.endedAt?'Service ended':'Service';$('selapsedv').textContent=dur((sv.endedAt||now)-sv.startedAt)}
  else if(sv&&sv.startsAt!==null&&sv.startsAt>now&&sv.startsAt-now<6*3600000){box.hidden=false;box.className='selapsed soon';$('selapsedl').textContent='Starts in';$('selapsedv').textContent=dur(sv.startsAt-now+999)}
  else box.hidden=true;
  // Round 205: the planned time left of the item on screen (below zero: how far over).
  var it=sv&&sv.item,ib=$('sleft');ib.hidden=!it;if(it){var lf=it.totalMs-it.spentMs-(it.since===null?0:Math.max(0,now-it.since));ib.className='selapsed'+(lf<0?' over':'');$('sleftv').textContent=(lf<=-1000?'-':'')+dur(lf<0?-lf:lf+999);ib.title=it.title}}

// ---- Flow and Slides. Flow opens an item's slides to pick from (round 41); an item with one slide goes on screen at once.
var pickG=null; // the first slide of the item opened from Flow (or with the arrows); null: Slides follows what is live
function itemOf(gs,first){for(var i=0;i<gs.length;i++)if(gs[i].first===first)return i;return -1}
function openItem(g){if(g.ids.length<2){send({type:'goto',slideId:g.first});flash('On screen: '+g.name,true);return}pickG=g.first;show('slides')}
function drawFlow(gs,gi,active){
  var sig=outRev+'|'+gi+'|'+pickG;if(sig===flowSig)return;flowSig=sig;
  var box=$('flowlist');box.textContent='';
  $('flowcount').textContent=gs.length?String(gs.length):'';
  if(!gs.length){var e=mk('div','empty',undefined,box);mk('b',undefined,'Nothing to show yet',e);mk('span',undefined,'Open a service in LeurCast and put a slide on screen.',e);return}
  var cur=null;
  gs.forEach(function(g,i){
    var b=mk('button',i===gi?'cur':g.first===pickG?'pick':'',undefined,box);
    mk('span','num',String(i+1),b);var f=mk('span','fl',undefined,b);mk('b',undefined,g.name,f);mk('span',undefined,g.ids.length+(g.ids.length===1?' slide · tap to show':' slides'),f);
    if(g.long)mk('span','longs',g.long===1?'1 too long':g.long+' too long',b);
    if(i===gi){mk('span','livetag','LIVE',b);cur=b}
    var go=mk('span','go2',undefined,b);go.appendChild(ic(g.ids.length<2?'play':'right'));
    b.onclick=function(){openItem(g)};
  });
  if(cur)cur.scrollIntoView({block:'nearest'});
}
var thumbW=0;
function fitThumbs(){
  var first=document.querySelector('#slides .th');if(!first)return;var w=first.clientWidth;if(!w)return;thumbW=w;
  var sc='scale('+(w/THUMB_W)+')',all=document.querySelectorAll('#slides .tc');for(var i=0;i<all.length;i++)all[i].style.transform=sc;
}
window.addEventListener('resize',function(){if(tab==='slides')requestAnimationFrame(fitThumbs)});
function cdText(){var t=(state&&state.timers||[]).filter(function(x){return x.id==='cd:main'})[0];return t&&t.text?(t.running?'':'Paused · ')+t.text:''}
function tickCountdown(){var c=$('cdLive');if(!c)return;var t=cdText();if(c.textContent!==t)c.textContent=t;c.style.display=t?'':'none'}
function drawSlides(gs,gi,active){
  var pi=pickG?itemOf(gs,pickG):-1;if(pickG&&pi<0)pickG=null;
  var at=pi>=0?pi:(gi>=0?gi:0),g=gs[at];
  var sig=outRev+'|'+active+'|'+(g?g.first:'');if(sig===slideSig)return;slideSig=sig;
  var box=$('slides');box.textContent='';
  var ids=g?g.ids:[];
  $('slidecount').textContent=ids.length?(ids.length+(ids.length===1?' slide':' slides')):'';$('slidegroup').textContent=g?g.name:'';
  $('gprev').disabled=at<=0;$('gnext').disabled=at>=gs.length-1;
  $('gprev').onclick=function(){if(at>0){pickG=gs[at-1].first;slideSig='';draw(state)}};
  $('gnext').onclick=function(){if(at<gs.length-1){pickG=gs[at+1].first;slideSig='';draw(state)}};
  if(!ids.length){var e=mk('div','empty',undefined,box);e.style.gridColumn='1 / -1';mk('b',undefined,'No slides yet',e);mk('span',undefined,'Open a service or song in LeurCast.',e);return}
  var byId={};outline.forEach(function(sl){byId[sl.id]=sl});
  var activeEl=null;
  ids.forEach(function(id,i){
    var sl=byId[id];var b=mk('button','sl'+(id===active?' cur':''),undefined,box);b.setAttribute('aria-label','Slide '+(i+1)+(sl.label?' '+sl.label:'')+(id===active?' (live)':'')+(sl.tooLong?' (text too long)':''));
    var th=mk('div','th',undefined,b);
    var look=sl.look;
    if(look&&look.poster){var pi2=mk('img',undefined,undefined,th);pi2.alt='';pi2.src='/media/'+look.poster+'?t='+encodeURIComponent(tok)+'&thumb=1';pi2.style.cssText='position:absolute;inset:0;width:100%;height:100%;object-fit:cover';var pl=mk('div','play',undefined,th);pl.appendChild(ic('play'))}
    else if(look&&!PREVIEW){var tc=mk('div','tc',undefined,th);if(thumbW)tc.style.transform='scale('+(thumbW/THUMB_W)+')';try{tc.appendChild(drawThumb(look))}catch(x){tc.remove();mk('div','tx',sl.text||'',th)}}
    else mk('div','tx',sl.text||'(no words)',th);
    // Round 225: the same mark as on the operator's card.
    if(sl.tooLong)mk('span','long','Text too long',th);
    // Round 160: the countdown's time on its live card, as on the desk.
    if(sl.countdown&&id===active){var cl=mk('div','cdl',cdText(),th);cl.id='cdLive';if(!cl.textContent)cl.style.display='none'}
    var m=mk('div','meta',undefined,b);mk('span','n',String(i+1),m);mk('span','lab',sl.label||'Slide',m);if(id===active)mk('span','livetag','LIVE',m);
    // Round 174: a web page cannot go to the stream alone: say why instead of "Sent".
    if(toStream&&sl.noStream){b.classList.add('nost');b.setAttribute('aria-label',b.getAttribute('aria-label')+' (not for the stream alone)');mk('span','nostag','Not for stream only',m)}
    b.onclick=function(){if(toStream&&sl.noStream){flash(sl.noStream);clearTimeout(flash.t);flash.t=setTimeout(function(){$('flash').hidden=true},9000)}else if(toStream){send({type:'streamSend',slideId:id});flash('Sent to the stream: slide '+(i+1),true)}else send({type:'goto',slideId:id})};
    if(id===active)activeEl=b;
  });
  requestAnimationFrame(fitThumbs);
  if(activeEl&&active!==lastActive)activeEl.scrollIntoView({block:'center'});
  lastActive=active;
}
function loadOutline(s){
  if(s.outlineRev===outRev)return;
  api('/api/outline').then(function(o){outRev=o.rev;outline=o.slides||[];slideSig='';flowSig='';if(state)draw(state)}).catch(function(){});
}

// ---- Bible: find a passage, read it here, and put it on the audience screen
function opt(sel,value,label){var o=mk('option',undefined,label,sel);o.value=value;return o}
function loadBible(){
  if(bibleLoaded)return;bibleLoaded=true;
  api('/api/bible').then(function(j){
    var v=$('bver');v.textContent='';
    if(!j.versions||!j.versions.length){$('bres').textContent='';var e=mk('div','empty',undefined,$('bres'));mk('b',undefined,'No Bible in LeurCast yet',e);mk('span',undefined,'Add a translation in LeurCast → Scripture.',e);return}
    j.versions.forEach(function(x){opt(v,x.abbr,x.abbr+' — '+x.name)});
    var saved='';try{saved=localStorage.getItem('cd-bible-v')||''}catch(e){}
    if(saved&&j.versions.some(function(x){return x.abbr===saved}))v.value=saved;
    loadBooks();
  }).catch(function(e){bibleLoaded=false;if(e.message!=='auth')flash(e.message)});
}
function ver(){return $('bver').value}
function loadBooks(){
  api('/api/bible/books?v='+encodeURIComponent(ver())).then(function(j){
    var b=$('bbook');b.textContent='';opt(b,'','Book');(j.books||[]).forEach(function(x){opt(b,String(x.n),x.name)});
    $('bch').textContent='';opt($('bch'),'','Chapter');$('bvs').textContent='';opt($('bvs'),'','Verse');
  }).catch(function(e){if(e.message!=='auth')flash(e.message)});
}
function loadChapters(){
  var n=$('bbook').value;$('bch').textContent='';opt($('bch'),'','Chapter');$('bvs').textContent='';opt($('bvs'),'','Verse');if(!n)return;
  api('/api/bible/chapters?v='+encodeURIComponent(ver())+'&b='+n).then(function(j){bchap=j.chapters||[];bchap.forEach(function(c){opt($('bch'),String(c.chapter),String(c.chapter))})}).catch(function(){});
}
var bchap=[];
function loadVerses(){
  var c=Number($('bch').value),vs=$('bvs');vs.textContent='';opt(vs,'','All verses');
  var ch=bchap.filter(function(x){return x.chapter===c})[0];if(ch)for(var i=1;i<=ch.verses;i++)opt(vs,String(i),String(i));
  pickRef();
}
function pickRef(){
  var b=$('bbook'),c=$('bch').value,v=$('bvs').value;if(!b.value)return;
  var name=b.options[b.selectedIndex].textContent;bref=name+(c?' '+c+(v?':'+v:''):'');$('bq').value=bref;
}
// A reference split into book, chapter and verses ("1 John 3:16-18" → 1 John, 3, 16, 18). Null when it is not one.
function parseRef(r){var m=/^(.+?)\\s+(\\d+)(?::(\\d+)(?:\\s*-\\s*(\\d+))?)?$/.exec((r||'').trim());if(!m)return null;return {book:m[1],ch:Number(m[2]),from:m[3]?Number(m[3]):0,to:m[4]?Number(m[4]):(m[3]?Number(m[3]):0)}}
var bShown=null,bPick=null,bLive=null;
// Preview: the whole chapter is listed so a verse next to the one asked for is one tap away; the asked-for verses are picked.
function preview(){
  var q=$('bq').value.trim();if(!q)return flash('Type a reference like John 3:16, or pick a book and chapter.');
  var r=parseRef(q),ask=r?r.book+' '+r.ch:q;
  api('/api/bible/passage?v='+encodeURIComponent(ver())+'&ref='+encodeURIComponent(ask)).then(function(j){
    if(!j.ok){return searchWords(q,j.error)}
    var got=parseRef(j.reference)||{book:ask,ch:0,from:0,to:0};
    bShown={book:got.book,ch:got.ch,verses:j.verses,v:ver()};
    bPick=r&&r.from?{from:r.from,to:Math.max(r.from,r.to)}:null;
    bref=bPick?refOf(bPick):(got.book+' '+got.ch);$('bq').value=bref;
    drawPassage(true);
  }).catch(function(e){if(e.message!=='auth')flash(e.message)});
}
function refOf(p){return bShown.book+' '+bShown.ch+':'+p.from+(p.to>p.from?'-'+p.to:'')}
function isLiveVerse(n){if(!bLive||!bShown||bLive.v!==bShown.v||bLive.book!==bShown.book||bLive.ch!==bShown.ch)return false;return !bLive.from||(n>=bLive.from&&n<=bLive.to)}
function drawPassage(scroll){
  var r=$('bres');r.textContent='';if(!bShown)return;
  var c=mk('div','card',undefined,r);var h=mk('div','lab2',undefined,c);h.appendChild(ic('bible'));mk('span',undefined,bShown.book+' '+bShown.ch+' · '+bShown.v,h);
  var first=null;
  bShown.verses.forEach(function(x){
    var picked=bPick&&x.verse>=bPick.from&&x.verse<=bPick.to,live=isLiveVerse(x.verse);
    var b=mk('button','verse'+(picked?' pick':'')+(live?' live':''),undefined,c);
    if(live){var vb=mk('span','vb',undefined,b);vb.appendChild(ic('bible'))}
    mk('sup',undefined,String(x.verse),b);b.appendChild(document.createTextNode(x.text));
    if(picked)mk('span','pvtag','PREVIEW',b).style.marginLeft='6px';
    if(live)mk('span','livetag','LIVE',b).style.marginLeft='6px';
    b.onclick=function(){
      // A second tap next to the picked verses extends them (a range); a tap elsewhere picks that verse alone.
      if(bPick&&(x.verse===bPick.to+1||x.verse===bPick.from-1))bPick={from:Math.min(bPick.from,x.verse),to:Math.max(bPick.to,x.verse)};
      else bPick={from:x.verse,to:x.verse};
      bref=refOf(bPick);$('bq').value=bref;drawPassage(false);
    };
    if(!first&&(picked||live))first=b;
  });
  if(scroll&&first)first.scrollIntoView({block:'center'});
}
function searchWords(q,why){
  api('/api/bible/search?v='+encodeURIComponent(ver())+'&q='+encodeURIComponent(q)).then(function(j){
    var r=$('bres');r.textContent='';bShown=null;
    if(!j.hits||!j.hits.length){mk('div','empty',why||'Nothing found.',r);return}
    mk('div','lab2',j.hits.length+' verses found',r);
    j.hits.forEach(function(h){var b=mk('button','hit',undefined,r);mk('b',undefined,h.reference,b);b.appendChild(document.createTextNode(h.text));b.onclick=function(){$('bq').value=h.reference;preview()}});
  }).catch(function(e){if(e.message!=='auth')flash(e.message)});
}
function sendBible(){
  var q=$('bq').value.trim()||bref;if(!q)return flash('Pick a passage first.');
  send({type:'scripture',version:ver(),reference:q});flash('Sent to output: '+q,true);
  var r=parseRef(q);bLive=r?{v:ver(),book:r.book,ch:r.ch,from:r.from,to:r.to,ref:q}:{v:ver(),book:'',ch:0,from:0,to:0,ref:q};
  $('bnow').hidden=false;$('bnowref').textContent=q+' · '+ver();
  if(bShown)drawPassage(false);
}

// ---- Chat
function drawUnread(){var d=$('chatdot');d.hidden=unread===0;d.textContent=String(unread)}
function addChat(m){
  var log=$('chatlog'),ph=log.querySelector('.empty');if(ph)ph.remove();
  var d=mk('div','bub'+(m.from==='operator'?'':' me'),undefined,log);mk('b',undefined,m.from==='operator'?(m.name||'Operator'):(m.name||'You'),d);d.appendChild(document.createTextNode(m.text));
  log.scrollTop=log.scrollHeight;
}
function chatEmpty(){var log=$('chatlog');log.textContent='';var e=mk('div','empty',undefined,log);mk('b',undefined,'Message the operator',e);mk('span',undefined,'Ask for a song, a slide, or say when to move on.',e)}
function pollChat(){
  if(!can('chat'))return;
  api('/api/chat?since='+chatId).then(function(j){
    if(chatEpoch!==null&&(j.epoch!==chatEpoch||j.lastId<chatId)){chatId=0;chatEmpty();chatEpoch=j.epoch;return pollChat()}
    chatEpoch=j.epoch;
    j.messages.forEach(function(m){addChat(m);chatId=Math.max(chatId,m.id);if(!chatFirst&&m.from==='operator'&&tab!=='chat'){unread++;drawUnread();flash('Operator: '+m.text)}});
    chatFirst=false;
  }).catch(function(){})
}
function sendChat(text){
  var t=(typeof text==='string'?text:$('ctext').value).trim();if(!t)return;
  var name=$('cname').value.trim();try{localStorage.setItem('shepherd-name',name)}catch(e){}
  api('/api/chat',{name:name,text:t}).then(function(){if(typeof text!=='string')$('ctext').value='';pollChat()}).catch(function(e){if(e.message!=='auth')flash(e.message)});
}
// Round 189: a library with more than the page shows gets a search box, so every photo and video can be found.
var photoT=null,photoSeq=0;
function closePhotos(){$('qPhotos').hidden=true;$('qPhotoFind').hidden=true}
function loadPhotos(){
  if(!$('qPhotos').hidden){closePhotos();return}
  $('qPhotoQ').value='';showPhotos('')
}
function showPhotos(q){
  var box=$('qPhotos'),seq=++photoSeq;
  api('/api/photos'+(q?'?q='+encodeURIComponent(q):'')).then(function(r){
    if(seq!==photoSeq)return;
    box.textContent='';var list=(r&&r.photos)||[],total=(r&&r.total)||list.length;
    if(!q)$('qPhotoFind').hidden=total<=list.length;
    $('qPhotoN').textContent=total>list.length?'The newest '+list.length+' of '+total+' are shown. Type part of a name to find the others.':total+' found';
    if(!list.length){var m=document.createElement('div');m.className='muted';m.textContent=q?'Nothing has that name.':'No photos or videos in the media library yet.';box.appendChild(m)}
    list.forEach(function(p){var vid=p.kind==='video';var b=document.createElement('button');b.title=p.name;b.setAttribute('aria-label',(vid?'Play ':'Show ')+p.name);var im=document.createElement('img');im.alt='';im.loading='lazy';im.src='/media/'+p.id+'?t='+encodeURIComponent(tok)+'&thumb=1';im.onerror=function(){im.remove();b.classList.add('nothumb')};b.appendChild(im);
      if(vid){b.classList.add('vid');var pl=document.createElement('span');pl.className='play';pl.textContent='\u25B6';b.appendChild(pl);var nm=document.createElement('span');nm.className='nm';nm.textContent=p.name;b.appendChild(nm)}
      b.onclick=function(){api('/api/quick',{photo:p.id,full:true,target:'audience'}).then(function(){closePhotos();flash(vid?'Playing on the screen':'On the screen until the next slide',true)}).catch(function(e){if(e.message!=='auth')flash(e.message)})};box.appendChild(b)});
    box.hidden=false
  }).catch(function(e){if(e.message!=='auth')flash(e.message)});
}
// Round 209: ready = one of the operator's ready-made messages; the words being typed stay.
function sendQuick(target,full,ready){
  var t=ready||$('qtext').value.trim();if(!t)return;
  api('/api/quick',{text:t,target:target,seconds:quickSecs,position:'lower',full:!!full,look:$('qLook').value}).then(function(){if(!ready)$('qtext').value='';flash(full?'On the screen until the next slide':'Shown for '+secsText(quickSecs),true)}).catch(function(e){if(e.message!=='auth')flash(e.message)});
}

// ---- Keeping up with LeurCast: pushed state (a change shows within a quarter of a second), with polling as the fallback
// Round 155: the chat is fetched when the state says it changed (chatRev), with a slow poll only as a fallback.
var chatRev=null;
function apply(s){if(s.service&&s.service.serverNow)skew=s.service.serverNow-Date.now();state=s;draw(s);loadOutline(s);tickClock();if(s.chatRev!==undefined&&s.chatRev!==chatRev){var first=chatRev===null;chatRev=s.chatRev;if(!first&&s.chatRev)pollChat()}}
function refresh(){return api('/api/state').then(apply).catch(function(e){if(e.message!=='auth')$('title').textContent='Connection lost…'})}
function connect(){
  if(PREVIEW||!window.EventSource)return;
  if(es)es.close();
  // Round 157: the whole state when connected, then only the parts that changed (d=1).
  es=new EventSource('/api/events?t='+encodeURIComponent(tok)+'&d=1');
  es.onmessage=function(e){setConn(true);try{apply(JSON.parse(e.data))}catch(x){}};
  es.addEventListener('patch',function(e){setConn(true);if(!state)return;try{var p=JSON.parse(e.data),n={},k;for(k in state)n[k]=state[k];for(k in p)n[k]=p[k];apply(n)}catch(x){}});
  es.onopen=function(){setConn(true)};
  es.onerror=function(){setConn(false)};
  es.addEventListener('auth',function(){logout()});
}
function start(){
  $('login').hidden=true;$('app').hidden=false;stopAll();
  if(!PREVIEW)keepAwake();
  refresh();connect();pollChat();tickClock();
  poll=setInterval(function(){if(!es||es.readyState!==1){refresh();if(es&&es.readyState===2)connect()}},1500);
  chatT=setInterval(pollChat,15000);picT=setInterval(tickPic,500);clockT=setInterval(tickClock,1000);
  if(PREVIEW)setConn(true);
}
document.addEventListener('visibilitychange',function(){syncScreen();if(!document.hidden&&tok&&!$('app').hidden){refresh();if(!es||es.readyState===2)connect()}});

// ---- Buttons
$('go').onclick=function(){login()};$('pin').onkeydown=function(e){if(e.key==='Enter')login()};
[['prev','previous'],['next','next'],['fprev','previous'],['fnext','next'],['sprev','previous'],['snextbtn','next']].forEach(function(x){$(x[0]).onclick=function(){send({type:x[1]})}});
$('shrink').onclick=function(){setSmall(!small)};
[['zIn','in'],['zOut','out'],['zReset','reset'],['zL','left'],['zR','right'],['zU','up'],['zD','down']].forEach(function(z){$(z[0]).onclick=function(){send({type:'zoom',step:z[1]})}});
[['sermonprev','previous'],['sermonnext','next'],['ssermonprev','previous'],['ssermonnext','next']].forEach(function(x){$(x[0]).onclick=function(){send({type:'sermon',op:x[1]})}});
var tbs=document.querySelectorAll('[data-tabbtn]');for(var i=0;i<tbs.length;i++)(function(b){b.onclick=function(){if(b.getAttribute('data-tabbtn')==='slides')pickG=null;show(b.getAttribute('data-tabbtn'))}})(tbs[i]);
$('gear').onclick=function(){$('sheet').hidden=false};$('sheetclose').onclick=function(){$('sheet').hidden=true};$('sheet').onclick=function(e){if(e.target===$('sheet'))$('sheet').hidden=true};
$('out').onclick=logout;
$('fullbtn').onclick=function(){toggleFull()};
$('wake').onclick=function(){awakeNow();setTimeout(function(){flash(awake.on?'The screen stays on while LeurCast is open.':'Tap anywhere once more; the phone needs a tap before it keeps the screen on.',awake.on)},400)};
$('csend').onclick=function(){sendChat()};$('ctext').onkeydown=function(e){if(e.key==='Enter')sendChat()};
var chips=$('chips');['Repeat the chorus','Go to the next song','Hold this slide','Back one slide','Show the lyrics','Blank the screen'].forEach(function(t){btn(t,'',function(){sendChat(t)},chips)});
$('qSecSel').onchange=function(){quickSecs=Number(this.value)||quickMax;try{localStorage.setItem('cd.quickSecs',String(quickSecs))}catch(e){}};$('qPhotoQ').addEventListener('input',function(){var q=this.value.trim();clearTimeout(photoT);photoT=setTimeout(function(){showPhotos(q)},250)});$('qTake').onclick=function(){send({type:'quickClear'})};$('qAud').onclick=function(){sendQuick('audience')};$('qFull').onclick=function(){sendQuick('audience',true)};$('qPhoto').onclick=loadPhotos;$('qStage').onclick=function(){sendQuick('stage')};
$('bver').onchange=function(){try{localStorage.setItem('cd-bible-v',ver())}catch(e){}loadBooks();$('bres').textContent=''};
$('bbook').onchange=function(){loadChapters();pickRef()};$('bch').onchange=loadVerses;$('bvs').onchange=pickRef;
$('toScreen').onclick=function(){setSendTo(false)};$('toStream').onclick=function(){setSendTo(true)};
$('bgo').onclick=preview;$('bq').onkeydown=function(e){if(e.key==='Enter')preview()};$('bprev').onclick=preview;$('bsend').onclick=sendBible;
// Volume keys cannot be read by a web page, but a Bluetooth clicker paired with the phone types arrows or Page Up / Page Down.
document.addEventListener('keydown',function(e){
  if(!tok||$('app').hidden||e.ctrlKey||e.metaKey||e.altKey)return;var t=e.target&&e.target.tagName;if(t==='INPUT'||t==='SELECT'||t==='TEXTAREA')return;
  var k=e.key;
  if(k==='PageDown'||k==='ArrowRight'||k==='ArrowDown'||k===' '){e.preventDefault();send({type:'next'})}
  else if(k==='PageUp'||k==='ArrowLeft'||k==='ArrowUp'){e.preventDefault();send({type:'previous'})}
  else if(k==='.'||k==='b'||k==='B'){e.preventDefault();send({type:'black',state:'toggle'})}
});
try{$('cname').value=localStorage.getItem('shepherd-name')||''}catch(e){}
chatEmpty();setSmall(small);
function applyDesign(){
  var host=$('actionsBody');
  (DESIGN.sections||[]).forEach(function(x){
    var els=document.querySelectorAll('[data-sec="'+x.id+'"]');
    for(var i=0;i<els.length;i++){var el=els[i];if(el.parentNode===host)host.appendChild(el);if(x.show)el.classList.remove('off');else el.classList.add('off')}
  });
}
applyDesign();
// A person's QR code opens the remote with their code after # (never sent to the network as part of the address): sign in with it.
var hc=/[#&]code=(\\d{6})/.exec(location.hash||'');
if(hc&&!PREVIEW){try{history.replaceState(null,'',location.pathname)}catch(e){}login(hc[1])}
else if(PREVIEW){if(PREVIEW.screen==='app')start()}else if(tok)start();
})();`

/** JSON that is safe inside a <script> element. */
export const scriptJson = (v: unknown): string => JSON.stringify(v).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')

const tabBtn = (id: string, label: string, icon: string, sec?: string): string =>
  `<button data-tabbtn="${id}"${sec ? ` data-sec="${sec}"` : ''} aria-label="${label}">${icon}<span>${label}</span>${id === 'chat' ? '<span id="chatdot" class="dot" hidden></span>' : ''}</button>`

/**
 * The phone remote. `design` sets its colours, sizes, title and which sections show in which order. `preview` (used only by the
 * designer inside LeurCast) fills it with a snapshot of the real state, and its buttons do nothing.
 */
export function remotePage(nonce: string, churchName: string, design?: RemoteDesign, preview?: RemotePreview): string {
  const d = fullDesign(design)
  const safeName = (d.title || churchName).replace(/[<>&"']/g, '').slice(0, 80) || 'LeurCast'
  const I = ICONS
  return `${HEAD('LeurCast remote', nonce, REMOTE_CSS + MOTION_CSS + remoteDesignCss(d) + '.off{display:none !important}', true)}<body>
<div id="login"><img src="${BRAND_ICON_URI}" width="56" height="56" alt="LeurCast"><h1>${safeName}</h1><p class="muted">Enter the PIN or your access code from LeurCast → Phone, OBS and vMix, or scan your QR code.</p>
<input id="pin" inputmode="numeric" autocomplete="off" maxlength="8" placeholder="PIN or access code"><div id="err"></div><button id="go" class="go full">Connect</button></div>
<div id="app" hidden>
<div id="pinned">
<header id="top"><img src="${BRAND_ICON_URI}" alt=""><div class="grow"><b id="hname">${safeName}</b><span id="who"></span></div>
<span id="livebadge" class="badge"><i></i><span>Off air</span></span><button id="gear" aria-label="Settings">${I.gear}<span id="conn"></span></button></header>
<div id="reconn" role="status" hidden><b>Reconnecting…</b> The last picture stays on screen until LeurCast answers again.</div>
<div id="dock"><div data-sec="live"><div class="pic" id="pic"><div class="fb">Connecting…</div><span class="sb" hidden></span><div class="st"></div><div class="cap" id="title">Connecting…</div></div></div>
<div id="timebar"><div id="clock">${I.clock}<span id="clockv">--:--</span></div><div id="selapsed" class="selapsed" hidden><small id="selapsedl">Service</small><b id="selapsedv"></b></div><div id="sleft" class="selapsed" hidden><small>Left</small><b id="sleftv"></b></div><div id="ttimers"></div>
<button id="shrink" aria-label="Hide the screen picture" aria-expanded="true">${I.up}</button></div></div>
</div>
<div id="flash" class="card" hidden></div>
<main>
<section data-tab="actions" id="actionsBody">
<div data-sec="controls"><div class="g2"><button id="prev" class="act g">${I.left}<span>Previous</span></button><button id="next" class="act g">${I.right}<span>Next</span><small id="nextSub"></small></button></div>
<div id="items" class="g2 gap"></div><div id="nextTxt" class="nx"></div>
<div id="webSec" class="gap" hidden><div class="h">${I.globe}<span id="webName">Web page on the screen</span></div><div class="card" id="web"></div></div></div>
<div data-sec="screen"><div class="h">${I.screen}Output</div><div id="ctl" class="g3"></div></div>
<div data-sec="video"><div id="videoSec" hidden><div class="h">${I.screen}Video on the screen</div><div class="card" id="video"></div></div></div>
<div data-sec="streamContent" hidden><div class="h">${I.stream}What the stream shows</div><div class="card" id="scont"></div></div>
<div id="zoomBox" data-sec="zoom"><div class="h">${I.zoomIn}Zoom</div><div class="zrow"><button id="zOut" aria-label="Zoom out">${I.zoomOut}</button><button id="zReset" aria-label="Reset zoom">${I.reset}<b id="zLabel">100%</b></button><button id="zIn" aria-label="Zoom in">${I.zoomIn}</button></div><div id="zPad" class="g4 gap" hidden><button id="zL" aria-label="Move left">${I.left}</button><button id="zU" aria-label="Move up">${I.up}</button><button id="zD" aria-label="Move down">${I.down}</button><button id="zR" aria-label="Move right">${I.right}</button></div></div>
<div id="sermon" hidden><div class="h">${I.notes}Sermon notes</div><div id="sermonpage" class="muted"></div><div id="sermontext"></div>
<div class="g2 gap"><button id="sermonprev">${I.left}Page</button><button id="sermonnext">Page${I.right}</button></div></div>
<div data-sec="stage" hidden><div class="h">${I.stage}Stage display</div><div id="stagebtns" class="row"></div></div>
<div data-sec="camera" hidden><div class="h">${I.camera}Camera on the stream</div><div id="camera" class="row"></div><div id="camsaved" class="row gap" hidden></div><div id="camsrc" class="row gap" hidden></div><button id="campics" class="full gap" hidden></button><div id="camwall" class="cwall gap" hidden></div>
<div id="ptz" hidden><div class="h">Move the camera</div><div id="ptzpad" class="row three hold"></div><div id="ptzzoom" class="row two gap hold"></div><div id="ptzpre" class="row gap"></div></div></div>
<div data-sec="macros" hidden><div class="h">${I.actions}Macros</div><div id="macros" class="row"></div></div>
<div data-sec="timers" hidden><div class="h">${I.timer}Timers</div><div id="timers" class="row"></div></div>
<div data-sec="messages" hidden><div class="h">${I.message}Messages</div><div id="messages" class="row"></div></div>
<div data-sec="props" hidden><div class="h">${I.layers}Props</div><div id="props" class="row"></div></div>
<div id="quickBox" data-sec="quick" hidden><div class="h">${I.megaphone}Announce on screen</div><div class="card"><textarea id="qtext" maxlength="200" rows="2" placeholder="Short announcement (a new line stays a new line in Full screen)" autocomplete="off"></textarea><div class="g2 gap"><button id="qAud">${I.screen}To audience</button><button id="qStage">${I.stage}To stage</button></div><div class="qopts gap muted"><label>On stage <select id="qLook" class="inline" aria-label="How it looks on the stage"><option value="normal">normal</option><option value="big">large</option><option value="flash">large, flashing</option></select></label><span id="qToBox"><label>Ready-made go to <select id="qTo" class="inline" aria-label="Ready-made messages go to"><option value="stage">stage</option><option value="audience">audience</option><option value="both">both</option></select></label></span></div><div id="qReady" class="qready gap" hidden></div><div class="g2 gap"><button id="qFull">${I.screen}Full screen on the audience</button><button id="qPhoto">${I.screen}A photo or video…</button></div><div id="qPhotoFind" class="gap" hidden><input id="qPhotoQ" type="search" maxlength="100" placeholder="Find a photo or video" aria-label="Find a photo or video by name"><div id="qPhotoN" class="muted" role="status"></div></div><div id="qPhotos" class="photos gap" hidden></div><button id="qTake" class="warn full gap" hidden>${I.clear}<span>Take it down</span></button><div class="muted gap">To audience and To stage show it over the screen for <select id="qSecSel" class="inline" aria-label="How long it stays" data-phone-quick-time><option value="20">20 seconds</option></select> (the longest the operator allows is <span id="qSecs">20 seconds</span>). Full screen puts the words on the whole audience screen until the next slide. A photo or video… lists the media library: tap a photo to show it, or a video (▶) to play it with its sound.</div></div></div>
<div data-sec="audio"><div class="h">${I.music}Background music</div><div class="card" id="audio"></div></div>
<div data-sec="stream" hidden><div class="h">${I.stream}Stream and recording</div><div id="stream"></div></div>
<div data-sec="obs" hidden><div class="h">${I.camera}OBS</div><div id="obsst" class="muted"></div><div id="obs" class="row"></div><div id="obsscenes" class="row"></div><div id="obsrec" class="row gap"></div></div>
<div data-sec="vmix" hidden><div class="h">${I.camera}vMix</div><div id="vmixst" class="muted"></div><div id="vmix" class="row"></div><div id="vmixrec" class="row gap"></div></div>
</section>
<section data-tab="stage" hidden>
<div class="card"><div class="lab2"><span class="nw">Now ·</span><span id="ssec"></span></div><div id="snow" class="snow"></div></div>
<div class="card gap"><div class="lab2">Next</div><div id="snext" class="snext"></div></div>
<div id="snotesBox" class="card notes gap" hidden><div class="lab2">${I.notes}Notes</div><div id="snotes"></div></div>
<div id="ssermon" class="gap" hidden><div class="card notes"><div class="lab2">Sermon notes · <span id="ssermonpage"></span></div><div id="ssermontext"></div></div><div class="g2 gap"><button id="ssermonprev">${I.left}Page</button><button id="ssermonnext">Page${I.right}</button></div></div>
<div data-sec="sclick" class="g2 clicker"><button id="sprev" class="act g">${I.left}<span>Previous</span></button><button id="snextbtn" class="act g">${I.right}<span>Next</span></button></div>
</section>
<section data-tab="flow" hidden><div class="h">${I.flow}Service flow <span id="flowcount" class="tag"></span></div><div class="muted">Tap an item to see its slides. An item with one slide goes on screen at once.</div><div id="flowlist" class="list gap"></div></section>
<section data-tab="slides" data-sec="slides" hidden><div class="shead"><button id="gprev" aria-label="Previous item">${I.left}</button><div><b id="slidegroup"></b><span><span id="slidecount"></span> · tap a slide to show it</span></div><button id="gnext" aria-label="Next item">${I.right}</button></div><div id="sendTo" data-sec="streamContent" class="g2" hidden><button id="toScreen" class="on">${I.screen}<span>Audience screen</span></button><button id="toStream">${I.stream}<span>Stream only</span></button></div><div id="slides" class="slides"></div></section>
<section data-tab="bible" hidden><div class="card"><div class="sendrow"><select id="bver" aria-label="Translation"></select><input id="bq" placeholder="John 3:16 or words" autocomplete="off" aria-label="Reference or words"><button id="bgo" class="go" aria-label="Find">${I.search}</button></div>
<div class="g3 tight"><select id="bbook" aria-label="Book"></select><select id="bch" aria-label="Chapter"></select><select id="bvs" aria-label="Verse"></select></div>
<div id="bnow" class="bnow" hidden>${I.bible}<span>On output: <b id="bnowref"></b></span></div></div>
<div id="bres" class="gap"></div>
<div class="g2 bacts"><button id="bprev">${I.eye}Preview</button><button id="bsend" class="go">${I.send}Send to Output</button></div>
<div class="muted">Tap a verse to pick it. The picked verse is blue; verses on the output are red, with a Bible mark.</div></section>
<section data-tab="chat" data-sec="chat" hidden><div class="chathead"><span class="ci">${I.chat}</span><b>Operator</b><span id="chatlive" class="badge"><i></i><span>Off air</span></span></div>
<div class="card"><div id="chatlog"></div></div><div id="chips" class="chips" aria-label="Quick messages"></div>
<div class="sendrow"><input id="cname" maxlength="24" placeholder="Your name" autocomplete="off"><input id="ctext" maxlength="300" placeholder="Message the operator" autocomplete="off" aria-label="Message"><button id="csend" class="go" aria-label="Send">${I.send}</button></div></section>
</main>
<div id="fpager" hidden><button id="fprev" aria-label="Previous slide">${I.left}</button><button id="fnext" aria-label="Next slide">${I.right}</button></div>
<nav id="tabs">${tabBtn('actions', 'Actions', I.actions)}${tabBtn('stage', 'Stage', I.stage)}${tabBtn('flow', 'Flow', I.flow, 'flow')}${tabBtn('slides', 'Slides', I.slides, 'slides')}${tabBtn('bible', 'Bible', I.bible)}${tabBtn('chat', 'Chat', I.chat, 'chat')}</nav>
<div id="sheet" hidden><div class="card"><div class="lab2">Remote</div><p class="muted">Signed in to ${safeName}. Changes on the computer show here within a moment; the dot on the gear is green while connected.</p>
<button id="fullbtn" class="full">Full screen</button><p class="muted">Or double-tap anywhere that is not a button. On an iPhone: Share › Add to Home Screen, then open the remote from that icon.</p><button id="wake" class="full">Keep the screen on</button><p class="muted">The screen stays on by itself while the remote is open (after your first tap).</p><button id="out" class="full gap warn">Sign out</button><button id="sheetclose" class="full gap">Close</button></div></div>
</div>
<script nonce="${nonce}">var DESIGN=${scriptJson(d)};var PREVIEW=${scriptJson(preview ?? null)};var IC=${scriptJson(ICONS)};${REMOTE_JS}</script></body></html>`
}

/** What the designer's preview shows: the real current state, the slide list, and which screen (sign-in or the remote). */
export interface RemotePreview { state: unknown; outline: unknown; screen: 'login' | 'app' }
