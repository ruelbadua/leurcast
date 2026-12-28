# Services and playlists

## Build a service order (playlist)
id: service
find: playlist service order lineup add song slide media presentation bible items reorder

Choose Playlists at the top to make a service order. Add songs, text slides, presentations, media and Bible passages, and drag or use Alt+Up / Alt+Down to reorder.

{key:nextItem} moves to the next service item and {key:prevItem} to the previous one. Operator notes on an item are private and never shown.

Duplicate a playlist to reuse last week’s order, or save one as a template.

## Import a service from Planning Center (Pro)
id: planning-center
find: planning center pco services plan import order of service songs arrangement lyrics token personal access church management

New service › From Planning Center…. The first time, connect LeurCast: at api.planningcenteronline.com make a Personal Access Token (Personal Access Tokens › New), then paste its Application ID and Secret. The token is checked, then kept encrypted on this computer. LeurCast only reads plans; it never changes anything in Planning Center.

Choose the service type and the plan (coming plans first, then recent ones). The preview shows what each item becomes before anything is added: a song already in your library (found by CCLI number, then by title), a new song made from Planning Center’s words, or a blank slide with the item’s title (welcome, prayer, the sermon, videos) so the service runs in the same order.

Section headers, the key, the arrangement name and the item description go into each item’s notes. Songs without words in Planning Center and not in your library get a blank slide too; add the song (for example from SongSelect) and put it in its place. Videos must be added from the Media library.

Import as a new service makes the service with the plan’s name and date and opens it. Change token or Forget token are in the same dialog. It needs LeurCast Pro.

## Groups in the service order and presentations
id: groups
find: group folder collapse expand drag drop move ungroup remove from group service order presentation slides organise

The service order is on the left in Playlists (switch to Services to pick another plan). Pick items with Ctrl+click and choose Group, or use an item’s … menu.

Drag an item above another to move it there (it joins that item’s group), onto a group heading to put it in the group, above a group heading or onto “end of the list” to take it out of its group. Drag a group heading to move the whole group. A line or a highlight shows where it will land.

Click the arrow on a group to fold it away; its colours stay visible as dots. Remove from group (in the … menu) keeps the item; nothing is deleted.

Presentations work the same way in the Presentations list, and a presentation’s slides can be dragged into, out of and between groups in Group view.

## Send a slide to a playlist
id: send-slide
find: send slide playlist service presentation add one slide right click

In Presentations, right-click a slide → Send to playlist and choose any playlist (it does not need to be open). Only that slide goes into the service, still linked to the presentation, so later changes to the slide show there too. Pick several slides with Ctrl+Click first to send them together, in the presentation’s order.

## A playlist text slide in the slide designer
id: design-text-slide
find: playlist text slide designer design edit audience display designer add design picture shape animation

Add text slide has Add & design…, and Edit text slide has Open in the slide designer (also in the right-click menu). The slide keeps its words, look and place in the service, and Done brings you back.

It is then a designed slide, listed in Presentations under From playlists. Countdowns and motion loops keep their own editors.

## Editing a web page in a service
id: web-link-popup
find: web link edit content popup service menu background

In the service order, the … menu of a web page item offers Edit link…, which opens the address in a small popup. Edit content on a web slide opens the same popup.

Web pages and videos fill the screen, so they do not offer a background.

## One background for several things
id: bulk-background
find: background many several multiple bulk ctrl click select songs scripture verses slides motion loop picture video

Service order: Ctrl+Click (or Shift+Click) the songs, Scripture, presentations and text slides you want, then Background… under the list (or right-click). Every slide of those items shows it in this service; the songs and presentations in your library are not changed. Remove background takes it away again.

Songs: in the song list, Ctrl+Click or Shift+Click songs, then Background… gives every one of them that background wherever they are used. Presentation slides: pick slides with Ctrl+Click, then Background… above the slides. In a service, select a song, presentation or text slide, Ctrl+Click (or Shift+Click) its slides, then Background… above them: the background is saved in the song or presentation, so it shows wherever it is used. Scripture: Background… under the verses sets the background for the verses you send or add.

In every background picker, Motion… offers the built-in moving backgrounds, Choose… a picture or video, and Stock… free photos and videos.

## Print the run sheet
id: run-sheet
find: print run sheet order of service pdf band tech team paper

Open a playlist and press Run sheet. Choose song keys, operator notes and, if you like, every slide’s words, then Save PDF. It opens ready to print.

## Service start time and the automatic countdown
id: service-start
find: service start time countdown automatic auto begin schedule clock pre service

In the service order, next to the date, set the time the service starts (the alarm clock box). The service clock panel then shows "Starts 10:30 · in 12:00".

