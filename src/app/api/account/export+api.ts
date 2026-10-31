import { exportAccount } from "@/server/account-export";
import { authenticate } from "@/server/auth";
import { LIMITS, rateLimited } from "@/server/rate-limit";
import { withSentry } from "@/server/sentry";

// "Download my data": everything the server holds about the signed-in
// person (src/server/account-export.ts). Their own data only.

export const GET = withSentry(
  "/api/account/export",
  async (request: Request) => {
    const auth = await authenticate(request);
    if (!auth.ok) return auth.response;
    const limited = await rateLimited(LIMITS.export, auth.userId);
    if (limited) return limited;
    return Response.json(await exportAccount(auth.userId), {
      headers: { "Cache-Control": "no-store" },
    });
  },
);
