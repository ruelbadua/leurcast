# When something goes wrong

## After a crash or power cut
id: recovery
find: crash power cut restart recover restore last slide closed unexpectedly diagnostics log

If LeurCast closed unexpectedly (a crash or a power cut) while something was on the audience screen:

1. Start LeurCast again. A banner names the slide that was showing.
2. Choose **Show it again** to put it back. Nothing appears until you choose.

To report what happened, see {read:support-report}.

## Send a report after a test or a problem
id: support-report
find: report support log diagnostics memory processor cpu ram slow church computer test send file save task manager

1. Open {at:settings:application} › Diagnostics › **Report for support**.
2. Choose **Save with the log**. One file holds the report, the settings for the stream and the log of the last 24 hours.
3. Send that file to whoever helps you.

Stream keys, passwords and stream addresses are taken out. The log can name slides, files and devices, so send it only to someone you trust.

> Testing something? Let the stream, the feed for OBS and vMix or the recording run for at least 6 minutes. The log notes LeurCast’s memory and processor use after a minute, and then every 5 minutes.

## The phone cannot reach LeurCast (another computer, Windows Firewall)
id: phone-reach
find: phone remote unreachable cannot connect not loading another pc computer new install wifi wi-fi firewall windows defender address ip port network adapter vpn virtual hyper-v guest isolation

Try these in order:

1. Use the first address in Remote, or scan its QR code. It belongs to the Wi-Fi or cable that reaches your network. Addresses of virtual and VPN adapters come after it; phones usually cannot use them.
2. Put the phone on the same Wi-Fi as this computer, not on mobile data and not on a guest Wi-Fi. A guest Wi-Fi often keeps devices apart.
3. Look for the card **Phones cannot reach LeurCast yet** in the bottom corner or in Remote, and press **Let phones through Windows Firewall**. Windows asks for an administrator’s permission once.
4. Scan the QR code again if Remote says the port has changed. The phone then asks for the PIN once more.
5. Still nothing? Let LeurCast look for the cause: {read:phone-connection}.

When you install LeurCast, the installer already asks whether phones and tablets may use the phone remote. If you said yes, step 3 is done.

## The phone cannot connect, or this computer cannot ping the phone
id: phone-connection
find: phone remote cannot be reached connect ping network check wifi isolation guest vpn firewall norton mcafee policy public private subnet troubleshoot

1. Find the phone’s address on the phone: Wi-Fi › this network › IP address.
2. In Remote, under the phone remote, type it and press **Check the connection**.
3. LeurCast says what stands in the way, worst first. What can be put right from this computer has a button beside it.

What it can find:

- The phone is on another network: a guest Wi-Fi, a second router, or a cable into another network.
- The Wi-Fi keeps its devices apart (client or AP isolation). Whoever runs the Wi-Fi can turn that off.
- A VPN takes the traffic away.
- Something on this computer drops it: a security program such as Norton or McAfee, or a rule of your organisation.
- Windows Firewall does not let LeurCast through, or blocks all incoming connections.

The first line shows this computer’s address. The first three numbers should be the same as the phone’s.

If this computer cannot even ping the phone, the firewall rule for LeurCast is not the cause: nothing gets between the two devices.

The Windows Firewall itself stays on, and LeurCast only lets in devices on the local network.

## When the stream drops or stops
id: stream-stops
find: stream stopping stopped drops dropped reconnect reconnecting youtube facebook internet freeze offline problem

If the internet drops, LeurCast reconnects by itself for about ten minutes: quickly at first, then every 15 seconds. You do not need to press anything. Viewers see the stream pause and carry on.

If it stops for good, open {at:control:stream}. It says why in plain words. Then try, in this order:

1. Press **Try again**.
2. Check the internet with **Test connection**.
3. Copy the stream key again from YouTube Studio (or Facebook), and paste it.
4. Choose the Light quality if the internet is slow.
5. Choose the Software encoder if the graphics-card encoder does not start.

While you are live, the line under the time tells you how it goes. Healthy means everything goes out at full speed. A warning means the computer or the upload cannot keep up: choose a lower quality.

**What the encoder said** shows the technical lines, to copy into a support request.

## Stream says "stopped moving" and reconnects
id: stream-stalled
find: stream stopped moving reconnect no data stall ffmpeg progress stats period youtube rtmp

LeurCast watches that data really leaves this computer, and reconnects if nothing goes out for several seconds. If you see this message, the upload really stopped for a moment.

- Once or twice in a service: nothing to do.
- Again and again: the internet cannot carry the stream. See {read:stream-network}.

The line “ffmpeg stats and -progress period set to 1” in the log is normal.

## Stream: "the picture stopped" or "audio device sent no sound"
id: stream-no-picture
find: stream reconnecting stopped moving picture stopped encoder stalled audio device no sound internet not the cause log

