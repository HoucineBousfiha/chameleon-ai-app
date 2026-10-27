// Source language. The other locale files must have exactly these keys
// (enforced by the Translation type).

export const en = {
  brand: {
    // Kept in Latin script in every language (decision: no Arabic wordmark in v1).
    name: "Chameleon AI",
    a11yLabel: "Chameleon AI, Incident Guide",
  },
  common: {
    cancel: "Cancel",
    delete: "Delete",
    openSettings: "Open Settings",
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
    types: {
      accident: "Accident",
      theft: "Theft",
      scam: "Scam / Fraud",
      harassment: "Harassment",
      dispute: "Dispute",
      property_damage: "Property damage",
      other: "Not sure / Other",
    },
    untitled: "Untitled incident",
    statusDraft: "Draft",
    statusRequested: "Requested",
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
  details: {
    title: "Add details",
    notFound: "This incident no longer exists.",
    media: {
      play: "Play video",
      viewPhoto: "View photo",
      edit: "Edit",
      add: "Add photos or videos",
      position: "{{current}} of {{total}}",
    },
    voice: {
      title: "Add a voice note",
      record: "Record a voice note",
      hint: "Tap to record, up to 2 minutes",
      stop: "Stop recording",
      play: "Play voice note",
      pause: "Pause",
      remove: "Delete voice note",
      removeTitle: "Delete this voice note?",
      removeBody: "It will be removed from this phone.",
      recording: "Recording, {{time}}",
      permissionTitle: "Microphone access is off",
      permissionBody:
        "Turn on microphone access for Chameleon AI in Settings to add a voice note.",
      saveFailed: "Couldn’t save the voice note. Please try again.",
    },
    description: {
      title: "Or type a short description",
      placeholder: "What happened? Who was involved?",
      label: "Description",
      counter: "{{count}}/{{max}}",
    },
    type: {
      title: "Incident type",
    },
    location: {
      title: "Location",
      automatic: "(automatic)",
      add: "Add where it happened",
      locating: "Finding your location…",
      update: "Use my current location",
      remove: "Remove location",
      unavailable:
        "Couldn’t get your location. Check that location services are on.",
      permissionTitle: "Location access is off",
      permissionBody:
        "Turn on location access for Chameleon AI in Settings to add where it happened.",
      optionsTitle: "Location",
    },
    remove: {
      button: "Delete draft",
      title: "Delete this draft?",
      body: "Its videos, photos and voice note will be removed from this phone. This can’t be undone.",
      failed: "Couldn’t delete the draft. Please try again.",
    },
    saveFailed: "Couldn’t save your change. Please try again.",
  },
  evidence: {
    title: "Evidence",
    video: "Video",
    photo: "Photo",
    add: "Add photos or videos",
    empty: "No photos or videos yet.",
    removeTitle: "Delete this item?",
    removeBody: "It will be removed from this phone. This can’t be undone.",
  },
  viewer: {
    close: "Close",
  },
  security: {
    lockedTitle: "Evidence is locked",
    lockedBody:
      "Use Face ID, your fingerprint or your passcode to see this incident’s photos, videos and voice note.",
    unlock: "Unlock",
    prompt: "Unlock your incident evidence",
  },
  auth: {
    legal:
      "By continuing, you agree to our\n<terms>Terms of Service</terms> and <privacy>Privacy Policy</privacy>.",
    title: "Sign in to continue",
    body: "Your recording is already saved. Just sign in to get your AI analysis and guide.",
    apple: "Continue with Apple",
    google: "Continue with Google",
    email: "Continue with Email",
    footer: "You can always record an incident without an account.",
    close: "Close",
    emailTitle: "Continue with email",
    emailBody: "We’ll send a 6-digit code to your email address.",
    emailLabel: "Email address",
    emailPlaceholder: "you@example.com",
    sendCode: "Send code",
    codeTitle: "Check your email",
    codeBody: "Enter the 6-digit code we sent to {{email}}.",
    codeLabel: "Verification code",
    verify: "Verify",
    resend: "Resend code",
    resendIn: "Resend in {{seconds}} s",
    changeEmail: "Use another email",
    errors: {
      emailInvalid: "Enter a valid email address.",
      codeIncorrect: "That code isn’t right. Check it and try again.",
      codeExpired: "This code has expired. Send a new one.",
      tooManyAttempts: "Too many attempts. Wait a moment and try again.",
      network: "No connection. Check your internet and try again.",
      generic: "Something went wrong. Please try again.",
      incomplete: "Sign-in couldn’t be completed. Try another option.",
    },
  },
  analysis: {
    analyze: "Analyze with AI",
    requested: "Analysis requested",
    failed: "Couldn’t send your request. Check your connection and try again.",
    needsEvidence: "Add a photo, video or voice note first.",
  },
  account: {
    title: "Account",
    signIn: "Sign in",
    signInHint:
      "Needed to analyze incidents. Recording never needs an account.",
    signOut: "Sign out",
    signOutTitle: "Sign out?",
    signOutBody: "Your incidents stay on this phone.",
  },
  profile: {
    title: "Profile",
    open: "Open your profile",
    memberSince: "Member since {{date}}",
    delete: {
      button: "Delete account",
      title: "Delete your account?",
      prompt: "Confirm account deletion",
      deleting: "Deleting your account…",
      failed:
        "Couldn’t delete your account. Check your connection and try again.",
      doneTitle: "Account deleted",
      doneBody: "Your account has been deleted.",
      pointAccount: "Your account and sign-in are removed.",
      pointServer:
        "Everything we store about you on our servers is permanently deleted.",
      pointFinal: "This can’t be undone.",
      eraseToggle: "Also erase the incidents on this phone",
      eraseHint:
        "If off, they stay on this phone and keep working without an account.",
      slideLabel: "Delete account",
      slideHint: "Slide to delete",
      slideA11yHint: "Double-tap to delete your account",
    },
  },
  toast: {
    dismiss: "Tap to dismiss",
    signedIn: "You’re signed in",
    signedOut: "You’re signed out",
    draftSaved: "Draft saved",
    draftDeleted: "Draft deleted",
    evidenceDeleted: "Deleted",
    voiceDeleted: "Voice note deleted",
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
