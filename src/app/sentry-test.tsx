// TEMPORARY: Sentry setup verification. Delete after the test error shows up in Sentry.
import { useEffect } from "react";

export default function SentryTest() {
  useEffect(() => {
    throw new Error("Sentry verification: chameleon-ai-app client error");
  }, []);
  return null;
}
