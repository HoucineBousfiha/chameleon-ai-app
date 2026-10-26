# Chameleon AI: logo guidelines

**Logo:** Prism Twist. A chameleon head whose six facets twist around its eye.

- **Adaptation:** the six facets stand for the six incident types (accident, theft, scam/fraud, harassment, dispute, property damage). Their colours shift like chameleon skin.
- **360° vision:** the facets spin around the eye.
- **Capture:** the pupil is the Record button.

## 1. Files

| Use | File |
| --- | --- |
| App header, light mode | `lockups/chameleon-horizontal-light.svg` |
| App header, dark mode | `lockups/chameleon-horizontal-dark.svg` |
| Splash, onboarding, sign-in | `lockups/chameleon-stacked-light.svg` / `-dark.svg` |
| Symbol only | `symbol/chameleon-symbol-light.svg` / `-dark.svg` |
| 16–48 px (favicon, tab bar, notifications) | `symbol/chameleon-symbol-small.svg` |
| One colour | `*-mono-0246f1.svg` (Electric Blue), `*-black.svg`, `*-white.svg` |
| Name only | `lockups/chameleon-wordmark-light.svg` / `-dark.svg` |
| Native app icons and splash | `app/` (1024 px PNG). Source files are in `app-src/` |
| Web / PWA icons | `web/`. Paste `head-snippet.html` into the page head |

All SVG masters are plain filled paths. They contain no live text, masks, gradients or embedded images.

## 2. Colour

**System colours (given):**

| Token | HEX | Role |
| --- | --- | --- |
| Canvas Cloud | `#EDF1F5` | Main background, light mode |
| Electric Blue | `#0246F1` | Primary colour, one-colour logo, the largest facet |

**Logo colours:**

| Token | Light mode | Dark mode | Where it appears |
| --- | --- | --- | --- |
| Ink | `#0B1A3A` | — | Wordmark and pupil, light mode |
| Night | — | `#0A1228` | Dark-mode background |
| Facet 1 · Indigo | `#4B3DF2` | `#6658FF` | Back, top |
| Facet 2 · Violet | `#8B4CF5` | `#9C66FF` | Top |
| Facet 3 · Teal | `#0896B4` | `#22CBDD` | Top front |
| Facet 4 · Sky | `#0E7FDB` | `#2AAEF5` | Snout |
| Facet 5 · Azure | `#1E6BFF` | `#3D8BFF` | Jaw |
| Facet 6 · Electric | `#0246F1` | `#2F6BFF` | Back, bottom |
| Pupil | Ink `#0B1A3A` | Cloud `#EDF1F5` | The Record button |
| Tagline | Electric `#0246F1` | `#8FB0FF` | "Incident Guide" |

**Contrast:** Ink on Canvas Cloud is 15.1:1, and Electric Blue on Canvas Cloud is 5.9:1. Every light-mode facet scores at least 3:1 on Canvas Cloud, and every dark-mode facet at least 3.9:1 on Night. Full table: `contrast.txt`.

**Rules:**
- Use the full-colour logo on Canvas Cloud, white or Night.
- On Electric Blue, or on any saturated colour or photo, use the **white** one-colour version. The blue facets disappear on blue.
- Never recolour the facets one by one, and never add gradients, shadows or outlines.
- The app may use the six facet colours to colour-code the six incident types. Only the logo combines all six at once.

## 3. Clear space and minimum size

- **Clear space:** keep a margin of at least **x** on every side, where x is the diameter of the pupil.
- **Minimum size:**
  - Full symbol: 32 px.
  - Below 32 px: use `chameleon-symbol-small.svg`, which has wider gaps and a bigger pupil. It works down to 16 px.
  - Horizontal lockup: 120 px wide.
  - Stacked lockup: 80 px wide.
  - Print: the symbol at least 8 mm, the horizontal lockup at least 30 mm.

## 4. Lockups

- **Horizontal:** the symbol is the full logo height. The gap to the wordmark is about 1/6 of the symbol's height, and the wordmark is centred vertically on the symbol.
- **Stacked:** the symbol sits on top, with the name and tagline centred below.
- Don't rebuild a lockup by hand. Use the files.

## 5. Typography

- **Wordmark:** Plus Jakarta Sans ExtraBold, "Chameleon AI", with tracking at −18.
- **Tagline:** Plus Jakarta Sans SemiBold, "Incident Guide", with tracking at +10. Both lines are converted to outlines in the files.
- **Licence:** SIL Open Font License 1.1 (`fonts/OFL.txt`), which permits use in a logo.
- **Other languages:** French keeps the same wordmark. MSA and Darija need an Arabic-script wordmark, which hasn't been designed yet and needs review by a native Arabic type designer. Until then, show the symbol next to app text set in the app's Arabic UI font.

## 6. Don'ts

- Don't stretch, skew or rotate the mark. Don't flip it either: the chameleon looks forward, toward the content. In RTL layouts, the logo still faces right.
- Don't change the facet colours or the facet order, and don't remove facets.
- Don't fill the eye ring. The gap around the pupil must always show the background.
- Don't place the full-colour logo on Electric Blue, busy photos, or mid-tone backgrounds.
- Don't put the symbol inside another shape. App icons use the files in `app/`.
- Don't set "Chameleon AI" in another font next to the symbol.

## 7. App integration (Expo)

- **App icon:**
  - `icon.png`: 1024 px, the white mark on an Electric Blue tile.
  - `ios-icon-dark.png`: an Electric Blue mark (`#3D7BFF`) on Night.
  - `ios-icon-tinted.png`: the white mark on black.
- **Android adaptive icon:**
  - Foreground: `android-icon-foreground.png`, with the mark inside the 66 % safe zone.
  - Background colour: Electric Blue `#0246F1`.
  - Monochrome: `android-icon-monochrome.png`.
- **Splash:** `splash-icon.png` on `#EDF1F5`. Dark mode uses `splash-icon-dark.png` on `#0A1228`.
- **Images inside the app:** load the logo from ImageKit (`/app-assets/`) with `expo-image`.

## 8. Open items

- **Trademark:** a professional search for "Chameleon AI" and the symbol (OMPIC in Morocco, WIPO).
- **Arabic-script wordmark:** design it and get a native review (see section 5).
