# Screens and stage
id: screens
about: The audience screen, the stage screen, and every other projector, TV or LED wall
covers: ScreenPanel, AudienceEditor, StageEditor, EditorShell, ExtraOutputsEditor, Output2Editor, OutputMappingCards, CanvasGuides, BackgroundFields

LeurCast can fill several screens at the same time. Each one has its own job.

= {ui:mod.audience} | The main projector or TV. Everyone in the room sees it. {read:audience}
= {ui:mod.stage} | For the people on the platform: the words, what comes next, notes, a clock and messages. {read:stage}
= Screen 2 | A second audience screen, for example in the lobby. Needs Pro. {read:second-screen}
= Extra Outputs | Up to four more screens or LED walls. Needs Pro. {read:extra-outputs}

You open and close the first three with the buttons at the top of the window. How each one looks, you set on the pages {ui:mod.audienceLayout} and {ui:mod.stageLayout}.

> With only one display, a screen opens in a window. It then does not cover your own work.

## Set up the projector

1. Connect the projector to the computer and switch it on.
2. In Windows, press the Windows key and P, and choose Extend.
3. Press {ui:mod.audience} at the top. The screen fills the projector by itself.
4. Wrong display? Open {ui:mod.audienceLayout} and choose the right one under **Show it on**.
5. Press **Test pattern**. All four edges must be visible on the wall. Press it again to hide it.

{try:screens}

## The card of a screen

![The page for the audience screen](screens.webp)

The pages {ui:mod.audienceLayout} and {ui:mod.stageLayout} start with this card.

= Rename this screen | Click the name to type your own, for example Main projector. Empty: it is called by its job. {read:screen-names}
= Open / Close | Opens or closes the screen. The words beside it say where it shows.
= Identify | Shows the name on that screen for a moment, so you see which one it is. The screen must be open.
= Show it on | The display for this screen. | Automatic
= Refresh | Looks for displays again, after you connect one.
= Move to a window / Go full screen | Shows while the screen is open and you have more than one display.
= Test pattern / Hide test pattern | Lines and edges to set up the projector. The audience sees it. {ui:ctl.goLive} removes it too. | Off
= Display settings… | Opens {at:settings:displays}.

A yellow line under the card says when something is wrong, for example when a display is not connected any more.

## The audience layout editor

This is where the words, the song credit, the logo and your props stand. On {ui:mod.audienceLayout}, press **Edit the audience layout**. {read:audience-editor}

![The audience layout editor](audience-editor.webp)

1. Click what you want to place, on the left.
2. Drag its box on the picture. Drag a corner or a side to change its size.
3. Set the details on the right. Everything is saved while you work.

- Shift keeps the shape while you change the size. Alt changes it from the middle.
- The arrow keys move the box a little. With Shift, they move it more.

It counts for songs and text slides, on the audience screen, on Screen 2 and on the page for OBS and vMix. Presentations and Bible slides keep their own places.

= Guides | Lines for the safe edges and the middle. They show only here. | Off
= Left / Top / Wide / High | The exact place and size, in percent of the screen.
= Reset the layout | Puts the words, the credit and the logo back. It asks first. Your props stay where they are.
= Open screen / Close screen | Opens or closes the real screen from here.

### Lyrics and text

= Lyrics and text | Where the words of songs and text slides stand. Their size comes from the song or its theme. | Whole screen
= (Whole screen, Lower third, Upper third, Middle band, Left half, Right half) | Ready-made places. Choose one, then move it if you like.

### The song credit

= Song credit (CCLI) | The line with the author and the copyright.
= Show it on | Never, First slide, Last slide, First and last, or Every slide.
= Text size | From 50 to 200 percent. | 100
= Along the bottom / Place it myself | The usual place, or a box that you drag. | Along the bottom

### The logo

= Logo | A small picture of your church that stays over every slide. {ui:ctl.black} hides it. {read:logo}
= Choose an image… | Picks it from your media library, and switches it on. Later the button says **Change** with its name.
= Show the logo on the audience screen | Off, until you choose an image. | Off
= Size (of the screen width) | From 3 to 40 percent. | 12
= Opacity | Lower lets more of the slide show through. From 10 to 100 percent. | 80
= Snap to a corner | Puts it neatly in a corner. Or drag it anywhere. | Bottom right
= Also on the stage display | Shows it to the people on the platform too. | Off

Your props also stand in the list on the left. You make them in {at:overlays:props}. See “Timers and messages”.

## The stage screen

The stage screen helps the people on the platform. The audience never sees it. Open it with {ui:mod.stage} at the top. A tablet can show it too. {read:stage-qr}

### Which layout shows

A layout says which boxes stand on the stage screen. Normally LeurCast chooses it by what is live. {read:stage-auto}

= Switch the layout by itself | The stage follows what is live. Under the live picture at the right, this is the button **Auto**. | On
= (Songs, PowerPoint, Pictures, Videos, Bible, text and the rest…) | The layout for each kind of slide.

You can also hold one layout with the buttons under the live picture. {read:stage-quick}

