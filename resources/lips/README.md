`face_landmarker.task` is Google's MediaPipe Face Landmarker model (float16, version 1), Apache License 2.0:
https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker

LeurCast uses it with `@mediapipe/tasks-vision` (Apache License 2.0) to follow the lips in a video file for the lip sync check
(src/main/lipCheck.ts). It runs on this computer only; no picture leaves it, and no face is recognised or stored.

`selfie_segmenter.tflite` is Google's MediaPipe Selfie Segmenter model (float16, version 1), Apache License 2.0:
https://ai.google.dev/edge/mediapipe/solutions/vision/image_segmenter

LeurCast uses it with the same library to cut a person out of a picture on a slide (src/main/cutOut.ts), when "Cut out the person" is
chosen in the slide designer. It runs on this computer only as well.
