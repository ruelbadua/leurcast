# Streaming and recording
id: streaming-and-recording
about: Send the service to YouTube, Facebook and others, and save it as a video on this computer
covers: StreamViews, ViewerChatBar, LipSyncPanel

LeurCast can send your service to the internet without any other program. This needs Studio. Recording on this computer is free.

You set everything up in {at:control:stream}. The page goes from top to bottom: where the stream goes, its sound, its quality, and then the extras.

{at:streaming} is another page: it decides what the people at home see. See “The picture of the stream”.

## Your first stream

![The streaming page](streaming.webp)

1. Open {at:control:stream}.
2. Choose your **Service**, for example YouTube Live.
3. Copy the stream key from the website of the service. Paste it here and press **Save key**.
4. Under **Sound for the stream**, choose your mixer or microphone.
5. Press **Run the check** at the bottom of the page. Wait about 15 seconds.
6. On the website, set your video to private. Then press **Start streaming**.
7. Watch your own stream on a phone, with headphones. Is the picture right? Can you hear everyone?

> The stream key is like a password. Anyone who has it can stream on your channel. Never show it in a photo or a message.

**Ready to stream?** at the top shows four things with a green mark: **Where it goes**, **Stream key**, **Sound** and **Encoder**. A yellow mark tells you what is missing.

## Start and stop

= Start streaming | You are live. The same button is at the top of the window, as **Start stream**.
= Stop streaming | Ends the stream. It asks first.
= Try again | Shows after a problem. The text above it says what went wrong.
= What the encoder said | The technical words, for a helper.
= Copy for a support request | Copies them, so you can paste them into a message.

While you are live, the card shows how long, how many pictures go out each second, and if the stream is healthy.

When the internet stops, LeurCast shows **Reconnecting…** and tries again by itself for about ten minutes. Do not press anything. {read:stream-reconnect}

> Ending the audience screen does not end the stream. Look at the top of the window before you go home.

## Where to stream

You can change this part only while you are not streaming.

= Service | YouTube Live, Facebook Live, Twitch, Resi, SRT receiver or Other RTMP service. A line under it says where you find the key. | YouTube Live
= Streaming address | The address of the service. It is filled in for YouTube, Facebook and Twitch.
= YouTube connection | Secure works in most networks. Choose Classic only if a helper tells you to. {read:stream-network} | Secure
= Test connection | Checks if this computer reaches the service. It does not start a stream.
= Stream key | From the website of the service. It is stored locked on this computer, and never shown again.
= Save key / Remove | Stores a new key, or deletes the one that is stored.

## The sound of the stream

The people at home do not hear the loudspeakers in the room. They hear what you choose here.

= Microphone or sound input | Usually the USB cable from your sound mixer. | No microphone: the stream is silent
= Refresh the list of microphones | Looks again, after you connect one.

Under it is the mixer for the stream. It has one line for your sound desk, one for videos, one for background music and one for the sound of the camera. Music and camera are off at the start. The bar **What viewers hear** must move when someone speaks. {read:stream-mixer}

> Recorded music often belongs to someone. Check that you may stream it before you switch it on.

### Lip sync

A camera needs a moment to send its picture. Then the voice comes before the lips. LeurCast corrects this by itself. {read:lip-sync}

= Correct the camera’s delay automatically | Measures the camera and moves the picture to the right moment. Leave it on. | On
= Microphone, by hand / Microphone delay in milliseconds | If the voice comes too early, move it right. If it comes too late, move it left. Double-click to go back to 0. | 0 ms
= Check the last recording | Looks at the lips in your last recording, and compares them with the voice.
= Check a video file… | The same, for a video that you choose. One person must speak for at least 40 seconds, with the face in the picture.
= Stop | Ends the check.
= Save a corrected copy | Shows when the check finds a difference. The first file stays as it was.
= Use for the microphone from now on | Keeps the correction for your next streams and recordings.

## Quality

Your internet decides this. The upload should be twice as fast as the number you choose.

= Light | For slow internet or an older computer: 480p.
= Standard | Right for most churches: 720p. | This one
= High | For fast internet and a strong computer: 1080p.
= Change the quality by itself to match the internet | Lowers the quality when the internet is slow, and raises it again later. | Off
= Connect over IPv4 | Steadier in most networks. | On

