/// <reference types="node" />
// Sets up RevenueCat's Test Store for development, through the REST API v2:
// the five products, the `premium` entitlement, the `default` offering
// (weekly + annual) and the `credits` offering (three packs), and the
// webhook to this backend. Safe to run again: whatever already exists is
// kept and only what's missing is created. Prints the plan first; changes
// nothing without --apply.
//
//   npm run revenuecat:setup             # what would be done
//   npm run revenuecat:setup -- --apply  # do it
//   npm run revenuecat:check -- user_…   # what RevenueCat says about one account
//
// Needs in .env: REVENUECAT_PROJECT_ID, REVENUECAT_V2_API_KEY (a v2 secret
// key with read/write on project configuration; used only by this script),
// and for the webhook API_ORIGIN + REVENUECAT_WEBHOOK_AUTH. The Test Store
// itself, product prices and the paywall design are set in the dashboard
// (docs/revenuecat-test-store.md).

const API = "https://api.revenuecat.com/v2";

type Product = {
  storeIdentifier: string;
  type: "subscription" | "consumable";
  displayName: string;
  title: string;
  duration?: "P1W" | "P1Y";
};

// Must match src/server/billing/config.ts.
const PRODUCTS: Product[] = [
  { storeIdentifier: "chameleon_weekly", type: "subscription", displayName: "Weekly", title: "Chameleon AI Weekly", duration: "P1W" },
  { storeIdentifier: "chameleon_yearly", type: "subscription", displayName: "Yearly", title: "Chameleon AI Yearly", duration: "P1Y" },
  { storeIdentifier: "credits_small", type: "consumable", displayName: "15 AI credits", title: "15 AI credits" },
  { storeIdentifier: "credits_medium", type: "consumable", displayName: "45 AI credits", title: "45 AI credits" },
  { storeIdentifier: "credits_large", type: "consumable", displayName: "110 AI credits", title: "110 AI credits" },
];
const ENTITLEMENT = { lookupKey: "premium", displayName: "Premium", products: ["chameleon_weekly", "chameleon_yearly"] };
const OFFERINGS = [
  {
    lookupKey: "default",
    displayName: "Plans",
    current: true,
    packages: [
      { lookupKey: "$rc_weekly", displayName: "Weekly", product: "chameleon_weekly" },
      { lookupKey: "$rc_annual", displayName: "Yearly", product: "chameleon_yearly" },
    ],
  },
  {
    lookupKey: "credits",
    displayName: "AI credit packs",
    current: false,
    packages: [
      { lookupKey: "credits_small", displayName: "15 AI credits", product: "credits_small" },
      { lookupKey: "credits_medium", displayName: "45 AI credits", product: "credits_medium" },
      { lookupKey: "credits_large", displayName: "110 AI credits", product: "credits_large" },
    ],
  },
];

const apply = process.argv.includes("--apply");

function env(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    console.error(`Missing ${name} in .env (see docs/revenuecat-test-store.md).`);
    process.exit(1);
  }
  return value;
}

type Item = Record<string, unknown> & { id: string };

