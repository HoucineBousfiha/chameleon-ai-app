import type { ComponentType } from "react";
import { useTranslation } from "react-i18next";
import { Platform, View } from "react-native";
import { useDerivedValue } from "react-native-reanimated";

import { useClock } from "@/components/demo/explainer/clock";
import {
  Badge,
  Bar,
  Chip,
  Icon,
  Ink,
  Mark,
  MiniDevice,
  Move,
  Panel,
  Ripple,
  Signal,
  Still,
  Wire,
  popKeys,
  type Key,
} from "@/components/demo/explainer/kit";
import { AppText } from "@/components/ui/app-text";
import { useLanguage } from "@/i18n";
import { entryTitle } from "@/lib/emergency-presentation";
import { useEmergencyInfo } from "@/lib/region/detect";
import { usePalette } from "@/theme/use-palette";

// "How it works", told as eight short chapters. Each one shows what happens
// behind the screen, on a 360 × 420 stage (see kit.tsx): the device stays on
// stage and the ideas come out of it. Flows run up and down (device below,
// cloud above), so nothing depends on reading direction. Times in ms.
//
// Every claim matches how the app works (PLAN.md, phases 5c, 6, 8, 9, 9b, 13).

export type ChapterKey =
  | "evidence"
  | "lock"
  | "analysis"
  | "report"
  | "plan"
  | "act"
  | "access"
  | "outro";

export type Chapter = {
  key: ChapterKey;
  duration: number;
  Component: ComponentType;
};

const icons = {
  video: { ios: "video.fill", android: "videocam" },
  photo: { ios: "camera.fill", android: "photo_camera" },
  voice: { ios: "waveform", android: "graphic_eq" },
  clock: { ios: "clock.fill", android: "schedule" },
  place: { ios: "mappin", android: "location_on" },
  print: { ios: "touchid", android: "fingerprint" },
  lock: { ios: "lock.fill", android: "lock" },
  key: { ios: "key.fill", android: "key" },
  cloud: { ios: "cloud.fill", android: "cloud" },
  hidden: { ios: "eye.slash.fill", android: "visibility_off" },
  seen: { ios: "eye.fill", android: "visibility" },
  idea: { ios: "lightbulb.fill", android: "lightbulb" },
  check: { ios: "checkmark", android: "check" },
  cross: { ios: "xmark", android: "close" },
  pencil: { ios: "pencil", android: "edit" },
  trash: { ios: "trash.fill", android: "delete" },
  ask: { ios: "bubble.left.fill", android: "chat_bubble" },
  refresh: { ios: "arrow.triangle.2.circlepath", android: "sync" },
  shield: { ios: "heart.text.square.fill", android: "health_and_safety" },
  official: { ios: "building.columns.fill", android: "account_balance" },
  search: { ios: "magnifyingglass", android: "search" },
  doc: { ios: "doc.text.fill", android: "description" },
  share: { ios: "square.and.arrow.up", android: "share" },
  police: { ios: "building.2.fill", android: "local_police" },
  car: { ios: "car.fill", android: "directions_car" },
  bolt: { ios: "bolt.fill", android: "bolt" },
  phone: { ios: "phone.fill", android: "call" },
  controls: { ios: "switch.2", android: "tune" },
  widget: { ios: "square.grid.2x2.fill", android: "widgets" },
  sparkle: { ios: "sparkles", android: "auto_awesome" },
} as const;

const NUM = (locale: string, n: number, digits = 1) =>
  new Intl.NumberFormat(locale, { minimumIntegerDigits: digits }).format(n);

// 1. Every recording becomes evidence ------------------------------------------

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
        }}
      />
    </View>
  );
}

const CARDS = [
  { kind: "video", x: 70, y: 112, at: 3900 },
  { kind: "voice", x: 180, y: 70, at: 4150 },
  { kind: "photo", x: 290, y: 112, at: 4400 },
] as const;

function EvidenceCard({ kind }: { kind: "video" | "voice" | "photo" }) {
  const { palette } = usePalette();
  return (
    <Panel>
      {kind === "voice" ? (
        <View className="flex-1 flex-row items-center justify-center gap-[3px] bg-select dark:bg-select-dark">
          {[10, 18, 28, 20, 34, 24, 14, 22, 12].map((h, i) => (
            <View
              key={i}
              style={{
                width: 4,
                height: h,
                borderRadius: 2,
                backgroundColor: palette.electric,
              }}
            />
          ))}
        </View>
      ) : (
        <Still icon={kind === "video" ? 30 : 26} />
      )}
      <View className="absolute start-1.5 top-1.5">
        <Badge icon={icons[kind]} size={20} tone="solid" />
      </View>
    </Panel>
  );
}

