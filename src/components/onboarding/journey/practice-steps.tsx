import * as Crypto from "expo-crypto";
import { SymbolView } from "expo-symbols";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { preloadDeviceDemo } from "@/components/fast-access/device-demo";
import { BrandLockup } from "@/components/brand/brand-lockup";
import { TypeChips } from "@/components/incident/type-chips";
import { RecordButton } from "@/components/home/record-button";
import { type StepProps } from "@/components/onboarding/journey/intro-steps";
import { Spotlight, trimTop, useAnchors } from "@/components/onboarding/journey/coach";
import { usePersonalized } from "@/components/onboarding/journey/mirror-step";
import { PracticeScene, preloadScene } from "@/components/onboarding/journey/practice-scene";
import { EmergencyStrip } from "@/components/emergency/emergency-strip";
import { NextActionCard, StepProgress, StepRow } from "@/components/guidance/guidance-parts";
import { ScreenHeader } from "@/components/navigation/screen-header";
import {
  CameraChrome,
  MAX_VIDEO_SECONDS,
  RoundButton,
  type CameraNotice,
  type CameraPart,
} from "@/components/record/camera-chrome";
import { LastCaptureFrame } from "@/components/record/last-capture";
import { AnalyzingView, type StepState } from "@/components/report/analyzing-view";
import { Badge, ContentText, ReportLanguageProvider, Row, Section } from "@/components/report/report-parts";
import { OrganicBackground } from "@/components/splash/organic-background";
import { AppText } from "@/components/ui/app-text";
import { PageSection } from "@/components/ui/page-section";
import { PrimaryButton } from "@/components/ui/primary-button";
import { useLanguage } from "@/i18n";
import type { ActionStatus, GuidanceAction } from "@/lib/guidance/model";
import type { RecordMode } from "@/lib/fast-access/links";
import { haptic } from "@/lib/haptics";
import type { IncidentType } from "@/lib/incidents/model";
import { goToStep } from "@/lib/onboarding/journey";
import { countryName } from "@/lib/region/country-names";
import { useEmergencyInfo } from "@/lib/region/detect";
import { usePalette } from "@/theme/use-palette";

// The practice: one incident, from Home's button to its next steps, on the app's
// own screens and parts. Nothing is saved or sent, and it says so. The rest is
// real: the controls are the ones the person will use, and the fingerprint is an
// actual SHA-256 of what they captured.

const skipPractice = () => goToStep("access");

/** Step one: the button that starts everything. */
export function HomeStep({ onNext, onBack }: StepProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { scene } = usePersonalized();
  const { rects, anchor } = useAnchors<"record">("home");
  useEffect(() => {
    preloadScene(scene);
    preloadDeviceDemo();
  }, [scene]);
  return (
    <View className="flex-1">
      <OrganicBackground flow="home" />
      <View className="px-4" style={{ paddingTop: insets.top + 6 }}>
        <View className="flex-row items-center py-1.5" style={{ direction: "ltr" }}>
          <BrandLockup variant="horizontal" />
        </View>
      </View>
      <View className="flex-1 px-4" style={{ paddingBottom: insets.bottom + 12 }}>
        <View className="flex-1 justify-center">
          {anchor("record", <RecordButton maxHeight={310} onOpen={onNext} />)}
        </View>
        <View pointerEvents="none">
          <EmergencyStrip screen="home" />
        </View>
      </View>
      <Spotlight
        target={rects.record}
        radius={28}
        chapter="record"
        title={t("onboarding.journey.run.home.title")}
        body={t("onboarding.journey.run.home.body")}
        onBack={onBack}
        onSkip={skipPractice}
      />
    </View>
  );
}

type CaptureStage = "film" | "filming" | "switch" | "photo" | "strip" | "tools" | "finish";

const STAGE_TARGET: Record<CaptureStage, CameraPart> = {
  film: "shutter",
  filming: "shutter",
  switch: "modes",
  photo: "shutter",
  strip: "strip",
  tools: "tools",
  finish: "finish",
};
const SAVED_NOTICE_MS = 1800;

