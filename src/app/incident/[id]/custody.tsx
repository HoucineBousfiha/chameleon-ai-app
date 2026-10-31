// Evidence history (chain of custody): everything that happened to this
// incident's evidence, on this device and on the server, in time order.
// Each side's record is a hash chain; it's checked here, on the device,
// and the result is said plainly ("intact" or where it was altered).
import { useAuth } from "@clerk/expo";
import { useLocalSearchParams } from "expo-router";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ScreenHeader } from "@/components/navigation/screen-header";
import { EvidenceGate } from "@/components/security/evidence-gate";
import { AppText } from "@/components/ui/app-text";
import { Skeleton, SkeletonScreen } from "@/components/ui/skeleton";
import { useLanguage } from "@/i18n";
import { useGetToken } from "@/lib/auth/use-get-token";
import { fetchServerCustody, type ServerCustody } from "@/lib/custody/api";
import { deviceSha256, listCustody } from "@/lib/custody/device";
import {
  DEVICE_ACTIONS,
  verifyChain,
  type CustodyAction,
  type CustodyEntry,
} from "@/lib/custody/model";
import { useIncident } from "@/lib/incidents/repository";
import { goBack } from "@/lib/navigation";
import { formatDate } from "@/lib/reports/presentation";
import { usePalette } from "@/theme/use-palette";

const ICONS: Record<CustodyAction, SymbolViewProps["name"]> = {
  captured: { ios: "record.circle", android: "fiber_manual_record" },
  imported: { ios: "photo.on.rectangle", android: "photo_library" },
  compressed: { ios: "arrow.down.right.and.arrow.up.left", android: "compress" },
  encrypted: { ios: "lock.fill", android: "lock" },
  opened: { ios: "eye", android: "visibility" },
  copy_saved: { ios: "square.and.arrow.down", android: "download" },
  uploaded: { ios: "icloud.and.arrow.up", android: "cloud_upload" },
  analysis_queued: { ios: "clock", android: "schedule" },
  analysis_requested: { ios: "sparkles", android: "auto_awesome" },
  restored: { ios: "arrow.clockwise.icloud", android: "cloud_sync" },
  evidence_deleted: { ios: "trash", android: "delete" },
  registered: { ios: "tray.and.arrow.down", android: "inbox" },
  replaced: { ios: "arrow.triangle.2.circlepath", android: "sync" },
  upload_verified: { ios: "checkmark.seal", android: "verified" },
  upload_rejected: { ios: "xmark.seal", android: "gpp_bad" },
  keys_granted: { ios: "key", android: "key" },
  decrypted: { ios: "lock.open", android: "lock_open" },
  integrity_failed: { ios: "exclamationmark.triangle", android: "warning" },
  sent_to_ai: { ios: "cpu", android: "memory" },
  ai_copy_deleted: { ios: "trash.slash", android: "delete_forever" },
  keys_deleted: { ios: "key.slash", android: "key_off" },
  download_link_issued: { ios: "link", android: "link" },
};

type ChainState = { count: number; brokenAt: number | null } | null;

type Row = CustodyEntry & { side: "device" | "server" };

function ChainLine({ label, state }: { label: string; state: ChainState | "none" | "loading" | "unavailable" }) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  if (state === "loading") return <Skeleton height={18} width="70%" />;
  const ok = typeof state === "object" && state !== null && state.brokenAt === null;
  const text =
    state === "none"
      ? t("custody.chain.notSent")
      : state === "unavailable"
        ? t("custody.chain.unavailable")
        : state === null
          ? t("custody.chain.empty")
          : state.brokenAt === null
            ? t("custody.chain.intact", { count: state.count })
            : t("custody.chain.broken", { position: state.brokenAt + 1 });
  const bad = typeof state === "object" && state !== null && state.brokenAt !== null;
  return (
    <View className="flex-row items-center gap-2.5">
      <SymbolView
        name={
          ok
            ? { ios: "checkmark.seal.fill", android: "verified" }
            : bad
              ? { ios: "exclamationmark.triangle.fill", android: "warning" }
              : { ios: "minus.circle", android: "remove_circle_outline" }
        }
        size={18}
        tintColor={ok ? palette.success : bad ? palette.danger : palette.muted}
      />
      <AppText className="flex-1 text-[14px] leading-[20px] text-ink dark:text-ink-dark" style={{ textAlign: "left" }}>
        <AppText weight="semibold" className="text-[14px] text-ink dark:text-ink-dark">{`${label}: `}</AppText>
        {text}
      </AppText>
    </View>
  );
}