function EvidenceChapter() {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const { locale } = useLanguage();

  return (
    <>
      {/* The moment: a car rolls into the back of Sara's. */}
      <Move
        w={320}
        h={96}
        keys={[
          { at: 0, x: 180, y: 84, o: 0 },
          { at: 400, o: 1 },
          { at: 3300 },
          { at: 3700, o: 0, s: 0.9 },
        ]}
      >
        <View className="flex-1 overflow-hidden rounded-[22px] bg-control dark:bg-control-dark">
          <View
            className="absolute inset-x-0 flex-row justify-around"
            style={{ top: 46 }}
          >
            {Array.from({ length: 6 }, (_, i) => (
              <View
                key={i}
                className="h-1 w-7 rounded-full bg-sheet dark:bg-sheet-dark"
              />
            ))}
          </View>
          <View style={{ direction: "ltr", flex: 1 }}>
            <Move
              w={132}
              h={64}
              keys={[
                { at: 0, x: 30, y: 48, s: 0.55 },
                { at: 400 },
                { at: 1100, x: 118, ease: "in" },
                { at: 1250, x: 112, ease: "out" },
              ]}
            >
              <Car color={palette.muted} glass={palette.line} />
            </Move>
            <Move
              w={132}
              h={64}
              keys={[
                { at: 0, x: 190, y: 48, s: 0.55 },
                { at: 1100 },
                { at: 1180, x: 197, ease: "out" },
                { at: 1500, x: 192 },
              ]}
            >
              <Car color={palette.electric} glass={palette.select} />
            </Move>
          </View>
        </View>
      </Move>
      {/* The camera frames it. */}
      <Move
        w={300}
        h={120}
        keys={[
          { at: 2000, x: 180, y: 84, s: 1.12, o: 0 },
          { at: 2400, s: 1, o: 1, ease: "out" },
          { at: 3300 },
          { at: 3700, o: 0 },
        ]}
      >
        {[
          "start-0 top-0 border-s-[3px] border-t-[3px] rounded-ss-[14px]",
          "end-0 top-0 border-e-[3px] border-t-[3px] rounded-se-[14px]",
          "start-0 bottom-0 border-s-[3px] border-b-[3px] rounded-es-[14px]",
          "end-0 bottom-0 border-e-[3px] border-b-[3px] rounded-ee-[14px]",
        ].map((c) => (
          <View
            key={c}
            className={`absolute h-7 w-7 border-electric dark:border-electric-dark ${c}`}
          />
        ))}
      </Move>

      <Move
        w={124}
        h={232}
        keys={[
          { at: 1300, x: 180, y: 540, o: 0 },
          { at: 2100, y: 300, o: 1, ease: "out" },
          // Steps back once the captures are out, to make room for them.
          { at: 4500 },
          { at: 5000, y: 336, s: 0.85 },
          { at: 7000 },
          { at: 7600, y: 540, o: 0, ease: "in" },
        ]}
      >
        <MiniDevice>
          <Still icon={44} />
          <Move
            w={60}
            h={22}
            keys={[
              { at: 2300, x: 57, y: 30, o: 0 },
              { at: 2500, o: 1 },
            ]}
          >
            <View
              className="flex-1 flex-row items-center justify-center gap-1 rounded-full"
              style={{ backgroundColor: palette.scrim }}
            >
              <View className="h-2 w-2 rounded-full bg-electric dark:bg-electric-dark" />
              <AppText
                weight="semibold"
                className="text-[10px] text-on-electric dark:text-on-electric-dark"
                style={{ direction: "ltr" }}
              >
                {`${NUM(locale, 0, 2)}:${NUM(locale, 7, 2)}`}
              </AppText>
            </View>
          </Move>
          <View className="absolute bottom-3 h-9 w-9 self-center rounded-full border-[3px] border-on-electric dark:border-on-electric-dark" />
        </MiniDevice>
      </Move>

      {/* Each capture comes out of the device and is stamped. */}
      {CARDS.map((card) => (
        <Move
          key={card.kind}
          w={92}
          h={72}
          keys={[
            { at: card.at, x: 180, y: 290, s: 0.3, o: 0 },
            { at: card.at + 120, o: 1 },
            { at: card.at + 650, x: card.x, y: card.y, s: 1, ease: "back" },
            { at: 7000 },
            { at: 7500, x: 180, y: 300, s: 0.3, o: 0, ease: "in" },
          ]}
        >
          <EvidenceCard kind={card.kind} />
        </Move>
      ))}
      {CARDS.map((card, i) =>
        (["clock", "place", "print"] as const).map((stamp, j) => (
          <Move
            key={`${card.kind}-${stamp}`}
            w={26}
            h={26}
            keys={[
              ...popKeys(
                card.x - 28 + j * 28,
                card.y + 52,
                5000 + i * 380 + j * 130,
              ),
              { at: 7000 },
              { at: 7300, o: 0, s: 0.5 },
            ]}
          >
            <Badge
              icon={icons[stamp]}
              size={26}
              tone={stamp === "print" ? "solid" : "surface"}
            />
          </Move>
        )),
      )}
      <Move w={300} h={40} keys={popKeys(180, 205, 6400, 7000)}>
        <View className="flex-row justify-center gap-2">
          <Chip icon={icons.clock} label={t("demo.explainer.mock.time")} />
          <Chip icon={icons.place} label={t("demo.explainer.mock.place")} />
          <Chip
            icon={icons.print}
            label={t("demo.explainer.mock.fingerprint")}
            tone="soft"
          />
        </View>
      </Move>

      {/* The fingerprint: the original matches, an edited copy doesn't. */}
      <Ink>
        <Ripple x={180} y={110} r={60} at={7700} color={palette.electric} />
        <Ripple x={180} y={110} r={60} at={8000} color={palette.electric} />
        <Wire
          from={[180, 160]}
          to={[95, 226]}
          bend={-20}
          at={8200}
          color={palette.success}
          width={2.5}
        />
        <Wire
          from={[180, 160]}
          to={[265, 226]}
          bend={20}
          at={9200}
          color={palette.danger}
          width={2.5}
          dashed
        />
      </Ink>
      <Move w={96} h={96} keys={popKeys(180, 110, 7600)}>
        <View className="flex-1 items-center justify-center rounded-full border-[3px] border-electric bg-sheet dark:border-electric-dark dark:bg-sheet-dark">
          <Icon name={icons.print} size={52} />
        </View>
      </Move>
      <Move w={100} h={74} keys={popKeys(95, 264, 8000)}>
        <EvidenceCard kind="video" />
      </Move>
      <Move w={100} h={74} keys={popKeys(265, 264, 8700)}>
        <EvidenceCard kind="video" />
      </Move>
      <Move
        w={34}
        h={34}
        keys={[
          { at: 8900, x: 300, y: 238, s: 0.4, o: 0 },
          { at: 9200, s: 1, o: 1, ease: "back" },
          { at: 9350, r: -15 },
          { at: 9500, r: 10 },
          { at: 9650, r: 0 },
        ]}
      >
        <Badge icon={icons.pencil} size={34} tone="surface" />
      </Move>
      <Move w={170} h={36} keys={popKeys(95, 330, 8600)}>
        <Chip
          icon={icons.check}
          label={t("demo.explainer.mock.matches")}
          tone="success"
        />
      </Move>
      <Move w={170} h={36} keys={popKeys(265, 330, 9600)}>
        <Chip
          icon={icons.cross}
          label={t("demo.explainer.mock.noMatch")}
          tone="danger"
        />
      </Move>
    </>
  );
}

