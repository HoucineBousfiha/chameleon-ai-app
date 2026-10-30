import { SymbolView, type SymbolViewProps } from "expo-symbols";
import type { ComponentType, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { View, useWindowDimensions } from "react-native";
import Animated, { useAnimatedStyle } from "react-native-reanimated";

import { BrandLockup } from "@/components/brand/brand-lockup";
import {
  Appear,
  Finger,
  Target,
  useBeat,
  useBeatCount,
  useProgress,
  useStory,
} from "@/components/demo/story/engine";
import { EmergencyStrip } from "@/components/emergency/emergency-strip";
import { RecordButton } from "@/components/home/record-button";
import { TypeChips } from "@/components/incident/type-chips";
import { Waveform } from "@/components/incident/waveform";
import {
  AnalyzingView,
  type StepState,
} from "@/components/report/analyzing-view";
import { AppText } from "@/components/ui/app-text";
import { CheckIcon, ChevronBackIcon } from "@/components/ui/icons";
import { PrimaryButton } from "@/components/ui/primary-button";
import { Pulse } from "@/components/ui/skeleton";
import { useLanguage } from "@/i18n";
import { usePalette } from "@/theme/use-palette";

// The demo story, scene by scene: Sara's car is hit at a junction, and the
// app takes her from recording to a statement sent to her insurer. Each
// scene is a mock of the real screen (real components where they are purely
// visual: the record eye, type chips, waveform, analysing view, emergency
// strip), driven by the scene clock. Times are in ms from the scene start.

export type SceneKey =
  | "problem"
  | "home"
  | "camera"
  | "details"
  | "analyze"
  | "report"
  | "plan"
  | "share"
  | "solved";

export type Scene = {
  key: SceneKey;
  duration: number;
  /** Shown in the device frame; the opening scene is a street, not a screen. */
  device: boolean;
  Component: ComponentType;
};

const NOOP = () => undefined;
const TOP = 64; // below the camera cut-out
const BOTTOM = 34;

// Shared mock pieces ---------------------------------------------------------

function MockHeader({ title }: { title: string }) {
  const { palette } = usePalette();
  const { rtl } = useLanguage();
  return (
    <View
      style={{ paddingTop: TOP }}
      className="flex-row items-center px-3 pb-3"
    >
      <View className="h-11 w-11 items-center justify-center">
        <ChevronBackIcon color={palette.ink} rtl={rtl} size={22} />
      </View>
      <AppText
        weight="extrabold"
        numberOfLines={1}
        className="ms-1 flex-1 text-[26px] text-ink dark:text-ink-dark"
        style={{ textAlign: "left" }}
      >
        {title}
      </AppText>
    </View>
  );
}

function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <View
      className={`rounded-[20px] border border-line bg-surface p-4 dark:border-line-dark dark:bg-surface-dark ${className}`}
    >
      {children}
    </View>
  );
}

function Label({ children }: { children: ReactNode }) {
  return (
    <AppText
      weight="semibold"
      className="mb-2 text-[15px] text-ink dark:text-ink-dark"
      style={{ textAlign: "left" }}
    >
      {children}
    </AppText>
  );
}

function Body({ children, muted }: { children: ReactNode; muted?: boolean }) {
  return (
    <AppText
      className={`text-[15px] leading-[21px] ${
        muted
          ? "text-muted dark:text-muted-dark"
          : "text-ink dark:text-ink-dark"
      }`}
      style={{ textAlign: "left" }}
    >
      {children}
    </AppText>
  );
}

function Icon({
  name,
  size = 20,
  color,
}: {
  name: SymbolViewProps["name"];
  size?: number;
  color?: string;
}) {
  const { palette } = usePalette();
  return (
    <SymbolView name={name} size={size} tintColor={color ?? palette.electric} />
  );
}

