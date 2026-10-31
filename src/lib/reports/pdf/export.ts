import { File, Paths } from "expo-file-system";
import type { ImageManipulator as Manipulator } from "expo-image-manipulator";
import type { TFunction } from "i18next";

import type { AppLanguage } from "@/i18n/languages";
import { apiFetch } from "@/lib/api";
import type { IncidentDetail } from "@/lib/incidents/repository";
import { videoFrame } from "@/lib/media/use-video-thumbnail";
import type { ReportContent } from "@/lib/reports/model";
import { renderReportHtml } from "@/lib/reports/pdf/template";
import { openEvidence } from "@/lib/vault/vault";

// Export the AI report as a PDF on the device (expo-print renders the HTML
// template), then hand it to the system share sheet or to the email route.
// Images are the originals on this device (decrypted for the export, in
// memory and the app's private cache only): a frame of the video at each
// key moment, and the photos, resized and compressed so the file stays
// small enough to email.

// The native modules load only when an export starts: an app binary built
// before they were added (or an older store build receiving an update)
// still opens; only the export fails, with a message, until it's updated.
const nativeModules = async () => {
  const [manipulator, print, sharing] = await Promise.all([
    import("expo-image-manipulator"),
    import("expo-print"),
    import("expo-sharing"),
  ]);
  return { manipulator, print, sharing };
};

/** An export needs a newer app build (native modules missing). */
export class ExportUnavailable extends Error {
  constructor() {
    super("PDF export needs a newer app build");
    this.name = "ExportUnavailable";
  }
}

async function loadNative() {
  try {
    return await nativeModules();
  } catch {
    throw new ExportUnavailable();
  }
}

/** A4 at 72 PPI. */
const A4 = { width: 595, height: 842 };
const MAX_IMAGES = 12;

async function jpegDataUri(
  source: Parameters<typeof Manipulator.manipulate>[0],
  width: number,
): Promise<string | null> {
  try {
    const { ImageManipulator, SaveFormat } = (await loadNative()).manipulator;
    const image = await ImageManipulator.manipulate(source)
      .resize({ width })
      .renderAsync();
    const saved = await image.saveAsync({
      base64: true,
      compress: 0.7,
      format: SaveFormat.JPEG,
    });
    return saved.base64 ? `data:image/jpeg;base64,${saved.base64}` : null;
  } catch {
    // A picture that can't be read is left out, not the whole export.
    return null;
  }
}

async function collectImages(report: ReportContent, incident: IncidentDetail) {
  const media = new Map(incident.media.map((m) => [m.id, m]));
  const images: Record<string, string> = {};
  let count = 0;

  for (const o of report.observations.filter((x) => x.keyMoment)) {
    if (count >= MAX_IMAGES) break;
    const local = o.evidenceId ? media.get(o.evidenceId) : undefined;
    if (!local) continue;
    // Stored encrypted: frames and photos come from readable session copies.
    const opened = await openEvidence(local).catch(() => null);
    if (!opened) continue;
    const source =
      local.kind === "video"
        ? await videoFrame(opened, Math.max(0.3, o.startSec ?? 0))
        : opened;
    if (!source) continue;
    const uri = await jpegDataUri(source, 360);
    if (uri) {
      images[o.id] = uri;
      count++;
    }
  }
  for (const e of report.evidence.filter((x) => x.kind === "photo")) {
    if (count >= MAX_IMAGES) break;
    const local = media.get(e.evidenceId);
    if (!local) continue;
    const opened = await openEvidence(local).catch(() => null);
    if (!opened) continue;
    const uri = await jpegDataUri(opened, 480);
    if (uri) {
      images[`photo:${e.evidenceId}`] = uri;
      count++;
    }
  }
  return images;
}

export type ReportPdf = { uri: string; base64: string; fileName: string };

export async function createReportPdf({
  report,
  incident,
  t,
  language,
}: {
  report: ReportContent;
  incident: IncidentDetail;
  t: TFunction;
  language: AppLanguage;
}): Promise<ReportPdf> {
  // Fail fast on a build without the native modules, before any work.
  await loadNative();
  const exportedAt = new Date();
  const html = renderReportHtml({
    report,
    t,
    language,
    incidentId: incident.id,
    occurredAt: incident.occurredAt,
    city: incident.location?.city ?? null,
    files: [
      ...incident.media,
      ...(incident.voiceNote ? [incident.voiceNote] : []),
    ].map((e) => ({ id: e.id, sha256: e.sha256, sizeBytes: e.sizeBytes })),
    images: await collectImages(report, incident),
    exportedAt,
  });

  const { print } = await loadNative();
  const printed = await print.printToFileAsync({
    html,
    ...A4,
    margins: { top: 34, bottom: 40, left: 30, right: 30 },
    base64: true,
  });

  // A readable name instead of the random one: Chameleon-AI-report-2026-10-29-4F3901C7.pdf
  const fileName = `Chameleon-AI-report-${exportedAt.toISOString().slice(0, 10)}-${incident.id
    .slice(0, 8)
    .toUpperCase()}.pdf`;
  const target = new File(Paths.cache, fileName);
  if (target.exists) target.delete();
  new File(printed.uri).move(target);

  return { uri: target.uri, base64: printed.base64 ?? "", fileName };
}

/** The system share sheet: save to Files, AirDrop, WhatsApp, Drive… */
export async function sharePdf(pdf: ReportPdf, dialogTitle: string) {
  const { sharing } = await loadNative();
  await sharing.shareAsync(pdf.uri, {
    mimeType: "application/pdf",
    UTI: "com.adobe.pdf",
    dialogTitle,
  });
}

export type EmailOutcome =
  | { kind: "sent"; to: string }
  | { kind: "signed-out" }
  | {
      kind: "failed";
      reason: "rate_limited" | "invalid_email" | "no_account_email" | "other";
    };

export async function emailPdf(
  getToken: () => Promise<string | null>,
  incidentId: string,
  pdf: ReportPdf,
  to: "self" | string,
): Promise<EmailOutcome> {
  const token = await getToken();
  if (!token) return { kind: "signed-out" };
  try {
    const response = await apiFetch(`/api/incidents/${incidentId}/email`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        to,
        pdfBase64: pdf.base64,
        fileName: pdf.fileName,
      }),
    }, 60_000);
    const body = (await response.json().catch(() => ({}))) as {
      to?: string;
      error?: string;
    };
    if (response.ok && body.to) return { kind: "sent", to: body.to };
    const reason =
      body.error === "rate_limited" ||
      body.error === "invalid_email" ||
      body.error === "no_account_email"
        ? body.error
        : "other";
    return { kind: "failed", reason };
  } catch {
    return { kind: "failed", reason: "other" };
  }
}
