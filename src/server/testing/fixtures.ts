import type {
  EvidenceManifestItem,
  SubmissionRequest,
} from "@/lib/incidents/submission";
import type { PipelineDeps, StepRunner } from "@/server/analysis/pipeline";
import type { Part } from "@/server/gemini";
import {
  chargeIdOf,
  type AuthorizeInput,
  type AuthorizeResult,
} from "@/server/billing/service";
import {
  confirmUpload,
  evidenceFileName,
  evidenceFolder,
  prepareSubmission,
  startAnalysis,
  type ServiceDeps,
} from "@/server/incidents/service";
import { encryptedSize, toBase64 } from "@/lib/vault/format";
import { memoryStore, type MemoryStore } from "@/server/testing/memory-store";
import { grantSealer } from "@/server/vault/grants";

// Fakes for the incident service and the analysis pipeline: no network, no
// paid AI calls.

export const NOW = new Date("2026-10-29T12:00:00.000Z");
export const sha = (n: number) => n.toString(16).padStart(64, "0");
/** The server's grant key, in tests. */
export const TEST_GRANT_KEY = new Uint8Array(32).fill(7);
/** A file's data key, in tests: derived from its id. */
export const testDataKey = (evidenceId: string) =>
  new Uint8Array(32).fill(evidenceId.charCodeAt(0));

export type FakeServiceDeps = ServiceDeps & {
  store: MemoryStore;
  /** Files "stored in ImageKit", by file id. */
  files: Map<
    string,
    { filePath: string; size: number; isPrivateFile: boolean }
  >;
  sent: { id: string; name: string; data: Record<string, unknown> }[];
  deletedFiles: string[];
  queueDown: boolean;
  /** What the fake billing answers (paid by default). */
  billingAnswer: AuthorizeResult["kind"];
  authorized: AuthorizeInput[];
  released: { chargeId: string; reason: string }[];
};

export function serviceDeps(
  store: MemoryStore = memoryStore(),
): FakeServiceDeps {
  const deps: FakeServiceDeps = {
    store,
    files: new Map(),
    sent: [],
    deletedFiles: [],
    queueDown: false,
    billingAnswer: "ok",
    authorized: [],
    released: [],
    grants: grantSealer(TEST_GRANT_KEY),
    billing: {
      async authorize(input) {
        deps.authorized.push(input);
        const chargeId = chargeIdOf(input.incidentId, input.version);
        if (deps.billingAnswer === "payment_required") {
          return {
            kind: "payment_required",
            body: {
              error: "payment_required",
              reason: "subscription_required",
              cost: 1,
              available: 0,
              nextResetAt: null,
            },
          };
        }
        if (deps.billingAnswer === "cost_changed") {
          return { kind: "cost_changed", body: { error: "cost_changed", cost: 2 } };
        }
        return { kind: "ok", chargeId, funding: "credits", cost: 1 };
      },
      async release(chargeId, reason) {
        deps.released.push({ chargeId, reason });
      },
    },
    storage: {
      async signUpload(folder, fileName) {
        return {
          url: "https://upload.test/v2",
          fields: { folder, fileName, token: "jwt" },
        };
      },
      async fileDetails(fileId) {
        return deps.files.get(fileId) ?? null;
      },
      async deleteFile(fileId) {
        deps.deletedFiles.push(fileId);
      },
    },
    queue: {
      async send(event) {
        if (deps.queueDown) throw new Error("queue down");
        // Inngest drops a second event with the same id.
        if (!deps.sent.some((e) => e.id === event.id)) deps.sent.push(event);
      },
    },
    now: () => NOW,
  };
  return deps;
}

