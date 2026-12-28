import { BRAND_ICON_URI } from '@shared/brand'
import { CAMERA_LAYOUTS } from '../../shared/camera'
import { STREAM_TRANSITIONS, STREAM_TRANSITION_MAX_MS, STREAM_TRANSITION_MIN_MS } from '../../shared/streamTransition'
import { KEEP_AWAKE_JS } from './keepAwake'
import { FULLSCREEN_JS, ICONS, THUMB_CSS, scriptJson, svg, thumbJs } from './pages'
import { MOTION_CSS } from '../../shared/motionLoops'

/**
 * Round 154: the technician desk, a page for a laptop or desktop on the same network (see shared/desk.ts). It uses the phone
 * remote's commands and live state, laid out for a larger screen.
 * Round 155: every button has an icon from the phone remote's set, and the page has ten sections in two groups, one shown at a
 * time: Presentation (Actions, Stage, Flow, Slides, Bible, Chat, as on the phone remote) and Production (Streaming, Cameras,
 * Audio, Media). A live rail (the audience screen, what is on it and what comes next, Previous and Next) stays in view on a wide
 * screen. Every part is shown only with the matching permission, and the server checks each command again.
 * No libraries, no outside requests; every name and title is inserted with textContent. The page's policy forbids inline style
 * attributes, so sizes that change (bars, meters) are set from the script. The script has no backslashes (it sits in a template).
 */

