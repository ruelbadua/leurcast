# Live control
id: live-control
about: Show something at once, run videos and web pages, and let steps run by themselves
covers: QuickShow, WebControls, WebLinkDialog, WebSlidePreview, Workspace, WorkHeader, ControlViews, TimelineControl, RecentList, Panels

“The LeurCast window” explains the live buttons one by one. This chapter is about what you do with them during a service, and about the tools for more than slides.

## What do I press now?

- The next slide: {key:next}, or the button on a presentation remote. {read:clicker}
- The next song or item: {key:nextItem}.
- The screen must be empty at once: {key:black}. Press it again to bring the slide back.
- Only the words must go, the picture stays: {key:clearText}.
- You must look for something, and the audience should see nothing of it: {key:freeze}. Press it again when you are ready.
- A verse or a song that is not in the service: show it, then press {key:returnToFlow} to go back. {read:back-to-service}
- Everything must go: {ui:ctl.endLive}. LeurCast asks first.

> Is something wrong on the screen? Press {key:black} first, and then look for the reason. Black is better than a mistake that everybody reads.

## Quick show

The button **Quick** at the bottom shows words, a photo or a video at once. You need no slide for it. {read:quick-show}

![Quick show](quick-show.webp)

1. Press **Quick** at the bottom of the window.
2. Choose **Text**, **Photo** or **Video**.
3. Type the words and press **Show live**, or pick a file. A file shows the moment you pick it.

= Words to show | What the audience reads. Ctrl+Enter shows it.
= Full screen / Lower third | The whole screen, or a strip at the bottom over what is live. | Full screen
= Text size | Small, Normal, Large or Huge. | Normal
= Background colour | The colour behind the words, or of the strip. | Dark blue
= Hide the lower third after | From 10 seconds to 5 minutes, or until you hide it. | Until I hide it
= Scroll across | The words move across the strip. | Off
= Show live | The audience sees it now.
= Hide lower third | Takes the strip away. It counts down when a time is set. | Hidden
= From the media library… | A photo or video you already have.
= From this computer… | One from a folder. It goes into the library as well.
= Photo fit | Whole photo, or Fill the screen. | Whole photo
= Loop | The video starts again when it ends. | Off
= (Shown recently) | The last six things. Click one to show it again. They are gone after you close LeurCast.

## The playback bar

It opens at the bottom while a video or a sound file is loaded.

![The playback bar while a video plays](playback-bar.webp)

= Play / Pause | Holds the video, and goes on.
= Restart | Goes back to the start and plays.
= Remove from screen / Stop | Takes the video off the screen, or ends the sound.
= Seek | The long line. Drag it to go to another place.
= Mute / Unmute | Turns its sound off and on. | On
= Volume | How loud it is. | Full
= Loop | Starts again when it ends. | Off
= Marker here | Adds a named place at this moment. {read:markers}
= Previous marker / Next marker | Jumps from marker to marker. You can also click a marker by its name.

Showing a slide takes the video away. When a video ends, LeurCast waits for you. In {at:settings:playback} you can let it go on by itself.

## Web pages

You add a web page with **Web content** in a service or a presentation. This needs Pro and the internet. {read:web-content}

### Before it is live

![A web page in LeurCast](web-page.webp)

You see the real page, and you can use it with the mouse. The audience does not see what you do here.

= Put in Preview | Selects this page, ready for {ui:ctl.goLive}.
= Edit link | Another address. {read:web-edit-link}
= Turn the preview sound on / Turn the preview sound off | Its sound on this computer only. | Off
= Reload the preview | Loads the page again.
= Use the page with the mouse | Off: the page is only a picture, and a click does nothing on it. | On
= Control the audience screen | Works only while the page is live. You then click and scroll on the page the audience sees. They see no mouse pointer. Press it again to stop. {read:web-steer}

### While it is live

These buttons are in the right column, under the live picture. They act on the page the audience sees.

= Mute the page / Turn the page sound on | The sound of the page. | On
= Reload the page | Loads it again for the audience.
= Page back / Page forward | As in a web browser.
= Previous on the page / Next on the page | The arrow keys of the page, for example for Canva or Google Slides.
= Scroll up / Scroll down | Moves the page.
= Play the video on the page / Pause the video on the page | For a video on the page.
= Control the page with the mouse and keyboard | Opens a small live picture of the page. Click and scroll in it.
= Stop controlling the page | Closes that picture.

{ui:ctl.next} and {ui:ctl.previous} also turn the slides of a slide show on a page. After its last slide, {ui:ctl.next} goes on with your service. {ui:ctl.previous} from the next slide brings the page back where you left it.

### Change the address

= New web address | Paste the link you would share. It must start with https.
= Save link | Keeps it. A page that is live changes at once.

## Macros: several steps with one button

