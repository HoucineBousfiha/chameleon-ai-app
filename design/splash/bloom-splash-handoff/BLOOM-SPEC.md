# Bloom splash and launch flow: implementation spec

This is the spec for building the **Bloom** splash and the system that decides between the **first launch** and **every launch** flows. The visual reference is [reference/bloom-splash.html](reference/bloom-splash.html), which plays all four versions side by side and has a timeline scrubber. Match it frame for frame. Starter code is in `code/`; see `README.md`.

Follow the project rules in `AGENTS.md` (project root): use theme tokens, translate every visible string (EN / FR / MSA / Darija, with RTL), don't run the app yourself, and run lint and typecheck before you finish.

---

## 1. The four versions

| # | Flow | Theme | Destination | Logo lands in |
|---|---|---|---|---|
| 1 | First launch | Light | Language picker | Stacked lockup, centred at the top |
| 2 | First launch | Dark | Language picker | Stacked lockup, centred at the top |
| 3 | Every launch | Light | Home | Horizontal lockup in the header (top-start) |
| 4 | Every launch | Dark | Home | Horizontal lockup in the header (top-start) |

All four versions are identical for the first ~900 ms. They only differ in:

- **Where things land:** the pupil target, the lockup layout and the background shape positions.
- **How strong the background is:** Home is fainter, because the background sits behind real content.
- **Colours:** the theme palette.

---

## 2. Launch flow detection

### Definitions

- **First launch:** the user has not finished onboarding (language picked, plus the intro and disclaimer, per PLAN.md Phase 4). This includes:
  - a fresh install,
  - a reinstall,
  - "clear app data" on Android,
  - an app killed in the middle of onboarding.
- **Every launch:** onboarding is complete.
- **Warm start** (the app comes back from the background): there is no splash and nothing runs. Neither the OS nor this system shows anything.

### Storage

- Keep two keys in local, synchronous storage:
  - `onboarding.completedAt`: an ISO date, or absent.
  - `app.language`: `en | fr | ar | ary`.
- The read must be **synchronous** (or awaited before the native splash hides) so the flow is known before the first frame.
  - Recommended: `expo-sqlite/kv-store`. It has a sync API, and expo-sqlite is already planned for drafts.
  - Check the API in the SDK 58 docs before using it: https://docs.expo.dev/versions/v58.0.0/
- Write `onboarding.completedAt` **only** when the last onboarding step (the disclaimer) is accepted. Picking a language alone does not complete onboarding.
- If the stored value is unreadable or corrupt, fall back to **first launch**. Never to Home with no language.

### API (suggested)

```ts
// src/lib/launch/launch-flow.ts
export type LaunchFlow = "first" | "home";
export function getLaunchFlow(): LaunchFlow;   // sync, called once at module scope in the root layout
export function completeOnboarding(): void;    // called by the last onboarding screen
export function resetOnboarding(): void;       // dev/QA only, e.g. from a debug menu
```

### Routing

- The root layout reads `getLaunchFlow()` once, at module scope. It renders:
  - the onboarding stack for `first`,
  - the tabs (Home) for `home`.
- Use an Expo Router redirect or a protected-group pattern. Check the current Expo Router docs for SDK 58.
- Pass the same `LaunchFlow` value to the splash, so the splash and the router can never disagree.
- **Deep links and quick actions** (Record widget, Control Center, Quick Settings tile, notification "Report ready"):
  - On a cold start through a deep link, use the **`home` landing**, but the destination is the deep-link screen.
  - For the Record screen, which is full-screen camera: skip the pupil flight and run only the background bloom, plus a 250 ms fade into the camera. Recording must never wait for the full animation.

### Edge cases to cover

| Case | Expected |
|---|---|
| Fresh install | Version 1 or 2 (by theme) |
| Onboarding done, normal open | Version 3 or 4 |
| Killed mid-onboarding | First launch again (resume at the language step or the saved step) |
| App language changed in Settings | No change to the flow |
| Appearance setting Light/Dark/System | The splash follows the app setting if set, otherwise the system |
| Arabic / Darija (RTL) | Home flow: the header lockup lands at **top-right**. The mark itself still faces right (logo guideline). Stacked lockup: unchanged (centred) |
| Reduce Motion on | Shapes appear already in place and stay still. A 250 ms cross-fade from the splash frame to the destination. No drift |
| Cold start via deep link | See Routing above |
| Warm start | Nothing (no splash) |

---

## 3. Animation spec (Bloom)

### Geometry

- The **native splash** draws the mark at **180 × 180 px**, centred in the window: `app.json` imageWidth 200, and the mark fills 90% of `splash-icon.png`. The JS splash's first frame must match it exactly. Then call `SplashScreen.hide()` from the overlay's `onLayout`.
- The mark lives in a 256-unit box. Use these values:
  - Eye centre: `(119.8, 142.5)`.
  - Pupil radius: `28.8`.
  - Facet paths: `code/chameleon-mark.ts` (copy to `src/components/brand/`).
- **Morphing:**
  - Resample every facet polygon to **N = 120** points, equally spaced along its perimeter.
  - Generate each target blob with the same 120 points.
  - The morph is a point-by-point lerp.
  - Align point 0 by the angle from the facet's centroid, and match the winding direction (the sign of the shoelace area).
