import { ensureSentry, Sentry } from "./sentry";

// Wrap the Gemini client once where it is created:
//   const gemini = instrumentGemini(new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY }));
// Every generateContent / chat call then becomes a gen_ai span with model, tokens, and latency.
// Metro bundles API routes, so the require-time auto-instrumentation can't patch @google/genai.
export function instrumentGemini<T extends object>(client: T): T {
  ensureSentry();
  return Sentry.instrumentGoogleGenAIClient(client, {
    recordInputs: false,
    recordOutputs: false,
  });
}

interface AgentRunOptions {
  model: string;
  /** The provider, as Sentry names it. Defaults to Gemini. */
  system?: "gcp.gemini" | "openai";
  // Opaque id only (incident UUID): it's used as a URL segment in Sentry Conversations.
  conversationId?: string;
}

// Parent span for one agent run (e.g. incident analysis, follow-up questions, report).
// The Gemini calls and tool spans made inside `run` nest under it in the AI Agents view.
export function withAgentRun<T>(
  agentName: string,
  { model, system = "gcp.gemini", conversationId }: AgentRunOptions,
  run: () => Promise<T>,
): Promise<T> {
  ensureSentry();
  if (conversationId) Sentry.setConversationId(conversationId);

  return Sentry.startSpan(
    {
      op: "gen_ai.invoke_agent",
      name: `invoke_agent ${agentName}`,
      attributes: {
        "gen_ai.operation.name": "invoke_agent",
        "gen_ai.agent.name": agentName,
        "gen_ai.request.model": model,
        "gen_ai.system": system,
        ...(conversationId ? { "gen_ai.conversation.id": conversationId } : {}),
      },
    },
    run,
  );
}

// Span for a tool the agent runs (KB lookup, ImageKit signed URL, etc.).
// Tool input/output is not recorded, for the same privacy reason as prompts.
export function withAgentTool<T>(
  toolName: string,
  run: () => Promise<T>,
): Promise<T> {
  return Sentry.startSpan(
    {
      op: "gen_ai.execute_tool",
      name: `execute_tool ${toolName}`,
      attributes: {
        "gen_ai.operation.name": "execute_tool",
        "gen_ai.tool.name": toolName,
        "gen_ai.tool.type": "function",
      },
    },
    run,
  );
}
