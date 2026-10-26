# Chameleon AI: logo guidelines

**Logo:** Prism Twist. A chameleon head whose six facets twist around its eye. It is always drawn in **one solid colour**.

- **Adaptation:** the six facets stand for the six incident types the app adapts to: accident, theft, scam/fraud, harassment, dispute and property damage.
- **360° vision:** the facets spin around the eye.
- **Capture:** the pupil is the Record button.

## 1. Files

| Use | Light background | Dark or blue background | Black only |
| --- | --- | --- | --- |
| Symbol | `symbol/chameleon-symbol-blue.svg` | `symbol/chameleon-symbol-white.svg` | `symbol/chameleon-symbol-black.svg` |
| Symbol, 16–48 px | `symbol/chameleon-symbol-small-blue.svg` | `symbol/chameleon-symbol-small-white.svg` | `symbol/chameleon-symbol-small-black.svg` |
| Horizontal lockup (app header) | `lockups/chameleon-horizontal-blue.svg` | `lockups/chameleon-horizontal-white.svg` | `lockups/chameleon-horizontal-black.svg` |
| Stacked lockup (splash, onboarding, sign-in) | `lockups/chameleon-stacked-blue.svg` | `lockups/chameleon-stacked-white.svg` | `lockups/chameleon-stacked-black.svg` |
| Name only | `lockups/chameleon-wordmark-blue.svg` | `lockups/chameleon-wordmark-white.svg` | `lockups/chameleon-wordmark-black.svg` |

Other files:
- **Native app icons and splash:** 1024 px PNGs in `app/`. Their source files are in `app-src/`.
- **Web / PWA icons:** in `web/`. Paste `head-snippet.html` into the page head.

All SVG masters are plain filled paths. They contain no live text, masks, gradients or embedded images.

## 2. Colour

There are exactly three logo colours.

| Version | HEX | Use it on |
| --- | --- | --- |
| **Electric Blue** | `#0246F1` | Canvas Cloud `#EDF1F5` and white. This is the default in light mode. |
| **White** | `#FFFFFF` | Night `#0A1228`, Electric Blue, dark photos. This is the default in dark mode. |
| **Black** | `#000000` | Single-colour print, fax, stamps and embossing, or anywhere colour isn't possible. |

Background tokens:
- **Canvas Cloud** `#EDF1F5`: the light-mode background.
- **Night** `#0A1228`: the dark-mode background.

**Contrast:**
- Electric Blue on Canvas Cloud: 5.9:1.
- White on Electric Blue: 6.7:1.
- White on Night: 18.6:1.

The full table is in `contrast.txt`.

**Rules:**
- The whole logo is one colour. The symbol, the name and "Incident Guide" always share it.
- The eye ring and the gaps between facets are real holes, so the background shows through them. Never fill them.
- Never use multicolour facets, gradients, shadows or outlines.
- In app code, follow the theme: Electric Blue in light mode, white in dark mode.

## 3. Clear space and minimum size

- **Clear space:** keep a margin of at least **x** on every side, where x is the diameter of the pupil.
- **Minimum size:**
  - Symbol: 32 px. Below that, use the `symbol-small` files, which have wider gaps and a bigger pupil and work down to 16 px.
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
- **Other languages:** French keeps the same wordmark. MSA and Darija need an Arabic-script wordmark, which hasn't been designed yet and needs review by a native Arabic type designer.

## 6. Don'ts

- Don't stretch, skew or rotate the mark. Don't flip it either: the chameleon looks forward. In RTL layouts, the logo still faces right.
- Don't recolour individual facets, and don't add a second colour.
- Don't remove facets or change their order.
- Don't fill the eye ring or the gaps between facets.
- Don't place the blue logo on mid-tone or busy backgrounds. Use the white logo on a solid dark or blue area instead.
- Don't set "Chameleon AI" in another font next to the symbol.

## 7. App integration (Expo)

- **App icon:**
  - `icon.png`: the white mark on Electric Blue.
  - `ios-icon-dark.png`: the white mark on Night.
  - `ios-icon-tinted.png`: the white mark on black. iOS applies the tint.
- **Android adaptive icon:**
  - Foreground: `android-icon-foreground.png`, the white mark inside the 66 % safe zone.
  - Background: Electric Blue `#0246F1`.
  - Monochrome: `android-icon-monochrome.png`.
- **Splash:**
  - Light: the Electric Blue mark (`splash-icon.png`) on `#EDF1F5`.
  - Dark: the white mark (`splash-icon-dark.png`) on `#0A1228`.
- **Images inside the app:** load the logo from ImageKit (`/app-assets/logo/`) with `expo-image`, for example `chameleon-horizontal-blue.svg` in light mode and `chameleon-horizontal-white.svg` in dark mode.

## 8. Open items

- **Trademark:** a professional search for "Chameleon AI" and the symbol (OMPIC in Morocco, WIPO).
- **Arabic-script wordmark:** design it and get a native review (see section 5).