These layouts are ready to use:

- Lyrics and next slide. The usual one for songs.
- Current lyrics, large. Only the words, as large as possible.
- Band cues. Lyrics, next slide, timer and clock.
- Lyrics with presenter notes, and Presenter notes.
- Chords over the words.
- Full song in two columns.
- Slides and PowerPoint with speaker notes.
- Sermon notes, with the clock and the timer.
- Framed: each box has an edge and a name. Also with notes, or with the live screen. {read:stage-framed}

### Send a message to the stage

On {ui:mod.stageLayout}, press **Edit the stage layout**. The messages are at the left.

![The stage layout editor](stage-editor.webp)

= Custom text message | Type up to 200 letters. Only the stage sees it.
= Message size | From 60 to 200 percent. | 100
= Send to Stage Display | Shows it. It stays until you press **Clear**.
= Clear | Takes it away.
= (Quick messages) | One click shows one, and one more click hides it. Press **Next song**, **Prayer time** or **Wrap up** below to add one. It hides by itself after 15 seconds.

> During a service, {ui:ui.chat} at the bottom is faster. See “Timers and messages”.

### Make your own stage layout

The ready layouts cannot change. You always work on a copy, so nothing can break.

1. Click the layout that is closest to what you want.
2. Press **Edit a copy**.
3. Drag the boxes, or change them at the right.
4. Add more with the buttons above the picture, for example **Clock**.
5. Choose your layout under **Switch the layout by itself**, for the slides it is for.

= Edit a copy / Make an editable copy | Makes a copy of a ready layout that you can change.
= Duplicate | Copies one of your own layouts. You can have 40 layouts at most.
= Delete | Deletes one of your own layouts. It asks first.
= (The buttons after Add) | Title, section, current lyrics, next slide, next song, full song, timer, clock, message, live screen, notes, sermon notes, chords, status and more.

### A box on the stage

Click a box to see its settings at the right.

= Text size | From 30 to 400 percent. | 100
= Color / Align / Bold | How its words look.
= Frame with a caption | An edge around the box, with a name on it. | Off
= Frame and caption colour / Caption | The colour of the edge, and your own name for it.
= Show pictures, videos and web pages | The current slide box shows what the audience sees. Off: only words. {read:stage-media} | On
= Show a small label | A small word such as NEXT above the text.
= Hide this box when there are no notes | Another box grows into its place. For a notes box.
= Which timer | For a timer box. Automatic takes the planned time of the item, or your first timer. | Automatic
= Forward / Back | Over or under another box.
= (The bin) | Deletes the box. Key: Delete.

### The whole layout

= Name | The name in the lists.
= Background | One colour behind everything. | Black
= High contrast | White text on black, with yellow for what is next. Good in bright light. | Off
= Auto-fit text | Lyrics grow or shrink to fill their box. | Off

### The same as a list

The page {ui:mod.stageLayout} has these settings again, as a list without dragging.

= Open the stage screen / Close the stage screen | The same as {ui:mod.stage} at the top.
= Stage display | The display for the stage screen. It never takes the display of the audience. | Automatic
= Identify displays | Shows a large number on every display for three seconds. It asks first while the audience screen is full.
= Exit full screen / Return to full screen | Shows while the stage screen is open and you have more than one display.
= Layout | The layout you look at. Choosing one while the stage follows by itself does not change the stage.
= Duplicate to edit | A copy of this layout.
= High contrast (white on black, bold) / Background | As above.
= “NEXT” / “NOTES” | The small label of a box.
= Item to add / Add to the stage | Choose a box, then add it. A layout has 30 boxes at most here.

## A second audience screen

Screen 2 can show the same as the main screen, or something else. On {ui:mod.audienceLayout}, press **Edit the second screen**. {read:second-screen}

![The Second Screen editor](second-screen.webp)

= Same as the audience screen | Slides, videos, messages, props and the logo. | On
= Slides only | No messages, props or logo. For an overflow room or the lobby.
= Words only, large | White words on black. For the back of the room. **Text size** makes them larger or smaller.
= Fill (for a vision mixer) / Key (matte) / Fill and key side by side | Words for a video mixer. See below.
= Open the Audience Display editor | Goes to the place of the words. Screen 2 follows it.

With **Words only, large**, **Fill** and **Key**, long words become smaller by themselves, so nothing is cut off.

The sound comes only from the main audience screen. {ui:ctl.black} and Rehearsal count for both screens.

### Words over a camera, with a video mixer

A video mixer can lay your words over a camera picture. It needs one or two pictures from LeurCast for that. {read:key-fill}

= Key layout | The words stand across the bottom, or in the middle. On screen it is **Where the words go**. | Lower third
= Band behind the words | A dark strip, so you can read the words over any picture. | On
= Band strength | How dark it is. | 70 percent
= Key text size | From 50 to 200 percent. | 100
= Include lower thirds and messages | Sends props and messages to the mixer too. | On

## Extra outputs: LED walls and more screens

