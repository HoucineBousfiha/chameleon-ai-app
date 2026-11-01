import * as Crypto from "expo-crypto";
import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";
import Animated, {
  FadeIn,
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
  ZoomIn,
} from "react-native-reanimated";

import { type StepProps } from "@/components/onboarding/journey/intro-steps";
import {
  IconTile,
  MascotScene,
  Rise,
  StepFrame,
  useBreath,
  useSceneSize,
} from "@/components/onboarding/journey/kit";
import { usePersonalized } from "@/components/onboarding/journey/mirror-step";
import {
  FEATURE_ICONS,
  WORRY_DETAIL_ICONS,
  WORRY_ICONS,
} from "@/components/onboarding/journey/presentation";
import { AppText } from "@/components/ui/app-text";
import { PrimaryButton } from "@/components/ui/primary-button";
import { SlideToConfirm } from "@/components/ui/slide-to-confirm";
import { useLanguage } from "@/i18n";
import { haptic } from "@/lib/haptics";
import { countryName } from "@/lib/region/country-names";
import { useEmergencyInfo } from "@/lib/region/detect";
import { usePalette } from "@/theme/use-palette";

// The climax: the person tries the app's main ideas with their own hands. All
// of it is marked as practice and nothing is saved or sent, but what it shows
// is real: the fingerprint is an actual SHA-256, and changing a detail really
// changes it, the way it does for a recording.

function PracticePill() {
  const { t } = useTranslation();
  const { palette } = usePalette();
  return (
    <View className="flex-row items-center gap-1.5 self-center rounded-full bg-select px-2.5 py-1 dark:bg-select-dark">
      <SymbolView name={{ ios: "hand.tap.fill", android: "touch_app" }} size={12} tintColor={palette.electric} />
      <AppText weight="semibold" className="text-[12px] text-electric dark:text-electric-dark">
        {t("onboarding.journey.practice")}
      </AppText>
    </View>
  );
}

const HEX = "0123456789abcdef";
const ROLL_MS = 620;
const ROLL_TICK_MS = 45;
const SHOWN_HEX = 16;

const groupHex = (hex: string) => hex.slice(0, SHOWN_HEX).replace(/(.{4})(?=.)/g, "$1 ");

/** A hex string that spins through random digits, then lands on the real one. */
function RollingHash({ value }: { value: string }) {
  const [shown, setShown] = useState(value);
  useEffect(() => {
    const started = Date.now();
    const id = setInterval(() => {
      if (Date.now() - started >= ROLL_MS) {
        clearInterval(id);
        setShown(value);
        return;
      }
      setShown(
        Array.from({ length: SHOWN_HEX }, () => HEX[Math.floor(Math.random() * 16)]).join(""),
      );
    }, ROLL_TICK_MS);
    return () => clearInterval(id);
  }, [value]);
  return (
    <AppText
      weight="semibold"
      className="text-[13px] text-ink dark:text-ink-dark"
      style={{ writingDirection: "ltr", fontVariant: ["tabular-nums"] }}
    >
      {groupHex(shown)}
    </AppText>
  );
}

function SealRow({
  icon,
  label,
  children,
  order,
}: {
  icon: Parameters<typeof IconTile>[0]["icon"];
  label: string;
  children: React.ReactNode;
  order: number;
}) {
  return (
    <Animated.View
      entering={FadeInDown.delay(order * 180).duration(320)}
      className="flex-row items-center gap-2.5"
    >
      <IconTile icon={icon} size={30} />
      <AppText className="text-[13px] text-muted dark:text-muted-dark">{label}</AppText>
      <View className="flex-1 items-end">{children}</View>
    </Animated.View>
  );
}

