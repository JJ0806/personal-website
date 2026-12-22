# Airchestra — Virtual Recorder

A browser implementation of the Airchestra plan by Jimin Jeon. The portfolio is statically generated and hosted on Vercel, so the runtime is JavaScript + MediaPipe Tasks Vision (WebAssembly) + Web Audio rather than the proposed OpenCV/Python/Pygame desktop application. No API key, server, recording or account is required.

## Run

From the portfolio repository root:

```sh
python build.py
python -m http.server 8000 --directory dist
```

Visit `http://localhost:8000/project-musical-instrument.html` or `http://localhost:8000/demos/airchestra/index.html`. Production must use HTTPS for webcam access. The browser needs access to jsDelivr and Google's model hosting service when starting the camera. The manual instrument works without the model.

1. Choose the three-note (left-hand) or eight-note (two-hand) mode.
2. Click Start camera and allow camera access. Keep the relevant palms visible and apart. The preview is mirrored for convenience; the classifier processes the original frame. Swap hand labels if needed.
3. Curl fingers to represent covered holes, extend to open. In full mode opposition of the left thumb is treated as covering the back hole (use the guide).
4. If necessary, capture open and bent poses for calibration. The app samples one second of frames for each; insufficient samples or indistinguishable poses are rejected.
5. Auto breath plays stable notes immediately. Select Hold to blow and hold Space (with focus inside the demo) or the blow button to gate camera-generated sound. The numbered keyboard/manual buttons always play notes directly.
6. Stop camera to release the stream; hiding the page also releases the stream.

## Architecture

```text
Webcam -> MediaPipe hand landmarks + handedness -> geometry feature scores
 -> EMA + hysteresis -> fingering table -> candidate-note debounce
 -> breath gate -> Web Audio voice + visual feedback
```

- `tracker.mjs`: pinned MediaPipe 0.10.21, versioned model, CPU delegate, two-hand identification, optional label swap, skeleton overlay.
- `engine.mjs`: 3D joint angles, palm-normalised distances, configurable thresholds, fingering map, MIDI-to-Hz conversion, note state machine. No browser dependencies.
- `audio.mjs`: monophonic synthesized fundamental and two quieter harmonics, 22 ms attack and 35 ms release, note-change-only oscillator starts, adjustable volume.
- `app.mjs`: browser camera lifecycle, manual controls, breath gate, calibration, visual feedback, inference timing.
- `index.html` / `style.css`: responsive standalone/embedded interface.
- `tests/airchestra.test.mjs` (repository root tests directory): Node's built-in test runner; no additional npm packages.

## Decisions and bottlenecks

| Problem | Decision |
|---|---|
| Python desktop capture and Pygame cannot run directly in a static Vercel iframe | Port the same modular pipeline to MediaPipe Tasks Vision in-browser and Web Audio, using the existing Python build only for static page generation. |
| Embedded camera requires a secure origin and permission | Explicitly grant camera delegation only for the Airchestra iframe, use HTTPS/localhost, start audio and camera from user interaction, provide a full-demo link and manual fallback. |
| 2D contact is unobservable, distance changes with hand size | Use 3D world landmarks when available; aspect-correct image landmarks as fallback. Combine angles and palm-normalised proximity; distinguish thumb opposition. Bent/extended is intentionally a proxy, not physical contact. |
| Jitter and ambiguous temporary combinations | EMA (0.55 new score), hysteresis, 65 ms candidate dwell time; unsupported patterns become silence after dwell; tracking loss silences after 120 ms of elapsed time when the loop runs. |
| Re-triggered/restarted tones create clicks | Only change the voice when the MIDI note changes; short gain ramps and sustain. |
| Camera/model/network failures | Load pinned runtime on demand, keep manual mode independent, display errors, stop tracks and release tracker on cancel/exit. |
| Calibration differs across hand sizes, orientation, occlusion | Per-finger open/closed pose sampling and rejection if separation is below 0.15. Session-only calibration avoids storing biometric data. |
| Inference competes with rendering | Process only distinct video frames, throttle to a maximum of roughly 40 inferences/s with 30 FPS requested capture, expose measured inference time and FPS. The synchronous WASM inference runs on the UI thread; lower-end devices can stall. A Web Worker is a future optimisation. |
| Breath vs speech/background noise | Use automatic or explicit hold-to-blow gate. No microphone permission or unvalidated breath classifier. |

## Tests and evaluation

```sh
node --test tests/airchestra.test.mjs
python build.py
```

Unit tests cover geometry invariance, degeneracy, all 8 quick and 256 full patterns, frequencies, hysteresis, calibration, stable transitions, timeout, handedness, and mocked audio start/stop. The build confirms the generated portfolio has a same-origin embed and camera permission only for Airchestra. Syntax checks cover all JS modules. These are deterministic synthetic tests, not a webcam recognition benchmark.

The lab's local Chromium launcher was missing its executable, so a real browser runtime/physical webcam and end-to-end audio tests could not be completed there. The pinned CDN wrapper, SIMD WASM (~9.6 MB), and model (~7.8 MB) URLs responded HTTP 200 with cross-origin access enabled. Initial download is roughly 17 MB before compression/caching. Runtime/model loading and actual hand recognition on target hardware remain to be validated. FPS and inference time are live measurements; the displayed Stable time is the observed debounce dwell, **not** total motion-to-audio latency. Actual accuracy, false transitions, real-device latency and 10-minute stability are not measured.

## Roadmap

Implemented: three-note MVP, two-hand C5–C6 scale mapping, geometry-based classification, calibration, time-based state machine and tracking-loss handling, synth playback, breath gate simulation, responsive UI and web deployment integration.

Not implemented: true spatial hole-contact tracking, microphone-based breath classification, custom gesture-model training, chromatic notes, desktop Python application, physical-device evaluation, video recording/demo video or release packaging. These require sensor/user data, calibration experiments or further development. The architecture separates instrument maps from vision and audio for future instruments.

## Dependencies and references

- MediaPipe Tasks Vision: https://github.com/google-ai-edge/mediapipe (Apache-2.0); https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker/web_js
- Model: https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task
- Camera: https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia
- Web Audio: https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API

No third-party audio recordings or images are bundled. Tones are generated mathematically.
