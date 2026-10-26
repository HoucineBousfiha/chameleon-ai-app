// Brand colours from design/logo/kit/GUIDELINES.md.
// CommonJS so tailwind.config.js can require it; typed by brand-palette.d.ts.

const light = {
  canvas: "#EDF1F5",
  // The logo is one solid colour: Electric Blue in light mode, white in dark mode.
  logo: "#0246F1",
  electric: "#0246F1",
  electricDeep: "#0235C4",
  ink: "#0B1A3A",
  branch: "#C5D0E0",
  wordmark: "#0B1A3A",
  tagline: "#0246F1",
  facets: ["#4B3DF2", "#8B4CF5", "#0896B4", "#0E7FDB", "#1E6BFF", "#0246F1"],
};

const dark = {
  canvas: "#0A1228",
  logo: "#FFFFFF",
  electric: "#2F6BFF",
  electricDeep: "#1F4FD6",
  ink: "#EDF1F5",
  branch: "#1A2644",
  wordmark: "#FFFFFF",
  tagline: "#8FB0FF",
  facets: ["#6658FF", "#9C66FF", "#22CBDD", "#2AAEF5", "#3D8BFF", "#2F6BFF"],
};

module.exports = { light, dark };