/** Capture the scene, watch it get sealed, then try to change it. */
export function CaptureStep({ onNext }: StepProps) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const { language, locale } = useLanguage();
  const size = useSceneSize();
  const { scene } = usePersonalized();
  const { country } = useEmergencyInfo();
  const [capturedAt, setCapturedAt] = useState<Date | null>(null);
  const [edited, setEdited] = useState(false);
  const [hash, setHash] = useState("");
  const flash = useSharedValue(0);
  const flashStyle = useAnimatedStyle(() => ({ opacity: flash.get() }));
  const breath = useBreath(1500);
  const shutterPulse = useAnimatedStyle(() => ({
    opacity: 0.5 * (1 - breath.get()),
    transform: [{ scale: 1 + 0.32 * breath.get() }],
  }));

  useEffect(() => {
    if (!capturedAt) return;
    const seal = `${scene}|${capturedAt.toISOString()}|${country ?? ""}|${edited ? "edited" : "original"}`;
    let alive = true;
    void Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, seal).then((digest) => {
      if (alive) setHash(digest);
    });
    return () => {
      alive = false;
    };
  }, [capturedAt, country, edited, scene]);

  const capture = () => {
    haptic.start();
    flash.set(withSequence(withTiming(0.95, { duration: 60 }), withTiming(0, { duration: 340 })));
    setCapturedAt(new Date());
  };

  const toggleEdit = () => {
    if (edited) haptic.saved();
    else haptic.warning();
    setEdited(!edited);
  };

  const place = country ? countryName(country, language) : t("onboarding.journey.capture.thisPlace");
  const time = capturedAt
    ? new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit", second: "2-digit" }).format(capturedAt)
    : "";

  return (
    <StepFrame
      title={t(capturedAt ? "onboarding.journey.capture.sealedTitle" : "onboarding.journey.capture.title")}
      body={t(capturedAt ? "onboarding.journey.capture.sealedBody" : "onboarding.journey.capture.body")}
      footer={
        <PrimaryButton
          label={t("onboarding.next")}
          forward
          disabled={!capturedAt}
          onPress={onNext}
        />
      }
    >
      <View className="mt-3 gap-3">
        <PracticePill />
        {/* The viewfinder: dark in both themes, like the real camera. */}
        <View
          className="items-center justify-center overflow-hidden rounded-[24px]"
          // Once sealed it makes room for the seal, so the button stays in reach.
          style={{ height: capturedAt ? size * 0.62 : size * 1.05, backgroundColor: palette.camera }}
        >
          <View
            className="flex-row items-end gap-1"
            // Above the shutter while it's there.
            style={{ marginBottom: capturedAt ? 0 : 64 }}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <SymbolView name={WORRY_ICONS[scene]} size={size * 0.3} tintColor={palette.onElectric} />
            <SymbolView
              name={WORRY_DETAIL_ICONS[scene]}
              size={size * 0.14}
              tintColor={edited ? palette.danger : palette.facets[2]}
            />
          </View>
          {[
            "left-3 top-3 border-l-2 border-t-2 rounded-tl-[8px]",
            "right-3 top-3 border-r-2 border-t-2 rounded-tr-[8px]",
            "bottom-3 left-3 border-b-2 border-l-2 rounded-bl-[8px]",
            "bottom-3 right-3 border-b-2 border-r-2 rounded-br-[8px]",
          ].map((corner) => (
            <View key={corner} className={`absolute h-6 w-6 border-white/70 ${corner}`} />
          ))}
          {edited ? (
            <Animated.View entering={ZoomIn.duration(220)} className="absolute top-4 rounded-full bg-danger px-2.5 py-1 dark:bg-danger-dark">
              <AppText weight="bold" className="text-[12px] text-on-electric dark:text-on-electric-dark">
                {t("onboarding.journey.capture.editedBadge")}
              </AppText>
            </Animated.View>
          ) : null}
          <Animated.View
            pointerEvents="none"
            style={[{ position: "absolute", inset: 0, backgroundColor: palette.onElectric }, flashStyle]}
          />
          {!capturedAt ? (
            <View className="absolute bottom-3 items-center justify-center">
              <Animated.View
                className="absolute h-[62px] w-[62px] rounded-full border-2 border-white"
                style={shutterPulse}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("onboarding.journey.capture.shutter")}
                onPress={capture}
                className="h-[62px] w-[62px] items-center justify-center rounded-full border-4 border-white active:opacity-70"
              >
                <View className="h-11 w-11 rounded-full bg-white" />
              </Pressable>
            </View>
          ) : null}
        </View>

        {capturedAt ? (
          <View className="gap-2.5 rounded-[20px] border border-line bg-sheet p-3 dark:border-line-dark dark:bg-sheet-dark">
            <SealRow icon={{ ios: "clock.fill", android: "schedule" }} label={t("demo.explainer.mock.time")} order={0}>
              <AppText weight="semibold" className="text-[13px] text-ink dark:text-ink-dark">{time}</AppText>
            </SealRow>
            <SealRow icon={{ ios: "mappin", android: "location_on" }} label={t("demo.explainer.mock.place")} order={1}>
              <AppText weight="semibold" numberOfLines={1} className="text-[13px] text-ink dark:text-ink-dark">{place}</AppText>
            </SealRow>
            <SealRow icon={{ ios: "touchid", android: "fingerprint" }} label={t("demo.explainer.mock.fingerprint")} order={2}>
              {hash ? <RollingHash value={hash} /> : null}
            </SealRow>
            <Animated.View entering={FadeIn.delay(760).duration(260)}>
              <View
                accessibilityLiveRegion="polite"
                className={`flex-row items-center justify-center gap-1.5 rounded-full py-1.5 ${
                  edited ? "bg-select dark:bg-select-dark" : "bg-success-soft dark:bg-success-soft-dark"
                }`}
              >
                <SymbolView
                  name={edited ? { ios: "xmark.seal.fill", android: "gpp_bad" } : { ios: "checkmark.seal.fill", android: "verified" }}
                  size={15}
                  tintColor={edited ? palette.danger : palette.success}
                />
                <AppText
                  weight="bold"
                  className={`text-[13px] ${edited ? "text-danger dark:text-danger-dark" : "text-success dark:text-success-dark"}`}
                >
                  {t(edited ? "demo.explainer.mock.noMatch" : "demo.explainer.mock.matches")}
                </AppText>
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={toggleEdit}
                hitSlop={4}
                className="mt-2 h-10 items-center justify-center rounded-full border border-line active:opacity-70 dark:border-line-dark"
              >
                <AppText weight="semibold" className="text-[14px] text-electric dark:text-electric-dark">
                  {t(edited ? "onboarding.journey.capture.restore" : "onboarding.journey.capture.tamper")}
                </AppText>
              </Pressable>
            </Animated.View>
          </View>
        ) : null}
      </View>
    </StepFrame>
  );
}

