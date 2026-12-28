# Phones and tablets
id: phones-and-tablets
about: Use a phone as a remote control, give each person their own code, and show the stage display on a tablet
covers: RemoteUsers, RemoteDesigner, ConnectionCheck, FirewallNotice

A phone can move the slides, start a timer or send you a message. Nothing needs to be installed on it: it opens a page in its web browser. You can try it now: {try:phone}.

The phone must be on the same Wi-Fi as this computer. A guest Wi-Fi often does not work.

## Connect a phone

![The phone page](phone-page.webp)

1. Press **Remote** in the bar at the top. {at:control:network} opens.
2. Tick **Phone and tablet remote**.
3. Point the camera of the phone at the code, and open the link.
4. Press **Show** beside **PIN**, and type the number on the phone.
5. Press **Next** on the phone. The slide changes.

> The PIN opens everything. Keep it for your own phone. Other people get their own code: see “People and permissions”.

= Phone and tablet remote | Turns it on. | Off
= Web pages for OBS, vMix and stage tablets | Turns on the stage display on a tablet, and the pages for other programs. | Off
= Let the phone remote (and the Control API) start and stop the live stream and recordings | Without it, no phone can do this. | Off
= Let the phone remote show announcements on the screens | A phone can put a short message on the audience or stage screen. | Off
= Announcements from a phone stay for | After this time it goes away by itself. | 20 seconds
= Port | Change it only when another program needs the same number. | 8686
= Copy | Copies the address, to send it to somebody.
= Show / Hide | Shows the PIN, and hides it again.
= New PIN | Makes another PIN. Every phone must sign in again.

## People and permissions

Give each person their own code, with only the buttons that they need. You can add up to 8 people. This needs Pro. {read:remote-people}

![A person with a role](phone-people.webp)

1. Type the name in the empty field at the bottom.
2. Beside it, choose what the person does.
3. Press **Add person**. A code to scan shows.
4. The person points the camera of the phone at it, and is signed in.

= Name (e.g. Sam) | The name that you see when they write to you.
= (The list beside it) | What they do. See the next table. | Off-Stage Media Technician
= Add person | Adds them to the list.
= Presenter QR | A code for a pastor or guest speaker, in one click. {read:presenter-qr}
= (The name) | Click it to change it.
= Allowed in | Untick it, and the phone is signed out. | On
= Show the code / Hide the code | The six numbers that they can type in place of scanning.
= New code | Makes another code. The old one stops working.
= QR | Shows the code to scan again.
= (The bin) | Removes the person.

What each role may do:

= Technical Head | Everything, also the stream and recordings.
= Off-Stage Media Technician | Everything except the stream and recordings.
= Stage Manager | Timers, messages, announcements and the stage layout.
= Presenter (pastor, presider, guest speaker) | A clicker for the slides, the stage display on the phone, and chat.
= Band / Technical Area | The stage layout and chat.
= Custom | You choose every permission yourself.

Under the name are the single permissions. Click one to give it or to take it away.

= Move through the slides | Next, Back, and any slide.
= Clear and black the screen | Black, clear, and the video on the screen.
= Timers, messages and props | Shows, starts and hides them.
= Run macros | The macro buttons.
= Background music | Play, pause and volume.
= Cameras | The camera, its place and its movement.
= Stream and recording | Start and stop. The switch above must be on too.
= Announce on screen | A short message, a picture or a video. The switch above must be on too.
= Stage display layout | Another layout for the stage.
= Chat with the operator | Messages both ways.

## What the phone shows

At the top is a small picture of the audience screen, with the clock. The red word **LIVE** shows while something is on the screen. At the bottom are the pages: {read:phone-tabs}

= Actions | Previous and Next, blank the screen, hide the words, and all the other buttons that the person may use.
= Stage | What shows now, what comes next, and the notes.
= Flow | The items of the service. Tap one to see its slides.
= Slides | Small pictures of the slides. Tap one to show it. **Text too long** means that the words run off the audience screen.
= Bible | Finds a verse. **Preview** shows it on the phone only, and **Send to Output** shows it on the screen.
= Chat | Messages to you. They arrive under **Chat** at the bottom of your window.

- To fill the screen: tap twice on an empty place. On an iPhone, use Share › Add to Home Screen first.
- The phone stays awake while the page is open. The first tap turns this on.
- When the Wi-Fi stops for a moment, the phone says **Reconnecting…**, and goes on by itself.

## Change how the remote looks

Press **Design the phone remote…**. On the right is a phone with the real page. Its buttons do nothing. {read:remote-design}

![The design of the phone remote](phone-design.webp)

= Dark / Midnight / Light | The colors of the page. | Dark
= Main buttons (Next, Connect, Send) | The color of the large buttons.
= Compact / Normal / Large | The size of the buttons. | Normal
= Text size | From 80 to 140 percent. | 100
= Title on the sign-in screen | The words above the field for the PIN. | The name of your church
= Shown: click to hide / Hidden: click to show | The eye. Takes a part off the phone, and brings it back.
= (Up and down) | Moves a part up or down on the phone.
= Back to the standard design | As it was at the start.
= (The list of phones) | Which phone or tablet you see here.
= Portrait / Landscape | Turns it.
= Remote / Sign-in | Which page you see here.

The phones show the new look the next time that they open the page.

## The stage display on a tablet

A tablet can show the words, the notes and the clock to the musicians. It needs no PIN. {read:stage-qr}

1. Press **Turn on and show the QR code**.
2. Point the camera of the tablet at it, and open the link.
3. Tap the page once. It fills the screen.
4. Set the tablet so that its screen stays on.

= Turn on and show the QR code | Turns on the pages and shows the code.
= Stage display QR code / Hide QR code | Shows the code, and hides it again.
= New address key | Under **Browser sources for OBS and vMix**: makes new addresses. Every tablet and every program must get the new one.

The line at the top says how many tablets are connected.

## The phone does not connect

Windows can hold phones back until you allow them. LeurCast tells you about it in a small window. {read:phone-reach}

= Let phones through Windows Firewall | Windows asks for permission once. Then it works.
= Check again | Looks once more, after you changed something.
= Phone’s address | The number of the phone in the Wi-Fi, such as 192.168.1.23. You find it in the Wi-Fi settings of the phone.
= Check the connection | Looks for the reason, and tells you what to do.

> The first three numbers of the phone and of this computer should be the same. If they are not, they are on different networks.
