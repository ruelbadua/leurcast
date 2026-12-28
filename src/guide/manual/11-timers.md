# Timers and messages
id: timers-and-messages
about: Timers for the speaker, words over the slides, props, and actions at a set time
covers: ShowSetup, TimerButtons, OverlayBar, ScreenMessage, ChatBar, Scheduler

These things stand over your slides, or on the stage screen. They stay while you change slides.

= Timer | Counts down or up, or shows the time. For example for the sermon.
= Message | A line of words for a short time. For example “Please move the car with this number”.
= Prop | Something that stays: a logo, a name, a scoreboard, a clock. {read:timers-messages}
= Schedule | Does something by itself at a set time.

You make them on the page {ui:mod.overlays}, before the service. During the service, you show and hide them with {ui:ui.timers} at the bottom of the window. {read:floating-tools}

> {ui:ctl.black} covers all of them on the audience screen. The stage still shows its own.

## During the service

Press {ui:ui.timers} at the bottom. Press it again, or Escape, to close it.

![The Timers panel](timers-panel.webp)

= Timers, messages and props | The name of this panel. The line at the top says how many show now.
= (The timers) | Each with its time and its buttons.
= Start / Pause / Resume | Runs the timer or holds it.
= Reset | Puts it back to the start.
= (The messages) | One click shows a message, one more click hides it. The dot ● means it shows now. After the name stands where: audience, stage or both.
= (The props) | One click shows a prop, one more click hides it.
= (A scoreboard) | One point more or less for each team.
= Hide all overlays | Takes all messages and props away at once. Timers go on.
= Open Timers & messages | Shows while you have made nothing yet. It opens the page.

For the audience, open {ui:mod.audience} at the top first. These buttons do not open it.

### A quick message, without making it first

1. Type it in **Quick overlay**.
2. Choose how long it **Stays**, and its **Place**.
3. Press **To audience**, **To stage** or **To both**.

= Stays | 5, 10, 20, 30 or 60 seconds, or until I hide it. | 20 seconds
= Quick overlay position | Lower third, top or center. For the audience. | Lower third
= To audience / To stage / To both | Shows it at once.
= Both / Stage / Audience | A red button for each message that shows now. Press it to hide that message.

## Messages from the chat

{ui:ui.chat} at the bottom also puts words on a screen. It has two things more: ready-made messages, and large words for the speaker.

![Send a message from the chat](chat-message.webp)

= Reply to phones | Type here, for the phones or for a screen.
= Send to phones | To everyone with the phone remote. Key: Enter.
= To audience / To stage / To both | Puts what you typed on a screen. Beside each message of a phone, two of them show that message.
= Clear chat | Empties the list.
= How it looks on the stage | Normal, large, or large and flashing. The audience always gets the normal line. On screen it is **On stage**. | Normal
= Ready-made messages go to | Stage, audience or both. | Stage
= (The ready-made messages) | One click shows one.
= Edit / Add messages | Your own list. Write one message on each line, 20 at most.
= Save messages | Keeps the list. The phones and the Technician Desk get it too.

## Timers

![The timers](timers.webp)

1. Open {at:overlays:timers}.
2. Press **Add countdown** and give it a name, for example Sermon.
3. Set the **Minutes**.
4. Press ▶ when it must start. That works during the service with {ui:ui.timers} too.

The people on the platform see a timer in the timer box of the stage screen. For the audience, add a prop with that timer. See below.

= Add countdown | A timer of 5 minutes. You can have 30 timers of your own.
= Add countdown to a time | Counts down to a time of day, such as 9:30. It runs by itself.
= Name | How you find it in the lists.
= Kind | Countdown, Count up, Count down to a time, or Clock. | Countdown
= Minutes / Seconds | How long it counts. | 5 minutes
= Counts down to | For a time of day. It stops at zero. Six hours later it counts to the same time on the next day.
= At zero | Stay at 0:00, or keep counting below zero, so you see how much too long it is. | Stay at 0:00
= (The bin) | Deletes the timer. LeurCast says when a prop or a layout still uses it.

### The countdown screen

The first timer in the list belongs to the large countdown before the service. It has the same settings as in its own editor. See “Countdowns”.

= Show the countdown screen / Hide the countdown screen | Puts the full countdown on the screens, or takes it away. It does not start the timer.
= Countdown editor… | Opens its editor, for the look and the words.

## Messages you prepare

For words that you need often, for example for the nursery. Open {at:overlays:messages}.

![A message](messages.webp)

