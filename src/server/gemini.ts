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

/**
 * How long a request may wait for the first byte. Expo's dev server swaps
 * `fetch` for a shim (fetch-nodeshim) that gives up after 30 s without a
 * response, ignoring the abort signal; a grounded call (search, then read
 * pages, then answer) often takes longer. Standard fetch ignores this
 * option: the abort signals set the real limits.
 */
const waitFor = (ms: number) => ({ connectTimeout: ms }) as RequestInit;

/** Multimodal analysis (video, photos, audio, text). */
export function analysisModel() {
  return process.env.GEMINI_ANALYSIS_MODEL?.trim() || "gemini-3.8-flash";
}

/**
 * The fast relevance check before the analysis (analysis/screen.ts). The
 * analysis model by default: with minimal thinking, low media resolution
 * and a few enums back, it answers in seconds.
 */
export function screenModel() {
  return process.env.GEMINI_SCREEN_MODEL?.trim() || analysisModel();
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
    ...waitFor(TIMEOUT_MS),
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
    ...waitFor(UPLOAD_TIMEOUT_MS),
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
      ...waitFor(TIMEOUT_MS),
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
    ...waitFor(TIMEOUT_MS),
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
    ...waitFor(TIMEOUT_MS),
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

/**
 * What Google Search grounding and URL context did during the call (live
 * spike: only present without a JSON response mode). `results` are the
 * search results (their links are Google redirects, `title` usually the
 * site); `domains` the sites among them; `retrieved` the real pages URL
 * context read.
 */
export type Grounding = {
  queries: string[];
  results: { redirect: string; title: string | null }[];
  domains: string[];
  retrieved: { url: string; ok: boolean }[];
};

export type GenerateResult = {
  /** Concatenated text parts (thought parts excluded). */
  text: string;
  /** Raw candidate parts, for model-specific fields (audioTranscription). */
  parts: Record<string, unknown>[];
  finishReason: string | null;
  usage: Usage;
  grounding: Grounding;
};

/** Live Google Search and page reading, Gemini's built-in tools. */
export const SEARCH_TOOLS = [{ googleSearch: {} }, { urlContext: {} }];

const REDIRECT_HOST = "vertexaisearch.cloud.google.com";

function readGrounding(candidate: {
  groundingMetadata?: {
    webSearchQueries?: string[];
    groundingChunks?: { web?: { uri?: string; title?: string } }[];
  };
  urlContextMetadata?: {
    urlMetadata?: { retrievedUrl?: string; urlRetrievalStatus?: string }[];
  };
} | undefined): Grounding {
  const meta = candidate?.groundingMetadata;
  const queries = (meta?.webSearchQueries ?? []).filter(
    (q) => typeof q === "string" && q.trim(),
  );
  const domains = new Set<string>();
  const results: Grounding["results"] = [];
  for (const chunk of meta?.groundingChunks ?? []) {
    // The title is usually the result's domain; the uri a redirect to it.
    const raw = chunk.web?.title?.trim() || null;
    const title = raw?.toLowerCase();
    if (title && /^[a-z0-9.-]+\.[a-z]{2,}$/.test(title)) domains.add(title);
    const uri = chunk.web?.uri;
    if (uri && !results.some((r) => r.redirect === uri)) {
      results.push({ redirect: uri, title: raw });
    }
  }
  const retrieved: Grounding["retrieved"] = [];
  for (const item of candidate?.urlContextMetadata?.urlMetadata ?? []) {
    const url = item.retrievedUrl;
    if (!url) continue;
    let host: string;
    try {
      host = new URL(url).hostname.toLowerCase();
    } catch {
      continue;
    }
    if (host === REDIRECT_HOST) continue;
    retrieved.push({
      url,
      ok: item.urlRetrievalStatus === "URL_RETRIEVAL_STATUS_SUCCESS",
    });
  }
  return { queries, results, domains: [...domains], retrieved };
}

export async function generateContent(
  model: string,
  body: {
    systemInstruction?: { parts: { text: string }[] };
    contents: { role?: "user"; parts: Part[] }[];
    generationConfig?: Record<string, unknown>;
    tools?: Record<string, unknown>[];
  },
  options: { timeoutMs?: number } = {},
): Promise<GenerateResult> {
  const timeoutMs = options.timeoutMs ?? TIMEOUT_MS;
  const response = await fetch(
    `${BASE}/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: "POST",
      headers: headers({ "Content-Type": "application/json" }),
      body: JSON.stringify(body),
      ...waitFor(timeoutMs),
      signal: AbortSignal.timeout(timeoutMs),
    },
  );
  if (!response.ok) throw await failure(response, `${model} call`);
  const json = (await response.json()) as {
    candidates?: (Parameters<typeof readGrounding>[0] & {
      content?: { parts?: Record<string, unknown>[] };
      finishReason?: string;
    })[];
    usageMetadata?: {
      promptTokenCount?: number;
      candidatesTokenCount?: number;
      thoughtsTokenCount?: number;
      /** Search results and pages read by the built-in tools. */
      toolUsePromptTokenCount?: number;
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
      inputTokens:
        (usage.promptTokenCount ?? 0) + (usage.toolUsePromptTokenCount ?? 0),
      outputTokens:
        (usage.candidatesTokenCount ?? 0) + (usage.thoughtsTokenCount ?? 0),
    },
    grounding: readGrounding(candidate),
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
