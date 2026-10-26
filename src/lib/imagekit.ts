import { PixelRatio } from "react-native";

const endpoint = process.env.EXPO_PUBLIC_IMAGEKIT_URL_ENDPOINT;

type Transform = {
  /** Display size in pt; converted to device pixels. */
  width?: number;
  height?: number;
  /** ImageKit output format. SVG app assets are rasterised with "png". */
  format?: "auto" | "png" | "webp" | "jpg";
  quality?: number;
};

/** URL of a public app asset in ImageKit (`/app-assets/…`), sized for this device. */
export function appAssetUrl(
  path: string,
  { width, height, format = "auto", quality }: Transform = {},
) {
  const px = (pt: number) => PixelRatio.getPixelSizeForLayoutSize(pt);
  const tr = [
    width ? `w-${px(width)}` : null,
    height ? `h-${px(height)}` : null,
    `f-${format}`,
    quality ? `q-${quality}` : null,
  ].filter(Boolean);
  return `${endpoint}${path}?tr=${tr.join(",")}`;
}

/** URL of a public non-image app asset (e.g. a Lottie JSON), served as uploaded. */
export function appFileUrl(path: string) {
  return `${endpoint}${path}`;
}
