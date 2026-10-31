import { accountEmail } from "@/server/account";
import { authenticate } from "@/server/auth";
import { sendEmail } from "@/server/email/resend";
import { serverEnv } from "@/server/env";
import { drizzleStore } from "@/server/incidents/drizzle-store";
import { sendReportByEmail } from "@/server/incidents/report-email-service";
import { withSentry } from "@/server/sentry";

// Email the report (PDF made on the device) to the owner or one address
// they choose. Rules and limits: src/server/incidents/report-email-service.ts.

export const POST = withSentry(
  "/api/incidents/[id]/email",
  async (request: Request, { id }: Record<string, string>) => {
    const auth = await authenticate(request);
    if (!auth.ok) return auth.response;
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json({ error: "invalid" }, { status: 400 });
    }
    const result = await sendReportByEmail(
      {
        store: drizzleStore,
        mailer: { send: sendEmail },
        accountEmail,
        assetsEndpoint: serverEnv("IMAGEKIT_URL_ENDPOINT"),
        now: () => new Date(),
        newId: () => crypto.randomUUID(),
      },
      auth.userId,
      id,
      body,
    );
    return Response.json(result.body, { status: result.status });
  },
);