// 2. Locked on your device -------------------------------------------------------

const COLS = 4;
const ROWS = 3;
const TILE = 34;

function Tile({ index }: { index: number }) {
  const { palette } = usePalette();
  const c = index % COLS;
  const r = Math.floor(index / COLS);
  const cx = 180 + (c - (COLS - 1) / 2) * TILE;
  const cy = 150 + (r - (ROWS - 1) / 2) * TILE;
  const flip = 2300 + index * 90;
  const gather: Key[] = [
    { at: 7100 + index * 40 },
    {
      at: 7900 + index * 40,
      x: 180 + (c - 1.5) * 15,
      y: 56 + (r - 1) * 13,
      s: 0.36,
      ease: "io",
    },
  ];
  const spread: Key[] = [
    { at: 900, x: cx, y: cy, o: 0 },
    { at: 1000, o: 1 },
    { at: 1500 },
    { at: 2000, x: 180 + (cx - 180) * 1.18, y: 150 + (cy - 150) * 1.18 },
  ];
  // The readable piece of the photo, then its scrambled version.
  const tint = palette.bloom.tints[(c + r * 2) % palette.bloom.tints.length];
  return (
    <>
      <Move
        w={TILE - 2}
        h={TILE - 2}
        keys={[...spread, { at: flip }, { at: flip + 300, o: 0, r: 90 }]}
      >
        <View
          className="flex-1 rounded-[7px]"
          style={{ backgroundColor: tint }}
        />
      </Move>
      <Move
        w={TILE - 2}
        h={TILE - 2}
        keys={[
          ...spread.map((k) => ({ ...k, o: 0 })),
          { at: flip, r: -90 },
          { at: flip + 300, o: 1, r: 0 },
          ...gather,
        ]}
      >
        <View className="flex-1 flex-row flex-wrap items-center justify-center gap-[3px] rounded-[7px] bg-ink p-[6px] dark:bg-ink-dark">
          {Array.from({ length: 4 }, (_, i) => (
            <View
              key={i}
              className="h-[7px] w-[7px] rounded-[2px] bg-canvas dark:bg-canvas-dark"
              style={{ opacity: ((index * 7 + i * 3) % 5) / 5 + 0.15 }}
            />
          ))}
        </View>
      </Move>
    </>
  );
}

function LockChapter() {
  const { t } = useTranslation();
  const { palette } = usePalette();
  return (
    <>
      <Move
        w={136}
        h={102}
        keys={[...popKeys(180, 150, 0), { at: 900 }, { at: 1050, o: 0 }]}
      >
        <Panel>
          <Still icon={40} />
        </Panel>
      </Move>
      {Array.from({ length: COLS * ROWS }, (_, i) => (
        <Tile key={i} index={i} />
      ))}

      <Ink>
        <Ripple x={180} y={150} r={56} at={3900} color={palette.electric} />
        <Wire
          from={[180, 176]}
          to={[180, 300]}
          at={5000}
          dur={700}
          color={palette.electric}
          dashed
          width={2.5}
          out={6600}
        />
        <Signal
          from={[180, 176]}
          to={[180, 314]}
          at={5200}
          dur={900}
          color={palette.electric}
        />
      </Ink>
      <Move
        w={60}
        h={60}
        keys={[
          ...popKeys(180, 150, 3800),
          { at: 7000 },
          { at: 7300, o: 0, s: 0.6 },
        ]}
      >
        <Badge icon={icons.lock} size={60} tone="solid" />
      </Move>
      <Move w={300} h={36} keys={popKeys(180, 228, 4300, 6900)}>
        <Chip icon={icons.lock} label={t("demo.explainer.mock.encrypted")} />
      </Move>

      <Move
        w={92}
        h={164}
        keys={[
          { at: 4400, x: 180, y: 520, o: 0 },
          { at: 5000, y: 336, o: 1, ease: "out" },
        ]}
      >
        <MiniDevice>
          <View className="flex-1 items-center justify-center">
            <Move w={40} h={40} keys={popKeys(41, 77, 6050)}>
              <Badge icon={icons.key} size={40} tone="soft" />
            </Move>
          </View>
        </MiniDevice>
      </Move>
      <Move
        w={34}
        h={34}
        keys={[
          { at: 5100, x: 180, y: 176, o: 0, s: 0.6 },
          { at: 5250, o: 1, s: 1 },
          { at: 6050, y: 330, s: 0.7, ease: "io" },
          { at: 6150, o: 0 },
        ]}
      >
        <Badge icon={icons.key} size={34} tone="solid" />
      </Move>
      <Move w={132} h={40} keys={popKeys(290, 300, 6300)}>
        <Chip
          icon={icons.key}
          label={t("demo.explainer.mock.keyStays")}
          tone="soft"
        />
      </Move>

      {/* What the server holds: scrambled tiles, unreadable to us. */}
      <Move w={180} h={92} keys={popKeys(180, 58, 6800)}>
        <View className="flex-1">
          <View className="absolute inset-x-6 bottom-0 top-8 rounded-[30px] bg-select dark:bg-select-dark" />
          <View className="absolute start-9 top-1 h-16 w-16 rounded-full bg-select dark:bg-select-dark" />
          <View className="absolute end-10 top-4 h-12 w-12 rounded-full bg-select dark:bg-select-dark" />
        </View>
      </Move>
      <Move w={300} h={36} keys={popKeys(180, 126, 8300)}>
        <Chip icon={icons.hidden} label={t("demo.explainer.mock.unreadable")} />
      </Move>
    </>
  );
}

// 3. You decide when the AI looks -------------------------------------------------

const FILES = [
  { kind: "video", x: 92 },
  { kind: "voice", x: 180 },
  { kind: "photo", x: 268 },
] as const;

