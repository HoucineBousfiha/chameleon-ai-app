// Must stay the first import so Sentry is initialized before anything else runs.
import { Sentry } from "@/lib/sentry";

import "../global.css";

import { Stack } from "expo-router";

function RootLayout() {
  return <Stack />;
}

export default Sentry.wrap(RootLayout);
