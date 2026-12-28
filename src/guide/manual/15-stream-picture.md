# The picture of the stream
id: stream-picture
about: What the people at home see: the camera, backgrounds, a logo, and scenes before the service
covers: StreamingWorkspace, StreamLayout, StreamLayoutView, StreamProgramBar, StreamScenes, Presets

At the start, the stream shows the same slides as the audience screen. On the page {ui:mod.streamLayout}, you can change that. The people in the room never see these changes.

What you set here also counts for your recordings, and for the page for OBS and vMix.

![The page for the stream](stream-page.webp)

## Arrange the camera

On the left, you try something first. The stream changes only when you press **Apply to the stream**.

1. Open {ui:mod.streamLayout}.
2. Click one of the small pictures under **Camera on the stream**.
3. Change its size and place. “Cameras” explains each setting.
4. Look at the live picture. A yellow border means: only you see it.
5. Press **Apply to the stream**.

= Apply to the stream | Now your viewers see it.
= Back to what is on the stream | Forgets your changes.
= Show the diagram / Show the live picture | Simple boxes, or the real camera and slide.

### Camera layouts with a name

Save the layouts that you use every week. You find them again in the camera panel at the bottom, and on the phone. {read:cameras}

= Save this layout | Keeps the layout above, up to 24. Then type a good name, such as Sermon.
= Load | Brings it back, so you can look at it. Press **Apply to the stream** to use it.
= Save the layout above over this one | Changes the saved layout. It asks first.
= Name of the saved camera layout | Click the name to change it.

## Show something else on the stream

The part **The stream now** decides what the stream follows. You find it also under the Live monitor.

![The controls of the stream](stream-bar.webp)

= {ui:ui.sendToStream} | Shows the slide in Preview on the stream only. The people in the room see no change.
= Follow audience | The stream shows the audience screen again.
= Countdown on the stream | Shows the countdown, only for the people at home.
= The stream's own content to black and back | Makes only the stream black. It shows while the stream has its own picture.

The words at the top always tell you where you are: **Stream follows audience**, or for example **Stream: own content** in yellow.

> Press **Follow audience** when the service starts. Or your viewers keep looking at your announcement.

If you send a video, it has its own buttons:

= Play the stream's video / Pause the stream's video | Only on the stream.
= From the start | Plays it again from the beginning.
= Loop | Plays it again and again.

## How one picture changes to the next

= Stream transition | Used when the camera comes or goes, or the layout changes. | Crossfade
= (Crossfade) | The new picture fades in over the old one.
= (Move) | The camera and the slides glide to their new places.
= (Fade through black) | Dark for a moment, then the new picture.
= (Cut) | At once.
= (Slide, Wipe, Zoom) | The old picture slides away, is wiped away, or grows and fades.
= Stream transition length | From 250 ms to 3 s. | 500 ms
= Save this transition | Keeps the transition with a name. It is then a small button here. One click uses it.

On the page {ui:mod.streamLayout}, the card **Saved transitions** has the whole list. Soft, Quick and Glide are there from the start. You can keep up to 24.

= Name of the saved transition / Effect / Length | Click and change them.
= Use | Makes it the transition of the stream.
= Save the stream bar’s transition | Adds the one that you use now.

## A background, a logo and words

A stream layout puts your slides and camera into a box, with something nice around it. You can save up to 20. Press **Edit stream layouts**, or **Layout** above the monitor.

![The editor for a stream layout](stream-layout.webp)

1. Press **New** and type a name.
2. Drag the box **Program** to its place. Pull its corner to make it smaller.
3. Press **Background** and choose a color or a picture.
4. Press **Logo or picture**, or **Words**, to add something.
5. Tick **Use this layout on the stream** and press **Save layout**.

= Saved layouts | Choose the one that you want to change.
= Layout name | Such as Sermon or Worship.
= New / Duplicate | An empty layout, or a copy of this one.
= Delete this layout | Takes it out. At least one stays.
= Use this layout on the stream | Off: the stream has no layout, and your slides fill the picture. | Off
= Save layout | Nothing changes until you press it. **Cancel** forgets your changes.
= Stream layout in use | A list above the monitor. Change to another layout there, or choose **Layout: off**.

### The background

= Kind | One color, two colors, a picture, a video or a moving background.
= Colour / Second colour / Direction | For a color, or a blend of two.
= Darken | Makes a picture or a video darker, up to 80 percent.

### Your program

**Program** is everything that the stream shows: slides, camera, videos and countdown.

= Program size | From 20 to 100 percent.
= Full / Left / Centre / Right | Ready-made places.
= Rounded corners | Makes the corners round.
= Border / Border colour | A line around the box.
= Shadow | A soft shadow behind it.

### Logos and words

Each picture or text is a layer. There can be up to 12. The last one in the list is on top.

= Hide / Show | Hides a layer without deleting it.
= Move up / Move down | Which one is on top.
= Remove | Deletes the layer.
= Layer name | Helps you find it in the list.
= Layer picture | From your media library. Add the logo there first.
= Fit | Shows the whole picture, or fills the box. | Whole picture
= Words | Your text. Type {time}, {date} or {church}, and LeurCast fills it in.
= Font / Text size / Text colour / Align / Bold | How the words look.
= Plate / Plate colour | A colored box behind the words, so you can read them.
= See-through | More lets you see what is behind. | 0

## Scenes before the service

A scene is a list that plays again and again on the stream: a countdown, a video, your announcements. In the room, the screen can show something else. {read:stream-scenes}

![The editor for scenes](stream-scenes.webp)

1. Press **Edit scenes**, then **New scene**. Type a name.
2. Add what you need with the buttons at the bottom.
3. Set how many seconds each step stays.
4. Tick the line about the countdown, if the scene should end by itself.
5. Press **Save scenes**.

= Scene name / New scene / Copy / Delete | You can have up to 20 scenes. **Cancel** brings back a scene that you deleted by mistake.
= When the countdown reaches zero, stop the scene and let the stream follow the audience screen | The service starts, and your viewers see it without a click.
= Stream layout while it plays / When it ends | Changes the layout with the scene. | Leave as it is
= Countdown | Shows the countdown for some seconds. | 30 s
= Video | Plays a video to its end. **Times the video plays** goes up to 20. | 1 time
= Picture | Shows one picture. | 10 s
= Motion loop | Shows a moving background. | 30 s
= Slides / Seconds on each slide | Shows a presentation, for example your announcements. | 8 s for each slide
= Earlier / Later | Moves a step up or down in the list.
= Transition into this step / Length of the transition | How the picture changes at this step, and how long it takes. | The stream's own

Now play it. The list is above {ui:ui.sendToStream}.

= Pre-service scene | Choose the scene.
= Play | Starts it, on the stream only.
= Stop | Ends the scene. The stream keeps the last picture until you press **Follow audience**.
= Pre-service scenes | The small button with the gear opens the editor.

> Start the stream ten minutes early with a scene. People who come early then see that they are in the right place.