function AnalysisChapter() {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const clock = useClock();
  // The pupil reads each file in turn, then looks down at what it found.
  const look = useDerivedValue(() => {
    const now = clock.get();
    if (now < 4900) return { x: 0, y: 0 };
    const seq = [
      { at: 5200, x: -1, y: -0.8 },
      { at: 5700, x: 0, y: -1 },
      { at: 6200, x: 1, y: -0.8 },
      { at: 6800, x: 0, y: 1 },
    ];
    let p = { x: 0, y: 0 };
    for (const s of seq) if (now >= s.at) p = s;
    return { x: p.x, y: p.y };
  });

  return (
    <>
      {/* The secure room where the analysis runs. */}
      <Move w={312} h={200} keys={popKeys(180, 114, 0)}>
        <View
          className="flex-1 rounded-[24px] bg-select dark:bg-select-dark"
          style={{
            borderWidth: 1.5,
            borderStyle: "dashed",
            borderColor: palette.electric,
          }}
        />
      </Move>

      {FILES.map((file, i) => (
        <View key={file.kind}>
          <Move
            w={60}
            h={60}
            keys={[
              ...popKeys(file.x, 72, 300 + i * 120),
              { at: 2300 + i * 200 },
              { at: 2550 + i * 200, o: 0 },
            ]}
          >
            <View className="flex-1 items-center justify-center rounded-[12px] bg-ink dark:bg-ink-dark">
              <Icon name={icons.lock} size={20} color={palette.canvas} />
            </View>
          </Move>
          <Move
            w={70}
            h={60}
            keys={[
              { at: 2300 + i * 200, x: file.x, y: 72, o: 0, s: 0.8 },
              { at: 2600 + i * 200, o: 1, s: 1, ease: "back" },
              { at: 9000 + i * 120 },
              { at: 9400 + i * 120, o: 0, s: 0.5 },
            ]}
          >
            <EvidenceCard kind={file.kind} />
          </Move>
          <Move
            w={24}
            h={24}
            keys={[
              ...popKeys(file.x + 30, 46, 3000 + i * 350),
              { at: 3500 + i * 350 },
              { at: 3600 + i * 350, o: 0 },
            ]}
          >
            <Badge icon={icons.print} size={24} tone="solid" />
          </Move>
          <Move
            w={24}
            h={24}
            keys={[
              ...popKeys(file.x + 30, 46, 3550 + i * 350),
              { at: 9000 },
              { at: 9300, o: 0 },
            ]}
          >
            <Badge icon={icons.check} size={24} tone="success" />
          </Move>
        </View>
      ))}

      {/* The scan line reads across the files. */}
      <Move
        w={250}
        h={4}
        keys={[
          { at: 4900, x: 180, y: 44, o: 0 },
          { at: 5100, o: 0.9 },
          { at: 5800, y: 100 },
          { at: 6400, y: 44 },
          { at: 6600, o: 0 },
        ]}
      >
        <View className="flex-1 rounded-full bg-electric dark:bg-electric-dark" />
      </Move>

      <Ink>
        <Mark x={180} y={160} size={78} at={4400} look={look} />
        <Ripple x={180} y={160} r={40} at={6800} color={palette.electric} />
        <Wire
          from={[180, 196]}
          to={[95, 262]}
          bend={-18}
          at={6900}
          color={palette.electric}
          width={2}
        />
        <Wire
          from={[180, 196]}
          to={[265, 262]}
          bend={18}
          at={7300}
          color={palette.muted}
          width={2}
          dashed
        />
        <Signal
          from={[180, 196]}
          to={[95, 296]}
          bend={-24}
          at={7000}
          dur={700}
          color={palette.electric}
        />
        <Signal
          from={[180, 196]}
          to={[95, 336]}
          bend={-30}
          at={7400}
          dur={700}
          color={palette.electric}
        />
        <Signal
          from={[180, 196]}
          to={[265, 296]}
          bend={24}
          at={7800}
          dur={700}
          color={palette.muted}
        />
        {/* The key goes up for this analysis only. */}
        <Wire
          from={[180, 336]}
          to={[180, 200]}
          at={900}
          dur={600}
          color={palette.electric}
          dashed
          width={2.5}
          out={3600}
        />
      </Ink>

      <Move
        w={84}
        h={140}
        keys={[
          { at: 0, x: 180, y: 520, o: 0 },
          { at: 500, y: 352, o: 1, ease: "out" },
          { at: 4000 },
          { at: 4500, y: 520, o: 0, ease: "in" },
        ]}
      >
        <MiniDevice>
          <View className="flex-1 justify-end p-2 pb-4">
            <View className="h-6 items-center justify-center rounded-full bg-electric dark:bg-electric-dark">
              <Icon name={icons.sparkle} size={12} color={palette.onElectric} />
            </View>
          </View>
        </MiniDevice>
      </Move>
      <Move
        w={34}
        h={34}
        keys={[
          { at: 1000, x: 180, y: 336, o: 0, s: 0.6 },
          { at: 1150, o: 1, s: 1 },
          { at: 1900, y: 176, ease: "io" },
          { at: 3600 },
          { at: 3900, o: 0, s: 0.5 },
        ]}
      >
        <Badge icon={icons.key} size={34} tone="solid" />
      </Move>
      <Move w={260} h={36} keys={popKeys(180, 236, 1500, 3800)}>
        <Chip
          icon={icons.key}
          label={t("demo.explainer.mock.oneAnalysis")}
          tone="soft"
        />
      </Move>

      {/* What it saw, apart from what it thinks. */}
      <Move w={166} h={36} keys={popKeys(95, 262, 6700)}>
        <Chip
          icon={icons.seen}
          label={t("demo.explainer.mock.seen")}
          tone="solid"
        />
      </Move>
      <Move w={166} h={36} keys={popKeys(265, 262, 7100)}>
        <Chip icon={icons.idea} label={t("demo.explainer.mock.maybe")} dashed />
      </Move>
      <Move w={166} h={40} keys={popKeys(95, 304, 7600)}>
        <Chip label={t("demo.explainer.mock.seen1")} />
      </Move>
      <Move w={166} h={40} keys={popKeys(95, 346, 8000)}>
        <Chip label={t("demo.explainer.mock.seen2")} />
      </Move>
      <Move w={166} h={40} keys={popKeys(265, 304, 8400)}>
        <Chip label={t("demo.explainer.mock.maybe1")} dashed />
      </Move>

      <Move w={300} h={36} keys={popKeys(180, 72, 9600)}>
        <Chip icon={icons.trash} label={t("demo.explainer.mock.deleted")} />
      </Move>
    </>
  );
}

