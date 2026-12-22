## LeurCast

Runs LeurCast from a Stream Deck through Companion. Buttons light up the moment something changes in LeurCast (black, frozen,
stream live, timer running, prop showing…), because the module keeps one live connection open instead of asking every second.

### Set-up

1. In LeurCast: **Remote › Phone, OBS and vMix**, turn on **Control API for Stream Deck and Companion** (Pro).
2. Copy the **API address** (it shows the computer's address and port) and the **key** (_Copy key_).
3. In Companion add a **LeurCast** connection and fill in the address, port and key.

The status turns green when connected. If the key is changed in LeurCast, the connection shows an authentication error until
the new key is pasted here.

### Actions

Next / previous slide, next / previous service item, black, freeze, clear (words, background, everything), hide overlays,
run a macro, start / pause / reset a timer, show / hide a message or prop, switch the stage display layout, background audio
(play, pause, next, fade out, stop), put a Bible passage on screen, start / stop the stream or a recording (the last two only
when LeurCast allows the remote to start the stream).

**What the stream shows** (LeurCast with Round 144 or later): follow the audience screen, the stream's own black on/off, and the
stream's own video: play / pause, play, pause, from the start, loop on/off. A slide is sent to the stream in LeurCast or from the phone.
With Round 145 or later: the countdown screen on the stream, **Play a pre-service scene on the stream** (pick one of the scenes
made in LeurCast) and Stop the pre-service scene.

**vMix** and **OBS** (when LeurCast is linked to them under Phone, OBS and vMix): LeurCast overlay on/off, LeurCast to preview or
program, cut, fade, fade to black (vMix); LeurCast source on/off, switch a scene or put it in Studio Mode's preview, transition
(OBS); and their stream and recording (only when LeurCast allows the remote to start the stream).

### Feedbacks

Black, frozen, words cleared, something live, stream live, stream reconnecting or failed, recording, timer running, message
showing, prop showing, stage layout active, background audio playing. Stream follows the audience screen, stream shows its own
content, stream black, the stream's own video playing or looping, the stream shows the countdown screen, a pre-service scene plays. vMix: connected, LeurCast overlay on, LeurCast on program or preview, faded to
black, streaming, recording. OBS: connected, LeurCast source showing, a scene on program or in preview, streaming, recording.

### Variables

`$(leurcast:title)`, `$(leurcast:section)`, `$(leurcast:position)`, `$(leurcast:current)`, `$(leurcast:next)`, `$(leurcast:stream)`,
`$(leurcast:record)`, `$(leurcast:audio_track)`, `$(leurcast:stream_content)`, `$(leurcast:stream_video)`, `$(leurcast:stream_video_time)`, `$(leurcast:stream_scene)`, `$(leurcast:vmix_program)`, `$(leurcast:vmix_preview)`,
`$(leurcast:obs_program)`, `$(leurcast:obs_preview)`, and `$(leurcast:timer_<id>)` for each timer (e.g. `4:32`).

### Presets

Ready-made buttons for slides and the screen, the stream and audio, and one per macro, timer, prop and stage layout.
What the stream shows: Follow (green while following), Black (red while black), and the stream's own video (play / pause
with its time, from the start, loop). When LeurCast is linked to vMix or OBS, also vMix buttons (overlay, cut, fade, fade to black, stream) and OBS buttons
(LeurCast source, transition, stream, and one per scene: red on program, green in preview).