const CIPHER = "x9#fQ2$kLm7!vT0@zR4%pW8&yN3*bH6^";

/** Slide to lock: readable rows turn into cipher text. */
export function LockStep({ onNext }: StepProps) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const size = useSceneSize();
  const [locked, setLocked] = useState(false);
  const [offset, setOffset] = useState(0);
  const rows = [
    { key: "encrypted", icon: { ios: "lock.fill", android: "lock" } },
    { key: "keyStays", icon: { ios: "key.fill", android: "key" } },
    { key: "unreadable", icon: { ios: "eye.slash.fill", android: "visibility_off" } },
  ] as const;

  useEffect(() => {
    if (!locked) return;
    const id = setInterval(() => setOffset((n) => (n + 3) % CIPHER.length), 110);
    return () => clearInterval(id);
  }, [locked]);
  const cipher = (CIPHER + CIPHER).slice(offset, offset + 26);

  return (
    <StepFrame
      scene={<MascotScene name="key" size={size * 0.86} />}
      title={t("onboarding.journey.lock.title")}
      body={t("onboarding.journey.lock.body")}
      footer={
        locked ? (
          <Animated.View entering={FadeIn.duration(240)}>
            <PrimaryButton label={t("onboarding.next")} forward onPress={onNext} />
          </Animated.View>
        ) : (
          <SlideToConfirm
            label={t("onboarding.journey.lock.slide")}
            hint={t("onboarding.guide.slideHint")}
            accessibilityHint={t("onboarding.journey.lock.slideA11y")}
            onConfirm={() => {
              haptic.saved();
              setLocked(true);
            }}
          />
        )
      }
    >
      <View className="mt-3 rounded-[20px] border border-line bg-sheet p-3 dark:border-line-dark dark:bg-sheet-dark">
        <View
          className="mb-2 h-9 justify-center rounded-[10px] bg-select px-3 dark:bg-select-dark"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <AppText
            weight="semibold"
            numberOfLines={1}
            className="text-[13px] text-electric dark:text-electric-dark"
            style={{ writingDirection: "ltr", textAlign: "center" }}
          >
            {locked ? cipher : t("onboarding.journey.lock.readable")}
          </AppText>
        </View>
        {rows.map(({ key, icon }, i) => (
          <View key={key} className="flex-row items-center gap-2.5 py-1">
            <SymbolView name={icon} size={16} tintColor={locked ? palette.success : palette.control} />
            <AppText
              weight="medium"
              className={`flex-1 text-[14px] ${locked ? "text-ink dark:text-ink-dark" : "text-muted dark:text-muted-dark"}`}
              style={{ textAlign: "left" }}
            >
              {t(`demo.explainer.mock.${key}`)}
            </AppText>
            {locked ? (
              <Animated.View entering={ZoomIn.delay(i * 160).springify().damping(12)}>
                <SymbolView name={{ ios: "checkmark.circle.fill", android: "check_circle" }} size={17} tintColor={palette.success} />
              </Animated.View>
            ) : null}
          </View>
        ))}
      </View>
    </StepFrame>
  );
}

