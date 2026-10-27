// Source language. The other locale files must have exactly these keys
// (enforced by the Translation type).

export const en = {
  brand: {
    // Kept in Latin script in every language (decision: no Arabic wordmark in v1).
    name: "Chameleon AI",
    a11yLabel: "Chameleon AI, Incident Guide",
  },
  common: {
    back: "Back",
  },
  onboarding: {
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
    recordTitle: "Record Incident",
    recordModes: "Video • Photo",
    recordHint: "Opens the camera to record evidence",
    recentTitle: "Your recent incidents",
    viewAll: "View all",
  },
  incident: {
    untitled: "Untitled incident",
    statusDraft: "Draft",
    videos: "Videos: {{count}}",
    photos: "Photos: {{count}}",
  },
  record: {
    close: "Close",
    modeVideo: "Video",
    modePhoto: "Photo",
    flipCamera: "Switch camera",
    lightOn: "Turn light on",
    lightOff: "Turn light off",
    startRecording: "Start recording",
    stopRecording: "Stop recording",
    takePhoto: "Take photo",
    done: "Done",
    saving: "Saving…",
    saved: "Saved",
    saveFailed: "Couldn’t save this capture. Please try again.",
    noSound: "No sound",
    elapsed: "Recording, {{time}}",
    permissionTitle: "Allow camera access",
    permissionBody:
      "To record an incident, Chameleon AI needs your camera, and your microphone for sound. Everything stays on your phone.",
    permissionAllow: "Continue",
    permissionDeniedTitle: "Camera access is off",
    permissionDeniedBody:
      "Turn on camera access for Chameleon AI in Settings to record an incident.",
    openSettings: "Open Settings",
  },
  tabs: {
    home: "Home",
    incidents: "Incidents",
    settings: "Settings",
  },
  incidents: {
    title: "Incidents",
    emptyTitle: "No incidents yet",
    emptyBody: "Incidents you record will appear here, even offline.",
  },
  emergency: {
    title: "Emergency numbers",
    police: "Police",
    gendarmerie: "Gendarmerie",
    ambulance: "Ambulance",
    fire: "Fire & rescue",
    callA11y: "Call {{service}}, {{number}}",
    cannotCallTitle: "Can’t place calls",
    cannotCallBody:
      "This device can’t make phone calls. Dial {{number}} from a phone.",
  },
  settings: {
    title: "Settings",
    preferences: "Preferences",
    language: "Language",
    appearance: "Appearance",
    appearanceSystem: "System",
    appearanceLight: "Light",
    appearanceDark: "Dark",
    about: "About",
    version: "Version {{version}}",
    developer: "Developer",
    resetOnboarding: "Reset onboarding",
  },
};

type DeepStrings<T> = {
  [K in keyof T]: T[K] extends string ? string : DeepStrings<T[K]>;
};

export type Translation = DeepStrings<typeof en>;
