## CueDeck

Runs CueDeck from a Stream Deck through Companion. Buttons light up the moment something changes in CueDeck (black, frozen,
stream live, timer running, prop showing…), because the module keeps one live connection open instead of asking every second.

### Set-up

1. In CueDeck: **Settings › Remote › Phone and OBS**, turn on **Control API for Stream Deck and Companion** (Pro).
2. Copy the **API address** (it shows the computer's address and port) and the **key** (_Copy key_).
3. In Companion add a **CueDeck** connection and fill in the address, port and key.

The status turns green when connected. If the key is changed in CueDeck, the connection shows an authentication error until
the new key is pasted here.

### Actions

Next / previous slide, next / previous service item, black, freeze, clear (words, background, everything), hide overlays,
run a macro, start / pause / reset a timer, show / hide a message or prop, switch the stage display layout, background audio
(play, pause, next, fade out, stop), put a Bible passage on screen, start / stop the stream or a recording (the last two only
when CueDeck allows the remote to start the stream).

### Feedbacks

Black, frozen, words cleared, something live, stream live, stream reconnecting or failed, recording, timer running, message
showing, prop showing, stage layout active, background audio playing.

### Variables

`$(cuedeck:title)`, `$(cuedeck:section)`, `$(cuedeck:position)`, `$(cuedeck:current)`, `$(cuedeck:next)`, `$(cuedeck:stream)`,
`$(cuedeck:record)`, `$(cuedeck:audio_track)`, and `$(cuedeck:timer_<id>)` for each timer (e.g. `4:32`).

### Presets

Ready-made buttons for slides and the screen, the stream and audio, and one per macro, timer, prop and stage layout.
