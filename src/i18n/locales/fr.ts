import type { Translation } from "./en";

export const fr: Translation = {
  brand: {
    a11yLabel: "Chameleon AI, Incident Guide",
  },
  onboarding: {
    back: "Retour",
    step: "Étape {{current}} sur {{total}}",
    next: "Suivant",
    language: {
      slogan: "Capturez l’instant.\nOn vous guide.",
      title: "Choisissez votre langue",
      listLabel: "Langues",
      optionHint: "Affiche l’application dans cette langue",
      continue: "Continuer",
    },
    capture: {
      title: "Capturez l’instant",
      body: "Enregistrez ce qui se passe en un geste : vidéo, photo, voix ou texte.",
      offline: "Fonctionne hors ligne, sans compte",
      private: "Enregistré en privé sur votre téléphone",
      proof: "Horodaté et authentifié comme preuve",
    },
    guide: {
      title: "On vous guide",
      body: "Notre IA analyse ce que vous avez enregistré et vous indique les prochaines étapes, selon les procédures officielles.",
      disclaimerTitle: "Avant de commencer",
      notLegalAdvice:
        "Ce sont des conseils, pas un avis juridique. Ils ne remplacent pas un avocat.",
      notEmergency:
        "Ce n’est pas un service d’urgence. En cas de danger, appelez le 19 (police) ou le 15 (ambulance).",
      privacy: "Respectez la vie privée des autres lorsque vous enregistrez.",
      processing:
        "Quand vous demandez une analyse, vos preuves sont traitées par l’IA de Google, éventuellement hors de votre pays.",
      accept: "J’ai compris",
      slideHint: "Glissez pour confirmer",
      acceptA11yHint: "Touchez deux fois pour accepter et ouvrir l’application",
    },
  },
  home: {
    comingSoon: "L’accueil arrive bientôt.",
    resetOnboarding: "Réinitialiser l’accueil (dev)",
  },
};
