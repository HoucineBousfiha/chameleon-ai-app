const brand = require("./src/theme/brand-palette");

// Every colour has a light DEFAULT and a `-dark` twin: pair them as
// `bg-canvas dark:bg-canvas-dark`.
const token = (name) => ({
  DEFAULT: brand.light[name],
  dark: brand.dark[name],
});

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        canvas: token("canvas"),
        logo: token("logo"),
        electric: token("electric"),
        "on-electric": token("onElectric"),
        ink: token("ink"),
        muted: token("muted"),
        surface: token("surface"),
        sheet: token("sheet"),
        line: token("line"),
        control: token("control"),
        select: token("select"),
        danger: token("danger"),
        success: token("success"),
        "success-soft": token("successSoft"),
        scrim: token("scrim"),
      },
      // Font families are picked per script by <AppText>; see src/theme/typography.ts.
    },
  },
  plugins: [],
};
