// Fonts are embedded at build time by the expo-font config plugin (app.json),
// so they are ready on the first frame. Each file is named after its PostScript
// name, which makes the same fontFamily string work on iOS and Android.

export type FontWeight =
  "regular" | "medium" | "semibold" | "bold" | "extrabold";
export type Script = "latin" | "arabic";

const FAMILIES: Record<Script, Record<FontWeight, string>> = {
  latin: {
    regular: "PlusJakartaSans-Regular",
    medium: "PlusJakartaSans-Medium",
    semibold: "PlusJakartaSans-SemiBold",
    bold: "PlusJakartaSans-Bold",
    extrabold: "PlusJakartaSans-ExtraBold",
  },
  // IBM Plex Sans Arabic stops at Bold.
  arabic: {
    regular: "IBMPlexSansArabic-Regular",
    medium: "IBMPlexSansArabic-Medium",
    semibold: "IBMPlexSansArabic-SemiBold",
    bold: "IBMPlexSansArabic-Bold",
    extrabold: "IBMPlexSansArabic-Bold",
  },
};

export function fontFamily(script: Script, weight: FontWeight) {
  return FAMILIES[script][weight];
}
