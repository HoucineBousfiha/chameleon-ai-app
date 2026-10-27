import type { Translation } from "./en";

export const fr: Translation = {
  brand: {
    // Kept in Latin script in every language (decision: no Arabic wordmark in v1).
    name: "Chameleon AI",
    a11yLabel: "Chameleon AI, Incident Guide",
  },
  common: {
    back: "Retour",
  },
  onboarding: {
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
    recordTitle: "Enregistrer un incident",
    recordModes: "Vidéo • Photo",
    recordHint: "Ouvre l’appareil photo pour enregistrer des preuves",
    recentTitle: "Vos incidents récents",
    viewAll: "Tout voir",
  },
  incident: {
    untitled: "Incident sans titre",
    statusDraft: "Brouillon",
    videos: "Vidéos : {{count}}",
    photos: "Photos : {{count}}",
  },
  record: {
    close: "Fermer",
    modeVideo: "Vidéo",
    modePhoto: "Photo",
    flipCamera: "Changer de caméra",
    lightOn: "Allumer la lumière",
    lightOff: "Éteindre la lumière",
    startRecording: "Démarrer l’enregistrement",
    stopRecording: "Arrêter l’enregistrement",
    takePhoto: "Prendre une photo",
    done: "Terminé",
    saving: "Enregistrement…",
    saved: "Enregistré",
    saveFailed: "Impossible d’enregistrer cette capture. Réessayez.",
    noSound: "Sans son",
    elapsed: "Enregistrement, {{time}}",
    permissionTitle: "Autoriser l’appareil photo",
    permissionBody:
      "Pour enregistrer un incident, Chameleon AI a besoin de l’appareil photo, et du micro pour le son. Tout reste sur votre téléphone.",
    permissionAllow: "Continuer",
    permissionDeniedTitle: "L’accès à l’appareil photo est désactivé",
    permissionDeniedBody:
      "Activez l’accès à l’appareil photo pour Chameleon AI dans les Réglages pour enregistrer un incident.",
    openSettings: "Ouvrir les Réglages",
  },
  tabs: {
    home: "Accueil",
    incidents: "Incidents",
    settings: "Réglages",
  },
  incidents: {
    title: "Incidents",
    emptyTitle: "Aucun incident pour l’instant",
    emptyBody:
      "Les incidents que vous enregistrez apparaîtront ici, même hors ligne.",
  },
  emergency: {
    title: "Numéros d’urgence",
    police: "Police",
    gendarmerie: "Gendarmerie",
    ambulance: "Ambulance",
    fire: "Protection civile",
    callA11y: "Appeler {{service}}, {{number}}",
    cannotCallTitle: "Appel impossible",
    cannotCallBody:
      "Cet appareil ne peut pas passer d’appels. Composez le {{number}} depuis un téléphone.",
  },
  settings: {
    title: "Réglages",
    preferences: "Préférences",
    language: "Langue",
    appearance: "Apparence",
    appearanceSystem: "Système",
    appearanceLight: "Clair",
    appearanceDark: "Sombre",
    about: "À propos",
    version: "Version {{version}}",
    developer: "Développeur",
    resetOnboarding: "Réinitialiser l’accueil",
  },
};