Both messages mean that something inside this computer held the stream up, not your internet. LeurCast finds what stopped and puts it right without ending the stream.

- **The picture for the stream stopped**: the hidden page that draws the stream stopped painting. LeurCast sends black and starts it again.
- **The audio device … sent no sound**: the microphone or mixer input is silent or unplugged. The stream goes on without it, and LeurCast’s own sound still goes out. Check the cable, then the device in {at:control:stream}.

If it keeps happening, send a report: {read:support-report}.

## Stream picture not smooth (jerky video in the stream)
id: stream-smooth
find: stream smooth jerky choppy stutter judder frames per second fps encoder automatic graphics card nvenc quick sync amf x264 encoding overloaded display scale 125% 150%

1. In {at:control:stream}, set the encoder to **Automatic**. LeurCast tries the graphics-card encoders of this computer (NVIDIA, Intel Quick Sync, AMD) when the stream starts and uses the first one that works. That leaves the processor free to draw the picture.
2. If it says **Encoding overloaded**, choose a lower quality. LeurCast has already switched to a faster setting by itself, with a little less detail, so that the picture keeps moving.
3. Close other programs, above all browsers playing video.

Still not smooth? Send a report: {read:support-report}. In the log, the lines “Stream health” and “Stream drawing” show how many pictures a second were drawn and sent. “Repeats” should be small there.

## Why the stream is 10+ seconds behind
id: stream-delay
find: stream delay latency lag behind youtube facebook ultra low latency buffer smooth dropped frames choppy

Most of the delay is the platform, not LeurCast. In our tests LeurCast added 0.3 to 0.4 seconds; YouTube on normal latency keeps 10 seconds or more in the viewer’s player.

To make it shorter:

- YouTube: in YouTube Studio, set Stream latency to Ultra-low latency (about 2 to 5 seconds).
- Facebook: turn on low latency.
- Keep the keyframe interval at 2 seconds.

For a smooth picture, 30 pictures a second is the safest choice. If frames are dropped, lower the bitrate or the resolution, and use a network cable.

## Classic RTMP keeps reconnecting, or the stream lags
id: stream-ipv4
find: rtmp 1935 rtmps 443 disconnect reconnect lag delay ipv4 ipv6 scaling 150% display stream laggy cpu

Try these in the stream settings, one at a time:

1. Turn on **Connect over IPv4** (it is on from the start). Many networks have a newer kind of connection, IPv6, that half works; the stream then looks strong and keeps dropping.
2. Lower the bitrate one step.
3. Turn on **Change the quality by itself to match the internet**.

## YouTube ends the stream while LeurCast is live
id: youtube-ends
find: youtube ended ends stream offline not receiving enough video bitrate auto-stop latency delay obs

In YouTube Studio › Go live › Stream settings:

1. Turn Auto-stop off, so that a short internet drop does not end the broadcast.
2. Set Stream latency to Ultra-low (about 3 to 5 seconds instead of 15 to 20).

LeurCast sends a steady amount of data even for a still slide, so YouTube does not take a quiet moment for the end of the stream.

If YouTube still ends a broadcast while LeurCast is live, and the viewer chat follows your channel, the Streaming tab says so.

## Lip sync: the voice and the lips do not match
id: lip-sync
find: lip sync lips voice audio video ahead behind late early microphone delay camera offset correct recording obs vmix check

LeurCast lines the voice up with the camera’s picture by itself, in the stream, the feed for OBS and vMix, and recordings. {at:control:stream} › Lip sync shows the figures while one of them runs.

Still not together? Use **Microphone, by hand** there:

- You hear the voice before the lips move: slide it to the right.
- The lips move before you hear the voice: slide it to the left.

To be sure, use **Check the last recording** or **Check a video file…**. LeurCast compares the lips with the voice; it needs at least 40 seconds in which the speaker’s face is clearly visible. If they are apart, you can save a corrected copy. The original stays as it is, and the quality is the same.

In OBS or vMix, set no extra audio delay for LeurCast’s feed: its picture and sound are already lined up.

## Checking an installed copy (smoke test)
id: smoke-test
find: smoke test check install working verify it administrator it volunteer diagnostics command line dpapi report

To check that LeurCast works on a computer without touching your library, run it once with --smoke-test and a report file, for example: LeurCast.exe --smoke-test=C:\Temp\leurcast-check.json

It uses a throw-away profile, checks the key store, the library database, the licence check, the built-in designs and the app archive, writes the report, prints ok or FAIL for each, and closes. The exit code is 0 when everything needed passed.

Installers are also tested this way on Windows before every release: installed, checked, uninstalled, and a changed copy must refuse to start.
