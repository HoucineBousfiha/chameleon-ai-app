// Source language. The other locale files must have exactly these keys
// (enforced by the Translation type).

export const en = {
  brand: {
    a11yLabel: "Chameleon AI, Incident Guide",
  },
  onboarding: {
    language: {
      slogan: "Capture the moment.\nWe’ll guide.",
      title: "Choose your language",
      listLabel: "Languages",
      optionHint: "Shows the app in this language",
      continue: "Continue",
    },
    intro: {
      title: "Welcome",
      body: "The intro and disclaimer screens are coming next.",
      finish: "Finish setup",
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