async function call(method: "GET" | "POST", path: string, body?: unknown): Promise<Record<string, unknown>> {
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(`${API}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${env("REVENUECAT_V2_API_KEY")}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    // Project configuration allows 60 requests a minute.
    if (response.status === 429 && attempt < 5) {
      const wait = Number(response.headers.get("retry-after") ?? "5");
      await new Promise((r) => setTimeout(r, wait * 1000));
      continue;
    }
    const text = await response.text();
    const json = text ? (JSON.parse(text) as Record<string, unknown>) : {};
    if (!response.ok) {
      const error = new Error(`${method} ${path} → ${response.status}: ${text}`);
      (error as Error & { status?: number }).status = response.status;
      throw error;
    }
    return json;
  }
}

async function list(path: string): Promise<Item[]> {
  const items: Item[] = [];
  let next: string | null = `${path}${path.includes("?") ? "&" : "?"}limit=100`;
  while (next) {
    const page = await call("GET", next);
    items.push(...((page.items as Item[]) ?? []));
    const nextPage = page.next_page as string | null | undefined;
    next = nextPage ? nextPage.replace(/^.*\/v2/, "") : null;
  }
  return items;
}

/** Attaching twice is refused by the API: that counts as done. */
async function attach(path: string, body: unknown, label: string) {
  if (!apply) return console.log(`  would attach ${label}`);
  try {
    await call("POST", path, body);
    console.log(`  attached ${label}`);
  } catch (error) {
    const status = (error as { status?: number }).status;
    if (status === 409 || (status === 400 && /already/i.test(String(error)))) {
      console.log(`  ${label} already attached`);
    } else {
      throw error;
    }
  }
}

async function setup() {
  const project = env("REVENUECAT_PROJECT_ID");
  const base = `/projects/${project}`;
  console.log(apply ? "Applying RevenueCat Test Store setup…\n" : "Dry run (add --apply to make changes)\n");

  const apps = await list(`${base}/apps`);
  const testStore = apps.find((a) => a.type === "test_store");
  if (!testStore) {
    console.error(
      "No Test Store app in this project. Create it in the dashboard first: Apps & providers → Test configuration.",
    );
    process.exit(1);
  }
  console.log(`Test Store app: ${testStore.id}`);

  // Products
  const existing = await list(`${base}/products?app_id=${testStore.id}`);
  const productIds = new Map<string, string>();
  for (const p of PRODUCTS) {
    const found = existing.find((e) => e.store_identifier === p.storeIdentifier);
    if (found) {
      productIds.set(p.storeIdentifier, found.id);
      console.log(`product ${p.storeIdentifier}: exists`);
      continue;
    }
    if (!apply) {
      console.log(`product ${p.storeIdentifier}: would create (${p.type}${p.duration ? `, ${p.duration}` : ""})`);
      continue;
    }
    const created = await call("POST", `${base}/products`, {
      store_identifier: p.storeIdentifier,
      app_id: testStore.id,
      type: p.type,
      display_name: p.displayName,
      title: p.title,
      ...(p.duration && { subscription: { duration: p.duration } }),
    });
    productIds.set(p.storeIdentifier, created.id as string);
    console.log(`product ${p.storeIdentifier}: created`);
  }

  // Entitlement
  const entitlements = await list(`${base}/entitlements`);
  let entitlement = entitlements.find((e) => e.lookup_key === ENTITLEMENT.lookupKey);
  if (!entitlement && apply) {
    entitlement = (await call("POST", `${base}/entitlements`, {
      lookup_key: ENTITLEMENT.lookupKey,
      display_name: ENTITLEMENT.displayName,
    })) as Item;
    console.log(`entitlement ${ENTITLEMENT.lookupKey}: created`);
  } else {
    console.log(`entitlement ${ENTITLEMENT.lookupKey}: ${entitlement ? "exists" : "would create"}`);
  }
  const subscriptionIds = ENTITLEMENT.products.map((id) => productIds.get(id)).filter(Boolean) as string[];
  if (entitlement && subscriptionIds.length) {
    await attach(
      `${base}/entitlements/${entitlement.id}/actions/attach_products`,
      { product_ids: subscriptionIds },
      `weekly + yearly → ${ENTITLEMENT.lookupKey}`,
    );
  }

  // Offerings and packages
  const offerings = await list(`${base}/offerings`);
  for (const o of OFFERINGS) {
    let offering = offerings.find((e) => e.lookup_key === o.lookupKey);
    if (!offering && apply) {
      offering = (await call("POST", `${base}/offerings`, {
        lookup_key: o.lookupKey,
        display_name: o.displayName,
      })) as Item;
      console.log(`offering ${o.lookupKey}: created`);
    } else {
      console.log(`offering ${o.lookupKey}: ${offering ? "exists" : "would create"}`);
    }
    if (!offering) continue;
    if (o.current && offering.is_current !== true) {
      if (apply) await call("POST", `${base}/offerings/${offering.id}`, { is_current: true });
      console.log(`  ${apply ? "set" : "would set"} as current offering`);
    }
    const packages = await list(`${base}/offerings/${offering.id}/packages`);
    for (const [i, pkg] of o.packages.entries()) {
      let found = packages.find((e) => e.lookup_key === pkg.lookupKey);
      if (!found && apply) {
        found = (await call("POST", `${base}/offerings/${offering.id}/packages`, {
          lookup_key: pkg.lookupKey,
          display_name: pkg.displayName,
          position: i + 1,
        })) as Item;
        console.log(`  package ${pkg.lookupKey}: created`);
      } else {
        console.log(`  package ${pkg.lookupKey}: ${found ? "exists" : "would create"}`);
      }
      const productId = productIds.get(pkg.product);
      if (found && productId) {
        await attach(
          `${base}/packages/${found.id}/actions/attach_products`,
          { products: [{ product_id: productId, eligibility_criteria: "all" }] },
          `${pkg.product} → ${pkg.lookupKey}`,
        );
      }
    }
  }

  // Webhook to this backend (the dev tunnel in development).
  const origin = process.env.API_ORIGIN?.trim();
  const auth = process.env.REVENUECAT_WEBHOOK_AUTH?.trim();
  if (!origin || !auth) {
    console.log("\nwebhook: skipped (set API_ORIGIN and REVENUECAT_WEBHOOK_AUTH in .env)");
  } else {
    const url = `${origin.replace(/\/$/, "")}/api/webhooks/revenuecat`;
    const hooks = await list(`${base}/integrations/webhooks`);
    const hook = hooks.find((h) => h.url === url);
    if (hook) {
      console.log(`\nwebhook ${url}: exists`);
    } else if (!apply) {
      console.log(`\nwebhook ${url}: would create (all events, sandbox + production)`);
    } else {
      const created = await call("POST", `${base}/integrations/webhooks`, {
        name: "Chameleon AI backend",
        url,
        authorization_header: auth,
      });
      console.log(`\nwebhook ${url}: created`);
      if (typeof created.signing_secret === "string") {
        console.log(
          "  It has a signing secret: copy it from the dashboard (Integrations → Webhooks) into REVENUECAT_WEBHOOK_SIGNING_SECRET to check signatures too.",
        );
      }
    }
  }

  console.log(
    `\n${apply ? "Done." : "Nothing changed."} Still in the dashboard: each Test Store product's price, and the paywall for "default" (docs/revenuecat-test-store.md).`,
  );
}

/** What RevenueCat's API (v1, the one the server uses) returns for one account. */
async function check(userId: string) {
  const key = env("REVENUECAT_SECRET_API_KEY");
  const response = await fetch(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(userId)}`, {
    headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
  });
  if (!response.ok) {
    console.error(`RevenueCat answered ${response.status}: ${await response.text()}`);
    process.exit(1);
  }
  const { subscriber } = (await response.json()) as { subscriber: Record<string, unknown> };
  console.log(JSON.stringify(
    {
      entitlements: subscriber.entitlements,
      subscriptions: subscriber.subscriptions,
      non_subscriptions: subscriber.non_subscriptions,
      management_url: subscriber.management_url,
    },
    null,
    2,
  ));
}

const checkIndex = process.argv.indexOf("--check");
const run = checkIndex >= 0 ? check(process.argv[checkIndex + 1] ?? "") : setup();
run.catch((error) => {
  console.error(String(error instanceof Error ? error.message : error));
  process.exit(1);
});
