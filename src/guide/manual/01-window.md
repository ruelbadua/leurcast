# The LeurCast window
id: window
about: The bars, the columns and the live buttons that are the same on every page
covers: TopBar, ControlBar, Monitors, UpNext, StageQuickSwitch, ModuleBar, StickyNotes, SidebarFold, serviceMode, FloatingTools, Operator

Everything in LeurCast happens in one window. The bars and the right column stay where they are while the middle changes, so the live buttons are always in the same place.

![The window, with its five parts](window.webp)

1. The bar at the top: search, the screens, the stream, settings and help.
2. The pages: Playlists, Presentations, Songs, Bible, media and the layouts.
3. The list on the left: the songs, services or presentations of this page.
4. The middle: the slides of what is open. The right column shows what is live and what comes next.
5. The bar at the bottom: Next, {ui:ctl.goLive}, {ui:ctl.black} and the quick panels.

> Clicking never shows anything to the audience, with one exception: a verse in {at:bible} goes live with one click. Everywhere else a click only selects, and {key:goLive} or a double-click on a slide shows it.

## The live buttons

These are at the bottom of the window, on every page. {show:show-end-live}

![The bar at the bottom while a song is live: its left half, and under it its right half](bottom-bar.webp)

= {ui:ctl.previous} | Goes one slide back. While a slide is live, the audience goes back too. Key: {key:previous}.
= {ui:ctl.next} | Goes one slide on. While a slide is live, the audience goes on too. Key: {key:next}.
= Previous service item / Next service item | The double arrows, on the page {ui:nav.playlists}. They jump to another item of the service. Keys: {key:prevItem} and {key:nextItem}.
= {ui:ctl.goLive} | Shows the selected slide on the audience screen. Key: {key:goLive}. | Nothing is live
= {ui:ctl.show} | Takes the place of {ui:ctl.goLive} while something is live and you have selected another slide. It shows that slide. Key: {key:goLive}. | Hidden
= {ui:ctl.endLive} | Takes everything off the audience screen. LeurCast asks first. Key: {key:clearAll}. | Hidden
= {ui:ctl.cut} | The lightning button. Shows the selected slide at once, without a transition. Key: {key:goLiveCut}.
= Back | Shows after you left a live service, for example for a Bible verse. It opens the service again and shows the slide where you were. Key: {key:returnToFlow}. {read:back-to-service} | Hidden
= {ui:ctl.clearBackground} | Takes the picture or video behind the words away. The words stay.
= {ui:ctl.clearText} | Takes the words away. The background stays. To bring them back, press **Show the words again** in the right column, or show any slide. Key: {key:clearText}.
= {ui:ctl.freeze} / {ui:ctl.unfreeze} | Holds the audience screen as it is, while you change slides and prepare. Press it again to let the screen follow. Key: {key:freeze}. | Off
= Camera sound | Lets the audience hear the camera that is live, or mutes it. | Shows only while a slide with a camera and its sound is live
= {ui:ctl.black} / {ui:ctl.blackOn} | Covers the audience screen with black. Press it again to bring the slide back. Key: {key:black}. | Off

> When the window is narrow, some buttons show only their picture. Hold the mouse over one to read its name.

### Zoom and transition

The button with the sliders opens a small menu. It shows the transition in use, and the zoom while you zoom.

= {ui:ctl.zoomOut} / {ui:ctl.zoomIn} | Makes the live slide smaller or larger, 5% at a time, from 100% to 200%. Drag the live picture in the right column to choose the part that shows. The next slide starts at 100% again. | 100%
= {ui:ctl.resetZoom} | Goes back to the whole slide at once. | Hidden
= {ui:ctl.transition} | How the next slide arrives: Cut, Dissolve, Fade, Push, Rise, Zoom, Wipe, Cover, Drop, Circle, Push back, Lift, Curtain or Diagonal. A slide with its own transition keeps it. | Dissolve
= Transition length | How long it takes, from 0.15 to 3 seconds. Each transition remembers its own length. Hidden for Cut, which takes no time. | 0.4 s

Dissolve or Fade is calm and suits songs. Cut is best for a slide that must be there at once.

### The quick panels

They open above the bar and close with **Close (Esc)**. The slides stay in view behind them.

= Quick | Shows words, a photo or a video at once, without making a slide. {read:quick-show}
= {ui:ui.timers} | Starts and stops the timers, the countdown and short messages. {read:floating-tools}
= {ui:ui.chat} | Messages with the phones of the team, and to the stage and the audience. Its tabs are **Phones (team)** and **Viewers (online)**.
= {ui:ui.mic} | Chooses the microphone for the stream and the recordings, and shows its level.

## The pages

The second bar opens the pages. What you had open on a page is still there when you come back.

= {ui:nav.playlists} | Your services: what comes in which order.
= {ui:nav.presentations} | Your own slides, and PowerPoint and PDF files. {read:presentations}
= {ui:nav.songs} | The song library.
= {ui:nav.bible} | Find a verse and show it.
= {ui:nav.media} | Pictures, videos, audio and backgrounds. The arrow opens a menu with each kind, and {ui:mod.motion}.
= {ui:mod.overlays} | The countdown, timers, messages, small additions over the slides, and the schedule.
= {ui:mod.audienceLayout} / {ui:mod.stageLayout} / {ui:mod.streamLayout} | How the audience screen, the stage screen and the live stream look.
= {ui:top.helpHere} | The question mark. Opens Help with the topics of the page you are on.
= {ui:mod.more} | The pages you need less often: {ui:nav.scratch}, {ui:nav.announcements}, {ui:nav.themes}, {ui:nav.control} and {ui:nav.recent}.
= Choose buttons… | In the menu {ui:mod.more}: which pages show in the bar, and in which order. It opens {at:settings:appearance}.
= Hide this button / Show all buttons | Right-click a page in the bar to hide it, or to bring all of them back.

