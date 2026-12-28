# The song editor
id: song-editor
about: One large window to change the words, the look, the movement and the background of a song
covers: SongStudio, FormatControls, MotionPanel, SongTags, SlideBackground, FontPicker

Open a song on the page {ui:nav.songs} and press **Edit song**, or double-click it in the list. {show:song-editor}

![The song editor](editor.webp)

1. The top: the title, the author, the tags and **Done**.
2. The left: how the selected slide looks and moves, and its notes.
3. The middle: the slide as the audience will see it, with its words under it.
4. The right: every slide of the song, in order.

Everything is saved while you work. **Done** only closes the window. If the song is live, the audience sees your change after the next {ui:ctl.goLive}, not before.

## Which slides does a change touch?

This is the most useful thing to know here. LeurCast has three levels:

- This slide: the tabs on the left, and the background under the slide.
- This song: the tab **Song** on the left.
- Every new song: your default theme, in {at:themes}.

A slide follows the song until you change something on that slide. The button **Use the song’s style on this slide** makes it follow again.

## The top

= Title / Author | The name of the song, and who wrote it. Both can show in the song credit.
= CCLI song number | Prints on the chord chart, and goes into the report of the songs you used. {read:ccli} | Empty
= Chords | Opens the Chord Editor. See “Songs”.
= Print | Saves a chord chart or a lyric sheet. See “Songs”.
= Add tag | A word to find songs by, for example Christmas or Communion. Choose one from the list or type your own, and press Enter.
= Remove the tag | The cross on a tag.
= Done | Closes the editor.

## Style: how the words look

These settings change the selected slide. To change the whole song, use the tab **Song**.

![The tab Style](style.webp)

= Left / Center / Right | Where the lines start. | Center
= Top / Middle / Bottom | Where the words stand on the slide. | Middle
= Font | The letter type. | Segoe UI
= Size | How large the words are. LeurCast makes them as large as fits by itself, so you seldom need this. | 100%
= Line spacing | The room between the lines. | 1.25
= Safe margin | Free room at the edges. Projectors sometimes cut the edge off. | 6%
= Letter spacing | The room between the letters. | 0
= Transparency | How much the background shows through the letters. | 0%
= Text position | Top, middle or bottom, as a list. | Middle
= Capitals | As typed, ALL CAPITALS, all small letters, or Each Word With A Capital. The words you typed do not change. | As typed
= Text direction | From left to right, from right to left, from top to bottom, or turned. Automatic is right for almost every language. | Automatic
= Justify | Makes both edges of the text straight. | Off
= Bulleted list / Numbered list | A dot or a number before each line. | Off
= Text color | The colour of the letters. White is easiest to read. | White
= Text shadow | A dark edge behind the letters, so they stay readable over a picture. | On
= Bold / Italic / Underline / Strike through | The usual styles. | Bold
= Weight | From Light to Black, for fonts that have them. | Bold
= Use the song’s style on this slide | Takes away what you changed on this slide. | Hidden

### Effects

Ready-made looks for the letters, such as Lift, Outline, Neon and Glow. Click one to use it. **None** takes it away. {read:text-styling}

= Effect colour | The colour of the glow, the edge or the second letter. Shows for effects that have one. | Hidden
= Colour behind the words | Puts a colour behind the text. This is the best help over a busy picture. | Off
= Shape | One panel behind all the words, or a stripe behind each line. | One panel
= Text background colour | The colour of the panel. | Black
= See-through | How much of the picture shows through the panel. | 30%
= Rounded corners | How round the panel is. | 20
= Space around the words | How far the panel reaches around the text. | 30

### Fonts

= Find a font | Type a part of the name. Each font shows in its own letters.
= Add a font file… | Adds a TTF or OTF font to LeurCast. Slides with it look right on every computer that has the font.

> Use one or two fonts for all your songs. Plain fonts are easier to read from far away.

## Motion: how the words move

Words can move in and out. This is about the words only; the change from slide to slide is the transition at the bottom of the window. {read:text-motion}

![The tab Motion](motion.webp)

= In | How the words arrive. | None
= Out | How they leave. | None
= (The effects) | None, Fade, Slide, Zoom, Blur In, Type On, Bounce, Wipe and more. Point at one to see it.
= Speed | Slow takes 1.2 seconds, Medium 0.6 and Fast 0.3. Custom is your own length. | Medium
= Length in seconds | From 0.1 to 10 seconds. | 0.6
= Delay in seconds | How long the words wait before they move, up to 10 seconds. | 0
= Easing | How the movement feels: Smooth, Gentle stop, Gentle start, Springy or Even. | Smooth
= Play once / Loop | One time, or again and again. Only for In. Loop is for a short announcement, not for lyrics. | Play once
= Preview | Plays the movement on the slide in the middle. The audience sees nothing.

