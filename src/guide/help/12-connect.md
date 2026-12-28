# OBS, vMix, lights and control desks

## Program feed: the whole stream in OBS or vMix
id: program-feed
find: obs vmix program feed media source stream input mpegts ts camera web page video sound loops transitions full production second computer

Remote › Phone, OBS and vMix › Program feed for OBS and vMix (shown once Web pages for OBS, vMix and stage tablets is on). It is everything LeurCast’s own stream shows, with its sound: the camera layout, real web pages, videos with their sound in step, motion loops and transitions. LeurCast draws and encodes it once; OBS or vMix only plays it.

OBS: add a Media Source, untick Local File, paste the address into Input and type mpegts in Input Format. vMix: Add Input › Stream / SRT, choose the URL stream type and paste the address. Use the This PC address when OBS or vMix runs on this computer, the Network one from another computer.

The feed starts when OBS or vMix connects and stops 20 seconds after the last one leaves. Several programs can read it at once (OBS and vMix, or two scenes). Starting LeurCast’s own stream to YouTube while OBS reads the feed adds YouTube to the same encoder; stopping it leaves the feed running.

Size, frame rate, bitrate, encoder and sound come from More › Macros, audio, streaming › Streaming. Because OBS or vMix encode it again, use a high bitrate on a wired network (8000–12000 kbps at 1080p). The audio input chosen there is mixed into the feed: if OBS or vMix also take the room sound, mute one, or the microphone is heard twice. The feed is a second or so behind the audience screen, which is right for streaming and recording but not for a screen in the room.

In OBS, leave Network Buffering at 2 MB or more: with less, OBS drops pictures whenever the computer is busy. If a slow reader misses pictures on LeurCast’s side, the log says so (Feed for OBS and vMix: … video frames were left out). The feed’s own picture and sound stay together; if they look late next to a camera OBS takes itself, delay that camera in OBS (Render Delay filter), and if the room sound comes into OBS separately, set its Sync Offset to match.

Also send it over SRT: LeurCast listens on a UDP port and OBS or vMix calls it. SRT resends what the network loses, so it suits Wi-Fi and a second computer. OBS: Media Source with the SRT address in Input and mpegts as Input Format. vMix: Add Input › Stream / SRT, type SRT (Caller), with the hostname, port, latency and passphrase shown. One program at a time can use SRT; while it is on, LeurCast keeps the program running. Windows may ask once whether ffmpeg may use the network: allow it on private networks.

## Audience screen page for OBS and vMix
id: audience-page
find: audience page view browser source obs vmix without camera room screen slides only

Remote › Phone, OBS and vMix › Browser sources: the Audience screen address (view=audience) is what the room sees: the slides, videos, messages and props, without the stream’s camera layout. Stream picture is the stream’s picture with the camera layout; Lyrics only is the words on a see-through background.

Like every browser source, it carries no sound. For the stream’s picture with its sound use the program feed.

## OBS: control it from LeurCast
id: obs-control
find: obs studio websocket scene switch source browser studio mode preview transition stream record 4455 password control add

Remote › Phone, OBS and vMix › OBS control (OBS 28 or later). In OBS open Tools › WebSocket Server Settings, tick Enable WebSocket server and press Show Connect Info. In LeurCast turn on OBS control, type the OBS computer’s address (127.0.0.1 when OBS runs on this computer) and the port (4455), paste the server password and press Save, then Test connection. The password is kept encrypted on this computer.

Add LeurCast to this scene puts LeurCast’s output page in the scene on program as a Browser source named LeurCast, at the output size (it turns on the web pages for OBS and vMix if needed). If OBS already has a source called LeurCast, that one is added instead, so every scene shows the same source. LeurCast source on/off then shows or hides it in the scene on program: words over the camera when you need them.

The scene buttons switch OBS’s program scene. With Studio Mode on in OBS, a click puts a scene in preview, a double-click puts it on program, and Transition sends the preview to program with OBS’s transition. OBS’s stream and recording can be started and stopped here too.

The same buttons are on the phone remote (Camera permission; OBS’s stream and recording also need the stream switch), in macros (OBS step: a scene, the source, a transition…) and in the Control API: do/obs/source-toggle, do/obs/scene/<scene name>, do/obs/preview/<scene name>, do/obs/transition, do/obs/start-streaming. LeurCast reconnects by itself when OBS is closed and opened again.

LeurCast listens to OBS’s own events, so when someone switches a scene, starts the stream or turns on Studio Mode in OBS itself, the buttons in LeurCast, on the phone and on the Stream Deck follow at once. It also reads OBS every five seconds as a safety net.

## vMix: control it from LeurCast
id: vmix
find: vmix web api overlay cut fade fade to black stream record input browser add switcher 8088 password control

