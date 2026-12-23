import { BRAND_ICON_URI } from '@shared/brand'
import { CAMERA_LAYOUTS } from '../../shared/camera'
import { STREAM_TRANSITIONS, STREAM_TRANSITION_MAX_MS, STREAM_TRANSITION_MIN_MS } from '../../shared/streamTransition'

/**
 * Round 154: the technician desk, a page for a laptop or desktop on the same network (see shared/desk.ts). It uses the phone
 * remote's commands and live state, laid out for a larger screen in four sections: Streaming, Cameras, Audio and Media.
 * No libraries, no outside requests; every name and title is inserted with textContent. The page's policy forbids inline style
 * attributes, so sizes that change (bars, meters) are set from the script.
 */

const CSS = `
:root{color-scheme:dark;--bg:#0d1117;--panel:#151b23;--raised:#1d2530;--line:#2a3441;--ink:#e6edf3;--muted:#8b98a7;--accent:#4f9cf9;--live:#ef4444;--ok:#22c55e;--warn:#f59e0b;--onaccent:#06101e}
*{box-sizing:border-box}html,body{margin:0;background:var(--bg);color:var(--ink);font:14px/1.4 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
button,select,input{font:inherit;color:inherit}
button{cursor:pointer;border:1px solid var(--line);background:var(--raised);border-radius:8px;padding:7px 12px;min-height:34px}
button:hover:not(:disabled){border-color:var(--muted)}button:disabled{opacity:.4;cursor:not-allowed}
button.on{border-color:var(--accent);background:rgba(79,156,249,.18);color:#cfe3ff}
button.primary{background:var(--accent);border-color:var(--accent);color:var(--onaccent);font-weight:600}
button.danger{background:var(--live);border-color:var(--live);color:#fff;font-weight:600}
button.confirm{background:var(--warn);border-color:var(--warn);color:#1a1200;font-weight:700}
select,input[type=text],input[type=password],input[type=search]{background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:7px 10px;min-height:34px}
input[type=range]{width:100%;accent-color:var(--accent)}
.hidden{display:none !important}
#login{max-width:420px;margin:8vh auto;padding:28px;background:var(--panel);border:1px solid var(--line);border-radius:16px;display:flex;flex-direction:column;gap:12px}
#login h1{margin:0;font-size:22px}#login p{margin:0;color:var(--muted)}#login label{display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--muted)}
#err{color:#fca5a5;min-height:1.2em}#wait{color:var(--warn)}
header{position:sticky;top:0;z-index:5;display:flex;align-items:center;gap:12px;padding:10px 18px;background:rgba(13,17,23,.94);border-bottom:1px solid var(--line);backdrop-filter:blur(6px)}
header img{width:28px;height:28px}header .t{display:flex;flex-direction:column;line-height:1.15}header .t b{font-size:15px}header .t span{font-size:12px;color:var(--muted)}
nav{display:flex;gap:4px;margin-left:12px}nav a{color:var(--muted);text-decoration:none;padding:6px 10px;border-radius:8px}nav a:hover{background:var(--raised);color:var(--ink)}
.grow{flex:1}.pill{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--line);border-radius:999px;padding:3px 10px;font-size:12px;color:var(--muted);white-space:nowrap}
.pill i{width:8px;height:8px;border-radius:50%;background:var(--muted)}.pill.ok i{background:var(--ok)}.pill.bad i{background:var(--live)}.pill.warn i{background:var(--warn)}
.pill.live{border-color:var(--live);color:#fecaca}.pill.live i{background:var(--live);animation:blink 1.2s infinite}
@keyframes blink{50%{opacity:.25}}
main{display:grid;grid-template-columns:repeat(auto-fit,minmax(460px,1fr));gap:16px;padding:16px 18px 40px;max-width:1800px;margin:0 auto}
section{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:14px 16px;display:flex;flex-direction:column;gap:12px;min-width:0;scroll-margin-top:70px}
section>h2{margin:0;font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);display:flex;align-items:center;gap:8px}
section>h2 .pill{margin-left:auto;text-transform:none;letter-spacing:0}
h3{margin:4px 0 0;font-size:12px;color:var(--muted);font-weight:600}
.row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.row.end{justify-content:flex-end}
.big{font-size:15px;padding:10px 16px}
.stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
.stat{background:var(--raised);border:1px solid var(--line);border-radius:10px;padding:8px 10px;min-width:0}.stat small{display:block;color:var(--muted);font-size:11px;text-transform:uppercase;letter-spacing:.05em}
.stat b{display:block;font-size:18px;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.stat b.good{color:var(--ok)}.stat b.busy{color:var(--warn)}.stat b.bad{color:#fca5a5}
.note{font-size:12px;color:var(--muted)}.note.warn{color:var(--warn)}.note.bad{color:#fca5a5}.note.good{color:var(--ok)}
.meter{height:8px;background:var(--raised);border-radius:999px;overflow:hidden}.meter>div{height:100%;width:0;background:var(--ok);transition:width .2s}
.box{border:1px solid var(--line);border-radius:10px;padding:10px;display:flex;flex-direction:column;gap:8px;background:rgba(255,255,255,.015)}
.box>.hd{display:flex;align-items:center;gap:8px;font-weight:600}.box>.hd .pill{margin-left:auto}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.list{max-height:240px;overflow:auto;border:1px solid var(--line);border-radius:10px}
.list>div{display:flex;align-items:center;gap:8px;padding:6px 10px;border-bottom:1px solid var(--line)}.list>div:last-child{border-bottom:0}
.list>div span{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.list>div button{padding:4px 10px;min-height:28px;font-size:12px}
.empty{padding:10px;color:var(--muted);font-size:12px}
.mon{position:relative;aspect-ratio:16/9;background:#000;border:1px solid var(--line);border-radius:10px;overflow:hidden}
.mon iframe{position:absolute;inset:0;width:100%;height:100%;border:0;pointer-events:none}
.mon .cap{position:absolute;left:8px;bottom:8px;font-size:11px;background:rgba(0,0,0,.6);padding:2px 8px;border-radius:6px;color:#ddd}
.seek{display:flex;align-items:center;gap:8px;font-variant-numeric:tabular-nums;font-size:12px;color:var(--muted)}
#toast{position:fixed;right:18px;bottom:18px;max-width:420px;background:var(--raised);border:1px solid var(--line);border-left:4px solid var(--live);border-radius:10px;padding:10px 14px;box-shadow:0 8px 30px rgba(0,0,0,.5);z-index:20}
#toast.ok{border-left-color:var(--ok)}
.lock{font-size:12px;color:var(--muted);border:1px dashed var(--line);border-radius:10px;padding:10px}
@media (max-width:980px){main{grid-template-columns:1fr}.stats{grid-template-columns:repeat(2,minmax(0,1fr))}nav{display:none}.grid2{grid-template-columns:1fr}}
`

