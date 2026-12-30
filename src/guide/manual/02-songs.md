# Songs
id: songs
about: The song library: add songs, find them, cut them into slides, print them, and set chords and orders
covers: SongList, SongEditor, ArrangementBar, SongCheckDialog, ChordChartDialog, ChordSettings, ChordEditor, LyricsPanel, LyricsImport, bulkBackground

{ui:nav.songs} holds every song of your church. A song is here once, and every service uses it. When you correct a word, it is right everywhere. {show:songs} {try:first-song}

![The page Songs, with a song open](songs.webp)

## Find a song

Click a song to open it. Double-click it to open the song editor. {show:song-edit-delete}

= {ui:ui.searchSongs} | Finds titles, authors and words from the lyrics, in any order. Key: {key:search}.
= Show songs with the tag | Shows only the songs with one tag, for example Christmas. Hidden while no song has a tag. | Every tag
= {ui:ui.newSong} | A new song. See the next part.
= {ui:ui.findLyrics} | Looks for the words on the web. See “Find lyrics online” below.
= {ui:ui.deleted} | Shows the deleted songs, to bring them back or erase them. Press it again to go back. | Off
= Check songs | Looks through the whole library for chords and notes that the audience would read as words.
= Edit this song (the song editor) | The pencil beside a song.
= Delete this song (moves it to Deleted songs) | The bin beside a song. LeurCast asks first.

Ctrl+Click picks several songs, and Shift+Click picks a run. The buttons under the list then work on all of them.

= Background… | One background for every slide of the picked songs, in every service.
= Delete | Moves the picked songs to {ui:ui.deleted}.
= Clear picks | Picks nothing.

### Deleted songs

= Restore / Restore this song | Brings a song back to the library.
= Select all | Picks every deleted song.
= Delete permanently / Delete permanently (cannot be undone) | Erases the song for good. LeurCast asks first.

## A new song

1. Press {ui:ui.newSong}.
2. Type the title and paste the words.
3. Leave an empty line between two parts. A line such as [Verse 1] or [Chorus] names a part.
4. Look at the number of slides under the words, and press **Create song**.

![The window New song](new-song.webp)

= Title | The name in the list. A song cannot be made without it.
= Author or songwriter | Shows in the list and in the song credit. | Empty
= Lyrics (optional) | The words. You can also type them later.
= Put the chords into the words | Shows when the words have chords in lines of their own. Press it, or the audience will read the chords. | Hidden
= Max lines per slide | A longer part is cut into more slides. From 1 to 12. | 4
= Create song | Saves the song and opens it.
= Create anyway | Shows when a song has the same title or the same first words. Look at that song first: you may have it already. | Hidden

> Two to four lines on a slide are easy to read from the back row.

## The page of a song

= Edit song | Opens the song editor. It has its own chapter. {show:song-editor}
= Print | A chord chart or a lyric sheet as a PDF.
= Chords… | The key of the song, and tools for all its chords.
= More actions | The menu with the dots. It has the next two.
= Duplicate | Makes a copy, for example to try other words.
= Delete song | Moves the song to {ui:ui.deleted}.
= Add to service | In Service mode: puts this song into the open service. | Hidden
= Restore song / Delete permanently | For a deleted song: brings it back, or erases it for good. | Hidden

### The slides

Click a slide to select it, and double-click it to show it. Drag a slide to move it; the new order is saved in the song. Ctrl+Click picks several slides. On a touch screen, press **Pick several** first. When you scroll, only the slides move; the two rows above them stay.

= Lines per slide | 1, 2, 3, 4 or All. Cuts the whole song again. All puts each part on one slide. Your choice is also used for new songs. {key:undo} brings the old slides back. {show:lines-per-slide}
= Background… | One background for the picked slides, or for the selected one. The number on the button is how many you picked.
= Pick several | Every press on a slide picks it, so you need no keyboard. Press it again when you are done. | Off
= Slides | The menu with the next four.
= Background for all slides… | One background for every slide of this song.
= Duplicate | The picked slides once more, after the last one of them in each part. | With two or more
= Delete | Deletes all the picked slides. LeurCast asks first, and {key:undo} brings them back. | With two or more
= Clear the picks | Picks nothing. The Esc key does the same.
= Edit this slide in the song editor | The pencil, when you point at a slide.
= Delete this slide (Undo brings it back) | The bin, when you point at a slide.

