import { apiFetch } from "@/lib/api";
import type { AppLanguage } from "@/i18n/languages";
import {
  parsePersonalized,
  type Answers,
  type Personalized,
} from "@/lib/onboarding/model";

// Asks the server for the journey's personal text. Waits only a moment: on
// failure the screen uses its own translated version (see fallback.ts).
const TIMEOUT_MS = 8_000;

export const personalizationKey = (answers: Answers, language: AppLanguage) =>
  JSON.stringify([answers.worries, answers.hardest, answers.history, language]);

export async function requestPersonalization(
  answers: Answers,
  language: AppLanguage,
  country: string | null,
): Promise<Personalized | null> {
  try {
    const response = await apiFetch(
      "/api/onboarding/personalize",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...answers, language, country }),
      },
      TIMEOUT_MS,
    );
    if (!response.ok) return null;
    return parsePersonalized(await response.json());
  } catch {
    return null;
  }
}
