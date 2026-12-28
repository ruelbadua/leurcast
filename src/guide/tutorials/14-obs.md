# Bring LeurCast into OBS
id: obs
about: One source in OBS with your slides, camera and sound
minutes: 5
topics: program-feed, obs-control

Do you stream with OBS? Then LeurCast is one source there. Start OBS first, on this computer or on another one in the same network.

## Open the page
point: obs-pages
done: at control:network

Press **Remote** at the top.

## Turn on the pages for OBS
point: obs-pages
done: obs-on

Tick **Web pages for OBS, vMix and stage tablets**. If Windows asks, allow LeurCast on private networks.

## Copy the address
point: program-feed
hint: Turn on the web pages for OBS first. The card then shows here.

Press the button to copy, beside **This PC**. Is OBS on another computer? Then take **Network**.

> The address has a secret key in it. Do not show it in a picture or a chat.

## Add it in OBS
point: feed-readers
done: obs-reads
hint: Turn on the web pages for OBS first. The card then shows here.

In OBS, add a Media Source. Untick Local File, and paste the address into Input. Type mpegts in Input Format. After some seconds, the line here says that one program reads the feed.

> LeurCast starts drawing when OBS asks for the picture. The first picture can take ten seconds.

## Only one sound

Does OBS have your microphone too? Mute one of the two, or viewers hear it twice. More about this: {read:program-feed}.

## Buttons for OBS

LeurCast can also change the scenes in OBS and start its stream. That is the card **OBS control**, lower on this page: {read:obs-control}.
