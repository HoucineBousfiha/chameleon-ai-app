// Region detection, server side.
// - research: finds a country's emergency numbers on the web, once per
//   country (not per install), and caches them in Neon for /api/region.
// - record: remembers each install's country for country-aware features.

import { sql } from "drizzle-orm";

import { REVIEWED_EMERGENCY_NUMBERS } from "@/lib/emergency";
import { inngest } from "@/server/inngest/client";
import {
  emergencyNumbersRequested,
  installRegionDetected,
} from "@/server/inngest/region-events";
import { db } from "@/server/db/client";
import { emergencyNumbers, installRegions } from "@/server/db/schema";
import {
  agreedNumbers,
  researchModel,
  searchEmergencyNumbers,
} from "@/server/region/emergency-research";
import {
  getStoredNumbers,
  needsResearch,
} from "@/server/region/emergency-numbers";

export const researchEmergencyNumbers = inngest.createFunction(
  {
    id: "region-research-emergency-numbers",
    name: "Region: research emergency numbers",
    triggers: emergencyNumbersRequested,
    // Many installs in a new country at once: one research, the rest wait
    // and then find it done (the check step below).
    concurrency: { key: "event.data.country", limit: 1 },
    idempotency: "event.data.country + '-' + event.data.day",
    retries: 3,
  },
  async ({ event, step, logger }) => {
    const { country } = event.data;

    const due = await step.run("check-cache", async () => {
      if (REVIEWED_EMERGENCY_NUMBERS[country]) return false;
      return needsResearch(await getStoredNumbers(country));
    });
    if (!due) return { country, skipped: true };

    // Two independent searches, in parallel; each step retries on its own.
    const answers = await Promise.all([
      step.run("search-a", () => searchEmergencyNumbers(country)),
      step.run("search-b", () => searchEmergencyNumbers(country)),
    ]);
    const numbers = agreedNumbers(answers);
    const sources = [...new Set(answers.flatMap((a) => a.sources))];

    const status = await step.run("save", async () => {
      const now = new Date();
      if (numbers.length > 0) {
        await db()
          .insert(emergencyNumbers)
          .values({
            countryCode: country,
            status: "ready",
            numbers,
            sources,
            model: researchModel(),
            researchedAt: now,
            attemptedAt: now,
          })
          .onConflictDoUpdate({
            target: emergencyNumbers.countryCode,
            set: {
              status: "ready",
              numbers,
              sources,
              model: researchModel(),
              researchedAt: now,
              attemptedAt: now,
              failureReason: null,
              updatedAt: sql`now()`,
            },
          });
        return "ready" as const;
      }
      // Nothing agreed: keep any earlier good numbers, try again tomorrow.
      const failureReason = answers.some((a) => a.numbers.length === 0)
        ? "empty-answer"
        : "searches-disagreed";
      await db()
        .insert(emergencyNumbers)
        .values({
          countryCode: country,
          status: "failed",
          attemptedAt: now,
          failureReason,
        })
        .onConflictDoUpdate({
          target: emergencyNumbers.countryCode,
          set: {
            status: "failed",
            attemptedAt: now,
            failureReason,
            updatedAt: sql`now()`,
          },
        });
      return "failed" as const;
    });

    const result = {
      country,
      status,
      numbers,
      answers: answers.map((a) => a.numbers),
      sourceCount: sources.length,
    };
    if (status === "ready") logger.info("Emergency numbers researched", result);
    else logger.warn("Emergency numbers research gave nothing usable", result);
    return result;
  },
);

export const recordInstallRegion = inngest.createFunction(
  {
    id: "region-record-install",
    name: "Region: record install country",
    triggers: installRegionDetected,
    concurrency: { key: "event.data.installId", limit: 1 },
  },
  async ({ event, step }) => {
    const { installId, country, source, ipCountry, detectedAt } = event.data;
    const at = new Date(detectedAt);
    return step.run("upsert-install-region", async () => {
      const written = await db()
        .insert(installRegions)
        .values({
          installId,
          countryCode: country,
          source,
          ipCountryCode: ipCountry,
          detectedAt: at,
        })
        .onConflictDoUpdate({
          target: installRegions.installId,
          set: {
            countryCode: country,
            source,
            ipCountryCode: ipCountry,
            detectedAt: at,
            updatedAt: sql`now()`,
          },
          // Out-of-order events never roll the country back.
          setWhere: sql`${installRegions.detectedAt} <= ${at}`,
        })
        .returning({ installId: installRegions.installId });
      return { installId, country, source, written: written.length > 0 };
    });
  },
);

export const regionFunctions = [researchEmergencyNumbers, recordInstallRegion];