/** The app's toast pill, at the bottom of the mock screen. */
function MockToast({ at, label }: { at: number; label: string }) {
  const { palette } = usePalette();
  return (
    <Appear
      at={at}
      className="absolute inset-x-0 items-center"
      style={{ bottom: BOTTOM + 20 }}
    >
      <View className="flex-row items-center gap-2.5 rounded-full bg-ink px-4 py-3 dark:bg-ink-dark">
        <SymbolView
          name={{ ios: "checkmark.circle.fill", android: "check_circle" }}
          size={18}
          tintColor={palette.canvas}
        />
        <AppText
          weight="semibold"
          className="text-[15px] text-canvas dark:text-canvas-dark"
        >
          {label}
        </AppText>
      </View>
    </Appear>
  );
}

/** A still from Sara's video: the dented rear of her car, on the dark camera background. */
function CarStill({ size = 120 }: { size?: number }) {
  const { palette } = usePalette();
  return (
    <View
      className="flex-1 items-center justify-center"
      style={{ backgroundColor: palette.camera }}
    >
      <View
        className="absolute inset-x-0 bottom-0"
        style={{ height: "38%", backgroundColor: palette.scrim }}
      />
      <SymbolView
        name={{ ios: "car.rear.fill", android: "directions_car" }}
        size={size}
        tintColor={palette.onElectric}
      />
    </View>
  );
}

// 1. The problem ---------------------------------------------------------------

/** Top-down car: body, windscreen and wheels. */
function Car({ color, glass }: { color: string; glass: string }) {
  return (
    <View style={{ width: 132, height: 64 }}>
      {[8, 92].map((x) =>
        [-4, 56].map((y) => (
          <View
            key={`${x}-${y}`}
            style={{
              position: "absolute",
              left: x,
              top: y,
              width: 30,
              height: 12,
              borderRadius: 4,
              backgroundColor: glass,
            }}
          />
        )),
      )}
      <View style={{ flex: 1, borderRadius: 20, backgroundColor: color }} />
      <View
        style={{
          position: "absolute",
          left: 78,
          top: 10,
          width: 24,
          height: 44,
          borderRadius: 8,
          backgroundColor: glass,
          opacity: 0.85,
        }}
      />
    </View>
  );
}

function ProblemScene() {
  const { palette } = usePalette();
  const hit = useProgress(900, 1900);
  const shake = useProgress(1900, 2300);
  const burst = useProgress(1900, 2600);

  const other = useAnimatedStyle(() => ({
    transform: [{ translateX: -150 + 116 * hit.get() }],
  }));
  const sara = useAnimatedStyle(() => ({
    transform: [
      {
        translateX: Math.sin(shake.get() * Math.PI * 4) * 6 * (1 - shake.get()),
      },
    ],
  }));
  const ring = useAnimatedStyle(() => ({
    opacity: burst.get() > 0 && burst.get() < 1 ? 1 - burst.get() : 0,
    transform: [{ scale: 0.4 + burst.get() * 1.4 }],
  }));

  return (
    <View className="flex-1 items-center justify-center">
      {/* The road, with a dashed centre line. */}
      <View
        className="absolute inset-x-0 bg-control dark:bg-control-dark"
        style={{ height: 210, top: "50%", marginTop: -105 }}
      >
        <View
          className="absolute inset-x-0 flex-row justify-around"
          style={{ top: 103 }}
        >
          {Array.from({ length: 7 }, (_, i) => (
            <View
              key={i}
              className="h-1 w-8 rounded-full bg-surface dark:bg-surface-dark"
            />
          ))}
        </View>
      </View>
      <View
        className="flex-row items-center"
        style={{ direction: "ltr", marginTop: 50 }}
      >
        <Animated.View style={other}>
          <Car color={palette.muted} glass={palette.line} />
        </Animated.View>
        <View style={{ width: 14 }} />
        <Animated.View style={sara}>
          <Car color={palette.electric} glass={palette.select} />
        </Animated.View>
        <Animated.View
          style={[
            {
              position: "absolute",
              left: 120,
              width: 70,
              height: 70,
              borderRadius: 35,
              borderWidth: 4,
              borderColor: palette.ink,
            },
            ring,
          ]}
        />
      </View>
    </View>
  );
}

// 2. Home ----------------------------------------------------------------------

