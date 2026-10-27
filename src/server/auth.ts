import { verifyToken } from "@clerk/backend";

import { serverEnv } from "@/server/env";

// Every API route that acts for a person calls this first (PLAN.md Phase 3:
// "verify Clerk session token in every API route"). The app sends its Clerk
// session token as `Authorization: Bearer <token>`; the signature, expiry and
// issuer are checked against the Clerk instance before anything else runs.

export type AuthResult =
  | { ok: true; userId: string; sessionId: string | null }
  | { ok: false; response: Response };

export async function authenticate(request: Request): Promise<AuthResult> {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) {
    return { ok: false, response: unauthorized() };
  }
  // Read outside the try: a misconfigured server is a 500 (logged), not a
  // 401 that the app would read as "your session is invalid".
  const secretKey = serverEnv("CLERK_SECRET_KEY");
  try {
    const payload = await verifyToken(token, { secretKey });
    if (!payload.sub) return { ok: false, response: unauthorized() };
    return {
      ok: true,
      userId: payload.sub,
      sessionId: typeof payload.sid === "string" ? payload.sid : null,
    };
  } catch {
    // Expired, tampered or from another instance: same answer, no details.
    return { ok: false, response: unauthorized() };
  }
}

function unauthorized() {
  return Response.json({ error: "Unauthorized" }, { status: 401 });
}
