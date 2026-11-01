import { requireOptionalNativeModule } from "expo";
import type * as SpeechModule from "expo-speech-recognition";
import { useCallback, useEffect, useRef, useState } from "react";
import { Platform } from "react-native";

import type { AppLanguage } from "@/i18n/languages";

// Speaking an answer instead of typing it: the device's speech recognizer
// turns it into text, live, into the field. Nothing is recorded or kept,
// and the text is the person's to correct before it's used. On-device
// recognition is used where the device has it for the language (no audio
// leaves the device); otherwise the system's own speech service (Apple or
// Google) does it, as the keyboard's dictation would.
//
// expo-speech-recognition is native: a build made before it was added has
// no such module, so it's loaded only when present (the mic isn't shown).

type Speech = typeof SpeechModule;
let module_: Speech | null | undefined;
function load(): Speech | null {
  if (module_ !== undefined) return module_;
  module_ = requireOptionalNativeModule("ExpoSpeechRecognition")
    ? // eslint-disable-next-line @typescript-eslint/no-require-imports
      (require("expo-speech-recognition") as Speech)
    : null;
  return module_;
}

/** Recognizer languages to try, best first. Darija is Moroccan Arabic. */
const CANDIDATES: Record<AppLanguage, string[]> = {
  en: ["en-US", "en-GB"],
  fr: ["fr-FR", "fr-CA"],
  ar: ["ar-SA", "ar-MA", "ar-AE"],
  ary: ["ar-MA", "ar-SA", "ar-AE"],
};

/** Each spoken answer stops by itself after a pause; this is the hard cap. */
const MAX_LISTEN_MS = 60_000;

export type DictationFailure = "denied" | "unavailable" | "failed";

/** Whether this build and device can dictate at all. */
export function dictationAvailable(): boolean {
  const speech = load();
  if (!speech) return false;
  try {
    return speech.ExpoSpeechRecognitionModule.isRecognitionAvailable();
  } catch {
    return false;
  }
}

async function chooseLanguage(
  speech: Speech,
  language: AppLanguage,
): Promise<{ lang: string; onDevice: boolean }> {
  const module = speech.ExpoSpeechRecognitionModule;
  const candidates = CANDIDATES[language];
  let supported: string[] = [];
  let installed: string[] = [];
  try {
    const locales = await module.getSupportedLocales({});
    supported = locales.locales;
    installed = locales.installedLocales;
  } catch {
    // Older Android: no list; the first candidate is tried.
  }
  const lang =
    candidates.find((c) => supported.includes(c)) ??
    candidates.find((c) => installed.includes(c)) ??
    candidates[0];
  // iOS has no list of installed models: it says per device; Android
  // only has on-device models it lists as installed.
  const onDevice =
    module.supportsOnDeviceRecognition() &&
    (Platform.OS === "ios" || installed.includes(lang));
  return { lang, onDevice };
}

/**
 * One dictation at a time. `start` gets each new transcript (interim, then
 * final) and resolves once listening started, or with why it couldn't.
 */
export function useDictation(language: AppLanguage) {
  const [listening, setListening] = useState(false);
  const onText = useRef<((text: string) => void) | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // On-device recognition that turns out not to support the language is
  // retried once with the system service.
  const retry = useRef<(() => void) | null>(null);

  const stop = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    load()?.ExpoSpeechRecognitionModule.stop();
  }, []);

  useEffect(() => {
    const speech = load();
    if (!speech) return;
    const module = speech.ExpoSpeechRecognitionModule;
    const subscriptions = [
      module.addListener("result", (event) => {
        const text = event.results[0]?.transcript;
        if (text) onText.current?.(text);
      }),
      module.addListener("end", () => {
        if (timer.current) clearTimeout(timer.current);
        timer.current = null;
        setListening(false);
      }),
      module.addListener("error", (event) => {
        if (event.error === "language-not-supported" && retry.current) {
          const again = retry.current;
          retry.current = null;
          again();
        }
      }),
    ];
    return () => {
      subscriptions.forEach((s) => s.remove());
      module.abort();
    };
  }, []);

  const start = useCallback(
    async (receive: (text: string) => void): Promise<DictationFailure | null> => {
      const speech = load();
      if (!speech) return "unavailable";
      const module = speech.ExpoSpeechRecognitionModule;
      try {
        const permission = await module.requestPermissionsAsync();
        if (!permission.granted) return "denied";
        const { lang, onDevice } = await chooseLanguage(speech, language);
        onText.current = receive;
        const begin = (requiresOnDeviceRecognition: boolean) =>
          module.start({
            lang,
            interimResults: true,
            continuous: false,
            maxAlternatives: 1,
            requiresOnDeviceRecognition,
            addsPunctuation: true,
            iosTaskHint: "dictation",
          });
        retry.current = onDevice ? () => begin(false) : null;
        begin(onDevice);
        setListening(true);
        timer.current = setTimeout(stop, MAX_LISTEN_MS);
        return null;
      } catch {
        setListening(false);
        return "failed";
      }
    },
    [language, stop],
  );

  return { listening, start, stop };
}