function HomeScene() {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const { height } = useWindowDimensions();
  // The eye's centre sits above the title and subtitle under it.
  const eyeOffset = -28;

  return (
    <View
      className="flex-1 px-4"
      style={{ paddingTop: TOP - 10, paddingBottom: BOTTOM }}
    >
      <View
        className="flex-row items-center justify-between py-1.5"
        style={{ direction: "ltr" }}
      >
        <BrandLockup variant="horizontal" />
        <View className="h-10 w-10 items-center justify-center rounded-full bg-electric dark:bg-electric-dark">
          <Icon
            name={{ ios: "person.fill", android: "person" }}
            size={20}
            color={palette.onElectric}
          />
        </View>
      </View>
      <View className="flex-1 justify-center">
        <Target id="record" offset={{ x: 0, y: eyeOffset }}>
          <RecordButton maxHeight={height * 0.42} />
        </Target>
        <AppText className="mt-4 text-center text-[14px] text-muted dark:text-muted-dark">
          {t("home.privacy")}
        </AppText>
      </View>
      <EmergencyStrip screen="home" />
      <Finger moves={[{ at: 2400, to: "record", tap: true }]} hideAt={3200} />
    </View>
  );
}

// 3. Camera --------------------------------------------------------------------

function CameraScene() {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const { locale } = useLanguage();
  const { t: clock } = useStory();
  const recordingStart = useBeat(1400);
  const recordingEnd = useBeat(5200);
  const recording = recordingStart && !recordingEnd;
  // Seven seconds of video, shown a little faster than real time.
  const seconds = useBeatCount([1950, 2400, 2850, 3300, 3750, 4200, 4650]);
  const photoMode = useBeat(6200);
  const saved = useBeatCount([5200, 7000]);
  const flash = useAnimatedStyle(() => {
    const since = clock.get() - 7000;
    return { opacity: since > 0 && since < 260 ? 1 - since / 260 : 0 };
  });
  const two = (n: number) =>
    new Intl.NumberFormat(locale, { minimumIntegerDigits: 2 }).format(n);

  return (
    <View className="flex-1" style={{ backgroundColor: palette.camera }}>
      <CarStill size={190} />

      <View className="absolute inset-x-0 items-center" style={{ top: TOP }}>
        <View
          className="flex-row items-center gap-2 rounded-full px-3.5 py-1.5"
          style={{ backgroundColor: palette.scrim, direction: "ltr" }}
        >
          {recording ? (
            <View className="h-2.5 w-2.5 rounded-full bg-electric dark:bg-electric-dark" />
          ) : null}
          <AppText
            weight="semibold"
            className="text-[15px] text-on-electric dark:text-on-electric-dark"
          >
            {`${two(0)}:${two(recording || saved > 0 ? seconds : 0)} / ${two(1)}:${two(0)}`}
          </AppText>
        </View>
      </View>

      <View
        className="absolute inset-x-0 items-center"
        style={{ bottom: BOTTOM + 8 }}
      >
        <View className="mb-5 flex-row gap-5" style={{ direction: "ltr" }}>
          {(["modeVideo", "modePhoto"] as const).map((mode) => {
            const active = mode === "modePhoto" ? photoMode : !photoMode;
            const label = (
              <AppText
                weight="semibold"
                className="rounded-full px-3 py-1 text-[15px] text-on-electric dark:text-on-electric-dark"
                style={
                  active ? { backgroundColor: palette.scrim } : { opacity: 0.6 }
                }
              >
                {t(`record.${mode}`)}
              </AppText>
            );
            return mode === "modePhoto" ? (
              <Target key={mode} id="photo">
                {label}
              </Target>
            ) : (
              <View key={mode}>{label}</View>
            );
          })}
        </View>
        <View className="w-full flex-row items-center justify-between px-10">
          {/* Last capture and count, like the real camera. */}
          <View className="h-14 w-14 overflow-hidden rounded-xl border-2 border-on-electric dark:border-on-electric-dark">
            {saved > 0 ? (
              <>
                <CarStill size={30} />
                <View className="absolute end-1 top-1 h-5 min-w-5 items-center justify-center rounded-full bg-electric px-1 dark:bg-electric-dark">
                  <AppText
                    weight="bold"
                    className="text-[11px] text-on-electric dark:text-on-electric-dark"
                  >
                    {new Intl.NumberFormat(locale).format(saved)}
                  </AppText>
                </View>
              </>
            ) : null}
          </View>
          <Target id="shutter">
            <View className="h-[78px] w-[78px] items-center justify-center rounded-full border-4 border-on-electric dark:border-on-electric-dark">
              <View
                className={`bg-electric dark:bg-electric-dark ${recording ? "h-8 w-8 rounded-lg" : "h-[62px] w-[62px] rounded-full"}`}
                style={
                  photoMode
                    ? { backgroundColor: palette.onElectric }
                    : undefined
                }
              />
            </View>
          </Target>
          <View className="h-14 w-14" />
        </View>
      </View>

      <Animated.View
        className="absolute inset-0"
        style={[{ backgroundColor: palette.onElectric }, flash]}
      />
      <MockToast at={5300} label={t("demo.story.mock.saved")} />
      <Finger
        moves={[
          { at: 1400, to: "shutter", tap: true },
          { at: 5200, to: "shutter", tap: true },
          { at: 6200, to: "photo", tap: true },
          { at: 7000, to: "shutter", tap: true },
        ]}
        hideAt={7500}
      />
    </View>
  );
}

