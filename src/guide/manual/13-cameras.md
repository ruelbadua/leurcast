# Cameras
id: using-cameras
about: Connect a camera, choose where its picture shows, switch between cameras and move them
covers: CameraViews, AddCameraDialog, CameraPictures, TwoCameraCheck

LeurCast shows a webcam, a USB camera, or a bigger camera on a capture card. The picture can go to the live stream, to the projector, or to both. You decide it for each one.

You set the camera up once, in {at:control:camera}. During the service, you work with the small **Camera** button at the bottom.

> The settings on this page change what people see at once, also during a stream. Try new things before the service.

## Set up a camera

![The camera page](cameras.webp)

1. Connect the camera to the computer, and switch it on.
2. Open {at:control:camera}.
3. Choose it under **Camera or capture card**. The picture shows on the left.
4. No names in the list? Press **Allow camera access**.
5. Under **On the stream, recording and web pages**, choose where the camera shows.

No picture? Close other programs that use the camera, for example a video call. Most cameras can work for only one program at a time.

= Camera or capture card | The camera in use. | This computer’s default camera
= Look for cameras again | Reads the list again, after you connect one.
= Allow camera access | Lets LeurCast use the camera. It shows only while the names are hidden.
= Size | How sharp the picture is: 480p, 720p or 1080p. More needs a stronger computer. | 720p
= Frames per second | How smooth movement looks: 24, 25, 30 or 60. | 30
= Mirror the picture | Turns left and right around, like a mirror. | Off
= Show the camera in the Live monitor, as the projector shows it | Turn it off if the computer is slow. {read:camera-preview} | On

The camera is switched on only while something shows it. The sound of the stream does not come from here: you choose it in “Streaming and recording”.

## Where the camera shows

There are two parts with the same choices. **On the projector** is for the people in the room. **On the stream, recording and web pages** is for the people at home. Click one of the small pictures:

= Slides only (no camera) | Only your slides. | This one, for both
= Camera only | The camera fills the picture. Your slides do not show.
= Camera in a corner over the slides | The slides are big, the camera is small.
= Slides in a corner over the camera | The camera is big, the slides are small. {read:slides-corner}
= Side by side | The slides and the camera share the picture.
= Two equal pictures on a background | Two pictures of the same size, next to each other.
= Words over the camera | The camera fills the picture, and the words of songs and Bible verses stand over it.

Then set the details. You see only the ones your choice needs.

= Corner | Top left, Top right, Bottom left or Bottom right. | Bottom right
= Size | How big the small picture is, from 15 to 60 percent of the width. | 28
= Camera on the | The left or the right side. | Right
= Share of the width for the camera | How much room it gets next to the slides, from 25 to 75 percent. | 40

### Two equal pictures

= The other picture | What stands beside the camera: the slides, or a second camera. Two cameras need the check below first. | The slides
= Size of both pictures | How much of the width they take together, from 50 to 100 percent. | 94
= Space between them | The gap in the middle, from 0 to 10 percent. | 3
= Up and down | 0 is at the top, 50 in the middle, 100 at the bottom. | 50
= Background | What you see around them: a color, a blend, a picture, a video or a moving background. | A dark blue blend
= Reset | Puts the places back as they were at the start.

> For the stream, the page {ui:mod.streamLayout} shows the same choices with a live picture, and nothing changes until you press a button. See “The picture of the stream”.

## Several cameras

You can give up to four cameras a name, and change between them with one click. {read:cameras}

1. Choose the first camera under **Camera or capture card**.
2. Type its name in **Camera name**, for example Pulpit.
3. Press **Save the chosen camera**.
4. Do the same with the next camera.

= Camera name | A name that everybody understands: Pulpit, Band, Whole room.
= Save the chosen camera | Adds the camera that is chosen above. Mirroring is remembered with it.
= Use / In use | Changes to this camera now. The projector and the stream both follow.
= Remove | Takes the name out of the list. The camera itself keeps working.

### Two cameras at once