A macro does a list of things for you. For example “Sermon”: go to the stage layout for notes, fade the music out and hide all messages. You make macros in {at:control:macros}. Running them needs Studio.

![A macro with three steps](macros.webp)

1. Press **New macro** and give it a name.
2. Choose what to do, and what with. Press **Add step**.
3. Add more steps. They run from top to bottom.
4. Try it in Rehearsal. {read:rehearsal}

= New macro | Makes an empty one.
= Macro name | Shows on its button.
= Colour | The colour of its button. | Blue
= What to do | The kind of step. See the list below.
= Add step | Puts it at the end of the list. A macro has 30 steps at most.
= Move up / Move down / Remove step | Changes the list.
= Run / Run now | Does all steps now. The audience can see it.
= Cancel waiting steps | Stops steps that still wait.
= Delete | Asks first, and says how many slides use it.

Once you have a macro, its button stands in a strip at the bottom of the window. You can also run it from a slide, a timeline, a phone or the schedule. {read:schedule}

### What a step can do

= Black screen / Freeze output / Clear | The same as the live buttons.
= Timer / Message / Prop | Starts a timer, or shows or hides a message or an addition over the slides.
= Hide all messages and props | Takes them all off the screens.
= Apply a look | See “Looks” below.
= Audio | Plays, pauses, stops or fades the background music.
= Stage layout / Transition | Another layout for the stage screen, or how the next slides arrive.
= Streaming / Recording | Starts or stops it.
= Camera / Switch camera / Camera position / Saved camera layout | Where the camera shows, and which one.
= Stream transition (saved) | How the pictures of the stream change.
= Lights (DMX scene) | A scene of your lights. **Fade seconds** is how long it takes.
= vMix / OBS | A command for the program on your streaming computer. For OBS you may need a name in **OBS scene**.
= Wait | Waits before the next step, up to 60 seconds.

### Run a macro from a slide

= Cue: run a macro when this slide goes live | Under the details of a slide, on the right. Choose the macro. It runs each time the slide goes live. | None

You see this only after you made a macro.

## Looks

A look remembers how the screens are set: the additions over the slides, the stage layout, the camera layout and the transition. One press brings all of it back. You find them in {at:control:looks}. Applying one needs Studio. {read:looks}

1. Set the screens the way you want them.
2. Press **Save the current screen as a look**.
3. Give it a name.

= Save the current screen as a look | Makes a look from what is on now.
= Look name | The name in the list.
= Apply / Apply now | Sets the screens like this.
= (Props showing in this look) | Tick the additions that belong to it.
= Hide all messages | Takes messages away when you apply it. | Off
= Stage layout | Which one, or Leave as it is.
= Camera layout in this look | Where the camera shows. | Leave as it is
= Where the look's camera layout applies | The stream, the projector or both. | The stream
= Transition | How slides arrive, or Leave as it is.
= Transition length (ms) | 1000 is one second. Empty: it stays as it is.
= Delete | Asks first.

## A timeline: slides that change with the music

A timeline remembers when each slide came. It then changes the slides by itself. It is made for a song with a recorded track, which always has the same speed. Playing and recording it needs Studio. {read:timeline-cues}

1. Open the service, and click a slide of the song.
2. Press **Record timing** at the bottom of the right column.
3. Show the first slide when the music starts.
4. Press {key:next} at each change.
5. Press **Stop and save**.

From now on it starts when the first slide of the song goes live.

= Timeline | Opens the list of times. It says how many there are. | None
= Play / Stop | Starts it now, or stops it. You can go on by hand at any time.
= Record timing | Remembers when you change the slides.
= Stop and save / Cancel | Keeps the recording, or throws it away.
= Add a cue | One more time, to type yourself. Choose beside it: Next slide, or a macro.
= Clear | Takes all times away.

> With a live band the speed is never the same. Change the slides by hand then.

## Scratch slides

Slides for a quick test, outside your songs and services. They are in {at:scratch}, and they stay there until you delete them.

= New slide text | The words.
= Background color | The colour behind them. | Dark blue
= Add slide | Makes the slide. Click it to select it, double-click it to show it.
= Text | On the right: changes the words of the selected slide. If it is live, press {ui:ctl.goLive} to show the change.
= Duplicate | A copy.
= Delete | Asks first. If it is live, the audience still sees it.

## Recently used

In {at:recent} you find the songs and services you opened last. Click one to open it. The audience sees nothing of that.

## Common mistakes

- The words are there, but the audience sees black: {key:black} is on. Look at the sign at the top.
- Nothing changes on the screen: {key:freeze} is on.
- A web page stays empty: is there internet? Press **Reload the page**. Some pages do not allow it to be shown inside another program.
- A macro did nothing: read the message at the bottom. A step may need something that is not set up yet.
- A lower third stays: press **Quick**, and then **Hide lower third**.