### The details in the right column

They belong to the selected slide. For anything more, use the song editor.

= Slide text | The words of this slide.
= Second language (shown under the words) | The same words in another language. {read:second-language} | Empty
= Split at cursor | Makes two slides. Click in the text first, where the second slide must start.
= Merge with next | Puts this slide and the next one together. Only inside one part of the song.
= Move earlier / Move later | One place up or down.
= Customize text for this slide | Gives this slide its own letters and colours, with the same settings as in the song editor. | Off
= Apply to the whole song | Gives every slide the letters of this one. | Hidden
= Section name / Section type | The name of this part, and what it is: verse, chorus and so on.
= Move section up / Move section down / Delete section | The whole part with all its slides. LeurCast asks before it deletes.

The background settings here are explained in “The song editor”.

### The background window

It opens from every **Background…** button for several slides or songs.

= Choose… | A picture or video from the media library or from this computer.
= Motion… | A moving background. The built-in ones need Pro; your own work with every plan.
= Stock… | Free photos and videos from the web. Needs Pro.
= Remove background | The slides show the background of the song again, or none.
= Apply | Sets the background.

## Arrangements

An arrangement is an order of the parts of a song: “Short” without the third verse, or “Christmas” with an extra chorus. The song itself does not change. {show:arrangements}

![An arrangement called Short](arrangement.webp)

1. Press **Arrangements** above the slides. Then press {ui:ui.new} and give it a name.
2. Take out what you do not sing, and press a part after **Add:** to put it at the end.
3. In the service, select the song and choose the arrangement in its details on the right.

= Arrangements / Close the arrangements | Opens and closes them. The number is how many this song has. | Closed
= {ui:ui.new} | A new arrangement. It starts with every part, as written. A song can have 12.
= (The names) | Click one to open it, and again to fold it.
= (The parts, with arrows and a cross) | Point at a part: the arrows move it, the cross takes it out. A part can come more than once.
= Rename arrangement | Another name. Services keep using it.
= Copy arrangement | Makes a second one to change.
= Delete arrangement | Services that use it go back to the song as written. LeurCast asks first.

## Chords

Write a chord in square brackets in front of the word: [G]Amazing [C]grace. The audience never sees it. The musicians see it on the stage screen with a layout for chords, and on paper. {read:chords}

### The window Chords

**Chords…** on the page of the song opens it. {show:chords}

= Written key | The key of the chords as you typed them. Set this first. | Not set
= Stage key | The key the band plays in. The stage screen shows the chords in this key; what you typed does not change. | Same as written
= Stage chord display | Letters (G C D) or Nashville numbers (1 4 5) on the stage screen. | Letters
= Guess the key | Looks at the chords and fills in the written key. Check it: a song can start on another chord.
= Transpose down one semitone / Transpose up one semitone | Rewrites all chords a half step lower or higher.
= Move to key | Rewrites all chords in the key you choose. LeurCast asks first.
= Rewrite as numbers / Rewrite as letters | Changes how the chords are written in the song. LeurCast asks first.
= Remove all chords | The words stay. {key:undo} brings the chords back.
= Slide text with chords | The words of one slide. Put the cursor before a word and press a chord above it.
= Done | Closes the window. Everything is saved already.

> Does the band want another key only this Sunday? Do not change the song. Use the key in the service. See “Services”.

### The Chord Editor

It opens with **Chords** in the song editor. Click the letter where a chord changes, and choose the chord.

= Song key | Decides which chords are offered. | Not set
= Letters / Numbers | How the chords show in this window. | Letters
= Other chord | Type any other chord, for example Dsus4.
= Add | Puts the typed chord in its place.
= Remove chord | Takes this chord out.
= Done | Folds the chords away for this place.