export function deskPage(nonce: string, churchName: string): string {
  const name = churchName.replace(/[<>&"']/g, '').slice(0, 80) || 'LeurCast'
  const layouts = JSON.stringify(CAMERA_LAYOUTS.map((l) => ({ id: l.layout, label: l.short, hint: l.label })))
  const effects = JSON.stringify(STREAM_TRANSITIONS.map((t) => ({ id: t.id, label: t.label })))
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<title>Technician desk · ${name}</title><link rel="icon" type="image/svg+xml" href="${BRAND_ICON_URI}">
<style nonce="${nonce}">${CSS}</style></head><body>
<div id="login">
  <img src="${BRAND_ICON_URI}" width="52" height="52" alt="LeurCast">
  <h1>Technician desk</h1>
  <p>${name}: streaming, cameras, sound and media from this computer. Enter the PIN or your access code from LeurCast → Phone, OBS and vMix.</p>
  <label>This computer’s name (the operator sees it)<input id="dname" type="text" maxlength="40" autocomplete="off" placeholder="Sound desk laptop"></label>
  <label>PIN or access code<input id="dcode" type="password" inputmode="numeric" autocomplete="off" maxlength="8"></label>
  <div id="err" role="alert"></div><div id="wait" class="hidden" role="status"></div>
  <button id="go" class="primary big">Connect</button>
</div>
<div id="app" class="hidden">
<header>
  <img src="${BRAND_ICON_URI}" alt=""><div class="t"><b>Technician desk</b><span id="who"></span></div>
  <nav aria-label="Sections"><a href="#s-stream">Streaming</a><a href="#s-cameras">Cameras</a><a href="#s-audio">Audio</a><a href="#s-media">Media</a></nav>
  <span class="grow"></span>
  <span id="onair" class="pill"><i></i><span>Off air</span></span>
  <span id="recpill" class="pill"><i></i><span>Not recording</span></span>
  <span id="load" class="pill" title="The main computer’s processor and memory"><i></i><span>Main PC</span></span>
  <span id="conn" class="pill"><i></i><span>Connecting…</span></span>
  <button id="out">Sign out</button>
</header>
<main>
<section id="s-stream" aria-labelledby="h-stream"><h2 id="h-stream">Streaming <span id="health" class="pill"><i></i><span>Idle</span></span></h2>
  <div id="stream-lock" class="lock hidden">Your access does not include starting or stopping the stream. You can still watch how it is doing.</div>
  <div class="row"><button id="streamBtn" class="primary big">Start stream</button><button id="recBtn" class="big">Start recording</button><span id="uptime" class="note"></span></div>
  <div class="stats">
    <div class="stat"><small>Frames / s</small><b id="st-fps">–</b></div>
    <div class="stat"><small>Bitrate</small><b id="st-kbps">–</b></div>
    <div class="stat"><small>Encoder speed</small><b id="st-speed">–</b></div>
    <div class="stat"><small>Dropped frames</small><b id="st-drop">–</b></div>
    <div class="stat"><small>Reconnects</small><b id="st-rec">–</b></div>
    <div class="stat"><small>Destinations</small><b id="st-dest">–</b></div>
    <div class="stat"><small>Main PC processor</small><b id="st-cpu">–</b></div>
    <div class="stat"><small>Main PC memory</small><b id="st-mem">–</b></div>
  </div>
  <div><div class="note">Stream sound</div><div class="meter"><div id="st-level"></div></div></div>
  <div id="st-note" class="note"></div>
  <div class="note" id="st-cfg"></div>
  <div class="box"><div class="hd">What the stream shows <span id="sc-mode" class="pill"><i></i><span>Follows the audience screen</span></span></div>
    <div class="row" id="sc-ops"></div>
    <h3>Pre-service scenes</h3><div class="row" id="sc-scenes"></div>
    <h3>Stream layouts</h3><div class="row" id="sc-layouts"></div>
  </div>
  <div class="grid2">
    <div class="box" id="obs"><div class="hd">OBS <span class="pill" id="obs-pill"><i></i><span>Not linked</span></span></div><div class="row" id="obs-ops"></div><h3>Scenes</h3><div class="row" id="obs-scenes"></div></div>
    <div class="box" id="vmix"><div class="hd">vMix <span class="pill" id="vmix-pill"><i></i><span>Not linked</span></span></div><div class="row" id="vmix-ops"></div><div class="note" id="vmix-note"></div></div>
  </div>
</section>
<section id="s-cameras" aria-labelledby="h-cam"><h2 id="h-cam">Cameras <span id="cam-pill" class="pill"><i></i><span>–</span></span></h2>
  <div id="cam-lock" class="lock hidden">Your access does not include the cameras.</div>
  <div id="cam-none" class="lock hidden">No camera is set up in LeurCast yet (Settings › Camera on the main computer).</div>
  <div class="mon"><iframe id="mon" title="Audience screen" tabindex="-1" aria-hidden="true"></iframe><span class="cap">Audience screen, live</span></div>
  <h3>Camera</h3><div class="row" id="cam-sources"></div>
  <div class="grid2">
    <div class="box"><div class="hd">On the stream</div><div class="row" id="cam-stream"></div></div>
    <div class="box"><div class="hd">On the audience screen</div><div class="row" id="cam-screen"></div></div>
  </div>
  <div class="box"><div class="hd">Saved camera layouts <select id="cam-target" aria-label="Where a saved layout goes"><option value="stream">Stream</option><option value="screen">Audience screen</option><option value="both">Both</option></select></div><div class="row" id="cam-saved"></div><div class="note" id="cam-two"></div></div>
  <div class="box"><div class="hd">Stream transition</div>
    <div class="row"><select id="tr-type" aria-label="Transition effect"></select><select id="tr-ms" aria-label="Transition length"></select><button id="tr-set">Use</button></div>
    <div class="row" id="tr-saved"></div><div class="note">Used when the stream changes camera, layout or scene.</div></div>
  <div class="box hidden" id="ptz"><div class="hd">Camera positions (PTZ)</div><div class="row" id="ptz-presets"></div>
    <div class="row"><button data-ptz="left">◀</button><button data-ptz="up">▲</button><button data-ptz="down">▼</button><button data-ptz="right">▶</button><button data-ptz="stop">Stop</button><button data-zoom="in">Zoom +</button><button data-zoom="out">Zoom −</button><button data-zoom="stop">Zoom stop</button><button id="ptz-home">Home</button></div></div>
</section>
<section id="s-audio" aria-labelledby="h-audio"><h2 id="h-audio">Audio <span id="au-pill" class="pill"><i></i><span>Stopped</span></span></h2>
  <div id="audio-lock" class="lock hidden">Your access does not include the background music.</div>
  <div class="box"><div class="hd"><span id="au-track">Nothing playing</span></div><div class="note" id="au-list"></div>
    <div class="seek"><span id="au-pos">0:00</span><input type="range" id="au-seek" min="0" max="1000" value="0" aria-label="Position in the track"><span id="au-dur">0:00</span></div>
    <div class="row"><button id="au-prev">⏮ Previous</button><button id="au-play" class="primary">Play</button><button id="au-stop">Stop</button><button id="au-next">Next ⏭</button><button id="au-fade">Fade out</button></div>
    <div class="row"><span class="note">Volume</span><input type="range" id="au-vol" min="0" max="100" aria-label="Music volume"><span id="au-volv" class="note"></span></div>
    <div class="row"><button id="au-loop">Repeat: off</button><button id="au-shuffle">Shuffle</button></div>
    <div id="au-err" class="note bad"></div>
  </div>
  <div class="grid2">
    <div><h3>Playlists</h3><div class="list" id="au-playlists"></div></div>
    <div><h3>Music library <input id="au-q" type="search" placeholder="Search" aria-label="Search the music"></h3><div class="list" id="au-music"></div></div>
  </div>
</section>
<section id="s-media" aria-labelledby="h-media"><h2 id="h-media">Media <span id="md-pill" class="pill"><i></i><span>No video</span></span></h2>
  <div class="box"><div class="hd">Video on the audience screen</div><div id="vid-title" class="note">No video is playing on the audience screen.</div>
    <div class="seek"><span id="vid-pos">0:00</span><input type="range" id="vid-seek" min="0" max="1000" value="0" aria-label="Position in the video"><span id="vid-dur">0:00</span></div>
    <div class="row"><button id="vid-back">−10 s</button><button id="vid-play" class="primary">Play</button><button id="vid-stop">Stop</button><button id="vid-mute">Sound off</button></div>
    <div class="row"><span class="note">Volume</span><input type="range" id="vid-vol" min="0" max="100" aria-label="Video volume"></div>
    <div id="vid-lock" class="lock hidden">Your access does not include the screen’s video.</div></div>
  <div class="box"><div class="hd">The stream’s own video or motion loop</div><div id="sv-title" class="note">The stream follows the audience screen.</div>
    <div class="row"><button data-sc="playPause">Play / pause</button><button data-sc="restart">From the start</button><button data-sc="loop" id="sv-loop">Loop</button></div></div>
  <div class="box"><div class="hd">Photos and videos <button id="md-refresh">Refresh</button></div>
    <div id="md-lock" class="lock hidden">Your access does not include showing media on the screen (Announce on screen).</div>
    <div class="list" id="md-list"></div><div class="row"><button id="md-clear">Take it down</button><span class="note">Shows the photo or video full screen on the audience screen, off the service order; the operator’s next slide replaces it.</span></div></div>
</section>
</main>
</div>
<div id="toast" class="hidden" role="status"></div>
<script nonce="${nonce}">
(function(){
var LAYOUTS=${layouts}, EFFECTS=${effects}, TMIN=${STREAM_TRANSITION_MIN_MS}, TMAX=${STREAM_TRANSITION_MAX_MS};
var KEY='leurcast.desk';
var $=function(id){return document.getElementById(id)};
var store={};try{store=JSON.parse(localStorage.getItem(KEY)||'{}')||{}}catch(e){store={}}
function save(){try{localStorage.setItem(KEY,JSON.stringify(store))}catch(e){}}
if(!/^[0-9a-f]{64}$/.test(store.secret||'')){var b=new Uint8Array(32);crypto.getRandomValues(b);store.secret=Array.prototype.map.call(b,function(x){return(x<16?'0':'')+x.toString(16)}).join('');save()}
$('dname').value=store.name||'';
var token=store.token||'', st=null, es=null, lib={playlists:[],music:[],photos:[]}, perms=[], pollT=null, toastT=null;
function toast(t,ok){var el=$('toast');el.textContent=t;el.className=ok?'ok':'';clearTimeout(toastT);toastT=setTimeout(function(){el.className='hidden'},ok?2500:6000)}
function show(app){$('login').classList.toggle('hidden',app);$('app').classList.toggle('hidden',!app)}
function clock(ms){var s=Math.max(0,Math.round((ms||0)/1000));var h=Math.floor(s/3600),m=Math.floor(s/60)%60,x=s%60;return(h?h+':'+(m<10?'0':''):'')+m+':'+(x<10?'0':'')+x}
function pill(el,cls,text){el.className='pill'+(cls?' '+cls:'');el.lastChild.textContent=text}
function api(path,opt){opt=opt||{};var h={'Content-Type':'application/json'};if(token)h.Authorization='Bearer '+token;return fetch(path,{method:opt.method||'GET',headers:h,body:opt.body?JSON.stringify(opt.body):undefined,cache:'no-store'}).then(function(r){return r.json().catch(function(){return{}}).then(function(j){return{status:r.status,body:j}})})}
function cmd(c){return api('/api/command',{method:'POST',body:c}).then(function(r){if(r.status===401){signOut('Signed out. Sign in again.');return false}if(r.status!==200){toast(r.body.error||'Could not do that.');return false}return true},function(){toast('The main computer did not answer. Check the network.');return false})}
function can(p){return perms.indexOf(p)>=0}
function btn(label,on,click,cls){var b=document.createElement('button');b.type='button';b.textContent=label;if(on)b.classList.add('on');if(cls)b.classList.add(cls);b.addEventListener('click',click);return b}
// Buttons that change what goes out ask once more: the first click arms them for four seconds.
function confirmClick(b,label,run){
  if(b.dataset.armed==='1'){b.dataset.armed='';b.classList.remove('confirm');b.textContent=b.dataset.old||b.textContent;run();render();return}
  b.dataset.armed='1';b.dataset.old=b.textContent;b.textContent=label;b.classList.add('confirm');
  setTimeout(function(){if(b.dataset.armed==='1'){b.dataset.armed='';b.classList.remove('confirm');b.textContent=b.dataset.old||b.textContent;render()}},4000)}
function fill(el,key,make){var k=JSON.stringify(key);if(el.dataset.k===k)return;el.dataset.k=k;el.textContent='';make(el)}

// ----- Sign-in and pairing
$('go').addEventListener('click',signIn);$('dcode').addEventListener('keydown',function(e){if(e.key==='Enter')signIn()});
function signIn(){
  var name=$('dname').value.trim(),code=$('dcode').value.trim();$('err').textContent='';
  if(!name){$('err').textContent='Give this computer a name first.';return}
  if(!code){$('err').textContent='Enter the PIN or your access code.';return}
  store.name=name;save();$('go').disabled=true;
  api('/api/desk/login',{method:'POST',body:{code:code,secret:store.secret,name:name}}).then(function(r){
    $('go').disabled=false;
    if(r.status===200){$('dcode').value='';signedIn(r.body.token);return}
    if(r.status===202){$('dcode').value='';waitFor(r.body.pending);return}
    $('err').textContent=r.body.error||'Could not connect.'
  },function(){$('go').disabled=false;$('err').textContent='The main computer did not answer. Is it on the same network, with the technician desk turned on?'})
}
function waitFor(id){
  var w=$('wait');w.classList.remove('hidden');w.textContent='Waiting for the operator to allow this computer on the main computer…';$('go').disabled=true;
  clearInterval(pollT);pollT=setInterval(function(){
    api('/api/desk/pair',{method:'POST',body:{id:id,secret:store.secret}}).then(function(r){
      if(r.status===202)return;clearInterval(pollT);w.classList.add('hidden');$('go').disabled=false;
      if(r.status===200){signedIn(r.body.token);return}
      $('err').textContent=r.body.error||'Could not connect.'
    },function(){})
  },1500)
}
function signedIn(t){token=t;store.token=t;save();show(true);connect();loadLib()}
function signOut(msg){token='';store.token='';save();if(es){es.close();es=null}show(false);$('mon').removeAttribute('src');if(msg)$('err').textContent=msg}
$('out').addEventListener('click',function(){signOut('')});

// ----- Live state (the same events as the phone remote, a quarter of a second after a change)
function connect(){
  if(es)es.close();pill($('conn'),'warn','Connecting…');
  es=new EventSource('/api/events?t='+encodeURIComponent(token));
  es.onopen=function(){pill($('conn'),'ok','Connected')};
  es.onerror=function(){pill($('conn'),'bad','Reconnecting…')};
  es.addEventListener('auth',function(){signOut('Signed out: the operator removed this computer, turned the desk off, or changed the codes.')});
  es.onmessage=function(e){try{st=JSON.parse(e.data)}catch(x){return}pill($('conn'),'ok','Connected');render()};
  if(!$('mon').getAttribute('src'))$('mon').src='/output?t='+encodeURIComponent(token);
}
function loadLib(){api('/api/desk/library').then(function(r){if(r.status===200){lib=r.body;renderLib()}else if(r.status===401)signOut('Sign in again.')},function(){})}
$('md-refresh').addEventListener('click',loadLib);setInterval(function(){if(token)loadLib()},60000);
// A token kept from last time: try it first.
if(token){api('/api/state').then(function(r){if(r.status===200){show(true);st=r.body;render();connect();loadLib()}else{token='';store.token='';save()}},function(){$('err').textContent='The main computer did not answer.'})}

// ----- Streaming
$('streamBtn').addEventListener('click',function(){var live=st&&['live','starting','reconnecting'].indexOf(st.stream.state)>=0;confirmClick(this,live?'Click again to STOP the stream':'Click again to go live',function(){cmd({type:'stream',op:live?'stop':'start'})})});
$('recBtn').addEventListener('click',function(){var on=st&&['recording','starting'].indexOf(st.record.state)>=0;confirmClick(this,on?'Click again to stop recording':'Click again to record',function(){cmd({type:'record',op:on?'stop':'start'})})});
// ----- Cameras
$('ptz-home').addEventListener('click',function(){cmd({type:'ptz',cmd:{op:'home'}})});
Array.prototype.forEach.call(document.querySelectorAll('[data-ptz]'),function(b){b.addEventListener('click',function(){cmd({type:'ptz',cmd:{op:'move',dir:b.dataset.ptz}})})});
Array.prototype.forEach.call(document.querySelectorAll('[data-zoom]'),function(b){b.addEventListener('click',function(){cmd({type:'ptz',cmd:{op:'zoom',dir:b.dataset.zoom}})})});
EFFECTS.forEach(function(t){var o=document.createElement('option');o.value=t.id;o.textContent=t.label;$('tr-type').appendChild(o)});
[100,250,500,750,1000,1500,2000,3000].forEach(function(ms){if(ms<TMIN||ms>TMAX)return;var o=document.createElement('option');o.value=String(ms);o.textContent=ms+' ms';$('tr-ms').appendChild(o)});
// A choice not yet used is kept (the current transition shows again after Use, or after 20 seconds).
var trDirty=false,trT=null;['tr-type','tr-ms'].forEach(function(id){$(id).addEventListener('change',function(){trDirty=true;clearTimeout(trT);trT=setTimeout(function(){trDirty=false;render()},20000)})});
$('tr-set').addEventListener('click',function(){trDirty=false;cmd({type:'streamTransition',transition:{type:$('tr-type').value,ms:Number($('tr-ms').value)}}).then(function(ok){if(ok)toast('Stream transition changed.',true)})});
// ----- Audio
function au(r){return cmd({type:'audio',request:r})}
$('au-prev').addEventListener('click',function(){au({type:'previous'})});$('au-next').addEventListener('click',function(){au({type:'next'})});
$('au-stop').addEventListener('click',function(){au({type:'stop'})});$('au-fade').addEventListener('click',function(){au({type:'fadeOut'})});
$('au-play').addEventListener('click',function(){au({type:st&&st.audio.status==='playing'?'pause':'resume'})});
$('au-seek').addEventListener('change',function(){if(st&&st.audio.durationMs>0)au({type:'seek',ms:Math.round(st.audio.durationMs*this.value/1000)})});
var volT=null;$('au-vol').addEventListener('input',function(){var v=this.value/100;$('au-volv').textContent=this.value+'%';clearTimeout(volT);volT=setTimeout(function(){au({type:'volume',value:v})},120)});
$('au-loop').addEventListener('click',function(){var m=st?st.audio.loop:'off';au({type:'setLoop',loop:m==='off'?'all':m==='all'?'one':'off'})});
$('au-shuffle').addEventListener('click',function(){au({type:'setShuffle',shuffle:!(st&&st.audio.shuffle)})});
$('au-q').addEventListener('input',renderLib);
// ----- Media
function vid(op,value){var c={type:'video',op:op};if(value!==undefined)c.value=value;return cmd(c)}
$('vid-back').addEventListener('click',function(){vid('back')});$('vid-play').addEventListener('click',function(){vid('toggle')});
$('vid-stop').addEventListener('click',function(){vid('stop')});$('vid-mute').addEventListener('click',function(){vid('mute')});
$('vid-seek').addEventListener('change',function(){if(st&&st.video)vid('seek',Math.round(st.video.durationMs*this.value/1000))});
var vvT=null;$('vid-vol').addEventListener('input',function(){var v=this.value/100;clearTimeout(vvT);vvT=setTimeout(function(){vid('volume',v)},120)});
Array.prototype.forEach.call(document.querySelectorAll('[data-sc]'),function(b){b.addEventListener('click',function(){cmd({type:'streamContent',op:b.dataset.sc})})});
$('md-clear').addEventListener('click',function(){cmd({type:'quickClear'})});

function renderLib(){
  var q=($('au-q').value||'').toLowerCase();
  fill($('au-playlists'),[lib.playlists,can('audio')],function(el){
    if(!lib.playlists.length){el.innerHTML='<div class="empty">No playlists in the music widget yet.</div>';return}
    lib.playlists.forEach(function(p){var r=document.createElement('div');var s=document.createElement('span');s.textContent=p.name+' ('+p.tracks+')';r.appendChild(s);r.appendChild(btn('Play',false,function(){au({type:'playPlaylist',playlistId:p.id})},'primary'));el.appendChild(r)})
  });
  var music=lib.music.filter(function(m){return!q||m.title.toLowerCase().indexOf(q)>=0}).slice(0,200);
  fill($('au-music'),[music,q],function(el){
    if(!music.length){el.innerHTML='<div class="empty">'+(q?'Nothing matches.':'No music in the media library.')+'</div>';return}
    music.forEach(function(m){var r=document.createElement('div');var s=document.createElement('span');s.textContent=m.title;r.appendChild(s);r.appendChild(btn('Play',false,function(){au({type:'playTrack',assetId:m.id})}));r.appendChild(btn('Add to queue',false,function(){au({type:'enqueue',assetIds:[m.id]}).then(function(ok){if(ok)toast('Added to the queue.',true)})}));el.appendChild(r)})
  });
  fill($('md-list'),[lib.photos],function(el){
    if(!lib.photos.length){el.innerHTML='<div class="empty">No photos or videos in the media library.</div>';return}
    lib.photos.forEach(function(p){var r=document.createElement('div');var s=document.createElement('span');s.textContent=(p.kind==='video'?'🎬 ':'🖼 ')+p.name;r.appendChild(s);
      r.appendChild(btn('Show on screen',false,function(){api('/api/quick',{method:'POST',body:{full:true,photo:p.id}}).then(function(x){if(x.status!==200)toast(x.body.error||'Could not show it.');else toast('On the audience screen.',true)})}));el.appendChild(r)})
  });
}

function render(){
  if(!st)return;
  var a=st.access||{permissions:[]};perms=a.permissions||[];var d=st.desk;
  $('who').textContent=(a.name||a.role||'')+(d&&d.device?' · '+d.device.name:'');
  // Header
  var s=st.stream,live=s.state==='live',rec=st.record;
  pill($('onair'),live?'live':s.state==='reconnecting'||s.state==='starting'?'warn':s.state==='error'?'bad':'',live?'LIVE'+(d&&d.stream.uptimeSec?' '+clock(d.stream.uptimeSec*1000):''):s.state==='reconnecting'?'Reconnecting':s.state==='starting'?'Starting…':s.state==='error'?'Stream error':'Off air');
  pill($('recpill'),rec.state==='recording'?'live':'',rec.state==='recording'?'REC'+(d&&d.record.uptimeSec?' '+clock(d.record.uptimeSec*1000):''):rec.state==='starting'?'Starting…':'Not recording');
  if(d&&d.system){pill($('load'),d.system.cpu>=85?'bad':d.system.cpu>=65?'warn':'ok','Main PC '+Math.round(d.system.cpu)+'% CPU');$('st-cpu').textContent=Math.round(d.system.cpu)+'%';$('st-cpu').className=d.system.cpu>=85?'bad':d.system.cpu>=65?'busy':'good';$('st-mem').textContent=Math.round(d.system.memUsedPct)+'%';$('st-mem').className=d.system.memUsedPct>=90?'bad':d.system.memUsedPct>=80?'busy':'good'}
  // Streaming
  $('stream-lock').classList.toggle('hidden',can('stream'));
  var sb=$('streamBtn'),active=['live','starting','reconnecting'].indexOf(s.state)>=0;
  if(sb.dataset.armed!=='1'){sb.textContent=active?'Stop stream':'Start stream';sb.className='big '+(active?'danger':'primary')}
  sb.disabled=!can('stream')||s.state==='stopping';
  var rb=$('recBtn'),ron=['recording','starting'].indexOf(rec.state)>=0;
  if(rb.dataset.armed!=='1'){rb.textContent=ron?'Stop recording':'Start recording';rb.className='big'+(ron?' danger':'')}
  rb.disabled=!can('stream')||rec.state==='stopping';
  if(d){var x=d.stream,on=x.state==='live'||x.state==='reconnecting';
    $('st-fps').textContent=on?x.fps+' / '+x.targetFps:'–';$('st-fps').className=on?(x.fps<x.targetFps*0.8?'busy':'good'):'';
    $('st-kbps').textContent=on?x.bitrateKbps+' kbps':'–';$('st-kbps').className=on?(x.bitrateKbps<x.targetKbps*0.5?'busy':'good'):'';
    $('st-speed').textContent=on&&x.speed?x.speed.toFixed(2)+'×':'–';$('st-speed').className=on&&x.speed?(x.speed<0.9?'bad':x.speed<0.97?'busy':'good'):'';
    $('st-drop').textContent=on?String(x.dropped):'–';$('st-drop').className=on?(x.dropped>0?'busy':'good'):'';
    $('st-rec').textContent=String(x.reconnects);$('st-dest').textContent=String(x.destinations);
    $('uptime').textContent=on&&x.uptimeSec?'On air for '+clock(x.uptimeSec*1000):'';
    var lv=x.level==null?0:Math.max(0,Math.min(100,(x.level+60)*100/60));$('st-level').style.width=lv+'%';$('st-level').style.background=x.level!=null&&x.level>-3?'var(--live)':x.level!=null&&x.level>-12?'var(--warn)':'var(--ok)';
    pill($('health'),x.health?(x.health.level==='good'?'ok':x.health.level==='busy'?'warn':'bad'):'',x.health?(x.health.level==='good'?'Healthy':x.health.level==='busy'?'Struggling':'Problem'):(x.state==='idle'?'Idle':x.state));
    var n=$('st-note');n.textContent=(s.message&&s.state==='error'?s.message:'')||x.warning||(x.health&&x.health.level!=='good'?x.health.text:'');n.className='note'+(x.warning||(x.health&&x.health.level!=='good')||s.state==='error'?' warn':'');
    $('st-cfg').textContent=x.size+' · '+x.encoder;
    $('cam-two').textContent=d.cameras.twoCamerasOk?'Two cameras at once: checked on the main computer.':'';
  }
  // What the stream shows
  var sc=st.streamContent;
  if(sc){pill($('sc-mode'),sc.mode==='own'?'warn':'ok',sc.mode==='own'?'Own content: '+(sc.label||'')+(sc.black?' (black)':''):'Follows the audience screen');
    fill($('sc-ops'),[sc.mode,sc.black,!!sc.countdown,can('screen')],function(el){
      el.appendChild(btn('Follow the audience screen',sc.mode==='follow',function(){cmd({type:'streamContent',op:'follow'})}));
      el.appendChild(btn('Black',sc.black,function(){cmd({type:'streamContent',op:'black'})}));
      el.appendChild(btn('Countdown',!!sc.countdown,function(){cmd({type:'streamContent',op:'countdown'})}));
      if(sc.scene)el.appendChild(btn('Stop the scene',false,function(){cmd({type:'streamContent',op:'stopScene'})}));
      Array.prototype.forEach.call(el.children,function(b){b.disabled=!can('screen')})});
    fill($('sc-scenes'),[sc.scenes||[],sc.scene?sc.scene.id:null,can('screen')],function(el){var l=sc.scenes||[];if(!l.length){el.innerHTML='<span class="note">No saved scenes.</span>';return}
      l.forEach(function(x){var b=btn(x.name,sc.scene&&sc.scene.id===x.id,function(){cmd({type:'streamScene',id:x.id})});b.disabled=!can('screen');el.appendChild(b)})});
    fill($('sc-layouts'),[sc.layouts||[],sc.layout||null,can('screen')],function(el){var l=sc.layouts||[];if(!l.length){el.innerHTML='<span class="note">No saved stream layouts.</span>';return}
      el.appendChild(btn('Layout off',!sc.layout,function(){cmd({type:'streamLayout',id:null})}));
      l.forEach(function(x){el.appendChild(btn(x.name,sc.layout===x.id,function(){cmd({type:'streamLayout',id:x.id})}))});Array.prototype.forEach.call(el.children,function(b){b.disabled=!can('screen')})});
    var v=sc.video;$('sv-title').textContent=v?v.title+' · '+(v.playing?'playing':'paused')+' · '+clock(v.positionMs)+' / '+clock(v.durationMs):(sc.mode==='own'?'No video of its own on the stream.':'The stream follows the audience screen.');
    $('sv-loop').classList.toggle('on',!!(v&&v.loop));
    Array.prototype.forEach.call(document.querySelectorAll('[data-sc]'),function(b){b.disabled=!v||!can('screen')});
  }
  // OBS and vMix
  var o=st.obs;pill($('obs-pill'),o&&o.connected?'ok':o&&o.enabled?'bad':'',o&&o.connected?'Connected'+(o.streaming?' · live':'')+(o.recording?' · rec':''):o&&o.enabled?(o.error||'Not connected'):'Not linked');
  fill($('obs-ops'),[o?[o.connected,o.streaming,o.recording,o.sourceOn]:null,perms],function(el){if(!o||!o.connected){el.innerHTML='<span class="note">'+(o&&o.enabled?'LeurCast cannot reach OBS. Check OBS WebSocket on the main computer.':'Link OBS in LeurCast → Phone, OBS and vMix.')+'</span>';return}
    el.appendChild(btn(o.sourceOn?'LeurCast source: on':'LeurCast source: off',o.sourceOn,function(){cmd({type:'obs',action:'sourceToggle'})}));
    var sb2=btn(o.streaming?'Stop OBS stream':'Start OBS stream',o.streaming,function(){var me=this;confirmClick(me,'Click again to confirm',function(){cmd({type:'obs',action:o.streaming?'stopStreaming':'startStreaming'})})});sb2.disabled=!can('stream');el.appendChild(sb2);
    var rb2=btn(o.recording?'Stop OBS recording':'Start OBS recording',o.recording,function(){var me=this;confirmClick(me,'Click again to confirm',function(){cmd({type:'obs',action:o.recording?'stopRecording':'startRecording'})})});rb2.disabled=!can('stream');el.appendChild(rb2)});
  fill($('obs-scenes'),[o&&o.connected?o.scenes:[],o?o.program:'',can('camera')],function(el){if(!o||!o.connected)return;o.scenes.forEach(function(n){var b=btn(n,o.program===n,function(){cmd({type:'obs',action:'programScene',scene:n})});b.disabled=!can('camera');el.appendChild(b)})});
  var vm=st.vmix;pill($('vmix-pill'),vm&&vm.connected?'ok':vm&&vm.enabled?'bad':'',vm&&vm.connected?'Connected'+(vm.streaming?' · live':'')+(vm.recording?' · rec':''):vm&&vm.enabled?(vm.error||'Not connected'):'Not linked');
  fill($('vmix-ops'),[vm?[vm.connected,vm.streaming,vm.recording,vm.overlayOn,vm.fadeToBlack]:null,perms],function(el){if(!vm||!vm.connected){el.innerHTML='<span class="note">'+(vm&&vm.enabled?'LeurCast cannot reach vMix on the main computer’s network.':'Link vMix in LeurCast → Phone, OBS and vMix.')+'</span>';return}
    el.appendChild(btn('Cut',false,function(){cmd({type:'vmix',action:'cut'})}));el.appendChild(btn('Fade',false,function(){cmd({type:'vmix',action:'fade'})}));
    el.appendChild(btn(vm.overlayOn?'LeurCast overlay: on':'LeurCast overlay: off',vm.overlayOn,function(){cmd({type:'vmix',action:'overlayToggle'})}));
    el.appendChild(btn('Fade to black',vm.fadeToBlack,function(){cmd({type:'vmix',action:'fadeToBlack'})}));
    var s3=btn(vm.streaming?'Stop vMix stream':'Start vMix stream',vm.streaming,function(){var me=this;confirmClick(me,'Click again to confirm',function(){cmd({type:'vmix',action:vm.streaming?'stopStreaming':'startStreaming'})})});s3.disabled=!can('stream');el.appendChild(s3);
    var r3=btn(vm.recording?'Stop vMix recording':'Start vMix recording',vm.recording,function(){var me=this;confirmClick(me,'Click again to confirm',function(){cmd({type:'vmix',action:vm.recording?'stopRecording':'startRecording'})})});r3.disabled=!can('stream');el.appendChild(r3);
    Array.prototype.forEach.call(el.children,function(b,i){if(i<4)b.disabled=!can('camera')})});
  $('vmix-note').textContent=vm&&vm.connected?'Program: '+(vm.program||'–')+(vm.previewTitle?' · Preview: '+vm.previewTitle:''):'';
  // Cameras
  var c=st.camera,camOk=can('camera');
  $('cam-lock').classList.toggle('hidden',camOk);$('cam-none').classList.toggle('hidden',c.configured);
  pill($('cam-pill'),c.configured?(c.stream==='off'&&c.screen==='off'?'':'ok'):'',!c.configured?'Not set up':c.stream==='off'&&c.screen==='off'?'Off':'Stream: '+label(c.stream)+' · Screen: '+label(c.screen));
  fill($('cam-sources'),[c.sources,c.active,camOk],function(el){if(!c.sources.length){el.innerHTML='<span class="note">One camera (set in Settings › Camera).</span>';return}c.sources.forEach(function(x){var b=btn(x.name,c.active===x.id,function(){cmd({type:'cameraSource',id:x.id})});b.disabled=!camOk;el.appendChild(b)})});
  ['stream','screen'].forEach(function(t){fill($('cam-'+t),[c[t],camOk,c.configured],function(el){LAYOUTS.forEach(function(l){var b=btn(l.id==='off'?'Camera off':l.label,c[t]===l.id,function(){cmd({type:'camera',target:t,layout:l.id})});b.title=l.hint;b.disabled=!camOk||!c.configured;el.appendChild(b)})})});
  fill($('cam-saved'),[c.saved||[],c.savedStream,camOk],function(el){var l=c.saved||[];if(!l.length){el.innerHTML='<span class="note">No saved camera layouts.</span>';return}l.forEach(function(x){var b=btn(x.name,c.savedStream===x.id,function(){cmd({type:'cameraPreset',id:x.id,target:$('cam-target').value})});b.disabled=!camOk;el.appendChild(b)})});
  var trs=d?d.cameras.transitions:[];fill($('tr-saved'),[trs,camOk],function(el){trs.forEach(function(x){var b=btn(x.name,false,function(){cmd({type:'streamTransition',preset:x.id}).then(function(ok){if(ok)toast('Stream transition: '+x.name,true)})});b.disabled=!camOk;el.appendChild(b)})});
  var ct=d&&d.cameras.transition;if(ct&&!trDirty){$('tr-type').value=ct.type;var ms=String(ct.ms);if(!Array.prototype.some.call($('tr-ms').options,function(o){return o.value===ms})){var op2=document.createElement('option');op2.value=ms;op2.textContent=ms+' ms';$('tr-ms').appendChild(op2)}$('tr-ms').value=ms}
  $('tr-set').disabled=!camOk;$('ptz').classList.toggle('hidden',!c.ptz);
  fill($('ptz-presets'),[c.presets,camOk],function(el){c.presets.forEach(function(p){var b=btn(p.name||('Position '+p.slot),false,function(){cmd({type:'ptz',cmd:{op:'preset',action:'recall',slot:p.slot}})});b.disabled=!camOk;el.appendChild(b)})});
  // Audio
  var u=st.audio,aOk=can('audio');$('audio-lock').classList.toggle('hidden',aOk);
  pill($('au-pill'),u.status==='playing'?'ok':u.status==='paused'?'warn':'',u.status==='playing'?'Playing':u.status==='paused'?'Paused':'Stopped');
  $('au-track').textContent=u.track||'Nothing playing';$('au-list').textContent=u.playlist?'Playlist: '+u.playlist:'';
  $('au-pos').textContent=clock(u.positionMs);$('au-dur').textContent=clock(u.durationMs);
  if(document.activeElement!==$('au-seek'))$('au-seek').value=String(u.durationMs>0?Math.round(1000*u.positionMs/u.durationMs):0);
  if(document.activeElement!==$('au-vol')){$('au-vol').value=String(Math.round(u.volume*100));$('au-volv').textContent=Math.round(u.volume*100)+'%'}
  $('au-play').textContent=u.status==='playing'?'Pause':'Play';$('au-loop').textContent='Repeat: '+(u.loop==='all'?'all':u.loop==='one'?'one track':'off');$('au-loop').classList.toggle('on',u.loop!=='off');$('au-shuffle').classList.toggle('on',!!u.shuffle);
  $('au-err').textContent=u.error||'';
  Array.prototype.forEach.call(document.querySelectorAll('#s-audio button, #s-audio input[type=range]'),function(b){b.disabled=!aOk});
  // Media
  var vd=st.video,vOk=can('screen')||can('announce');$('vid-lock').classList.toggle('hidden',vOk);
  pill($('md-pill'),vd?(vd.playing?'ok':'warn'):'',vd?(vd.playing?'Video playing':vd.ended?'Video ended':'Video paused'):'No video');
  $('vid-title').textContent=vd?vd.title:'No video is playing on the audience screen.';
  $('vid-pos').textContent=clock(vd?vd.positionMs:0);$('vid-dur').textContent=clock(vd?vd.durationMs:0);
  if(document.activeElement!==$('vid-seek'))$('vid-seek').value=String(vd&&vd.durationMs>0?Math.round(1000*vd.positionMs/vd.durationMs):0);
  if(vd&&document.activeElement!==$('vid-vol'))$('vid-vol').value=String(Math.round(vd.volume*100));
  $('vid-play').textContent=vd&&vd.playing?'Pause':'Play';$('vid-mute').textContent=vd&&vd.muted?'Sound on':'Sound off';
  ['vid-back','vid-play','vid-stop','vid-mute','vid-seek','vid-vol'].forEach(function(id){$(id).disabled=!vd||!vOk});
  $('md-lock').classList.toggle('hidden',can('announce'));$('md-clear').disabled=!can('announce')||!(st.quickShown&&(st.quickShown.slide||st.quickShown.announcements));
  Array.prototype.forEach.call($('md-list').querySelectorAll('button'),function(b){b.disabled=!can('announce')});
}
function label(id){for(var i=0;i<LAYOUTS.length;i++)if(LAYOUTS[i].id===id)return LAYOUTS[i].label;return id}
// Positions move between updates (the main computer sends a change, not every second).
setInterval(function(){if(!st)return;var t=0;if(st.audio.status==='playing'){st.audio.positionMs+=500;t=1}if(st.video&&st.video.playing){st.video.positionMs+=500;t=1}if(t)render()},500);
})();
</script></body></html>`
}
