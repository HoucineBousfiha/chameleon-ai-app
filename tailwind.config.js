const brand = require("./src/theme/brand-palette");

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        canvas: { DEFAULT: brand.light.canvas, dark: brand.dark.canvas },
        electric: { DEFAULT: brand.light.electric, dark: brand.dark.electric },
        ink: { DEFAULT: brand.light.ink, dark: brand.dark.ink },
      },
    },
  },
  plugins: [],
};