// 4. A report that shows its proof ---------------------------------------------

const FRAMES = 7;
const STRIP = { x: 180, y: 54, w: 316, h: 56 };
const markerX = (second: number) =>
  STRIP.x - STRIP.w / 2 + 8 + ((STRIP.w - 16) * second) / 9;

function ReportRow({ time, label }: { time: string; label: string }) {
  return (
    <View className="h-10 flex-row items-center gap-2">
      <View className="rounded-full bg-select px-2 py-0.5 dark:bg-select-dark">
        <AppText
          weight="semibold"
          className="text-[11px] text-electric dark:text-electric-dark"
          style={{ direction: "ltr" }}
        >
          {time}
        </AppText>
      </View>
      <AppText
        numberOfLines={1}
        className="flex-1 text-[13px] text-ink dark:text-ink-dark"
        style={{ textAlign: "left" }}
      >
        {label}
      </AppText>
    </View>
  );
}

function ReportChapter() {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const { rtl, locale } = useLanguage();
  const time = (s: number) => `${NUM(locale, 0, 2)}:${NUM(locale, s, 2)}`;
  // Where each row's time label sits: the reading start of the card.
  const rowX = rtl ? 292 : 68;

  return (
    <>
      {/* The video, as a strip of frames, with a playhead. */}
      <Move w={STRIP.w} h={STRIP.h} keys={popKeys(STRIP.x, STRIP.y, 0)}>
        <View
          className="flex-1 flex-row gap-[3px] overflow-hidden rounded-[12px]"
          style={{ direction: "ltr" }}
        >
          {Array.from({ length: FRAMES }, (_, i) => (
            <View key={i} className="flex-1">
              <Still icon={i % 2 ? 16 : 20} />
            </View>
          ))}
        </View>
      </Move>
      <Move
        w={3}
        h={66}
        keys={[
          { at: 300, x: markerX(0), y: STRIP.y, o: 0 },
          { at: 400, o: 1 },
          { at: 2200, x: markerX(9), ease: "linear" },
          { at: 2400, o: 0 },
        ]}
      >
        <View className="flex-1 rounded-full bg-electric dark:bg-electric-dark" />
      </Move>

      <Move w={308} h={176} keys={popKeys(180, 214, 900)}>
        <Panel className="p-3.5">
          <AppText
            weight="bold"
            className="mb-1 text-[16px] text-ink dark:text-ink-dark"
            style={{ textAlign: "left" }}
          >
            {t("report.summary")}
          </AppText>
          <Move
            w={280}
            h={40}
            keys={[
              { at: 2200, x: 154, y: 52, o: 0 },
              { at: 2500, o: 1 },
            ]}
          >
            <ReportRow
              time={time(3)}
              label={t("demo.explainer.mock.moment1")}
            />
          </Move>
          <Move
            w={280}
            h={40}
            keys={[
              { at: 3200, x: 154, y: 92, o: 0 },
              { at: 3500, o: 1 },
            ]}
          >
            <ReportRow
              time={time(6)}
              label={t("demo.explainer.mock.moment2")}
            />
          </Move>
          <Move
            w={280}
            h={40}
            keys={[
              { at: 8100, x: 154, y: 132, o: 0 },
              { at: 8400, o: 1 },
            ]}
          >
            <View className="h-10 flex-row items-center gap-2">
              <Badge icon={icons.ask} size={22} tone="soft" />
              <AppText
                numberOfLines={1}
                className="flex-1 text-[13px] text-ink dark:text-ink-dark"
                style={{ textAlign: "left" }}
              >
                {t("demo.explainer.mock.witness")}
              </AppText>
            </View>
          </Move>
        </Panel>
      </Move>

      <Ink>
        <Wire
          from={[rowX, 178]}
          to={[markerX(3), 84]}
          bend={rtl ? -30 : 30}
          at={2400}
          dur={700}
          color={palette.electric}
          width={2}
        />
        <Wire
          from={[rowX, 218]}
          to={[markerX(6), 84]}
          bend={rtl ? -30 : 30}
          at={3400}
          dur={700}
          color={palette.electric}
          width={2}
        />
        <Ripple
          x={markerX(3)}
          y={STRIP.y}
          r={22}
          at={3100}
          color={palette.electric}
        />
        <Ripple
          x={markerX(6)}
          y={STRIP.y}
          r={22}
          at={4100}
          color={palette.electric}
        />
        <Ripple x={180} y={214} r={120} at={7700} color={palette.success} />
      </Ink>
      {[3, 6].map((s, i) => (
        <Move
          key={s}
          w={14}
          h={14}
          keys={popKeys(markerX(s), 84, 3000 + i * 1000)}
        >
          <View className="flex-1 rounded-full border-2 border-sheet bg-electric dark:border-sheet-dark dark:bg-electric-dark" />
        </Move>
      ))}

      {/* The AI asks; the answer goes into the report. */}
      <Move
        w={312}
        h={40}
        keys={[
          ...popKeys(180, 338, 5000),
          { at: 7300 },
          { at: 7700, x: 180, y: 260, s: 0.3, o: 0, ease: "in" },
        ]}
      >
        <Chip icon={icons.ask} label={t("demo.explainer.mock.question")} />
      </Move>
      <Move
        w={312}
        h={40}
        keys={[
          ...popKeys(180, 382, 6100),
          { at: 7300 },
          { at: 7700, x: 180, y: 270, s: 0.3, o: 0, ease: "in" },
        ]}
      >
        <Chip label={t("demo.explainer.mock.answer")} tone="solid" />
      </Move>
      <Move
        w={40}
        h={40}
        keys={[
          { at: 7600, x: 180, y: 214, s: 0.4, o: 0, r: 0 },
          { at: 7900, s: 1, o: 1, r: 120, ease: "out" },
          { at: 8400, r: 360, ease: "linear" },
          { at: 8700, s: 0.85, o: 0 },
        ]}
      >
        <Badge icon={icons.refresh} size={40} tone="solid" />
      </Move>
      <Move w={312} h={40} keys={popKeys(180, 350, 8500)}>
        <Chip
          icon={icons.check}
          label={t("demo.explainer.mock.updated")}
          tone="success"
        />
      </Move>
    </>
  );
}