function ReportLine({
  text,
  kind,
  order,
}: {
  text: string;
  kind: "seen" | "maybe" | "added";
  order: number;
}) {
  const { palette } = usePalette();
  return (
    <Animated.View entering={FadeInDown.delay(order * 180).duration(300)} className="mt-1.5 flex-row gap-2">
      <View
        className="mt-[7px] h-2 w-2 rounded-full"
        style={
          kind === "maybe"
            ? { borderWidth: 1.5, borderStyle: "dashed", borderColor: palette.muted }
            : { backgroundColor: kind === "added" ? palette.success : palette.electric }
        }
      />
      <AppText
        className={`flex-1 text-[14px] leading-[20px] ${kind === "maybe" ? "text-muted dark:text-muted-dark" : "text-ink dark:text-ink-dark"}`}
        style={{ textAlign: "left", fontStyle: kind === "maybe" ? "italic" : "normal" }}
      >
        {text}
      </AppText>
    </Animated.View>
  );
}

/** Facts apart from guesses, and a question whose answer updates the report. */
export function ReportStep({ onNext }: StepProps) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const size = useSceneSize();
  const { text, scene } = usePersonalized();
  const { practice } = text;
  const [answer, setAnswer] = useState<"yes" | "no" | null>(null);
  const reply = (value: "yes" | "no") => {
    haptic.saved();
    setAnswer(value);
  };
  return (
    <StepFrame
      scene={<MascotScene name="detective" size={size * 0.56} />}
      title={t("onboarding.journey.report.title")}
      body={t("onboarding.journey.report.body")}
      footer={<PrimaryButton label={t("onboarding.next")} forward onPress={onNext} />}
    >
      <View className="mt-3 rounded-[20px] border border-line bg-sheet p-4 dark:border-line-dark dark:bg-sheet-dark">
        <View className="flex-row items-center gap-2">
          <IconTile icon={WORRY_ICONS[scene]} size={30} />
          <AppText weight="bold" className="flex-1 text-[15px] text-ink dark:text-ink-dark" style={{ textAlign: "left" }}>
            {t(`onboarding.journey.worries.${scene}.label`)}
          </AppText>
          <PracticePillSmall />
        </View>
        <AppText weight="bold" className="mt-3 text-[12px] text-electric dark:text-electric-dark" style={{ textAlign: "left" }}>
          {t("demo.explainer.mock.seen")}
        </AppText>
        <ReportLine text={practice.observed[0]} kind="seen" order={1} />
        <ReportLine text={practice.observed[1]} kind="seen" order={2} />
        <AppText weight="bold" className="mt-3 text-[12px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
          {t("demo.explainer.mock.maybe")}
        </AppText>
        <ReportLine text={practice.possible} kind="maybe" order={3} />
        {answer ? (
          <>
            <ReportLine text={answer === "yes" ? practice.ifYes : practice.ifNo} kind="added" order={0} />
            <Animated.View entering={FadeIn.delay(180).duration(260)} className="mt-2.5 flex-row items-center gap-1.5">
              <SymbolView name={{ ios: "checkmark.circle.fill", android: "check_circle" }} size={15} tintColor={palette.success} />
              <AppText weight="bold" className="text-[13px] text-success dark:text-success-dark">
                {t("demo.explainer.mock.updated")}
              </AppText>
            </Animated.View>
          </>
        ) : (
          <Rise order={6}>
            <View className="mt-3 rounded-[14px] bg-select p-3 dark:bg-select-dark">
              <AppText weight="semibold" className="text-[14px] leading-[19px] text-ink dark:text-ink-dark" style={{ textAlign: "left" }}>
                {practice.question}
              </AppText>
              <View className="mt-2.5 flex-row gap-2">
                {(["yes", "no"] as const).map((value) => (
                  <Pressable
                    key={value}
                    accessibilityRole="button"
                    onPress={() => reply(value)}
                    className="h-10 flex-1 items-center justify-center rounded-full bg-electric active:opacity-80 dark:bg-electric-dark"
                  >
                    <AppText weight="bold" className="text-[14px] text-on-electric dark:text-on-electric-dark">
                      {t(`onboarding.journey.report.${value}`)}
                    </AppText>
                  </Pressable>
                ))}
              </View>
            </View>
          </Rise>
        )}
      </View>
    </StepFrame>
  );
}

