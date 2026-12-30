/**
 * What Settings > Application shows about LeurCast itself: what is new, who makes it, the terms and the privacy policy.
 * Kept in one place so the wording is easy to review and change.
 */

export const APP_DEVELOPER = 'Ruel Badua' // package.json "author"
export const COPYRIGHT_YEAR = 2026

export interface AppInfo {
  version: string
  build: { commit: string; date: string }
  electron: string
  chrome: string
  node: string
  platform: string
  arch: string
  dataFolder: string
}

export interface StorageUse { library: number; media: number; logs: number; other: number; total: number }

/** The newest changes first; each line says what it means for the operator. */
export const WHATS_NEW: { title: string; items: string[] }[] = [
  { title: 'Round 232: two rows in the media library', items: [
    'The Media library now has two rows that stay in place: where and what to add on top, and what you see and do under it. Only the files scroll. This computer has the same.',
    'Deleted is now a tab beside Library and This computer. In Tools, every line has its own icon.',
    'When you pick a file, the files no longer jump down: the number of picked files and Delete are in the second row.',
    'Messages such as “Restored 2 files” show in a note at the bottom, and good news leaves by itself.',
    'In the list view the headings stay in view. In Timers & messages and in Show control, the tabs stay in place while you scroll.'
  ] },
  { title: 'Round 231: two rows in Presentations and Songs too', items: [
    'Presentations and Songs now have the same two rows as a service: the name on top, all tools under it. Only the slides scroll.',
    'New: the Slides menu. It has Duplicate and Delete for the slides you picked. In a presentation it also has Group and Ungroup, in a song a background for all slides.',
    'Songs: Arrangements is now a button. Press it to open them, and again to close them. Duplicate and Delete song are in the menu with the dots.',
    'While you show a song or a presentation, the list follows, so you always see the slide that is on the screen.'
  ] },
  { title: 'Round 230: two rows, and only the slides move', items: [
    'A service now has two rows above its slides instead of three. The first shows the service and the item that is open. The second has all the tools, with Background… beside the key.',
    'Scrolling moves only the slides. The rows above stay where they are. In Presentations and Songs the name and the main buttons stay too.',
    'With Next, the keys or a clicker, the slide list follows, so you always see the slide that you are on.',
    'In a small window the tools become icons and small menus instead of taking more lines.'
  ] },
  { title: 'Round 229: a damaged library, in your language', items: [
    'If the library file is damaged, LeurCast now asks what to do in the language you chose. Before, this was only in English.'
  ] },
  { title: 'Round 228: motion loops from the technician desk', items: [
    'The Media page of the desk has a list of your motion loops with pictures. Click one, and it fills the audience screen.',
    'Take it down brings back what was there before.'
  ] },
  { title: 'Round 227: rehearse while the countdown runs', items: [
    'Rehearsal no longer takes a countdown, a message or a prop off the audience screen. It stays there and goes on.',
    'Practicing a countdown item leaves the real countdown alone. After the rehearsal, everything is as it was.',
    'Phones and the technician desk show the time of the rehearsal, unless the real service is running.'
  ] },
  { title: 'Round 226: find every long slide in the service at once', items: [
    'In the service order, a yellow triangle stands beside each item that has a slide with too many words. You need not open the items one by one.',
    'The Flow list on the phone remote and the technician desk says it too, with the number of slides.'
  ] },
  { title: 'Round 225: long words, seen in time on every screen', items: [
    'The phone remote and the technician desk show the mark “Text too long” on their slides, the same as on this computer.',
    'Second screen, with Words only, Fill or Key: long words become smaller by themselves, so nothing is cut off. Short words keep the size that you chose.'
  ] },
  { title: 'Round 224: rehearse with the clock and the stage display', items: [
    'Rehearsal has its own clock. You see if you are ahead or behind the plan, and the time of the real service is not touched.',
    'Tick “Stage display too” in the Rehearsal bar: the speaker and the band see the slides and the planned time. The audience and the stream see nothing.',
    'When you leave the rehearsal, LeurCast says how long it took.',
    'Corrected: after a rehearsal, Next goes on from the slide on the screen, not from the one you practised.'
  ] },
  { title: 'Round 223: web slide shows follow your clicker better', items: [
    'You can press Next quickly through Canva, Google Slides and other web slide shows. At the last page, one more press goes on with the service.',
    'The first Next on a second web slide show was sometimes lost. This is fixed.'
  ] },
  { title: 'Round 222: several presentation slides at once, and web slide shows that keep their place', items: [
    'Presentations: press Pick several, then Duplicate or Delete all the picked slides. It works on a touch screen.',
    'A presentation slide with too many words has a button: Make two slides. The pictures and other boxes stand on both.',
    'Canva, Google Slides and other web slide shows: Previous brings back the page that you left, not the first page.',
    'Back to the service does the same after a Bible verse or a song in between.'
  ] },
  { title: 'Round 221: several song slides at once, and five new tutorials', items: [
    'Songs: pick several slides, then Duplicate or Delete all of them. Pick several works without a keyboard, on a touch screen.',
    'A song slide with too many words has a button: Make two slides.',
    'After you delete a slide, the next one is selected, not the first.',
    'Five new tutorials: design a slide, record, cameras, get the stream ready, and OBS.',
    'A tutorial that you stop remembers its step. Press Go on.',
    'Play on audience screen opens the audience screen for a video.',
    'Curved words show glow, block, neon and the other text effects.',
    'Send to stream and Follow audience are no longer cut off.',
    'Technician desk: up to 5,000 music files.',
    'Help: shorter articles about PowerPoint, countdown design and performance.'
  ] },
  {
    title: 'Round 220: a red Quit button',
    items: ['The button Quit LeurCast is red, so it is not taken for a normal OK.']
  },
  {
    title: 'Round 219: a countdown to a time of day stops at zero',
    items: [
      'A countdown to a time of day (Target time) now stops at zero and shows your “When it reaches zero” words, on every screen, the stream and the phones. Before, it jumped to 23:59:59 and counted to the next day.',
      'Six hours later it counts to the next day by itself, ready for the next service. If you prepare a service sooner, the Countdown editor says why the countdown is at zero.',
      'Timers with a countdown to a time stop at 0:00 in the same way.'
    ]
  },
  {
    title: 'Round 218: the User Manual is complete',
    items: [
      'Nine more chapters in Help › Manual, 24 in all: Sound and music, Phones and tablets, The technician desk, OBS, vMix, Stream Deck and lights, Settings, A fast computer, Backup, import and export, Licence and updates, and Help and troubleshooting. With 21 new pictures.',
      'The PDF of the manual is less than half as large as it would have been: 15 MB for 190 pages.',
      'Fixed: the contents and the index of the manual’s PDF had lost their page numbers in Round 217.',
      'Fixed: the Themes page spoke of a Preview above that is not there when the monitors are in the right column. It now shows a picture of the theme, which changes while you work.',
      'Fixed: the design window of the phone remote sent you to “Settings → Network”, which does not exist. It now names the Phone, OBS and vMix tab.'
    ]
  },
  {
    title: 'Round 217: the User Manual, Cameras and Streaming',
    items: [
      'Three more chapters in Help › Manual: Cameras, Streaming and recording, and The picture of the stream, with ten new pictures.',
      'Fixed: some hints sent you to “Settings › Camera” or “Settings › Streaming”, which do not exist. They now name the Camera tab and the Streaming tab.',
      'Fixed: in the PDF of the manual, a part with a long number (14.10) had no space before its name.',
      'Fixed: two hints for the countdown and the scenes of the stream used old names, and so did two Help articles about slow internet.'
    ]
  },
  {
    title: 'Round 216: the User Manual, Screens, Timers and Countdowns',
    items: [
      'Three more chapters in Help › Manual: Screens and stage, Timers and messages, and Countdowns, with fifteen new pictures.',
      'Fixed: after you closed the audience screen, Go Live sometimes did not open it again.',
      'Fixed: Identify said the name shows for 5 seconds; it shows for a moment.',
      'Fixed: the audience layout editor called lower thirds, scoreboards and announcement loops “Clock prop”, and sent you to a page that does not exist for props and messages.'
    ]
  },
  {
    title: 'Round 215: the User Manual, Media library and Live control',
    items: [
      'Two more chapters in Help › Manual: Media library (files, markers, motion loops, backgrounds) and Live control (Quick show, the playback bar, web pages, macros, looks and the timeline), with ten new pictures.',
      'The steps of a macro are now written in plain words, for example “Audio: fade out” and “Clear everything”.',
      'Fixed: Motion loops, opened from the Media library, said “In use” on a loop that was only being looked at.'
    ]
  },
  {
    title: 'Round 214: the User Manual, Presentations and Bible',
    items: [
      'Three more chapters in Help › Manual: Presentations, The slide designer, and Bible, with sixteen new pictures. They are in the Help search, the PDF and its index as well.',
      'Type the exact name of a button in the Help search, and the part of the manual that explains it comes first.',
      'Fixed: on a smaller window, the buttons All, Old Testament and New Testament on the Bible page ran over each other.'
    ]
  },
  {
    title: 'Round 213: the User Manual, first four chapters',
    items: [
      'Help has a Manual: every button and setting in a table, with what it does and how it is at the start, and pictures of the app. The first chapters are The LeurCast window, Songs, The song editor and Services.',
      'Save it as a PDF, all of it or one chapter. The PDF has page numbers in the contents and an index of every button from A to Z.',
      'The Help search looks in the manual too, and Show me works from it and comes back to the same line.',
      'More chapters follow: presentations, the Bible, media, screens, timers, sound, cameras, streaming, the phone remote and settings.'
    ]
  },
  {
    title: 'Round 212: guided tutorials',
    items: [
      'Help has Tutorials: nine short lessons you do in LeurCast itself. A card points at what to press, waits until you have done it, and goes on. It never presses anything for you.',
      'First song, showing slides, planning a service, a Bible verse, a quick message, a countdown, the screens, the phone remote, and what to do when something goes wrong.',
      'What goes live is practised in Rehearsal, so nothing reaches the screens. A tutorial does not start while something is live or the stream is running.',
      'Corrected: messages and props put up during Rehearsal went on the projector the moment you left Rehearsal. They come down now.',
      'Corrected: Space did not go to the next slide, and a key of your own for Next or Previous did nothing. Both work again.'
    ]
  },
  {
    title: 'Round 211: the Operator Handbook',
    items: [
      'Help has a Handbook: a whole service from preparing to switching off, in nine short chapters, with what to do when something goes wrong. Also in the help menu at the top right.',
      'Checklists you can tick. The ticks are for today; the next service starts with an empty list.',
      'Show me beside the steps points at the part in LeurCast, and Back to the handbook returns to the same line.',
      'Save the handbook, or one chapter, as a PDF. “The one page” is made to lie beside the keyboard, with your own keys and lines for phone numbers.',
      'Help articles about problems, the clicker, Quick show and people on the phone remote are rewritten as short steps.',
      'Corrected: a failed connection test or system check was written in green. It is red now.'
    ]
  },
  {
    title: 'Round 210: the Help Center',
    items: [
      'A ? on every screen, in Settings and in every editor: Help opens at the topics about what you are looking at. The ? key does the same.',
      'Show me: Help opens the right screen and puts a frame around the part. It never presses a button and nothing goes live, so it is safe during a service.',
      'Search forgives spelling (“contdown”), takes whole questions and understands common Tagalog words (“walang tunog”). The articles are in English.',
      'All topics in 14 groups, with “When something goes wrong” as its own group, and related topics under each article.',
      'Help now uses the present names of every menu.'
    ]
  },
  {
    title: 'Round 209: ready-made messages on the phone and the technician desk',
    items: [
      'Phone remote and technician desk: your ready-made messages from Chat are under Announce on screen. One tap shows one on the stage, the audience screen or both.',
      'Both can also show a message large, or large and flashing, on the stage. The audience always gets the ordinary strip.',
      'Song editor: pick several slides with Ctrl+Click or Shift+Click and drag them together, also into another section.',
      'More icons have their own colour again: undo, redo, music, volume, settings, rows and repeat one.'
    ]
  },
  {
    title: 'Round 208: move slides in the song editor, and a truer technician desk',
    items: [
      'Song editor: drag a slide by its dots in the list on the right, also into another section. With the keyboard: the up and down arrows on the dots. Undo brings it back.',
      'Every delete icon is red, with any icon colours.',
      'Technician desk: the audience monitor and the slide card follow the slides of a Canva or other web presentation.',
      'Technician desk: a video plays in the monitor. It used to show one still picture, which stayed white for a video that begins white.',
      'Technician desk: the camera pictures move smoothly, about 15 a second each (30 with one camera and no stream), instead of 5. A slow tablet gets fewer, and the stream always comes first.',
      'Technician desk: room under the search box of the music library.'
    ]
  },
  {
    title: 'Round 207: a warning for slides with too much text',
    items: [
      'A slide whose words run off the audience screen has the mark “Text too long”, in the service, on the song and presentation pages and in the editors. Nothing is changed by itself.',
      'Song search finds a song when all the words you type are in it, in any order: “river holy” finds “the holy river”.',
      'The slow rise in memory reported in Round 206 came from the test tool, not from LeurCast. Measured without that tool, the audience window stays level.'
    ]
  },
  {
    title: 'Round 206: ready-made messages and a full quality check',
    items: [
      'Chat has ready-made messages (“5 minutes na lang po”, “Please wrap up”): one click shows one on the stage, the audience screen or both. Edit makes the list your own.',
      'A message to the stage can be large across the middle of the screen, or large and flashing, also on stage tablets.',
      'The whole app was tested as before a release; the report and the list of faults are in the docs folder.'
    ]
  },
  {
    title: 'Round 205: messages from the operator to the screens',
    items: [
      'Chat: type a message and choose To audience, To stage or To both. Your own messages in the list have these buttons too; before, only the phones’ messages had them.',
      'Choose how long a message stays, also “until I hide it”. What is showing now is listed with a button to hide it.',
      'LeurCast says so when the screen you chose is closed.',
      'The phone remote and the technician desk show the planned time left of the item on screen, red when it runs over.'
    ]
  },
  {
    title: 'Round 204: planned time on the stage',
    items: [
      'TIME REMAINING on the stage display now counts down the Planned time of the service item on screen. Past zero it goes on as −0:30.',
      'It works by itself in every stage layout, on stage tablets too. In the stage editor, a Timer box can also be set to the planned time only, or to one of your timers.',
      'Without a planned time, the box shows your first timer as before, but no longer a clock under the words TIME REMAINING.',
      'Video items in a service are timed as well.'
    ]
  },
  {
    title: 'Round 203: safer files',
    items: [
      'If the library file is damaged, LeurCast asks which backup to use, instead of not opening. The damaged file is kept.',
      'A backup to a drive that is full or was unplugged now stops and says so. Before, it could wait forever, and no automatic backup was made after it.',
      'A full drive is named as the reason when something could not be saved.',
      'Backup and export files carry the local date, and a wrong computer clock no longer stops automatic backups.',
      'Black screen stays in reach in a small window with a large interface.'
    ]
  },
  {
    title: 'Round 202: more of LeurCast in your language',
    items: [
      'The buttons beside Black screen, New song, New service, Deleted, Find lyrics online, Service order, Services and Send to stream are now translated in the 13 other languages.',
      'In a small window with a large interface, the playlist chooser no longer covers the screen buttons.',
      'Settings › Updates tells you in plain words what is new in an update.',
      'An update is shown to churches only when all its files are ready.'
    ]
  },
  {
    title: 'Round 201: camera pictures on the phone',
    items: [
      'Phone remote › Camera on the stream › Show the camera pictures: the live picture of every camera. Tap one to choose it; Full on stream gives it the whole stream picture.',
      'The pictures come only while that part of the phone is on the screen, so no camera stays open for a phone in a pocket. The switch is in Remote › Technician desk, together with the desk.',
      'If an installer was built without the files for the lip sync check or Cut out the person, LeurCast now says so.'
    ]
  },
  {
    title: 'Round 200: live camera pictures for the operator',
    items: [
      'Camera button › Show pictures: the live picture of every camera. Click one to switch to it; Full picture gives it the whole stream or projector picture. The marks say which camera is on the stream and on the projector.',
      'The cameras are opened only while you look at the pictures, and the stream always comes first. LeurCast remembers whether you want them.',
      'The slide designer opens one side panel at a time when the window is small or the interface is large, so the slide keeps its room.',
      'In Arabic, a long English name now shows its beginning.'
    ]
  },
  {
    title: 'Round 199: easier to read, and nothing cut off',
    items: [
      'Point at a name that is cut off with “…” to see all of it. Buttons that are only an icon say what they do.',
      'Blue words on cards and white words on red are clearer, also in the Daylight style, on the phone remote and on the technician desk.',
      'Toolbars, lists and buttons stay inside their cards in a small window and at a large interface scale.',
      'In Arabic the whole window fits again, menus open inside it, and slide previews look like the screen.'
    ]
  },
  {
    title: 'Round 198: live cameras on the technician desk, and Framed with notes',
    items: [
      'Technician desk › Cameras shows the live picture of every camera. Tap a picture to put that camera on the stream; Full on stream gives it the whole picture. A red frame marks the cameras on the stream.',
      'The cameras are opened only while someone looks at that page, and the stream always comes first. Turn the pictures off under Phone, OBS and vMix › Technician desk if this computer is busy.',
      'New stage layout “Framed with notes”: the slide’s notes stand beside the next slide while it has notes; without notes it looks like Framed. Auto uses it for PowerPoint, Canva and other web slides, presentations and pictures.',
      'In your own stage layouts, a notes box can hide while there are no notes, and the box next to it takes the place.'
    ]
  },
  {
    title: 'Round 197: the stage picks the right layout for every kind of slide',
    items: [
      'Auto now looks at what is on the slide. Framed for PowerPoint, Canva and other web slides, presentations and pictures; Large for videos, websites such as YouTube and Vimeo, and motion loops.',
      'A line under the stage buttons says what Auto sees and which layout it uses. Choose another layout for each kind under Stage layout.',
      'PowerPoint and presentations used a layout with speaker notes before. To keep it, choose “Slides and PowerPoint with speaker notes” for them there.',
      'Motion loops are shown on the stage display, also as the next slide.'
    ]
  },
  {
    title: 'Round 196: Next goes on after a web presentation',
    items: [
      'After the last page of a Canva design, Google Slides or another web slide show, Next goes on to the next slide by itself: keyboard, clicker, phone and buttons.',
      'Previous on its first page goes back to the slide before it.'
    ]
  },
  {
    title: 'Round 195: the stage follows web pages',
    items: [
      'Stage display and stage tablets: a web page now shows the page the audience is on, not only its first page.',
      'Extra outputs show web pages too, while the audience screen is open.'
    ]
  },
  {
    title: 'Round 194: cleaner slide transitions',
    items: ['Audience screen: with Crossfade, Wipe, Cover, Drop and Circle, the old words now leave as the new slide arrives.']
  },
  {
    title: 'Round 193: more to design with',
    items: [
      'Slide designer: 53 more ready designs, with new groups for Christmas, Easter, baptism and communion, and children and youth.',
      'Elements: many more shapes, lines, picture frames, ready blocks and icons, with buttons to show one kind at a time.',
      'Styles: Looks change the colours, fonts and heading of a slide in one press.',
      'Animate: more ways to arrive, leave and get attention, and eight more slide transitions.'
    ]
  },
  {
    title: 'Round 192: more room in every editor',
    items: [
      'The song, countdown, audience layout, stage layout, second screen and extra outputs editors now open as large as the slide designer, with a larger picture to work on.',
      'Stage layout editor: the sample words show again in the preview.',
      'Extra outputs (Pro) can open by themselves when LeurCast starts and more than one display is connected.'
    ]
  },
  {
    title: 'Round 191: handles that turn with everything you pick',
    items: [
      'Slide designer: the round turn handle is now at the bottom of what you pick, for one object and for several. Where there is no room below, it is at the right side.',
      'The frame and the eight resize handles around several objects now turn with them, and resizing follows the turned sides.',
      'Small objects have their handles a little further out, so none covers another, and the small row of buttons keeps off the handles.'
    ]
  },
  {
    title: 'Round 190: LED side walls, and a stage that follows you',
    items: [
      'Extra outputs (Pro): up to four LED side walls or more audience screens, each with its own shape, text position and background. Audience layout, Set up extra outputs.',
      'Find lyrics: open a result, and the song with its chords is ready to check. Advertisements are hidden.',
      'The stage changes layout by itself for songs, slide decks and PowerPoint, with speaker notes. New: the full song in two columns. Pick a layout by hand to keep it.',
      'Compare up to four Bible versions, side by side or stacked, at the largest size that fits.',
      'Text slides in a playlist open in the slide designer: Edit text slide, Open in the slide designer.'
    ]
  },
  {
    title: 'Round 189: nothing quietly left out',
    items: [
      'Songs lists every song. It stopped at 1,000 without a word, and is quicker now with a big library.',
      'In Deleted songs, pick several (or Select all) to restore them or delete them permanently.',
      'The phone remote and the technician desk can find any photo or video by name, not only the newest 120.',
      'Importing more than 500 files works, and a slideshow says so when photos do not fit.'
    ]
  },
  {
    title: 'Round 188: big song libraries',
    items: [
      'A song file with your whole library can be imported again. Up to 5,000 songs or files at a time (it was 500 songs and 200 files), and the live controls stay quick meanwhile.',
      'A song file adds its arrangements to songs you already have, as backups do.',
      'Importing a playlist tells you what was left out.',
      'A video you replace shows at once under a countdown design on the stream.'
    ]
  },
  {
    title: 'Round 187: songs for the musicians, and arrangements that travel',
    items: [
      'Save songs as ChordPro (.cho), with their chords, for the chord apps musicians use: Settings, Backup & import, Songs. One song or the whole library.',
      'A backup or playlist brought in adds its arrangements to songs you already have. Your own arrangements, words and look stay as they are.'
    ]
  },
  {
    title: 'Round 185: everything stays where you set it',
    items: [
      'Macro cues stay with their own slide when you add, remove or move slides. Each text, media and Bible slide in a service has its own cue: if you set one on such a slide before, please check it.',
      'A new item or service never takes over the timeline or start time of a deleted one, and a copied service keeps the timelines and cues of its items.',
      'Song files and backups now keep song arrangements. Backups also keep named points in videos and your order of services and presentations. Make a new backup after this update.',
      'Settings restored on another computer point at the right pictures, music, slides and services. What is not there is left out, and LeurCast tells you.'
    ]
  },
  {
    title: 'Round 184: check your songs',
    items: [
      'Songs, the list button next to Deleted: Check songs finds chords and “(Repeat Chorus)” lines that the audience would read as words, in the whole library. You see each slide now and afterwards, correct the songs you tick, and can put them back.',
      'Song files: chord lines are put over the right letters, and parts that are only named again get their words. ChordPro files (.cho, .chordpro, .crd) can be imported.',
      'Chords in German (H, Fis) and Do-Re-Mi writing are understood and kept as B, F# and so on.',
      'Import this song reads pages that put every word in a box of its own with the chord on top.'
    ]
  },
  {
    title: 'Round 183: chords and repeats in imported songs',
    items: [
      'Chords on a page, or in a chord sheet you paste, are put over the right letters. Musicians see them on the stage screen; the audience does not. Untick Keep the chords to leave them out.',
      'New song and the Lyrics text tab notice pasted chord lines too, and put them into the words with one press.',
      'Where a page only says Chorus again, Write them out fills in the words. Parts without words make no blank slide.',
      'Closing the import window asks first when you changed the words.',
      'Fixed: chord lines and names such as “Chorus x2” were imported as lines to sing.'
    ]
  },
  {
    title: 'Round 182: import a song from the web, and free buttons around the slide',
    items: [
      'Import this song: in Songs, Search online lyrics, open a result and press the button. LeurCast finds the words on the page and shows them for checking, with the finished slides beside them.',
      'Before importing, choose the most lines on a slide, text size, alignment, line spacing, place and look. Lines that belong together stay together.',
      'Import as a new song, a new presentation, slides added to a presentation, or the words of the open song. Nothing you have is replaced without a question.',
      'The source is shown and kept with the song, and the window warns when words seem to be missing. Pages that do not allow copying are left alone; paste or type the words instead.',
      'Fixed: on the Presentations page, an object larger than the slide covered the buttons around it so they could not be pressed.',
      'Fixed: pressing Enter on an object in the slide editor also put the slide live.',
      'Fixed: large windows ran off the edge in a small app window or with Interface scale above 100 %.'
    ]
  },
  {
    title: 'Round 181: online lyrics in Songs, and animations you can see before you choose',
    items: [
      'Search online lyrics: in Songs, the button under the search looks up a title, an artist or a few words with Google (or Bing or DuckDuckGo) beside your songs. Drag over the words on a page, press Use selected text, check the song, and create it. Nothing is saved or replaced before you say so.',
      'The lyrics panel can be made wider, filled over the slide area, folded to the side or closed. It says when there is no internet, and never shows or sounds on the screens or the stream.',
      'Animate shows every effect at once on the object you picked: point at one or press it, change its direction, speed or wait, and it plays again. Replay, Cancel and Apply are at the bottom. The live screens never play a tried animation.',
      'Fixed: with fewer window animations (also switched on by Light mode and the automatic performance engine) effects did not play in the designer, so it looked as if they were not added.',
      'Fixed: an object that leaves on a click was missing from the slide while editing, and one that grows was drawn too large.',
      'Fixed: changing the length for several objects at once gave them all the same effect and wait. Now only what you change is changed.',
      'New under Animate: Move, with straight and curved paths you can drag on the slide. Curved paths now run smoothly; before, they stopped a little at every point.'
    ]
  },
  {
    title: 'Round 180: the slide designer checked, and cameras that stay on',
    items: [
      'The Getting started tour now frames the part it talks about at every interface scale. Before, the frame was beside it at any scale other than 100%. The arrow keys turn the pages of the tour and no longer change the live slide behind it.',
      'Ctrl+A picks everything on the slide, wherever you clicked last in the designer, and also on the slide in Presentations. All picked objects are clearly marked. The arrow keys then move them; before, an arrow could send the next slide live.',
      'Cut out a person: pick a picture, press Remove the background, then Cut out the person. It works in a busy room too, and is done on this computer. One Undo brings the picture back.',
      'Share your designs: under My designs, save one or all as a file, and open a file from another church.',
      'When a camera cannot be opened, the camera before it stays on the stream. Before, the stream lost its camera until the new one worked.',
      'The camera preview no longer holds a camera that the stream needs.',
      'A camera placed on a slide now shows on the stream and in recordings while no audience or second screen is open. Before, the stream showed only its name.',
      'Words on the stream, in OBS and in vMix now have the same letters and line breaks as on the audience screen.',
      'Rounded boxes can have even corners. The ready designs use them; slides you made before look the same.'
    ]
  },
  {
    title: 'Round 179: the new slide designer',
    items: [
      'The slide designer is new: tools and ready designs on the left, the slide in the middle, everything about the picked object on the right, and your slides along the bottom. Open it with the pencil on a presentation slide, or with “Add & design…”.',
      '35 ready designs for worship, sermons, verses, lyrics, announcements, events, giving, welcome, countdown, prayer and general use. Change the colours or fonts of a whole slide with one press, and keep your own slides under My designs.',
      'Shapes, icons, lines, arrows and picture frames, with gradients, outlines, shadow and glow. Curved words, highlights and other text effects. Crop, mirror and filter pictures, put them in a shape, or take away a plain background.',
      'Animations: how an object arrives, gets attention and leaves, by itself or when you press Next. A timeline shows who moves when, Play shows the slide as the church will see it, and there are presets for a whole slide.',
      'Pick several objects, group, lock, hide, line up and spread out, with guides, a grid, rulers and safe margins. Undo, copy and paste work everywhere, also from other programs.',
      'The stream, OBS, vMix and recordings now play the clicks, effects and transition of each slide as the audience screen does. Before, they showed only part of them.',
      'The transparent link for OBS and vMix is now really transparent. Before, it was black where the slide was empty.',
      'Pictures and videos inside shapes are now included in backups and exports.'
    ]
  },
  {
    title: 'Round 178: lip sync, and a check of the whole app',
    items: [
      'The picture is no longer ahead of the microphone in the stream, the feed for OBS and vMix, and recordings. The microphone’s real start is measured each time; before, it was up to half a second late with some devices.',
      'In long recordings the microphone no longer slides slowly out of sync and back.',
      'The camera’s own delay is measured while you are live, and corrected without a jump.',
      'New: Lip sync, on the Streaming page. See what is measured, set the microphone earlier or later by hand, and check a recording or any video of someone speaking. LeurCast can save a corrected copy, with the same quality.',
      'If you had set a microphone delay by hand, it starts again at 0, because LeurCast now does that part itself.',
      'The buttons at the bottom of the window no longer touch its edges.'
    ]
  },
  {
    title: 'Round 177: warnings and log lines from a church test',
    items: [
      'LeurCast now warns when the feed for OBS and vMix has had no sound for 20 seconds. Before, it only did so during a stream to a service.',
      'When a microphone was heard before and then goes silent, the message also names noise suppression as a possible cause, and where to turn it off.',
      'The log says when a camera or video on the stream stood still for more than half a second, what changed at that moment, and how long each step took.',
      'Countdown designs also show on the stream in a development run (npm run dev).'
    ]
  },
  {
    title: 'Round 176: fixes for replaced videos and for music on the stream',
    items: [
      'Fixed: after a video file was replaced, found again or made smoother, the audience screen could go on playing the old one. The new file is now used the next time it is shown.',
      'Fixed: background music on the stream stayed loud under a video. It now gets quieter there too, by the setting “Music gets quieter under videos”.',
      'Fixed: a song on Repeat one had a short silence on the stream before it began again.',
      'A replaced picture shows on phones within 5 minutes. Before, it could take an hour.',
      'The report for support also takes out this computer’s saved keys, passwords and PIN by their value, and camera passwords in addresses.'
    ]
  },
  {
    title: 'Round 175: one report file, and the stream’s picture and sound on the technician desk',
    items: [
      'While a stream, the feed for OBS and vMix, or a recording runs, the log notes LeurCast’s memory and processor use after a minute and then every 5 minutes.',
      'Settings › Application › Diagnostics › Report for support has Save with the log: the report, the stream’s settings and the log of the last 24 hours in one file, without stream keys.',
      'The technician desk shows a small picture of what the stream shows.',
      'The technician desk has sound meters for video sound, background music and the camera microphone.',
      'A picture or video file you replace during a stream is used the next time it is shown. The stream does not have to be restarted.',
      'Fixed: background music that was switched on in the stream mixer was not heard on the stream.'
    ]
  },
  {
    title: 'Round 174: the microphone on the technician desk, more for scenes, and safer media',
    items: [
      'The technician desk shows the level of the microphone, says for how long it has been silent, and can change to another microphone during the stream.',
      'Pre-service scenes can show a single picture or a motion loop, and play a video a set number of times.',
      'Saved transitions are buttons in the stream bar: one click uses one. Save keeps the present transition under a name.',
      'The phone and the desk mark slides that cannot go to Stream only, and say why.',
      'Fixed: the list of unused files in the Media library could include files that are used in presentations, scenes, countdowns, props or layouts. It no longer does.',
      'Fixed: a video could be black on the stream after its file was replaced or another library was restored.',
      'Fixed on Mac and Linux: each video played during a stream left a small helper program running until the stream ended.'
    ]
  },
  {
    title: 'Round 173: a clean start in OBS, and complete recordings',
    items: [
      'OBS and vMix now begin with a picture that is on time. Before, the feed could start with old pictures, a jump and a short stop, and OBS then stayed 1 to 4 seconds later than needed.',
      'Announcement loops (Timers & messages, Props) now show on the stream, the feed for OBS and vMix, and the web pages. They turn at the same moment as on the audience screen.',
      'A recording with its own size that cannot keep up next to the feed is now one complete file from its first second. Before, its first 10 to 16 seconds were short.',
      'Changing the microphone during a recording that LeurCast draws itself no longer leaves about 2 seconds out.'
    ]
  },
  {
    title: 'Round 172: the camera keeps moving when a video starts or ends',
    items: [
      'On the stream, the feed for OBS and vMix, and the recording, the camera no longer stands still while a video loads or when it ends.',
      'A video put live before any audience screen is open now plays on the stream. Before, it stayed on “loading”.',
      'With the OBS connection turned on, the log says where OBS loses frames: the network, the encoder or the graphics.',
      'The log blames low light for a slow camera only when the camera itself sends too few pictures, not when the computer is busy.'
    ]
  },
  {
    title: 'Round 171: a warning when the microphone is silent',
    items: [
      'LeurCast now warns when no sound comes from the microphone during a stream, the feed for OBS and vMix, or a recording, even while a video plays. It says so after 30 seconds, or after 3 minutes when the microphone was heard before.',
      'The Mic button keeps a “!” until the microphone is heard again. A microphone muted in LeurCast’s own mixer gives no warning.'
    ]
  },
  {
    title: 'Round 170: recording next to the feed for OBS no longer disturbs either of them',
    items: [
      'Fixed: motion loop videos were made in the background while OBS or vMix read the feed. They now wait until the feed ends.',
      'Fixed: a recording with its own size had no camera and dropped to 10 pictures a second while the feed used the camera, and it disturbed the feed. It now saves the same picture and sound as the feed, and a message says so.',
      'If the computer cannot keep up with such a recording next to a stream or the feed, it goes on in a new file with the program instead of with fewer pictures.'
    ]
  },
  {
    title: 'Round 169: picture and sound stay together in recordings with their own size',
    items: [
      'Fixed: in a recording with its own size, a video’s sound came after its picture. The recording now makes that sound from the video file itself, as the stream does.',
      'Fixed: the picture ran ahead of the sound at the start and after every change of microphone.',
      'Fixed: such a recording could drop to 10 pictures a second on a computer that kept up well.',
      'Changing the microphone during a recording no longer leaves a gap in it.'
    ]
  },
  {
    title: 'Round 168: recordings with their own size keep their full length, and picture and sound stay together',
    items: [
      'Fixed: a recording with its own size could come out much shorter than the service (and play too fast) when the computer was busy.',
      'Fixed: in such a recording with a microphone, the picture could run more than a second ahead of the sound.',
      'If the computer cannot keep up with the chosen size, the recording goes on with fewer pictures a second and tells you, and a file that is too short is reported in the log.',
      'Settings › Performance shows the right processor share for LeurCast (before, it was far too low).'
    ]
  },
  {
    title: 'Round 167: every motion loop as a video, no flash at the loop start, and Loop on stream',
    items: [
      'Event Motion and Worship Sunrise now get their smooth video too. Worship Sunrise repeats every 4 minutes: six slow layers move a little faster or slower than before.',
      'Fixed: motion loop videos showed a short dark flash each time the loop started again. They are made again by themselves.',
      'Settings › Performance shows whether the loop on the stream plays from its video or is drawn by the processor.'
    ]
  },
  {
    title: 'Round 166: the recording gets its microphone back, smoother countdowns on the stream, and four fixes',
    items: [
      'A recording with its own size now uses the microphone again by itself when it is plugged back in, as the stream does.',
      'Motion loop videos are used from the moment LeurCast opens (before, only after a minute and a half), also behind countdowns on the stream.',
      'Settings fits the window without a scroll bar on its page list, and the tour card is never cut off at the top of the window.',
      'The Help & Shortcuts button shows the angel picture, in a dark and a light version that follow the window style.',
      'Songs › Background… now changes what you see, also on songs whose slides have their own backgrounds.'
    ]
  },
  {
    title: 'Round 165: smoother, lighter motion loops on the stream, and change the microphone during any recording',
    items: [
      'The built-in stream (and OBS / vMix) now plays the smooth pre-made videos of the motion loops instead of drawing them, which takes about half as much of the computer while streaming. The loop looks the same and never goes blank.',
      'A recording with its own size and quality now changes microphone straight away. It goes on in a new part, and the parts are joined into one file when you stop.',
      'If the microphone stops during such a recording, the recording goes on with the backup microphone instead of ending.'
    ]
  },
  {
    title: 'Round 164: a backup microphone, listen before you switch, video sound with no audience screen, more loops as videos',
    items: [
      'If the microphone stops during a stream or recording (unplugged, switched off), the stream no longer ends: it goes on with a backup microphone you choose (or without a microphone), and uses yours again by itself when it is plugged back in.',
      'Listen to any microphone or sound input for a few seconds and see how loud it is before you choose it. Listening does not touch the stream or the recording.',
      'A video keeps its sound while no audience screen is open (closed or crashed). When the screen comes back, the sound goes back to it, without playing twice.',
      'Your own motion designs, the four long built-in loops and the small monitors on the main screen now use the smooth pre-made videos too. A video that becomes ready while its loop is on screen fades in at the same point, without a jump.'
    ]
  },
  {
    title: 'Round 163: the LeurCast logo on screen names, choose the microphone, lighter motion loops',
    items: [
      'When the Audience Display, Stage Display or Second Screen opens, its name shows with the LeurCast logo for two and a half seconds, then fades out by itself. It stays clear over light and dark slides.',
      'A new Mic button beside Black screen, and a Microphone / sound input card in Settings > Audio: see which microphone or sound desk input the stream and recordings use, choose another, and the list updates when a device is plugged in or out.',
      'Choosing another microphone while streaming or recording now takes effect at once (the sound pauses for about a second; viewers stay connected and the recording keeps going). If it cannot be opened, the previous one comes back.',
      'Most built-in motion loops are drawn once into a seamless video while the computer is free, and the screens play that instead of drawing the loop all the time: much less work for the computer during a service.'
    ]
  },
  {
    title: 'Round 162: screens that come back where they were, faster countdowns',
    items: [
      'Closing the audience screen or the stage display, or a screen crashing, no longer stops or restarts the video. The time keeps running, and the screen that opens again carries on at the same place with the same slide, background, countdown or web page.',
      'Drawn countdowns draw two to four times faster with the same picture (Christmas scene about 7 to 20 frames a second on the test computer), and live countdowns change their digits more smoothly.',
      'In Auto, LeurCast lightens the operator window by itself when the computer stays overloaded and gives it back when it is calm again, slowly and one step at a time. The audience screens, stream and recordings are never changed. Settings > Performance shows what it is doing.',
      'Settings > Performance > System shows the processor and memory used by each window.'
    ]
  },
  {
    title: 'Round 161: smoother video, lighter on the computer',
    items: [
      'A playing video is decoded at full size only for the audience screens. The Live monitor, previews and stage display play a small copy made in the background while nothing plays. With a video and the stage display live, LeurCast used about a third less processor time and 200 MB less memory in our test.',
      'A slide hidden under a full-screen video or Black screen now rests: its moving background pauses and carries on where it was when it is seen again.',
      'The speed check says whether a video is decoded by the graphics card or the processor, and whether another video was playing during the test, with advice for each.',
      'Settings › Performance: the video row no longer squeezes its label.'
    ]
  },
  {
    title: 'Round 160: real slide previews, the desk keeps phone screens on',
    items: [
      'Moving backgrounds (Light Ribbon, Light Tunnel and the others) now show in desk and phone remote previews, also behind song words, instead of a black card.',
      'Canva, Vimeo and other web pages show their own picture in previews once they have been on the audience screen.',
      'On phones and tablets the technician desk keeps the screen on while you are signed in, and says so in its header.',
      'The phone remote shows the countdown time on its live card.'
    ]
  },
  {
    title: 'Round 159: stream sound on the technician desk, live countdown card, Vimeo pictures',
    items: [
      'Technician desk › Streaming: a Stream sound box with levels and On / Off for the sound desk / microphone, video sound, background music and camera microphone (the same settings as the Streaming page).',
      'The desk can pick the stream’s sound device from the main computer’s own list while the stream and recording are off.',
      'A live countdown item’s card on the desk shows the countdown as it runs.',
      'Vimeo slides show the video’s own picture in the desk’s and phone remote’s previews.'
    ]
  },
  {
    title: 'Round 158: technician desk navigation, Back to, real previews, Bible double-tap, full screen',
    items: [
      'Technician desk: Next and Previous always go on to the next or previous slide, through web pages (Canva, YouTube, Vimeo), countdowns and videos. A Web page box turns a web page’s own slides.',
      'Technician desk: Back to … returns to the service after a detour, as the operator’s own button does.',
      'Technician desk: slide previews look like the screen (backgrounds, motion loops, pictures, video posters, YouTube pictures, countdowns).',
      'Technician desk: double-tap a Bible verse to send it to the output; Preview reads Prev on phones; video and music times stay on one line.',
      'Technician desk on phones and tablets: double-tap an empty part of the page (or Full screen) to fill the screen, again to leave.'
    ]
  },
  {
    title: 'Round 157: Reconnecting banner, hold to confirm, desk on the Home Screen, lighter sync',
    items: [
      'Phone remote and technician desk: when the Wi-Fi drops, a Reconnecting banner shows and the last picture stays until LeurCast answers again. A desk that was signed out meanwhile goes back to the sign-in and says why.',
      'On a phone, Start stream, Stop stream and Blank need a one-second hold (a bar fills the button); a tap only reminds you. Showing the output again is one tap.',
      'The technician desk can be added to the Home Screen as “LC Desk” and opens in its own window.',
      'Phones and desks now get only what changed instead of the whole state, and the desk’s stream and computer figures at most once a second when nothing else changes: less work for the main computer with several devices connected.',
      'Fixed: a song with a long title (over 120 characters) could not go live; one long word without spaces could widen the phone remote so far that its tabs could not be tapped; chat quick replies ran off the screen; the Bible bar covered Search on a phone held sideways.'
    ]
  },
  {
    title: 'Round 156: the technician desk on phones, and coloured icons',
    items: [
      'The technician desk now fits a phone: a tab bar at the bottom with More for every section, a live bar with Previous and Next, and larger buttons. Turned sideways it keeps the controls in view; tablets show all sections across the top.',
      'Icons have colours by what they do (red for what goes out live, green to start, blue to move through the service, cyan for cameras and pictures), in light and dark. The sun/moon button switches the theme.',
      'Fixed: on the desk’s Audio section, long song names pushed the playlists and music library past the edge of the card. Names now wrap to two lines and the buttons stay in view on every screen size.'
    ]
  },
  {
    title: 'Round 155: Performance and What’s New pages, a fuller technician desk, lighter remotes',
    items: [
      'Settings › Performance and Settings › What’s New are pages of their own. Application keeps the version and updates.',
      'Technician desk: every button has an icon, and new sections Actions, Stage, Flow, Slides, Bible and Chat sit next to Streaming, Cameras, Audio and Media. The audience screen stays in view on the right. Each section shows only with the matching permission.',
      'Phones and desks cost the main computer less: the state is prepared once for all of them, the chat is fetched only when there is a new message, and the screen picture for phones is taken at most about twice a second. Measured with 20 devices, a motion loop, a camera and recording: no extra dropped frames on the audience screen.'
    ]
  },
  {
    title: 'Round 154: technician desk and Recommended for this computer',
    items: [
      'Technician desk: an off-stage technician runs the stream, cameras, sound and media from another computer’s web browser on the same network. Turn it on in Phone, OBS and vMix; you allow each new computer once, and can remove it any time. The slides stay with you.',
      'Settings › Performance shows this computer’s processor, graphics cards and drivers, memory, encoders, video decoding and displays, what slows it down right now, and four profiles with “Recommended for this computer”. Applying shows the changes first and never touches the cameras.'
    ]
  },
  {
    title: 'Round 153: the transition row fits',
    items: ['In the stream bar the transition row no longer runs off narrow screens: the effect list reads “Transition: Crossfade”, the length list is narrow, and the saved list takes what is left.']
  },
  {
    title: 'Round 152: saved layouts in macros, two cameras in Equal, a live picture of the draft',
    items: [
      'Macros: new steps “Saved camera layout” (stream, projector or both) and “Stream transition (saved)”.',
      'Equal with two cameras: the other picture can be a second named camera. You can choose it after “Two cameras at once” (Settings › Camera) has measured this computer. Until the second camera plays, the slides stay in its place.',
      'Streaming layout draws the layout you are arranging live, with the camera and the slide on screen now. “Show the diagram” switches back to the diagram.'
    ]
  },
  {
    title: 'Saved transitions and saved camera layouts',
    items: [
      'Save a transition (effect and length) by name and pick it next to Transition in the stream bar or in a scene step. Soft, Quick and Glide come ready.',
      'Save whole camera layouts (kind, size, place, background) by name in Streaming layout, and switch to them in one click from the camera strip, the phone remote or the Control API.',
      'Renaming or deleting a saved one never changes a scene or what is on the stream.'
    ]
  },
  {
    title: 'Streaming layout, two equal pictures, and a transition for each scene step',
    items: [
      'Streaming layout, next to Stage layout: the camera on the stream with presets you preview and then apply, the stream bar, stream layouts and scenes, in one place. It never changes the audience screen or the stage display.',
      'New camera layout Equal: the slides (or a video) and the camera at the same size, each in its own shape with no black bars, on a background of your choice (colour, blend, picture, video or motion loop). Set the size, the space between them and the height. For the stream and the audience screen.',
      'Each step of a pre-service scene can have its own transition and length.',
      'Scenes can be copied.'
    ]
  },
  {
    title: 'Stream transitions, scenes that play on, and the phone remote on 5 GHz',
    items: [
      'Transitions on the stream: Crossfade, Move, Fade through black, Cut, Slide, Wipe and Zoom, 250 ms to 3 s, for camera layouts, camera and slides, other cameras, videos, scenes and layouts. Choose them in the stream bar.',
      'End Live no longer stops a pre-service scene playing on the stream, and the next video of a scene is loaded in advance, with no black frame between videos.',
      'The stream picture no longer falls behind its sound after a moment of heavy work.',
      'The connection check shows the Wi-Fi band and gives advice for 5 GHz Wi-Fi; LeurCast logs the new phone link when the network changes.',
      'The camera opens more reliably on other PCs, and the log shows the frame rate it really sends.'
    ]
  },
  {
    title: 'Smoother feed for OBS and vMix, and layouts in scenes',
    items: [
      'Videos on the stream and the feed for OBS and vMix no longer stutter, and the feed no longer stops for a moment every 20 seconds while a video plays.',
      'A pre-service scene can use a stream layout while it plays and another when it ends.',
      'The stream bar\'s monitor shows the layout: background, the program in its box, logo and words.'
    ]
  },
  {
    title: 'Saved stream layouts and the countdown camera on the stream',
    items: [
      'Keep several stream layouts by name and switch between them from the stream bar, the phone remote, the Control API or Companion 1.5.0.',
      'A countdown with a camera behind it now shows the camera on the stream, the feed for OBS and vMix and the recording too.'
    ]
  },
  {
    title: 'Stream layout and countdown designs on the stream',
    items: [
      'Countdown designs (built-in, premium, live and your own) now show on the stream, the feed for OBS and vMix and the recording, as on the projector.',
      'Stream bar › Layout: a background (colour, blend, picture, video or motion loop), the program in a box you size and move, and a logo and words over it, on the stream only.',
      'Words on the stream can show {church}, {time} and {date}. The audience screen never changes.'
    ]
  },
  {
    title: 'Pre-service scenes on the stream',
    items: [
      'The countdown screen now shows on the stream, the feed for OBS and vMix and the recording (a design shows there in its plain look).',
      'Stream bar: the countdown on the stream only, and pre-service scenes: the countdown, a promo video and announcement slides, round and round, while the audience screen shows something else.',
      'A scene can hand the stream back to the audience screen by itself when the countdown reaches zero. Phone remote, Control API and Companion 1.4.0 can play and stop scenes.'
    ]
  },
  {
    title: 'The stream from the phone and Stream Deck',
    items: [
      'Phone remote: a "What the stream shows" card with Follow audience, Stream black and the stream\'s own video (play / pause, from the start, loop).',
      'Phone remote Slides: choose Stream only and a tap sends that slide to the stream alone; the audience screen goes on as it is.',
      'Control API and Companion module 1.3.0: buttons for Follow audience, stream black and the stream\'s own video, with lights and the video\'s time.'
    ]
  },
  {
    title: 'Videos on the stream alone',
    items: [
      'Send to stream now plays videos too: the video plays on the stream, the feed for OBS and vMix and the recording, with its sound, while the audience screen goes on with the service (even with a video of its own).',
      'The Stream strip shows the video with its progress, play / pause, from the start and loop. It ends by itself and holds its last picture; Follow audience or End Live takes it off.',
      'Its sound is made by LeurCast on the same clock as its picture, as for the audience screen\'s video, so it stays in step (measured within one frame, the same as the usual way).'
    ]
  },
  {
    title: 'Send to stream: the stream can show its own content, and stream-only logos',
    items: [
      'New Stream strip under the Live monitor: Send to stream puts the Preview slide (an announcement, a countdown, a promo picture, a motion loop) on the stream, the feed for OBS and vMix and the recording only, while the audience screen goes on with the service. Follow audience (or End Live) brings the stream back.',
      'Props have Show on: Audience and stream, Audience screen only, or Stream only. A stream-only logo or LIVE badge never appears on the projector.',
      'Videos and web pages still play on the stream from the audience screen, so their sound stays in step; Send to stream says so instead of sending a picture without sound.',
      'The log no longer counts a still slide as a gap in the stream\'s drawing, and a feed reader that falls behind now gets the right advice (OBS "Encoding overloaded" or the network between the computers).'
    ]
  },
  {
    title: 'Smoother camera changes, a microphone delay for lip sync, and a check of every recording',
    items: [
      'Switching from Slides back to the camera on the stream no longer opens the camera again: the stream keeps it ready for 15 minutes while the projector does not need it, so the camera is back at once and is not lost to another program in between.',
      'Choosing another camera keeps the current picture until the new one is ready, on the stream, the OBS and vMix feed, the recording and the audience screen, instead of showing the slides for a moment (measured: 0.97 s of no camera on the audience screen before, none now).',
      'New in the Stream mixer: Microphone delay (lip sync), 0 to 1000 ms. A camera’s picture arrives later than the microphone, so the voice came before the lips. Clap once in front of the camera and raise the delay until the sound meets the hands. It also applies to the OBS and vMix feed and the recording.',
      'Every recording is read back when it is saved, and its real length goes in the log, with a warning when it does not match the time it recorded.',
      'The OBS steps now say what to do when OBS shows “Encoding overloaded”: that is OBS’s own encoder, and it causes the frozen and skipped pictures and the sound running ahead on YouTube.'
    ]
  },
  {
    title: 'Camera: what each output shows, and the feed’s lip sync back',
    items: [
      'The Camera on bar now shows what the projector and the stream each show (for example “Projector: Camera · Stream: Slides”). A camera left on the projector, by “both”, a look, a macro or Settings › Camera, is marked, with a Camera off button next to it. Click either name to change that output.',
      'When the camera is in use by another program (OBS’s own Video Capture Device, for example), LeurCast tells you once, with what to do; the stream and the feed show the slides until the camera is free.',
      'Each change of the camera layouts is written to the log, naming the output, so the log shows when the projector’s camera came on.',
      'The OBS and vMix feed keeps its picture in step with the sound again after a busy moment: the 0.2 s timeline steps added last time are taken out (they left the picture up to 2.8 s off in the last log).'
    ]
  },
  {
    title: 'Lighter lip sync check on the OBS feed',
    items: [
      'The lip sync check uses the lowest CPU priority while the feed runs alone, and waits longer after checks that could not measure, so the audience screen has more of the computer.'
    ]
  },
  {
    title: 'Offline recording of the program, audience page and SRT',
    items: [
      'Start recording now saves the program itself: the same picture and sound OBS, vMix and the stream get, with no second drawing or encoder. It works while OBS is used and LeurCast does not stream. Settings › Recording can still make its own recording with another size.',
      'Fewer dropped pictures in OBS: the feed gives a busy OBS more time before it leaves frames out, and the log says which program missed frames. In OBS, set the Media Source’s Network Buffering to 2 MB or more.',
      'The audience page for a Browser source: the slides as the audience screen shows them, without the stream’s camera.',
      'SRT: Program feed › Also send it over SRT. OBS or vMix call LeurCast with the SRT address; it recovers lost packets on Wi-Fi or a busy network. The steps for OBS and vMix are written from memory.'
    ]
  },
  {
    title: 'Program feed for OBS and vMix',
    items: [
      'OBS and vMix can now take LeurCast’s whole stream as one source, with its sound: the camera, web pages, videos with their sound in step, motion loops and transitions. Remote › Phone, OBS and vMix › Program feed has the address and the steps (OBS: Media Source; vMix: Stream / SRT input).',
      'LeurCast draws and encodes it once, the same as its own stream, so nothing is drawn twice. It starts when OBS or vMix connects and stops 20 seconds after the last one leaves; several programs can read it at once.',
      'Starting LeurCast’s own stream while OBS reads the feed adds the stream to it without a restart, and stopping the stream leaves the feed running.'
    ]
  },
  {
    title: 'OBS and vMix show LeurCast, not CueDeck',
    items: [
      'A Browser source in OBS or an input in vMix that was added while the app was still called CueDeck is renamed to LeurCast the next time LeurCast connects to it, and LeurCast uses that name from now on. A name you chose yourself is left alone.',
      'The Companion module is now called LeurCast too (version 1.2.0); buttons made with the old module keep working.',
      'Your last recording: LeurCast measured the picture 0.57 s ahead of the sound on its own stream and corrected it; afterwards picture and sound were in step.'
    ]
  },
  {
    title: 'LeurCast checks lip sync on the stream it sends, and corrects it',
    items: [
      'Your last recording still had the picture about 0.2 s ahead of the sound, although every timing report inside LeurCast said all was in step. Something on your PC moves the picture in a way none of those reports can see.',
      'So while a video with sound plays, LeurCast now keeps a few seconds of the stream it sends every 20 s, finds which moment of the video file the picture shows and which moment the sound plays, and moves the video\'s sound by the difference once two checks agree. It stays corrected while LeurCast runs, also for the next streams.',
      'The log shows each check: "Stream lip sync measured on the stream itself: the picture was … ms ahead of its sound", and the correction when it is made.'
    ]
  },
  {
    title: 'Video picture and sound in step when a microphone is used',
    items: [
      'Your last recording still had the picture about 0.27 s ahead of the sound. With an audio device (a microphone or mixer) in the stream, the stream followed the device\'s clock for all its sound. When the device started a little late, silence went in front of everything, so the video\'s sound stayed that much behind its picture until the end. LeurCast\'s own sound now sets the stream\'s timing, and only the device is adjusted to it.',
      'The log now says at the start of a stream whether an audio device is mixed in.'
    ]
  },
  {
    title: 'A smooth start for videos in the stream',
    items: [
      'In your recording the video started with two short sound gaps and a choppy picture at 0:17-0:19. The stream started the video\'s clock as soon as it was told to play, while the audience screen was still loading it, then set it back twice. The clock now waits until the video really plays, so picture and sound start together.',
      'Your recording also showed the picture a steady 0.44 s ahead of the sound. LeurCast now measures how late the pictures reach the encoder on your PC and places the video\'s sound to match. The log says how late they went out ("the pictures went out X ms after their place on the timeline").'
    ]
  },
  {
    title: 'The stream\'s video sound now comes from LeurCast itself',
    items: [
      'Your recording showed the video\'s picture 1.7 s ahead of its sound, and 3 s after a short silence at 2:56. The picture was on time; the sound got held up inside the browser on your PC, by a different amount after every hiccup, so the last update\'s correction never caught it. Now LeurCast reads the video\'s sound straight from the file and puts it into the stream at exactly the moment the picture shows, using one clock for both. A busy computer can no longer push them apart.',
      'Music, the camera\'s sound and the microphone are unchanged. The log says every 30 s how closely the picture kept to its sound.'
    ]
  },
  {
    title: 'The stream\'s picture and sound are lined up by measuring them',
    items: [
      'Checked against your original video: in the stream the picture was about a second ahead of its sound (and 0.4 s before the last update). LeurCast guessed how long the sound takes to reach the stream; on your PC it takes about a second longer than that guess. Now it measures it while you stream: it compares the sound that really went out with the video file\'s own sound, and holds the stream\'s picture back by exactly the difference. It keeps checking, so it fits any computer. In our test it went from 1 s ahead to within 0.03-0.08 s.',
      'The stream no longer jumps back and repeats a few seconds of the song when the audience screen\'s video falls a little behind on a busy computer. Starting, pausing and moving a video still line the stream up at once.'
    ]
  },
  {
    title: 'Smooth video and sound in the stream on a busy computer; clickers with dialogs and search boxes',
    items: [
      'Your recording and YouTube showed the same faults, so they came from LeurCast, not from YouTube: on a busy computer the stream\'s video slowed to about two thirds of its speed, its sound had short silences about every second, and every 10 seconds it jumped ahead. The cause: the stream\'s sound was made in tiny pieces that a busy computer could not always serve in time, and every late piece slowed the clock the video plays by. The pieces are now ten times longer, and under the same load the video and its sound kept normal speed with no silences.',
      'The stream\'s copy of a video now takes its sound from its own sound-only player; the picture follows it, so a slow picture can no longer hold the sound up.',
      'Next and Previous from a clicker, the keyboard or the phone now work with a dialog, menu or question open and from a search box. Page Down and Page Up always turn the slides; the arrows turn them from an empty field and move the cursor once you have typed. Multi-line text boxes, sliders and lists keep their keys, and the key you press while setting a shortcut is recorded, not used.'
    ]
  },
  {
    title: 'Clickers everywhere; Canva turned by the clicker; a cleaner start for YouTube\'s sound',
    items: [
      'Next and Previous, from the keyboard, a presentation clicker or the phone remote, now move what is live from every page of LeurCast (Bible, Media, Songs, Settings…), also with a menu open or while you click in a web page. The audience screen, stage screen and your screen stay in step.',
      'While a Canva design, Google Slides, PowerPoint for the web or another web slide show is live, Next and Previous turn its own slides on every screen and the stream, without the mouse and without leaving LeurCast. Use Next item (Ctrl+Page Down) to move on.',
      'The stream to YouTube now starts its sound with one complete set of sound settings, as OBS does, instead of an empty one first. LeurCast\'s own recording of your stream was clean; please tell us whether YouTube\'s copy still crinkles.'
    ]
  },
  {
    title: 'Sound stays with the picture; camera corners in one click',
    items: [
      'If your PC stalls for a moment while streaming, the sound of a playing video could end up about half a second behind its picture for the rest of the stream. The stream page now notices this within about a second and lines the sound up with its picture again (the log says when). The sound also now follows its picture about 20 ms more closely.',
      'The Camera button in the bottom bar now shows every camera as soon as you add it in Settings › Camera, and has Top left, Top right, Bottom left and Bottom right buttons to move the camera at once, without stopping slides, videos, the stream or the recording.',
      'YouTube\'s own copy of your stream has no crinkle, and its video now shows every picture: the crinkle came from capturing the screen while YouTube played.'
    ]
  },
  {
    title: 'Smoother video in the stream',
    items: [
      'On Windows a video in the stream could miss a few of its pictures each second (small stutters). The stream page and the stream\'s clock both run 30 times a second but not in step, and whenever two pictures arrived between two ticks the first was lost and the next tick repeated a picture. Both now go out, one per tick.',
      'Your backup recording shows the stream\'s sound leaves LeurCast clean: it never ran short or was cut, and the clicks heard on YouTube are not in it.'
    ]
  },
  {
    title: 'More detail on the stream sound in the log',
    items: [
      'The Stream health line in the log now also shows how LeurCast\'s own sound (videos, music) is handed to the stream: how much sound waited, the speed correction, and whether the sound ever ran dry or had to be cut. This helps find the crinkle some streams have on YouTube. How the sound and picture are handled has not changed.'
    ]
  },
  {
    title: 'Clean sound on YouTube',
    items: [
      'The crinkling-paper noise heard on YouTube (but not in the recording) is gone. The sound desk input stamps its sound with the computer\'s clock, so the sound\'s timestamps were slightly uneven; a player plays the recording in order, but YouTube places the sound by its timestamps and cut it at every unevenness. The desk sound is now made into one even run before it is encoded, following the desk\'s clock by an amount too small to hear.'
    ]
  },
  {
    title: 'Motion loops and the camera in the stream, and a lighter Audience Screen',
    items: [
      'Your own motion designs (made in the motion loop editor) and imported loops now show in the stream and the recording as on the Audience Screen, with their colours, speed, mirror, slow zoom and overlays. They used to show only the plain background colour there.',
      'The camera now shows over a website slide (YouTube, Canva and others) in the stream, where the stream\'s camera layout puts it, also when the Audience Screen has no camera or has it in another place.',
      'If the camera stops sending pictures, the stream opens it again by itself after 4 seconds and the log says so.',
      'Motion loops with snow, dust, streaks or clouds use far less memory (about 250 MB less per screen) and play smoother. Colour, mirror and zoom on your own designs are now drawn in one step instead of over the whole screen, so the Audience Screen keeps a steadier frame rate.',
      'The stream\'s copy of a website takes a picture of just the page 12 times a second instead of copying every frame of the whole Audience window, which saves processor time while a website is live.'
    ]
  },
  {
    title: 'Clean stream sound, and the camera in the stream',
    items: [
      'The crinkling-paper noise in the stream and its recording is gone. It came from the stream\'s copy of the screen speeding the video up or slowing it down a little to keep pace (the browser then cuts the sound into pieces and stitches them), and from the sound being picked up on a busy part of the browser. The stream now plays the video at normal speed and takes its sound on the browser\'s audio thread.',
      'Loud videos no longer distort: the sound goes to the encoder at full precision and a limiter keeps it just under full scale (it used to be cut off hard).',
      'Sound and picture stay together: on a 5-minute test stream the sound came a median 22 ms after the picture (between 22 ms before and 61 ms after), inside what viewers notice.',
      'The camera now shows in the stream and the backup recording as set (for example in a corner over the slides), also over a playing video. The stream finds the camera by its name; the log says which camera it shows or why it could not open it.',
      'Fixed a crash at the start of a second stream in the same session ("Array buffer allocation failed").'
    ]
  },
  {
    title: 'Streaming takes far less of the computer',
    items: [
      'The backup recording during a stream now saves the stream itself, as OBS does when it records with the stream encoder. Before, it drew everything a second time and encoded it with a second encoder, so the computer did the work twice while streaming. On the test computer this cut the processor use of streaming by about a third and memory by about 330 MB, and the stream got fewer repeated pictures.',
      'The backup recording has the stream\'s picture size and quality. A recording you start yourself still uses the recording settings.'
    ]
  },
  {
    title: 'Previews lighter again, for a smooth audience screen and stream',
    items: [
      'The slide in Preview no longer plays its video or motion loop by itself; it shows a still picture as it did before, so the computer does not play the same video twice while it is on the audience screen and in the stream. To see it move, use Play in preview on a video item, or choose the Best quality performance profile.'
    ]
  },
  {
    title: 'Streaming and recording back to how they worked before',
    items: [
      'The last two updates changed how the stream and recordings handle video and sound, and made the stream, the recordings and the audience screen less smooth. Those changes have been taken out: streaming, recording and the audience screen work exactly as they did before them.'
    ]
  },
  {
    title: 'Text size up to 2000%, type exact values',
    items: [
      'Text can now be up to 2000% in size.',
      'Size, line spacing, safe margin, letter spacing, transparency and the object effects (opacity, rotate, shadow, glow, outline and more) each have a box to type the exact value. Enter applies it, Escape cancels, Up/Down step it.',
      'Rotate moves in 1° steps and clicks into 0°, 45° and 90°.'
    ]
  },
  {
    title: 'Text size up to 1000%',
    items: [
      'A text box can now be up to 1000% in size (it was 200%). The slider moves in 1% steps up to 200% and 5% steps above, and you can type an exact size in the box next to it.'
    ]
  },
  {
    title: 'Media from your folders, playlist export',
    items: [
      'The media picker now has Local Library and From this computer…: pick pictures, videos or sounds and they are added in one step, no separate upload.',
      'LeurCast remembers where each file came from. A missing or moved file shows a warning above the playlist or presentation, with Relink and Locate….',
      'Playlists can be exported to one file with their songs, presentations, media and every item setting, and imported as a new playlist.'
    ]
  },
  {
    title: 'Handles turn with the object',
    items: [
      'In the slide designer, a turned object (Object › Rotate) now has its frame and eight handles turned with it, and dragging a handle resizes it along its own sides.',
      'Typing in a turned text box happens in the turned box.'
    ]
  },
  {
    title: 'Each countdown keeps its own design',
    items: [
      'Every countdown in a playlist now keeps its own design, colours, background and words. Changing one, or adding a new one, no longer changes the others.',
      'A website in a playlist shows just the page, with a Preview or Live badge, instead of the page plus a grey card under it.',
      'Videos can play in the preview only: Play in preview, pause, back to the start, loop and the position bar. The audience sees nothing until Play on the audience screen.'
    ]
  },
  {
    title: 'Free, Pro and Studio, as on the website',
    items: [
      'Pro now covers websites and YouTube on screen, the built-in motion loops, more countdown designs and the Countdown designer, the MP3 player with background music and audio routing, Planning Center, and Bible downloads and imports.',
      'Studio now covers macros, looks, timelines, lighting, MIDI and schedules, the premium motion loops and countdowns, and Stream Deck and Companion control.',
      'Free keeps everything a service needs: services, songs, stage display, presentations, five Bibles, pictures and videos, three countdowns, Quick Show, one audience screen, the phone remote, cameras with OBS and vMix, viewer chat and backups. What you have already made keeps working.'
    ]
  },
  {
    title: 'Resize and move with a finger',
    items: [
      'On a touch screen, the eight handles and the boxes themselves now follow one finger in the slide designer, as they already did in the countdown, stage and audience editors. Before, a finger drag on a slide box could stop halfway because the window took it as a scroll.',
      'A drag that the system cancels (for example a second finger or a palm) now ends cleanly in every designer.'
    ]
  },
  {
    title: 'Rotation back to 0°, and handles you can always reach',
    items: [
      'The Rotation slider in the countdown designer now clicks into 0° (and every 45°) when you drag near it. Before, it had 361 steps in a short slider and could jump from −1° to 1°.',
      'Type an exact angle in the box next to Rotation, or press 0° to put the box straight again. The arrow keys still turn it one degree at a time.',
      'The picked box is always on top for the mouse, so its handles work even where another box covers them.',
      'Handles past the edge of the screen area, such as the corners of a turned box, are no longer cut off and can be dragged.'
    ]
  },
  {
    title: 'Eight resize handles on every object',
    items: [
      'A picked box in the slide designer, the countdown designer and the stage and audience layout editors now has eight handles: one at each corner and one on each side. Before, only the bottom-right corner resized it.',
      'Drag a corner to change the width and height together, or a side to change only that side. The side across from the handle stays where it is, so the box no longer moves while you resize it from the top or the left.',
      'Hold Shift to keep the proportions, or Alt to grow and shrink around the middle. In the slide designer a dragged side snaps to the centre, the edges and other boxes.',
      'A turned box in the countdown designer resizes along its own sides, and its handles and cursors turn with it. A logo in the audience editor always keeps its shape.'
    ]
  },
  {
    title: 'Song backgrounds on air and the stage Next slide',
    items: [
      'Each song slide now shows its own motion loop on the audience screen, the Live monitor and the stream. Before, the first slide’s loop stayed for the whole song.',
      'Stage display: Next slide shows the coming slide also when it starts the next song or item, and shows pictures as pictures.',
    ],
  },
  {
    title: 'YouTube videos, picking slides in a service and the folded list',
    items: [
      'Clicking a video on the YouTube home page or in its search on a slide now plays it in YouTube’s player, instead of a grey box.',
      'In a service, Ctrl+Click (or Shift+Click) slides of a song or presentation, then Background… gives them one background. The first slide you clicked stays picked too.',
      'The folded list on the left no longer lets the list show through it.',
    ],
  },
  {
    title: 'Countdowns in services, song backgrounds and web pages',
    items: [
      'Edit content on a countdown in a service now changes that countdown: its time and caption show on its card after Done. The look stays shared by every countdown.',
      'Songs: All slides… gives every slide one background. If a service shows one background on all of a song’s slides, Change background… says so and can remove it.',
      'When a web page on a slide does not load, the reason shows under the preview instead of an empty box.',
    ],
  },
  {
    title: 'Recordings, stream sound, YouTube, playlists and songs',
    items: [
      'Recordings keep going until you press Stop, show the right length and have the app’s sound in step with the picture.',
      'Stream sound no longer crackles: the sound is smoothed and a limiter stops loud moments from distorting.',
      'YouTube and Vimeo videos on a web slide now play in the installed app.',
      'A countdown in the service order shows its real design, and Edit opens the right editor: Countdown, Motion design, Song or text slide.',
      'In a song, Ctrl+Click picks several slides; Background… changes them all at once, and you can drag slides into a new order.',
      'The left sidebar now opens and closes in one smooth movement, and its icon flips to show which way it goes.',
    ],
  },
  {
    title: 'LeurCast website, updates and taskbar icon',
    items: [
      'The website is now leurcast.badua.uk (Settings › Application, Licence and Support open it).',
      'Updates come from the LeurCast releases. A releases repository saved in Settings › Updates that named the old CueDeck one is cleared, so it follows the official LeurCast releases.',
      'The taskbar and window icon is the Sky Blue LeurCast mark. If an old white CueDeck icon is still pinned, unpin it and pin LeurCast again.',
    ],
  },
  {
    title: 'CueDeck is now LeurCast',
    items: [
      'New name, logo, icons and splash screen. Your songs, services, media, settings, licence, phone remote links and Companion buttons carry on as they were.',
      'On Windows the program is now LeurCast.exe. If phones cannot reach the remote after the update, Settings › Remote offers the firewall fix once for the new program.',
    ],
  },
  {
    title: 'The stream follows the web page on the audience screen',
    items: [
      'Fixed: the stream stayed on the first slide of a Canva design while the audience screen moved on. The stream (and OBS or vMix) now shows a live picture of the page on the audience screen itself, so every slide change shows, however it was made. Keep the audience screen open while a web page is live.',
    ],
  },
  {
    title: 'Web pages in the stream',
    items: [
      'Fixed: a live Canva, Google Slides or other web page showed as a card with the site’s name in LeurCast’s own stream. The stream now shows the page itself and follows the same controls as the audience screen (next and previous slide, scrolling).',
    ],
  },
  {
    title: 'Stream sound and picture in step',
    items: [
      'Fixed: in the stream, the sound of a video played ahead of its picture. The stream’s pictures are now timed from the moment its sound began, so each frame shows the picture of its own sound.',
    ],
  },
  {
    title: 'Stream video now as smooth as the room',
    items: [
      'Fixed: with a microphone and ffmpeg 7 or later the stream still showed only about 8 new pictures a second. The stream’s sound now goes to the encoder in 21 ms pieces instead of 100 ms, and the pictures wait up to 0.8 s for it instead of being replaced by copies.',
    ],
  },
  {
    title: 'Smooth stream video with newer ffmpeg and a microphone',
    items: [
      'Fixed: with a microphone and ffmpeg 7 or later, the stream showed only about 6 new pictures a second during a video. The stream’s video clock now follows the encoder: it no longer tries to make up the 2 seconds the encoder spends opening the microphone, and every frame is a new picture again.',
      'Windows microphone sound now goes to the encoder in 50 ms pieces instead of the usual 500 ms, so the picture flows evenly.',
      'Fixed: “Encoding overloaded” could switch the software encoder to a faster setting just because the microphone took a moment to open. It now judges from the frames encoded in the last few seconds.',
    ],
  },
  {
    title: 'Smoother stream picture',
    items: [
      'Fixed: with Windows display scaling at 125% or 150%, the stream was drawn at a smaller size and then enlarged for every picture. That made it blurry and cost the computer so much that the stream showed fewer new pictures a second. It is now drawn at its real size.',
      'New “Automatic” stream encoder (the default for new set-ups): LeurCast tests this computer’s graphics-card encoders when the stream starts and uses one that works, or the software encoder if none does.',
      'When the software encoder cannot keep up, LeurCast says “Encoding overloaded” and switches to a faster setting without stopping the stream.',
    ],
  },
  {
    title: 'Smooth stream picture on busy computers',
    items: [
      'Fixed: on a busy computer the stream’s picture could freeze and move only every few seconds while the sound played on. The stream now runs at normal priority and keeps its own steady 30-frames-a-second clock, as OBS does, so a short hold-up no longer freezes the picture.',
      'A short burst of data is no longer mistaken for a slow internet connection.',
      'The log now has a “Stream health” line every 30 seconds, to help find the cause if the stream is ever not smooth.',
    ],
  },
  {
    title: 'Smooth stream picture with new ffmpeg',
    items: [
      'Fixed: with ffmpeg 7 or newer, the stream’s picture could freeze for seconds at a time (only a few frames every 2–3 seconds) after a short slow moment on the internet. The picture now comes back at the next keyframe.',
    ],
  },
  {
    title: 'Streaming no longer slows the screens',
    items: [
      'The stream is now drawn by its own process at a lower priority, so videos on the audience and stage screens keep playing smoothly while you stream. If the computer is short of power, the stream skips a frame instead of the room.',
    ],
  },
  {
    title: 'Streaming works with the newest ffmpeg',
    items: [
      'Fixed: with ffmpeg 8 no stream started (“Option not found”), whatever video encoder was chosen. LeurCast now uses the option ffmpeg 8 expects and still works with older ffmpeg.',
    ],
  },
  {
    title: 'Streaming: no more endless “Starting…”',
    items: [
      'If the stream cannot start, LeurCast now stops and says why (with ffmpeg’s own words) instead of staying on Starting… for ever.',
      'A start that takes longer than 30 seconds says what it is waiting for: the picture, the encoder, or the streaming service.'
    ]
  },
  {
    title: 'Phone remote: Check the connection',
    items: [
      'Remote › Check the connection: type the phone’s address and LeurCast tells you what keeps it apart from this computer, worst first: another network, a Wi-Fi that keeps devices apart, a VPN, a security program such as Norton, an organisation policy, or the firewall.',
      'Problems this computer can fix have a button: let phones through Windows Firewall, let allowed apps through again (when “Block all incoming connections” is on), and mark the church’s own Wi-Fi as private. Windows asks for permission once; the firewall stays on.',
      'LeurCast only lets in devices on your local network, and this computer answers pings from the same network so a phone can test the way here.',
      'The card in the corner now also reports an organisation policy or “Block all incoming connections” by itself.'
    ]
  },
  {
    title: 'Phone remote: reachable on every PC, and control web pages on the screen',
    items: [
      'The phone remote could not be reached on a newly installed PC because Windows Firewall blocked LeurCast: the installer runs without administrator rights, so its firewall rule was never added. The installer now asks once and Windows asks for permission, and LeurCast allows phones on every network type.',
      'If phones are still blocked, LeurCast notices it by itself while the phone remote is on and shows a card with Let phones through Windows Firewall.',
      'While a web page such as Canva or Google Slides is live, the phone shows Web page on the screen: Back and Next change the slide on the audience screen, with mute, reload, scroll and play/pause.',
      'Control the audience screen on the phone shows the page as the audience sees it: tap to click, swipe to scroll or change slides, with keys such as Space, Page up and Esc.',
      'The phone and the operator stay in step: mute on one shows on the other. The first key sent to a web page is no longer lost.'
    ]
  },
  {
    title: 'Phone remote: smooth video and reachable on every computer',
    items: [
      'Videos started from the phone stay smooth. A dialog left open on the operator (such as the first-service checklist on a new computer) blurred the whole window, and redrawing that blur while the video played cost the audience screen most of its frames. Dialogs now dim without blurring.',
      'The phone shows a playing video as its picture instead of downloading the whole file, and the audience screen is no longer photographed for the phone while a video covers it.',
      'Remote shows the right address first: the Wi-Fi or Ethernet adapter, named, ahead of virtual and VPN adapters (Hyper-V, WSL, VirtualBox, VPNs) that phones cannot reach.',
      'Windows Firewall: the installer allows LeurCast on every network type, and Remote checks the firewall and offers Let phones through Windows Firewall when something still blocks it.',
      'When the port is taken by another program, LeurCast uses the next free one and says so in Remote, instead of the remote staying off.'
    ]
  },
  {
    title: 'Smooth videos',
    items: [
      'Heavy videos (4K, AV1, VP9 or HEVC, 10-bit, above 60 frames a second) are kept as a 1080p H.264 copy when you import them, which the graphics card plays easily. Settings › Performance › Make heavy videos play smoothly when importing (on).',
      'Videos already in the library: the Media library details say what the video is, and Make it play smoothly (1080p H.264) makes the copy in its place. The speed check has the same button when a video drops frames.',
      'While a video plays, only its own item is LIVE (the slide underneath it no longer shows LIVE too).',
      'PowerPoint italic and change font effects stay on the object after their click.'
    ]
  },
  {
    title: 'Videos play again',
    items: [
      'Fixed: videos stayed black on the audience screen (Loading, then Paused) when LeurCast was started with npm run dev. The audience screen emptied the video it was about to play, then paused it as if it had reloaded. Found by running the app the way it is started on the church computer.',
      'The Live monitor and the stage display show the playing video moving again, and turn to a still picture by themselves if the audience screen struggles.'
    ]
  },
  {
    title: 'Video files reach the screens in a sturdier way',
    items: [
      'Fixed what most likely left a video on “Loading” with a length of 0:00 on some computers: the video file now reaches the screens through a simpler, sturdier reader.',
      'A video the audience screen cannot play, or a file LeurCast cannot serve, is written to the log with the reason (Settings › Application › Logs).',
      'Previews show still pictures by default to keep the computer cool: turn on Settings › Look › Layout › Play videos and motion loops in previews to see them move.'
    ]
  },
  {
    title: 'Go Live on a video always plays it',
    items: [
      'Fixed: Go Live on a video item could leave it paused on a black first frame when the Media library autoplay setting was off. Go Live now always starts the video; the setting only covers picking a file in the Media library.',
      'The video item in the service order shows LIVE while its video plays, not “last”.',
      'The audience screen keeps a video going: a refused play is tried again, a file it cannot open is reported with what to do, and after a crash of the screen’s page the video carries on from where it was.',
      'Import PowerPoint (exact copy): theme colours in colour changes, arcs in motion paths, and more emphasis effects read from what they do.'
    ]
  },
  {
    title: 'The first video plays at once, and more PowerPoint effects',
    items: [
      'Fixed: the first video of a service could stay paused when its Go Live was what opened the audience screen. It now plays straight away.',
      'A video on screen now counts as live: the top bar says LIVE, Go Live turns into End Live, and the line next to it names the video.',
      'Import PowerPoint (exact copy): curved motion paths follow their curve, and colour changes, darken, lighten, grey, complementary colour, bold flash, underline and wave play too.',
      'Presentation editor: select an object to see its later effects (Animation › Then), change the click each plays on, or remove them.'
    ]
  },
  {
    title: 'Smoother videos and motion loops, and a lighter app',
    items: [
      'Videos and motion loops on the audience screen no longer stutter while the operator window is open: the slide cards and the Preview and Live monitors now show still pictures unless you press Play on one (or choose Best quality), and the stage display shows a still background and a still picture of the video with the time left.',
      'Moving SVG backgrounds are drawn at half size and 30 frames a second on the screens. On a one-core test they went from 8 to 59 frames a second.',
      'A video that stops gives its memory back at once. The app used about 15% less memory and half the processor while a 1080p video played, in the test here.',
      'Speed and quality check: Run the check now always finishes, shows Check finished with the results, and says what it is for. A test in a minimised or covered window is marked Not tested instead of hanging.'
    ]
  },
  {
    title: 'More PowerPoint effects, and video posters right away',
    items: [
      'Import PowerPoint (exact copy): an object can now have several effects, as in PowerPoint. It can come in, spin, grow, turn see-through, pulse, teeter or flash, follow a motion path and go out again, each on its own click, and it stays where the last effect left it.',
      'A video without a poster (for example an HEVC video) gets one made with ffmpeg a few seconds after import, so the stage display and the previews show a picture instead of plain black.'
    ]
  },
  {
    title: 'PowerPoint animations, and smoother video',
    items: [
      'Import PowerPoint: an exact copy now keeps the click animations. Each object that comes in or goes out on a click (bullets one by one, pictures, shapes) becomes its own exact picture, and Next plays them in PowerPoint’s order, as if PowerPoint were running inside LeurCast.',
      'Fixed: video could judder, stop or play like a slideshow on the audience screen, the stage display and the previews. The operator window no longer plays extra full copies of the live video, and when the audience screen struggles, the stage display and Live monitor show a still picture with the time left (Settings › Performance).',
      'Phone remote: an announcement can be given a shorter time than the operator’s.'
    ]
  },
  {
    title: 'Smooth video on the stage display',
    items: [
      'Fixed: a video could freeze on the stage display (and stutter on the audience screen) on a slower computer or with a large file. The stage display and the second screen now keep in step gently instead of jumping all the time.',
      'Phone, OBS and vMix: choose how long announcements from a phone stay on screen (5 seconds to 1 minute; 20 seconds as before).',
      'Quick show: Hide lower third shows the time left while a timed lower third is on.'
    ]
  },
  {
    title: 'A lower third that hides itself',
    items: [
      'Quick show › Lower third: Hide after 10 seconds, 20 seconds, 30 seconds, 1, 2 or 5 minutes (or Until I hide it, as before).',
      'Phone remote: Take it down also brings back the slide that was live when a song was open outside a service (in a service it goes back to the service, as before).'
    ]
  },
  {
    title: 'Phone announcements leave the screen on time',
    items: [
      'Fixed: an announcement sent from the phone (To audience, 20 seconds) stayed on the phone remote picture and on browser outputs after it had left the audience screen.',
      'Phone remote: Take it down under Announce on screen removes an announcement early, or a full-screen text or photo sent from there (also for a Stage Manager).',
      'Notes from phones now appear above the media bar, so they never cover its controls.'
    ]
  },
  {
    title: 'Video position on the phone, and who changed it',
    items: [
      'Phone remote: a position slider on Video on the screen; drag it or tap to jump to a place in the video.',
      'Operator window: a short note says which phone (by name) paused, stopped, moved or changed the sound of the video.',
      'Phone roles: a Stage Manager, who can start a video from Announce on screen, can now also pause and stop it.'
    ]
  },
  {
    title: 'Video sound and name on the phone',
    items: [
      'Phone remote: Video on the screen has a sound on/off button and a volume slider for the video on the audience screen.',
      'Phone remote: while a video is on screen with no slide live, the live picture and the badge name the video instead of Nothing live.'
    ]
  },
  {
    title: 'Video pictures and video controls on the phone',
    items: [
      'Phone remote: videos in A photo or video… show a picture, made once with ffmpeg when the video had none.',
      'Phone remote: Video on the screen (under Output) pauses, plays, goes 10 seconds back or stops the video on the audience screen.'
    ]
  },
  {
    title: 'Backups to a cloud drive, disk use, videos from the phone',
    items: [
      'Automatic backups: OneDrive, Google Drive, Dropbox or iCloud Drive on this computer is offered with one click, so the backups are copied off the computer.',
      'Storage cleanup shows how much disk the media folder uses, by kind, and the free space.',
      'Phone remote: A photo or video… plays a video from the media library on the audience screen.',
      'Second screen: unplugging a display while it is full screen no longer covers the main display.'
    ]
  },
  {
    title: 'Automatic backups, storage cleanup, second screen full screen fixed',
    items: [
      'Automatic backups: every day (or week) a backup file goes into a folder you choose, keeping the newest 10. Restore any of them from Backup & import.',
      'Storage cleanup: pictures and videos no longer used by songs, slides, presentations, templates or the media library are removed after 30 days.',
      'Put the second screen back in full screen works again, also when the other displays are in use (it then fills the main display and says so).',
      'Phone remote: full-screen words keep their line breaks, and A photo… puts a photo from the media library live.'
    ]
  },
  {
    title: 'Speed and quality check, lower thirds in Quick show, Quick show from the phone',
    items: [
      'Settings › Application › Performance › Speed and quality check: in about 25 seconds LeurCast measures how smoothly this computer draws slides, countdowns, live countdowns and videos, and tells you what to change, with a button.',
      'Quick show: choose Lower third to put the words in a strip over the current slide until you hide them (Scroll across makes it a ticker), and a text size from Small to Huge.',
      'Phone remote: Full screen on the audience puts the typed words on the screen as a slide.'
    ]
  },
  {
    title: 'Each sound to its own speakers, Quick show, colour for the Scenes',
    items: [
      'Settings › Audio: videos, audio files, camera sound, background music and the preview can each go to their own speakers or sound card, with a test chime on each.',
      'Quick show (the Quick button beside Black screen): type some words, or pick a photo or a video, and it is on the live screen at once.',
      'Add a font file: tick several fonts in a TTC or OTC collection and add them in one go.',
      'The drawn Scenes countdowns (Christmas, Forest, Night Lake, Storm, Sunrise) get Scene colour and Scene brightness; the digits keep their colours.'
    ]
  },
  {
    title: 'Photo colour, scene brightness, font collections',
    items: [
      'Premium photo countdowns get Photo colour and Photo brightness; live countdowns get Scene brightness beside Scene colour.',
      'Cancel on the progress card stops making a smaller copy during an export, and leaves that background out of the file.',
      'Add a font file now accepts font collections (TTC and OTC): choose the font you want from the list.'
    ]
  },
  {
    title: 'Live countdowns that suit any computer, and a scene colour of your own',
    items: [
      'Settings › Screens › Live countdowns: Automatic, Full or Lighter (30 frames a second, fewer sparks). Automatic turns lighter by itself when the projector computer cannot keep up.',
      'Premium live countdowns get a Scene colour slider that turns the scene’s own colours, besides the two ring colours.',
      'Add a font file now reads the font’s real name, weight and style from the file. Exporting a design with a large loop shows a progress bar while the smaller copy is made.'
    ]
  },
  {
    title: 'Seventeen premium countdowns, and the Second Screen in Settings › Screens',
    items: [
      'Countdown templates: Premium scenes (twelve photo designs such as Aurora Sky, Milky Way and New Year) and Premium live (five designs drawn fresh every moment, such as Stage Beams and Deep Ocean). Change their colours and words, pick any length, or customise them in the designer.',
      'Settings › Screens now has a Second Screen display row next to Audience and Stage.',
      'Add a font file of your own from any font list; tick that its licence allows sharing and it travels with exported countdown designs. A background over 40 MB can now go along as a smaller copy.'
    ]
  },
  {
    title: 'Share several countdown designs at once, with their fonts',
    items: [
      'Countdown designer: Several… saves the designs you tick in one file; Import… adds them all on the other computer.',
      'Fonts LeurCast added from Google Fonts now travel inside the file, and video loops do too. Fonts installed on your computer stay behind (their licences may not allow sharing); LeurCast tells you which.'
    ]
  },
  {
    title: 'Countdown designs share their motion backgrounds',
    items: [
      'An exported countdown design now takes its motion background with it: your own motion design (colours, speed, effects) and an imported SVG or GIF loop are added on the other computer, instead of falling back to a gradient.',
      'The Stream Deck (Companion) module is ready as version 1.1.0 with the vMix and OBS buttons.'
    ]
  },
  {
    title: 'Countdown words that change, and designs you can share',
    items: [
      'A box in the Countdown designer can show for part of the countdown only, such as “Grab a coffee” until 2:00 and “Please take your seats” after it, with its entrance as it appears. Try the new Changing message starter.',
      'Export a countdown design to a file, picture included, and import it on another computer or at another church.'
    ]
  },
  {
    title: 'Animated countdown designs, and built-in countdowns made your own',
    items: [
      'Countdown designer: every box can come in with an animation (fade, rise, slide, zoom, pop, focus, flip) after a delay you choose, and move while it is shown (glow, pulse, flip on each second, float…). A timer box can turn red and beat in the last ten seconds. Replay and Last seconds show it in the preview.',
      'Built-in countdowns can now be customised: press Customise in the designer on any built-in design to add your own text boxes, shapes and progress bar over it, change its colours and words, darken it, or hide its digits for a timer box of your own. Add text box sits right above the preview.',
      'OBS control follows OBS’s own events, so a scene switched in OBS lights up in LeurCast and on the Stream Deck at once.'
    ]
  },
  {
    title: 'OBS control, vMix and OBS on Stream Deck',
    items: [
      'OBS control (OBS 28 or later, over its WebSocket server): switch scenes, use Studio Mode’s preview and transition, show or hide LeurCast’s source over the camera, add LeurCast to a scene in one click, and start OBS’s stream and recording, from the Network tab, the phone remote, macros and the Control API.',
      'The Stream Deck (Companion) module gets vMix and OBS buttons that light up: LeurCast overlay, cut, fade, fade to black, OBS scenes (red on program, green in preview), the LeurCast source, and their stream and recording.'
    ]
  },
  {
    title: 'Countdown designer, screen names, new screen editors, vMix control',
    items: [
      'Countdown designer (Pro): make your own countdown designs or start from five starters. Add text, timer, shape and progress boxes and set their font, size, colour, style, alignment and position; timers show the time in six formats with your own words around it.',
      'Name your screens (Main projector, Band monitor, Lobby TV). The names show in the editors, on the top bar and, with Identify, big on the screen itself for five seconds.',
      'The Audience Display, Stage Display and a new Second Screen editor share a cleaner layout: the screen\'s name and status at the top, guides for the safe area, and panels that stack on narrow windows.',
      'vMix: Phone, OBS and vMix can add LeurCast to vMix as an input and run overlay, cut, fade, fade to black, stream and recording, from the app, the phone remote, macros and the Control API.'
    ]
  },
  {
    title: 'Twitch viewer counts, camera layouts in looks, Companion module',
    items: [
      'Twitch viewer counts: add a Twitch app\'s Client ID and Secret under Streaming › Viewer chat, and the count shows in the chat bar next to YouTube and Facebook.',
      'Looks (Pro) can set the camera layout too, on the stream, the projector or both, so one click switches the camera with the props, stage layout and transition.',
      'The Bitfocus Companion module is ready to be published in Companion\'s module list (Stream Deck buttons that light up as things change).',
      'The licence server has a deployment guide, so activation keys can come straight from the shop.'
    ]
  },
  {
    title: 'Bibles included, Facebook chat, timelines and stage lighting',
    items: [
      'Five Bibles come with LeurCast (King James, ASV, Reina-Valera 1909, Louis Segond and the World English Bible): add one without internet from the Bible page.',
      'Viewer chat shows Facebook Page comments next to YouTube and Twitch, and how many people are watching on each.',
      'The stream mixer has a Camera sound row, for the microphone of the camera on the stream.',
      'Timeline cues (Pro): record the timing of a song once, and its slides move on by themselves next time.',
      'Stage lighting (Pro): send scenes to a DMX node or desk over Art-Net or sACN, from macros, slide cues and timelines.',
      'Licences can be activated online with an activation key, when your copy of LeurCast offers it.'
    ]
  },
  {
    title: 'A sound mixer for the stream, and Planning Center import',
    items: [
      'Streaming has a sound mixer: set the level of the microphone or desk, the videos and the background music for the stream, each with its own mute, even while you are live.',
      'A level meter shows what the stream is sending, and LeurCast warns you if the stream has had no sound for 20 seconds.',
      'Background music can now go into the stream too (off until you turn it on; check your streaming licence).',
      'Pro: import a service from Planning Center (New playlist › From Planning Center). Songs you already have are used; others are made from Planning Center\u2019s words; everything else gets a blank slide in the right place.'
    ]
  },
  {
    title: 'Stream Deck buttons that light up',
    items: [
      'Pro: Stream Deck buttons now light up the moment something changes: black, frozen, stream live, recording, a timer running, a prop showing. LeurCast sends every change over one live connection.',
      'A LeurCast module for Bitfocus Companion, with ready-made buttons for slides, the screen, the stream, macros, timers, props and stage layouts, and variables such as the section and slide number.',
      'Every change to LeurCast is now tested by a robot that runs the real app on Windows and Linux: it makes a song, goes live, blacks the screen, searches Help and restarts, before anything is released.'
    ]
  },
  {
    title: 'Safer installs and keys',
    items: [
      'Every Windows build is now installed, checked and uninstalled on a real Windows computer before release, and a copy whose files were changed refuses to start.',
      'Ready for signed installers: once a signing certificate is set up, Windows shows LeurCast’s publisher instead of an unknown-app warning, and updates must come from the same publisher.',
      'On Linux without a keyring, stream keys are no longer saved with weak protection: they stay in memory until LeurCast closes.',
      'The Licence Maker is sealed like LeurCast, and the build tools have no known security advisories.'
    ]
  },
  {
    title: 'Stream Deck control, backup recording, a sturdier app',
    items: [
      'Pro: a Control API for Stream Deck, Bitfocus Companion, hardware panels and scripts (Remote › Phone, OBS and vMix). Buttons run slides, black, macros, timers, props, stage layouts and Bible passages with a secret key.',
      'Studio: Record a backup whenever the stream is on (Streaming › Recording), so a dropped stream never loses the service.',
      'Built on Electron 45, React 19 and Vite 8: current security fixes, a much smaller install, and no native modules to rebuild.',
      'A fault on one part of the screen no longer blanks the whole window; the screens stay dark and recover, and errors are written to the log.',
      'Audience, second screen and stage windows load about four times less code. Slide PDFs now really have no margins.'
    ]
  },
  {
    title: 'GCash QR code',
    items: [
      'Support this project shows the GCash QR code: scan it with GCash, Maya or most bank apps (InstaPay).'
    ]
  },
  {
    title: 'Licence tab, website, GCash',
    items: [
      'Licence has its own tab in Settings, with Get Pro or Studio licence opening leurcast.badua.uk.',
      'Support this project takes gifts by GCash QR code. About links to the LeurCast website and to the developer, Ruel Badua.'
    ]
  },
  {
    title: 'Clearer licence checks',
    items: [
      'The Licence card shows the ID of the signing key this copy of LeurCast accepts (K-XXXX-XXXX).',
      'A licence made with a different key is refused with both key IDs named, so it is clear which key to use.'
    ]
  },
  {
    title: 'Order a licence, support the project',
    items: [
      'Pro is $20 (was $25) and Studio $25 (was $30), one-time. Settings › Licence shows the prices and opens an order e-mail with your request code filled in.',
      'Support this project in the Help menu and under About: send a gift with GCash, or e-mail for other ways.'
    ]
  },
  {
    title: 'Free, Pro and Studio',
    items: [
      'LeurCast Free keeps everything a service needs. Pro adds a second screen, automation, remote users, stock media, the motion loop editor and all countdowns; Studio adds streaming and PTZ cameras.',
      'Every computer starts with a 30-day trial of everything. Activate a one-time licence in Settings › Licence, without internet.',
      'Your songs, services and media are never locked, and a running service is never stopped.'
    ]
  },
  {
    title: 'Delete permanently, exact links, new update source',
    items: [
      'Delete permanently beside Restore in Deleted songs, services, presentations and media files, with a question first.',
      'Links go to the exact place: Update ready opens the Updates card itself, the performance meter opens Performance, and the CCLI links open Song credits & CCLI.',
      'Updates now come from ruelbadua/leurcast-releases. Built-in names say Service instead of Sunday, and the splash reads Developed by Ruel Badua.'
    ]
  },
  {
    title: 'Text directions, right-click to add loops, new splash',
    items: [
      'Ten text directions: left to right, right to left, top to bottom, bottom to top, stacked, vertical text, both 45° angles, rotate up and rotate down.',
      'Right-click a motion loop (or any media file) to add it to the open playlist or presentation, or to any other one. Motion loop now has its own button in the Add row.',
      'A new splash screen.'
    ]
  },
  {
    title: 'Motion designs, countdown templates, slide music and text effects',
    items: [
      '22 built-in motion designs, and a motion loop editor: colours, name, speed, mirror, zoom and an extra moving layer. Save them as your own designs.',
      'Every motion loop, including imported ones, works on slides, songs, presentations, playlists, themes and the countdown; Add content › Motion loop adds one as a slide.',
      '12 animated countdown templates for 1, 3, 5, 10 or 15 minutes (or any length), with their colours and words editable.',
      'Background music on a slide: it starts when the slide goes on screen and keeps playing until a slide stops it.',
      'Text transparency, direction (right to left, vertical), justify, lists, and effects such as Neon, Hollow, Splice, Echo and Glitch.'
    ]
  },
  {
    title: 'Import your own motion loops',
    items: [
      'New Import motion loop… button in the Media library (Import files… is unchanged): moving SVG designs and animated GIFs go straight to Motion loops.',
      'Motion loops shows the built-in loops plus Your motion loops, and Motion… in every background chooser lists them too, with a large preview.'
    ]
  },
  {
    title: 'Motion loops, full-screen remote, streaming, export and import, Audio and Bible settings',
    items: [
      'Motion loops move on the audience screen, in Preview and Live and on the active slide, even with the light performance profile.',
      'Phone remote: double-tap any empty spot to make the whole remote full screen (iPhone: Add to Home Screen). The phone stays awake more reliably.',
      'Streaming: a stream whose picture or audio device stops no longer reconnects forever. LeurCast finds the stage that stopped, fixes it and says so.',
      'Settings › Backup & import: export and import presentations, save a presentation as PDF, songs as text or JSON, media files, and motion designs as SVG.',
      'Settings › Audio: choose the audio output and the audience output, with a test sound (left, right or both).',
      'Settings › Bible: import Zefania and any XML Bible file, download Bibles, and manage installed translations.'
    ]
  },
  {
    title: 'Streaming fix, full-screen phone remote and bigger screens',
    items: [
      'Streaming no longer reconnects with "stopped moving" while data is going out: LeurCast reads ffmpeg\'s progress report and counts the bytes itself.',
      'Double-tap the screen picture on the phone remote to fill the phone or tablet; double-tap again to return.',
      'Phones and tablets stay awake while the remote or the stage display is open.',
      'The top bar shows the full logo and the button labels whenever there is room, and shrinks one step at a time.',
      'Screen sizes from 480p to 4K, 5K and 8K, plus 16:10, ultrawide, super wide and portrait shapes.',
      'Motion loops play again on the Motion loops page.',
      'Right-click a media file to rename it (in a small box or right on the card); double-click the name works too.',
      'Songs: Lines per slide is one neat group, and Delete shows with a single song selected.'
    ]
  },
  {
    title: 'Phone remote, stage tablets and smoother screens',
    items: [
      'The phone remote keeps the screen and the time at the top of every tab; videos and motion loops play there in step.',
      'Slides on the phone show real thumbnails, and tapping a service item opens its slides.',
      'Bible on the phone: pick verses in the chapter, see what is live, send in one tap.',
      'Remote in the top bar opens Phone, OBS and vMix at once.',
      'Stage display QR code for tablets, with how many are connected.',
      'Motion loops play large as a preview before you use them.',
      'Resizing the sidebars is smooth: slides follow the edge without lag.'
    ]
  },
  {
    title: 'Service start, smoother stream, media on stage',
    items: [
      'Set a start time next to the service date: the countdown starts by itself and the service clock starts on time.',
      'End Live ends the service clock (Resume if it was a mistake); the next service starts from 0:00.',
      'Phones show the service time next to the computer\'s clock, always in step with LeurCast.',
      'The stage display shows pictures, videos and web pages from the live slide in every layout.',
      'Smoother stream at 60 fps, and less delay inside LeurCast (about 0.3 s). See Help: Why the stream is 10+ seconds behind.',
      'The column resize grips are fully visible and easier to grab.'
    ]
  },
  {
    title: 'A new phone remote',
    items: [
      'Tabs for Actions, Stage, Flow, Slides, Bible and Chat, a picture of the screen, a LIVE badge, and changes pushed to the phone at once.',
      'Presenter QR: the pastor or guest speaker gets the stage display and a clicker on their phone.'
    ]
  },
  {
    title: 'Screens, stream and clickers',
    items: [
      'Previews play videos, motion loops and web pages; the Live monitor shows web pages as they really are on screen.',
      'Clickers: Page Down / Page Up move slides (also live), period or B blanks.',
      'Steadier stream on scaled Windows displays and over classic RTMP (IPv4).',
      'New slides are transparent; Key shows only for songs; web content has its own icon; column edges have a grip.'
    ]
  },
  {
    title: 'Service mode',
    items: ['Prepare and Service at the top: Service locks editing during worship, while going live, screens, stream, timers and chat work as usual.']
  },
  {
    title: 'Simpler and tidier',
    items: [
      'One End Live (Shift+C), Previous/Next under the slides and in the control bar.',
      'Start stream / Stop stream for the stream; Go Live / End Live for the screen.',
      'One ? menu for help, one gear for Settings (7 pages), Backup and Application; Look holds zoom and transition.',
      'Countdown inside Timers & messages; one Chat with Phones and Viewers; Edit song holds every song tool.'
    ]
  },
  {
    title: 'From the last updates',
    items: ['Steadier streaming (stream time, sized buffers, 10054 explained).', 'Lines per slide; Edit link for web pages.']
  }
]

