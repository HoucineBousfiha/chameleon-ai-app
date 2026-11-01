import { NonRetriableError } from "inngest";

import { ANALYSIS_RESPONSE_SCHEMA } from "@/server/analysis/prompt";
import { SCREEN_RESPONSE_SCHEMA } from "@/server/analysis/screen";
import type { PipelineDeps } from "@/server/analysis/pipeline";
import { withAgentRun, withAgentTool } from "@/server/ai-monitoring";
import {
  analysisModel,
  deleteGeminiFile,
  generateContent,
  geminiMimeType,
  screenModel,
  transcribeModel,
  uploadFile,
} from "@/server/gemini";
import { signedFileUrl } from "@/server/imagekit";
import { drizzleStore } from "@/server/incidents/drizzle-store";
import { appendCustody } from "@/server/custody/log";
import { liveGrantSealer } from "@/server/vault/grants";
import {
  bytesReader,
  concatBytes,
  decryptStream,
  ENCRYPTION_SCHEME,
} from "@/lib/vault/format";
import { webAead } from "@/lib/vault/webcrypto";

// The pipeline's real dependencies: Neon, ImageKit and Gemini. Evidence is
// read only here, in memory, with the key granted for the run.

const DOWNLOAD_TIMEOUT_MS = 300_000;
/** The screening fails open: past this, the analysis goes ahead without it. */
const SCREEN_TIMEOUT_MS = 45_000;

async function sha256Hex(bytes: ArrayBuffer | Uint8Array) {
  const digest = new Uint8Array(
    await crypto.subtle.digest("SHA-256", bytes as BufferSource),
  );
  return [...digest].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Deletes every Gemini copy of an incident's files (best effort per file;
 * they expire after 48 h anyway) and forgets them.
 */
export async function releaseGeminiCopies(incidentId: string) {
  const evidence = await drizzleStore.listEvidence(incidentId);
  const held = evidence.filter((e) => e.gemini);
  for (const e of held) {
    const ok = await deleteGeminiFile(e.gemini!.name).then(
      () => true,
      () => false,
    );
    await appendCustody(drizzleStore, incidentId, e.id, "ai_copy_deleted", {
      provider: "gemini",
      confirmed: ok,
    });
  }
  await drizzleStore.clearGeminiFiles(held.map((e) => e.id));
}