/** The camera: the record screen's own controls, used for real, step by step. */
export function CaptureStep({ onNext, onBack }: StepProps) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const insets = useSafeAreaInsets();
  const { scene } = usePersonalized();
  const [stage, setStage] = useState<CaptureStage>("film");
  const [mode, setMode] = useState<RecordMode>("video");
  const [elapsedMs, setElapsedMs] = useState(0);
  const [light, setLight] = useState(false);
  const [tipsOpen, setTipsOpen] = useState(false);
  const [saved, setSaved] = useState(0);
  const [notice, setNotice] = useState<CameraNotice>(null);
  const { rects, anchor } = useAnchors<CameraPart>(stage);
  const flash = useSharedValue(0);
  const flashStyle = useAnimatedStyle(() => ({ opacity: flash.get() }));
  const recording = stage === "filming";

  useEffect(() => {
    if (!recording) return;
    const startedAt = Date.now();
    const id = setInterval(() => setElapsedMs(Date.now() - startedAt), 250);
    return () => clearInterval(id);
  }, [recording]);

  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(null), SAVED_NOTICE_MS);
    return () => clearTimeout(id);
  }, [notice]);

  const keep = () => {
    haptic.saved();
    setSaved((n) => n + 1);
    setNotice("saved");
  };

  const onShutter = () => {
    if (stage === "film") {
      haptic.start();
      setElapsedMs(0);
      setStage("filming");
    } else if (stage === "filming") {
      haptic.stop();
      keep();
      setStage("switch");
    } else if (stage === "photo") {
      haptic.start();
      flash.set(withSequence(withTiming(0.95, { duration: 60 }), withTiming(0, { duration: 340 })));
      keep();
      setStage("strip");
    }
  };

  const copy = stage === "photo" ? "photoTip" : stage;
  const action =
    stage === "strip"
      ? { label: t("onboarding.journey.run.gotIt"), onPress: () => setStage("tools") }
      : stage === "tools"
        ? { label: t("onboarding.journey.run.gotIt"), onPress: () => setStage("finish") }
        : undefined;

  return (
    <View className="flex-1" style={{ backgroundColor: palette.camera }}>
      <PracticeScene scene={scene} />
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { backgroundColor: palette.onElectric }, flashStyle]}
      />
      <CameraChrome
        mode={mode}
        recording={recording}
        elapsedMs={elapsedMs}
        ending={recording && MAX_VIDEO_SECONDS - elapsedMs / 1000 <= 10}
        hasMicrophone
        light={light}
        saving={false}
        notice={notice}
        shutterDisabled={false}
        tipsOpen={tipsOpen}
        flipDisabled={recording}
        leading={
          saved > 0 ? (
            <LastCaptureFrame count={saved} disabled={stage !== "finish"} onPress={onNext}>
              <View
                className="h-[50px] w-[50px] overflow-hidden rounded-[14px] border-2"
                style={{ borderColor: palette.onElectric }}
              >
                <PracticeScene scene={scene} size={22} />
              </View>
            </LastCaptureFrame>
          ) : (
            <View className="w-[60px] items-center">
              <RoundButton
                icon={{ ios: "photo.on.rectangle", android: "photo_library" }}
                label={t("import.button")}
                disabled={recording}
                onPress={() => undefined}
              />
            </View>
          )
        }
        onClose={onBack}
        onToggleLight={() => setLight((on) => !on)}
        onOpenTips={() => setTipsOpen(true)}
        onCloseTips={() => setTipsOpen(false)}
        onSelectMode={(next) => {
          setMode(next);
          if (stage === "switch" && next === "photo") setStage("photo");
        }}
        onShutter={onShutter}
        onFlip={() => undefined}
        // Practice never dials anyone, even from a stray tap.
        part={(name, node) => anchor(name, name === "strip" ? <View pointerEvents="none">{node}</View> : node)}
      />
      {tipsOpen ? null : (
        <Spotlight
          target={rects[STAGE_TARGET[stage]]}
          radius={stage === "film" || stage === "filming" || stage === "photo" || stage === "tools" ? 48 : 22}
          chapter="record"
          title={t(`onboarding.journey.run.${copy}.title`)}
          body={t(`onboarding.journey.run.${copy}.body`)}
          action={action}
          onBack={onBack}
        onSkip={skipPractice}
          dim={0.38}
          // Under the "Saved" notice, with the picture still in view below.
          cardAt={{ top: insets.top + 160 }}
        />
      )}
    </View>
  );
}