export function evidenceItem(
  kind: EvidenceManifestItem["kind"],
  overrides: Partial<EvidenceManifestItem> = {},
): EvidenceManifestItem {
  const base: Record<
    EvidenceManifestItem["kind"],
    Partial<EvidenceManifestItem>
  > = {
    video: {
      mime: "video/quicktime",
      durationMs: 30_000,
      width: 1280,
      height: 720,
      hasAudio: true,
    },
    photo: {
      mime: "image/jpeg",
      durationMs: null,
      width: 3024,
      height: 4032,
      hasAudio: null,
    },
    voice: {
      mime: "audio/mp4",
      durationMs: 12_000,
      width: null,
      height: null,
      hasAudio: true,
    },
  };
  const item = {
    id: crypto.randomUUID(),
    kind,
    sizeBytes: 1_000_000,
    sha256: sha(1),
    capturedAt: "2026-10-29T11:00:00.000Z",
    origin: "camera",
    durationMs: null,
    width: null,
    height: null,
    hasAudio: null,
    mime: "application/octet-stream",
    encryption: "chev1",
    cipherSha256: sha(2),
    keyId: "0123456789abcdef",
    wrappedKey: "A".repeat(80),
    ...base[kind],
    ...overrides,
  } as EvidenceManifestItem & { cipherSize?: number };
  return { ...item, cipherSize: overrides.cipherSize ?? encryptedSize(item.sizeBytes) };
}

export function submission(
  evidence: EvidenceManifestItem[],
  overrides: Partial<SubmissionRequest> = {},
): SubmissionRequest {
  return {
    incidentId: crypto.randomUUID(),
    type: "accident",
    description: "A white van hit my car at the roundabout.",
    occurredAt: "2026-10-29T11:00:00.000Z",
    city: "Casablanca",
    language: "en",
    regionHints: { gps: null, timeZone: "Africa/Casablanca", locale: "MA" },
    evidence,
    ...overrides,
  };
}

/** Prepare → upload every file → confirm → start. Returns the version. */
export async function submitAndStart(
  deps: FakeServiceDeps,
  userId: string,
  request: SubmissionRequest,
): Promise<number> {
  const prepared = await prepareSubmission(deps, userId, null, request);
  if (prepared.status !== 200) throw new Error(`prepare ${prepared.status}`);
  for (const item of request.evidence) {
    const fileId = `file${item.id.replace(/-/g, "").slice(0, 16)}`;
    deps.files.set(fileId, {
      filePath: `${evidenceFolder(userId, request.incidentId)}/${evidenceFileName(item.id, item.mime)}`,
      size: item.cipherSize,
      isPrivateFile: true,
    });
    const confirmed = await confirmUpload(deps, userId, request.incidentId, {
      evidenceId: item.id,
      fileId,
    });
    if (confirmed.status !== 200)
      throw new Error(`confirm ${confirmed.status}`);
  }
  const started = await startAnalysis(
    deps,
    userId,
    request.incidentId,
    startBody(request.evidence),
  );
  if (started.status !== 202) throw new Error(`start ${started.status}`);
  return (started.body as { version: number }).version;
}

/** The analyze request: every file's data key. */
export function startBody(evidence: { id: string }[]) {
  return {
    keys: evidence.map((e) => ({
      evidenceId: e.id,
      key: toBase64(testDataKey(e.id)),
    })),
  };
}

export type FakeAi = PipelineDeps & {
  calls: {
    prepare: string[];
    transcribe: number;
    screen: number;
    analyze: number;
    released: number[];
  };
  lastRequest: { systemInstruction: string; parts: Part[] } | null;
};