With "Countdown at …" ticked, LeurCast starts the countdown by itself before the start: for a countdown of fixed length it starts that long before, otherwise 5 minutes before, and it counts to the start time. It is put on the audience screen (or only on the stage, if the countdown is set to show there). Phones show the same "Starts in".

At the start time the service clock starts on its own. It only happens for the service that is open and dated today, and only once.

## Service clock and timing
id: service-timing
find: clock time timer time remaining stage service elapsed planned minutes ahead behind overrun schedule run time end

In a service, the right column shows the time of day, how long the service has run, and whether you are ahead or behind. The clock starts by itself when the first item goes live (or press Start), and keeps going after a restart; the circular arrow resets it.

Give each item a Planned time in its details on the right (for example 7 minutes for a song). The service order shows the minutes next to each item and the header shows the total. The item on screen gets a bar that turns amber near its time and red when it runs over ("3 min over"), and the panel says when the service should end.

The stage display counts the same time down in its Timer box (TIME REMAINING in the framed layouts), and shows how far over it is with a minus sign. The time goes on where it was when you come back to an item; the circular arrow (reset the service clock) sets it back. If you start your first timer by hand, the box shows that timer until you reset it. In the stage editor, Which timer chooses the planned time only, or one timer for good.

## Service clock: start, end and restart
id: service-clock-end
find: service clock elapsed timer reset end restart new service carry over resume

The service clock starts with the first Go Live (or at the start time) and shows how long the service has run.

End Live ends the service: the clock stops and shows "Ended · 1:05:10". If you ended by mistake, Resume continues it; going live again within 3 minutes also continues it. After that, or on another day, the next service starts from 0:00, so nothing carries over. A rehearsal has its own clock and never touches this one.

Phones with the remote show the elapsed time next to the computer's time, taken from the computer, so the phone and LeurCast always agree even when the phone's own clock is wrong.

## Sermon notes for the preacher
id: sermon-notes
find: sermon notes preacher pastor outline stage display page phone print pdf message points

Playlists → open a service → Sermon notes. Type the outline: a line with --- starts a new page, # makes a heading, - a point, and two stars on each side of a word make it bold. It saves as you type and belongs to that service (a copy of the service, or one made from a template, brings its notes along; backups keep them).

Show on the stage display puts the current page on the stage screen and on tablets; the stage layout needs a Sermon notes box (choose the built-in “Sermon notes” layout). Turn pages in the dialog, in the strip under the slides, or from the preacher’s phone, which also shows the page itself. Save PDF… prints each page on its own sheet.

## Hotkeys for items and slides
id: hotkeys
find: hotkey key shortcut jump item slide keyboard press letter

Give a service item a Hotkey in its details (press Set a key, then the key). Pressing it anywhere, when you are not typing, puts that item’s first slide on screen. A presentation slide can have its own hotkey too (in its details in Presentations), and goes live when its key is pressed while it is in the open list.

Keys the app already uses (Space, B, C, F, the arrows…) cannot be chosen; add Shift or Alt for more. One key belongs to one item: giving it to another item takes it from the first.

## Timeline cues: slides and lights on time (Studio)
id: timeline-cues
find: timeline cue timing record auto advance automatic next slide backing track click music time macro lights sequence

A service item can have a timeline: cues at set times after its first slide goes live. A cue moves to the next slide or runs a macro (lights, camera, props, messages…). It starts by itself when the item’s first slide goes live, and stops when another item goes live, the screen is cleared, or you press Stop.

To make one, select a slide of the item, open Timeline under the slide cue and press Record timing. Go live on the item’s first slide when the music starts, then press Next (or the clicker) where each slide should change. Stop and save keeps the times. Change a time by typing it (minutes:seconds.tenths), or change a cue to run a macro instead.

Rehearse with the backing track before the service: if the band plays a verse longer, press Stop and carry on by hand.

## Export and import a playlist
id: playlist-export
find: playlist service export import share another computer file shepbackup media missing relink copy

Open the playlist, then Settings › Backup & import › Playlists › Export “name”. It saves one .playlist.shepbackup file with the items in order, groups, notes, colours, song keys and arrangements, countdowns with their own look, backgrounds, music, planned times and hotkeys, plus the songs, presentations and media files it uses.

Import playlist… shows what is in the file first. The playlist comes in as a new playlist (named “(imported)” when one with that name exists), so nothing you have is overwritten, and songs or files you already have are not doubled.

A file that could not go into the export stays in the playlist as missing; after the import, Find missing files lets you Locate… it. Older .json playlist files still import.