function MetaCell({ label, value, ltr }: { label: string; value: string; ltr?: boolean }) {
  return (
    <View className="flex-1">
      <AppText className="text-[12px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
        {label}
      </AppText>
      <AppText
        weight="semibold"
        numberOfLines={1}
        className="mt-0.5 text-[13px] text-ink dark:text-ink-dark"
        style={{ textAlign: "left", writingDirection: ltr ? "ltr" : undefined }}
      >
        {value}
      </AppText>
    </View>
  );
}

const VOICE_BARS = [6, 12, 18, 10, 22, 14, 8, 20, 26, 12, 16, 9, 20, 14, 7, 18, 11, 6];

type DetailsPart = "proof" | "voice" | "type" | "analyze";
type DetailsStage = DetailsPart;

/** Add details: what opens after the camera. */
export function DetailsStep({ onNext, onBack }: StepProps) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const { language, locale } = useLanguage();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { scene } = usePersonalized();
  const { country } = useEmergencyInfo();
  const [stage, setStage] = useState<DetailsStage>("proof");
  const [type, setType] = useState<IncidentType | null>(null);
  const [voiceAdded, setVoiceAdded] = useState(false);
  const [capturedAt] = useState(() => new Date());
  const [hash, setHash] = useState("");
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const { rects, anchor } = useAnchors<DetailsPart>(stage);
  const heroHeight = Math.max(92, height * 0.17);

  useEffect(() => {
    let alive = true;
    void Crypto.digestStringAsync(
      Crypto.CryptoDigestAlgorithm.SHA256,
      `${scene}|${capturedAt.toISOString()}|${country ?? ""}`,
    ).then((digest) => {
      if (alive) setHash(digest);
    });
    return () => {
      alive = false;
    };
  }, [capturedAt, country, scene]);

  useEffect(() => {
    // On a small device, what's next may be below the fold.
    if (stage === "type") scroll.current?.scrollToEnd({ animated: false });
  }, [stage]);

  const time = new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit" }).format(capturedAt);
  const place = country ? countryName(country, language) : t("onboarding.journey.run.thisPlace");
  const copy = stage === "proof" ? "proof" : stage === "voice" ? "voice" : stage === "type" ? "pickType" : "analyze";

  return (
    <View className="flex-1 bg-canvas dark:bg-canvas-dark">
      <ScreenHeader title={t("details.title")} onBack={onBack} />
      <ScrollView
        ref={scroll}
        className="flex-1"
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        scrollEnabled={false}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 12 }}
      >
        {anchor(
          "proof",
          <View>
            <View className="overflow-hidden rounded-[20px]" style={{ height: heroHeight, backgroundColor: palette.camera }}>
              <PracticeScene scene={scene} size={heroHeight * 0.42} />
              <View className="absolute bottom-2.5 end-2.5 rounded-full bg-scrim px-2.5 py-1">
                <AppText weight="semibold" className="text-[12px] text-on-electric">
                  {t("onboarding.journey.run.savedCount", { count: 2 })}
                </AppText>
              </View>
            </View>
            <View className="mt-2.5 flex-row gap-2 rounded-[16px] border border-line bg-sheet p-3 dark:border-line-dark dark:bg-sheet-dark">
              <MetaCell label={t("demo.explainer.mock.time")} value={time} />
              <MetaCell label={t("demo.explainer.mock.place")} value={place} />
              <MetaCell label={t("demo.explainer.mock.fingerprint")} value={hash.slice(0, 8)} ltr />
            </View>
          </View>,
        )}

        <PageSection title={t("details.context.title")} tag={t("details.context.optional")}>
          <View className="mt-2">
            {anchor(
              "voice",
              <Pressable
                accessibilityRole="button"
                disabled={stage !== "voice"}
                onPress={() => {
                  haptic.saved();
                  setVoiceAdded(true);
                  setStage("type");
                }}
                className="flex-row items-center gap-3 rounded-[16px] border border-line bg-sheet p-3 active:opacity-80 dark:border-line-dark dark:bg-sheet-dark"
              >
                <View className="h-11 w-11 items-center justify-center rounded-full bg-select dark:bg-select-dark">
                  <SymbolView
                    name={voiceAdded ? { ios: "play.fill", android: "play_arrow" } : { ios: "mic.fill", android: "mic" }}
                    size={20}
                    tintColor={palette.electric}
                  />
                </View>
                {voiceAdded ? (
                  <View
                    className="flex-1 flex-row items-center gap-[3px]"
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                  >
                    {VOICE_BARS.map((bar, i) => (
                      <View key={i} className="w-[3px] rounded-full bg-electric dark:bg-electric-dark" style={{ height: bar }} />
                    ))}
                  </View>
                ) : (
                  <View className="flex-1">
                    <AppText weight="semibold" className="text-[15px] text-ink dark:text-ink-dark" style={{ textAlign: "left" }}>
                      {t("details.voice.record")}
                    </AppText>
                    <AppText className="mt-0.5 text-[13px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
                      {t("details.voice.hint")}
                    </AppText>
                  </View>
                )}
              </Pressable>,
            )}
          </View>
        </PageSection>

        <PageSection title={t("details.type.title")}>
          <View className="mt-2">
            {anchor(
              "type",
              <TypeChips
                value={type}
                onChange={(value) => {
                  if (stage !== "type" || !value) return;
                  haptic.tick();
                  setType(value);
                  setStage("analyze");
                }}
              />,
            )}
          </View>
        </PageSection>
      </ScrollView>

      <View className="px-4 pt-2" style={{ paddingBottom: insets.bottom + 10 }}>
        {anchor(
          "analyze",
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("analysis.analyze")}
            disabled={stage !== "analyze"}
            onPress={onNext}
            className="h-[54px] flex-row items-center justify-center gap-2 rounded-full bg-electric active:opacity-80 dark:bg-electric-dark"
          >
            <SymbolView name={{ ios: "sparkles", android: "auto_awesome" }} size={18} tintColor={palette.onElectric} />
            <AppText weight="semibold" className="text-[17px] text-on-electric dark:text-on-electric-dark">
              {t("analysis.analyze")}
            </AppText>
          </Pressable>,
        )}
      </View>

      <Spotlight
        target={rects[stage]}
        radius={stage === "analyze" ? 34 : 22}
        chapter="record"
        title={t(`onboarding.journey.run.${copy}.title`)}
        body={t(`onboarding.journey.run.${copy}.body`)}
        action={stage === "proof" ? { label: t("onboarding.journey.run.gotIt"), onPress: () => setStage("voice") } : undefined}
        onBack={onBack}
        onSkip={skipPractice}
      />
    </View>
  );
}