Remote › Phone, OBS and vMix › vMix control. Turn it on, type the vMix computer’s address (127.0.0.1 when vMix runs on this computer) and the Web Controller port (8088), and press Test connection. In vMix, turn on Settings › Web Controller. If it has a password, type the user name and password; the password is kept encrypted on this computer.

Add LeurCast to vMix adds LeurCast’s output page as a Web Browser input named LeurCast (it turns on the web pages for OBS and vMix if needed). Then the buttons put LeurCast on an overlay channel over the camera, in preview or full screen, and run Cut, Fade (with the fade length chosen here), Fade to black, and vMix’s own stream and recording.

The status line shows what vMix has on program and preview and whether it is streaming or recording, and the buttons light up to match. The same buttons are on the phone remote (vMix section, for people with the Camera permission), in macros (vMix step) and in the Control API (do/vmix/overlay-toggle, do/vmix/cut, do/vmix/fade-to-black…). Starting or stopping vMix’s stream or recording from a phone or the API also needs the stream switch on the same page.

OBS takes LeurCast as a Browser source: the OBS / vMix switch on the browser sources card shows the steps for each.

## Stream Deck, Companion and the Control API (Studio)
id: control-api
find: stream deck streamdeck companion bitfocus api http control panel button hardware script automation key elgato websocket feedback module live

Remote › Phone, OBS and vMix › Control API for Stream Deck and Companion. Turn it on to let buttons, hardware panels and scripts on this network run the show with a secret key. It needs LeurCast Studio.

In Bitfocus Companion, the LeurCast module (tools/companion-module) is easiest: fill in this computer’s address, the port and the key, and its ready-made buttons light up as things change (black, frozen, stream live, timer running, prop showing). Without the module, add a Generic HTTP connection and send the key in the header Authorization: Bearer <key> (or X-LeurCast-Key). A device that can only open a link may add ?key=<key> to the address instead.

Each button opens an address such as http://<this computer>:8686/api/v1/do/next, do/black/toggle, do/macro/<id>, do/timer/<id>/start, do/prop/<id>/toggle or do/scripture?ref=John 3:16. The list is under How to set up a button.

GET /api/v1/status answers what is live, the stream and recording, and the ids of macros, timers, props and stage layouts, for button labels and colours. POST /api/v1/command takes the same JSON as the phone remote.

Live feedback: ws://<this computer>:<port>/api/v1/ws (a WebSocket) sends the status the moment it changes and runs commands sent as {"type":"do","id":"1","path":"black/toggle"}, answering with the same id. GET /api/v1/events sends the same status as server-sent events. The settings card shows how many are connected; a new key or turning the API off disconnects them.

The API can do what the phone remote does and nothing more: it cannot change or delete songs or services. Starting the stream or a recording also needs the stream switch on the same page. Wrong keys are slowed down; New key makes every old button stop working.

## MIDI control
id: midi
find: midi pad controller keyboard lighting desk daw note cc program trigger macro

Settings › Live › MIDI control. Press Learn a new trigger, then press a key, pad or button on your MIDI device, and pick what it does: next or previous slide, Go Live, next or previous service item, Black, Clear text, Clear everything, or any macro.

Controllers fire once when pushed past half way, so a fader does not fire many times. MIDI works while the main window is open.

## Stage lighting (DMX over Art-Net or sACN)
id: lighting-dmx
find: lighting lights dmx artnet art-net sacn e1.31 universe channel scene fade blackout node desk

Settings › Live › Lighting (DMX). Turn on Send DMX lighting, choose Art-Net or sACN, the node’s IP address (empty: broadcast for Art-Net, multicast for sACN) and the universe. LeurCast then sends one universe of 512 channels to the node.

Add scenes and write their channels like a lighting plot: 1=255, 2=128, 5-8=200 or 10@50%. Channels a scene does not mention stay as they are. Try fades to a scene at once; Blackout sets every channel to 0.

In a macro, add Lights (DMX scene) with the scene and its fade. Run the macro from a slide cue, a timeline cue, a Stream Deck button, MIDI or the phone. The levels are sent again every second, so a node that restarts comes back to the same look.

## Looks: props, stage layout, camera and transition in one click (Studio)
id: looks
find: look looks preset scene props stage layout camera layout picture in picture transition macro one click

More › Macros, audio, streaming › Looks. Set up the screen the way you want it (props showing, stage layout, transition), then choose Save the current screen as a look. Each part can also be set to Leave as it is.

Camera layout: a look can also switch the camera (Camera only, Picture in picture, Slides only and the others) on the stream, the projector or both, so one button changes the props, the stage display and the camera together.

Apply a look with its Play button, or from a macro (Apply a look), so slide cues, timelines, Stream Deck, MIDI and the phone can use it.
