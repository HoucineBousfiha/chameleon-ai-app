import { useColorScheme } from "nativewind";

import { dark, light, type BrandPalette } from "@/theme/brand-palette";

export type Scheme = "light" | "dark";

/**
 * The brand palette for the active scheme, for places Tailwind classes can't
 * reach (Skia canvases, SVG fills). NativeWind's scheme follows the system
 * and, later, the in-app Appearance setting.
 */
export function usePalette(): { scheme: Scheme; palette: BrandPalette } {
  const scheme: Scheme =
    useColorScheme().colorScheme === "dark" ? "dark" : "light";
  return { scheme, palette: scheme === "dark" ? dark : light };
}
