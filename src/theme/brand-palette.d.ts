type Six = readonly [string, string, string, string, string, string];

export type BrandPalette = {
  canvas: string;
  logo: string;
  electric: string;
  electricDeep: string;
  onElectric: string;
  ink: string;
  muted: string;
  surface: string;
  sheet: string;
  shadow: string;
  line: string;
  control: string;
  select: string;
  danger: string;
  success: string;
  successSoft: string;
  camera: string;
  scrim: string;
  branch: string;
  wordmark: string;
  tagline: string;
  facets: Six;
  /** The organic background: one tint per logo facet, plus its resting opacity and blur. */
  bloom: { tints: Six; opacity: number; blur: number };
};

export declare const light: BrandPalette;
export declare const dark: BrandPalette;