const ANALYSIS_KEYS = ["upload", "verify", "analyze"] as const;
const ANALYSIS_BEAT_MS = 1100;

/** The analysing screen, sped up: it moves on by itself. */
export function AnalyzingStep({ onNext, onBack }: StepProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [at, setAt] = useState(0);

  useEffect(() => {
    if (at >= ANALYSIS_KEYS.length) {
      onNext();
      return;
    }
    const id = setTimeout(() => setAt((n) => n + 1), ANALYSIS_BEAT_MS);
    return () => clearTimeout(id);
  }, [at, onNext]);

  const state = (i: number): StepState => (i < at ? "done" : i === at ? "active" : "pending");
  return (
    <View className="flex-1 bg-canvas dark:bg-canvas-dark">
      <ScreenHeader title={t("report.title")} onBack={onBack} />
      <ScrollView
        className="flex-1"
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 16 }}
      >
        <AnalyzingView
          title={t("report.analyzing.title")}
          subtitle={t("onboarding.journey.run.analyzingSubtitle")}
          note={t("report.analyzing.leave")}
          steps={ANALYSIS_KEYS.map((key, i) => ({
            key,
            label: t(`report.analyzing.steps.${key}`),
            state: state(i),
          }))}
        />
      </ScrollView>
    </View>
  );
}

