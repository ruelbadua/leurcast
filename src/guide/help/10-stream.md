# Cameras, streaming and recording

## Switch between several cameras
id: cameras
find: camera switch several multi pulpit wide band capture card name macro strip corner position top left right bottom overlay move

More › Macros, audio, streaming › Camera → Cameras to switch between: choose a camera above, type a name such as Pulpit or Wide and Save the chosen camera (up to four). Mirroring is remembered with each one.

Switch with one click in the camera strip above the controls (the camera in use is highlighted), with the macro step Switch camera, or with Use in the list. The projector, the stream and the web pages all follow; one camera shows at a time.

Camera button › Show pictures: the live picture of every camera, so you see it before you switch. Click a picture to choose that camera; Full picture puts it on the whole stream or projector picture. The cameras are opened only while you look, and the stream comes first.

The Camera button in the bottom bar opens the same switches: every named camera (and the camera chosen in Settings, even before it has a name) shows there as soon as you add it. Position moves the camera to the Top left, Top right, Bottom left or Bottom right corner of the stream (or the projector, or both) at once, while slides, videos, the stream and the recording carry on; from a layout without a corner picture it switches to Corner. With Slides in corner, Position moves the slides instead.

The stream and its recording find the camera by its name, because each window sees a camera under its own id. The log says which camera the stream shows, or why it could not open it (for example while another program holds the camera); it tries again every 5 seconds, and the slides fill the picture meanwhile. If the camera stops sending pictures for 4 seconds, the stream opens it again by itself (at most every 15 seconds) and the log says so.

Over a website slide (YouTube, Canva and others) the stream shows the camera where the stream’s camera layout puts it, also when the Audience Screen has no camera or has it in another place.

## Add a camera to a service or presentation
id: add-camera
find: camera add content webcam capture card ndi live item slide sound audio mute mirror

Add content > Camera picks a webcam, USB camera or HDMI/USB capture card and shows it live in the dialog. Give it a name (Pulpit camera), mirror it if you like, and choose whether its own sound is used. In a service it becomes its own item with a camera icon; in a presentation it adds a full-screen camera slide.

Camera sound plays on the audience screen’s sound output. With Start muted it stays off until you press Camera sound in the control bar (the button appears while a camera with sound is live). Network NDI cameras can be used through the NDI Tools Webcam Input on this computer.

## Camera in the Live monitor and switching from the phone
id: camera-preview
find: camera live monitor preview operator phone switch camera remote

The Live monitor shows the camera as the projector does (in its corner, keyed…). Turn this off in Camera → Show the camera in the Live monitor if the computer is slow.

On the phone remote, Camera on the stream has a button for each named camera, so a helper can switch between them, and the PTZ pad when a camera can move.

Show the camera pictures there shows what every camera sees. Tap a picture to choose that camera; Full on stream gives it the whole stream picture. The pictures come only while you look at them.

## Green screen (chroma key)
id: green-screen
find: green screen chroma key blue screen keying camera transparent person in front of slides

More › Macros, audio, streaming › Camera → Green screen. Pick the screen colour (Green, Blue or your own), then set Amount removed, Soft edge and Remove green glow while looking at the preview. With the layout Camera only, the person now stands in front of the slides; in a corner the slides show around them.

The same key is used on the projector, the operator’s Live monitor and the stream. Light the screen evenly and keep people a step away from it for the cleanest edge.

## Moving the camera (PTZ)
id: ptz
find: ptz pan tilt zoom camera move preset position visca ptzoptics sony network usb

Camera → Moving the camera. For a network PTZ camera (PTZOptics, Sony and most church PTZ cameras) choose VISCA over IP, type its address and pick the connection (UDP 52381 for Sony-style, UDP 1259 or TCP 5678 for PTZOptics). For a USB camera that can pan, tilt and zoom, choose USB.

Hold an arrow to move, let go to stop; + and − zoom; ⌂ goes home. Point the camera, type a name such as Pulpit and Save this position. Positions appear in the camera strip under the slides, as a macro step (Camera position) and on the phone remote, which has the same pad.

## Slides in a corner over the camera
id: slides-corner
find: camera corner slides overlay picture in picture stream top left right bottom

More › Macros, audio, streaming › Camera: choose "Slides in a corner over the camera" for the stream (or the projector). The camera fills the picture and the slide sits small in the corner you choose, with its size adjustable.

The phone remote and macros can switch to it too.

## Stream to several places, and SRT
id: stream-destinations
find: stream multistream youtube facebook twitch several destinations simulcast srt receiver key restream

