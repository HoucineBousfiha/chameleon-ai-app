// Source language. The other locale files must have exactly these keys
// (enforced by the Translation type).

export const en = {
  brand: {
    a11yLabel: "Chameleon AI, Incident Guide",
  },
  onboarding: {
    back: "Back",
    step: "Step {{current}} of {{total}}",
    next: "Next",
    language: {
      slogan: "Capture the moment.\nWe’ll guide.",
      title: "Choose your language",
      listLabel: "Languages",
      optionHint: "Shows the app in this language",
      continue: "Continue",
    },
    capture: {
      title: "Capture the moment",
      body: "Record what’s happening in one tap: video, photo, voice or text.",
      offline: "Works offline, no account needed",
      private: "Saved privately on your phone",
      proof: "Timestamped and fingerprinted as evidence",
    },
    guide: {
      title: "We’ll guide you",
      body: "Our AI looks at what you recorded and gives you clear next steps, based on official procedures.",
      disclaimerTitle: "Before you start",
      notLegalAdvice:
        "This is guidance, not legal advice. It doesn’t replace a lawyer.",
      notEmergency:
        "It isn’t an emergency service. If you’re in danger, call 19 (police) or 15 (ambulance).",
      privacy: "Respect other people’s privacy when you record.",
      processing:
        "When you ask for an analysis, your evidence is processed by Google’s AI, possibly outside your country.",
      accept: "I understand",
      slideHint: "Slide to confirm",
      acceptA11yHint: "Double-tap to accept and open the app",
    },
  },
  home: {
    comingSoon: "Home is on its way.",
    resetOnboarding: "Reset onboarding (dev)",
  },
};

type DeepStrings<T> = {
  [K in keyof T]: T[K] extends string ? string : DeepStrings<T[K]>;
};

export type Translation = DeepStrings<typeof en>;