type ReportPart = "facts" | "guess" | "question" | "next";

/** The report: what it saw, kept apart from what it thinks, and what it asks. */
export function ReportStep({ onNext, onBack }: StepProps) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const insets = useSafeAreaInsets();
  const { text } = usePersonalized();
  const { practice } = text;
  const [stage, setStage] = useState<ReportPart>("facts");
  const [answer, setAnswer] = useState<"yes" | "no" | null>(null);
  const { rects, anchor } = useAnchors<ReportPart>(`${stage}|${answer}`);
  const copy = stage === "next" ? "toPlan" : stage;

  return (
    <ReportLanguageProvider value={language}>
      <View className="flex-1 bg-canvas dark:bg-canvas-dark">
        <ScreenHeader title={t("report.title")} onBack={onBack} />
        <ScrollView
          className="flex-1"
          scrollEnabled={false}
          showsVerticalScrollIndicator={false}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 12 }}
        >
          {anchor(
            "facts",
            <Section title={t("report.keyMoments")}>
              {practice.observed.map((line, i) => (
                <Row key={line} first={i === 0}>
                  <Badge label={t("report.basis.observed")} tone="observed" />
                  <ContentText className="text-[15px] leading-[22px] text-ink dark:text-ink-dark">{line}</ContentText>
                </Row>
              ))}
            </Section>,
          )}
          {anchor(
            "guess",
            <Section title={t("report.interpretations.title")}>
              <Row first>
                <Badge label={t("report.basis.interpretation")} tone="interpretation" />
                <ContentText className="text-[15px] leading-[22px] text-muted dark:text-muted-dark">
                  {practice.possible}
                </ContentText>
              </Row>
            </Section>,
          )}
          {anchor(
            "question",
            <Section title={t("report.questions.title")}>
              <AppText weight="semibold" className="mt-2 text-[15px] leading-[21px] text-ink dark:text-ink-dark" style={{ textAlign: "left" }}>
                {practice.question}
              </AppText>
              {answer ? (
                <Row first>
                  <Badge label={t("demo.explainer.mock.updated")} tone="observed" />
                  <ContentText className="text-[15px] leading-[22px] text-ink dark:text-ink-dark">
                    {answer === "yes" ? practice.ifYes : practice.ifNo}
                  </ContentText>
                </Row>
              ) : (
                <View className="mt-2.5 flex-row gap-2">
                  {(["yes", "no"] as const).map((value) => (
                    <Pressable
                      key={value}
                      accessibilityRole="button"
                      disabled={stage !== "question"}
                      onPress={() => {
                        haptic.saved();
                        setAnswer(value);
                        setStage("next");
                      }}
                      className="h-11 flex-1 items-center justify-center rounded-full border border-electric bg-sheet active:opacity-70 dark:border-electric-dark dark:bg-sheet-dark"
                    >
                      <AppText weight="bold" className="text-[15px] text-electric dark:text-electric-dark">
                        {t(`onboarding.journey.run.${value}`)}
                      </AppText>
                    </Pressable>
                  ))}
                </View>
              )}
            </Section>,
          )}
        </ScrollView>
        <View className="px-4 pt-2" style={{ paddingBottom: insets.bottom + 10 }}>
          {anchor(
            "next",
            <PrimaryButton label={t("guidance.title")} forward disabled={stage !== "next"} onPress={onNext} />,
          )}
        </View>
        <Spotlight
          target={stage === "next" ? rects.next : trimTop(rects[stage], 28)}
          radius={stage === "next" ? 32 : 20}
          chapter="understand"
          title={t(`onboarding.journey.run.${copy}.title`)}
          body={t(`onboarding.journey.run.${copy}.body`)}
          action={
            stage === "facts"
              ? { label: t("onboarding.journey.run.gotIt"), onPress: () => setStage("guess") }
              : stage === "guess"
                ? { label: t("onboarding.journey.run.gotIt"), onPress: () => setStage("question") }
                : undefined
          }
          onBack={onBack}
        onSkip={skipPractice}
        />
      </View>
    </ReportLanguageProvider>
  );
}