## The bar at the top

![The bar at the top: its left half, and under it its right half](top-bar.webp)

= Prepare | You can build and change everything. | On
= Service | Locks editing, so nothing changes by accident during worship. The live buttons, screens, stream, timers and chat work as usual. {read:service-mode} | Off
= (Green tick) | Everything is saved. LeurCast saves by itself. It says {ui:top.saving} or {ui:top.unsaved} while it is busy.
= {ui:top.search} | Finds songs, presentations, services and media files, and opens a Bible verse, for example John 3:16. Choose with the arrow keys and press Enter.
= {ui:top.playlist} | Opens a service from any page.
= {ui:mod.audience} | Opens or closes the audience screen. The button is filled while it is open. | Closed
= {ui:mod.stage} | Opens or closes the stage screen, for the people on the platform. | Closed
= Screen 2 | Opens or closes a second audience screen, for example in the lobby. Choose its display in {at:settings:displays}. Needs Pro. | Closed
= {ui:top.exitFullscreen} / {ui:top.returnFullscreen} | Beside {ui:mod.audience} while that screen is open. Takes it out of full screen, or puts it back. | Hidden
= {ui:top.stageExitFull} / {ui:top.stageFull} | The same for the stage screen. | Hidden
= Second screen: leave full screen / Second screen: full screen | The same for Screen 2. | Hidden
= New sticky note | A note for yourself, over the window. Nobody else sees it.
= Background music | Plays music under the service. Needs Pro. {read:background-music}
= Remote: phone remote and OBS | The addresses and the PIN for phones, stage tablets, OBS and vMix.
= {ui:top.rehearsal} | Practise with everything, while the real screens and the stream stay as they are. {read:rehearsal} | Off
= {ui:banner.stageToo} | In the bar that shows during a rehearsal. The stage display follows you, with the planned times, for the speaker and the band. The audience and the stream see nothing. | Off
= {ui:top.rehearsalOn} / Exit rehearsal | Ends the practice. What the screens really show comes back. | Hidden
= Start stream / Stop stream | Starts and stops the live stream. Set it up first in {at:control:stream}. Needs Studio. | Off
= (Off air, LIVE) | A sign, not a button: {ui:live.clear}, {ui:live.live}, {ui:live.black}, {ui:live.frozen} or {ui:live.test}.
= {ui:top.undo} / {ui:top.redo} | Takes back the last change of a song or presentation, or does it again. Keys: {key:undo} and {key:redo}.
= {ui:top.settings} | The gear: **Settings…**, **Backup & import…** and **Application and updates…**.
= {ui:top.help} | The angel: help topics, the handbook, this manual, tutorials, keyboard shortcuts, the tour, the setup checklist, what is new and your licence.

> LeurCast starts in the mode you used last. Can you not edit something? Look here first: it may be in Service.

## The right column

It shows what matters during a service, from top to bottom. {show:monitors}

![The right column](right-column.webp)

= (The live picture) | What the audience sees now. Red edge: live. Yellow edge: rehearsal. While you zoom, drag the picture to choose the part that shows.
= {ui:ctl.black} | The same as at the bottom of the window.
= Hide the words / Show the words again | Takes the words away and brings them back. The background stays.
= Hide the right column | Gives the slides more room.
= Show Live, Up next and the properties | On the narrow strip that is left: brings the column back. | Hidden
= Auto | The stage screen picks its layout by what is live: lyrics, slides, sermon notes and so on. | On
= (Lyrics, Full song, Chords…) | Holds one stage layout. That turns Auto off. {read:stage-quick}
= Choose the stage layout buttons | Which layouts show here.
= (Stream follows audience) | The controls of the live stream: its layout, transition and scenes. They get their own chapter later. {read:stream-scenes}
= Up next | What comes next in the service or the song. Click a line to look at it, double-click to show it. Drag a line to move it. Click the title to fold the list.
= Go live with this | The small arrow on a line. Shows that item at once.

Below that are the details of what you selected. What you can change there is in the chapter of each page.

Drag the edge of the column to make it wider or narrower. A double-click on the edge puts it back.

## The list on the left

= Hide the list / Show the list | Folds the list away and brings it back. The slides get the room.
= (The edge of the list) | Drag it to make the list wider. Double-click it to put it back.

## The large arrows over the slides

They do the same as {ui:ctl.previous} and {ui:ctl.next}, and show where you are, for example 2 / 7. Drag the dots to move them anywhere over the slides. A double-click on the dots puts them back at the bottom.

= Previous slide / Next slide | Moves one slide. While you are live, the audience moves too.

## Sticky notes

Notes for yourself: “The youth sing after the offering.” They are saved by themselves and are never on a screen, the stream or a phone.

= Note text | Type here. The first line is the name of the note when it is folded.
= Note colour | Six colours, to tell notes apart. | Yellow
= New note | One more note.
= Pin in place / Unpin (let it move) | Keeps the note where it is, so it cannot be dragged away by accident. | Not pinned
= Fold the note | Makes it a small tab. Click the tab to open it.
= Delete the note | Asks first when there are words on it.

Drag a note by its top. Drag its corner to make it larger.

## When something is not where you expect

- A button is missing: it may be hidden. {at:settings:appearance} › Screen layout brings it back.
- Nothing can be changed: the switch at the top left is on Service.
- The audience sees nothing: look at the sign at the top. {ui:live.black} or {ui:live.frozen} says why. {read:blank}
- The right column or the list is gone: click the narrow strip at the edge.
