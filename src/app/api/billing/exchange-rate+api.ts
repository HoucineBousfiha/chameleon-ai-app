import { exchangeRate, isCurrencyCode } from "@/server/billing/exchange-rates";
import { clientIp, LIMITS, rateLimited } from "@/server/rate-limit";
import { withSentry } from "@/server/sentry";

// One currency pair's rate, for the estimate next to a store price. Public,
// like the catalog: the first-launch paywall shows prices before there's an
// account. Nothing about anyone here.

export const GET = withSentry("/api/billing/exchange-rate", async (request: Request) => {
  const limited = await rateLimited(LIMITS.billingExchangeRate, clientIp(request.headers));
  if (limited) return limited;
  const params = new URL(request.url).searchParams;
  const from = params.get("from");
  const to = params.get("to");
  if (!isCurrencyCode(from) || !isCurrencyCode(to)) {
    return Response.json({ error: "invalid_currency" }, { status: 400 });
  }
  const rate = await exchangeRate(from, to);
  if (!rate) return Response.json({ error: "rate_unavailable" }, { status: 503 });
  return Response.json(rate);
});