Streaming → Also send to adds up to three more destinations besides the main one, such as YouTube and Facebook at once. Each has a name, an address (rtmp://, rtmps:// or srt://address:port) and its own key, kept encrypted like the main key. Untick one to skip it without deleting it.

The picture is encoded once, so more destinations cost upload speed (the video setting for each one), not processor. If an extra destination fails, it is dropped and the others carry on; the status says which one. If the main one fails, LeurCast reconnects all of them.

For an SRT receiver choose the SRT receiver service (or type an srt:// address): put the stream id in the key box, and add a passphrase to the address as ?passphrase=….

## Start a stream automatically
id: stream-schedule
find: schedule stream automatic start stop time service sunday weekly recurring

Streaming → Start streaming by itself → Add a scheduled stream. Choose the days (or one date), the start time and how long it runs. LeurCast must be open; the stream starts on time (or up to five minutes late if the computer was asleep) and stops after the length you set. A stream you start yourself is never stopped by the schedule, and Stop streaming always works.

## Pre-service scenes on the stream
id: stream-scenes
find: scene scenes pre-service stream promo video repeat times picture motion loop countdown slides before service

The stream bar has a list of scenes; the settings button beside it makes or changes them. A scene plays on the stream only, round and round, while the audience screen shows something else. Add steps with the buttons Countdown, Video, Picture, Motion loop and Slides.

A picture or a motion loop stays for the seconds you set. A video plays to its end; the number beside it says how many times before the next step (1 to 20). “Into this step” is the transition.

The scene stops when you send something else to the stream, press Follow audience or Stop, or, if you tick it, when the countdown reaches zero.

## A backup recording whenever you stream (Studio)
id: stream-backup
find: backup recording record stream automatic copy local file lost youtube facebook drop mkv

Streaming › Recording › Record a backup whenever the stream is on. It needs LeurCast Studio.

When the stream starts, a recording of the stream starts on this computer; when the stream ends, that recording stops and is saved (.mkv, in the recording folder). If the stream service loses part of the service, you still have all of it.

It saves exactly what the stream sends, with the stream's picture size and quality, so it adds almost no work for the computer: nothing is drawn or encoded twice.

A recording you started yourself is left alone: it is not stopped when the stream ends. Reconnecting does not start a second recording. Check there is space on the disk: the page shows about how much a service takes.

## Viewer chat and viewer counts (YouTube, Twitch, Facebook)
id: viewer-chat
find: viewer chat youtube twitch facebook live comments online audience questions prayer requests viewers watching count page token twitch app client id secret

Streaming → Viewer chat: turn it on, then add any of: your YouTube channel (@name) or a live stream address; the Twitch channel name; Facebook Page live comments. Twitch needs nothing else; YouTube needs an API key (Google Cloud, YouTube Data API v3); Facebook needs a Page access token with the pages_read_engagement and pages_read_user_content permissions (Meta for Developers → Graph API Explorer → choose your Page). Keys and tokens are stored encrypted, and a Facebook token is checked with Facebook before it is saved.

Messages appear in the Viewer chat bar under the slides with the platform and the name. To audience or To stage puts one on a screen for a few seconds. LeurCast only reads the chat; it never posts.

While a stream is live, the bar shows how many people are watching (the eye), in total and per platform. YouTube and Facebook give the number. Twitch gives it with an app of your own: make one at dev.twitch.tv › Your Console › Applications (any name, redirect http://localhost), then paste its Client ID and a Client Secret under Twitch viewer count. They are checked with Twitch and stored encrypted; the chat itself still needs nothing. The count is asked for every 30 seconds.

## Setting up the viewer chat
id: chat-setup
find: chat youtube twitch viewer comments api key channel handle live not loading

Streaming > Show the online chat. For YouTube, type your channel as @name: LeurCast finds each new live stream by itself, every service. A stream address or a YouTube Studio link also works.

YouTube needs a free API key (Google Cloud Console > YouTube Data API v3 > Credentials). Twitch needs only the channel name.

The chat appears once the stream is live on YouTube; until then the bar says it is waiting and checks every 20 seconds.

## How streaming keeps going on a slow or unsteady internet
id: stream-reconnect
find: stream drop reconnect obs encoder sender 10053 10054 slow upload dropped frames bitrate same key

LeurCast streams the way OBS does: one encoder runs for the whole service and each destination has its own connection. After a drop only the connection reconnects (1, 2, 3, then every 4 seconds) and joins at the next keyframe.

When the internet is slow, nothing is disconnected: some video frames are skipped while the sound always carries on. “Behind” is measured from the stream’s own time, so a busy computer is never mistaken for a slow internet. “Change the quality by itself to match the internet” (off by default, as in OBS) also steps the quality down to what gets through.

Windows error 10054 means the service closed the connection: make sure nothing else (OBS, another LeurCast, a phone app) is streaming with the same key, and that the event in YouTube Studio is still open. Error 10053 means this computer cut it (Wi-Fi, VPN, firewall or antivirus).

## Streaming on a slow or unreliable internet
id: stream-network
find: youtube rtmps 443 dns resolve hostname slow upload encode fast enough dropped test connection quality lower bitrate

YouTube now uses the secure connection (rtmps, port 443) by default: it passes firewalls and filters that block port 1935. Choose Classic under Connection (Streaming tab) only if secure does not work.

Test connection (Streaming tab) looks up the address and connects to it, for both YouTube addresses, and says which one works and how quickly.

If the computer cannot look up the streaming address (a DNS error), LeurCast waits and tries again instead of failing; the status names the problem. Restarting the router, or using DNS 1.1.1.1 or 8.8.8.8, fixes this for most people.

When the internet carries much less than the quality you set, the status says so (the upload, not the computer), and with “Change the quality by itself to match the internet” on, LeurCast lowers the bitrate to what gets through (never below 500 kbps) and carries on.