// 5. Next steps, checked against official sources --------------------------------

const STEPS = ["step1", "step2", "step3"] as const;
const STEP_Y = [176, 214, 252];

function PlanChapter() {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const { rtl, locale } = useLanguage();
  // Status badges sit at the reading end of each row.
  const endX = rtl ? 50 : 310;

  return (
    <>
      {/* Safety first: checked on the device, without AI. */}
      <Move w={312} h={64} keys={popKeys(180, 46, 0)}>
        <Panel className="flex-row items-center gap-3 px-3">
          <Badge icon={icons.shield} size={36} tone="soft" />
          <View className="flex-1">
            <Move
              w={200}
              h={22}
              keys={[
                { at: 0, x: 100, y: 16 },
                { at: 1900 },
                { at: 2100, o: 0 },
              ]}
            >
              <AppText
                weight="semibold"
                numberOfLines={1}
                className="text-[14px] text-ink dark:text-ink-dark"
                style={{ textAlign: "left" }}
              >
                {t("demo.explainer.mock.hurt")}
              </AppText>
            </Move>
            <Move
              w={200}
              h={22}
              keys={[
                { at: 2000, x: 100, y: 16, o: 0 },
                { at: 2300, o: 1 },
              ]}
            >
              <AppText
                weight="semibold"
                numberOfLines={1}
                className="text-[14px] text-success dark:text-success-dark"
                style={{ textAlign: "left" }}
              >
                {t("demo.explainer.mock.safe")}
              </AppText>
            </Move>
            <View className="mt-7">
              <AppText
                numberOfLines={1}
                className="text-[11.5px] text-muted dark:text-muted-dark"
                style={{ textAlign: "left" }}
              >
                {t("demo.explainer.mock.onDevice")}
              </AppText>
            </View>
          </View>
        </Panel>
      </Move>

      <Move w={312} h={158} keys={popKeys(180, 210, 2400)}>
        <Panel className="px-3.5 pt-2.5">
          <AppText
            weight="bold"
            className="text-[16px] text-ink dark:text-ink-dark"
            style={{ textAlign: "left" }}
          >
            {t("guidance.title")}
          </AppText>
        </Panel>
      </Move>
      {STEPS.map((key, i) => (
        <Move
          key={key}
          w={300}
          h={34}
          keys={popKeys(174, STEP_Y[i], 2700 + i * 220)}
        >
          <View className="flex-1 flex-row items-center gap-2.5 pe-8">
            <View className="h-6 w-6 items-center justify-center rounded-full border-2 border-control dark:border-control-dark">
              <AppText
                weight="bold"
                className="text-[11px] text-muted dark:text-muted-dark"
              >
                {NUM(locale, i + 1)}
              </AppText>
            </View>
            <AppText
              numberOfLines={1}
              className="flex-1 text-[13.5px] text-ink dark:text-ink-dark"
              style={{ textAlign: "left" }}
            >
              {t(`demo.explainer.mock.${key}`)}
            </AppText>
          </View>
        </Move>
      ))}

      {/* Official pages: the exact passage is found, then the step is marked. */}
      {[
        { x: 95, at: 3800 },
        { x: 265, at: 4100 },
      ].map((doc, i) => (
        <Move key={i} w={124} h={84} keys={popKeys(doc.x, 352, doc.at)}>
          <Panel className="gap-1.5 p-2.5">
            <View className="mb-0.5 flex-row items-center gap-1.5">
              <Icon name={icons.official} size={14} />
              <AppText
                weight="semibold"
                numberOfLines={1}
                className="flex-1 text-[10.5px] text-ink dark:text-ink-dark"
                style={{ textAlign: "left" }}
              >
                {t("demo.explainer.mock.official")}
              </AppText>
            </View>
            <Bar width="92%" />
            <Bar width="70%" tone="electric" />
            <Bar width="84%" />
          </Panel>
        </Move>
      ))}
      <Move
        w={34}
        h={34}
        keys={[
          { at: 4600, x: 60, y: 352, o: 0 },
          { at: 4800, o: 1 },
          { at: 5500, x: 130, ease: "io" },
          { at: 5800, o: 0 },
        ]}
      >
        <Badge icon={icons.search} size={34} tone="surface" />
      </Move>

      <Ink>
        <Wire
          from={[95, 310]}
          to={[endX, STEP_Y[0]]}
          bend={rtl ? 40 : -40}
          at={5900}
          dur={700}
          color={palette.success}
          width={2}
        />
        <Wire
          from={[265, 310]}
          to={[endX, STEP_Y[1]]}
          bend={rtl ? 30 : -30}
          at={6600}
          dur={700}
          color={palette.success}
          width={2}
        />
        <Signal
          from={[95, 310]}
          to={[endX, STEP_Y[0]]}
          bend={rtl ? 40 : -40}
          at={6000}
          dur={700}
          color={palette.success}
        />
        <Signal
          from={[265, 310]}
          to={[endX, STEP_Y[1]]}
          bend={rtl ? 30 : -30}
          at={6700}
          dur={700}
          color={palette.success}
        />
      </Ink>
      <Move w={24} h={24} keys={popKeys(endX, STEP_Y[0], 6600)}>
        <Badge icon={icons.check} size={24} tone="success" />
      </Move>
      <Move w={24} h={24} keys={popKeys(endX, STEP_Y[1], 7300)}>
        <Badge icon={icons.check} size={24} tone="success" />
      </Move>
      <Move w={24} h={24} keys={popKeys(endX, STEP_Y[2], 7800)}>
        <Badge icon={icons.sparkle} size={24} tone="soft" />
      </Move>
    </>
  );
}

