// iOS widget extension: home screen and Lock Screen widgets, and the
// Control Center / Lock Screen / Action button controls (iOS 18+).
// Everything opens the app through the links in src/lib/fast-access/links.ts.

const { light, dark } = require("../../src/theme/brand-palette");

/** @type {import('@bacons/apple-targets/app.plugin').ConfigFunction} */
module.exports = (config) => ({
  type: "widget",
  name: "widgets",
  displayName: "Chameleon AI",
  bundleIdentifier: ".widgets",
  // containerBackground and the Lock Screen families; controls check for 18.
  deploymentTarget: "17.0",
  frameworks: ["SwiftUI", "WidgetKit", "AppIntents"],
  // Reads what the app shares (modules/fast-access): same App Group.
  entitlements: {
    "com.apple.security.application-groups":
      config.ios.entitlements["com.apple.security.application-groups"],
  },
  // The Chameleon AI symbol as an SF Symbol (kept outside this folder, which
  // is copied into the extension): tints and scales like the
  // system ones, and controls only accept symbols.
  images: {
    chameleon: "../../design/logo/kit/symbol/chameleon.sfsymbol.svg",
  },
  colors: {
    $accent: { light: light.electric, dark: dark.electric },
    $widgetBackground: { light: light.sheet, dark: dark.sheet },
    surface: { light: light.sheet, dark: dark.sheet },
    electric: { light: light.electric, dark: dark.electric },
    onElectric: { light: light.onElectric, dark: dark.onElectric },
    tint: { light: light.select, dark: dark.select },
    danger: { light: light.danger, dark: dark.danger },
    ink: { light: light.ink, dark: dark.ink },
    muted: { light: light.muted, dark: dark.muted },
  },
});
