# Animated illustrations

Two animated illustrations for the onboarding screens after the language picker, plus one for the "AI is analyzing your incident" screen.

| File | What it is |
| --- | --- |
| `intro-capture-{light,dark}.json` | "Capture the moment", Lottie 5.7.4 |
| `intro-guide-{light,dark}.json` | "We'll guide you", Lottie 5.7.4 |
| `analyzing-{light,dark}.json` | "AI is analyzing your incident", Lottie 5.7.4 |
| `*-still.svg` | Last frame of `intro`, transparent background |
| `preview/*-still-canvas.svg` | The same stills on the preview canvas colour (for review only, not for the app) |
| `build.py` | Generates all of the above from one scene description per illustration |
| `validate.py` | Runs the self-check list (palette, forbidden features, markers, loop seam, size) |
| `skottie-check.mjs` | Renders frames with Skottie (CanvasKit from `node_modules`) and pixel-checks the loop seam |

Rebuild and check:

```bash
python3 design/onboarding/illustrations/build.py && python3 design/onboarding/illustrations/validate.py
```

```bash
node design/onboarding/illustrations/skottie-check.mjs design/onboarding/illustrations/analyzing-light.json
```

The app loads the JSON from ImageKit: `/app-assets/onboarding/intro-*-{scheme}.json` and `/app-assets/report/analyzing-{scheme}.json`. After a rebuild, upload the changed files again (same path, overwrite).

Canvas 560 × 440 px, 60 fps, shape layers only. No text, images, fonts, expressions, effects, 3D, mattes, merge paths, masks or gradients. The dark file recolours the light one: both have the same layers with the same names.

## Markers

| File | `intro` | `loop` | Total |
| --- | --- | --- | --- |
| intro-capture | frames 0 → 120 (2.0 s) | frames 120 → 420 (5.0 s) | 420 |
| intro-guide | frames 0 → 132 (2.2 s) | frames 132 → 432 (5.0 s) | 432 |
| analyzing | frames 0 → 90 (1.5 s) | frames 90 → 690 (10.0 s) | 690 |

- Play `intro` once, then repeat `loop`.
- Every intro animation finishes on or before the last `intro` frame. Every loop motion starts and ends at its resting value, so the last `intro` frame is also the first `loop` frame. That frame is the Reduce Motion still.
- Loop seam checked in Skottie (CanvasKit 0.41): the first and last frames of `loop` match exactly (zero pixel difference) in all four files.

## Motion

**Capture:** halo and blobs bloom in → phone rises → the eye ring draws around the record button → the pupil (record button) lands, then pulses once with a fading ring → the four capture badges bloom out of the pupil one by one. They alternate diagonals (video, note, photo, mic), so the order has no reading direction → the shield-lock badge drops onto the phone with a small bounce → the facet shards appear. Loop: the phone floats, badges bob on different periods, the pupil breathes, the fingerprint rings sway in opposite directions and the halo breathes.

**Guide:** the eye ring draws and the pupil lands → evidence cards pop out radially (waveform at the top, note and photo either side) → the checklist card rises → the pupil glances at the top card, then at each side card, and each card glows while it is "read" → the three checks fill one after another, top to bottom, and their bars tint. Loop: the pupil glances at the cards again more slowly with fainter glows, the waveform bars pulse, the cards float and the rings sway.

**Analyzing:** the six Prism Twist facets twist into place around the eye in the Bloom order, the pupil lands, and a neural network draws out from the eye: spokes and a web of links joining six small nodes and three evidence badges (photo, voice, note). Detection brackets lock onto the photo, and three AI sparkles (four-point stars) twinkle in. That frame is the Reduce Motion still. Loop (10 s, three 3.3 s cycles, one per badge): brackets lock onto the badge, a scan line sweeps it while it glows, a dot of its colour runs along its link into the pupil, the pupil pulses, the facets shift one by one to that colour and back, like a chameleon taking on what it reads (teal for the photo, violet for the voice note, indigo for the note), and the sparkles twinkle. Small pulses keep running from the nodes into the eye, lighting each node as they leave. The facets use the real logo geometry; the mark always faces right and is never mirrored. The file is about 103 KB, because of the many pulse keyframes.

## RTL / mirroring

Nothing is mirrored and no `*-rtl.json` files are needed. Both compositions are centred and mirror-symmetric in meaning:

- The checklist rows are symmetric: a centred check circle with a bar on each side. The note bars, the waveform and the mic are all centred.
- The order of motion avoids left-to-right: the capture badges alternate diagonals, the glances go top → right → left, and the checks fill top to bottom.
- The chameleon mark isn't used. The only brand element is the eye/pupil motif, which has no direction.

## Rules not followed or interpreted

- **Optional map pin and building (guide):** left out. With the checklist taking the lower half, any pin + dotted-curve placement read as a left-to-right flow towards the office. It can come back as a centred element if you want it.
- **Soft blobs:** no feathered masks (Skottie's mask-feather support is limited). The blobs are flat shapes stacked five times at falling opacity, which gives a soft edge without blur effects.
- **Icon direction:** the video-camera lens and the photo's sun sit on the right. These are icon conventions (Material does not mirror media icons), not reading order, so they are not mirrored.
- **"Plays in LottieFiles with no warnings":** checked in Skia's Skottie (the runtime the app uses) via CanvasKit. Every file loads and renders correctly, including markers. LottieFiles' web preview itself was not run here.

## Palette use per role

The same roles are used in both themes, with these swaps in dark mode for contrast: phone outline Ink → Muted, badge icons Primary deep → Ink, and the lock and check marks Surface → Ink. All values come from the brief's table. Facet accents appear only on four small shards (capture) and the photo-card sun (guide).
