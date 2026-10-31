import { analysisModel, generateContent } from "@/server/gemini";
import { withAgentRun } from "@/server/ai-monitoring";
import { DOCUMENT_RESPONSE_SCHEMA, type DocumentDeps } from "@/server/guidance/documents";
import { drizzleGuidanceStore } from "@/server/guidance/drizzle-store";
import type { GuidanceDeps } from "@/server/guidance/pipeline";
import { GUIDANCE_RESPONSE_SCHEMA } from "@/server/guidance/prompt";
import { researchTopic } from "@/server/guidance/research";
import type { GuidanceServiceDeps } from "@/server/guidance/service";
import { billingDeps } from "@/server/billing/live";
import { authorizeOperation, settleOperation } from "@/server/billing/service";
import { fetchPage } from "@/server/guidance/verify";
import { drizzleStore } from "@/server/incidents/drizzle-store";
import { inngest } from "@/server/inngest/client";
import { googleProvider } from "@/server/places/google";
import { osmProvider } from "@/server/places/osm";
import type { PlacesProvider } from "@/server/places/provider";
import { routingProvider } from "@/server/places/routing";

// Guidance's real dependencies: Neon, Gemini (plan and documents, text
// only; live research with Google Search grounding) and a places provider.

/** Plans and documents are text-only: the analysis model, thinking low. */
export function guidanceModel() {
  return process.env.GEMINI_GUIDANCE_MODEL?.trim() || analysisModel();
}

/** Live legal research: Gemini with Google Search and URL context. */
export function researchModel() {
  return process.env.GEMINI_RESEARCH_MODEL?.trim() || guidanceModel();
}

export function placesProvider(): PlacesProvider {
  const key = process.env.GOOGLE_PLACES_API_KEY?.trim();
  return key ? googleProvider(key) : osmProvider;
}

async function generateJson(
  agent: string,
  model: string,
  schema: object,
  request: { systemInstruction: string; prompt: string },
) {
  return withAgentRun(agent, { model }, async () => {
    const result = await generateContent(model, {
      systemInstruction: { parts: [{ text: request.systemInstruction }] },
      contents: [{ role: "user", parts: [{ text: request.prompt }] }],
      generationConfig: {
        responseMimeType: "application/json",
        responseJsonSchema: schema,
        thinkingConfig: { thinkingLevel: "low" },
        maxOutputTokens: 16_384,
      },
    });
    return {
      text: result.text,
      finishReason: result.finishReason,
      usage: result.usage,
    };
  });
}

export function guidanceDeps(): GuidanceDeps {
  const plan = guidanceModel();
  const research = researchModel();
  return {
    store: drizzleGuidanceStore,
    incidents: drizzleStore,
    models: { plan, research },
    research: (request) => researchTopic(research, request),
    fetchPage,
    compose: (request) =>
      generateJson("guidance-plan", plan, GUIDANCE_RESPONSE_SCHEMA, request),
    now: () => new Date(),
  };
}

export function documentDeps(): DocumentDeps {
  const model = guidanceModel();
  return {
    store: drizzleGuidanceStore,
    incidents: drizzleStore,
    model,
    write: (request) =>
      generateJson("guided-document", model, DOCUMENT_RESPONSE_SCHEMA, request),
    now: () => new Date(),
  };
}

export function guidanceServiceDeps(): GuidanceServiceDeps {
  return {
    store: drizzleGuidanceStore,
    incidents: drizzleStore,
    queue: {
      async send(event) {
        await inngest.send(event);
      },
    },
    places: placesProvider(),
    routing: routingProvider(),
    billing: {
      authorize: (input) => authorizeOperation(billingDeps(), input),
      async release(chargeId, reason) {
        await settleOperation(billingDeps(), chargeId, { success: false, reason });
      },
    },
    now: () => new Date(),
  };
}