### Use it on every slide

These are under the tabs Style and Motion.

= Style | Gives every slide the letters and colours of this slide.
= Alignment | Gives every slide the place of the words of this slide.
= Animation | Gives every slide the movement of this slide.

## Notes

= Notes | Words for the stage screen only, for example “Repeat softly”. The audience never sees them. | Empty
= Second language | The same words in another language. They show smaller under the lyrics. {read:second-language} | Empty

## Song: for the whole song

= Song colour | The colour behind every slide without its own background. Transparent is black on the projector, and see-through in OBS and vMix.
= Copyright / License information / Language | For the song credit and your records. Under them you see how the credit will read. {read:ccli} | Empty
= Open the Chord Editor | Shows the words with their chords. See “Songs”.
= Song key | The key of the chords as they are written. | Not set
= Transpose −1 / Transpose +1 | Moves every chord a half step.
= Chords → numbers / Numbers → letters | Changes how the chords are written.
= Use the song’s background on every slide | Takes the own background of each slide away. LeurCast asks first.
= Apply theme | Gives the song the colours, letters and background of a theme.
= Text format for every slide | The same settings as in Style, for all slides that follow the song.

## The middle: the slide and its words

![The slide and its words](slide-words.webp)

= Slide by slide | One slide at a time. | On
= Lyrics text | The whole song as one text. Quickest for a long correction.
= {ui:top.undo} / {ui:top.redo} | Takes the last change back, or does it again. Keys: {key:undo} and {key:redo}.
= Previous slide / Next slide | Another slide of this song. The audience sees nothing of it.
= Colour label | A colour on the slide card, for example for every chorus. LeurCast gives each kind of part its own colour. | By the kind of part
= Section kind | Intro, verse, pre-chorus, chorus, bridge, tag, ending, interlude or custom.
= Section name | The name of this part, for example Verse 2.
= Slide words | The words on this slide. Chords in brackets, such as [G]Amazing, only go to the band.

### In Lyrics text

An empty line starts a new slide. A line such as [Chorus] starts a new part.

= Max lines | A longer part is cut into more slides. | 4
= Load original pasted text | Brings back the words as you first pasted them. | Off when there are none
= Revert changes | Throws away what you typed since you opened the text.
= Apply to slides | Makes the slides again from this text. Your changes are not in the song before you press it.

### Background

This is the background of this slide. The one for the whole song is in the tab **Song**.

= Color | A plain colour. A button beside it goes back to the colour of the song.
= Choose image or video… / Own background | A picture or a video behind the words of this slide. | The one of the song
= Motion loop… | A moving background. The built-in ones need Pro.
= Fit | Fill the screen, show the whole picture, or stretch it. | Fill
= Darken | Makes the picture darker, so the words are easy to read. | 30%
= No image or video | This slide shows only its colour.
= Same as | “Same as song”: this slide follows the song again. | On
= Use for all slides in this section / Use for every slide in the song | Copies this background. LeurCast asks first.

### Template

= Applies to | This slide, or all slides. | This slide
= Apply a theme | Gives it the letters, colours and background of a theme.

## The slides on the right

= {ui:ui.new} | An empty slide after the selected one.
= Add a section | A new part with an empty slide, such as a bridge.
= Delete this slide | The bin above the slides. LeurCast asks first, and {key:undo} brings it back.
= Drag to move this slide (or press the up and down arrow keys here) | The dots on a slide. Drag it into another part too. The numbers follow by themselves.
= Pick several | Every press on a slide picks it, so you need no keyboard. Press it again when you are done. | Off
= Duplicate | The same slide once more, after this one. With several slides picked, the button above the list does it for all of them.
= Delete | Deletes all the picked slides. LeurCast asks first, and {key:undo} brings them back. | With two or more
= New slide after this one | An empty slide in the same part.
= Clear | Picks nothing. | Hidden

Ctrl+Click picks several slides, and Shift+Click picks a run. On a touch screen, press **Pick several** instead.

A mark on a slide says that its words do not fit on the screen. Open that slide:

= Make two slides | Cuts the long slide in the middle. {key:undo} joins it again. | Only when the words do not fit

## Common tasks

### Split a full slide in two

1. Press **Lyrics text** and lower **Max lines**.
2. Press **Apply to slides**.

### Make the words readable over a bright picture

1. Raise **Darken** under Background.
2. Still hard to read? Turn on **Colour behind the words** in Style.

### Make all your songs look the same

1. Make one theme in {at:themes} and set it as the default. New songs then start with it.
2. For a song you already have, open the tab **Song** and choose **Apply theme**.

Everything in the song editor works with every plan, except the built-in moving backgrounds and the stock pictures. They need Pro.