/** The privacy policy: what LeurCast stores and every connection it can make, in plain words. */
export const PRIVACY: { title: string; text: string }[] = [
  { title: 'Everything stays on this computer', text: 'Songs, services, presentations, media, Bibles, settings and logs are kept in LeurCast’s data folder on this computer. LeurCast has no account, sends no usage statistics and shows no advertising.' },
  { title: 'Keys and passwords', text: 'Stream keys and API keys are stored encrypted with this computer’s own protection (Windows: DPAPI) and are never shown again or written to the logs.' },
  { title: 'Connections LeurCast makes', text: 'Only for features you turn on: your streaming service (YouTube, Facebook, Twitch or the address you enter), GitHub to check for updates, YouTube and Twitch to read the viewer chat, Pexels for stock pictures, and the Bible download library. The phone remote and browser sources listen on your local network only, behind a PIN or key.' },
  { title: 'Logs', text: 'The diagnostic log records what LeurCast did and any errors, to help solve problems. It never contains keys, and it stays on this computer unless you send it to someone.' }
]

/** Terms of use and copyright. */
export const TERMS: string[] = [
  `LeurCast © ${COPYRIGHT_YEAR} ${APP_DEVELOPER}. All rights reserved.`,
  'LeurCast is provided “as is”, without any warranty. Test your service, stream and screens before you rely on them.',
  'You are responsible for having the rights to the songs, Bible translations, pictures, videos and other material you show or stream (for example a CCLI licence for song lyrics and a streaming licence for live streams).',
  'LeurCast is built with open-source software, including Electron, Chromium, React and SQLite, each under its own licence. ffmpeg, used for streaming and recording, is a separate program under its own licence.'
]

/** "1.2 GB", "340 MB", "12 KB" */
export function formatBytes(n: number): string {
  if (n >= 1024 ** 3) return `${(n / 1024 ** 3).toFixed(1)} GB`
  if (n >= 1024 ** 2) return `${Math.round(n / 1024 ** 2)} MB`
  return `${Math.max(0, Math.round(n / 1024))} KB`
}

/** The version as shown under the logo: "v0.1.0". */
export const versionLabel = (v: string): string => (v ? `v${v.replace(/^v/i, '')}` : '')