- **Blob shape:** a circle wobbled by sines (`a` = angle, `seed = i × 1.37 + 0.4`):

  ```
  r(a) = R · (1 + 0.09 sin(2a + seed) + 0.06 sin(3a + 1.7·seed)
                + live · (0.05 sin(2a + 0.0006 t + seed) + 0.04 sin(4a − 0.0005 t + 0.6·seed)))
  centre += live · (9 sin(0.00031 t + seed), 7 cos(0.00027 t + 1.3·seed))
  ```

  - `t` is the time in ms.
  - `live` is the facet's bloom progress (0 → 1). It also drives the endless gentle drift after the intro.

### Blob targets (fractions of screen width / height; radius as a fraction of width)

| Facet | First launch `[cx, cy, R]` | Every launch `[cx, cy, R]` |
|---|---|---|
| 0 back top | `[0.02, 0.10, 0.46]` | `[-0.04, 0.03, 0.40]` |
| 1 crown | `[0.62, -0.04, 0.34]` | `[0.60, -0.08, 0.30]` |
| 2 brow | `[1.04, 0.24, 0.38]` | `[1.06, 0.20, 0.34]` |
| 3 snout | `[1.06, 0.58, 0.30]` | `[1.10, 0.62, 0.26]` |
| 4 jaw | `[0.90, 1.00, 0.46]` | `[0.92, 1.02, 0.42]` |
| 5 back bottom | `[0.04, 0.93, 0.44]` | `[-0.06, 0.70, 0.30]` |

In RTL, keep the positions. The background is decorative and is not mirrored.

### Colours (add these as theme tokens; don't hardcode them in components)

| Token | Light | Dark |
|---|---|---|
| Logo (mark, pupil) | `#0246F1` | `#FFFFFF` |
| Background canvas | `#EDF1F5` | `#0A1228` |
| Blob tints, facets 0–5 | `#A9E4DC #C3D7FF #BCD6FF #B5D0FF #B2E8DF #B9D3FF` | `#0E4C5A #1C3473 #173C80 #163A86 #0F4F55 #1A3A88` |
| Blob final opacity | 0.85 | 0.60 |
| Blob final blur | 26 px | 30 px |
| Home multiplier on opacity | × 0.6 | × 0.6 |

Within each facet's progress `p`:

- **colour** = mix(logo → tint, easeOutCubic(p))
- **opacity** = lerp(1 → final, same curve)
- **blur** = final × curve^1.3

### Timeline (ms from the first JS frame)

| Element | Start | Duration | Easing | What happens |
|---|---|---|---|---|
| Facets bloom | 400 + order × 70, order = facets `[1, 2, 3, 4, 5, 0]` | 1450 | easeInOutCubic | Morph facet → blob at its target; colour, opacity, blur as above |
| Pupil lift | 300 | 700 | sine bump | Size × (1 + 0.15 · sin(π·p)) |
| Pupil flight | 900 | 750 | easeInOutQuint | Centre and diameter lerp to the destination lockup's pupil |
| Pupil hand-off | 1650 | — | — | Hide the flying pupil, show the lockup pupil (identical position and size) |
| Lockup facets regrow | 1500 + i × 55 | 520 | easeOutBack (overshoot 1.4) | Scale 0 → 1 around the eye centre |
| Wordmark | 1800 | 600 | easeOutQuint | Wipe from the start edge (left in LTR, right in RTL) plus a 6 px rise |
| Content | 1950 + i × 70 | 650 | easeOutQuint | Opacity 0 → 1, translateY 16 → 0, top to bottom |
| Ambient drift | after bloom | endless | — | `live = 1` in the blob formula. Pause it when the screen is not focused or the app is in the background |

The destination is interactive from **≈ 2.0 s**. Don't block touches after the pupil hand-off.

### Tech notes

- The Home and Language screens own the background after the intro, so the drift keeps going on those screens:
  1. Build the background as one `OrganicBackground` component that both screens render.
  2. The splash animates *into* that component's resting state, then unmounts.
  3. The screen's own `OrganicBackground` takes over at the same `t`. Pass the start time through context so there is no jump.
- **Blur and morphing at 60 fps:** use `@shopify/react-native-skia`, with a Path built from points in a worklet plus a `Blur` image filter. This is a new dependency, so ask the user before adding it. react-native-svg can morph through `useAnimatedProps`, but its blur filters are too slow on Android for 6 large shapes.
- **The pupil flight:** an `Animated.View` circle (transforms only), as in the current `AnimatedSplash.tsx`.
- **The lockup lands where the screen draws it:** each destination screen registers its lockup mark rect, like `useSplashTarget()` in `src/components/splash/splash-target.tsx` (measure in the window). The splash reads it at 900 ms. Fallback: the designed positions from the reference page.
- **Replace the current "Six into one" splash** (`src/components/splash/AnimatedSplash.tsx`). Keep the provider and the native-splash hand-off pattern.

---

## 4. Acceptance checklist

- [ ] Fresh install (light and dark): versions 1 and 2 match `bloom-splash.html` at 0, 1.0, 1.7 and 3.8 s.
- [ ] After completing onboarding and relaunching: versions 3 and 4 match.
- [ ] No visible jump between the native splash and the first JS frame (iOS and Android 12+, release build).
- [ ] No flash of the wrong destination (Home never appears behind the language flow, or the reverse).
- [ ] RTL: the Home header lockup lands at top-right, and the wordmark wipes from the right.
- [ ] Reduce Motion: still shapes plus a cross-fade, no drift.
- [ ] Cold start from the Record deep link opens the camera in ≤ 300 ms after the native splash.
- [ ] Warm start shows nothing.
- [ ] Ambient drift pauses off-screen (check CPU in Xcode / Android Studio profiler).
- [ ] All new strings exist in EN / FR / MSA / Darija.
- [ ] `npx tsc --noEmit` and `npx expo lint` pass.