// 4. Add details ---------------------------------------------------------------

// A voice-note shape, louder in the middle: the waveform fills as she speaks.
const VOICE = Array.from(
  { length: 48 },
  (_, i) =>
    0.25 + 0.65 * Math.abs(Math.sin(i * 0.7)) * Math.sin((i / 47) * Math.PI),
);

function DetailsScene() {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const { locale } = useLanguage();
  const recordingStart = useBeat(1800);
  const recordingEnd = useBeat(4400);
  const recording = recordingStart && !recordingEnd;
  const voiceDone = useBeat(4400);
  const filled = useBeatCount([2100, 2400, 2700, 3000, 3300, 3600, 3900, 4200]);
  const accident = useBeat(5600);
  const { height } = useWindowDimensions();
  const two = (n: number) =>
    new Intl.NumberFormat(locale, { minimumIntegerDigits: 2 }).format(n);

  return (
    <View className="flex-1">
      <MockHeader title={t("details.title")} />
      <View className="flex-1 gap-4 overflow-hidden px-4">
        <View
          className="flex-row gap-2"
          style={{ height: Math.min(170, height * 0.19) }}
        >
          <View className="flex-[3] overflow-hidden rounded-[18px]">
            <CarStill size={110} />
            <View
              className="absolute bottom-2 end-2 rounded-full px-2 py-0.5"
              style={{ backgroundColor: palette.scrim }}
            >
              <AppText
                weight="semibold"
                className="text-[12px] text-on-electric dark:text-on-electric-dark"
              >
                {`${two(0)}:${two(7)}`}
              </AppText>
            </View>
            <View className="absolute inset-0 items-center justify-center">
              <Icon
                name={{ ios: "play.circle.fill", android: "play_circle" }}
                size={44}
                color={palette.onElectric}
              />
            </View>
          </View>
          <View className="flex-1 overflow-hidden rounded-[18px]">
            <CarStill size={44} />
          </View>
        </View>

        <View>
          <Label>{t("details.context.title")}</Label>
          <Card className="flex-row items-center gap-3 py-3">
            <Target id="mic">
              <View
                className={`h-11 w-11 items-center justify-center rounded-full ${recording ? "bg-electric dark:bg-electric-dark" : "bg-select dark:bg-select-dark"}`}
              >
                <Icon
                  name={
                    recording
                      ? { ios: "stop.fill", android: "stop" }
                      : { ios: "mic.fill", android: "mic" }
                  }
                  color={recording ? palette.onElectric : palette.electric}
                />
              </View>
            </Target>
            <View className="flex-1">
              {recording || voiceDone ? (
                <Waveform
                  levels={VOICE.slice(
                    0,
                    voiceDone ? VOICE.length : (filled + 1) * 6,
                  )}
                  height={30}
                />
              ) : (
                <Body muted>{t("details.voice.record")}</Body>
              )}
            </View>
            {recording || voiceDone ? (
              <AppText className="text-[14px] text-muted dark:text-muted-dark">
                {`${two(0)}:${two(voiceDone ? 9 : filled + 1)}`}
              </AppText>
            ) : null}
          </Card>
        </View>

        <View>
          <Label>{t("details.type.title")}</Label>
          {/* The first chip is "Accident": the finger taps near the reading start. */}
          <Target id="accident" point={{ x: 46, y: 20 }}>
            <TypeChips value={accident ? "accident" : null} onChange={NOOP} />
          </Target>
        </View>

        <Card className="flex-row items-center gap-3 py-3">
          <Icon name={{ ios: "mappin.and.ellipse", android: "location_on" }} />
          <View className="flex-1">
            <AppText
              className="text-[13px] text-muted dark:text-muted-dark"
              style={{ textAlign: "left" }}
            >
              {`${t("details.location.title")} ${t("details.location.automatic")}`}
            </AppText>
            <Body>{t("demo.story.mock.place")}</Body>
          </View>
        </Card>
      </View>

      <View className="px-4" style={{ paddingBottom: BOTTOM, paddingTop: 12 }}>
        <Target id="analyze">
          <PrimaryButton label={t("analysis.analyze")} onPress={NOOP} />
        </Target>
      </View>
      <Finger
        moves={[
          { at: 1800, to: "mic", tap: true },
          { at: 4400, to: "mic", tap: true },
          { at: 5600, to: "accident", tap: true },
          { at: 7400, to: "analyze", tap: true },
        ]}
        hideAt={7900}
      />
    </View>
  );
}