/** The phone remote's icons, and a few more a desk needs (same 24 × 24 line style). */
export const DESK_ICONS: Record<string, string> = {
  ...ICONS,
  undo: svg('<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>'), // round 158: Back to …
  expand: svg('<path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M16 21h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/>'), // round 158: full screen
  logout: svg('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>'),
  refresh: svg('<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>'),
  home: svg('<path d="m3 10 9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  minus: svg('<path d="M5 12h14"/>'), // round 159: a level down
  shuffle: svg('<path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>'),
  repeat: svg('<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>'),
  image: svg('<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>'),
  film: svg('<rect x="2" y="2" width="20" height="20" rx="2"/><path d="M7 2v20M17 2v20M2 12h20M2 7h5M2 17h5M17 17h5M17 7h5"/>'),
  layout: svg('<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/>'),
  check: svg('<path d="M20 6 9 17l-5-5"/>'),
  scissors: svg('<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12"/>'),
  login: svg('<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><path d="m10 17 5-5-5-5M15 12H3"/>'),
  sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
  moon: svg('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>'),
  grid: svg('<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>')
}

/**
 * Round 156: each icon has a colour by what it does, from a small palette that has a light and a dark version (see CSS --t-*):
 * blue moves through the service, red is what goes out live (stream, record, blank, clear, stop), green starts or sends,
 * amber is quick actions and words on screen, violet is the stage, sound and effects, cyan is pictures and cameras, and
 * grey is the rest. A filled button (primary, danger, confirm) draws its icon in its own text colour, for contrast.
 */
export const ICON_TONES: Record<string, 'blue' | 'red' | 'green' | 'amber' | 'violet' | 'cyan' | 'grey'> = {
  left: 'blue', right: 'blue', up: 'blue', down: 'blue', skipBack: 'blue', skipFwd: 'blue', flow: 'blue', slides: 'blue', layout: 'blue', home: 'blue', grid: 'blue', pointer: 'blue', globe: 'blue', undo: 'amber', expand: 'blue',
  stream: 'red', record: 'red', blank: 'red', clear: 'red', stop: 'red', logout: 'red', scissors: 'red',
  play: 'green', send: 'green', check: 'green', login: 'green', refresh: 'green', plus: 'green', minus: 'grey', sound: 'green', showText: 'green',
  actions: 'amber', timer: 'amber', clock: 'amber', megaphone: 'amber', message: 'amber', bible: 'amber', zoomIn: 'amber', zoomOut: 'amber', notes: 'amber', sun: 'amber',
  stage: 'violet', music: 'violet', fade: 'violet', layers: 'violet', shuffle: 'violet', repeat: 'violet', moon: 'violet',
  camera: 'cyan', screen: 'cyan', image: 'cyan', film: 'cyan', eye: 'cyan', search: 'cyan', chat: 'cyan', user: 'cyan',
  pause: 'grey', hideText: 'grey', soundOff: 'grey', reset: 'grey', gear: 'grey'
}
/** The desk's icons, each with its colour class (the same shapes as DESK_ICONS). */
export const TONED_ICONS: Record<string, string> = Object.fromEntries(Object.entries(DESK_ICONS).map(([k, v]) => [k, v.replace('class="ico"', `class="ico t-${ICON_TONES[k] ?? 'grey'}"`)]))
const I = TONED_ICONS

const EXTRA_CSS = `
/* Round 158: Back to …, the web page box, full screen, Bible Prev on small screens */
button.backb{border:2px solid var(--warn);background:rgba(245,158,11,.14);color:var(--warn);font-weight:700;width:100%;justify-content:center}
button.backb span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.webbox .row button{flex:1 1 auto}
#fullhint{white-space:nowrap;position:fixed;left:50%;top:max(10px,env(safe-area-inset-top));transform:translateX(-50%);z-index:80;background:rgba(0,0,0,.78);color:#fff;border-radius:999px;padding:6px 14px;font-size:13px;pointer-events:none;transition:opacity .4s}
#fullhint.gone{opacity:0}
html[data-device=phone] #fsBtn span{display:none}
.sndrows{display:flex;flex-direction:column;gap:6px}
.sndrow{display:grid;grid-template-columns:minmax(0,1fr) auto 4.6em auto auto;gap:6px;align-items:center}
.sndrow .meter{grid-column:1/-1;height:5px}.sndrow .lb{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.sndrow .db{text-align:center;font-variant-numeric:tabular-nums;white-space:nowrap}
.microw{display:grid;grid-template-columns:minmax(0,1fr) 4.6em;gap:8px;align-items:center}.microw b{font-variant-numeric:tabular-nums;text-align:right;font-weight:600}
.micwarn{border:1px solid var(--warn);border-radius:8px;padding:8px 10px;color:var(--ink)}
.longs{flex:none;padding:2px 7px;border-radius:5px;background:#fbbf24;color:#000;font-size:11px;font-weight:700;line-height:1.35;white-space:nowrap}
.sl .th .long{position:absolute;left:6px;top:6px;z-index:2;padding:2px 7px;border-radius:5px;background:#fbbf24;color:#000;font-size:11px;font-weight:700;line-height:1.35}
.sl.nost{opacity:.55}.nostag{font-size:11px;color:var(--warn)}
.sndrow button.off{border-color:var(--live);color:var(--live)}
#snd-dev{flex:1 1 12em;min-width:0}
html[data-device=phone] .sndrow{grid-template-columns:minmax(0,1fr) auto 3.8em auto auto}html[data-device=phone] .sndrow .mute span{display:none}
.th .cdl{position:absolute;right:6px;bottom:6px;z-index:2;padding:2px 8px;border-radius:6px;background:rgba(0,0,0,.72);color:#fff;font-weight:700;font-variant-numeric:tabular-nums;font-size:14px;letter-spacing:.02em}
.sm{display:none}html[data-device=phone] #bprev .lg{display:none}html[data-device=phone] #bprev .sm{display:inline}
`

const CSS = `
:root{color-scheme:dark;--bg:#0d1117;--panel:#151b23;--raised:#1d2530;--line:#2a3441;--ink:#e6edf3;--muted:#8b98a7;--accent:#4f9cf9;--live:#ef4444;--ok:#22c55e;--warn:#f59e0b;--onaccent:#06101e;--pick:#2563eb;
--head:rgba(13,17,23,.96);--on-ink:#cfe3ff;--live-ink:#fecaca;--bad-ink:#fca5a5;--ok-ink:#4ade80;--warn-ink:#fbbf24;--shadow:rgba(0,0,0,.5);
--t-blue:#60a5fa;--t-red:#f87171;--t-green:#4ade80;--t-amber:#fbbf24;--t-violet:#a78bfa;--t-cyan:#22d3ee;--t-grey:#9aa7b6}
html[data-theme=light]{color-scheme:light;--bg:#f3f5f9;--panel:#ffffff;--raised:#eef1f6;--line:#d5dbe4;--ink:#111827;--muted:#5b6675;--accent:#2563eb;--live:#dc2626;--ok:#16a34a;--warn:#d97706;--onaccent:#ffffff;--pick:#2563eb;
--head:rgba(255,255,255,.95);--on-ink:#1e3a8a;--live-ink:#991b1b;--bad-ink:#b91c1c;--ok-ink:#15803d;--warn-ink:#b45309;--shadow:rgba(15,23,42,.18);
--t-blue:#2563eb;--t-red:#dc2626;--t-green:#16a34a;--t-amber:#d97706;--t-violet:#7c3aed;--t-cyan:#0891b2;--t-grey:#64748b}
.t-blue{color:var(--t-blue)}.t-red{color:var(--t-red)}.t-green{color:var(--t-green)}.t-amber{color:var(--t-amber)}.t-violet{color:var(--t-violet)}.t-cyan{color:var(--t-cyan)}.t-grey{color:var(--t-grey)}
button.primary .ico,button.danger .ico,button.confirm .ico{color:inherit}
*{box-sizing:border-box}html,body{margin:0;background:var(--bg);color:var(--ink);font:14px/1.4 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}body{overflow-wrap:anywhere}
button,select,input,textarea{font:inherit;color:inherit}
.ico{width:16px;height:16px;flex:none}
button{cursor:pointer;border:1px solid var(--line);background:var(--raised);border-radius:8px;padding:7px 12px;min-height:34px;display:inline-flex;align-items:center;justify-content:center;gap:7px;line-height:1.2}
@media (hover:hover){button:hover:not(:disabled){border-color:var(--muted)}}button:disabled{opacity:.4;cursor:not-allowed}
button.on{border-color:var(--accent);background:rgba(79,156,249,.18);color:var(--on-ink)}
button.primary{background:var(--accent);border-color:var(--accent);color:var(--onaccent);font-weight:600}
button.danger{background:var(--live);border-color:var(--live);color:#fff;font-weight:600}
button.confirm{background:var(--warn);border-color:var(--warn);color:#1a1200;font-weight:700}
button.icon{padding:7px;min-width:34px}
select,input[type=text],input[type=password],input[type=search],textarea{background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:7px 10px;min-height:34px}
textarea{resize:vertical;width:100%}
input[type=range]{width:100%;accent-color:var(--accent)}
.hidden{display:none !important}
#login{max-width:420px;margin:8vh auto;padding:28px;background:var(--panel);border:1px solid var(--line);border-radius:16px;display:flex;flex-direction:column;gap:12px}
#login h1{margin:0;font-size:22px}#login p{margin:0;color:var(--muted)}#login label{display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--muted)}
#err{color:var(--bad-ink);min-height:1.2em}#wait{color:var(--warn-ink)}
header{position:sticky;top:0;z-index:5;background:var(--head);border-bottom:1px solid var(--line);backdrop-filter:blur(6px)}
.bar{display:flex;align-items:center;gap:12px;padding:10px 18px}
.bar>img{width:28px;height:28px}.bar .t{display:flex;flex-direction:column;line-height:1.15;min-width:0}.bar .t b{font-size:15px}.bar .t span{font-size:12px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
nav{display:flex;align-items:center;gap:4px;padding:0 14px 8px;overflow-x:auto;scrollbar-width:thin}
nav .grp{font-size:10px;letter-spacing:.1em;text-transform:uppercase;color:var(--muted);padding:0 6px 0 8px;white-space:nowrap}
nav .sep{width:1px;align-self:stretch;background:var(--line);margin:4px 8px}
nav button{border-color:transparent;background:transparent;color:var(--muted);padding:6px 11px;white-space:nowrap}
@media (hover:hover){nav button:hover:not(:disabled){background:var(--raised);color:var(--ink);border-color:transparent}}
nav button.cur{background:var(--raised);color:var(--ink);border-color:var(--line);box-shadow:inset 0 -2px 0 var(--accent)}
nav button .dot{min-width:16px;height:16px;border-radius:8px;background:var(--live);color:#fff;font-size:10px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;padding:0 4px}
.nowl{flex:none;white-space:nowrap}.pills .pill{flex:none}.bar>button{flex:none;white-space:nowrap}
.grow{flex:1}.pill{max-width:100%;display:inline-flex;align-items:center;gap:6px;border:1px solid var(--line);border-radius:999px;padding:3px 10px;font-size:12px;color:var(--muted);white-space:nowrap}
.pill>span{min-width:0;overflow:hidden;text-overflow:ellipsis}.pill i{flex:none;width:8px;height:8px;border-radius:50%;background:var(--muted)}.pill.ok i{background:var(--ok)}.pill.bad i{background:var(--live)}.pill.warn i{background:var(--warn)}
.pill.live{border-color:var(--live);color:var(--live-ink)}.pill.live i{background:var(--live);animation:blink 1.2s infinite}
@keyframes blink{50%{opacity:.25}}
.layout{display:grid;grid-template-columns:minmax(0,1fr) 400px;gap:16px;padding:16px 18px 40px;max-width:1900px;margin:0 auto;align-items:start}
#rail{position:sticky;top:112px;display:flex;flex-direction:column;gap:12px}
main{display:flex;flex-direction:column;gap:16px;min-width:0}
section{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:14px 16px;display:flex;flex-direction:column;gap:12px;min-width:0}
section>h2,.card>h2{margin:0;font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);display:flex;align-items:center;gap:8px}
section>h2 .pill,.card>h2 .pill{margin-left:auto;text-transform:none;letter-spacing:0}#sleft:not(.hidden)+#sclock{margin-left:6px}
.card{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:12px 14px;display:flex;flex-direction:column;gap:10px}
h3{margin:4px 0 0;font-size:12px;color:var(--muted);font-weight:600;display:flex;align-items:center;gap:6px}
/* Round 208: side by side, the two lists start on one line, with room between the search box and the list under it. */
.grid2>div>h3{min-height:36px;margin:0 0 8px}
h3>input{flex:1 1 120px;min-width:0;max-width:220px;margin-left:auto}
.list{min-width:0;overflow-x:hidden;overflow-y:auto}.list>div>button{flex:none}
.row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.row.end{justify-content:flex-end}
.big{font-size:15px;padding:10px 16px}
.g2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.g3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.huge{font-size:17px;font-weight:600;padding:14px 12px;min-height:56px}
.stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
.stat{background:var(--raised);border:1px solid var(--line);border-radius:10px;padding:8px 10px;min-width:0}.stat small{display:block;color:var(--muted);font-size:11px;text-transform:uppercase;letter-spacing:.05em}
.stat b{display:block;font-size:18px;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.stat b.good{color:var(--ok-ink)}.stat b.busy{color:var(--warn-ink)}.stat b.bad{color:var(--bad-ink)}
.qopts{font-size:13px;color:var(--muted);gap:6px 16px}#qReady button{max-width:100%}#qReady button span{overflow-wrap:anywhere;text-align:left}
.note{font-size:12px;color:var(--muted)}.note.warn{color:var(--warn-ink)}.note.bad{color:var(--bad-ink)}.note.good{color:var(--ok-ink)}
.meter{height:8px;background:var(--raised);border-radius:999px;overflow:hidden}.meter>div{height:100%;width:0;background:var(--ok);transition:width .2s}
.box{border:1px solid var(--line);border-radius:10px;padding:10px;display:flex;flex-direction:column;gap:8px;background:rgba(255,255,255,.015)}
.box>.hd{display:flex;align-items:center;gap:8px;font-weight:600}.box>.hd .pill,.box>.hd>select,.box>.hd>button{margin-left:auto}
.grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.grid2>*,.g2>*,.g3>*,.stats>*{min-width:0}
.list{max-height:300px;overflow:auto;border:1px solid var(--line);border-radius:10px}
.list>div{display:flex;align-items:center;gap:8px;padding:6px 10px;border-bottom:1px solid var(--line)}.list>div:last-child{border-bottom:0}
.list>div span{flex:1;min-width:0;overflow:hidden;white-space:normal;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;line-height:1.3}.list>div button{padding:4px 10px;min-height:28px;font-size:12px}
.empty{padding:10px;color:var(--muted);font-size:12px}
.mon{position:relative;aspect-ratio:16/9;background:#000;border:1px solid var(--line);border-radius:10px;overflow:hidden}
.wall{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:12px}html[data-device=phone] .wall{grid-template-columns:minmax(0,1fr)}.wall.one{max-width:640px}
.cw{display:flex;flex-direction:column;border:2px solid var(--line);border-radius:12px;overflow:hidden;background:var(--raised);min-width:0}
.cw.on{border-color:var(--accent)}.cw.air{border-color:var(--live);box-shadow:0 0 0 1px var(--live)}
.cw .pic{display:block;position:relative;width:100%;aspect-ratio:16/9;min-height:0;padding:0;border:0;border-radius:0;background:#000;overflow:hidden}
.cw .pic:disabled{opacity:1;cursor:default}.cw .pic img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}.cw .pic img.mir{transform:scaleX(-1)}
.cw .pic.old img{filter:grayscale(.7) brightness(.45)}
.cw .say{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:12px 16px;text-align:center;font-size:12px;line-height:1.35;color:#d5dbe6;white-space:normal}
.cw .tags{position:absolute;left:8px;top:8px;display:flex;gap:6px}.cw .tag{font-size:11px;padding:3px 8px}.cw .tag.pr{background:#0369a1}
.cw .bar{display:flex;align-items:center;gap:8px;padding:8px 10px}.cw .bar b{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.cw .bar button{flex:none}
.mini{margin-left:auto;padding:3px 10px;min-height:26px;font-size:12px}
.strmon{max-width:480px}.strmon img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}
.loops{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:10px;max-height:430px;overflow:auto;padding:2px}
.lp{flex-direction:column;align-items:stretch;padding:0;gap:0;overflow:hidden;text-align:left;min-width:0}.lp .th{position:relative;aspect-ratio:16/9;background:#000;overflow:hidden}
.lp .th img.im{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.lp .tc *{animation-play-state:paused!important}
.lp .nm{padding:6px 8px 0;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.lp .gr{padding:0 8px 6px;font-size:11px;color:var(--muted)}
.tc .lw{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.mon iframe{position:absolute;inset:0;width:100%;height:100%;border:0;pointer-events:none}
[data-offline] .mon iframe{filter:grayscale(.6) brightness(.8)}.reconn{margin:8px 12px 0;padding:8px 12px;border-radius:10px;background:#8a5a00;color:#fff;font-size:13px}
[data-hold]{position:relative;overflow:hidden;-webkit-touch-callout:none;user-select:none;-webkit-user-select:none}[data-hold].holding::after{content:'';position:absolute;inset:0;background:currentColor;opacity:.28;transform-origin:left center;animation:holdfill 1s linear forwards;animation-delay:var(--hd,0ms);pointer-events:none}@keyframes holdfill{from{transform:scaleX(0)}to{transform:scaleX(1)}}
.mon .cap{position:absolute;left:8px;bottom:8px;font-size:11px;background:rgba(0,0,0,.6);padding:2px 8px;border-radius:6px;color:#ddd}
.seek{display:flex;align-items:center;gap:8px;font-variant-numeric:tabular-nums;font-size:12px;color:var(--muted);flex-wrap:nowrap}
/* Round 158: the time and the length stay on one line beside the bar, whatever the width */
.seek>span{flex:none;white-space:nowrap;min-width:3.4em;text-align:center}.seek>input{flex:1 1 auto;min-width:40px;width:auto}
html[data-device=phone] .seek{gap:6px;font-size:11px}html[data-device=phone] .seek>span{min-width:3em}
.now{font-size:15px;white-space:pre-wrap;max-height:150px;overflow:auto}.nxt{font-size:13px;color:var(--muted);white-space:pre-wrap;max-height:90px;overflow:auto}
.lab{font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);display:flex;align-items:center;gap:6px}
.big-now{font-size:28px;line-height:1.3;white-space:pre-wrap}.big-next{font-size:19px;color:var(--muted);white-space:pre-wrap}
.flow{display:flex;flex-direction:column;gap:6px}
.flow button{justify-content:flex-start;text-align:left;padding:10px 12px;gap:12px}
.flow button .n{width:26px;height:26px;border-radius:7px;background:var(--bg);display:inline-flex;align-items:center;justify-content:center;font-size:12px;color:var(--muted);flex:none}
.flow button .f{flex:1;min-width:0;display:flex;flex-direction:column}.flow button .f b{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.flow button .f span{font-size:12px;color:var(--muted)}
.flow button.cur{border-color:var(--live);background:rgba(239,68,68,.12)}.flow button.pick{border-color:var(--accent)}
.tag{font-size:10px;font-weight:700;letter-spacing:.06em;border-radius:5px;padding:2px 6px;background:var(--live);color:#fff}.tag.pv{background:var(--pick)}
.slides{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px}
.sl{flex-direction:column;align-items:stretch;padding:0;overflow:hidden;gap:0;text-align:left}
.sl .th{position:relative;aspect-ratio:16/9;background:#000;color:#fff;display:flex;align-items:center;justify-content:center;padding:8px;font-size:12px;text-align:center;white-space:pre-wrap;overflow:hidden}
.sl .th>img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.sl .th .play{position:absolute;inset:0;display:grid;place-items:center;color:#fff}.sl .th .play .ico{width:30px;height:30px;color:#fff;filter:drop-shadow(0 2px 6px rgba(0,0,0,.6))}
.sl .th .tx{position:relative}
.sl .meta{display:flex;align-items:center;gap:6px;padding:6px 8px;font-size:12px;color:var(--muted)}.sl .meta .lb{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sl.cur{border-color:var(--live);box-shadow:0 0 0 1px var(--live)}
.shead{display:flex;align-items:center;gap:10px}.shead>div{flex:1;min-width:0;display:flex;flex-direction:column}.shead>div span{font-size:12px;color:var(--muted)}
.verses{display:flex;flex-direction:column;gap:4px;max-height:52vh;overflow:auto}.verses>*,.chatlog>*,.flow>*,.list>div{flex:none}
.verse{justify-content:flex-start;text-align:left;align-items:baseline;gap:6px;white-space:normal}.verse sup{color:var(--muted)}
.verse.pick{border-color:var(--pick);background:rgba(37,99,235,.15)}.verse.live{border-color:var(--live)}
.chatlog{display:flex;flex-direction:column;gap:8px;max-height:52vh;min-height:160px;overflow:auto;padding:4px}
.bub{max-width:80%;background:var(--raised);border:1px solid var(--line);border-radius:12px;padding:6px 10px;white-space:pre-wrap;word-break:break-word}.bub b{display:block;font-size:11px;color:var(--muted)}
.bub.me{align-self:flex-end;background:rgba(79,156,249,.16);border-color:rgba(79,156,249,.5)}
.sendrow{display:flex;gap:6px}.sendrow input[type=text]{flex:1;min-width:0}
#toast{position:fixed;right:18px;bottom:18px;max-width:420px;background:var(--raised);border:1px solid var(--line);border-left:4px solid var(--live);border-radius:10px;padding:10px 14px;box-shadow:0 8px 30px var(--shadow);z-index:20}
#toast.ok{border-left-color:var(--ok)}
.lock{font-size:12px;color:var(--muted);border:1px dashed var(--line);border-radius:10px;padding:10px}
@media (max-width:1280px){.layout{grid-template-columns:minmax(0,1fr) 330px}}
@media (max-width:1000px){.layout{grid-template-columns:minmax(0,1fr)}#rail{position:static;order:-1}.stats{grid-template-columns:repeat(2,minmax(0,1fr))}.grid2{grid-template-columns:minmax(0,1fr)}.bar .pill.opt{display:none}.bar>button>span{display:none}.pills{overflow-x:auto;scrollbar-width:none}}
@media (max-width:640px){nav .grp,nav .sep{display:none}}
.pills{display:flex;align-items:center;gap:8px;min-width:0}
#more,#mini,#sheet{display:none}
/* Round 156: the phone layout. A bottom tab bar (four sections and More), a live bar above it, touch-size controls. */
html[data-device=phone] body{font-size:15px}
html[data-device=phone] header{backdrop-filter:none}
html[data-device=phone] .bar{flex-wrap:wrap;gap:8px 10px;padding:8px 12px}
html[data-device=phone] .bar>img{width:26px;height:26px}
html[data-device=phone] .bar .t{flex:1}
html[data-device=phone] .bar .grow{display:none}
html[data-device=phone] .pills{order:5;flex:1 1 100%;overflow-x:auto;scrollbar-width:none;padding-bottom:2px}
html[data-device=phone] .pills::-webkit-scrollbar{display:none}
html[data-device=phone] .pill.opt{display:inline-flex}
html[data-device=phone] #out span,html[data-device=phone] #theme span{display:none}
html[data-device=phone] #out,html[data-device=phone] #theme{min-width:44px;min-height:44px;padding:0}
html[data-device=phone] button{min-height:44px}
html[data-device=phone] .ico{width:18px;height:18px}
html[data-device=phone] nav{position:fixed;left:0;right:0;bottom:0;z-index:8;background:var(--head);border-top:1px solid var(--line);backdrop-filter:blur(8px);padding:4px 4px calc(4px + env(safe-area-inset-bottom));gap:2px;overflow:hidden}
html[data-device=phone] nav .grp,html[data-device=phone] nav .sep,html[data-device=phone] nav .m-off{display:none}
html[data-device=phone] nav button{flex:1 1 0;min-width:0;flex-direction:column;gap:2px;padding:6px 2px;font-size:11px;min-height:54px;position:relative}
html[data-device=phone] nav button span:not(.dot){max-width:100%;overflow:hidden;text-overflow:ellipsis}
html[data-device=phone] nav button .ico{width:22px;height:22px}
html[data-device=phone] nav button.cur{box-shadow:inset 0 3px 0 var(--accent)}
html[data-device=phone] nav button .dot{position:absolute;top:3px;right:calc(50% - 22px)}
html[data-device=phone] #more{display:inline-flex}
html[data-device=phone] .layout{grid-template-columns:minmax(0,1fr);gap:12px;padding:10px 10px calc(150px + env(safe-area-inset-bottom))}
html[data-device=phone] #rail{position:static;order:-1}
html[data-device=phone] body:not([data-tab=actions]) #rail{display:none}
html[data-device=phone] #rail .g2{display:none}
html[data-device=phone] section,html[data-device=phone] .card{padding:12px;border-radius:12px}
html[data-device=phone] .g3>button{flex-direction:column;gap:4px;font-size:13px;padding:8px 4px}
html[data-device=phone] .huge{min-height:64px}
html[data-device=phone] .stats{grid-template-columns:repeat(2,minmax(0,1fr))}
html[data-device=phone] .grid2{grid-template-columns:minmax(0,1fr)}
html[data-device=phone] .slides{grid-template-columns:repeat(auto-fill,minmax(140px,1fr))}
html[data-device=phone] .sendrow{flex-wrap:wrap}
html[data-device=phone] .sendrow>select,html[data-device=phone] #cname{flex:1 1 100%}
html[data-device=phone] .row>select{flex:1 1 140px;min-width:0}
html[data-device=phone] .box>.hd{flex-wrap:wrap}
html[data-device=phone] .big-now{font-size:22px}html[data-device=phone] .big-next{font-size:16px}
html[data-device=phone] .list{max-height:50vh}
html[data-device=phone] #mini{display:flex;position:fixed;left:0;right:0;bottom:calc(63px + env(safe-area-inset-bottom));z-index:7;align-items:center;gap:8px;padding:6px 8px 6px 12px;background:var(--panel);border-top:1px solid var(--line)}
html[data-device=phone] body[data-tab=actions] #mini{display:none}
#mini .mt{flex:1;min-width:0;display:flex;flex-direction:column;line-height:1.2;cursor:pointer}
#mini .mt b{font-size:12px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#mini .mt span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#mini button{min-width:48px}
html[data-device=phone] #toast{left:10px;right:10px;bottom:calc(130px + env(safe-area-inset-bottom));max-width:none}
html[data-device=phone] #sheet.open{display:flex;position:fixed;inset:0;z-index:20;background:rgba(0,0,0,.45);align-items:flex-end}
#sheet .sh{width:100%;background:var(--panel);border-top:1px solid var(--line);border-radius:16px 16px 0 0;padding:14px 12px calc(14px + env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:10px}
#sheet .sh .lab{padding:0 4px}
#sheet .shg{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
#sheet .shg button{flex-direction:column;gap:6px;min-height:72px;font-size:13px}#sheet .shg button .ico{width:24px;height:24px}
#sheet .shg button.cur{border-color:var(--accent)}
/* A tablet: all ten sections fit across the top (icon over the name), no sideways scrolling. */
html[data-device=tablet] nav{overflow:visible;padding:0 8px 6px;gap:2px}
html[data-device=tablet] nav .grp{display:none}
html[data-device=tablet] nav .sep{margin:6px 4px}
html[data-device=tablet] nav button{flex:1 1 0;min-width:0;flex-direction:column;gap:3px;padding:6px 2px;font-size:12px;position:relative}
html[data-device=tablet] nav button span:not(.dot){max-width:100%;overflow:hidden;text-overflow:ellipsis}
html[data-device=tablet] nav button .ico{width:20px;height:20px}
html[data-device=tablet] nav button .dot{position:absolute;top:2px;right:calc(50% - 22px)}
html[data-device=tablet] button{min-height:40px}
/* Phone held sideways: icons only in the tab bar, the audience screen beside the Actions. */
html[data-device=phone][data-orient=land] nav button{min-height:44px;flex-direction:row}
html[data-device=phone][data-orient=land] nav button span:not(.dot){display:none}
html[data-device=phone][data-orient=land] #mini{bottom:calc(53px + env(safe-area-inset-bottom))}
html[data-device=phone][data-orient=land] .layout{padding-bottom:calc(120px + env(safe-area-inset-bottom))}
html[data-device=phone][data-orient=land] body[data-tab=actions] .layout{grid-template-columns:minmax(0,1fr) minmax(0,1fr);padding-bottom:70px}
html[data-device=phone][data-orient=land] .pills{order:0;flex:1 1 auto}
html[data-device=phone][data-orient=land] .bar .t{display:none}
html[data-device=phone][data-orient=land] header{position:static}

`

// The sections: the tab's id, its label and icon, and its group.
const TABS: [string, string, string, 'pres' | 'prod'][] = [
  ['actions', 'Actions', 'actions', 'pres'], ['stage', 'Stage', 'stage', 'pres'], ['flow', 'Flow', 'flow', 'pres'], ['slides', 'Slides', 'slides', 'pres'],
  ['bible', 'Bible', 'bible', 'pres'], ['chat', 'Chat', 'chat', 'pres'],
  ['stream', 'Streaming', 'stream', 'prod'], ['cameras', 'Cameras', 'camera', 'prod'], ['audio', 'Audio', 'music', 'prod'], ['media', 'Media', 'image', 'prod']
]
const tabBtn = (t: (typeof TABS)[number]): string => `<button type="button" data-tab="${t[0]}" data-group="${t[3]}" data-label="${t[1]}" data-icon="${t[2]}" aria-controls="s-${t[0]}">${I[t[2]]}<span>${t[1]}</span>${t[0] === 'chat' ? '<span class="dot hidden" id="chatdot"></span>' : ''}</button>`

export function deskPage(nonce: string, churchName: string): string {
  const name = churchName.replace(/[<>&"']/g, '').slice(0, 80) || 'LeurCast'
  const layouts = JSON.stringify(CAMERA_LAYOUTS.map((l) => ({ id: l.layout, label: l.short, hint: l.label })))
  const effects = JSON.stringify(STREAM_TRANSITIONS.map((t) => ({ id: t.id, label: t.label })))
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"><meta name="apple-mobile-web-app-title" content="LC Desk"><meta name="theme-color" content="#0b1220"><link rel="manifest" href="/desk.webmanifest"><link rel="apple-touch-icon" href="/app-icon.png">
<title>Technician desk · ${name}</title><link rel="icon" type="image/svg+xml" href="${BRAND_ICON_URI}">
<style nonce="${nonce}">${CSS}${EXTRA_CSS}${THUMB_CSS}${MOTION_CSS}</style></head><body>
<div id="login">
  <img src="${BRAND_ICON_URI}" width="52" height="52" alt="LeurCast">
  <h1>Technician desk</h1>
  <p>${name}: the service, streaming, cameras, sound and media from this computer. Enter the PIN or your access code from LeurCast → Phone, OBS and vMix.</p>
  <label>This computer’s name (the operator sees it)<input id="dname" type="text" maxlength="40" autocomplete="off" placeholder="Sound desk laptop"></label>
  <label>PIN or access code<input id="dcode" type="password" inputmode="numeric" autocomplete="off" maxlength="8"></label>
  <div id="err" role="alert"></div><div id="wait" class="hidden" role="status"></div>
  <button id="go" class="primary big">${I.login}<span>Connect</span></button>
  <p class="note a2hs">On a phone or tablet: add this page to the Home Screen (iPhone and iPad: Share, then Add to Home Screen; Android: the browser menu, then Add to Home screen). The LC Desk icon then opens the desk in its own window.</p>
</div>
<div id="app" class="hidden">
<header>
  <div class="bar">
  <img src="${BRAND_ICON_URI}" alt=""><div class="t"><b>Technician desk</b><span id="who"></span></div>
  <span class="grow"></span>
  <div class="pills">
  <span id="livepill" class="pill opt"><i></i><span>Nothing live</span></span>
  <span id="onair" class="pill"><i></i><span>Off air</span></span>
  <span id="recpill" class="pill"><i></i><span>Not recording</span></span>
  <span id="load" class="pill opt" title="The main computer’s processor and memory"><i></i><span>Main PC</span></span>
  <span id="conn" class="pill"><i></i><span>Connecting…</span></span>
  <span id="wake" class="pill hidden" title="Keeps this phone or tablet’s screen on while the desk is open"><i></i><span>Screen</span></span>
  </div>
  <button id="fsBtn" class="hidden" title="Fill the screen (or double-tap an empty part of the page)" aria-label="Full screen">${I.expand}<span>Full screen</span></button>
  <button id="theme" title="Light or dark" aria-label="Light or dark">${I.moon}<span>Theme</span></button>
  <button id="out" title="Sign out of the technician desk" aria-label="Sign out">${I.logout}<span>Sign out</span></button>
  </div>
  <nav aria-label="Sections"><span class="grp">Presentation</span>${TABS.filter((t) => t[3] === 'pres').map(tabBtn).join('')}<span class="sep"></span><span class="grp">Production</span>${TABS.filter((t) => t[3] === 'prod').map(tabBtn).join('')}<button type="button" id="more" aria-haspopup="dialog">${I.grid}<span>More</span></button></nav>
</header>
<div id="reconn" class="reconn hidden" role="status"><b>Reconnecting to the main computer…</b> <span id="reconnWhy">The monitor keeps the last picture. Buttons work again as soon as it answers.</span></div>
<div class="layout">
<main>
<section id="s-actions" data-sec="actions" aria-labelledby="h-actions"><h2 id="h-actions">${I.actions}Actions</h2>
  <div id="act-lock" class="lock hidden">Your access does not include changing slides. You can still see what is on the screen.</div>
  <div class="g2"><button id="prev" class="huge">${I.left}<span>Previous</span></button><button id="next" class="huge primary">${I.right}<span>Next</span></button></div>
  <button id="back" class="big backb hidden" type="button">${I.undo}<span id="backL">Back</span></button>
  <div class="box webbox hidden" id="webBox"><div class="hd">${I.globe}<span id="webName">Web page on the screen</span></div>
    <div class="row"><button id="wPrev">${I.left}<span>Page back</span></button><button id="wNext"><span>Page on</span>${I.right}</button><button id="wPlay" class="icon" aria-label="Play the video on the page" title="Play the video on the page">${I.play}</button><button id="wPause" class="icon" aria-label="Pause the video on the page" title="Pause the video on the page">${I.pause}</button><button id="wMute" class="icon" aria-label="Sound of the page" title="Sound of the page">${I.sound}</button><button id="wReload" class="icon" aria-label="Reload the page" title="Reload the page">${I.reset}</button></div>
    <div class="note">Next and Previous go on to the next slide in LeurCast. These buttons act on the web page on the audience screen: its own slides (Canva, Google Slides…), its video and its sound.</div></div>
  <div class="g2"><button id="itemPrev">${I.skipBack}<span id="itemPrevL">Previous item</span></button><button id="itemNext">${I.skipFwd}<span id="itemNextL">Next item</span></button></div>
  <div class="box"><div class="hd">${I.screen}Output</div><div id="out-lock" class="lock hidden">Your access does not include blanking or clearing the screen.</div>
    <div class="g3"><button id="blackBtn">${I.blank}<span>Blank output</span></button><button id="textBtn">${I.hideText}<span>Hide lyrics</span></button><button id="clearBtn">${I.clear}<span>Clear all</span></button></div></div>
  <div class="box" id="zoomBox"><div class="hd">${I.zoomIn}Zoom <span class="pill" id="zLabel"><i></i><span>100%</span></span></div>
    <div class="row"><button id="zOut" class="icon" title="Zoom out" aria-label="Zoom out">${I.zoomOut}</button><button id="zReset" title="Reset zoom">${I.reset}<span>100%</span></button><button id="zIn" class="icon" title="Zoom in" aria-label="Zoom in">${I.zoomIn}</button>
    <span class="grow"></span><span id="zPad" class="row"><button id="zL" class="icon" aria-label="Move left" title="Move left">${I.left}</button><button id="zU" class="icon" aria-label="Move up" title="Move up">${I.up}</button><button id="zD" class="icon" aria-label="Move down" title="Move down">${I.down}</button><button id="zR" class="icon" aria-label="Move right" title="Move right">${I.right}</button></span></div></div>
  <div class="box hidden" id="sermonBox"><div class="hd">${I.notes}Sermon notes <span class="pill" id="sermonPage"><i></i><span></span></span></div><div id="sermonText" class="nxt"></div>
    <div class="row"><button id="sermonPrev">${I.left}<span>Page</span></button><button id="sermonNext"><span>Page</span>${I.right}</button></div></div>
  <div class="grid2">
    <div class="box" data-need="macros"><div class="hd">${I.actions}Macros</div><div class="row" id="macros"></div></div>
    <div class="box" data-need="overlays"><div class="hd">${I.timer}Timers</div><div class="row" id="timers"></div></div>
    <div class="box" data-need="overlays"><div class="hd">${I.message}Messages</div><div class="row" id="messages"></div></div>
    <div class="box" data-need="overlays"><div class="hd">${I.layers}Props</div><div class="row" id="props"></div></div>
  </div>
  <div class="box" data-need="announce"><div class="hd">${I.megaphone}Announce on screen</div>
    <textarea id="qtext" maxlength="200" rows="2" placeholder="Short announcement" autocomplete="off" aria-label="Announcement"></textarea>
    <div class="row"><button id="qAud">${I.screen}<span>To audience</span></button><button id="qStage">${I.stage}<span>To stage</span></button><button id="qFull">${I.screen}<span>Full screen on the audience</span></button><span class="grow"></span><button id="qTake" class="hidden">${I.clear}<span>Take it down</span></button></div>
    <div class="row qopts"><label>On stage <select id="qLook" aria-label="How it looks on the stage"><option value="normal">normal</option><option value="big">large</option><option value="flash">large, flashing</option></select></label><span id="qToBox"><label>Ready-made go to <select id="qTo" aria-label="Ready-made messages go to"><option value="stage">stage</option><option value="audience">audience</option><option value="both">both</option></select></label></span></div>
    <div class="row" id="qReady"></div>
    <div class="note" id="qNote"></div></div>
</section>
<section id="s-stage" data-sec="stage" aria-labelledby="h-stage"><h2 id="h-stage">${I.stage}Stage <span class="pill hidden" id="sleft"><i></i><span></span></span><span class="pill" id="sclock"><i></i><span>--:--</span></span></h2>
  <div class="box"><div class="lab"><span class="nowl">Now ·</span> <span id="ssec"></span></div><div id="snow" class="big-now"></div></div>
  <div class="box"><div class="lab">Next</div><div id="snext" class="big-next"></div></div>
  <div class="box hidden" id="snotesBox"><div class="lab">${I.notes}Notes</div><div id="snotes" class="nxt"></div></div>
  <div class="row" id="stimers"></div>
  <div class="box" data-need="stage"><div class="hd">${I.stage}Stage display layout</div><div class="row" id="stagebtns"></div></div>
</section>
<section id="s-flow" data-sec="flow" aria-labelledby="h-flow"><h2 id="h-flow">${I.flow}Service flow <span class="pill" id="flowcount"><i></i><span></span></span></h2>
  <div class="note">Click an item to see its slides. An item with one slide goes on screen at once.</div>
  <div id="flowlist" class="flow"></div>
</section>
<section id="s-slides" data-sec="slides" aria-labelledby="h-slides"><h2 id="h-slides">${I.slides}Slides</h2>
  <div class="shead"><button id="gprev" class="icon" aria-label="Previous item" title="Previous item">${I.left}</button><div><b id="slidegroup"></b><span><span id="slidecount"></span> · click a slide to show it</span></div><button id="gnext" class="icon" aria-label="Next item" title="Next item">${I.right}</button></div>
  <div id="sendTo" class="g2 hidden"><button id="toScreen" class="on">${I.screen}<span>Audience screen</span></button><button id="toStream">${I.stream}<span>Stream only</span></button></div>
  <div id="slides" class="slides"></div>
</section>
<section id="s-bible" data-sec="bible" aria-labelledby="h-bible"><h2 id="h-bible">${I.bible}Bible</h2>
  <div class="sendrow"><select id="bver" aria-label="Translation"></select><input id="bq" type="text" placeholder="John 3:16 or words" autocomplete="off" aria-label="Reference or words"><button id="bgo" class="primary">${I.search}<span>Find</span></button></div>
  <div class="g3"><select id="bbook" aria-label="Book"></select><select id="bch" aria-label="Chapter"></select><select id="bvs" aria-label="Verse"></select></div>
  <div id="bnow" class="note hidden"></div>
  <div id="bres" class="verses"></div>
  <div class="row end"><button id="bprev" title="Show the passage here first">${I.eye}<span class="lg">Preview</span><span class="sm">Prev</span></button><button id="bsend" class="primary">${I.send}<span>Send to output</span></button></div>
  <div class="note">Click a verse to pick it; a click next to the picked verses adds to them. Double-click (double-tap) a verse to send it to the output at once. Picked verses are blue; verses on the output are red.</div>
</section>
<section id="s-chat" data-sec="chat" aria-labelledby="h-chat"><h2 id="h-chat">${I.chat}Chat with the operator</h2>
  <div id="chatlog" class="chatlog"></div>
  <div class="row" id="chips"></div>
  <div class="sendrow"><input id="cname" type="text" maxlength="24" placeholder="Your name" autocomplete="off" aria-label="Your name"><input id="ctext" type="text" maxlength="300" placeholder="Message the operator" autocomplete="off" aria-label="Message"><button id="csend" class="primary">${I.send}<span>Send</span></button></div>
</section>
<section id="s-stream" data-sec="stream" aria-labelledby="h-stream"><h2 id="h-stream">${I.stream}Streaming <span id="health" class="pill"><i></i><span>Idle</span></span></h2>
  <div id="stream-lock" class="lock hidden">Your access does not include starting or stopping the stream. You can still watch how it is doing.</div>
  <div class="row"><button id="streamBtn" class="primary big">${I.stream}<span>Start stream</span></button><button id="recBtn" class="big">${I.record}<span>Start recording</span></button><span id="uptime" class="note"></span></div>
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
  <div class="box"><div class="hd">${I.stream}<span>What the stream shows now</span></div>
    <div class="mon strmon hidden" id="strMon"><img id="strImg" alt="The stream’s picture"></div>
    <div class="note" id="strNote">The picture shows while a stream runs, or OBS or vMix reads the feed.</div>
  </div>
  <div><div class="note">Stream sound</div><div class="meter"><div id="st-level"></div></div></div>
  <div class="box" id="sndBox"><div class="hd">${I.sound}<span>Stream sound</span></div>
    <div id="snd-rows" class="sndrows"></div>
    <div class="note" id="snd-hint"></div>
    <h3>${I.sound}Microphone (sound device on the main computer)</h3>
    <div class="microw"><div class="meter" id="mic-meter"><div id="mic-level"></div></div><b id="mic-db">–</b></div>
    <div class="note" id="mic-note"></div>
    <div class="micwarn hidden" id="mic-warn" role="alert"></div>
    <div class="row"><select id="snd-dev" aria-label="The stream's sound device"></select><button id="snd-find" type="button">${I.refresh}<span>Find devices</span></button><button id="snd-use" type="button" class="primary">${I.check}<span>Use</span></button></div>
    <div class="note" id="snd-devnote"></div>
  </div>
  <div id="st-note" class="note"></div>
  <div class="note" id="st-cfg"></div>
  <div class="box"><div class="hd">${I.layout}What the stream shows <span id="sc-mode" class="pill"><i></i><span>Follows the audience screen</span></span></div>
    <div class="row" id="sc-ops"></div>
    <h3>Pre-service scenes</h3><div class="row" id="sc-scenes"></div>
    <h3>Stream layouts</h3><div class="row" id="sc-layouts"></div>
  </div>
  <div class="grid2">
    <div class="box" id="obs"><div class="hd">${I.camera}OBS <span class="pill" id="obs-pill"><i></i><span>Not linked</span></span></div><div class="row" id="obs-ops"></div><h3>Scenes</h3><div class="row" id="obs-scenes"></div></div>
    <div class="box" id="vmix"><div class="hd">${I.camera}vMix <span class="pill" id="vmix-pill"><i></i><span>Not linked</span></span></div><div class="row" id="vmix-ops"></div><div class="note" id="vmix-note"></div></div>
  </div>
</section>
<section id="s-cameras" data-sec="cameras" aria-labelledby="h-cam"><h2 id="h-cam">${I.camera}Cameras <span id="cam-pill" class="pill"><i></i><span>–</span></span></h2>
  <div id="cam-lock" class="lock hidden">Your access does not include the cameras.</div>
  <div id="cam-none" class="lock hidden">No camera is set up in LeurCast yet (Camera tab on the main computer).</div>
  <h3>${I.camera}Camera <button id="cam-pics" class="mini hidden" type="button">${I.camera}<span>Hide pictures</span></button></h3>
  <div id="cam-wall" class="wall hidden"></div><div class="note hidden" id="cam-hint"></div>
  <div class="row" id="cam-sources"></div>
  <div class="grid2">
    <div class="box"><div class="hd">${I.stream}On the stream</div><div class="row" id="cam-stream"></div></div>
    <div class="box"><div class="hd">${I.screen}On the audience screen</div><div class="row" id="cam-screen"></div></div>
  </div>
  <div class="box"><div class="hd">${I.layout}Saved camera layouts <select id="cam-target" aria-label="Where a saved layout goes"><option value="stream">Stream</option><option value="screen">Audience screen</option><option value="both">Both</option></select></div><div class="row" id="cam-saved"></div><div class="note" id="cam-two"></div></div>
  <div class="box"><div class="hd">${I.fade}Stream transition</div>
    <div class="row"><select id="tr-type" aria-label="Transition effect"></select><select id="tr-ms" aria-label="Transition length"></select><button id="tr-set">${I.check}<span>Use</span></button></div>
    <div class="row" id="tr-saved"></div><div class="note">Used when the stream changes camera, layout or scene.</div></div>
  <div class="box hidden" id="ptz"><div class="hd">${I.camera}Camera positions (PTZ)</div><div class="row" id="ptz-presets"></div>
    <div class="row"><button data-ptz="left" class="icon" aria-label="Pan left" title="Pan left">${I.left}</button><button data-ptz="up" class="icon" aria-label="Tilt up" title="Tilt up">${I.up}</button><button data-ptz="down" class="icon" aria-label="Tilt down" title="Tilt down">${I.down}</button><button data-ptz="right" class="icon" aria-label="Pan right" title="Pan right">${I.right}</button><button data-ptz="stop">${I.stop}<span>Stop</span></button><button data-zoom="in">${I.zoomIn}<span>Zoom +</span></button><button data-zoom="out">${I.zoomOut}<span>Zoom −</span></button><button data-zoom="stop">${I.stop}<span>Zoom stop</span></button><button id="ptz-home">${I.home}<span>Home</span></button></div></div>
</section>
<section id="s-audio" data-sec="audio" aria-labelledby="h-audio"><h2 id="h-audio">${I.music}Audio <span id="au-pill" class="pill"><i></i><span>Stopped</span></span></h2>
  <div id="audio-lock" class="lock hidden">Your access does not include the background music.</div>
  <div class="box"><div class="hd">${I.music}<span id="au-track">Nothing playing</span></div><div class="note" id="au-list"></div>
    <div class="seek"><span id="au-pos">0:00</span><input type="range" id="au-seek" min="0" max="1000" value="0" aria-label="Position in the track"><span id="au-dur">0:00</span></div>
    <div class="row"><button id="au-prev">${I.skipBack}<span>Previous</span></button><button id="au-play" class="primary">${I.play}<span>Play</span></button><button id="au-stop">${I.stop}<span>Stop</span></button><button id="au-next"><span>Next</span>${I.skipFwd}</button><button id="au-fade">${I.fade}<span>Fade out</span></button></div>
    <div class="row"><span class="note">Volume</span><input type="range" id="au-vol" min="0" max="100" aria-label="Music volume"><span id="au-volv" class="note"></span></div>
    <div class="row"><button id="au-loop">${I.repeat}<span>Repeat: off</span></button><button id="au-shuffle">${I.shuffle}<span>Shuffle</span></button></div>
    <div id="au-err" class="note bad"></div>
  </div>
  <div class="grid2">
    <div><h3>${I.flow}Playlists</h3><div class="list" id="au-playlists"></div></div>
    <div><h3>${I.music}Music library <input id="au-q" type="search" placeholder="Search" aria-label="Search the music"></h3><div class="note" id="au-n"></div><div class="list" id="au-music"></div></div>
  </div>
</section>
<section id="s-media" data-sec="media" aria-labelledby="h-media"><h2 id="h-media">${I.image}Media <span id="md-pill" class="pill"><i></i><span>No video</span></span></h2>
  <div class="box"><div class="hd">${I.film}Video on the audience screen</div><div id="vid-title" class="note">No video is playing on the audience screen.</div>
    <div class="seek"><span id="vid-pos">0:00</span><input type="range" id="vid-seek" min="0" max="1000" value="0" aria-label="Position in the video"><span id="vid-dur">0:00</span></div>
    <div class="row"><button id="vid-back">${I.skipBack}<span>−10 s</span></button><button id="vid-play" class="primary">${I.play}<span>Play</span></button><button id="vid-stop">${I.stop}<span>Stop</span></button><button id="vid-mute">${I.soundOff}<span>Sound off</span></button></div>
    <div class="row"><span class="note">Volume</span><input type="range" id="vid-vol" min="0" max="100" aria-label="Video volume"></div>
    <div id="vid-lock" class="lock hidden">Your access does not include the screen’s video.</div></div>
  <div class="box"><div class="hd">${I.stream}The stream’s own video or motion loop</div><div id="sv-title" class="note">The stream follows the audience screen.</div>
    <div class="row"><button data-sc="playPause">${I.play}<span>Play / pause</span></button><button data-sc="restart">${I.reset}<span>From the start</span></button><button data-sc="loop" id="sv-loop">${I.repeat}<span>Loop</span></button></div></div>
  <div class="box"><div class="hd">${I.image}Photos and videos <button id="md-refresh">${I.refresh}<span>Refresh</span></button></div>
    <div id="md-lock" class="lock hidden">Your access does not include showing media on the screen (Announce on screen).</div>
    <input id="md-q" type="search" maxlength="100" placeholder="Find by name" aria-label="Find a photo or video by name"><div id="md-n" class="note"></div>
    <div class="list" id="md-list"></div><div class="row"><button id="md-clear">${I.clear}<span>Take it down</span></button><span class="note">Shows the photo or video full screen on the audience screen, off the service order; the operator’s next slide replaces it.</span></div></div>
  <div class="box" id="lp-box"><div class="hd">${I.repeat}Motion loops <input id="lp-q" type="search" maxlength="100" placeholder="Find a loop" aria-label="Find a motion loop by name"><button id="lp-clear">${I.clear}<span>Take it down</span></button></div>
    <div class="note">Click one to show it full screen on the audience screen, without words. “Take it down” brings back what was there.</div>
    <div class="loops" id="lp-list"></div></div>
</section>
</main>
<aside id="rail" aria-label="The audience screen">
  <div class="card"><h2>${I.screen}Audience screen <span id="railpill" class="pill"><i></i><span>–</span></span></h2>
    <div class="mon"><iframe id="mon" title="Audience screen" tabindex="-1" aria-hidden="true"></iframe><span class="cap" id="moncap">Live</span></div>
    <div class="lab" id="rtitle"></div>
    <div id="rnow" class="now"></div>
    <div class="lab">Next</div><div id="rnext" class="nxt"></div>
    <div class="g2"><button id="rprev" class="big">${I.left}<span>Previous</span></button><button id="rnextBtn" class="big primary"><span>Next</span>${I.right}</button></div>
    <button id="rback" class="big backb hidden" type="button">${I.undo}<span id="rbackL">Back</span></button>
    <div class="g2 hidden" id="rweb"><button id="rwPrev" title="The web page's previous slide">${I.left}<span>Page back</span></button><button id="rwNext" title="The web page's next slide"><span>Page on</span>${I.right}</button></div>
    <div class="g2"><button id="rblack">${I.blank}<span>Blank</span></button><button id="rtext">${I.hideText}<span>Hide lyrics</span></button></div>
  </div>
</aside>
</div>
</div>
<div id="mini" aria-label="On the audience screen"><div class="mt" id="minit"><b id="minititle">Nothing live</b><span id="mininow"></span></div><button id="miniprev" class="icon" aria-label="Previous slide" title="Previous slide">${I.left}</button><button id="mininext" class="icon primary" aria-label="Next slide" title="Next slide">${I.right}</button></div>
<div id="sheet" role="dialog" aria-label="All sections"><div class="sh"><div class="lab">Presentation</div><div class="shg" id="shpres"></div><div class="lab">Production</div><div class="shg" id="shprod"></div></div></div>
<div id="toast" class="hidden" role="status"></div>
<script nonce="${nonce}">
(function(){
var LAYOUTS=${layouts}, EFFECTS=${effects}, TMIN=${STREAM_TRANSITION_MIN_MS}, TMAX=${STREAM_TRANSITION_MAX_MS}, IC=${scriptJson(TONED_ICONS)};
var KEY='leurcast.desk';
${thumbJs('token')}
var $=function(id){return document.getElementById(id)};
var store={};try{store=JSON.parse(localStorage.getItem(KEY)||'{}')||{}}catch(e){store={}}
function save(){try{localStorage.setItem(KEY,JSON.stringify(store))}catch(e){}}
if(!/^[0-9a-f]{64}$/.test(store.secret||'')){var b=new Uint8Array(32);crypto.getRandomValues(b);store.secret=Array.prototype.map.call(b,function(x){return(x<16?'0':'')+x.toString(16)}).join('');save()}
$('dname').value=store.name||'';
var token=store.token||'', st=null, es=null, lib={playlists:[],music:[],photos:[]}, perms=[], pollT=null, toastT=null;
var lastPerms='',tab=store.tab||'stream', outRev=-1, outline=[], pickG=null, toStream=false, flowSig='', slideSig='', lastActive=null;
var chatId=0, chatEpoch=null, chatRev=null, chatFirst=true, unread=0, bibleLoaded=false, bref='', bShown=null, bPick=null, bLive=null, bchap=[];
function toast(t,ok){var el=$('toast');el.textContent=t;el.className=ok?'ok':'';clearTimeout(toastT);toastT=setTimeout(function(){el.className='hidden'},ok?2500:6000)}
function show(app){$('login').classList.toggle('hidden',app);$('app').classList.toggle('hidden',!app);wakeSync()}
function clock(ms){var s=Math.max(0,Math.round((ms||0)/1000));var h=Math.floor(s/3600),m=Math.floor(s/60)%60,x=s%60;return(h?h+':'+(m<10?'0':''):'')+m+':'+(x<10?'0':'')+x}
function pill(el,cls,text){var opt=el.classList.contains('opt');el.className='pill'+(cls?' '+cls:'')+(opt?' opt':'');el.lastChild.textContent=text}
function api(path,opt){opt=opt||{};var h={'Content-Type':'application/json'};if(token)h.Authorization='Bearer '+token;return fetch(path,{method:opt.method||'GET',headers:h,body:opt.body?JSON.stringify(opt.body):undefined,cache:'no-store'}).then(function(r){return r.json().catch(function(){return{}}).then(function(j){return{status:r.status,body:j}})})}
function cmd(c){return api('/api/command',{method:'POST',body:c}).then(function(r){if(r.status===401){signOut('Signed out. Sign in again.');return false}if(r.status!==200){toast(r.body.error||'Could not do that.');return false}return true},function(){toast('The main computer did not answer. Check the network.');return false})}
function can(p){return perms.indexOf(p)>=0}
function mk(tag,cls,text,parent){var e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;if(parent)parent.appendChild(e);return e}
// An icon from the page's own set (constant SVG, never text from the network).
function ic(name){var t=document.createElement('span');t.innerHTML=IC[name]||'';return t.firstChild||document.createTextNode('')}
// A button with an icon and its words (the words in their own span, so the label can change without losing the icon).
function btn(label,on,click,cls,icon){var b=document.createElement('button');b.type='button';if(icon)b.appendChild(ic(icon));mk('span',undefined,label,b);if(on)b.classList.add('on');if(cls)b.classList.add(cls);b.addEventListener('click',click);return b}
function setLabel(b,text,icon){var s=b.querySelector('span:not(.dot)');if(s&&s.textContent!==text)s.textContent=text;if(icon&&b.dataset.ic!==icon){b.dataset.ic=icon;var old=b.querySelector('svg');var n=ic(icon);if(old)b.replaceChild(n,old);else b.insertBefore(n,b.firstChild)}}
// Buttons that change what goes out ask once more: the first click arms them for four seconds.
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
function holdOn(){return document.documentElement.getAttribute('data-device')==='phone'}
function holdSay(){toast('Press and hold to confirm')}
function confirmClick(b,label,run){
  if(b.dataset.armed==='1'){b.dataset.armed='';b.classList.remove('confirm');setLabel(b,b.dataset.old||'');run();render();return}
  b.dataset.armed='1';var s=b.querySelector('span');b.dataset.old=s?s.textContent:'';setLabel(b,label);b.classList.add('confirm');
  setTimeout(function(){if(b.dataset.armed==='1'){b.dataset.armed='';b.classList.remove('confirm');setLabel(b,b.dataset.old||'');render()}},4000)}
function fill(el,key,make){var k=JSON.stringify(key);if(el.dataset.k===k)return;el.dataset.k=k;el.textContent='';make(el)}
function empty(el,text){return mk('div','empty',text,el)}

// ----- Round 156: phone, tablet or desktop, chosen from the screen (width, touch, orientation) and kept up to date.
function deviceOf(){var w=window.innerWidth,h=window.innerHeight,coarse=window.matchMedia&&window.matchMedia('(pointer: coarse)').matches;if(w<700||(coarse&&Math.min(w,h)<500))return 'phone';if(w<1100)return 'tablet';return 'desktop'}
var device='';
function applyDevice(){var d=deviceOf(),o=window.innerWidth>window.innerHeight?'land':'port';var r=document.documentElement;r.dataset.orient=o;if(d!==device){device=d;r.dataset.device=d;arrangeNav();if(awake)wakeSync()}}
window.addEventListener('resize',applyDevice);window.addEventListener('orientationchange',function(){setTimeout(applyDevice,150)});
// ----- Round 158: on a phone or tablet, double-tap an empty part of the page to fill the screen, and again to leave (the phone
// remote's own code). Buttons, fields, the slides and the verses keep their own taps; the Full screen button does the same.
var FS_TAP='button,a,input,select,textarea,label,summary,[role=button],iframe,[data-hold],.verse,.sl';
function fsSay(t){toast(t)}
function fsAllowed(){return device!=='desktop'||!!(window.matchMedia&&window.matchMedia('(any-pointer: coarse)').matches)}
${FULLSCREEN_JS}
${KEEP_AWAKE_JS}
// Round 160: keep a phone or tablet screen on while the desk is open and signed in (the Screen Wake Lock where the browser allows
// it, else the silent video the phone remote uses); off on a computer, after signing out and when the page is left.
function wakeWanted(){return !!token&&(device==='phone'||device==='tablet')&&!$('app').classList.contains('hidden')}
function wakeSync(){var w=wakeWanted();$('wake').classList.toggle('hidden',!w);if(w){if(!awake.want)keepAwake()}else if(awake.want)awakeOff()}
window.onAwake=function(k){var w=$('wake');if(!w||k==='off')return;
  pill(w,k==='lock'||k==='video'?'ok':k==='none'?'bad':'',k==='lock'||k==='video'?'Screen stays on':k==='tap'?'Tap to keep screen on':'Screen may sleep');
  w.title=k==='none'?'This browser does not let a page keep the screen on. Set a longer screen timeout in the phone’s display settings.':k==='tap'?'The browser waits for a first tap before it keeps the screen on.':'This phone or tablet’s screen stays on while the desk is open.'};
window.addEventListener('pagehide',function(){if(awake.want)awakeOff()});
window.addEventListener('pageshow',function(e){if(e.persisted)wakeSync()});
$('fsBtn').addEventListener('click',toggleFull);
function fsLabel(){$('fsBtn').classList.toggle('hidden',!fsAllowed());setLabel($('fsBtn'),isFull()?'Leave full screen':'Full screen','expand')}
['fullscreenchange','webkitfullscreenchange'].forEach(function(ev){document.addEventListener(ev,fsLabel)});
window.addEventListener('resize',fsLabel);
// Light or dark: the computer's own setting until the person picks one here.
function themeNow(){if(store.theme==='light'||store.theme==='dark')return store.theme;return window.matchMedia&&window.matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'}
function applyTheme(){var t=themeNow();document.documentElement.dataset.theme=t;var b=$('theme');var old=b.querySelector('svg');var n=ic(t==='light'?'moon':'sun');if(old)b.replaceChild(n,old);b.title=t==='light'?'Dark theme':'Light theme'}
$('theme').addEventListener('click',function(){store.theme=themeNow()==='light'?'dark':'light';save();applyTheme()});
if(window.matchMedia)window.matchMedia('(prefers-color-scheme: light)').addEventListener('change',applyTheme);
// On a phone the bottom bar holds four sections (the first allowed of these) and More, which opens all of them.
var PHONE_TABS=['actions','slides','stream','cameras','stage','flow','audio','media','bible','chat'];
function arrangeNav(){
  var ok=PHONE_TABS.filter(function(t){return tabOk(t)}),main=ok.slice(0,4);
  if(main.indexOf(tab)<0&&ok.indexOf(tab)>=0)main[3]=tab;
  Array.prototype.forEach.call(document.querySelectorAll('nav [data-tab]'),function(b){b.classList.toggle('m-off',main.indexOf(b.dataset.tab)<0)});
  ['pres','prod'].forEach(function(g){var box=$('sh'+g);box.textContent='';Array.prototype.forEach.call(document.querySelectorAll('nav [data-tab]'),function(b){if(b.dataset.group!==g||b.classList.contains('hidden'))return;var c=btn(b.dataset.label,false,function(){closeSheet();if(b.dataset.tab==='slides')pickG=null;setTab(b.dataset.tab)},'',b.dataset.icon);if(b.dataset.tab===tab)c.classList.add('cur');box.appendChild(c)})});
}
function closeSheet(){$('sheet').classList.remove('open')}
$('more').addEventListener('click',function(){arrangeNav();$('sheet').classList.add('open')});
$('sheet').addEventListener('click',function(e){if(e.target===this)closeSheet()});
document.addEventListener('keydown',function(e){if(e.key==='Escape')closeSheet()});
$('miniprev').addEventListener('click',prev);$('mininext').addEventListener('click',next);
$('minit').addEventListener('click',function(){setTab('actions')});

// ----- Sections: one shown at a time, remembered on this computer
function tabOk(t){if(t==='flow'||t==='slides'||t==='bible')return can('slides');if(t==='chat')return can('chat');return true}
function setTab(t){
  if(st&&!tabOk(t))t='stream';tab=t;store.tab=t;save();document.body.dataset.tab=t;arrangeNav();
  Array.prototype.forEach.call(document.querySelectorAll('nav [data-tab]'),function(b){var on=b.dataset.tab===t;b.classList.toggle('cur',on);b.setAttribute('aria-current',on?'page':'false')});
  Array.prototype.forEach.call(document.querySelectorAll('main>section'),function(s){s.classList.toggle('hidden',s.dataset.sec!==t)});
  if(t==='chat'){unread=0;drawUnread()}
  if(t==='bible')loadBible();
  if(t==='cameras')wallTick();
  if(t==='media')drawLoops();
  slideSig='';flowSig='';
  render();
}
Array.prototype.forEach.call(document.querySelectorAll('nav [data-tab]'),function(b){b.addEventListener('click',function(){if(b.dataset.tab==='slides')pickG=null;setTab(b.dataset.tab)})});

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

// ----- Live state (the same events as the phone remote, a quarter of a second after a change). Nothing here polls the main
// computer: the slide list and the chat are fetched only when the state says they changed (the library on Refresh and once a minute).
function connect(){
  if(es)es.close();pill($('conn'),'warn','Connecting…');
  es=new EventSource('/api/events?t='+encodeURIComponent(token)+'&d=1');
  es.onopen=function(){online(true)};
  es.onerror=function(){online(false);if(es&&es.readyState===2&&token)setTimeout(retry,3000)};
  // The browser gave up (the main computer answered with an error): ask whether this sign-in still holds. Signed out (the
  // operator turned the desk or the phone remote off, or removed this computer): back to the sign-in. Otherwise try again.
  function retry(){if(!token||(es&&es.readyState!==2))return;api('/api/state').then(function(r){if(!token)return;if(r.status===401){signOut('Signed out: the operator removed this computer, turned the desk off, or changed the codes.');return}if(r.status===200){connect();return}if(r.status===404)$('reconnWhy').textContent='The main computer answers, but the desk or the phone remote is turned off there. This page carries on when it is turned on again.';setTimeout(retry,3000)},function(){setTimeout(retry,3000)})}
  es.addEventListener('auth',function(){signOut('Signed out: the operator removed this computer, turned the desk off, or changed the codes.')});
  es.onmessage=function(e){var s;try{s=JSON.parse(e.data)}catch(x){return}apply(s)};
  // Round 157: after the whole state, only the parts that changed come (a part that is gone comes as null).
  es.addEventListener('patch',function(e){if(!st)return;var p;try{p=JSON.parse(e.data)}catch(x){return}var n={},k;for(k in st)n[k]=st[k];for(k in p)n[k]=p[k];apply(n)});
  if(!$('mon').getAttribute('src'))$('mon').src='/output?t='+encodeURIComponent(token)+'&desk=1';
}
// Round 157: when the network drops, a banner says so after two seconds (a short blip shows nothing). The monitor keeps the
// last picture it drew and is marked as such; the browser reconnects by itself and everything comes back with the next state.
var isOn=true,offT=0;
function online(ok){pill($('conn'),ok?'ok':'bad',ok?'Connected':'Reconnecting…');if(ok===isOn)return;isOn=ok;clearTimeout(offT);
  if(ok){$('reconn').classList.add('hidden');$('reconnWhy').textContent='The monitor keeps the last picture. Buttons work again as soon as it answers.';$('moncap').textContent='Live';document.documentElement.removeAttribute('data-offline')}
  else offT=setTimeout(function(){if(isOn)return;$('reconn').classList.remove('hidden');$('moncap').textContent='Last picture (reconnecting)';document.documentElement.setAttribute('data-offline','')},2000)}
function apply(s){st=s;perms=(s.access&&s.access.permissions)||[];online(true);loadOutline();if(s.chatRev!==chatRev){chatRev=s.chatRev;if(s.chatRev)pollChat()}render()}
function loadLib(){api('/api/desk/library').then(function(r){if(r.status===200){lib=r.body;renderLib();if(found)findMedia()}else if(r.status===401)signOut('Sign in again.')},function(){})}
$('md-refresh').addEventListener('click',loadLib);setInterval(function(){if(token)loadLib()},60000);
function loadOutline(){if(!st||st.outlineRev===outRev||!can('slides'))return;outRev=st.outlineRev;api('/api/outline').then(function(r){if(r.status===200){outRev=r.body.rev;outline=r.body.slides||[];flowSig='';slideSig='';render()}else outRev=-1},function(){outRev=-1})}
// A token kept from last time: try it first.
if(token){api('/api/state').then(function(r){if(r.status===200){show(true);apply(r.body);setTab(tab);connect();loadLib()}else{token='';store.token='';save()}},function(){$('err').textContent='The main computer did not answer.'})}

// ----- Actions and the live rail
// Round 158: move: Next and Previous always go on to the next or previous slide in LeurCast, whatever it shows (a slide-show web
// page, a video, a countdown); the Web page buttons turn a web page's own slides.
function next(){cmd({type:'next',move:true})}function prev(){cmd({type:'previous',move:true})}
// Round 158: Back to the service after a detour, as the operator's own "Back to …" button.
function back(){cmd({type:'back'}).then(function(ok){if(ok)toast('Back to '+(st&&st.back||'the service'),true)})}
$('back').addEventListener('click',back);$('rback').addEventListener('click',back);
// ----- Round 159: the stream's sound from the desk: the sound mixer (as on the operator's Streaming page) and the sound device.
var SND=[['mic','Sound desk / microphone'],['video','Video sound'],['music','Background music'],['camera','Camera microphone']],sndUi={};
SND.forEach(function(x){
  var r=mk('div','sndrow',undefined,$('snd-rows'));mk('span','lb',x[1],r).title=x[1];
  var dn=mk('button','icon',undefined,r);dn.type='button';dn.appendChild(ic('minus'));dn.setAttribute('aria-label',x[1]+' quieter');dn.title='1 dB quieter';
  var v=mk('span','db','0 dB',r);
  var up=mk('button','icon',undefined,r);up.type='button';up.appendChild(ic('plus'));up.setAttribute('aria-label',x[1]+' louder');up.title='1 dB louder';
  var mu=mk('button','mute',undefined,r);mu.type='button';mu.appendChild(ic('sound'));mk('span',undefined,'On',mu);
  function lvl(){var m=st&&st.desk&&st.desk.sound;return m?m.mix[x[0]]:null}
  dn.addEventListener('click',function(){var l=lvl();if(l)cmd({type:'streamMix',source:x[0],db:Math.max(-30,l.db-1)})});
  up.addEventListener('click',function(){var l=lvl();if(l)cmd({type:'streamMix',source:x[0],db:Math.min(12,l.db+1)})});
  mu.addEventListener('click',function(){var l=lvl();if(l)cmd({type:'streamMix',source:x[0],muted:!l.muted})});
  var mt=null;if(x[0]!=='mic'){var mb=mk('div','meter',undefined,r);mt=mk('div','',undefined,mb)} // Round 175 (the microphone has its own below)
  sndUi[x[0]]={dn:dn,up:up,v:v,mu:mu,mt:mt,mb:mb};
});
// Round 175: the stream's own picture, every 2 seconds, only while this section is open and in view.
var strBusy=false,strAt=0;
function strTick(){
  if(tab!=='stream'||document.hidden||!token||!st||strBusy)return;
  strBusy=true;strAt=Date.now();var im=new Image();
  im.onload=function(){strBusy=false;$('strImg').src=im.src;$('strMon').classList.remove('hidden');$('strNote').textContent='A small picture, about every 2 seconds.'};
  im.onerror=function(){strBusy=false;$('strMon').classList.add('hidden');$('strNote').textContent='The picture shows while a stream runs, or OBS or vMix reads the feed.'};
  im.src='/api/desk/stream.jpg?t='+encodeURIComponent(token)+'&n='+strAt;
}
setInterval(function(){if(strBusy&&Date.now()-strAt>8000)strBusy=false;strTick()},2000);
var sndList=null,sndAsked=false,sndNames={};
function micName(id){return sndNames[id]||id}
function sndDevices(fresh){
  $('snd-find').disabled=true;
  return api('/api/desk/sound'+(fresh?'?fresh=1':''),{method:'GET'}).then(function(r){
    $('snd-find').disabled=false;
    if(r.status===401){signOut('Signed out. Sign in again.');return}
    if(r.status!==200){$('snd-devnote').textContent=(r.body&&r.body.error)||'The main computer did not give its sound devices.';return}
    sndList=r.body.devices||[];sndNames=r.body.labels||{};drawDevices();
  },function(){$('snd-find').disabled=false;toast('The main computer did not answer.')});
}
function drawDevices(){
  var m=st&&st.desk&&st.desk.sound,sel=$('snd-dev'),keep=sel.value,cur=m?m.device:'';
  sel.textContent='';opt(sel,'','No device (the stream sends silence)');
  var names=(sndList||[]).slice();if(cur&&names.indexOf(cur)<0)names.unshift(cur);
  names.forEach(function(n){opt(sel,n,micName(n)+(n===cur?' (in use)':''))});
  sel.value=sel.dataset.touched==='1'&&names.concat(['']).indexOf(keep)>=0?keep:cur;
}
$('snd-dev').addEventListener('change',function(){this.dataset.touched='1';renderSound()});
$('snd-find').addEventListener('click',function(){sndDevices(true)});
$('snd-use').addEventListener('click',function(){var v=$('snd-dev').value;cmd({type:'streamMic',device:v}).then(function(ok){if(ok){$('snd-dev').dataset.touched='';toast(v?'The microphone is now '+micName(v)+'.':'No microphone: the stream sends silence.',true)}})});
function renderSound(){
  var m=st&&st.desk&&st.desk.sound,ok=can('stream');$('sndBox').classList.toggle('hidden',!m);if(!m)return;
  SND.forEach(function(x){var u=sndUi[x[0]],l=m.mix[x[0]];if(!l)return;
    var t=(l.db>0?'+':'')+l.db+' dB';if(u.v.textContent!==t)u.v.textContent=t;
    u.dn.disabled=!ok||l.db<=-30;u.up.disabled=!ok||l.db>=12;u.mu.disabled=!ok;
    u.mu.classList.toggle('off',l.muted);setLabel(u.mu,l.muted?'Off':'On',l.muted?'soundOff':'sound');u.mu.title=l.muted?'Put it back in the stream':'Leave it out of the stream';
    if(u.mt){var d=m.levels?m.levels[x[0]]:null,w=d===null||d===undefined||l.muted?0:Math.max(0,Math.min(100,(d+60)*100/60));u.mt.style.width=w+'%';u.mt.style.background=d>-3?'var(--live)':d>-12?'var(--warn)':'var(--ok)';u.mb.title=d===null||d===undefined?'The level shows while the stream runs':l.muted?'Off':d<=-80?'Silent now':'Now '+d+' dB in the stream'}});
  var on=st.stream&&['live','reconnecting','starting'].indexOf(st.stream.state)>=0;
  $('snd-hint').textContent=on?'While live, a change to the sound desk / microphone level restarts the stream’s sound for about a second (the stream stays up). The other levels change at once.':'Changes here are the same as on the main computer’s Streaming page.';
  if(sndList===null&&!sndAsked&&ok&&tab==='stream'){sndAsked=true;sndDevices(false)}
  if(sndList!==null&&$('snd-dev').dataset.touched!=='1')drawDevices();
  var sel=$('snd-dev').value,changed=sel!==m.device;
  $('snd-dev').disabled=!ok||!!m.deviceLock;$('snd-find').disabled=!ok;$('snd-use').disabled=!ok||!!m.deviceLock||!changed;
  $('snd-devnote').textContent=!ok?'Your access does not include the stream.':m.deviceLock?m.deviceLock:sndList!==null&&sndList.length===0?'The main computer gave no list of sound devices (it lists them on Windows). In use: '+(m.device||'none'):'In use: '+(m.device?micName(m.device):'none (silence)')+'. While a stream or recording runs, a change is used at once: the sound pauses for about a second and the picture goes on. If the new one cannot be opened, the old one is used again.';
  renderMic(m,ok);
}
// Round 174: the microphone alone, before its level above: how loud it is, and that nothing at all comes from it.
function renderMic(m,ok){
  var c=m.mic||{level:null,silentSec:0},on=m.device&&c.level!==null,lv=on?Math.max(0,Math.min(100,(c.level+60)*100/60)):0;
  $('mic-level').style.width=lv+'%';$('mic-level').style.background=on&&c.level>-3?'var(--live)':on&&c.level>-12?'var(--warn)':'var(--ok)';
  var t=!on?'–':c.level<=-80?'silent':c.level+' dB';if($('mic-db').textContent!==t)$('mic-db').textContent=t;
  var n=!m.device?'No microphone is chosen.':!on?'The level shows while a stream or a recording runs, or OBS or vMix reads the feed.':m.mix.mic.muted?'It is turned off in the levels above, so it is not heard in the stream.':'';
  if($('mic-note').textContent!==n)$('mic-note').textContent=n;$('mic-note').classList.toggle('hidden',!n);
  var w=c.silentSec>0&&m.device,s=c.silentSec>=120?Math.round(c.silentSec/60)+' minutes':c.silentSec+' seconds';
  $('mic-warn').classList.toggle('hidden',!w);
  var x=w?'No sound has come from '+micName(m.device)+' for '+s+'. It may be muted: check the switch on the microphone and the sound settings of the main computer'+(ok?', or choose another one here.':'.'):'';
  if($('mic-warn').textContent!==x)$('mic-warn').textContent=x;
}
// Round 158: the web page on the audience screen, with the phone remote's web controls (the same /api/web the phone uses).
function webSend(c){return api('/api/web',{method:'POST',body:c}).then(function(r){if(r.status===401){signOut('Signed out. Sign in again.');return}if(r.status!==200||(r.body&&r.body.ok===false))toast((r.body&&(r.body.message||r.body.error))||'That did not reach the page.')},function(){toast('The main computer did not answer.')})}
$('wPrev').addEventListener('click',function(){webSend({type:'key',key:'ArrowLeft'})});$('wNext').addEventListener('click',function(){webSend({type:'key',key:'ArrowRight'})});
$('rwPrev').addEventListener('click',function(){webSend({type:'key',key:'ArrowLeft'})});$('rwNext').addEventListener('click',function(){webSend({type:'key',key:'ArrowRight'})});
$('wPlay').addEventListener('click',function(){webSend({type:'media',action:'play'})});$('wPause').addEventListener('click',function(){webSend({type:'media',action:'pause'})});
$('wMute').addEventListener('click',function(){webSend({type:'mute',muted:!(st&&st.web&&st.web.muted)})});$('wReload').addEventListener('click',function(){webSend({type:'reload'})});
$('prev').addEventListener('click',prev);$('next').addEventListener('click',next);$('rprev').addEventListener('click',prev);$('rnextBtn').addEventListener('click',next);
$('itemPrev').addEventListener('click',function(){cmd({type:'item',op:'previous'})});$('itemNext').addEventListener('click',function(){cmd({type:'item',op:'next'})});
function black(){cmd({type:'black',state:'toggle'})}
function hideText(){if(st&&st.live.textCleared&&st.live.liveSlideId)cmd({type:'goto',slideId:st.live.liveSlideId});else cmd({type:'clear',what:'text'})}
// Blank needs the hold on a phone only when it would blank the screen; showing the output again is one tap.
[$('blackBtn'),$('rblack')].forEach(function(b){holdBtn(b,'blank',function(){cmd({type:'black',state:'on'})},black,function(){if(st&&st.live&&st.live.black)black();else holdSay()})});$('textBtn').addEventListener('click',hideText);$('rtext').addEventListener('click',hideText);
$('clearBtn').addEventListener('click',function(){confirmClick(this,'Click again to clear the screen',function(){cmd({type:'clear',what:'all'})})});
[['zIn','in'],['zOut','out'],['zReset','reset'],['zL','left'],['zR','right'],['zU','up'],['zD','down']].forEach(function(z){$(z[0]).addEventListener('click',function(){cmd({type:'zoom',step:z[1]})})});
$('sermonPrev').addEventListener('click',function(){cmd({type:'sermon',op:'previous'})});$('sermonNext').addEventListener('click',function(){cmd({type:'sermon',op:'next'})});
function quick(target,full,ready){var t=ready||$('qtext').value.trim();if(!t)return toast('Type the announcement first.');var secs=(st&&st.quick&&st.quick.seconds)||20;
  api('/api/quick',{method:'POST',body:{text:t,target:target,seconds:secs,position:'lower',full:!!full,look:$('qLook').value}}).then(function(r){if(r.status!==200){toast(r.body.error||'Could not show it.');return}if(!ready)$('qtext').value='';toast(full?'On the audience screen until the next slide.':'Shown for '+secs+' seconds.',true)},function(){toast('The main computer did not answer.')})}
$('qAud').addEventListener('click',function(){quick('audience')});$('qStage').addEventListener('click',function(){quick('stage')});$('qFull').addEventListener('click',function(){quick('audience',true)});
$('qTake').addEventListener('click',function(){cmd({type:'quickClear'})});

// ----- Flow and Slides (the slide list comes from the main computer only when it changes)
function groups(){var out=[],at={};outline.forEach(function(sl,i){var g=sl.group||'Slides';if(!(g in at)||out[at[g]].last!==i-1){at[g]=out.length;out.push({name:g,first:sl.id,ids:[],last:i,long:0})}var o=out[at[g]];o.ids.push(sl.id);o.last=i;if(sl.tooLong)o.long++});return out}
function liveGroup(gs,active){for(var i=0;i<gs.length;i++)if(gs[i].ids.indexOf(active)>=0)return i;return -1}
function itemOf(gs,first){for(var i=0;i<gs.length;i++)if(gs[i].first===first)return i;return -1}
function openItem(g){if(g.ids.length<2){cmd({type:'goto',slideId:g.first}).then(function(ok){if(ok)toast('On screen: '+g.name,true)});return}pickG=g.first;setTab('slides')}
function drawFlow(gs,gi){
  var sig=outRev+'|'+gi+'|'+pickG;if(sig===flowSig)return;flowSig=sig;
  var box=$('flowlist');box.textContent='';$('flowcount').lastChild.textContent=gs.length?gs.length+(gs.length===1?' item':' items'):'';
  if(!gs.length){empty(box,'Nothing to show yet. Open a service in LeurCast and put a slide on screen.');return}
  gs.forEach(function(g,i){
    var b=mk('button',i===gi?'cur':g.first===pickG?'pick':'',undefined,box);b.type='button';
    mk('span','n',String(i+1),b);var f=mk('span','f',undefined,b);mk('b',undefined,g.name,f);mk('span',undefined,g.ids.length+(g.ids.length===1?' slide · click to show':' slides'),f);
    if(g.long)mk('span','longs',g.long===1?'1 too long':g.long+' too long',b).title='Slides whose words run off the audience screen';
    if(i===gi)mk('span','tag','LIVE',b);b.appendChild(ic(g.ids.length<2?'play':'right'));
    b.addEventListener('click',function(){openItem(g)});
  });
}
function drawSlides(gs,gi,active){
  var pi=pickG?itemOf(gs,pickG):-1;if(pickG&&pi<0)pickG=null;
  var at=pi>=0?pi:(gi>=0?gi:0),g=gs[at];
  var sig=outRev+'|'+active+'|'+(g?g.first:'')+'|'+toStream;if(sig===slideSig)return;slideSig=sig;
  var box=$('slides');box.textContent='';var ids=g?g.ids:[];
  $('slidecount').textContent=ids.length?(ids.length+(ids.length===1?' slide':' slides')):'';$('slidegroup').textContent=g?g.name:'';
  $('gprev').disabled=at<=0;$('gnext').disabled=at>=gs.length-1;
  $('gprev').onclick=function(){if(at>0){pickG=gs[at-1].first;slideSig='';render()}};
  $('gnext').onclick=function(){if(at<gs.length-1){pickG=gs[at+1].first;slideSig='';render()}};
  if(!ids.length){empty(box,'No slides yet. Open a service or a song in LeurCast.');return}
  var byId={};outline.forEach(function(sl){byId[sl.id]=sl});var activeEl=null;
  ids.forEach(function(id,i){
    var sl=byId[id]||{};var b=mk('button','sl'+(id===active?' cur':''),undefined,box);b.type='button';b.setAttribute('aria-label','Slide '+(i+1)+(sl.label?' '+sl.label:'')+(id===active?' (live)':'')+(sl.tooLong?' (text too long)':''));
    var th=mk('div','th',undefined,b);
    // Round 158: drawn like the screen (backgrounds, pictures, motion loops, designed objects, countdowns), with the phone remote's code.
    var look=sl.look;
    if(look&&look.poster){var im=mk('img',undefined,undefined,th);im.alt='';im.loading='lazy';im.src='/media/'+look.poster+'?t='+encodeURIComponent(token)+'&thumb=1';mk('div','play',undefined,th).appendChild(ic('play'))}
    else if(look){var tc=mk('div','tc',undefined,th);if(thumbW)tc.style.transform='scale('+(thumbW/THUMB_W)+')';try{tc.appendChild(drawThumb(look))}catch(x){tc.remove();mk('div','tx',sl.text||'',th)}}
    else mk('div','tx',sl.text||'',th);
    // Round 225: the same mark as on the operator's card.
    if(sl.tooLong){var lg=mk('span','long','Text too long',th);lg.title='The words run off the audience screen. Tell the operator before you show it.'}
    // Round 159: a countdown item's live card shows the countdown as it runs (the Countdown screen's timer).
    if(sl.countdown&&id===active){var cl=mk('div','cdl',cdText(),th);cl.id='cdLive'}
    var m=mk('div','meta',undefined,b);mk('b',undefined,String(i+1),m);mk('span','lb',sl.label||'Slide',m);if(id===active)mk('span','tag','LIVE',m);
    if(toStream&&sl.noStream){b.classList.add('nost');mk('span','nostag','Not for stream only',m)}
    b.addEventListener('click',function(){if(toStream&&sl.noStream)toast(sl.noStream);else if(toStream)cmd({type:'streamSend',slideId:id}).then(function(ok){if(ok)toast('Sent to the stream: slide '+(i+1),true)});else cmd({type:'goto',slideId:id})});
    if(id===active)activeEl=b;
  });
  requestAnimationFrame(fitThumbs);
  if(active!==lastActive)webNow=null;webCard();
  if(activeEl&&active!==lastActive)activeEl.scrollIntoView({block:'nearest'});
  // Round 160: a web page that just went live: draw its card again once the main computer has its picture (it keeps it then).
  var al=active&&byId[active]&&byId[active].look;
  if(active!==lastActive&&al&&(al.elements||[]).some(function(e){return e.kind==='web'})){clearTimeout(webT);var was=active;webT=setTimeout(function(){if(lastActive===was){slideSig='';render()}},3500)}
  lastActive=active;
}
function cdText(){var t=(st&&st.timers||[]).filter(function(x){return x.id==='cd:main'})[0];return t&&t.text?(t.running?'':'Paused · ')+t.text:''}
function tickCountdown(){var c=$('cdLive');if(!c)return;var t=cdText();if(c.textContent!==t)c.textContent=t;c.classList.toggle('hidden',!t)}
// Round 208: the live web page's card shows the page as it is on the audience screen now (the monitor gets the picture and hands it on).
var webNow=null;
window.lcWebPic=function(u,src){webNow={u:u,src:src};webCard()};
function webCard(){
  if(!webNow)return;var l=document.querySelectorAll('#slides .sl.cur [data-web]');
  for(var i=0;i<l.length;i++)if(l[i].getAttribute('data-web')===webNow.u){var im=l[i].querySelector('.lw');if(!im){im=mk('img','lw',undefined,l[i]);im.alt=''}im.src=webNow.src;return}
}
var thumbW=0,webT=0;
function fitThumbs(){
  var first=document.querySelector('#slides .th');if(!first)return;var w=first.clientWidth;if(!w)return;thumbW=w;
  var sc='scale('+(w/THUMB_W)+')',all=document.querySelectorAll('#slides .tc');for(var i=0;i<all.length;i++)all[i].style.transform=sc;
}
window.addEventListener('resize',function(){if(tab==='slides')requestAnimationFrame(fitThumbs)});
function setSendTo(on){toStream=on;$('toScreen').classList.toggle('on',!on);$('toStream').classList.toggle('on',on);slideSig='';render()}
$('toScreen').addEventListener('click',function(){setSendTo(false)});$('toStream').addEventListener('click',function(){setSendTo(true)});

// ----- Bible: find a passage, read it here, and put it on the audience screen
function opt(sel,value,label){var o=mk('option',undefined,label,sel);o.value=value;return o}
function ver(){return $('bver').value}
function loadBible(){
  if(bibleLoaded||!token)return;bibleLoaded=true;
  api('/api/bible').then(function(r){var j=r.body||{};var v=$('bver');v.textContent='';
    if(!j.versions||!j.versions.length){$('bres').textContent='';empty($('bres'),'No Bible in LeurCast yet. Add a translation in LeurCast → Scripture.');return}
    j.versions.forEach(function(x){opt(v,x.abbr,x.abbr+' — '+x.name)});
    if(store.bible&&j.versions.some(function(x){return x.abbr===store.bible}))v.value=store.bible;loadBooks();
  },function(){bibleLoaded=false});
}
function loadBooks(){api('/api/bible/books?v='+encodeURIComponent(ver())).then(function(r){var b=$('bbook');b.textContent='';opt(b,'','Book');((r.body&&r.body.books)||[]).forEach(function(x){opt(b,String(x.n),x.name)});$('bch').textContent='';opt($('bch'),'','Chapter');$('bvs').textContent='';opt($('bvs'),'','Verse')},function(){})}
function loadChapters(){var n=$('bbook').value;$('bch').textContent='';opt($('bch'),'','Chapter');$('bvs').textContent='';opt($('bvs'),'','Verse');if(!n)return;
  api('/api/bible/chapters?v='+encodeURIComponent(ver())+'&b='+n).then(function(r){bchap=(r.body&&r.body.chapters)||[];bchap.forEach(function(c){opt($('bch'),String(c.chapter),String(c.chapter))})},function(){})}
function loadVerses(){var c=Number($('bch').value),vs=$('bvs');vs.textContent='';opt(vs,'','All verses');var ch=bchap.filter(function(x){return x.chapter===c})[0];if(ch)for(var i=1;i<=ch.verses;i++)opt(vs,String(i),String(i));pickRef()}
function pickRef(){var b=$('bbook'),c=$('bch').value,v=$('bvs').value;if(!b.value)return;var nm=b.options[b.selectedIndex].textContent;bref=nm+(c?' '+c+(v?':'+v:''):'');$('bq').value=bref}
// A reference split into book, chapter and verses ("1 John 3:16-18" → 1 John, 3, 16, 18). Null when it is not one.
function parseRef(r){r=(r||'').trim();var i=r.lastIndexOf(' ');if(i<1)return null;var book=r.slice(0,i).trim(),p=r.slice(i+1).split(':'),ch=Number(p[0]);if(!ch||ch%1)return null;var from=0,to=0;if(p.length>1){var q=p[1].split('-');from=Number(q[0]);to=q.length>1?Number(q[1]):from;if(!from||!to)return null}return{book:book,ch:ch,from:from,to:Math.max(from,to)}}
function refOf(p){return bShown.book+' '+bShown.ch+':'+p.from+(p.to>p.from?'-'+p.to:'')}
function isLiveVerse(n){if(!bLive||!bShown||bLive.v!==bShown.v||bLive.book!==bShown.book||bLive.ch!==bShown.ch)return false;return !bLive.from||(n>=bLive.from&&n<=bLive.to)}
function preview(){
  var q=$('bq').value.trim();if(!q)return toast('Type a reference like John 3:16, or pick a book and chapter.');
  var r=parseRef(q),ask=r?r.book+' '+r.ch:q;
  api('/api/bible/passage?v='+encodeURIComponent(ver())+'&ref='+encodeURIComponent(ask)).then(function(x){var j=x.body||{};
    if(!j.ok)return searchWords(q,j.error);
    var got=parseRef(j.reference)||{book:ask,ch:0,from:0,to:0};
    bShown={book:got.book,ch:got.ch,verses:j.verses||[],v:ver()};bPick=r&&r.from?{from:r.from,to:r.to}:null;
    bref=bPick?refOf(bPick):(got.book+' '+got.ch);$('bq').value=bref;drawPassage(true);
  },function(){toast('The main computer did not answer.')});
}
var vTap={n:0,t:0,pre:null};
function drawPassage(scroll){
  var r=$('bres');r.textContent='';if(!bShown)return;mk('div','lab',bShown.book+' '+bShown.ch+' · '+bShown.v,r);var first=null;
  bShown.verses.forEach(function(x){
    var picked=bPick&&x.verse>=bPick.from&&x.verse<=bPick.to,live=isLiveVerse(x.verse);
    var b=mk('button','verse'+(picked?' pick':'')+(live?' live':''),undefined,r);b.type='button';
    mk('sup',undefined,String(x.verse),b);mk('span',undefined,x.text,b);if(picked)mk('span','tag pv','PREVIEW',b);if(live)mk('span','tag','LIVE',b);
    b.addEventListener('click',function(){
      // Round 158: a second click on the same verse soon after (a double-click or double-tap) sends it to the output at once:
      // the verses that were picked when it is one of them, else that verse alone.
      var now=Date.now();
      if(vTap.n===x.verse&&now-vTap.t<450){var pre=vTap.pre;vTap={n:0,t:0,pre:null};bPick=pre&&x.verse>=pre.from&&x.verse<=pre.to?pre:{from:x.verse,to:x.verse};bref=refOf(bPick);$('bq').value=bref;drawPassage(false);sendBible();return}
      vTap={n:x.verse,t:now,pre:bPick?{from:bPick.from,to:bPick.to}:null};
      if(bPick&&(x.verse===bPick.to+1||x.verse===bPick.from-1))bPick={from:Math.min(bPick.from,x.verse),to:Math.max(bPick.to,x.verse)};else bPick={from:x.verse,to:x.verse};bref=refOf(bPick);$('bq').value=bref;drawPassage(false)});
    if(!first&&(picked||live))first=b;
  });
  if(scroll&&first)first.scrollIntoView({block:'nearest'});
}
function searchWords(q,why){
  api('/api/bible/search?v='+encodeURIComponent(ver())+'&q='+encodeURIComponent(q)).then(function(x){var j=x.body||{};var r=$('bres');r.textContent='';bShown=null;
    if(!j.hits||!j.hits.length){empty(r,why||'Nothing found.');return}
    mk('div','lab',j.hits.length+' verses found',r);
    j.hits.forEach(function(h){var b=mk('button','verse',undefined,r);b.type='button';mk('b',undefined,h.reference,b);mk('span',undefined,h.text,b);
      b.addEventListener('click',function(){var now=Date.now();if(vTap.n===h.reference&&now-vTap.t<450){vTap={n:0,t:0,pre:null};$('bq').value=h.reference;sendBible();return}vTap={n:h.reference,t:now,pre:null};$('bq').value=h.reference;preview()})});
  },function(){});
}
function sendBible(){
  var q=$('bq').value.trim()||bref;if(!q)return toast('Pick a passage first.');
  cmd({type:'scripture',version:ver(),reference:q}).then(function(ok){if(!ok)return;toast('Sent to the output: '+q,true);
    var r=parseRef(q);bLive=r?{v:ver(),book:r.book,ch:r.ch,from:r.from,to:r.to}:{v:ver(),book:'',ch:0,from:0,to:0};
    var n=$('bnow');n.classList.remove('hidden');n.textContent='On the output: '+q+' · '+ver();if(bShown)drawPassage(false)});
}
$('bver').addEventListener('change',function(){store.bible=ver();save();loadBooks();$('bres').textContent=''});
$('bbook').addEventListener('change',function(){loadChapters();pickRef()});$('bch').addEventListener('change',loadVerses);$('bvs').addEventListener('change',pickRef);
$('bgo').addEventListener('click',preview);$('bq').addEventListener('keydown',function(e){if(e.key==='Enter')preview()});$('bprev').addEventListener('click',preview);$('bsend').addEventListener('click',sendBible);

// ----- Chat with the operator (fetched when the state's chat position changes, not every few seconds)
function drawUnread(){var d=$('chatdot');d.classList.toggle('hidden',unread===0);d.textContent=String(unread)}
function addChat(m){var log=$('chatlog'),ph=log.querySelector('.empty');if(ph)ph.remove();var d=mk('div','bub'+(m.from==='operator'?'':' me'),undefined,log);mk('b',undefined,m.from==='operator'?(m.name||'Operator'):(m.name||'You'),d);mk('span',undefined,m.text,d);log.scrollTop=log.scrollHeight}
function chatEmpty(){var log=$('chatlog');log.textContent='';empty(log,'Message the operator: ask for a song or a slide, or say when to move on.')}
function pollChat(){
  if(!can('chat'))return;
  api('/api/chat?since='+chatId).then(function(r){var j=r.body||{};if(r.status!==200)return;
    if(chatEpoch!==null&&(j.epoch!==chatEpoch||j.lastId<chatId)){chatId=0;chatEmpty();chatEpoch=j.epoch;return pollChat()}
    chatEpoch=j.epoch;
    (j.messages||[]).forEach(function(m){addChat(m);chatId=Math.max(chatId,m.id);if(!chatFirst&&m.from==='operator'&&tab!=='chat'){unread++;drawUnread();toast('Operator: '+m.text,true)}});
    chatFirst=false;
  },function(){});
}
function sendChat(text){
  var t=(typeof text==='string'?text:$('ctext').value).trim();if(!t)return;var nm=$('cname').value.trim();store.chatName=nm;save();
  api('/api/chat',{method:'POST',body:{name:nm,text:t}}).then(function(r){if(r.status!==200){toast(r.body.error||'Could not send it.');return}if(typeof text!=='string')$('ctext').value='';pollChat()},function(){toast('The main computer did not answer.')});
}
$('csend').addEventListener('click',function(){sendChat()});$('ctext').addEventListener('keydown',function(e){if(e.key==='Enter')sendChat()});
$('cname').value=store.chatName||'';chatEmpty();
[['Repeat the chorus','reset'],['Go to the next song','skipFwd'],['Hold this slide','pause'],['Back one slide','left'],['Sound check, please','sound'],['The stream is live','stream']].forEach(function(c){$('chips').appendChild(btn(c[0],false,function(){sendChat(c[0])},'',c[1]))});

// ----- Streaming
function streamLive(){return !!(st&&['live','starting','reconnecting'].indexOf(st.stream.state)>=0)}
holdBtn($('streamBtn'),'stream',function(){cmd({type:'stream',op:streamLive()?'stop':'start'});render()},function(){var b=$('streamBtn'),live=streamLive();confirmClick(b,live?'Click again to STOP the stream':'Click again to go live',function(){cmd({type:'stream',op:live?'stop':'start'})})},holdSay);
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
// Round 198: the cameras' live pictures: tap the one you want. One question at a time, answered when there is a newer picture; none at all
// while another section is open, the page is hidden, or the pictures are turned off here or on the main computer.
var wall={},wallBusy=false,wallAt=0,wallStop=null,wallSeen={},wallShown='';
function wallMay(){var d=st&&st.desk;return !!(d&&d.cameras.pictures&&can('camera')&&st.camera.configured)}
function wallOn(){return wallMay()&&store.camPics!==false}
function wallTick(){
  if(wallBusy||!token||tab!=='cameras'||document.hidden||!wallOn())return;
  wallBusy=true;wallAt=Date.now();wallStop=window.AbortController?new AbortController():null;
  var n=Object.keys(wallSeen).map(function(k){return k+'.'+wallSeen[k]}).join(',');
  fetch('/api/desk/cameras?n='+n,{headers:{Authorization:'Bearer '+token},cache:'no-store',signal:wallStop?wallStop.signal:undefined}).then(function(r){
    if(r.status!==200)throw 0;return r.json();
  }).then(function(j){wallBusy=false;wallDraw(j.cams||[]);setTimeout(wallTick,0)}).catch(function(){wallBusy=false;setTimeout(wallTick,2000)});
}
setInterval(function(){if(wallBusy&&Date.now()-wallAt>10000&&wallStop)wallStop.abort();wallTick()},2000);
document.addEventListener('visibilitychange',wallTick);
$('cam-pics').addEventListener('click',function(){store.camPics=store.camPics===false;save();render();wallTick()});
function wallPick(id,full){
  if(!st||!can('camera'))return;var c=st.camera;
  var p=c.active===id||id==='main'?Promise.resolve(true):cmd({type:'cameraSource',id:id});
  if(full)p.then(function(ok){if(ok)cmd({type:'camera',target:'stream',layout:'full'})});
}
function wallDraw(cams){
  var box=$('cam-wall'),ids=cams.map(function(c){return c.id}).join(',');
  if(ids!==wallShown){wallShown=ids;box.textContent='';wall={};wallSeen={};box.classList.toggle('one',cams.length===1);
    cams.forEach(function(c){
      var card=mk('div','cw',undefined,box),b=mk('button','pic',undefined,card);b.type='button';b.dataset.cam=c.id;
      var im=mk('img','hidden',undefined,b);im.alt='';var say=mk('span','say','',b),tags=mk('span','tags',undefined,b),bar=mk('div','bar',undefined,card),nm=mk('b','','',bar);
      var full=btn('Full on stream',false,function(){wallPick(c.id,true)},'','stream');full.title='Put this camera on the whole stream picture';bar.appendChild(full);
      b.addEventListener('click',function(){wallPick(c.id,false)});
      wall[c.id]={card:card,b:b,im:im,say:say,tags:tags,nm:nm,full:full};
    })}
  cams.forEach(function(c){
    var w=wall[c.id];if(!w)return;
    if(c.jpg){w.im.src='data:image/jpeg;base64,'+c.jpg;w.im.classList.remove('hidden');wallSeen[c.id]=c.n}
    w.im.classList.toggle('mir',!!c.mirror);w.b.classList.toggle('old',c.state!=='live');
    w.say.textContent=c.state==='live'?'':c.note;w.nm.textContent=c.name;w.nm.title=c.name;w.name=c.name;
  });
  wallMark();
}
// Which camera is on the stream and on the audience screen (from the state every desk gets).
function wallMark(){
  var on=wallOn(),d=st&&st.desk;$('cam-wall').classList.toggle('hidden',!on||!wallShown);$('cam-pics').classList.toggle('hidden',!wallMay());
  setLabel($('cam-pics'),on?'Hide pictures':'Show pictures');$('cam-sources').classList.toggle('hidden',on&&!!wallShown);
  if(!st)return;var c=st.camera,h=$('cam-hint');h.classList.toggle('hidden',!on||!wallShown);
  h.textContent=c.stream==='off'?'Tap a picture to choose that camera. The stream shows no camera now: press Full on stream, or a layout below.':'Tap a picture to put that camera on the stream.';
  Object.keys(wall).forEach(function(id){
    var w=wall[id],act=id==='main'||c.active===id,air=c.stream!=='off'&&(act||(c.stream==='equal'&&d&&d.cameras.streamSecond===id)),scr=c.screen!=='off'&&act;
    w.card.classList.toggle('on',act);w.card.classList.toggle('air',air);w.b.setAttribute('aria-pressed',act?'true':'false');
    w.b.setAttribute('aria-label',(w.name||'Camera')+(air?', on the stream':act?', chosen':''));w.full.disabled=!can('camera')||(act&&c.stream==='full');w.b.disabled=!can('camera')||id==='main';
    fill(w.tags,[air,scr,act],function(el){if(air)mk('span','tag','STREAM',el);if(scr)mk('span','tag pr','SCREEN',el);if(act&&!air&&!scr)mk('span','tag pv','CHOSEN',el)});
  });
}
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
['md-clear','lp-clear'].forEach(function(id){$(id).addEventListener('click',function(){cmd({type:'quickClear'})})});

// Round 189: photos and videos beyond the newest are looked up by name.
var found=null,findT=null,findSeq=0;
function findMedia(){
  var q=$('md-q').value.trim(),n=++findSeq;
  if(!q){found=null;renderLib();return}
  api('/api/photos?q='+encodeURIComponent(q)).then(function(r){if(n!==findSeq||r.status!==200)return;found={photos:r.body.photos,total:r.body.total};renderLib()},function(){})
}
$('md-q').addEventListener('input',function(){clearTimeout(findT);findT=setTimeout(findMedia,250)});
function renderLib(){
  var q=($('au-q').value||'').toLowerCase();
  fill($('au-playlists'),[lib.playlists,can('audio')],function(el){
    if(!lib.playlists.length){empty(el,'No playlists in the music widget yet.');return}
    lib.playlists.forEach(function(p){var r=document.createElement('div');var s=document.createElement('span');s.textContent=p.name+' ('+p.tracks+')';s.title=s.textContent;r.appendChild(s);r.appendChild(btn('Play',false,function(){au({type:'playPlaylist',playlistId:p.id})},'primary','play'));el.appendChild(r)})
  });
  var hits=lib.music.filter(function(m){return!q||m.title.toLowerCase().indexOf(q)>=0}),music=hits.slice(0,200);
  $('au-n').textContent=hits.length>music.length?'The first '+music.length+' of '+hits.length+' are shown. Type part of a name to find the others.':'';
  fill($('au-music'),[music,q],function(el){
    if(!music.length){empty(el,q?'Nothing matches.':'No music in the media library.');return}
    music.forEach(function(m){var r=document.createElement('div');var s=document.createElement('span');s.textContent=m.title;s.title=m.title;r.appendChild(s);r.appendChild(btn('Play',false,function(){au({type:'playTrack',assetId:m.id})},'','play'));r.appendChild(btn('Add to queue',false,function(){au({type:'enqueue',assetIds:[m.id]}).then(function(ok){if(ok)toast('Added to the queue.',true)})},'','plus'));el.appendChild(r)})
  });
  var pics=found?found.photos:lib.photos,all=found?found.total:lib.photosTotal||0;
  $('md-n').textContent=all>pics.length?'The newest '+pics.length+' of '+all+' are shown. Type part of a name to find the others.':'';
  fill($('md-list'),[pics,!!found],function(el){
    if(!pics.length){empty(el,found?'Nothing has that name.':'No photos or videos in the media library.');return}
    pics.forEach(function(p){var r=document.createElement('div');r.appendChild(ic(p.kind==='video'?'film':'image'));var s=document.createElement('span');s.textContent=p.name;s.title=p.name;r.appendChild(s);
      r.appendChild(btn('Show on screen',false,function(){api('/api/quick',{method:'POST',body:{full:true,photo:p.id}}).then(function(x){if(x.status!==200)toast(x.body.error||'Could not show it.');else toast('On the audience screen.',true)})},'','screen'));el.appendChild(r)})
  });
  drawLoops();
}

// Round 228: the loops, drawn like the screen but standing still. Built when the page is open, so the other pages cost nothing.
function drawLoops(){
  if(tab!=='media')return;
  var q=$('lp-q').value.trim().toLowerCase(),ok=can('announce'),all=lib.loops||[],hits=all.filter(function(l){return!q||(l.name+' '+l.group).toLowerCase().indexOf(q)>=0});
  $('lp-box').classList.toggle('hidden',!ok);if(!ok)return;
  fill($('lp-list'),[hits,!!all.length],function(el){
    if(!hits.length){empty(el,all.length?'No loop has that name.':'No motion loops here. The plan of the main computer has none, and none were imported.');return}
    hits.forEach(function(l){
      var b=mk('button','lp',undefined,el),th=mk('div','th',undefined,b);b.type='button';b.title='Show “'+l.name+'” on the audience screen';b.setAttribute('aria-label',b.title);
      if(l.asset){var im=mk('img','im',undefined,th);im.alt='';im.loading='lazy';im.onerror=function(){im.remove()};im.src='/media/'+l.asset+'?t='+encodeURIComponent(token)+'&thumb=1'}
      else{var tc=mk('div','tc',undefined,th);try{tc.appendChild(drawThumb({background:'#000000',media:{kind:'motion',motion:l.id,design:l.design||null,dim:0,fit:'cover'}}))}catch(x){tc.remove()}}
      mk('span','nm',l.name,b);mk('span','gr',l.group,b);
      b.addEventListener('click',function(){api('/api/quick',{method:'POST',body:{full:true,loop:l.id}}).then(function(x){if(x.status!==200)toast(x.body.error||'Could not show it.');else toast('On the audience screen: '+l.name,true)})});
    });
  });
  fitLoops();
}
function fitLoops(){var th=document.querySelector('#lp-list .th');if(!th||!th.clientWidth)return;var sc='scale('+(th.clientWidth/THUMB_W)+')',a=document.querySelectorAll('#lp-list .tc');for(var i=0;i<a.length;i++)if(a[i].style.transform!==sc)a[i].style.transform=sc}
$('lp-q').addEventListener('input',drawLoops);window.addEventListener('resize',fitLoops);
function list(id,key,items,make,none){fill($(id),key,function(box){if(!items.length){empty(box,none);return}items.forEach(function(i){make(i,box)})})}
function render(){
  if(!st)return;
  var a=st.access||{permissions:[]};perms=a.permissions||[];var d=st.desk,L=st.live;
  $('who').textContent=(a.name||a.role||'')+(d&&d.device?' · '+d.device.name:'');
  var permKey=perms.join(',');Array.prototype.forEach.call(document.querySelectorAll('nav [data-tab]'),function(b){b.classList.toggle('hidden',!tabOk(b.dataset.tab))});
  if(permKey!==lastPerms){lastPerms=permKey;arrangeNav()}
  if(!tabOk(tab))return setTab('stream');
  Array.prototype.forEach.call(document.querySelectorAll('[data-need]'),function(el){el.classList.toggle('hidden',!can(el.dataset.need))});
  $('cname').classList.toggle('hidden',!!a.name);
  // Header
  var s=st.stream,live=s.state==='live',rec=st.record,vidNow=!L.hasLive&&st.video?st.video:null;
  pill($('livepill'),L.black?'warn':L.hasLive?'live':'',L.black?'Blank':L.hasLive?'Live'+(L.position?' '+L.position:''):(vidNow&&vidNow.playing?'Video':'Nothing live'));
  pill($('onair'),live?'live':s.state==='reconnecting'||s.state==='starting'?'warn':s.state==='error'?'bad':'',live?'LIVE'+(d&&d.stream.uptimeSec?' '+clock(d.stream.uptimeSec*1000):''):s.state==='reconnecting'?'Reconnecting':s.state==='starting'?'Starting…':s.state==='error'?'Stream error':'Off air');
  pill($('recpill'),rec.state==='recording'?'live':'',rec.state==='recording'?'REC'+(d&&d.record.uptimeSec?' '+clock(d.record.uptimeSec*1000):''):rec.state==='starting'?'Starting…':'Not recording');
  if(d&&d.system){pill($('load'),d.system.cpu>=85?'bad':d.system.cpu>=65?'warn':'ok','Main PC '+Math.round(d.system.cpu)+'% CPU');$('st-cpu').textContent=Math.round(d.system.cpu)+'%';$('st-cpu').className=d.system.cpu>=85?'bad':d.system.cpu>=65?'busy':'good';$('st-mem').textContent=Math.round(d.system.memUsedPct)+'%';$('st-mem').className=d.system.memUsedPct>=90?'bad':d.system.memUsedPct>=80?'busy':'good'}
  // The live rail: what the audience sees, what comes next, and the buttons used most
  var sOk=can('slides'),scrOk=can('screen');
  pill($('railpill'),L.black?'warn':L.hasLive?'live':'',L.black?'Blank':L.textCleared?'Lyrics hidden':L.frozen?'Frozen':L.hasLive?'Live':vidNow?'Video':'Nothing live');
  $('rtitle').textContent=L.hasLive?(L.title+(L.section?' · '+L.section:'')+(L.position?'  ('+L.position+')':'')):vidNow?'Video: '+vidNow.title:'Nothing live';
  $('rnow').textContent=L.black?'(blank output)':L.textCleared?'(lyrics hidden)':(L.current||'');
  $('rnext').textContent=L.next||(L.nextItem?'Next item: '+L.nextItem:'—');
  $('moncap').textContent=L.black?'Blank':'Live';
  $('minititle').textContent=L.black?'Blank':L.hasLive?((L.title||'')+(L.position?' · '+L.position:'')):vidNow?'Video':'Nothing live';
  $('mininow').textContent=L.black?'The output is blank':L.textCleared?'Lyrics hidden':((L.current||'').split(String.fromCharCode(10))[0]||(vidNow?vidNow.title:''));
  $('miniprev').disabled=!sOk;$('mininext').disabled=!sOk;
  ['rprev','rnextBtn','prev','next','itemPrev','itemNext','zIn','zOut','zReset','zL','zR','zU','zD','sermonPrev','sermonNext'].forEach(function(id){$(id).disabled=!sOk});
  ['rblack','blackBtn','rtext','textBtn','clearBtn'].forEach(function(id){$(id).disabled=!scrOk});
  [$('rblack'),$('blackBtn')].forEach(function(b){b.classList.toggle('danger',L.black);setLabel(b,L.black?(b.id==='rblack'?'Show':'Show output'):(b.id==='rblack'?'Blank':'Blank output'),L.black?'screen':'blank')});
  [$('rtext'),$('textBtn')].forEach(function(b){b.classList.toggle('on',L.textCleared);setLabel(b,L.textCleared?'Show lyrics':'Hide lyrics',L.textCleared?'showText':'hideText')});
  // Round 158: Back to … (only while the operator's own button shows), and the web page's own controls while one is live.
  var bk=sOk&&st.back?st.back:'';['back','rback'].forEach(function(id){$(id).classList.toggle('hidden',!bk)});
  if(bk){$('backL').textContent='Back to '+bk;$('rbackL').textContent='Back to '+bk;$('back').title=$('rback').title='Put the service back on screen where it was, and carry on from there'}
  var wb=sOk&&st.web?st.web:null;$('webBox').classList.toggle('hidden',!wb);$('rweb').classList.toggle('hidden',!wb);
  if(wb){$('webName').textContent='Web page on the screen: '+wb.label;$('wMute').classList.toggle('on',!!wb.muted);$('wMute').title=wb.muted?'Turn the page sound on':'Turn the page sound off'}
  // Actions
  if(tab==='actions'){
    $('act-lock').classList.toggle('hidden',sOk);$('out-lock').classList.toggle('hidden',scrOk);
    var gs=groups(),gi=liveGroup(gs,L.liveSlideId);
    $('itemPrevL').textContent=gi>0?'Back to '+gs[gi-1].name:'Previous item';$('itemNextL').textContent=gi>=0&&gi<gs.length-1?'Next: '+gs[gi+1].name:(L.nextItem?'Next: '+L.nextItem:'Next item');
    var zm=st.zoom||{scale:1,x:50,y:50},zoomed=zm.scale>1;pill($('zLabel'),zoomed?'warn':'',Math.round(zm.scale*100)+'%');
    $('zPad').classList.toggle('hidden',!zoomed);if(sOk){$('zOut').disabled=!zoomed;$('zIn').disabled=zm.scale>=2||!L.hasLive;$('zReset').disabled=!zoomed}
    $('sermonBox').classList.toggle('hidden',!st.sermon.on);if(st.sermon.on){$('sermonPage').lastChild.textContent=st.sermon.page;$('sermonText').textContent=st.sermon.text}
    list('macros',[st.macros],st.macros,function(m,p){var b=btn(m.name,false,function(){cmd({type:'macro',id:m.id})},'','actions');b.style.borderLeft='5px solid '+m.color;p.appendChild(b)},'No macros.');
    list('timers',[st.timers],st.timers,function(t,p){p.appendChild(btn((t.running?'Pause ':'Start ')+t.name+(t.text?' · '+t.text:''),t.running,function(){cmd({type:'timer',op:t.running?'pause':'start',id:t.id})},'',t.running?'pause':'play'))},'No timers.');
    list('messages',[st.messages],st.messages,function(m,p){p.appendChild(btn(m.name,m.showing,function(){cmd({type:'message',op:m.showing?'hide':'show',id:m.id})},'','message'))},'No messages.');
    list('props',[st.props],st.props,function(m,p){p.appendChild(btn(m.name,m.showing,function(){cmd({type:'prop',op:'toggle',id:m.id})},'','layers'))},'No props.');
    var rd=(st.quick&&st.quick.ready)||[];$('qToBox').classList.toggle('hidden',!rd.length);$('qReady').classList.toggle('hidden',!rd.length);
    list('qReady',[rd],rd,function(m,p){p.appendChild(btn(m,false,function(){quick($('qTo').value,false,m)},'','message'))},'');
    var qs=st.quickShown||{slide:false,announcements:0};$('qTake').classList.toggle('hidden',!(qs.slide||qs.announcements>0));
    $('qNote').textContent='To audience and To stage show it over the screen for '+((st.quick&&st.quick.seconds)||20)+' seconds. Full screen stays until the next slide.';
  }
  // Stage
  if(tab==='stage'){
    $('ssec').textContent=L.hasLive?((L.title||'')+(L.section?' · '+L.section:'')+(L.position?'  '+L.position:'')):vidNow?('Video: '+vidNow.title):'Nothing live';
    $('snow').textContent=L.black?'(blank output)':L.textCleared?'(lyrics hidden)':(L.current||'');
    $('snext').textContent=L.next||(L.nextItem?('Next item: '+L.nextItem):'—');
    $('snotesBox').classList.toggle('hidden',!L.notes);$('snotes').textContent=L.notes||'';
    fill($('stimers'),[st.timers],function(tm){(st.timers||[]).forEach(function(t){if(!t.text)return;var p=mk('span','pill'+(t.running?' ok':''),undefined,tm);mk('i',undefined,undefined,p);mk('span',undefined,t.name+' '+t.text,p)})});
    var sg=st.stage;fill($('stagebtns'),[sg||null],function(el){if(!sg||!sg.layouts.length){empty(el,'No stage layouts.');return}sg.layouts.forEach(function(l){el.appendChild(btn(l.name,sg.active===l.id,function(){if(sg.active!==l.id)cmd({type:'stageLayout',id:l.id})},'','stage'))})});
  }
  if(tab==='flow'||tab==='slides'){var gs2=groups(),gi2=liveGroup(gs2,L.liveSlideId);if(tab==='flow')drawFlow(gs2,gi2);else{var stOk=!!st.streamContent&&scrOk;$('sendTo').classList.toggle('hidden',!stOk);if(!stOk&&toStream){toStream=false;slideSig=''}drawSlides(gs2,gi2,L.liveSlideId)}}
  // Streaming
  $('stream-lock').classList.toggle('hidden',can('stream'));
  var sb=$('streamBtn'),active=['live','starting','reconnecting'].indexOf(s.state)>=0;
  if(sb.dataset.armed!=='1'){setLabel(sb,active?'Stop stream':'Start stream');sb.className='big '+(active?'danger':'primary')}
  sb.disabled=!can('stream')||s.state==='stopping';
  var rb=$('recBtn'),ron=['recording','starting'].indexOf(rec.state)>=0;
  if(rb.dataset.armed!=='1'){setLabel(rb,ron?'Stop recording':'Start recording');rb.className='big'+(ron?' danger':'')}
  rb.disabled=!can('stream')||rec.state==='stopping';
  renderSound();tickCountdown();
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
    fill($('sc-ops'),[sc.mode,sc.black,!!sc.countdown,!!sc.scene,can('screen')],function(el){
      el.appendChild(btn('Follow the audience screen',sc.mode==='follow',function(){cmd({type:'streamContent',op:'follow'})},'','screen'));
      el.appendChild(btn('Black',sc.black,function(){cmd({type:'streamContent',op:'black'})},'','blank'));
      el.appendChild(btn('Countdown',!!sc.countdown,function(){cmd({type:'streamContent',op:'countdown'})},'','timer'));
      if(sc.scene)el.appendChild(btn('Stop the scene',false,function(){cmd({type:'streamContent',op:'stopScene'})},'','stop'));
      Array.prototype.forEach.call(el.children,function(b){b.disabled=!can('screen')})});
    fill($('sc-scenes'),[sc.scenes||[],sc.scene?sc.scene.id:null,can('screen')],function(el){var l=sc.scenes||[];if(!l.length){mk('span','note','No saved scenes.',el);return}
      l.forEach(function(x){var b=btn(x.name,sc.scene&&sc.scene.id===x.id,function(){cmd({type:'streamScene',id:x.id})},'','play');b.disabled=!can('screen');el.appendChild(b)})});
    fill($('sc-layouts'),[sc.layouts||[],sc.layout||null,can('screen')],function(el){var l=sc.layouts||[];if(!l.length){mk('span','note','No saved stream layouts.',el);return}
      el.appendChild(btn('Layout off',!sc.layout,function(){cmd({type:'streamLayout',id:null})},'','clear'));
      l.forEach(function(x){el.appendChild(btn(x.name,sc.layout===x.id,function(){cmd({type:'streamLayout',id:x.id})},'','layout'))});Array.prototype.forEach.call(el.children,function(b){b.disabled=!can('screen')})});
    var v=sc.video;$('sv-title').textContent=v?v.title+' · '+(v.playing?'playing':'paused')+' · '+clock(v.positionMs)+' / '+clock(v.durationMs):(sc.mode==='own'?'No video of its own on the stream.':'The stream follows the audience screen.');
    $('sv-loop').classList.toggle('on',!!(v&&v.loop));
    Array.prototype.forEach.call(document.querySelectorAll('[data-sc]'),function(b){b.disabled=!v||!can('screen')});
  }
  // OBS and vMix
  var o=st.obs;pill($('obs-pill'),o&&o.connected?'ok':o&&o.enabled?'bad':'',o&&o.connected?'Connected'+(o.streaming?' · live':'')+(o.recording?' · rec':''):o&&o.enabled?(o.error||'Not connected'):'Not linked');
  fill($('obs-ops'),[o?[o.connected,o.streaming,o.recording,o.sourceOn]:null,perms],function(el){if(!o||!o.connected){mk('span','note',o&&o.enabled?'LeurCast cannot reach OBS. Check OBS WebSocket on the main computer.':'Link OBS in LeurCast → Phone, OBS and vMix.',el);return}
    el.appendChild(btn(o.sourceOn?'LeurCast source: on':'LeurCast source: off',o.sourceOn,function(){cmd({type:'obs',action:'sourceToggle'})},'','layers'));
    var sb2=btn(o.streaming?'Stop OBS stream':'Start OBS stream',o.streaming,function(){var me=this;confirmClick(me,'Click again to confirm',function(){cmd({type:'obs',action:o.streaming?'stopStreaming':'startStreaming'})})},'','stream');sb2.disabled=!can('stream');el.appendChild(sb2);
    var rb2=btn(o.recording?'Stop OBS recording':'Start OBS recording',o.recording,function(){var me=this;confirmClick(me,'Click again to confirm',function(){cmd({type:'obs',action:o.recording?'stopRecording':'startRecording'})})},'','record');rb2.disabled=!can('stream');el.appendChild(rb2)});
  fill($('obs-scenes'),[o&&o.connected?o.scenes:[],o?o.program:'',can('camera')],function(el){if(!o||!o.connected)return;o.scenes.forEach(function(nm){var b=btn(nm,o.program===nm,function(){cmd({type:'obs',action:'programScene',scene:nm})},'','layout');b.disabled=!can('camera');el.appendChild(b)})});
  var vm=st.vmix;pill($('vmix-pill'),vm&&vm.connected?'ok':vm&&vm.enabled?'bad':'',vm&&vm.connected?'Connected'+(vm.streaming?' · live':'')+(vm.recording?' · rec':''):vm&&vm.enabled?(vm.error||'Not connected'):'Not linked');
  fill($('vmix-ops'),[vm?[vm.connected,vm.streaming,vm.recording,vm.overlayOn,vm.fadeToBlack]:null,perms],function(el){if(!vm||!vm.connected){mk('span','note',vm&&vm.enabled?'LeurCast cannot reach vMix on the main computer’s network.':'Link vMix in LeurCast → Phone, OBS and vMix.',el);return}
    el.appendChild(btn('Cut',false,function(){cmd({type:'vmix',action:'cut'})},'','scissors'));el.appendChild(btn('Fade',false,function(){cmd({type:'vmix',action:'fade'})},'','fade'));
    el.appendChild(btn(vm.overlayOn?'LeurCast overlay: on':'LeurCast overlay: off',vm.overlayOn,function(){cmd({type:'vmix',action:'overlayToggle'})},'','layers'));
    el.appendChild(btn('Fade to black',vm.fadeToBlack,function(){cmd({type:'vmix',action:'fadeToBlack'})},'','blank'));
    var s3=btn(vm.streaming?'Stop vMix stream':'Start vMix stream',vm.streaming,function(){var me=this;confirmClick(me,'Click again to confirm',function(){cmd({type:'vmix',action:vm.streaming?'stopStreaming':'startStreaming'})})},'','stream');s3.disabled=!can('stream');el.appendChild(s3);
    var r3=btn(vm.recording?'Stop vMix recording':'Start vMix recording',vm.recording,function(){var me=this;confirmClick(me,'Click again to confirm',function(){cmd({type:'vmix',action:vm.recording?'stopRecording':'startRecording'})})},'','record');r3.disabled=!can('stream');el.appendChild(r3);
    Array.prototype.forEach.call(el.children,function(b,i){if(i<4)b.disabled=!can('camera')})});
  $('vmix-note').textContent=vm&&vm.connected?'Program: '+(vm.program||'–')+(vm.previewTitle?' · Preview: '+vm.previewTitle:''):'';
  // Cameras
  var c=st.camera,camOk=can('camera');
  $('cam-lock').classList.toggle('hidden',camOk);$('cam-none').classList.toggle('hidden',c.configured);
  pill($('cam-pill'),c.configured?(c.stream==='off'&&c.screen==='off'?'':'ok'):'',!c.configured?'Not set up':c.stream==='off'&&c.screen==='off'?'Off':'Stream: '+label(c.stream)+' · Screen: '+label(c.screen));
  fill($('cam-sources'),[c.sources,c.active,camOk],function(el){if(!c.sources.length){mk('span','note','One camera (set in the Camera tab).',el);return}c.sources.forEach(function(x){var b=btn(x.name,c.active===x.id,function(){cmd({type:'cameraSource',id:x.id})},'','camera');b.disabled=!camOk;el.appendChild(b)})});
  wallMark();
  ['stream','screen'].forEach(function(t){fill($('cam-'+t),[c[t],camOk,c.configured],function(el){LAYOUTS.forEach(function(l){var b=btn(l.id==='off'?'Camera off':l.label,c[t]===l.id,function(){cmd({type:'camera',target:t,layout:l.id})},'',l.id==='off'?'blank':'layout');b.title=l.hint;b.disabled=!camOk||!c.configured;el.appendChild(b)})})});
  fill($('cam-saved'),[c.saved||[],c.savedStream,camOk],function(el){var l=c.saved||[];if(!l.length){mk('span','note','No saved camera layouts.',el);return}l.forEach(function(x){var b=btn(x.name,c.savedStream===x.id,function(){cmd({type:'cameraPreset',id:x.id,target:$('cam-target').value})},'','layout');b.disabled=!camOk;el.appendChild(b)})});
  var trs=d?d.cameras.transitions:[];fill($('tr-saved'),[trs,camOk],function(el){trs.forEach(function(x){var b=btn(x.name,false,function(){cmd({type:'streamTransition',preset:x.id}).then(function(ok){if(ok)toast('Stream transition: '+x.name,true)})},'','fade');b.disabled=!camOk;el.appendChild(b)})});
  var ct=d&&d.cameras.transition;if(ct&&!trDirty){$('tr-type').value=ct.type;var ms=String(ct.ms);if(!Array.prototype.some.call($('tr-ms').options,function(op){return op.value===ms})){var op2=document.createElement('option');op2.value=ms;op2.textContent=ms+' ms';$('tr-ms').appendChild(op2)}$('tr-ms').value=ms}
  $('tr-set').disabled=!camOk;$('ptz').classList.toggle('hidden',!c.ptz);
  fill($('ptz-presets'),[c.presets,camOk],function(el){c.presets.forEach(function(p){var b=btn(p.name||('Position '+p.slot),false,function(){cmd({type:'ptz',cmd:{op:'preset',action:'recall',slot:p.slot}})},'','camera');b.disabled=!camOk;el.appendChild(b)})});
  // Audio
  var u=st.audio,aOk=can('audio');$('audio-lock').classList.toggle('hidden',aOk);
  pill($('au-pill'),u.status==='playing'?'ok':u.status==='paused'?'warn':'',u.status==='playing'?'Playing':u.status==='paused'?'Paused':'Stopped');
  $('au-track').textContent=u.track||'Nothing playing';$('au-list').textContent=u.playlist?'Playlist: '+u.playlist:'';
  $('au-pos').textContent=clock(u.positionMs);$('au-dur').textContent=clock(u.durationMs);
  if(document.activeElement!==$('au-seek'))$('au-seek').value=String(u.durationMs>0?Math.round(1000*u.positionMs/u.durationMs):0);
  if(document.activeElement!==$('au-vol')){$('au-vol').value=String(Math.round(u.volume*100));$('au-volv').textContent=Math.round(u.volume*100)+'%'}
  setLabel($('au-play'),u.status==='playing'?'Pause':'Play',u.status==='playing'?'pause':'play');setLabel($('au-loop'),'Repeat: '+(u.loop==='all'?'all':u.loop==='one'?'one track':'off'));$('au-loop').classList.toggle('on',u.loop!=='off');$('au-shuffle').classList.toggle('on',!!u.shuffle);
  $('au-err').textContent=u.error||'';
  Array.prototype.forEach.call(document.querySelectorAll('#s-audio button, #s-audio input[type=range]'),function(b){b.disabled=!aOk});
  // Media
  var vd=st.video,vOk=can('screen')||can('announce');$('vid-lock').classList.toggle('hidden',vOk);
  pill($('md-pill'),vd?(vd.playing?'ok':'warn'):'',vd?(vd.playing?'Video playing':vd.ended?'Video ended':'Video paused'):'No video');
  $('vid-title').textContent=vd?vd.title:'No video is playing on the audience screen.';
  $('vid-pos').textContent=clock(vd?vd.positionMs:0);$('vid-dur').textContent=clock(vd?vd.durationMs:0);
  if(document.activeElement!==$('vid-seek'))$('vid-seek').value=String(vd&&vd.durationMs>0?Math.round(1000*vd.positionMs/vd.durationMs):0);
  if(vd&&document.activeElement!==$('vid-vol'))$('vid-vol').value=String(Math.round(vd.volume*100));
  setLabel($('vid-play'),vd&&vd.playing?'Pause':'Play',vd&&vd.playing?'pause':'play');setLabel($('vid-mute'),vd&&vd.muted?'Sound on':'Sound off',vd&&vd.muted?'sound':'soundOff');
  ['vid-back','vid-play','vid-stop','vid-mute','vid-seek','vid-vol'].forEach(function(id){$(id).disabled=!vd||!vOk});
  $('md-lock').classList.toggle('hidden',can('announce'));$('lp-clear').disabled=$('md-clear').disabled=!can('announce')||!(st.quickShown&&(st.quickShown.slide||st.quickShown.announcements));
  Array.prototype.forEach.call($('md-list').querySelectorAll('button'),function(b){b.disabled=!can('announce')});
}
function label(id){for(var i=0;i<LAYOUTS.length;i++)if(LAYOUTS[i].id===id)return LAYOUTS[i].label;return id}
// The clock on the Stage section, in the main computer's time.
var skew=0;setInterval(function(){if(!st)return;if(st.service&&st.service.serverNow)skew=st.service.serverNow-Date.now();var dd=new Date(Date.now()+skew);$('sclock').lastChild.textContent=dd.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});
  var it=st.service&&st.service.item,lf=it?it.totalMs-it.spentMs-(it.since===null?0:Math.max(0,dd.getTime()-it.since)):0,a=Math.abs(lf>0?lf+999:lf),ls=Math.floor(a/1000),h=Math.floor(ls/3600),m=Math.floor(ls%3600/60),x=ls%60;
  pill($('sleft'),lf<0?'bad':'ok',(st.service&&st.service.rehearsal?'Rehearsal: ':'')+(lf<=-1000?'-':'')+(h?h+':'+(m<10?'0':''):'')+m+':'+(x<10?'0':'')+x+(lf<0?' over':' left'));$('sleft').classList.toggle('hidden',!it);if(it)$('sleft').title='Planned time of '+it.title},1000);
// Positions move between updates (the main computer sends a change, not every second).
setInterval(function(){if(!st)return;var t=0;if(st.audio.status==='playing'){st.audio.positionMs+=500;t=1}if(st.video&&st.video.playing){st.video.positionMs+=500;t=1}if(t)render()},500);
applyTheme();applyDevice();fsLabel();setTab(tab);
})();
</script></body></html>`
}
