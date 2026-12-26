# Round 178: lip sync and pre-deployment audit

Where this was tested: the built app on Linux (four processor cores, software drawing and encoding), ffmpeg 6.1.1, a real sound server
(PulseAudio) as the microphone, and a simulated camera and simulated displays. **Not** tested: Windows, a real camera, a real sound card, OBS or
vMix themselves, projectors, YouTube or Facebook, and the GitHub checks (they run when the code is pushed).

Fixes in this round are local changes. Nothing was redesigned; no streaming buffer was added.

## 1. Lip sync: what was wrong

The picture was ahead of the microphone, by a different amount at each start. Four separate errors added up.

| # | Severity | Error | Size measured | Fix |
|---|---|---|---|---|
| 1 | **High** | ffmpeg opens the microphone, waits for its first piece of sound, and only then connects to LeurCast's own sound. It counted both from zero, so the microphone was late by that wait. | 48 ms here; 500 ms with a device that delivers sound in half-second pieces, as some Windows drivers do | LeurCast's sound begins on the timeline when the microphone's did (`micLead`, `PcmPump.begin`) |
| 2 | **High** | The picture's place followed the amount of LeurCast sound waiting (0–300 ms, always changing). The microphone does not pass through that buffer. | up to 78 ms between starts, 67 ms within one recording | One fixed allowance for picture, LeurCast's sound and microphone |
| 3 | **High** | A recording followed the microphone's clock by at most one sample a second. A device whose clock is a little off slid away, jumped back, and slid again. | up to 99 ms, in a one-hour simulation with a clock 110 ppm off | The filter the stream already used. The same hour: under 1 ms |
| 4 | Medium | A recording assumed 85 ms for the page's own sound where 20 ms is right, until the page first played something. | up to 65 ms | Same starting value as the stream |
| 5 | Medium | The camera's own delay was not taken into account. | depends on the camera | Measured on every picture while live; corrected slowly, so nothing jumps |

What was checked and is **not** the cause: encoder delay, B-frames and the two containers (a file with a known 500 ms offset reads 501 ms in both), constant
frame rate, repeated or dropped pictures (none in the runs), and time bases.

### Two different jobs, two tools

- **While live** LeurCast does not look at lips. That would need seconds of speech and would guess. It measures the real start of the microphone, its clock,
  and the age of each camera picture, and lines them up. This costs no extra delay.
- **For a file** (Streaming › Lip sync › Check…) a face tracker compares the mouth with the voice, says which one is ahead and by how much, and can save a
  corrected copy. The copy is not encoded again. It works on this computer only and without the internet.
- **By hand**: “Microphone, by hand”, from 200 ms earlier to 1000 ms later, also while live. A delay set in an earlier version starts again at 0, because it made up for the
  errors above; the log keeps the old number.

### Results

A flash and a beep at known moments, through the real app. “Off” is the measured figure minus the true one; plus means the picture is ahead of the sound.

| Test | Before | Now |
|---|---|---|
| Feed for OBS and vMix, several starts | jumps of up to 33 ms while running; up to 78 ms different between starts | −13 to +29 ms |
| Recording, several starts | moved by 67 ms within one file | −25 to −43 ms at one measuring session, −15 ms in the long run; no movement within a file |
| 10 minutes, feed and recording at the same time, unit tests, packaging and UI tests running as load in the second half | not measured | feed −5 to −11 ms, recording −13 to −18 ms, minute by minute: no drift. Nothing dropped; the picture was lined up again 0 times (17 to 26 times in your logs) |
| Simulated camera, pictures 0 and 200 ms late | 200 ms late | −6 and −5 ms, about 12 s after the start |
| A video file on the stream, also after pause and play | – | +10 ms; −17 ms with a microphone connected |

The measuring itself is good to about 15 ms, and one picture lasts 33 ms. For comparison: people begin to notice at about 45 ms (sound early) and 125 ms (sound late), ITU-R BT.1359.

File check, with public recordings of people speaking, put together and then shifted by a known amount:

| File | Answer |
|---|---|
| sound 200 ms late | 210 ms late, sure |
| its corrected copy | 0 ms, sure |
| sound 150 ms early | “not clear”: no answer given |
| 200 ms late, speaker very small in a wide shot | “not clear”: no answer given |
| no face, no sound, broken file | a clear message |

