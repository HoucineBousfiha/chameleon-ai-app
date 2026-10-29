import {
  MARK_EYE,
  MARK_FACETS,
  MARK_PUPIL_RADIUS,
  MARK_VIEWBOX,
} from "@/components/brand/chameleon-mark";
import {
  WORDMARK_NAME,
  WORDMARK_TAGLINE,
  WORDMARK_VIEWBOX,
} from "@/components/brand/chameleon-wordmark";

// The Chameleon AI logo as plain SVG markup, from the same geometry the app
// draws (design/logo/kit), for documents rendered outside React Native
// (the PDF report). One solid colour, like the logo everywhere else.

/** The symbol: facets plus the pupil, `size` px square. */
export function markSvg(color: string, size: number): string {
  const facets = MARK_FACETS.map(
    (d) => `<path d="${d}" fill="${color}"/>`,
  ).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${MARK_VIEWBOX} ${MARK_VIEWBOX}">${facets}<circle cx="${MARK_EYE.x}" cy="${MARK_EYE.y}" r="${MARK_PUPIL_RADIUS}" fill="${color}"/></svg>`;
}

/** The "Chameleon AI / Incident Guide" wordmark, `width` px wide. */
export function wordmarkSvg(color: string, width: number): string {
  const height = (width * WORDMARK_VIEWBOX.height) / WORDMARK_VIEWBOX.width;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height.toFixed(1)}" viewBox="0 0 ${WORDMARK_VIEWBOX.width} ${WORDMARK_VIEWBOX.height}"><path d="${WORDMARK_NAME}" fill="${color}"/><path d="${WORDMARK_TAGLINE}" fill="${color}"/></svg>`;
}
