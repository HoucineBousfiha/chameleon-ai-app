import { serve } from "inngest/edge";

import { inngest } from "@/server/inngest/client";
import { functions } from "@/server/inngest/functions";

// Inngest calls this route to discover and run our functions: GET (inspect),
// PUT (register), POST (run a step). Local Dev Server:
//   npm run inngest:dev
const handler = serve({ client: inngest, functions });

export const GET = handler;
export const POST = handler;
export const PUT = handler;