// 5. AI analysis ---------------------------------------------------------------

function AnalyzeScene() {
  const { t } = useTranslation();
  const { locale } = useLanguage();
  const uploaded = useBeatCount([
    300, 600, 900, 1200, 1500, 1800, 2100, 2400, 2700, 3000,
  ]);
  const stage = useBeatCount([3000, 4400]);
  const state = (i: number): StepState =>
    i < stage ? "done" : i === stage ? "active" : "pending";
  const percent = new Intl.NumberFormat(locale, {
    style: "percent",
    maximumFractionDigits: 0,
  }).format(uploaded / 10);

  return (
    <View className="flex-1" style={{ paddingTop: TOP + 10 }}>
      <AnalyzingView
        steps={[
          {
            key: "upload",
            label: t("report.analyzing.steps.upload"),
            state: state(0),
            detail: t("report.analyzing.uploadDetail", {
              done: Math.min(3, 1 + Math.floor(uploaded / 4)),
              total: 3,
              percent,
            }),
          },
          {
            key: "verify",
            label: t("report.analyzing.steps.verify"),
            state: state(1),
          },
          {
            key: "analyze",
            label: t("report.analyzing.steps.analyze"),
            state: state(2),
          },
        ]}
      />
    </View>
  );
}

// 6. The report ----------------------------------------------------------------

function Moment({
  at,
  time,
  label,
  voice,
}: {
  at: number;
  time: string;
  label: string;
  voice?: boolean;
}) {
  return (
    <Appear
      at={at}
      className="flex-row gap-3 border-t border-line py-3 dark:border-line-dark"
    >
      <View className="mt-1.5 h-2.5 w-2.5 rounded-full bg-electric dark:bg-electric-dark" />
      <View className="flex-1 gap-1">
        <View className="self-start rounded-full bg-select px-2.5 py-0.5 dark:bg-select-dark">
          <AppText
            weight="semibold"
            className="text-[12px] text-electric dark:text-electric-dark"
          >
            {time}
          </AppText>
        </View>
        <Body>{label}</Body>
      </View>
      <View className="h-14 w-20 overflow-hidden rounded-xl">
        {voice ? (
          <View className="flex-1 items-center justify-center bg-select dark:bg-select-dark">
            <Icon name={{ ios: "waveform", android: "graphic_eq" }} size={26} />
          </View>
        ) : (
          <CarStill size={30} />
        )}
      </View>
    </Appear>
  );
}