/** Pipeline deps whose model answers are given by the test. */
export function fakeAi(
  store: MemoryStore,
  answer: () => unknown,
  options: {
    words?: { word: string; startOffset: string; endOffset: string }[];
    failPrepare?: (id: string) => Error | null;
    failTranscribe?: boolean;
    failAnalyze?: Error;
    /** The screening's answer; by default every file is relevant. */
    screen?: (labels: string[]) => unknown;
    failScreen?: boolean;
  } = {},
): FakeAi {
  const ai: FakeAi = {
    store,
    models: {
      analysis: "gemini-3.8-flash",
      transcribe: "gemini-3.5-transcribe",
      screen: "gemini-3.8-flash",
    },
    now: () => NOW,
    calls: { prepare: [], transcribe: 0, screen: 0, analyze: 0, released: [] },
    lastRequest: null,
    async prepareFile(e, run) {
      ai.calls.prepare.push(e.id);
      // Like the live one: no grant for this run, nothing can be read.
      const sealed = await store.getKeyGrant(
        run.incidentId,
        run.version,
        e.id,
        NOW.toISOString(),
      );
      if (!sealed) throw new Error("Evidence key not available");
      const failure = options.failPrepare?.(e.id);
      if (failure) throw failure;
      return {
        name: `files/${e.id}`,
        uri: `https://gemini.test/${e.id}`,
        mimeType: e.mime,
        expiresAt: null,
      };
    },
    async release({ incidentId, version }) {
      ai.calls.released.push(version);
      await store.deleteKeyGrants({ incidentId, version });
    },
    async transcribe() {
      ai.calls.transcribe++;
      if (options.failTranscribe) throw new Error("transcribe down");
      return {
        parts: [{ audioTranscription: { words: options.words ?? [] } }],
        usage: { inputTokens: 10, outputTokens: 5 },
      };
    },
    async screen(request) {
      ai.calls.screen++;
      if (options.failScreen) throw new Error("screen down");
      // Labels as the prompt introduces them ("E1:" before each file).
      const labels = request.parts.flatMap((p) =>
        "text" in p && /^E\d+:$/.test(p.text) ? [p.text.slice(0, -1)] : [],
      );
      const value = options.screen
        ? options.screen(labels)
        : {
            files: labels.map((evidenceRef) => ({
              evidenceRef,
              verdict: "relevant",
              confidence: "high",
            })),
          };
      return {
        text: typeof value === "string" ? value : JSON.stringify(value),
        finishReason: "STOP",
        usage: { inputTokens: 100, outputTokens: 20 },
      };
    },
    async analyze(request) {
      ai.calls.analyze++;
      ai.lastRequest = request;
      if (options.failAnalyze) throw options.failAnalyze;
      const value = answer();
      return {
        text: typeof value === "string" ? value : JSON.stringify(value),
        finishReason: "STOP",
        usage: { inputTokens: 1000, outputTokens: 200 },
      };
    },
  };
  return ai;
}

/** Runs steps directly (no memoisation). */
export const direct: StepRunner = (_id, fn) => fn();

/**
 * Like Inngest: a finished step's result is replayed, never re-run; a step
 * that throws is retried (up to `retries` times) before the error surfaces.
 */
export function memoizing(
  retries = 0,
): StepRunner & { results: Map<string, unknown> } {
  const results = new Map<string, unknown>();
  const run = (async (id: string, fn: () => Promise<unknown>) => {
    if (results.has(id)) return structuredClone(results.get(id));
    let lastError: unknown;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const value = await fn();
        results.set(id, structuredClone(value));
        return value;
      } catch (error) {
        lastError = error;
      }
    }
    throw lastError;
  }) as StepRunner & { results: Map<string, unknown> };
  run.results = results;
  return run;
}

/** A model answer with one finding per given evidence label. */
export function modelAnswer(overrides: Record<string, unknown> = {}) {
  return {
    summary:
      "A white van and a grey car are seen stopped close together at a roundabout.",
    category: {
      value: "accident",
      confidence: "medium",
      reason: "Two vehicles in contact.",
    },
    evidenceQuality: "good",
    observations: [],
    transcripts: [],
    userAccount: {
      summary: "The person says a van hit their car.",
      conflicts: [],
      voiceNoteTranslations: [],
    },
    interpretations: [],
    missingInformation: [],
    limitations: [],
    followUpQuestions: [],
    ...overrides,
  };
}
