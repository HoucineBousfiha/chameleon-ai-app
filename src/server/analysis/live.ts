import { NonRetriableError } from "inngest";

import { ANALYSIS_RESPONSE_SCHEMA } from "@/server/analysis/prompt";
import type { PipelineDeps } from "@/server/analysis/pipeline";
import { withAgentRun, withAgentTool } from "@/server/ai-monitoring";
import {
  analysisModel,
  generateContent,
  geminiFileUsable,
  geminiMimeType,
  transcribeModel,
  uploadFile,
} from "@/server/gemini";
import { signedFileUrl } from "@/server/imagekit";
import { drizzleStore } from "@/server/incidents/drizzle-store";

// The pipeline's real dependencies: Neon, ImageKit and Gemini.

/** A cached Gemini file is reused while it has this long left. */
const REUSE_MARGIN_MS = 2 * 60 * 60 * 1000;
const DOWNLOAD_TIMEOUT_MS = 300_000;

async function sha256Hex(bytes: ArrayBuffer) {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return [...digest].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function liveDeps(): PipelineDeps {
  const models = { analysis: analysisModel(), transcribe: transcribeModel() };
  return {
    store: drizzleStore,
    models,
    now: () => new Date(),

    async prepareFile(evidence) {
      const cached = evidence.gemini;
      // Reused only while it still exists: a cached reference to a file
      // that's gone would fail every analysis until its expiry date.
      if (
        cached?.expiresAt &&
        Date.parse(cached.expiresAt) - Date.now() > REUSE_MARGIN_MS &&
        (await geminiFileUsable(cached.name))
      ) {
        return cached;
      }
      const mimeType = geminiMimeType(evidence.mime);
      if (!mimeType || !evidence.imagekitPath) {
        throw new NonRetriableError("Evidence not usable");
      }
      return withAgentTool("prepare-evidence", async () => {
        // Server to server: a short-lived signed URL to the private original.
        const url = await signedFileUrl(evidence.imagekitPath!, 600);
        const response = await fetch(url, {
          signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
        });
        if (!response.ok)
          throw new Error(`Evidence download ${response.status}`);
        const bytes = await response.arrayBuffer();
        // The fingerprint taken on the phone at capture must still match.
        if ((await sha256Hex(bytes)) !== evidence.sha256Client.toLowerCase()) {
          throw new NonRetriableError("Evidence integrity check failed");
        }
        const file = await uploadFile(bytes, mimeType, evidence.id);
        await drizzleStore.cacheGeminiFile(evidence.id, file);
        return file;
      });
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