function ReportScene() {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const { locale } = useLanguage();
  const { height } = useWindowDimensions();
  // Short screens show two key moments, so nothing hides behind the button.
  const roomy = height >= 800;
  const time = (s: number) =>
    `${new Intl.NumberFormat(locale, { minimumIntegerDigits: 2 }).format(0)}:${new Intl.NumberFormat(locale, { minimumIntegerDigits: 2 }).format(s)}`;

  return (
    <View className="flex-1">
      <MockHeader title={t("report.title")} />
      <View className="flex-1 gap-3 overflow-hidden px-4">
        <Appear at={200}>
          <View className="flex-row items-center gap-2.5 rounded-[16px] border border-success bg-success-soft px-4 py-3 dark:border-success-dark dark:bg-success-soft-dark">
            <View className="h-6 w-6 items-center justify-center rounded-full bg-success dark:bg-success-dark">
              <CheckIcon size={13} color={palette.onElectric} />
            </View>
            <AppText
              weight="semibold"
              className="text-[16px] text-success dark:text-success-dark"
            >
              {t("report.complete")}
            </AppText>
          </View>
        </Appear>
        <Appear at={700}>
          <AppText
            weight="bold"
            className="text-[20px] text-ink dark:text-ink-dark"
            style={{ textAlign: "left" }}
          >
            {t("report.summary")}
          </AppText>
          <View className="mt-1.5">
            <Body>{t("demo.story.mock.summary")}</Body>
          </View>
          <AppText
            className="mt-1.5 text-[12px] text-muted dark:text-muted-dark"
            style={{ textAlign: "left" }}
          >
            {t("report.notLegal")}
          </AppText>
        </Appear>
        <Appear at={1500}>
          <AppText
            weight="bold"
            className="mt-1 text-[20px] text-ink dark:text-ink-dark"
            style={{ textAlign: "left" }}
          >
            {t("report.keyMoments")}
          </AppText>
        </Appear>
        <View>
          <Moment
            at={1900}
            time={time(3)}
            label={t("demo.story.mock.moment1")}
          />
          <Moment
            at={2500}
            time={time(6)}
            label={t("demo.story.mock.moment2")}
          />
          {roomy ? (
            <Moment
              at={3100}
              time={t("demo.story.mock.voiceNote")}
              label={t("demo.story.mock.moment3")}
              voice
            />
          ) : null}
        </View>
      </View>
      <Appear
        at={4000}
        className="px-4"
        style={{ paddingBottom: BOTTOM, paddingTop: 8 }}
      >
        <Card>
          <AppText
            weight="bold"
            className="text-[17px] text-ink dark:text-ink-dark"
            style={{ textAlign: "left" }}
          >
            {t("guidance.entry.title")}
          </AppText>
          <Target id="next" className="mt-3">
            <PrimaryButton label={t("guidance.entry.button")} onPress={NOOP} />
          </Target>
        </Card>
      </Appear>
      <Finger moves={[{ at: 5800, to: "next", tap: true }]} hideAt={6400} />
    </View>
  );
}

// 7. The plan ------------------------------------------------------------------

const PLAN_ITEMS = ["plan1", "plan2", "plan3", "plan4"] as const;