### Advanced settings

You find them under **Advanced**. You do not need them for a normal stream.

= Size | 480p, 720p or 1080p. | 720p
= Frames per second | 24, 25, 30 or 60. | 30
= Video (kbps) | How much data the picture uses, from 300 to 20000. | 3000
= Audio (kbps) | The same for the sound, from 64 to 256. | 128
= Video encoder | The part of the computer that packs the picture. Automatic chooses the best one. | Automatic
= ffmpeg location | Only if LeurCast does not find its video program by itself. | Empty

## Stream to more than one place

One stream can go to up to four places at the same time: the main one, and three under **Also send to**. {read:stream-destinations}

![More places, scheduled streams and viewer chat](stream-more.webp)

= + Add a destination | Adds a place.
= (The box in front) | Takes the place out for today, without deleting it. | On
= Destination name | Your name for it, such as Facebook.
= (Its address and its stream key) | From the website of that service.
= Remove key | Deletes the stored key.
= Remove | Deletes the place and its key. It asks first.

> Each place needs its own upload. Two places need twice as much internet.

## Start the stream by itself

LeurCast can start and stop the stream at a set time. It must be open, and the computer must be on. {read:stream-schedule}

= + Add a scheduled stream | Adds a line: every Sunday at 09:55, for 90 minutes. Change what you need.
= (The box in front) | Off: this line waits until you tick it again. | On
= Schedule name | Your name for it. | Weekly service
= Days | Click a day to add it or take it out. | Sunday
= Date | Shows when no day is chosen: the stream starts only once, on this date.
= Start time | A few minutes before the service is good. | 09:55
= Length | When it stops by itself, or until you stop it. | 1 h 30 min
= Remove | Deletes the line at once.

A stream that you started yourself is never stopped by the schedule.

## Read the comments of your viewers

LeurCast shows the comments from YouTube, Twitch and Facebook in one list. It only reads: it never writes anything on your channel. {read:viewer-chat}

= Show the online chat to the operator | Turns the list on. | Off
= YouTube channel or live address | Your channel, with the @ in front.
= YouTube API key | YouTube asks for this second key. {read:chat-setup} says where you get it.
= Twitch channel | The name of your channel. The chat needs nothing else.
= Twitch Client ID / Twitch Client Secret / Save app | Only if you want to see how many people watch on Twitch.
= Read the Facebook Page’s live comments | Turns Facebook on. | Off
= Facebook Page access token / Save token | A key from Facebook. LeurCast tests it before it is stored.
= Remove | Deletes the stored key.

Your team finds the **Viewer chat** under {ui:ui.chat} at the bottom of the window, on the tab **Viewers (online)**. The eye shows how many people watch.

= To audience / To stage | Shows this comment on the screen in the room, or to the people on the platform.
= Stays | How long it stays there.
= Clear | Empties the list. Nothing changes on the website.

> Read a comment to the end before you put it on the screen.

## Record on this computer

![The recording card](recording.webp)

= Start recording | Saves the picture and the sound as a video. It works with a stream or without one.
= Stop recording | Finishes the file. It asks first.
= Show file | Opens the folder with your last recording.
= The program | Records exactly what the stream sends. Best for most churches. | On
= Its own size and quality | A separate recording, for example sharper than the stream. It is much more work for the computer. | Off
= Choose folder… | Where the videos are saved.
= Use default | Back to the folder LeurCast Recordings in your Videos.
= Record a backup whenever the stream is on | Starts and stops with the stream. If the internet breaks, you still have the whole service. Needs Studio. {read:stream-backup} | Off

If you choose **Its own size and quality**, four more settings show:

= Size | 480p, 720p or 1080p. | 1080p
= Frames per second | 24, 25, 30 or 60. | 30
= Quality | High (large files), Standard or Small files. | Standard
= Encoder | Software works on every computer. A graphics card is faster, if you have the right one. | Software

A line on the card says how much room a service needs on the disk. The files end with .mkv. Most video players and editing programs open them.

## Check the computer

= Run the check | Tests this computer for streaming and recording, in about 15 seconds.
= Run again | The same test once more, after you changed something.
= Copy report | Copies the result, so you can send it to a helper.

Do it before your first service, and after every change.

> When you are not sure, choose Standard. A steady picture is better than a sharp one that stops.