## Print a chord chart or lyric sheet

The page on the right is exactly what comes out. LeurCast remembers your choices for the next time. {show:chord-charts}

![Printing a chord chart](print.webp)

= (Print: Chord chart or Lyric sheet) | With chords for the band, or only the words. | Chord chart
= (Chords as: letters or numbers) | G, C, D or 1, 4, 5. | Letters
= Capo | The chords are written as the shapes to play with the capo on that fret. | No capo
= (Columns: One or Two) | Two columns often fit a song on one sheet. | One
= (Text size: Small, Medium or Large) | Large is good for music stands. | Medium
= Author, CCLI number and copyright | Prints them under the title. | On
= Each song on a new page | Only when you print a whole service. | On
= Save PDF… | Saves the sheet and opens it, ready to print.

## Find lyrics online

A page from the web opens beside your songs. Nothing is saved until you have checked the words. It needs the internet. {show:online-lyrics}

1. Type a title, the artist or a line you remember, and press **Search**.
2. Open a result. LeurCast looks for the words on it.
3. Check the words and the slides, and press the button at the bottom to import them.

= Search online for lyrics | What to look for.
= Search with | Which search page is used.
= Search | Starts looking.
= Hide advertisements | The green shield. Turn it off for a page that does not open with it. | On
= Open in your own browser | Opens the page outside LeurCast.
= Open the page in your own browser | In the check window: shows where the words came from.
= Try again | After a page did not open. | Hidden
= Or type or paste the words yourself | Opens the check window empty.
= Import this song | Looks for the words on the page that is open.
= Import as soon as I open a result, words and chords. You check it before it is saved. | Saves you a click for each result. | On
= Use selected text | Drag over the words on the page first. For a page where the words are not found.
= Paste copied text | Uses what you copied, here or in another program.

The buttons at the top of this panel make it larger, fold it to the side and close it.

### The check window

= Title | The name of the song.
= Artist or songwriter | Check it: the artist did not always write the song.
= Words | Correct the words here. The slides on the right follow at once.
= Name verses and chorus | Names the parts. The part that comes back becomes the chorus. | Hidden when the parts have names
= Put the chords into the words | Moves chords in their own lines to the right words. | Hidden
= (Most lines on a slide) | How the words are cut. | As in Settings, usually 4
= (Alignment, Place on the slide, Line spacing) | How the words stand on the slide.
= Text size | As large as fits, or the size you choose with the slider. **Fit** goes back. | Fits by itself
= Look | A theme for the new slides. | Your default theme, or plain
= Keep the chords | Keeps them for the stage screen. Untick it to leave them out. | On
= Put short verses together | Two short parts share a slide when they fit. | On
= (Import as) | A new song, a new presentation, more slides for a presentation, or new words for the open song.
= Presentation | Which presentation gets the slides. | Hidden
= Our church may show this song: it is in the public domain, covered by our licence (such as CCLI), or we have permission. | You must tick this for words from the web. | Off
= Import anyway | Shows when you may have the song already. | Hidden
= Replace the words… | Shows when you put the words into the open song. LeurCast asks first. | Hidden

> Only bring in songs your church may show. Being easy to find on the web does not mean free to use.

## Check songs

It finds chords above the words, notes such as “(Repeat Chorus)”, and parts without words. Press a song in the list to see each slide now and afterwards. {show:check-songs}

= (The box beside a song) | Untick a song to leave it alone. | On
= Correct | Corrects the ticked songs. The chords stay for the stage screen.
= Put them back | Undoes the correction, until you close LeurCast. | Hidden
= Close | Changes nothing more.

## Common mistakes

- The audience reads chords: they are in a line of their own. Run **Check songs**.
- A slide is too full: choose fewer lines per slide.
- A song is changed for one service, and is now wrong everywhere: use the key and the arrangement in the service instead.
- The same song is in the list twice: search before you add one, also by a line of the words.

Everything on this page works with every plan, except the built-in moving backgrounds and the stock pictures. They need Pro.