Use these for a side wall, a banner, or a third projector. Each one has its own shape. On {ui:mod.audienceLayout}, press **Set up extra outputs**. {read:extra-outputs}

![An extra output for a side wall](extra-outputs.webp)

1. Press **Add an output** and give it a name.
2. Choose its **Shape** and its **Display**.
3. Choose what it shows, and where the words stand.
4. Press **Open output**.

= Add an output | You can have four.
= Output name | For example Side wall left.
= Open output / Close output | Opens or closes it.
= Open this output / Close this output | The same, with the button beside its name in the list.
= Put on its display / Show in a window | Full screen, or a window on your own display.
= Remove | Takes it out of the list. It asks first.

### Shape and display

= Shape | Widescreen, ultrawide, banner, portrait, square, side wall or tall wall. Or type your own **Pixels**, from 64 to 7680.
= Display | Where it shows. It never covers your own display, or one that another screen uses. | Automatic
= Fill the display / Exact pixels | Exact pixels is for an LED processor: the picture stands at the place you type, pixel by pixel. | Fill the display
= Open when LeurCast starts | Works only with more than one display. | Off

### What it shows

= Slides / Words only / Background only | Everything, the words without pictures, or only the background. | Slides
= Laid out for this screen / As on the slide | The words stand new for this shape, or as on the slide. Slides with pictures are always shown whole. | Laid out for this screen
= (The nine places) | Where the words stand. | Middle
= Alignment | Left, centred, right, or as on the slide. On screen it is **Lines**. | Centred
= Text width | From 30 to 100 percent. | 92
= Text size | From 50 to 250 percent. Long words get smaller by themselves. | 100
= From the slide / Its own | Whose background it has. | From the slide
= Fill / Whole picture / Do not show | What to do with a video. | Fill
= Show messages, timers and props | Shows them here too. | Off

An extra output never makes a sound. A live camera stays on the audience screen.

### A background of its own

= Background kind | Colour, blend of two colours, picture, silent video or motion loop. | Colour
= Background colour / Second colour / Direction | For a colour or a blend.
= Background file | A picture or a video from your library.
= Motion loop | One of the moving backgrounds.
= Darken | Makes it darker, so the words are easy to read. | 0

## Size, shape and special projectors

These settings are in {at:settings:displays}. Most churches need none of them.

### The size of the picture

Open the tab **Shape & mapping**. It counts for every screen, the previews and the stream pages. {read:screen-sizes}

= Aspect ratio | The shape of your screen: 16:9, 16:10, 4:3, 21:9, 32:9 or upright. On screen it is **Screen shape**. | 16:9
= Output resolution | How many pixels. Full HD is right for most churches. Larger sizes make the computer work harder. | 1920 × 1080
= Custom width / Custom height / Set | Any other size, for example the exact pixels of an LED wall.

### A picture that is smaller, round or mirrored

For LED walls, for a shaped screen, and for a projector behind the screen. {read:output-mapping}

![Output mapping](output-mapping.webp)

= Audience screen / Screen 2 | Each has its own settings. A dot shows which one is changed.
= Picture area | The part of the screen that has the picture: whole, a half, a quarter, or with a border. | Whole screen
= Picture shape | Rectangle, rounded corners, oval, or from a picture. | Rectangle
= Corner size | For rounded corners.
= Choose… / Change… | For a shape from a picture. White shows the slides, black hides them.
= Soft edges | The picture fades out at its edges, up to 25 percent. | 0
= Left–right | Mirrors the picture, for a projector behind the screen. | Off
= Upside down | For a projector that hangs from the ceiling. | Off
= Reset this screen | Puts all of this back.

The previews in LeurCast stay normal. Only the real screen changes.

### One wide picture from two projectors

Two projectors side by side can make one wide picture. The audience screen is the left one, Screen 2 the right one. {read:edge-blend}

1. Place the projectors so that their pictures overlap a little.
2. Open the tab **Edge blending** and turn on **Blend two projectors**.
3. Open both screens and show the test pattern.
4. Move **Blend overlap** until the lines of both pictures match.
5. The join looks dark? Raise **Blend gamma**. It looks bright? Lower it.

= Blend two projectors | The picture becomes as wide as both together. | Off
= Blend overlap | How much of the pictures lies on each other, from 5 to 40 percent.
= Blend gamma | How the edges fade into each other. On screen it is **Fade curve**. | 2.2

## Names for all screens

In {at:settings:displays}, the first card has the names of the three main screens together.

= Identify open screens | Each open screen shows its name for a moment.

## Common mistakes

- The projector shows your Windows desktop: the audience screen is closed. Press {ui:mod.audience} at the top.
- The projector shows the same as your own display: Windows copies it. Press the Windows key and P, and choose Extend.
- The words are cut off at the edge: show the test pattern, and set the projector until all lines are visible.
- Your song does not move with the audience layout: that slide is a presentation or a Bible slide. They keep their own places.
- The stage does not follow your layout: **Auto** is on. Choose your layout for that kind of slide, or press its button under the live picture.