function PlanScene() {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const { locale } = useLanguage();
  const checked = useBeatCount([1900, 3000]);
  const writingStart = useBeat(4900);
  const writingEnd = useBeat(6400);
  const writing = writingStart && !writingEnd;
  const ready = useBeat(6400);

  return (
    <View className="flex-1">
      <MockHeader title={t("guidance.title")} />
      <View className="flex-1 gap-3 px-4">
        <Card className="gap-0 py-1">
          {PLAN_ITEMS.map((key, i) => (
            <Appear
              key={key}
              at={200 + i * 250}
              className={`flex-row items-center gap-3 py-3 ${i > 0 ? "border-t border-line dark:border-line-dark" : ""}`}
            >
              <Target id={`step-${i}`}>
                {i < checked ? (
                  <View className="h-8 w-8 items-center justify-center rounded-full bg-success dark:bg-success-dark">
                    <CheckIcon size={15} color={palette.onElectric} />
                  </View>
                ) : (
                  <View className="h-8 w-8 items-center justify-center rounded-full border-2 border-control dark:border-control-dark">
                    <AppText
                      weight="bold"
                      className="text-[14px] text-muted dark:text-muted-dark"
                    >
                      {new Intl.NumberFormat(locale).format(i + 1)}
                    </AppText>
                  </View>
                )}
              </Target>
              <View className="flex-1">
                <Body muted={i < checked}>{t(`demo.story.mock.${key}`)}</Body>
              </View>
            </Appear>
          ))}
        </Card>

        <Appear at={1400}>
          <Label>{t("demo.story.mock.documents")}</Label>
          <Card className="flex-row items-center gap-3">
            <View className="h-11 w-11 items-center justify-center rounded-xl bg-select dark:bg-select-dark">
              <Icon name={{ ios: "doc.text.fill", android: "description" }} />
            </View>
            <View className="flex-1">
              <AppText
                weight="semibold"
                className="text-[16px] text-ink dark:text-ink-dark"
                style={{ textAlign: "left" }}
              >
                {t("guidance.documents.names.statement")}
              </AppText>
              <AppText
                className="text-[13px] text-muted dark:text-muted-dark"
                style={{ textAlign: "left" }}
              >
                {writing
                  ? t("guidance.documents.generating")
                  : t("guidance.documents.hints.statement")}
              </AppText>
            </View>
            <Target id="statement">
              <View
                accessibilityState={{ busy: writing }}
                className="rounded-full bg-electric px-4 py-2 dark:bg-electric-dark"
              >
                <Pulse active={writing}>
                  <AppText
                    weight="semibold"
                    className="text-[14px] text-on-electric dark:text-on-electric-dark"
                  >
                    {ready
                      ? t("guidance.documents.open")
                      : t("guidance.documents.prepare")}
                  </AppText>
                </Pulse>
              </View>
            </Target>
          </Card>
        </Appear>
      </View>
      <Finger
        moves={[
          { at: 1900, to: "step-0", tap: true },
          { at: 3000, to: "step-1", tap: true },
          { at: 4900, to: "statement", tap: true },
          { at: 7200, to: "statement", tap: true },
        ]}
        hideAt={7700}
      />
    </View>
  );
}

// 8. Share the statement -------------------------------------------------------

const SHARE_OPTIONS = [
  { key: "mail", icon: { ios: "envelope.fill", android: "mail" } },
  { key: "messages", icon: { ios: "message.fill", android: "sms" } },
  { key: "files", icon: { ios: "folder.fill", android: "folder" } },
] as const;

function ShareScene() {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const sheet = useProgress(3200, 3600);
  const away = useProgress(5300, 5600);
  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - sheet.get() + away.get()) * 320 }],
  }));
  const dim = useAnimatedStyle(() => ({
    opacity: (sheet.get() - away.get()) * 0.5,
  }));

  return (
    <View className="flex-1">
      <MockHeader title={t("guidance.documents.names.statement")} />
      <View className="flex-1 px-4">
        <Card className="gap-3">
          {(["para1", "para2", "para3"] as const).map((key, i) => (
            <Appear key={key} at={200 + i * 500}>
              <Body>{t(`demo.story.mock.${key}`)}</Body>
            </Appear>
          ))}
          <Appear at={1800}>
            <AppText
              className="text-[12px] text-muted dark:text-muted-dark"
              style={{ textAlign: "left" }}
            >
              {t("guidance.documents.pdfTitle")}
            </AppText>
          </Appear>
        </Card>
      </View>
      <View className="px-4" style={{ paddingBottom: BOTTOM, paddingTop: 12 }}>
        <Target id="export">
          <PrimaryButton
            label={t("guidance.documents.export")}
            onPress={NOOP}
          />
        </Target>
      </View>

      <Animated.View
        className="absolute inset-0"
        style={[{ backgroundColor: palette.camera }, dim]}
      />
      <Animated.View
        className="absolute inset-x-0 bottom-0 rounded-t-[28px] bg-sheet px-6 pt-3 dark:bg-sheet-dark"
        style={[{ paddingBottom: BOTTOM + 12 }, sheetStyle]}
      >
        <View className="mb-4 h-1.5 w-10 self-center rounded-full bg-control dark:bg-control-dark" />
        <View className="mb-4 flex-row items-center gap-3">
          <View className="h-12 w-10 items-center justify-center rounded-md bg-select dark:bg-select-dark">
            <AppText
              weight="bold"
              className="text-[11px] text-electric dark:text-electric-dark"
            >
              {t("demo.story.mock.pdf")}
            </AppText>
          </View>
          <AppText
            weight="semibold"
            className="flex-1 text-[15px] text-ink dark:text-ink-dark"
            style={{ textAlign: "left" }}
          >
            {t("guidance.documents.names.statement")}
          </AppText>
        </View>
        <View className="flex-row justify-around">
          {SHARE_OPTIONS.map((option) => (
            <Target
              key={option.key}
              id={option.key}
              className="items-center gap-2"
            >
              <View className="h-14 w-14 items-center justify-center rounded-2xl bg-select dark:bg-select-dark">
                <Icon name={option.icon} size={26} />
              </View>
              <AppText className="text-[13px] text-ink dark:text-ink-dark">
                {t(`demo.story.mock.${option.key}`)}
              </AppText>
            </Target>
          ))}
        </View>
      </Animated.View>

      <MockToast at={5800} label={t("demo.story.mock.sent")} />
      <Finger
        moves={[
          { at: 2900, to: "export", tap: true },
          { at: 4800, to: "mail", tap: true },
        ]}
        hideAt={5300}
      />
    </View>
  );
}