export function liveDeps(): PipelineDeps {
  const grants = liveGrantSealer();
  const models = {
    analysis: analysisModel(),
    transcribe: transcribeModel(),
    screen: screenModel(),
  };
  return {
    store: drizzleStore,
    models,
    now: () => new Date(),

    async prepareFile(evidence, run) {
      const mimeType = geminiMimeType(evidence.mime);
      if (
        !mimeType ||
        !evidence.imagekitPath ||
        evidence.encryption !== ENCRYPTION_SCHEME ||
        !evidence.cipherSha256
      ) {
        throw new NonRetriableError("Evidence not usable");
      }
      const scope = { ...run, evidenceId: evidence.id };
      const sealed = await drizzleStore.getKeyGrant(
        run.incidentId,
        run.version,
        evidence.id,
        new Date().toISOString(),
      );
      if (!sealed) throw new NonRetriableError("Evidence key not available");
      return withAgentTool("prepare-evidence", async () => {
        const key = await grants.open(scope, sealed);
        try {
          // Server to server: a short-lived signed URL to the stored file,
          // which is encrypted.
          const url = await signedFileUrl(evidence.imagekitPath!, 600);
          const response = await fetch(url, {
            signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
          });
          if (!response.ok)
            throw new Error(`Evidence download ${response.status}`);
          const stored = new Uint8Array(await response.arrayBuffer());
          const failIntegrity = async (reason: string) => {
            await appendCustody(drizzleStore, run.incidentId, evidence.id, "integrity_failed", {
              version: run.version,
              reason,
            });
            return new NonRetriableError("Evidence integrity check failed");
          };
          if ((await sha256Hex(stored)) !== evidence.cipherSha256) {
            throw await failIntegrity("stored_file_changed");
          }
          // Decrypted in memory only; every chunk is authenticated first.
          const chunks: Uint8Array[] = [];
          await decryptStream({
            aead: webAead,
            key,
            expectFileId: evidence.id,
            read: bytesReader(stored),
            write: async (chunk) => void chunks.push(chunk),
          }).catch(async () => {
            throw await failIntegrity("decryption_failed");
          });
          const original = concatBytes(...chunks);
          chunks.length = 0;
          // The capture fingerprint taken on the phone must still match.
          if ((await sha256Hex(original)) !== evidence.sha256Client.toLowerCase()) {
            throw await failIntegrity("fingerprint_mismatch");
          }
          await appendCustody(drizzleStore, run.incidentId, evidence.id, "decrypted", {
            version: run.version,
            sha256: evidence.sha256Client.toLowerCase(),
            inMemoryOnly: true,
          });
          const file = await uploadFile(
            original.buffer as ArrayBuffer,
            mimeType,
            evidence.id,
          );
          original.fill(0);
          // Recorded only so the copy can be deleted when the run ends.
          await drizzleStore.cacheGeminiFile(evidence.id, file);
          await appendCustody(drizzleStore, run.incidentId, evidence.id, "sent_to_ai", {
            version: run.version,
            provider: "gemini",
          });
          return file;
        } finally {
          key.fill(0);
        }
      });
    },

    async release({ incidentId, version }) {
      const deleted = await drizzleStore.deleteKeyGrants({ incidentId, version });
      await appendCustody(drizzleStore, incidentId, null, "keys_deleted", {
        version,
        count: deleted,
      });
      await releaseGeminiCopies(incidentId);
    },

    transcribe(file) {
      return withAgentRun(
        "voice-note-transcription",
        { model: models.transcribe },
        async () => {
          const result = await generateContent(models.transcribe, {
            contents: [
              {
                role: "user",
                parts: [
                  { fileData: { fileUri: file.uri, mimeType: file.mimeType } },
                ],
              },
            ],
            // Automatic language detection: the person may speak Darija,
            // French, Arabic or a mix.
            generationConfig: {
              audioTranscriptionConfig: { wordTimestamp: true },
            },
          });
          return { parts: result.parts, usage: result.usage };
        },
      );
    },

    screen({ systemInstruction, parts }) {
      return withAgentRun(
        "incident-screening",
        { model: models.screen },
        async () => {
          const result = await generateContent(
            models.screen,
            {
              systemInstruction: { parts: [{ text: systemInstruction }] },
              contents: [{ role: "user", parts }],
              generationConfig: {
                responseMimeType: "application/json",
                responseJsonSchema: SCREEN_RESPONSE_SCHEMA,
                // Is there an incident at all needs a glance, not detail:
                // fewer tokens per frame and little thinking keep it fast
                // ("minimal" isn't accepted by gemini-3.8-flash: live check).
                mediaResolution: "MEDIA_RESOLUTION_LOW",
                thinkingConfig: {
                  thinkingLevel:
                    process.env.GEMINI_SCREEN_THINKING?.trim() || "low",
                },
                maxOutputTokens: 2_048,
              },
            },
            { timeoutMs: SCREEN_TIMEOUT_MS },
          );
          return {
            text: result.text,
            finishReason: result.finishReason,
            usage: result.usage,
          };
        },
      );
    },

    analyze({ systemInstruction, parts }) {
      return withAgentRun(
        "incident-analysis",
        { model: models.analysis },
        async () => {
          const result = await generateContent(models.analysis, {
            systemInstruction: { parts: [{ text: systemInstruction }] },
            contents: [{ role: "user", parts }],
            generationConfig: {
              responseMimeType: "application/json",
              responseJsonSchema: ANALYSIS_RESPONSE_SCHEMA,
              thinkingConfig: {
                thinkingLevel:
                  process.env.GEMINI_ANALYSIS_THINKING?.trim() || "low",
              },
              maxOutputTokens: 32_768,
            },
          });
          return {
            text: result.text,
            finishReason: result.finishReason,
            usage: result.usage,
          };
        },
      );
    },
  };
}
