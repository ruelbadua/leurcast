`face_landmarker.task` is Google's MediaPipe Face Landmarker model (float16, version 1), Apache License 2.0:
https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker

LeurCast uses it with `@mediapipe/tasks-vision` (Apache License 2.0) to follow the lips in a video file for the lip sync check
(src/main/lipCheck.ts). It runs on this computer only; no picture leaves it, and no face is recognised or stored.
