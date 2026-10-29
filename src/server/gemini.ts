// Gemini over REST (server only), like the OpenAI research client: no SDK to
// bundle into API routes, and the key never leaves the server. Checked
// against the live API (spike): Files API resumable upload, gemini-3.8-flash
// with a JSON schema, gemini-3.5-transcribe with word timestamps.

import { serverEnv } from "@/server/env";

const BASE = "https://generativelanguage.googleapis.com";
const TIMEOUT_MS = 180_000;
const UPLOAD_TIMEOUT_MS = 300_000;
const ACTIVE_WAIT_MS = 120_000;
const ACTIVE_POLL_MS = 2_000;

/** Multimodal analysis (video, photos, audio, text). */
export function analysisModel() {
  return process.env.GEMINI_ANALYSIS_MODEL?.trim() || "gemini-3.8-flash";
}

/** Speech-to-text with word timings (audio only, no video input). */
export function transcribeModel() {
  return process.env.GEMINI_TRANSCRIBE_MODEL?.trim() || "gemini-3.5-transcribe";
}

/** A provider error worth retrying (rate limit, overload, network). */
export class GeminiError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
  ) {
    super(message);
    this.name = "GeminiError";
  }
}

function headers(extra: Record<string, string> = {}) {
  return { "x-goog-api-key": serverEnv("GEMINI_API_KEY"), ...extra };
}

async function failure(response: Response, what: string) {
  // The status only: provider messages can echo request content.
  return new GeminiError(
    `${what} failed (${response.status})`,
    response.status,
  );
}

export type GeminiFile = {
  name: string;
  uri: string;
  mimeType: string;
  expiresAt: string | null;
};

type FileResource = {
  name?: string;
  uri?: string;
  mimeType?: string;
  state?: "STATE_UNSPECIFIED" | "PROCESSING" | "ACTIVE" | "FAILED";
  expirationTime?: string;
};

function toFile(file: FileResource): GeminiFile {
  if (!file.name || !file.uri || !file.mimeType) {
    throw new GeminiError("File response incomplete", null);
  }
  return {
    name: file.name,
    uri: file.uri,
    mimeType: file.mimeType,
    expiresAt: file.expirationTime ?? null,
  };
}

/** Uploads bytes to the Files API and waits until the file can be used. */
export async function uploadFile(
  bytes: ArrayBuffer,
  mimeType: string,
  displayName: string,
): Promise<GeminiFile> {
  const start = await fetch(`${BASE}/upload/v1beta/files`, {
    method: "POST",
    headers: headers({
      "X-Goog-Upload-Protocol": "resumable",
      "X-Goog-Upload-Command": "start",
      "X-Goog-Upload-Header-Content-Length": String(bytes.byteLength),
      "X-Goog-Upload-Header-Content-Type": mimeType,
      "Content-Type": "application/json",
    }),
    body: JSON.stringify({ file: { display_name: displayName } }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const uploadUrl = start.headers.get("x-goog-upload-url");
  if (!start.ok || !uploadUrl) throw await failure(start, "Upload start");

  const upload = await fetch(uploadUrl, {
    method: "POST",
    headers: {
      "X-Goog-Upload-Offset": "0",
      "X-Goog-Upload-Command": "upload, finalize",
    },
    body: bytes,
    signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS),
  });
  if (!upload.ok) throw await failure(upload, "Upload");
  let file = ((await upload.json()) as { file?: FileResource }).file ?? {};

  // Videos are processed before they can be used; photos and audio are
  // usually ACTIVE at once.
  const deadline = Date.now() + ACTIVE_WAIT_MS;
  while (file.state === "PROCESSING" && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, ACTIVE_POLL_MS));
    const poll = await fetch(`${BASE}/v1beta/${file.name}`, {
      headers: headers(),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!poll.ok) throw await failure(poll, "File status");
    file = (await poll.json()) as FileResource;
  }
  if (file.state === "FAILED") {
    throw new GeminiError("File processing failed", null);
  }
  if (file.state !== "ACTIVE") {
    throw new GeminiError("File still processing", null);
  }
  return toFile(file);
}

/** True while a previously uploaded file can still be used. */
export async function geminiFileUsable(name: string): Promise<boolean> {
  const response = await fetch(`${BASE}/v1beta/${name}`, {
    headers: headers(),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  // Gone (deleted or expired early) or not ours: upload again.
  if (response.status === 404 || response.status === 403) return false;
  if (!response.ok) throw await failure(response, "File status");
  return ((await response.json()) as FileResource).state === "ACTIVE";
}

export async function deleteGeminiFile(name: string) {
  const response = await fetch(`${BASE}/v1beta/${name}`, {
    method: "DELETE",
    headers: headers(),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  // Files expire after 48 h anyway: gone counts as done.
  if (!response.ok && response.status !== 404 && response.status !== 403) {
    throw await failure(response, "File delete");
  }
}

export type Part =
  { text: string } | { fileData: { fileUri: string; mimeType: string } };

export type Usage = { inputTokens: number; outputTokens: number };

export type GenerateResult = {
  /** Concatenated text parts (thought parts excluded). */
  text: string;
  /** Raw candidate parts, for model-specific fields (audioTranscription). */
  parts: Record<string, unknown>[];
  finishReason: string | null;
  usage: Usage;
};

export async function generateContent(
  model: string,
  body: {
    systemInstruction?: { parts: { text: string }[] };
    contents: { role?: "user"; parts: Part[] }[];
    generationConfig?: Record<string, unknown>;
  },
): Promise<GenerateResult> {
  const response = await fetch(
    `${BASE}/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: "POST",
      headers: headers({ "Content-Type": "application/json" }),
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    },
  );
  if (!response.ok) throw await failure(response, `${model} call`);
  const json = (await response.json()) as {
    candidates?: {
      content?: { parts?: Record<string, unknown>[] };
      finishReason?: string;
    }[];
    usageMetadata?: {
      promptTokenCount?: number;
      candidatesTokenCount?: number;
      thoughtsTokenCount?: number;
    };
  };
  const candidate = json.candidates?.[0];
  const parts = candidate?.content?.parts ?? [];
  const text = parts
    .filter((p) => typeof p.text === "string" && p.thought !== true)
    .map((p) => p.text as string)
    .join("");
  const usage = json.usageMetadata ?? {};
  return {
    text,
    parts,
    finishReason: candidate?.finishReason ?? null,
    usage: {
      inputTokens: usage.promptTokenCount ?? 0,
      outputTokens:
        (usage.candidatesTokenCount ?? 0) + (usage.thoughtsTokenCount ?? 0),
    },
  };
}

/** Gemini's name for a type the phone records under another name. */
export function geminiMimeType(mime: string): string | null {
  const known: Record<string, string> = {
    "video/quicktime": "video/mov",
    "video/mp4": "video/mp4",
    "video/3gpp": "video/3gpp",
    "image/jpeg": "image/jpeg",
    "image/png": "image/png",
    "image/heic": "image/heic",
    "image/heif": "image/heif",
    "image/webp": "image/webp",
    "audio/mp4": "audio/mp4",
    "audio/x-m4a": "audio/mp4",
    "audio/aac": "audio/aac",
    "audio/mpeg": "audio/mpeg",
    "audio/wav": "audio/wav",
    "audio/ogg": "audio/ogg",
  };
  return known[mime.toLowerCase()] ?? null;
}