type PlanPart = "next" | "finish";

/** Next steps: the person's own plan, on the guidance screen's parts. */
export function PlanStep({ onNext, onBack }: StepProps) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const insets = useSafeAreaInsets();
  const { text } = usePersonalized();
  const [done, setDone] = useState(0);
  const actions: GuidanceAction[] = text.plan.map((step) => ({
    type: "record_details",
    priority: "normal",
    title: step.title,
    what: step.detail,
    why: "",
    steps: [],
    needs: [],
    placeCategories: [],
    claimIds: [],
    dependsOn: [],
    alternativeTo: null,
    questionIds: [],
    limitations: [],
  }));
  const allDone = done >= actions.length;
  const { rects, anchor } = useAnchors<PlanPart>(done);
  const current = actions[done];
  const copy = allDone ? "planDone" : done === 0 ? "action" : "actionAgain";
  const status = (i: number): ActionStatus => (i < done ? "completed" : "not_started");

  return (
    <ReportLanguageProvider value={language}>
      <View className="flex-1 bg-canvas dark:bg-canvas-dark">
        <ScreenHeader title={t("guidance.title")} onBack={onBack} />
        <ScrollView
          className="flex-1"
          scrollEnabled={false}
          showsVerticalScrollIndicator={false}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 12 }}
        >
          <StepProgress done={done} total={actions.length} />
          {current
            ? anchor(
                "next",
                <NextActionCard
                  action={current}
                  status="not_started"
                  onPress={() => {
                    haptic.saved();
                    setDone((n) => n + 1);
                  }}
                />,
              )
            : null}
          <View className="mt-4 overflow-hidden rounded-[16px] border border-line bg-sheet dark:border-line-dark dark:bg-sheet-dark">
            {actions.map((action, i) => (
              <View key={action.title} pointerEvents="none">
                <StepRow
                  index={i + 1}
                  action={action}
                  status={status(i)}
                  isNext={i === done}
                  last={i === actions.length - 1}
                  onPress={() => undefined}
                />
              </View>
            ))}
          </View>
        </ScrollView>
        <View className="px-4 pt-2" style={{ paddingBottom: insets.bottom + 10 }}>
          {anchor(
            "finish",
            <PrimaryButton
              label={t("onboarding.journey.run.finishPractice")}
              forward
              disabled={!allDone}
              onPress={onNext}
            />,
          )}
        </View>
        <Spotlight
          target={allDone ? rects.finish : rects.next}
          radius={allDone ? 32 : 26}
          chapter="act"
          // The list of steps stays readable above it.
          cardAt={{ bottom: insets.bottom + 84 }}
          title={t(`onboarding.journey.run.${copy}.title`)}
          body={t(`onboarding.journey.run.${copy}.body`)}
          onBack={onBack}
        onSkip={skipPractice}
        />
      </View>
    </ReportLanguageProvider>
  );
}
