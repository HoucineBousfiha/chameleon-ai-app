// Deletes server records past their retention (src/server/retention.ts),
// once a day at a quiet hour.

import { inngest } from "@/server/inngest/client";
import { sweepRetention } from "@/server/retention";

export const retentionSweep = inngest.createFunction(
  {
    id: "retention-sweep",
    name: "Privacy: delete records past their retention",
    triggers: [{ cron: "30 3 * * *" }],
  },
  async ({ step }) => step.run("sweep", () => sweepRetention()),
);

export const retentionFunctions = [retentionSweep];
