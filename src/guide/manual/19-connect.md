# OBS, vMix, Stream Deck and lights
id: other-programs
about: Send LeurCast to OBS or vMix, control them from here, and use buttons, MIDI and stage lights
covers: ObsCard, VmixCard, LightingPage

You need this chapter only when you use one of these programs or devices. LeurCast can stream by itself: see “Streaming and recording”.

OBS and vMix are programs that mix cameras for a stream. LeurCast can give them its picture, and press their buttons.

## Which way to choose

All of this is in {at:control:network}. First tick **Web pages for OBS, vMix and stage tablets**.

= Program feed for OBS and vMix (recommended) | The whole stream of LeurCast in one source: slides, camera, videos and sound. {read:program-feed}
= Browser sources for OBS and vMix | A page with the picture only, without sound. Good for words over a camera that OBS or vMix takes itself.

## The program feed

![The addresses for OBS and vMix](obs-addresses.webp)

1. Press **OBS** or **vMix** in the box. It shows the steps for that program.
2. Press **Copy** beside **This PC**. Is the program on another computer? Then take **Network**.
3. In OBS, add a **Media Source** and untick **Local File**.
4. Put the address into **Input**, and type mpegts in **Input Format**.

In vMix, choose **Add Input › Stream / SRT** and put the address there.

The feed starts when the program connects. It stops 20 seconds after the last one is gone. The size and the quality are those of the stream.

> Do you take the sound of the room into OBS or vMix as well? Then turn one of the two off. If not, people hear it twice.

= Also send it over SRT | Better over Wi-Fi or for another computer, because it repeats what gets lost. One program at a time. | Off
= UDP port | Change it only when another program needs the number. | 9710
= Latency | How long it waits for lost parts. Take 500 ms for Wi-Fi. | 200 ms

## The browser sources

= Stream picture | What your stream shows, with the camera.
= Audience screen | What the people in the room see. {read:audience-page}
= Lyrics only | The words, with nothing behind them. Put it over a camera.
= New address key | Makes new addresses. OBS, vMix and the tablets must get the new ones.

## Control OBS from here

You change the scenes of OBS without leaving LeurCast. You need OBS 28 or newer. {read:obs-control}

1. In OBS, open Tools › WebSocket Server Settings and tick Enable WebSocket server.
2. In LeurCast, tick **OBS control**.
3. Type the password of OBS, and press **Save**.
4. Press **Test connection**.
5. Press **Add LeurCast to this scene**.

![OBS control](obs-control.webp)

= OBS control | Turns it on. | Off
= OBS computer | 127.0.0.1 means this computer. For another one, type its address. | 127.0.0.1
= WebSocket port | The same number as in OBS. | 4455
= Server password | OBS shows it under Show Connect Info. LeurCast keeps it locked away.
= LeurCast’s source name in OBS | How LeurCast is called there. | LeurCast
= Test connection | Tells you whether it works, or why not.
= Save changes | Shows after you changed something.
= Add LeurCast to this scene | Puts the picture of LeurCast into the scene that is on air.
= LeurCast source on/off | Shows LeurCast in that scene, or hides it.
= (The names of your scenes) | Click one to show it. **on air** is the one that people see.
= Transition | Only in Studio Mode of OBS: shows what is in the preview. There, one click prepares a scene, and two clicks show it.
= Start OBS stream / Stop OBS stream | The stream of OBS, not the one of LeurCast.
= Start OBS recording / Stop OBS recording | The recording of OBS.

## Control vMix from here

In vMix, turn on Settings › Web Controller. Then tick **vMix control** in LeurCast. {read:vmix}

= vMix control | Turns it on. | Off
= vMix computer | 127.0.0.1 means this computer. | 127.0.0.1
= Web Controller port | The same number as in vMix. | 8088
= User name (only if vMix asks) / Password | Leave them empty when vMix has none.
= LeurCast’s input name in vMix | How LeurCast is called there. | LeurCast
= Overlay channel | Which of the four overlays shows LeurCast over the camera. | Overlay 1
= Fade length | How long **Fade** takes. | 0.5 s
= Add LeurCast to vMix | Makes the input for you.
= LeurCast overlay on/off | Puts LeurCast over the picture, or takes it off.
= LeurCast to preview / LeurCast to program | Prepares LeurCast, or shows it at once on the whole picture.
= Cut / Fade | Changes the preview and the program, at once or softly.
= Fade to black | The picture goes black. Press again to bring it back.
= Start vMix stream / Stop vMix stream | The stream of vMix.
= Start vMix recording / Stop vMix recording | The recording of vMix.

## Buttons on a Stream Deck

A Stream Deck is a small box with buttons. It needs the program Companion on a computer, and Studio in LeurCast. {read:control-api}

1. Tick **Control API for Stream Deck and Companion**.
2. Press **Copy key**.
3. In Companion, add LeurCast. Type the address of this computer, the port and the key.
4. Drag a ready-made button to the place where you want it.

= Control API for Stream Deck and Companion | Turns it on. | Off
= Copy key | Copies the secret key.
= New key | Makes another key. Every old button stops working until it gets the new one.
= How to set up a button | For technicians: the addresses for devices without Companion.

> Keep the key like a password. Who has it, and is on your network, can change your screens.

## MIDI

With MIDI, a keyboard or a box with pads can change slides. You find it in {at:settings:playback}. It needs Studio. {read:midi}

1. Connect the device, and turn on **Use MIDI control**.
2. Press **Learn a new trigger**, and then press the key or the pad.
3. Choose what it does.
4. Press **Test**.

= Use MIDI control | Turns it on. The line under it names your devices. | Off
= Learn a new trigger | Waits for the key or pad that you press next.
= Device | Any device, or only this one.
= Action | Next slide, Go Live, black screen, or one of your macros.
= Test | Does it now. Take care during a service.
= Remove trigger | Deletes the line.

## Stage lights

LeurCast can call up light scenes over the network. You need a small box that speaks Art-Net or sACN, and Studio. The person who looks after the lights knows the numbers. It is in {at:settings:playback}. {read:lighting-dmx}

= Send DMX lighting | Turns it on. | Off
= Protocol | The language of the box: Art-Net or sACN. | Art-Net
= Node address | The address of the box. Empty sends it to all. | Empty
= Universe | The group of lights. | 0
= Add a scene | A new light scene.
= (The name) | Such as Worship or Sermon.
= (The channels) | Which light gets how much, for example 1=255, 2=128 or 10@50%.
= Try | Goes to this scene now. The lights in the room change.
= Blackout | All lights off.
= Fade for Try (seconds) | How slowly the light changes when you press **Try**.

To change the lights together with a slide, use a macro with the step **Lights (DMX scene)**. See “Live control”.