function PracticePillSmall() {
  const { t } = useTranslation();
  return (
    <View className="rounded-full bg-select px-2 py-0.5 dark:bg-select-dark">
      <AppText weight="semibold" className="text-[11px] text-electric dark:text-electric-dark">
        {t("onboarding.journey.report.example")}
      </AppText>
    </View>
  );
}

/** The person's own plan, written from their answers; they tick it off. */
export function PlanStep({ onNext }: StepProps) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const size = useSceneSize();
  const { text } = usePersonalized();
  const [done, setDone] = useState<number[]>([]);
  const cheered = useRef(false);
  const toggle = useCallback(
    (i: number) => {
      setDone((now) => {
        const next = now.includes(i) ? now.filter((n) => n !== i) : [...now, i];
        if (next.length === text.plan.length && !cheered.current) {
          cheered.current = true;
          haptic.saved();
        } else haptic.tick();
        return next;
      });
    },
    [text.plan.length],
  );
  return (
    <StepFrame
      scene={<MascotScene name="checklist" size={size * 0.62} />}
      title={t("onboarding.journey.plan.title")}
      body={t("onboarding.journey.plan.body")}
      footer={<PrimaryButton label={t("onboarding.next")} forward onPress={onNext} />}
    >
      <View className="mt-3 gap-2.5">
        {text.plan.map((step, i) => {
          const on = done.includes(i);
          return (
            <Rise key={step.feature} order={2 + i}>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                onPress={() => toggle(i)}
                className={`flex-row items-center gap-3 rounded-[18px] border p-3 active:opacity-80 ${
                  on
                    ? "border-success bg-success-soft dark:border-success-dark dark:bg-success-soft-dark"
                    : "border-line bg-sheet dark:border-line-dark dark:bg-sheet-dark"
                }`}
              >
                <IconTile icon={FEATURE_ICONS[step.feature]} size={38} tone={on ? "success" : "soft"} />
                <View className="flex-1">
                  <AppText weight="bold" className="text-[15px] leading-[20px] text-ink dark:text-ink-dark" style={{ textAlign: "left" }}>
                    {step.title}
                  </AppText>
                  <AppText className="mt-0.5 text-[13px] leading-[18px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
                    {step.detail}
                  </AppText>
                </View>
                <SymbolView
                  name={on ? { ios: "checkmark.circle.fill", android: "check_circle" } : { ios: "circle", android: "radio_button_unchecked" }}
                  size={22}
                  tintColor={on ? palette.success : palette.control}
                />
              </Pressable>
            </Rise>
          );
        })}
      </View>
      <Rise order={6}>
        <AppText className="mt-3 text-center text-[13px] leading-[18px] text-muted dark:text-muted-dark">
          {t("onboarding.journey.plan.note")}
        </AppText>
      </Rise>
    </StepFrame>
  );
}