// 6. Documents and help nearby ----------------------------------------------------

const LINES = [62, 86, 110, 134];

function ActChapter() {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const { rtl, locale } = useLanguage();
  // Evidence sits at the reading start, the statement beside it.
  const evX = rtl ? 318 : 42;
  const docEdge = rtl ? 300 : 60;
  const minutes = t("demo.explainer.mock.minutes", { value: NUM(locale, 6) });

  return (
    <>
      {(["video", "photo", "voice"] as const).map((kind, i) => (
        <Move
          key={kind}
          w={34}
          h={34}
          keys={popKeys(evX, 70 + i * 40, i * 150)}
        >
          <Badge icon={icons[kind]} size={34} tone="soft" />
        </Move>
      ))}
      <Move w={232} h={160} keys={popKeys(rtl ? 156 : 204, 104, 300)}>
        <Panel className="p-3">
          <View className="flex-row items-center gap-1.5">
            <Icon name={icons.doc} size={16} />
            <AppText
              weight="bold"
              numberOfLines={1}
              className="flex-1 text-[14px] text-ink dark:text-ink-dark"
              style={{ textAlign: "left" }}
            >
              {t("guidance.documents.names.statement")}
            </AppText>
          </View>
        </Panel>
      </Move>
      {LINES.map((y, i) => (
        <Move
          key={y}
          w={190}
          h={8}
          keys={[
            { at: 800 + i * 380, x: rtl ? 160 : 200, y, o: 0, s: 0.6 },
            { at: 1100 + i * 380, o: 1, s: 1, ease: "out" },
          ]}
        >
          <Bar width={i === 3 ? "60%" : "100%"} />
        </Move>
      ))}
      <Ink>
        {[0, 1, 2].map((i) => (
          <Wire
            key={i}
            from={[evX + (rtl ? -17 : 17), 70 + i * 40]}
            to={[docEdge + (rtl ? -50 : 50), LINES[i]]}
            bend={rtl ? -12 : 12}
            at={1000 + i * 380}
            dur={500}
            color={palette.electric}
            width={1.6}
          />
        ))}
      </Ink>
      <Move w={96} h={40} keys={popKeys(rtl ? 92 : 268, 186, 2700)}>
        <Chip
          icon={icons.doc}
          label={t("demo.explainer.mock.pdf")}
          tone="solid"
        />
      </Move>
      <Move
        w={34}
        h={34}
        keys={[
          { at: 3200, x: rtl ? 92 : 268, y: 186, o: 0 },
          { at: 3350, o: 1 },
          { at: 4000, y: 120, ease: "out" },
          { at: 4300, o: 0 },
        ]}
      >
        <Badge icon={icons.share} size={34} tone="surface" />
      </Move>

      {/* Nearby help: the closest police station, with the way there. */}
      <Move
        w={324}
        h={148}
        keys={[
          { at: 4400, x: 180, y: 480, o: 0 },
          { at: 5100, y: 330, o: 1, ease: "out" },
        ]}
      >
        <View className="flex-1 overflow-hidden rounded-[22px] bg-select dark:bg-select-dark">
          <View className="absolute inset-x-0 top-[62px] h-3 bg-sheet dark:bg-sheet-dark" />
          <View className="absolute inset-y-0 start-[120px] w-3 bg-sheet dark:bg-sheet-dark" />
          <View
            className="absolute end-6 top-3 h-12 w-16 rounded-2xl"
            style={{ backgroundColor: palette.bloom.tints[0] }}
          />
        </View>
      </Move>
      <Ink>
        <Wire
          from={[78, 352]}
          to={[284, 318]}
          bend={-36}
          at={5800}
          dur={1100}
          color={palette.electric}
          width={3.5}
          dashed
        />
        <Ripple x={78} y={352} r={16} at={5400} color={palette.electric} />
      </Ink>
      <Move w={20} h={20} keys={popKeys(78, 352, 5300)}>
        <View className="flex-1 rounded-full border-[3px] border-sheet bg-electric dark:border-sheet-dark dark:bg-electric-dark" />
      </Move>
      <Move
        w={40}
        h={40}
        keys={[
          { at: 5500, x: 284, y: 230, o: 0 },
          { at: 5800, y: 304, o: 1, ease: "back" },
        ]}
      >
        <Badge icon={icons.police} size={40} tone="solid" />
      </Move>
      <Move w={160} h={36} keys={popKeys(110, 284, 6900)}>
        <Chip icon={icons.car} label={minutes} />
      </Move>
      <Move w={170} h={36} keys={popKeys(250, 372, 7300)}>
        <Chip label={t("demo.explainer.mock.police")} tone="solid" />
      </Move>
    </>
  );
}

// 7. Ready when it happens -------------------------------------------------------