The check is made to give no answer rather than a wrong one. It needs at least 40 s of a clearly visible speaker, is good to about 30 ms, and was tried on few speakers.
It takes about 3 to 4 minutes on this computer. Singing, music under the voice, and a preacher seen from the side will more often give “not clear”.

## 2. Bugs found by the audit

| Severity | Bug | State |
|---|---|---|
| Critical | none found | |
| High | lip sync errors 1–3 above | fixed |
| Medium | lip sync errors 4 and 5 above | fixed |
| Low | The bottom bar of the operator window had lost its side margins (a stray quote in the class) | fixed |
| Low | A song section with more than 100 slides is refused with “Invalid sections or slides.”, which does not say why | open |

## 3. Possible problems, not bugs seen

| Severity | What | Suggested solution |
|---|---|---|
| Medium | A capture card or camera that holds several pictures inside itself: that time cannot be measured by any program. LeurCast allows one picture. | The hand setting, once per device. Test with a clap in front of the camera. |
| Low | The operator window may read local files, as Electron allows by default. No way to misuse it was found. | Serve the window from its own address. This touches how every window loads, so it was **not** done without your word. |
| Low | 27 old patch files are in the repository root. They are not in the installer. | Remove them from the repository. |
| Low | The camera stood still for 0.94 s in one of your recordings as a picture slide came on (Round 175). Not reproduced. | The log now names the step that takes the time; one more church log is needed. |
| Low | A video file replaced while a countdown on the stream shows it may stay the old one until the stream is started again. | Restart the stream; fix if it happens. |

## 4. Tests and results

| Area | What was run | Result |
|---|---|---|
| Unit tests | the whole suite, 2,221 tests | 2,217 pass, 3 skipped (they need another system). 1 fails only here: it sends a real ping, which this test computer does not allow |
| UI tests | the 8 end-to-end tests of the GitHub check | all pass |
| Type check, build, known weaknesses in packages | `tsc`, `npm run build`, `npm audit` | clean, 0 known weaknesses |
| Packaging | Linux package made, sealed, smoke test | pass. The Windows installer is only made and tested by GitHub |
| Songs, Bible, media, presentations, services | 35 checks: wrong and broken files, unusual characters, 500 songs (search 5 ms), backup and restore, a killed app | pass |
| PowerPoint and PDF | two PowerPoint files (one animated), one PDF, two broken files | pass |
| Audience, stage, second screen | three simulated displays: unplugged, plugged in again, new size; text fits at 720p, 1080p, 4K, 4:3 and upright | 12 of 12 pass |
| Phone remote and remote PC | 3,000 wrong commands, huge requests, 200 idle connections, wrong PINs, nothing readable without signing in | 17 of 17 pass |
| Stream and recording | server gone for 8 s: back by itself after 6 s; stream and recording together; microphone changed while live | pass |
| Cameras | one and two simulated cameras with video switched on and off: longest stillstand 0.10 s | pass |
| Operator window | every module and all 12 settings pages opened | no page errors, no sideways scrolling |
| File check | cancelled; stopped by a recording; refused while live; no face; no sound; broken file | pass |
| Security (code reading) | windows sandboxed, no shell commands, database questions with parameters, links opened only to fixed sites | no finding above Low |

Not reached: a run longer than 10 minutes on the final version (the one-hour figure is a simulation of the sound filter), real hardware of any kind, a real OBS or vMix.

## 5. Final readiness

**Ready for a test on the church PC. Not yet confirmed for a live service**: this round changes the timing of every stream and recording, and that was measured on Linux with simulated devices.

Before a service, please:

1. Push, and wait until both GitHub checks (Windows and Linux) are green.
2. On the church PC, make a 3-minute recording of someone speaking close to the camera. Streaming › Lip sync › Check the last recording.
3. Watch LeurCast's feed in OBS with the same person. If it is off by the same amount each time, set “Microphone, by hand” once.
4. Send the log. The lines `Stream microphone:`, `Recording microphone:` and `Lip sync:` show what your devices really do.

To go back: install the version before; the library is not changed by this round.
