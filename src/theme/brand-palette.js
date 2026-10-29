// Brand colours from design/logo/kit/GUIDELINES.md, plus the UI and Bloom
// background colours from design/splash/BLOOM-SPEC.md.
// CommonJS so tailwind.config.js can require it; typed by brand-palette.d.ts.

const light = {
  canvas: "#EDF1F5",
  // The logo is one solid colour: Electric Blue in light mode, white in dark mode.
  logo: "#0246F1",
  electric: "#0246F1",
  electricDeep: "#0235C4",
  onElectric: "#FFFFFF",
  ink: "#0B1A3A",
  muted: "#4A5878",
  // Cards float over the organic background, so they stay slightly see-through.
  surface: "rgba(255, 255, 255, 0.86)",
  // Bottom sheets: solid, they sit over a dimmed screen.
  sheet: "#FFFFFF",
  // Soft ground shadow under floating illustrations.
  shadow: "rgba(11, 26, 58, 0.16)",
  line: "#DCE4EE",
  // Unselected controls (radio rings, switches off).
  control: "#C5D0E0",
  select: "rgba(2, 70, 241, 0.07)",
  // Destructive actions (delete account).
  danger: "#D92D20",
  // Finished states ("Analysis complete", done steps) and their soft fill.
  success: "#16A34A",
  successSoft: "rgba(22, 163, 74, 0.09)",
  // Over the live camera image: identical in both themes.
  camera: "#000000",
  scrim: "rgba(0, 0, 0, 0.42)",
  branch: "#C5D0E0",
  wordmark: "#0B1A3A",
  tagline: "#0246F1",
  facets: ["#4B3DF2", "#8B4CF5", "#0896B4", "#0E7FDB", "#1E6BFF", "#0246F1"],
  bloom: {
    tints: ["#A9E4DC", "#C3D7FF", "#BCD6FF", "#B5D0FF", "#B2E8DF", "#B9D3FF"],
    // Lighter than BLOOM-SPEC.md (0.85) so the blue logo keeps its contrast.
    opacity: 0.5,
    blur: 26,
  },
};

const dark = {
  canvas: "#0A1228",
  logo: "#FFFFFF",
  electric: "#2F6BFF",
  electricDeep: "#1F4FD6",
  onElectric: "#FFFFFF",
  ink: "#EDF1F5",
  muted: "#A3B1CC",
  surface: "rgba(17, 28, 58, 0.82)",
  sheet: "#111C3A",
  shadow: "rgba(0, 4, 16, 0.5)",
  line: "#22305A",
  control: "#3A4A75",
  select: "rgba(47, 107, 255, 0.16)",
  danger: "#FF6B5E",
  success: "#4ADE80",
  successSoft: "rgba(74, 222, 128, 0.14)",
  camera: "#000000",
  scrim: "rgba(0, 0, 0, 0.42)",
  branch: "#1A2644",
  wordmark: "#FFFFFF",
  tagline: "#8FB0FF",
  facets: ["#6658FF", "#9C66FF", "#22CBDD", "#2AAEF5", "#3D8BFF", "#2F6BFF"],
  bloom: {
    tints: ["#0E4C5A", "#1C3473", "#173C80", "#163A86", "#0F4F55", "#1A3A88"],
    // Lighter than BLOOM-SPEC.md (0.6), matching the light theme's reduction.
    opacity: 0.45,
    blur: 30,
  },
};

module.exports = { light, dark };