// 9. Solved --------------------------------------------------------------------

const GAINS = [
  { key: "gain1", icon: { ios: "touchid", android: "fingerprint" } },
  {
    key: "gain2",
    icon: { ios: "list.bullet.clipboard.fill", android: "checklist" },
  },
  {
    key: "gain3",
    icon: { ios: "doc.richtext.fill", android: "picture_as_pdf" },
  },
] as const;

function SolvedScene() {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const pop = useProgress(150, 650);
  const badge = useAnimatedStyle(() => ({
    opacity: pop.get(),
    transform: [{ scale: 0.6 + 0.4 * pop.get() }],
  }));

  return (
    <View
      className="flex-1 px-5"
      style={{ paddingTop: TOP + 24, paddingBottom: BOTTOM }}
    >
      <Animated.View style={badge} className="items-center">
        <View className="h-24 w-24 items-center justify-center rounded-full bg-success-soft dark:bg-success-soft-dark">
          <View className="h-16 w-16 items-center justify-center rounded-full bg-success dark:bg-success-dark">
            <CheckIcon size={30} color={palette.onElectric} />
          </View>
        </View>
      </Animated.View>
      <Appear at={600}>
        <AppText
          weight="extrabold"
          className="mt-5 text-center text-[26px] text-ink dark:text-ink-dark"
        >
          {t("demo.story.mock.solved")}
        </AppText>
      </Appear>
      <View className="mt-6 gap-3">
        {GAINS.map((gain, i) => (
          <Appear key={gain.key} at={1000 + i * 450}>
            <Card className="flex-row items-center gap-3 py-3.5">
              <View className="h-10 w-10 items-center justify-center rounded-xl bg-select dark:bg-select-dark">
                <Icon name={gain.icon} />
              </View>
              <View className="flex-1">
                <Body>{t(`demo.story.mock.${gain.key}`)}</Body>
              </View>
            </Card>
          </Appear>
        ))}
      </View>
      <View className="flex-1" />
      <Appear at={2600}>
        <EmergencyStrip screen="home" />
      </Appear>
    </View>
  );
}

export const SCENES: readonly Scene[] = [
  { key: "problem", duration: 4600, device: false, Component: ProblemScene },
  { key: "home", duration: 4000, device: true, Component: HomeScene },
  { key: "camera", duration: 8000, device: true, Component: CameraScene },
  { key: "details", duration: 8400, device: true, Component: DetailsScene },
  { key: "analyze", duration: 6800, device: true, Component: AnalyzeScene },
  { key: "report", duration: 6800, device: true, Component: ReportScene },
  { key: "plan", duration: 8000, device: true, Component: PlanScene },
  { key: "share", duration: 8000, device: true, Component: ShareScene },
  { key: "solved", duration: 6000, device: true, Component: SolvedScene },
];
