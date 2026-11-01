import * as Sentry from "@sentry/node";

import {
  buildPaymentScope,
  isUserCancelledPurchase,
  type PaymentErrorContext,
} from "@/lib/sentry/payment-tags";
import { refuseOutdatedApp } from "@/server/app-version";

// API routes have no shared entry point, so every server helper calls this first.
export function ensureSentry() {
  if (Sentry.getClient()) return;

  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.SENTRY_ENVIRONMENT ?? process.env.NODE_ENV,
    // AI analysis is the core product; keep every trace until volume says otherwise.
    tracesSampleRate: 1.0,
    dataCollection: {
      userInfo: false,
      httpBodies: [],
      // Gemini prompts and outputs contain incident content: keep tokens/latency only.
      genAI: { inputs: false, outputs: false },
    },
  });
}

type RouteHandler = (
  request: Request,
  ...rest: never[]
) => Response | Promise<Response>;

// Wraps an Expo Router API route handler: one transaction per request, continued from
// the app's trace headers, with unhandled errors captured. Every route goes
// through here, so builds older than MIN_APP_VERSION are refused here too.
export function withSentry<H extends RouteHandler>(
  route: string,
  handler: H,
): H {
  return (async (request: Request, ...rest: never[]) => {
    const outdated = refuseOutdatedApp(request);
    if (outdated) return outdated;
    ensureSentry();
    return Sentry.withIsolationScope(() =>
      Sentry.continueTrace(
        {
          sentryTrace: request.headers.get("sentry-trace") ?? undefined,
          baggage: request.headers.get("baggage") ?? undefined,
        },
        () =>
          Sentry.startSpan(
            {
              name: `${request.method} ${route}`,
              op: "http.server",
              forceTransaction: true,
              attributes: {
                "http.request.method": request.method,
                "http.route": route,
              },
            },
            async (span) => {
              try {
                const response = await handler(request, ...rest);
                span.setAttribute("http.response.status_code", response.status);
                return response;
              } catch (error) {
                Sentry.captureException(error, {
                  tags: { "http.route": route },
                });
                throw error;
              }
            },
          ),
      ),
    );
  }) as H;
}

export function setSentryUser(userId: string | null) {
  ensureSentry();
  Sentry.setUser(userId ? { id: userId } : null);
}

export function capturePaymentError(
  error: unknown,
  context: PaymentErrorContext,
) {
  if (isUserCancelledPurchase(error)) return undefined;
  ensureSentry();
  return Sentry.captureException(error, buildPaymentScope(error, context));
}

export { Sentry };