= Add message | For the audience. You can have 50 messages.
= Add a stage message | For the platform. It hides by itself after 15 seconds.
= Name | How you find it on its button.
= Shown on | Audience screen, stage display or both.
= Position (audience) | Lower third, top or middle. | Lower third
= Text | Up to 500 letters.
= Hide after (seconds, 0 = stay) | Up to 3600 seconds, which is an hour. | 0
= Scrolling text | The words run from right to left. Good for a long message. | Off
= Size | From 60 to 200 percent. | 100
= (Text) / Bar / Bar opacity | The colour of the words, and the strip behind them. | White on black, 70 percent
= Show now / Hide | Shows it at once, to try it. The audience can see it.
= Delete | Deletes it, after a question.

## Props

A prop stays over your slides until you hide it. Open {at:overlays:props}. The small picture shows how it will look.

![Props](props.webp)

= Add a logo | A picture in a corner. For a logo that is always there, the logo in the audience layout is easier. {read:logo}
= Add a countdown | A timer on the audience screen.
= Add text | A few words, for example LIVE.
= Add a clock | The time of day.
= Add a lower third | A name and a title on a bar, for a speaker. {read:scoreboards}
= Add an announcement loop | A presentation that runs by itself, again and again.
= Add a scoreboard | Teams and points.

### For every prop

= Name | How you find it on its button. You can have 30 props.
= Kind | Picture, text, timer, lower third, scoreboard, clock or announcement loop.
= Left / Top / Width / Height | Its place and size, in percent of the screen.
= Opacity | Lower lets more of the slide show through. | 100
= Size | The size of its words, from 40 to 400 percent.
= Color | The colour of its words.
= Show on | Audience and stream, Audience screen only, or Stream only. | Audience and stream
= Show on screen / Hide on screen | Shows or hides it now. This one opens the audience screen when it is closed.
= Delete | Deletes it, after a question.

You can also drag a prop to its place in the audience layout editor. See “Screens and stage”.

### Settings of one kind

= Choose… | For a picture: picks it from your library.
= Timer | Which timer it shows.
= Show the seconds | For a clock. | Off
= Name (first line) / Title (second line) | For a lower third.
= Accent | The colour of its line, or of the game clock.

### A scoreboard

= (Teams) | Two to four. Click a name to change it, and choose its colour.
= − / +1 / +2 / +3 | Changes the points. The screen follows at once.
= Team | Adds a team.
= Period | For example 1st or Q2.
= Game clock | One of your timers. Its buttons then show here too. | None
= Scores to 0 | Starts again. It does not ask.

### An announcement loop

Your news before the service: a presentation that goes from slide to slide by itself. {read:announcement-loop}

= Presentation | Which presentation runs.
= Seconds per slide | From 3 to 600 seconds. | 8

It fills the screen. Make its box smaller to run it in a corner. It stays until you hide it, also when you show other slides.

> Hide the loop when the service starts. It lies over your songs.

## The schedule

Actions that happen by themselves, for example the countdown at 9:55. Open {at:overlays:schedule}. {read:schedule}

![The schedule](schedule.webp)

1. Press one of the ideas at the bottom, or **Blank action**.
2. Set the time and the days.
3. Choose what to do.
4. Press **Try now** in Rehearsal, to see that it does what you want.

= Countdown at 9:55 before the service / Announcement loop at 9:30 / Go live with “…” at 10:00 | Ready ideas. You can change everything in them. The last two show when you have a loop, or an open service.
= Blank action | An action to fill in yourself. You can have 40.
= On | Off: it stays in the list and does nothing. | On
= Time | When it happens.
= (Sun, Mon, Tue…) | The days. Click a day to switch it on or off. | Sunday
= One date | Only on this date, in place of the days.
= Name | Your own name for it. It may stay empty.
= Try now | Does it now. The audience can see it.
= Delete this action | Deletes it, after a question.

### What it can do

= What to do | The kind of action. | Start the countdown
= Start the countdown | Starts it and shows it.
= Go live with a service item | Choose the **Service** and the **Item**. Open that service first.
= Show or hide a prop (announcement loop, logo…) | Choose the **Prop**, and in **Show or hide** what happens.
= Play background music / Fade the music out | For the first, choose a **Music playlist**.
= Run a macro (stream, recording, cameras…) | Choose the **Macro**. It can start the stream or the recording. Needs Studio.
= Black screen | Covers the audience screen.

LeurCast must be open. When the computer was busy, an action can come up to two minutes late. Later than that, it does not happen on that day.

## Common mistakes

- A message does not show: open {ui:mod.audience}, and look if {ui:ctl.black} or Rehearsal is on.
- The timer stands still: press ▶. Only a clock and a countdown to a time run by themselves.
- The words lie over the lyrics: set the message to **Top**, or make it hide by itself.
- A scheduled action did nothing: LeurCast was closed, or the action is not **On**.