Two cameras side by side are hard work for a computer. This check shows if yours can do it. The box shows when at least two cameras have a name.

= First camera / Second camera | The two that you want to show together.
= Run the check | Opens the first camera alone, then both. It measures how smooth they are. Below, it tells you the result.

> Run it on the church computer, with the real cameras. It is best while the stream is running.

## Switch cameras during the service

![The camera panel](camera-panel.webp)

Press **Camera** at the bottom of the window. The button shows when a camera is set up. {read:cameras}

= Which output to change | What your clicks change: the stream, the projector, or both. | the stream
= Show pictures / Hide pictures | Small live pictures of every camera, so you see one before you use it.
= (Pulpit, Band…) | Your cameras. A red border marks the one in use.
= (Projector: Slides, Stream: Corner) | What each one shows now. Click it to change that one.
= Camera off | Takes the camera away from the one you are not changing. It shows only when a camera is still there.
= (Slides, Camera, Corner, Slides in corner, Side by side, Equal, Words on camera) | The same choices as on the camera page, with short names.
= Saved | Layouts that you saved yourself. You make them on {ui:mod.streamLayout}.
= Position | Moves the small picture to another corner at once.

In the live pictures, a click chooses that camera. **Full picture** also makes it fill the picture. The marks say **STREAM** or **PROJECTOR** where people see it now, and **CHOSEN** for the camera that comes next.

> Look at the word beside **Camera on** first. If it says the projector, you change what the people in the room see.

## Green screen

The person stands in front of a green or blue cloth, and your slides show behind them. {read:green-screen}

1. Tick **Green screen**.
2. Choose the color of your cloth.
3. Move **Amount removed** until the cloth is gone, but the person is whole.
4. Choose **Camera only** for the stream. The slides now show behind the person.

= Green screen | Takes one color out of the picture. | Off
= Screen colour | The color to take out. Click the small box to choose your own. | Green
= Green / Blue | The usual colors of such a cloth.
= Amount removed | More takes out more shades of that color. | 40
= Soft edge | Makes the edge around the person softer. | 10
= Remove green glow | Takes away the green light on skin and hair. | 30

> Light the cloth evenly, and stand a step away from it.

## Cameras that move

A PTZ camera can turn and zoom by itself. You move it from here, from the camera panel and from a phone. This needs Studio. {read:ptz}

1. Under **Moving the camera (PTZ)**, choose how it is connected.
2. For a camera on the network, type its address. You find it in the menu of the camera.
3. Hold an arrow. The camera moves until you let go.
4. Point it at the pulpit, type a name and press **Save this position**.

= Off / Network PTZ camera (VISCA over IP) / USB camera with pan, tilt and zoom | How the camera is connected. | Off
= Camera address / PTZ camera address | The number of the camera in your network, such as 192.168.1.88.
= Connection / PTZ connection | The way it listens. The manual of the camera says which one. | UDP 52381 (Sony and most)
= Speed / PTZ speed | From 1, very slow, to 24.
= (Arrows, + and −) | Turn the camera and zoom. Hold the button, and let go to stop.
= Home position | Back to the middle.
= Position name / Save this position | Remembers where the camera looks now, up to 16 places.
= (Pulpit, Choir…) | Your saved places. One click brings the camera there.

Slow movements look calm. Move the camera while another one is on the stream, if you have two.

## A camera as an item of the service

You can also put a camera into a service or a presentation, like a slide. It then fills the audience screen when its turn comes. Press **Add** above the slides, and then **Camera**. {read:add-camera}

![Adding a camera to the service](add-camera.webp)

= Camera | Which camera to show.
= Name | The name in your list, such as Children on stage.
= Mirror the picture | Turns left and right around. | Off
= Use the camera’s sound | Plays the microphone of the camera in the room. | Off
= Start muted | The sound waits until you press **Camera sound** at the bottom. This is safer: a microphone near loudspeakers can whistle. | On
= Add camera | Puts it into the service or the presentation.