function AccessChapter() {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const { locale } = useLanguage();
  const { strip } = useEmergencyInfo();
  const numbers = strip.slice(0, 4);
  const clock = new Intl.DateTimeFormat(locale, {
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(2026, 0, 1, 9, 41));
  const first = numbers[0];
  const controlLabel =
    Platform.OS === "ios"
      ? t("demo.explainer.mock.controlCenter")
      : t("demo.explainer.mock.quickSettings");

  return (
    <>
      <Move w={168} h={318} keys={popKeys(180, 206, 0)}>
        <MiniDevice>
          <View className="flex-1 items-center bg-select pt-8 dark:bg-select-dark">
            <AppText
              weight="bold"
              className="text-[38px] text-ink dark:text-ink-dark"
            >
              {clock}
            </AppText>
            <View
              className="mt-5 flex-row gap-2.5"
              style={{ direction: "ltr" }}
            >
              {/* Record widget */}
              <View className="h-[66px] w-[66px] items-center justify-center gap-1 rounded-[16px] bg-sheet dark:bg-sheet-dark">
                <View className="h-7 w-7 items-center justify-center rounded-full border-[3px] border-electric dark:border-electric-dark">
                  <View className="h-3 w-3 rounded-full bg-electric dark:bg-electric-dark" />
                </View>
                <AppText
                  weight="semibold"
                  numberOfLines={1}
                  className="text-[9.5px] text-ink dark:text-ink-dark"
                >
                  {t("demo.explainer.mock.record")}
                </AppText>
              </View>
              {/* Emergency numbers widget: the person's own numbers. */}
              <View className="h-[66px] w-[66px] flex-row flex-wrap content-center justify-center gap-1 rounded-[16px] bg-sheet p-1 dark:bg-sheet-dark">
                {numbers.map((entry) => (
                  <View
                    key={entry.id}
                    className="h-[26px] w-[26px] items-center justify-center rounded-[8px] bg-danger dark:bg-danger-dark"
                  >
                    <AppText
                      weight="bold"
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      className="px-0.5 text-[10px] text-on-electric dark:text-on-electric-dark"
                    >
                      {entry.number}
                    </AppText>
                  </View>
                ))}
              </View>
            </View>
          </View>
          {/* The camera, open in an instant. */}
          <Move
            w={158}
            h={308}
            keys={[
              { at: 3200, x: 79, y: 154, o: 0 },
              { at: 3450, o: 1, ease: "out" },
              { at: 5600 },
              { at: 5900, o: 0 },
            ]}
          >
            <Still icon={46} />
            <View className="absolute bottom-5 h-11 w-11 self-center rounded-full border-[3px] border-on-electric dark:border-on-electric-dark" />
          </Move>
        </MiniDevice>
      </Move>

      <Ink>
        <Ripple x={142} y={183} r={30} at={2900} color={palette.electric} />
        <Ripple x={218} y={183} r={30} at={6300} color={palette.danger} />
        <Wire
          from={[56, 150]}
          to={[96, 170]}
          bend={-10}
          at={1200}
          dur={500}
          color={palette.muted}
          width={1.6}
          dashed
        />
        <Wire
          from={[304, 150]}
          to={[264, 170]}
          bend={10}
          at={1500}
          dur={500}
          color={palette.muted}
          width={1.6}
          dashed
        />
      </Ink>
      <Move w={92} h={80} keys={popKeys(52, 118, 900)}>
        <View className="items-center gap-1.5">
          <Badge icon={icons.controls} size={40} tone="surface" />
          <AppText
            weight="semibold"
            numberOfLines={2}
            className="text-center text-[11px] text-muted dark:text-muted-dark"
          >
            {controlLabel}
          </AppText>
        </View>
      </Move>
      <Move w={92} h={80} keys={popKeys(308, 118, 1200)}>
        <View className="items-center gap-1.5">
          <Badge icon={icons.widget} size={40} tone="surface" />
          <AppText
            weight="semibold"
            numberOfLines={2}
            className="text-center text-[11px] text-muted dark:text-muted-dark"
          >
            {t("demo.explainer.mock.widgets")}
          </AppText>
        </View>
      </Move>
      {/* Tap point markers, like a finger. */}
      <Move
        w={34}
        h={34}
        keys={[
          { at: 2300, x: 160, y: 240, o: 0 },
          { at: 2500, o: 0.9 },
          { at: 2850, x: 142, y: 183 },
          { at: 2950, s: 0.8 },
          { at: 3100, s: 1, o: 0 },
        ]}
      >
        <View
          className="flex-1 rounded-full border-[3px] border-sheet bg-electric dark:border-sheet-dark dark:bg-electric-dark"
          style={{ opacity: 0.55 }}
        />
      </Move>
      <Move w={300} h={36} keys={popKeys(180, 394, 3600, 5700)}>
        <Chip
          icon={icons.bolt}
          label={t("demo.explainer.mock.instant")}
          tone="solid"
        />
      </Move>
      <Move
        w={34}
        h={34}
        keys={[
          { at: 5800, x: 236, y: 240, o: 0 },
          { at: 6000, o: 0.9 },
          { at: 6250, x: 218, y: 183 },
          { at: 6350, s: 0.8 },
          { at: 6500, s: 1, o: 0 },
        ]}
      >
        <View
          className="flex-1 rounded-full border-[3px] border-sheet bg-danger dark:border-sheet-dark dark:bg-danger-dark"
          style={{ opacity: 0.55 }}
        />
      </Move>
      {first ? (
        <Move w={300} h={36} keys={popKeys(180, 394, 6600)}>
          <Chip
            icon={icons.phone}
            label={t("demo.explainer.mock.calling", {
              number: first.number,
              service: entryTitle(t, first),
            })}
            tone="danger"
          />
        </Move>
      ) : null}
    </>
  );
}

// 8. Closing -----------------------------------------------------------------------

function OutroChapter() {
  const { t } = useTranslation();
  return (
    <>
      <Ink>
        <Mark x={180} y={150} size={170} at={100} shiftFrom={1400} />
      </Ink>
      <Move w={330} h={84} keys={popKeys(180, 296, 900)}>
        <AppText
          weight="extrabold"
          className="text-center text-[25px] leading-[32px] text-ink dark:text-ink-dark"
        >
          {t("onboarding.language.slogan")}
        </AppText>
      </Move>
      <Move w={330} h={40} keys={popKeys(180, 376, 1600)}>
        <View className="flex-row justify-center gap-3">
          {(
            [
              icons.print,
              icons.lock,
              icons.sparkle,
              icons.official,
              icons.phone,
            ] as const
          ).map((icon, i) => (
            <Badge key={i} icon={icon} size={34} tone="soft" />
          ))}
        </View>
      </Move>
    </>
  );
}

export const CHAPTERS: readonly Chapter[] = [
  { key: "evidence", duration: 11000, Component: EvidenceChapter },
  { key: "lock", duration: 9600, Component: LockChapter },
  { key: "analysis", duration: 10800, Component: AnalysisChapter },
  { key: "report", duration: 9800, Component: ReportChapter },
  { key: "plan", duration: 9400, Component: PlanChapter },
  { key: "act", duration: 8800, Component: ActChapter },
  { key: "access", duration: 8400, Component: AccessChapter },
  { key: "outro", duration: 5200, Component: OutroChapter },
];
