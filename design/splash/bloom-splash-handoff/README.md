# Chameleon AI · Bloom splash handoff

Everything needed to build the Bloom splash and the first-launch / every-launch logic in the Expo app.

## What's inside

| Path | What it is |
| --- | --- |
| `BLOOM-SPEC.md` | **Start here.** The full spec: launch-flow rules, edge cases, the animation (geometry, colours, timeline) and an acceptance checklist. |
| `reference/bloom-splash.html` | The visual reference. Open it in a browser: it plays all 4 versions side by side (first launch / every launch × light / dark), with slow-mo and a timeline scrubber. |
| `code/chameleon-mark.ts` | The logo's six facet shapes, eye centre and pupil radius. The app already has this at `src/components/brand/chameleon-mark.ts`. |
| `code/bloom-config.ts` | Every number: mark size, blob targets per flow, colours per theme, and the timeline. |
| `code/bloom-geometry.ts` | The facet → blob shape maths (resampling, blob outline, morphing, easing). Pure TypeScript, and the per-frame functions are Reanimated worklets. |
| `code/launch-flow.ts` | `getLaunchFlow()`, `saveLanguage()`, `completeOnboarding()` and `resetOnboarding()`. The storage is injected, so plug in a sync key-value store. |
| `assets/symbol/` | Symbol, blue (light mode) and white (dark mode). |
| `assets/lockups/` | Stacked lockup (language screen), horizontal lockup (Home header) and wordmark, each in blue and white. |
| `assets/native-splash/` | The native splash images that `app.json` uses (`splash-icon.png`, `splash-icon-dark.png`). |
| `assets/LOGO-GUIDELINES.md` | The logo rules (one solid colour, never flipped, etc.). |

## Suggested order

1. Read `BLOOM-SPEC.md` and open `reference/bloom-splash.html`.
2. Copy the starter code into the app:
   - `code/bloom-config.ts`, `code/bloom-geometry.ts` → `src/components/splash/`
   - `code/launch-flow.ts` → `src/lib/launch/`
   - `code/chameleon-mark.ts` → `src/components/brand/` (already there)
   - Then fix the relative imports.
3. Add the dependencies after checking the SDK 58 docs:
   - `npx expo install @shopify/react-native-skia expo-sqlite`
4. Wire up the launch flow in `src/app/_layout.tsx`:
   - Read `getLaunchFlow()` once at module scope.
   - Route to onboarding or Home.
   - Pass the same value to the splash.
5. Build:
   - `OrganicBackground`: the six blobs plus the endless drift. Both the language screen and Home render it.
   - `BloomSplash`: the overlay that morphs the facets into that background and flies the pupil into the lockup. It replaces the current `src/components/splash/AnimatedSplash.tsx`.
6. Run through the checklist at the end of `BLOOM-SPEC.md`, comparing against the reference page in both themes and both flows.

## Project rules to keep in mind (from AGENTS.md)

- Colours come from theme tokens, with light and dark variants. Move the values in `bloom-config.ts` into the theme.
- Every visible string goes through i18next in EN / FR / MSA / Darija, with RTL. In RTL, the Home header logo lands at the top-right, and the mark still faces right.
- Run lint and typecheck before calling a task done.