export default function CustodyScreen() {
  const { t } = useTranslation();
  const { locale } = useLanguage();
  const { palette } = usePalette();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { incident } = useIncident(id);
  const { isSignedIn } = useAuth();
  const getToken = useGetToken();
  // Bumped by "Try again" when the server's record couldn't be loaded.
  const [attempt, setAttempt] = useState(0);
  const [device, setDevice] = useState<{ entries: CustodyEntry[]; chain: ChainState } | null>(null);
  const [server, setServer] = useState<
    { kind: "loading" } | ServerCustody | { kind: "checked"; entries: CustodyEntry[]; chain: ChainState }
  >({ kind: "loading" });

  useEffect(() => {
    let alive = true;
    void (async () => {
      const entries = await listCustody(id);
      const brokenAt = entries.length ? await verifyChain(deviceSha256, entries) : null;
      if (alive) {
        setDevice({ entries, chain: entries.length ? { count: entries.length, brokenAt } : null });
      }
    })();
    void (async () => {
      if (!isSignedIn) {
        if (alive) setServer({ kind: "signed-out" });
        return;
      }
      const result = await fetchServerCustody(() => getToken(), id);
      if (result.kind !== "loaded") {
        if (alive) setServer(result);
        return;
      }
      const brokenAt = result.entries.length
        ? await verifyChain(deviceSha256, result.entries)
        : null;
      if (alive) {
        setServer({
          kind: "checked",
          entries: result.entries,
          chain: result.entries.length ? { count: result.entries.length, brokenAt } : null,
        });
      }
    })();
    return () => {
      alive = false;
    };
  }, [getToken, id, isSignedIn, attempt]);

  // "Video 1", "Photo 2", "Voice note", in capture order (like the report).
  const names = new Map<string, string>();
  const counts: Record<string, number> = {};
  for (const e of [...(incident?.media ?? []), ...(incident?.voiceNote ? [incident.voiceNote] : [])]) {
    counts[e.kind] = (counts[e.kind] ?? 0) + 1;
    names.set(e.id, t(`report.evidenceName.${e.kind}`, { index: counts[e.kind] }));
  }

  const rows: Row[] = [
    ...(device?.entries ?? []).map((e) => ({ ...e, side: "device" as const })),
    ...(server.kind === "checked" ? server.entries : []).map((e) => ({ ...e, side: "server" as const })),
  ].sort((a, b) => a.at.localeCompare(b.at) || (a.side === b.side ? a.seq - b.seq : 0));

  const serverState =
    server.kind === "loading"
      ? ("loading" as const)
      : server.kind === "checked"
        ? server.chain
        : server.kind === "not-sent" || server.kind === "signed-out"
          ? ("none" as const)
          : ("unavailable" as const);

  return (
    <View className="flex-1 bg-canvas dark:bg-canvas-dark">
      <ScreenHeader title={t("custody.title")} onBack={goBack} />
      <EvidenceGate incidentId={id}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32 + insets.bottom }}
        >
          <AppText className="text-[14px] leading-[20px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
            {t("custody.intro")}
          </AppText>

          <View className="mt-4 gap-3 rounded-[16px] border border-line bg-sheet px-4 py-3.5 dark:border-line-dark dark:bg-sheet-dark">
            <ChainLine label={t("custody.side.device")} state={device ? device.chain : "loading"} />
            <ChainLine label={t("custody.side.server")} state={serverState} />
            {serverState === "unavailable" ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setServer({ kind: "loading" });
                  setAttempt((n) => n + 1);
                }}
                className="self-start py-1 active:opacity-60"
              >
                <AppText weight="semibold" className="text-[14px] text-electric dark:text-electric-dark">
                  {t("report.status.retry")}
                </AppText>
              </Pressable>
            ) : null}
          </View>

          {!device ? (
            <SkeletonScreen>
              <View className="mt-5 gap-3">
                {Array.from({ length: 5 }, (_, i) => (
                  <Skeleton key={i} height={58} radius={14} />
                ))}
              </View>
            </SkeletonScreen>
          ) : rows.length === 0 ? (
            <AppText className="mt-6 text-center text-[14px] text-muted dark:text-muted-dark">
              {t("custody.empty")}
            </AppText>
          ) : (
            <View className="mt-5 gap-2">
              {rows.map((row) => {
                const fingerprint =
                  typeof row.detail.sha256 === "string"
                    ? row.detail.sha256
                    : typeof row.detail.cipherSha256 === "string"
                      ? row.detail.cipherSha256
                      : null;
                const reason = typeof row.detail.reason === "string" ? row.detail.reason : null;
                const bad = row.action === "integrity_failed" || row.action === "upload_rejected";
                return (
                  <View
                    key={`${row.side}-${row.seq}`}
                    className="flex-row items-start gap-3 rounded-[14px] border border-line bg-sheet px-3.5 py-3 dark:border-line-dark dark:bg-sheet-dark"
                  >
                    <View className="mt-0.5 h-8 w-8 items-center justify-center rounded-full bg-select dark:bg-select-dark">
                      <SymbolView
                        name={ICONS[row.action]}
                        size={15}
                        tintColor={bad ? palette.danger : palette.electric}
                      />
                    </View>
                    <View className="flex-1 gap-0.5">
                      <View className="flex-row flex-wrap items-center gap-2">
                        <AppText weight="semibold" className="text-[14px] text-ink dark:text-ink-dark" style={{ textAlign: "left" }}>
                          {t(`custody.actions.${row.action}`)}
                        </AppText>
                        <View className="rounded-full border border-line px-2 py-0.5 dark:border-line-dark">
                          <AppText className="text-[11px] text-muted dark:text-muted-dark">
                            {(DEVICE_ACTIONS as readonly string[]).includes(row.action)
                              ? t("custody.side.device")
                              : t("custody.side.server")}
                          </AppText>
                        </View>
                      </View>
                      <AppText className="text-[12px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
                        {[
                          row.evidenceId ? (names.get(row.evidenceId) ?? t("custody.deletedFile")) : null,
                          formatDate(row.at, locale),
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </AppText>
                      {reason ? (
                        <AppText className="text-[12px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
                          {t(`custody.reasons.${reason}`, { defaultValue: reason })}
                        </AppText>
                      ) : null}
                      {fingerprint ? (
                        <AppText script="latin" className="text-[11px] text-muted dark:text-muted-dark" style={{ textAlign: "left" }}>
                          {`SHA-256 ${fingerprint.slice(0, 12)}…${fingerprint.slice(-6)}`}
                        </AppText>
                      ) : null}
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          <AppText className="mt-6 text-center text-[12px] leading-[18px] text-muted dark:text-muted-dark">
            {t("custody.footer")}
          </AppText>
        </ScrollView>
      </EvidenceGate>
    </View>
  );
}
