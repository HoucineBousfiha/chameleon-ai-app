import {
  LOTTIE_ASPECT,
  LottieIllustration,
  loadLottie,
  type GroundShadow,
} from "@/components/ui/lottie-illustration";
import { appFileUrl } from "@/lib/imagekit";
import { usePalette, type Scheme } from "@/theme/use-palette";

// Lottie files from design/onboarding/illustrations, hosted in ImageKit.
export type IllustrationName = "capture" | "guide";

const FILES: Record<IllustrationName, string> = {
  capture: "intro-capture",
  guide: "intro-guide",
};

// Ground shadow under each scene. Sits just below the lowest element
// (the phone's shield / the checklist card).
const SHADOWS: Record<IllustrationName, GroundShadow> = {
  capture: { cx: 280, cy: 402, rx: 96, ry: 9 },
  guide: { cx: 280, cy: 420, rx: 150, ry: 7 },
};

export const ILLUSTRATION_ASPECT = LOTTIE_ASPECT;

const urlFor = (name: IllustrationName, scheme: Scheme) =>
  appFileUrl(`/app-assets/onboarding/${FILES[name]}-${scheme}.json`);

/** Starts downloading both onboarding illustrations, so they are ready when their screens open. */
export function prefetchOnboardingIllustrations(scheme: Scheme) {
  (Object.keys(FILES) as IllustrationName[]).forEach((name) => {
    loadLottie(urlFor(name, scheme)).catch(() => undefined);
  });
}

/** The animated illustration at the top of an intro screen. */
export function OnboardingIllustration({
  name,
  width,
}: {
  name: IllustrationName;
  width: number;
}) {
  const { scheme } = usePalette();
  return (
    <LottieIllustration
      url={urlFor(name, scheme)}
      width={width}
      shadow={SHADOWS[name]}
    />
  );
}
