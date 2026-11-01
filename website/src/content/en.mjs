// English: the source language. fr.mjs and ar.mjs have exactly the same keys
// (checked by build.mjs). Strings may hold simple inline HTML (<strong>, <a>, <em>).

export default {
  lang: "en",
  dir: "ltr",
  name: "English",
  short: "EN",

  meta: {
    title: "Chameleon AI: Incident Guide — Capture the moment. We’ll guide you.",
    description:
      "Record an incident in one tap, keep your evidence encrypted on your device, and get a clear AI report with next steps checked against official sources. Wherever you are, in English, French and Arabic.",
  },

  common: {
    skip: "Skip to content",
    menu: "Menu",
    close: "Close",
    language: "Language",
    theme: "Appearance",
    themeSystem: "System",
    themeLight: "Light",
    themeDark: "Dark",
    getApp: "Get the app",
    comingSoon: "Coming soon",
    appStore: "App Store",
    googlePlay: "Google Play",
    downloadOn: "Soon on the",
    getItOn: "Soon on",
    learnMore: "Learn more",
    readMore: "Read more",
    updated: "Last updated: {date}",
    effectiveDate: "1 November 2026",
    onThisPage: "On this page",
    backToTop: "Back to top",
    contactUs: "Contact us",
    emailUs: "Email us",
    copyEmail: "Copy address",
    copied: "Copied",
  },

  nav: {
    home: "Home",
    features: "Features",
    security: "Privacy & security",
    howItWorks: "How it works",
    faq: "FAQ",
    about: "About us",
    contact: "Contact",
    blog: "Blog",
    privacy: "Privacy Policy",
    terms: "Terms of Use",
    disclaimer: "Disclaimer",
    deleteAccount: "Delete your account",
  },

  footer: {
    tagline: "Capture the moment. We’ll guide you.",
    product: "Product",
    company: "Company",
    legal: "Legal",
    note: "Chameleon AI is not a law firm, a lawyer or an emergency service. In danger, call your local emergency number.",
    rights: "© 2026 Houcine Bousfiha. All rights reserved.",
  },

  // Text shown inside the device mockups (it mirrors the app's own screens).
  mock: {
    home: "Home",
    record: "Record Incident",
    recordModes: "Video • Photo",
    privacy: "Saved privately on your device · Works offline",
    police: "Police",
    ambulance: "Ambulance",
    fire: "Fire",
    lastIncident: "Your last incident",
    incidentTitle: "Car accident at a roundabout",
    incidentMeta: "Accident · Today, 9:24",
    reportReady: "Report ready",
    reportTitle: "AI report",
    summary: "Summary",
    summaryText:
      "A white car entering the roundabout hits the back of a stopped grey car. No one appears hurt. The rear bumper of the grey car is damaged.",
    keyMoments: "Key moments",
    moment1: "The grey car stops at the give-way line",
    moment2: "Impact from behind",
    confirmed: "Seen in the video",
    uncertain: "Not certain",
    whatNext: "What to do next",
    nextSteps: "Next steps",
    stepOf: "Step 2 of 5",
    doNext: "Do this next",
    stepTitle: "Write your factual statement",
    stepBody: "Built from your report. Review it, then export it as a PDF.",
    start: "Start",
    allSteps: "All steps",
    step1: "Make sure everyone is safe",
    step2: "Write your factual statement",
    step3: "Fill in the accident report form",
    step4: "Tell your insurer",
    verified: "Official information verified",
    analyzing: "AI is analyzing your incident",
    uploading: "Uploading evidence",
    checking: "Checking fingerprints",
    reading: "Reading the evidence",
  },

  home: {
    title: "Capture the moment.<br><span class=\"accent\">We’ll guide you.</span>",
    lead: "Record an accident, a theft, a scam or any incident in one tap. Your evidence is fingerprinted and encrypted on your device, and our AI turns it into a clear report with next steps checked against official sources.",
    ctaPrimary: "Get the app",
    ctaSecondary: "See how it works",
    badges: ["Works offline", "Encrypted on your device", "3 languages"],

    typesTitle: "One app for the incidents life throws at you",
    typesLead: "Six facets in our logo, for the six kinds of incidents Chameleon AI adapts to. And when you’re not sure, it works that out with you.",
    types: [
      { key: "accident", name: "Accident", text: "Road and traffic accidents, damage, injuries." },
      { key: "theft", name: "Theft", text: "Stolen device, wallet, car or belongings." },
      { key: "scam", name: "Scam / Fraud", text: "Online scams, fake sellers, payment fraud." },
      { key: "harassment", name: "Harassment", text: "In the street, at work or online." },
      { key: "dispute", name: "Dispute", text: "Disagreements with a seller, landlord or neighbour." },
      { key: "damage", name: "Property damage", text: "Damage to your home, car or belongings." },
    ],

    howTitle: "From the moment it happens to what you do next",
    howLead: "Four steps, each one designed for someone under stress.",
    steps: [
      { title: "Record", text: "One tap opens the camera, even from your lock screen. Video, photo, voice note or text. No account and no connection needed." },
      { title: "Protect", text: "Each file gets a fingerprint, the time and the place, then it’s encrypted on your device. Only you hold the keys." },
      { title: "Understand", text: "When you ask, the AI reads your evidence and writes a clear report: what happened, the key moments, and what is certain or not." },
      { title: "Act", text: "A step-by-step plan, official information checked at its source, ready-to-use documents and help nearby." },
    ],

    captureTitle: "Record in seconds, without thinking about it",
    captureText: "Incidents don’t wait. Chameleon AI opens straight on the camera, keeps your screen awake while you film and saves everything on your device, even with no signal.",
    capturePoints: [
      "Video, photo, voice note and written description",
      "Start recording from widgets, the lock screen, Control Center or the Action button",
      "Tips on what to film, haptic feedback and a visible clip limit",
      "Your emergency numbers on screen at all times",
    ],

    reportTitle: "A clear report, not a verdict",
    reportText: "The AI describes what your evidence shows, links each key moment to the second it happens in your video, and separates what was seen from what is only possible. It asks you up to three questions to fill the gaps, and never decides who is at fault.",
    reportPoints: [
      "Summary, timeline and key moments linked to your video",
      "What’s confirmed, what’s uncertain and what’s missing",
      "Transcripts of what was said in videos and voice notes",
      "Update the report after answering its questions or adding evidence",
    ],

    guideTitle: "Next steps you can trust",
    guideText: "Chameleon AI builds a plan for your incident and shows you one thing to do at a time. Every piece of official information is checked against the official page it comes from, and labelled honestly when it can’t be.",
    guidePoints: [
      "Safety first: a check on your device, before any AI",
      "Factual statement, timeline and draft complaint, ready to export as a PDF",
      "Police stations, hospitals and other help nearby, with travel times",
      "Nothing is ever sent to the authorities for you",
    ],

    securityTitle: "Your evidence is yours. Only yours.",
    securityText: "We built Chameleon AI so that we can’t see your evidence. Files are encrypted on your device before they’re saved, and they stay encrypted on our servers. The keys never leave your devices, except for the one analysis you ask for.",
    securityPoints: [
      { title: "Zero-access storage", text: "AES-256 encryption on your device. Our servers only ever hold scrambled data." },
      { title: "Tamper-evident", text: "A SHA-256 fingerprint at capture and a chain of custody that shows any change." },
      { title: "Locked by Face ID", text: "Evidence screens need Face ID, your fingerprint or your passcode." },
      { title: "Discreet notifications", text: "They say “your report is ready”, never what happened or where." },
    ],
    securityCta: "How we protect your evidence",

    languagesTitle: "In your language, at your pace",
    languagesText: "Chameleon AI speaks English, French and Arabic, with a layout that follows right-to-left reading. Reports, plans and documents are written in the app’s language. Light or dark, it follows your device.",
    languages: ["English", "Français", "العربية"],

    faqTitle: "Questions, answered",
    faqCta: "See all questions",

    downloadTitle: "Be ready before you need it.",
    downloadText: "Chameleon AI is launching soon on the App Store and Google Play. Leave us a message and we’ll tell you when it’s out.",
    downloadNotify: "Tell me when it’s out",
  },

  features: {
    title: "Everything Chameleon AI does for you",
    lead: "From the first second of an incident to the last document you need, every feature is built for real situations, stress included.",
    groups: [
      {
        id: "record",
        title: "Record",
        intro: "Capture what’s happening, fast, even with no signal.",
        items: [
          { icon: "camera", title: "One-tap camera", text: "Video by default, photo with one switch. The screen stays awake, the clip limit is always visible, and you can zoom with a pinch. Videos are kept at 720p, sharp enough to read and light to send." },
          { icon: "mic", title: "Voice note and description", text: "Add a voice note of up to two minutes with a live waveform, and a written description. Everything saves as you go." },
          { icon: "bolt", title: "Fast access", text: "Start recording from home screen and lock screen widgets, the app icon’s quick actions, Control Center, the Action button (iOS 18) or Android Quick Settings tiles." },
          { icon: "phone", title: "Emergency numbers, always there", text: "Your country’s emergency numbers sit on Home and on the camera, and widgets and controls call them without opening the app. They follow the country you’re in (or the one you choose in Settings), and you can reorder them or add your own contacts." },
          { icon: "offline", title: "Works offline", text: "Recording, your incidents and the emergency numbers work with no connection and no account. An analysis asked for offline waits and goes out when you’re back online." },
          { icon: "pin", title: "Time and place", text: "Each incident keeps the time and, if you allow it, the place it happened, with the address found on your device." },
        ],
      },
      {
        id: "protect",
        title: "Protect",
        intro: "Evidence you can rely on, that nobody else can open.",
        items: [
          { icon: "fingerprint", title: "Fingerprinted at capture", text: "Every file gets a SHA-256 fingerprint the moment it’s recorded. An edited copy no longer matches, so anyone can tell." },
          { icon: "lock", title: "Encrypted on your device", text: "Each file is encrypted with its own key (AES-256-GCM) before it’s saved. Readable copies exist only while you’re looking at them." },
          { icon: "shield", title: "Zero-access storage", text: "Only encrypted files are uploaded. The keys stay in your device’s keychain, so we can’t open your evidence." },
          { icon: "faceid", title: "Evidence lock", text: "Face ID, your fingerprint or your passcode before your evidence is shown. The app hides itself in the app switcher." },
          { icon: "history", title: "Chain of custody", text: "A tamper-evident history of every file, on your device and on our servers: recorded, encrypted, uploaded, checked, analysed. You can check it’s intact." },
          { icon: "key", title: "Recovery passphrase", text: "Set a passphrase to open your incidents on a new device. Without it, nobody can open your evidence, not even us." },
        ],
      },
      {
        id: "understand",
        title: "Understand",
        intro: "An AI report that tells you what the evidence shows, and what it doesn’t.",
        items: [
          { icon: "sparkle", title: "AI incident report", text: "A summary, the timeline, the key moments and the findings, written in your language from your videos, photos, voice notes and description." },
          { icon: "play", title: "Linked to your video", text: "Each key moment points to the second it happens in your video, so you can check it yourself." },
          { icon: "scale", title: "Seen vs possible", text: "The report separates what was observed, your own account and what is only an interpretation. It never decides who is at fault." },
          { icon: "question", title: "Follow-up questions", text: "Up to three questions to fill what’s missing. Answer them, add evidence or edit the details, and update the report." },
          { icon: "alert", title: "Safety first", text: "If the report mentions an injury, a weapon, fire or a threat, a safety check and your emergency numbers come first. These rules run on your device, without AI." },
          { icon: "flag", title: "Report a problem", text: "If something in a report, a plan or a document looks wrong or offensive, flag it from the screen itself. We review every report." },
        ],
      },
      {
        id: "act",
        title: "Act",
        intro: "Know what to do next, one step at a time.",
        items: [
          { icon: "signpost", title: "A plan for your incident", text: "“Do this next”, a checklist of all steps and your progress. Quick questions refine the plan to your situation." },
          { icon: "check", title: "Official information, checked", text: "Procedures come from official sources of the country where it happened. Each one is checked against the exact passage on the official page and labelled: verified, general information or requires confirmation." },
          { icon: "doc", title: "Documents ready to use", text: "A factual statement, a timeline and a draft complaint built from your report, plus evidence and insurance checklists. Edit, review and export as a PDF." },
          { icon: "map", title: "Help nearby", text: "Police stations, hospitals and other places near you, near the incident or anywhere you choose, with travel times, directions and a call button." },
          { icon: "share", title: "Share on your terms", text: "Export the report as a PDF with key frames, fingerprints and timestamps, or send it by email. Nothing is shared unless you do it." },
          { icon: "bell", title: "Ready when you are", text: "Leave the app while the AI works. A notification, or an email if no notification reaches you, tells you when your report, plan or document is ready. Every notification also waits in your inbox in Settings." },
        ],
      },
      {
        id: "control",
        title: "Stay in control",
        intro: "Your incidents, your data, your choices.",
        items: [
          { icon: "search", title: "Find any incident", text: "Search by description, city or type, filter by status, type or date, and see at a glance which reports are ready." },
          { icon: "download", title: "Download my data", text: "One file with everything the app holds about you, from your device and your account: incidents, reports, next steps and documents. Photos, videos and voice notes stay encrypted: save them from each incident with “Save a copy”." },
          { icon: "trash", title: "Delete anything", text: "Delete an incident or your whole account at any time. Deletion reaches our servers, storage and AI provider." },
          { icon: "globe", title: "Three languages", text: "English, French and Arabic, with a full right-to-left layout in Arabic." },
          { icon: "contrast", title: "Light and dark", text: "Light, dark or following your device, on every screen." },
          { icon: "help", title: "Help built in", text: "Answers to common questions inside the app, and an animated explainer of what happens behind the screen." },
        ],
      },
      {
        id: "plans",
        title: "Plans and AI credits",
        intro: "Recording is always free. You only pay for the AI’s work.",
        items: [
          { icon: "sparkle", title: "Your first incident is on us", text: "Its AI report and its first Next steps plan are free, once per account and email address." },
          { icon: "check", title: "Always free", text: "Recording and saving evidence, reading your reports, checklists, PDF export, places nearby and the emergency numbers never use credits." },
          { icon: "refresh", title: "Weekly or yearly plan", text: "24 AI credits every week, or 30 every month on the yearly plan. Plan credits reset each period: unused ones don’t carry over." },
          { icon: "plus", title: "Credit packs", text: "One-time packs of 15, 45 or 110 AI credits. They never expire and are used after your plan credits." },
          { icon: "scale", title: "Fair by design", text: "Each AI feature uses what it really takes, and you see the cost before you tap. We never take more than that, and if the AI can’t finish, the credits come back." },
          { icon: "toggles", title: "You stay in charge", text: "Subscriptions renew automatically and you cancel them anytime in your App Store or Google Play account. Restore your purchases on any device." },
        ],
      },
    ],
    platformsTitle: "Made for iPhone and Android",
    platformsText: "Chameleon AI is a native app for iOS and Android. Home screen widgets need iOS 17 or later; Control Center and Action button controls need iOS 18 or later.",
  },

  security: {
    title: "Privacy and security, by design",
    lead: "Evidence of an incident is some of the most sensitive data there is. Here is exactly how Chameleon AI protects it.",
    principlesTitle: "Our promises",
    principles: [
      { title: "We can’t see your evidence", text: "Your photos, videos and voice notes are encrypted on your device. Our servers and our storage provider only ever receive scrambled data." },
      { title: "You decide when the AI looks", text: "Nothing is analysed unless you ask. For that one analysis, your device lends the keys, and they’re deleted when it ends." },
      { title: "Your location stays with you", text: "Your exact position and street address never leave your device. Only a city name is sent with an incident you analyse, and a search for help nearby uses a point rounded to about 100 metres, never stored." },
      { title: "No selling, no advertising", text: "We don’t sell your data, we don’t show ads, and your content is never used to train AI models." },
    ],
    flowTitle: "What happens to a video, step by step",
    flow: [
      { title: "Captured", text: "The moment you stop recording, the file’s SHA-256 fingerprint is calculated, with the time and, if allowed, the place." },
      { title: "Encrypted", text: "The file is encrypted with its own random key (AES-256-GCM, in 1 MB chunks so that no part can be swapped, removed or reordered). The camera’s readable file is deleted." },
      { title: "Locked", text: "File keys are sealed with a master key kept in your device’s keychain, never synced. Viewing needs Face ID, your fingerprint or your passcode." },
      { title: "Uploaded, still encrypted", text: "When you ask for an analysis, only the encrypted file is uploaded, straight from your device to private storage. Our servers refuse anything unencrypted." },
      { title: "Analysed, then forgotten", text: "Your device lends that run’s keys. The file is decrypted in memory, checked against its fingerprint and given to the AI. The keys and the AI’s copy are deleted when the run ends." },
    ],
    detailsTitle: "More protections",
    details: [
      { title: "Chain of custody", text: "Every step a file goes through is written to a hash chain, on your device and on our servers. Editing, removing or reordering an entry shows. “Evidence history” checks both for you." },
      { title: "Recovery passphrase", text: "Your keys can be backed up, sealed with a passphrase only you know (Argon2id + AES-256-GCM). We store the sealed backup but can’t open it. Lose both your device and the passphrase, and nobody can recover your evidence." },
      { title: "Private in the background", text: "On iPhone the app blurs itself in the app switcher; on Android evidence screens are hidden from recents and screenshots. On iPhone, closed evidence files can’t be opened while the device is locked." },
      { title: "Discreet notifications and emails", text: "They only say that something is ready. Never a summary, a place, a type of incident or a name. On Android, they’re hidden on the lock screen. Your notification inbox keeps just as little: what’s ready, and where it leads." },
      { title: "Official sources, live", text: "For Next steps, Google’s Gemini searches the web from a short brief of your case: the country and city, the type and date, the report’s summary and your answers. Never your recordings, where you are now or who you are, and its searches carry no names, numbers or addresses. Each claim is then checked against its page." },
      { title: "Limited and monitored", text: "Rate limits protect your account against abuse, and errors are reported without your incident content." },
    ],
    aiTitle: "About the AI",
    aiText: "Analyses run on Google’s Gemini models through Google’s paid API, which may process data outside your country. Under the terms for paid services, Google doesn’t use this content to improve its products. We never use your content to train models either.",
    policyCta: "Read the full Privacy Policy",
  },

  faq: {
    title: "Frequently asked questions",
    lead: "Can’t find your answer? <a href=\"{contact}\">Contact us</a> and we’ll help.",
    groups: [
      {
        title: "About Chameleon AI",
        items: [
          { q: "What is Chameleon AI?", a: "An app that helps you record an incident (an accident, a theft, a scam, harassment, a dispute or damage), keeps the evidence safe on your device, and uses AI to give you a clear report and the next steps to take, based on official procedures." },
          { q: "Where does it work?", a: "Wherever you are. The emergency numbers follow the country you’re in, and next steps are based on official sources from the country where the incident happened, each one checked against its page. If the country is detected wrongly, choose it in Settings → Region. When official information can’t be found or checked, the app tells you instead of guessing." },
          { q: "Which languages does it support?", a: "English, French and Arabic, with a full right-to-left layout in Arabic. Reports, plans and documents are written in the app’s language." },
          { q: "When can I download it?", a: "Chameleon AI is launching soon on the App Store and Google Play. <a href=\"{contact}\">Contact us</a> if you’d like to hear when it’s out." },
          { q: "Do I need an account?", a: "Not to record. Recording, your incidents and the emergency numbers work without an account. You sign in (email code, Apple or Google) only when you ask for an AI analysis." },
        ],
      },
      {
        title: "Privacy and security",
        items: [
          { q: "Who can see my evidence?", a: "Only you. Photos, videos and voice notes are encrypted on your device before they’re saved, and they stay encrypted on our servers. The keys stay on your devices: we can’t open your files. When you ask for an analysis, the keys for that incident are shared for that one analysis only, then deleted." },
          { q: "What if I lose my device?", a: "Set a recovery passphrase in Settings → Evidence protection. On a new device, sign in and enter it to open your incidents again. Without it, nobody can open your encrypted evidence, not even us." },
          { q: "Who sees my report?", a: "Only you. It’s shared only if you choose to: exported as a PDF or sent by email from the report’s Share button." },
          { q: "What do notifications say?", a: "Only that something is ready, for example “Your AI report is ready”. They never show what happened, where, or who was involved. You’ll find them all in Settings → Notifications → Inbox." },
          { q: "Is my content used to train AI?", a: "No. We don’t use your content to train models, and Google’s paid API terms don’t allow Google to use it to improve its products." },
          { q: "How do I delete my data?", a: "Delete one incident from its page, or your whole account in Settings → Account. You can first get a copy of everything with “Download my data” in Settings. See <a href=\"{deleteAccount}\">Delete your account</a>." },
        ],
      },
      {
        title: "The AI and the guidance",
        items: [
          { q: "What does the AI do, and not do?", a: "It describes what your evidence shows: what happened, key moments, what’s confirmed and what’s uncertain. It doesn’t decide who is at fault, it isn’t legal advice, and it can make mistakes. If something looks wrong or offensive, use “Report a problem” under the report." },
          { q: "Why does a source say “Requires confirmation”?", a: "Next steps only show official information we could check on the official page it comes from. “Official information verified” means we found the exact passage there. “Requires confirmation” means we couldn’t fully check it (for example a scanned document or deadlines that disagree): confirm it with the office concerned. “General information” comes from a non-official source." },
          { q: "Can I use the report with the police or my insurer?", a: "You can export your report and documents as a PDF, with the fingerprints and timestamps of your evidence, and hand them over yourself. Whether they’re accepted is up to the office concerned. Chameleon AI never sends anything to the authorities for you." },
          { q: "Is Chameleon AI a replacement for a lawyer?", a: "No. It’s guidance to help you understand your situation and get organised. For legal advice, talk to a lawyer." },
        ],
      },
      {
        title: "Using the app",
        items: [
          { q: "Does recording work without internet?", a: "Yes. Recording, your incidents and the emergency numbers all work offline. If you ask for an analysis offline, it waits on your device and is sent as soon as you’re back online. You can also keep videos for Wi-Fi only in Settings." },
          { q: "How do I reach emergency services quickly?", a: "The emergency numbers are always at the top of Home and on the camera. You can also call from the home screen widgets and the app icon’s shortcuts. Change the numbers or add your own contacts in Settings → Emergency numbers." },
          { q: "Can I start recording without opening the app?", a: "Yes. Use the home screen and lock screen widgets, a long press on the app icon, Control Center or the Action button on iPhone (iOS 18), or a Quick Settings tile on Android. The camera opens ready to record." },
          { q: "Is it legal to film an incident?", a: "Rules about filming people differ from country to country. Respect other people’s privacy, film only what you need, and check the law where you are. Chameleon AI keeps recordings private to you." },
        ],
      },
      {
        title: "Plans and AI credits",
        items: [
          { q: "Is Chameleon AI free?", a: "Recording and saving evidence, reading your reports, checklists, PDF export, places nearby and the emergency numbers are always free. Your first incident’s AI report and its first Next steps plan are free too, once per account and email address. After that, the AI features use AI credits." },
          { q: "What does an AI credit pay for?", a: "The AI’s work. An AI report uses 2 credits, plus 1 for every 30 seconds of video, 1 for every 4 photos and 1 for a voice note. Updating a report uses 1 plus the same media part. A Next steps plan uses 6 (2 when the country isn’t known, as no official sources are checked), and each written document (statement, timeline, complaint) uses 1. The app always shows the cost before you tap: see “How credits work” in the app." },
          { q: "How do I get credits?", a: "With a plan: 24 credits every week on the weekly plan, or 30 every month on the yearly plan. Plan credits reset each period and don’t carry over. Or buy a pack of 15, 45 or 110 credits: packs are one-time purchases, never expire and are used after your plan credits." },
          { q: "What if the AI can’t finish?", a: "Your credits come back by themselves. We never take more than the cost shown before you tapped." },
          { q: "How do I cancel, or get a refund?", a: "Subscriptions renew automatically. Cancel anytime in your App Store or Google Play account settings: you keep your plan until the end of the period you paid for. Refunds are handled by Apple or Google under their rules; a refunded purchase removes the credits it gave that are left. Deleting your account doesn’t cancel a subscription." },
          { q: "Why is the free analysis tied to my email?", a: "So it stays one per person. We keep a coded fingerprint of your email address (never the address itself), even after you delete your account. Throwaway email addresses don’t get the free analysis." },
        ],
      },
    ],
  },

  about: {
    title: "About Chameleon AI",
    lead: "When something goes wrong, most people don’t know what to record, who to call or what comes next. We’re building the calm, knowledgeable friend you’d want next to you in that moment.",
    storyTitle: "Why we built it",
    story: [
      "An accident at a roundabout, a stolen bag, a seller who disappears after being paid. In those first minutes you’re shaken, the details fade quickly, and the official procedures are scattered across websites, PDFs and offices.",
      "Chameleon AI puts everything in one place. Record in one tap, keep evidence you can rely on, understand what it shows, and know your next step, in the language you think in.",
      "Guidance only helps when it fits the country you’re in and the way you speak. That’s why Chameleon AI follows the country where the incident happened, and speaks English, French and Arabic.",
    ],
    nameTitle: "Why “Chameleon”?",
    nameText: "A chameleon adapts to its surroundings and sees in every direction. Our logo’s six facets twist around its eye for the six kinds of incidents the app adapts to, and its pupil is the Record button.",
    valuesTitle: "What we stand for",
    values: [
      { title: "Privacy first", text: "We built the app so that we can’t see your evidence. That’s a technical guarantee, not just a policy." },
      { title: "Honest AI", text: "The AI describes, it doesn’t judge. It shows what’s certain, what isn’t, and what’s missing." },
      { title: "Checked, not guessed", text: "Official information is checked against its source and labelled honestly when it can’t be." },
      { title: "For everyone", text: "Three languages, right-to-left support, offline use and accessibility, so it works for the people who need it." },
    ],
    teamTitle: "Who we are",
    teamText: "Chameleon AI is designed and developed by Houcine Bousfiha, an independent developer building tools that make difficult moments a little easier.",
    findMe: "Find Houcine on",
    email: "Email",
    cta: "Get in touch",
  },

  contact: {
    title: "Contact us",
    lead: "Questions, feedback, a privacy request or a partnership idea: we read every message.",
    emailLabel: "Email",
    reply: "We reply as soon as we can, in English, French or Arabic.",
    topicsTitle: "What can we help with?",
    topics: [
      { icon: "help", title: "Help and support", text: "Questions about using the app, your account, a report, or your plan and credits.", subject: "Support" },
      { icon: "shield", title: "Privacy and data", text: "Access, correction or deletion of your data, or a question about our Privacy Policy.", subject: "Privacy request" },
      { icon: "flag", title: "Report a problem", text: "Something wrong, offensive or broken. In the app, use “Report a problem” for the fastest review.", subject: "Problem report" },
      { icon: "spark", title: "Partnerships and press", text: "Insurers, associations, institutions and journalists.", subject: "Partnership" },
    ],
    emergencyTitle: "In an emergency, don’t write to us.",
    emergencyText: "Call your local emergency number right away. The app shows the numbers for the country you’re in.",
    appTitle: "Already using the app?",
    appText: "Go to Settings → Help → Report a problem. It includes the details we need, never your evidence.",
  },

  blog: {
    metaTitle: "Blog: incident guides for accidents, theft, scams and disputes",
    title: "Guides for the moments that go wrong",
    lead: "Practical, checked guides on what to do after an accident, a theft, a scam, harassment or a dispute: in Morocco and wherever you are. Written to be read in the first stressful minutes.",
    locale: "en-GB",
    filterLabel: "Filter articles by topic",
    all: "All",
    categories: {
      accident: "Accidents",
      theft: "Theft",
      scam: "Scams & fraud",
      harassment: "Harassment",
      dispute: "Disputes",
      damage: "Property damage",
      evidence: "Evidence",
      safety: "Safety",
    },
    minRead: "{n} min read",
    crumbs: "Breadcrumb",
    toc: "In this article",
    takeaways: "Key takeaways",
    faqTitle: "Frequently asked questions",
    relatedTitle: "Keep reading",
    allArticles: "All articles",
    photoBy: "Photo by {name} on {unsplash}",
    disclaimer: "General information to help you get organised, not legal advice. Procedures and numbers can change: confirm them with the office concerned, and in danger call your local emergency number first.",
    ctaTitle: "Have it with you before you need it",
    ctaText: "Chameleon AI records the incident in one tap, keeps the evidence encrypted on your device, and turns it into a clear report with next steps checked against official sources.",
    ctaFeatures: "See every feature",
  },

  privacy: {
    title: "Privacy Policy",
    lead: "This policy explains what Chameleon AI collects, why, who processes it and the choices you have. We wrote it to be read, not skimmed.",
    sections: [
      {
        id: "who",
        h: "Who we are",
        body: [
          "Chameleon AI: Incident Guide (“Chameleon AI”, “we”, “us”) is a mobile app developed and operated by Houcine Bousfiha. We are responsible for the personal data described in this policy. You can reach us at <a href=\"mailto:chameleonai.contact@gmail.com\">chameleonai.contact@gmail.com</a>.",
        ],
      },
      {
        id: "summary",
        h: "In short",
        body: [
          {
            ul: [
              "Your evidence (photos, videos, voice notes) is encrypted on your device. We can’t open it.",
              "Recording works without an account. We only receive data about an incident when you ask for its analysis.",
              "Your exact location, street address, contacts and recovery passphrase never leave your device.",
              "We don’t sell your data, we don’t show ads, and your content isn’t used to train AI.",
              "Payments go through the App Store or Google Play. We never see your card details.",
              "You can download your data or delete it, including your whole account, at any time.",
            ],
          },
        ],
      },
      {
        id: "device",
        h: "What stays on your device",
        body: [
          "The following are stored only on your device and are never sent to us: your incidents until you ask for an analysis, your exact GPS position and street address, the contacts you add to your emergency list and your list of emergency numbers, your encryption master keys and your recovery passphrase.",
          "Evidence files on your device are encrypted by the app on top of your device’s own protection. Your device’s backup (iCloud or Google) may contain these encrypted files; their keys are not in the backup.",
        ],
      },
      {
        id: "collect",
        h: "What we collect and why",
        body: [
          {
            dl: [
              ["Account", "When you sign in: your email address, and your name and profile picture if your Apple or Google account provides them. Used to identify you, secure your account and send emails you asked for."],
              ["Incidents you ask us to analyse", "The description, type, date and time, language, city name and country of the incident; your evidence files, encrypted, with their fingerprints, sizes and durations; and what the service produces: the report, your answers, your next-steps plan and progress, and your documents. Used to provide the analysis and guidance."],
              ["Disclaimer and preferences", "The version of the disclaimer you accepted and when, and whether you want report emails. Used to respect your choices and our obligations."],
              ["Notifications", "Your device’s notification token, platform and app language, used to tell you when a report, plan or document is ready. And your notification inbox: for each notification sent to you, its kind, the incident or document it leads to, when it was sent and whether you read it. Never its content beyond that."],
              ["Region", "Your country code, worked out on your device from your time zone, device settings, connection, a location you already allowed, or the country you chose in Settings, together with a random installation identifier. Used to show the right emergency numbers. Coordinates are never sent."],
              ["Nearby help", "When you search for help nearby, the chosen point is rounded to about 100 metres and sent to the map provider for that search. It isn’t stored or logged."],
              ["Usage events", "Anonymous events tied to the installation identifier, such as “onboarding completed” or “analysis requested”. They never contain incident content, coordinates, contact names or phone numbers. Used to run background tasks and improve the app."],
              ["Diagnostics and problem reports", "Crash and error reports (device model, system and app version, technical details of the error). When you report a problem: the reason, what you typed, and identifiers of the item concerned, plus your email only if you choose to be contacted. Never your evidence or report text."],
              ["Chain of custody and security", "Fingerprints, sizes and events for each evidence file (for example “uploaded”, “checked”, “keys deleted”), and hashed counters used to limit abuse. We don’t store your IP address in these counters."],
              ["Plans, purchases and AI credits", "If you subscribe or buy credits: your plan, its dates and renewal status, the store and its order identifiers, the amount and currency (for your receipts), your credit balance, what each credit was spent on, and the app language for purchase emails. Used to provide what you paid for and to send receipts. Payments are processed by Apple or Google: we never receive your card details."],
              ["Free analysis", "A coded fingerprint (a keyed hash) of each verified email address of your account, so the free analysis stays one per email address. It can’t be turned back into your address."],
              ["Emails sent", "For reports you send by email: the date and the recipient’s domain, to enforce a daily limit."],
            ],
          },
        ],
      },
      {
        id: "ai",
        h: "How the AI analysis works",
        body: [
          "An analysis only runs when you ask for one. For that run, your device lends the keys of the incident’s files. Our server decrypts the files in memory, checks them against their fingerprints and sends them, with your description, to Google’s Gemini models through Google’s paid API. Your evidence may be processed outside your country. The keys and the copies held by Google for the analysis are deleted when the run ends; unused keys expire automatically after two hours at most.",
          "Under the Gemini API terms for paid services, Google does not use this content to improve its products. We do not use your content to train any AI model.",
          "When you ask for Next steps, official procedures are researched live with Gemini and its Google Search tool. Gemini receives a short brief of the case: the country and city, the type and date of the incident, the report’s summary and your answers. It never receives your recordings or where you are now, and the searches it runs must not contain names, numbers or addresses. The pages found are used to check each claim, then discarded; only the plan keeps its sources.",
          "To find a country’s emergency numbers, we use OpenAI’s web search with that country’s name only. Nothing about you or your incident is sent.",
          "The AI’s output can be wrong. It is guidance, not a decision, and it doesn’t determine who is at fault.",
        ],
      },
      {
        id: "bases",
        h: "Legal bases",
        body: [
          "We process your data to provide the service you asked for (performance of our agreement with you), with your consent where needed (for example analysing an incident, notifications, being contacted about a problem report), for our legitimate interests in keeping the service secure, preventing abuse (including keeping the free analysis to one per email address) and fixing errors, and to comply with the law. You can withdraw your consent at any time; this doesn’t affect processing already done.",
        ],
      },
      {
        id: "providers",
        h: "Service providers",
        body: [
          "We use the following providers to run Chameleon AI. They process data only on our instructions and for the purposes described.",
          {
            dl: [
              ["Clerk", "Sign-in and account management."],
              ["Neon", "Database hosting (accounts, incidents you analyse, reports, plans)."],
              ["ImageKit", "Storage of your evidence files, encrypted."],
              ["Google (Gemini API)", "AI analysis of the incidents you ask us to analyse, and the live research of official sources for Next steps (with Google Search)."],
              ["OpenAI", "Web search for a country’s emergency numbers, without personal data."],
              ["Inngest", "Running background tasks (analyses, deletions, notifications) from event metadata."],
              ["Expo, Apple and Google (Firebase Cloud Messaging)", "Delivering notifications."],
              ["Resend", "Sending emails (report ready, reports you choose to email, purchase receipts and notices)."],
              ["RevenueCat", "Managing subscriptions and credit purchases with the App Store and Google Play, linked to your account identifier."],
              ["Apple (App Store) and Google (Google Play)", "Processing payments, under their own terms and privacy policies."],
              ["Sentry", "Crash reports, error monitoring and problem reports."],
              ["OpenStreetMap services, OSRM, Google Places and Routes", "Finding help nearby and travel times, from a rounded point."],
              ["Apple and Google (speech recognition)", "Only when you answer a question by voice: your device’s speech service turns it into text, on the device when it can, otherwise through Apple or Google under their terms. We never receive the audio."],
              ["Cloudflare", "Hosting this website."],
            ],
          },
          "We don’t sell or rent your personal data, and we don’t share it with advertisers. We may disclose data if the law requires it, and we would tell you unless prohibited. Because your evidence is encrypted with keys we don’t have, we can’t hand over readable evidence.",
        ],
      },
      {
        id: "transfers",
        h: "International transfers",
        body: [
          "Some of our providers are located outside your country, in the European Union, the United States or elsewhere. When your data is transferred, we rely on providers that apply appropriate safeguards, such as standard contractual clauses, and we limit what is sent to what each service needs.",
        ],
      },
      {
        id: "retention",
        h: "How long we keep data",
        body: [
          {
            ul: [
              "Account data, incidents, reports, plans and documents: until you delete them or your account.",
              "Evidence copies used by the AI and the keys lent for an analysis: deleted when the run ends, two hours at most.",
              "Notification tokens: removed when you sign out or delete your account, or when they stop working.",
              "Recovery passphrase backup: until you delete your account.",
              "Notification inbox: until you delete a notification or your account, and 180 days at most.",
              "Purchase notices from the stores (RevenueCat webhook deliveries): 180 days. What they changed stays in your plan and credit records.",
              "The country an install was in (a country code, with no account): 400 days after it was last detected.",
              "Hashed counters used to limit abuse: two days.",
              "Plan, purchase and credit records: until you delete your account. Apple, Google and RevenueCat keep their own purchase records under their terms.",
              "The free-analysis email fingerprint: kept after your account is deleted, with no link to it, so the free analysis stays one per email address.",
              "Diagnostics and problem reports: kept for a limited period by our monitoring provider, then deleted.",
            ],
          },
          "When you delete your account, we delete your account, incidents, reports, plans, documents, stored evidence, AI copies, recovery backup, notification tokens and inbox, and your plan and credit records. Only the email fingerprint above stays. You choose whether incidents saved on your device are also erased. Deleting your account doesn’t cancel a subscription: cancel it in your store account first.",
        ],
      },
      {
        id: "security",
        h: "Security",
        body: [
          "Evidence is encrypted on your device with AES-256-GCM and a separate key per file; keys are kept in your device’s secure keychain. Data is encrypted in transit (HTTPS). Access to evidence screens can be protected with Face ID, a fingerprint or your passcode. Each file’s chain of custody is recorded so that changes can be detected. No system is perfectly secure, but we design ours so that a breach of our servers would not expose readable evidence. See <a href=\"{security}\">Privacy & security</a> for details.",
        ],
      },
      {
        id: "rights",
        h: "Your rights and choices",
        body: [
          "Depending on where you live, including under the EU General Data Protection Regulation and similar data protection laws, you have the right to access, correct and delete your data, to object to or restrict its processing, and to data portability.",
          {
            ul: [
              "<strong>Access and portability:</strong> Settings → Privacy & security → Download my data.",
              "<strong>Deletion:</strong> delete an incident from its page, or your account in Settings → Account. See <a href=\"{deleteAccount}\">Delete your account</a>.",
              "<strong>Notifications and emails:</strong> turn notifications off in Settings → Notifications or in your device settings, and report emails with the “Report emails” switch. Clear your inbox in Settings → Notifications → Inbox.",
              "<strong>Subscriptions:</strong> manage or cancel them in your App Store or Google Play account settings.",
              "<strong>Location, camera, microphone and contacts:</strong> managed in your device settings. The app keeps working when you refuse.",
            ],
          },
          "For any other request, write to <a href=\"mailto:chameleonai.contact@gmail.com\">chameleonai.contact@gmail.com</a>. You can also lodge a complaint with the data protection authority of your country.",
        ],
      },
      {
        id: "others",
        h: "People in your recordings",
        body: [
          "Your evidence may show other people. You are responsible for recording lawfully and respecting their privacy. We process these recordings only to provide the analysis you ask for, and they remain encrypted and private to you.",
        ],
      },
      {
        id: "children",
        h: "Children",
        body: [
          "Chameleon AI is not intended for children under 16. We don’t knowingly collect data from them. If you believe a child has given us data, contact us and we will delete it.",
        ],
      },
      {
        id: "website",
        h: "This website",
        body: [
          "This website doesn’t use cookies, analytics or advertising trackers. Your choice of language and appearance is saved in your browser only. Our host, Cloudflare, processes technical data such as IP addresses to deliver and protect the site.",
        ],
      },
      {
        id: "changes",
        h: "Changes to this policy",
        body: [
          "We may update this policy as the app evolves. We’ll show the date of the latest version at the top, and tell you in the app before important changes take effect.",
        ],
      },
      {
        id: "contact",
        h: "Contact",
        body: [
          "Questions or requests about your privacy: <a href=\"mailto:chameleonai.contact@gmail.com\">chameleonai.contact@gmail.com</a>.",
        ],
      },
    ],
  },

  terms: {
    title: "Terms of Use",
    lead: "These terms govern your use of the Chameleon AI app and website. Please read them with our Privacy Policy and Disclaimer.",
    sections: [
      {
        id: "accept",
        h: "Accepting these terms",
        body: [
          "By installing or using Chameleon AI, you agree to these terms. If you don’t agree, please don’t use the app. Chameleon AI is provided by Houcine Bousfiha (“we”, “us”).",
        ],
      },
      {
        id: "service",
        h: "What Chameleon AI is",
        body: [
          "Chameleon AI helps you record incidents, keep evidence secure, receive an AI-generated description of your evidence and get general guidance on possible next steps, based on official sources where available. It also shows emergency numbers and nearby places that may help.",
        ],
      },
      {
        id: "not",
        h: "What Chameleon AI is not",
        body: [
          {
            ul: [
              "<strong>Not an emergency service.</strong> If you or someone else is in danger, call your local emergency number first.",
              "<strong>Not legal advice.</strong> Guidance is general information and does not replace a lawyer or any professional advice.",
              "<strong>Not a judge.</strong> Reports describe what the evidence appears to show. They don’t decide who is at fault.",
              "<strong>Not an official channel.</strong> Nothing is ever submitted to the police, courts, insurers or any authority on your behalf.",
            ],
          },
        ],
      },
      {
        id: "eligibility",
        h: "Who can use it",
        body: [
          "You must be at least 16 years old, or the age required in your country, to use Chameleon AI. You need an account to request analyses. You’re responsible for keeping your account and your device secure, and for your recovery passphrase: we can’t recover it or your encrypted evidence for you.",
        ],
      },
      {
        id: "content",
        h: "Your content",
        body: [
          "You keep all rights to the evidence, descriptions and answers you add (“your content”). You give us a limited permission to store, process and transmit your content only to provide the service to you, including sending it to our AI provider when you ask for an analysis. This permission ends when you delete the content or your account.",
          "You are responsible for your content. Record lawfully, respect other people’s privacy and image rights, and follow the rules that apply where you are.",
        ],
      },
      {
        id: "use",
        h: "Acceptable use",
        body: [
          "You agree not to:",
          {
            ul: [
              "use the app to harass, threaten, defame or spy on anyone, or to record people unlawfully;",
              "upload content that is illegal, or that sexualises minors;",
              "create false evidence or use reports or documents to mislead an authority, an insurer or anyone else;",
              "attempt to break, overload, reverse engineer or bypass the security or limits of the service;",
              "try to get more than one free analysis, for example with several accounts or email addresses;",
              "use the service to build a competing product or to collect data about other users.",
            ],
          },
          "We may suspend or close accounts that break these rules.",
        ],
      },
      {
        id: "ai",
        h: "AI output and official information",
        body: [
          "Reports, plans and documents are generated by AI and may be incomplete or wrong. Review everything before you rely on it or share it. Official information is checked against its source when possible and labelled with its status; procedures, deadlines and contact details can change, so confirm them with the office concerned. If you see wrong, harmful or offensive output, please report it from the app.",
        ],
      },
      {
        id: "places",
        h: "Third-party services",
        body: [
          "Nearby places, maps, directions and travel times come from third-party providers and may be inaccurate or out of date. Opening hours are not guaranteed. Sign-in with Apple or Google, app stores and other third-party services are governed by their own terms.",
        ],
      },
      {
        id: "paid",
        h: "Plans, AI credits and purchases",
        body: [
          "Recording and saving evidence, reading your reports, checklists, PDF export, places nearby and the emergency numbers are free. AI features (AI reports, report updates, Next steps plans and written documents) use AI credits. Your first incident’s AI report and its first Next steps plan are free, once per account and per email address; throwaway email addresses aren’t eligible.",
          "You get credits with a weekly or yearly subscription, or as one-time credit packs. The app shows what each feature costs before you use it, and we never take more than the cost shown. If an AI run fails or doesn’t finish, its credits are returned. The credits included and the cost of each feature may change; a change applies to future use and is shown in the app.",
          "Plan credits are given each period (every week on the weekly plan, every month on the yearly plan) and don’t carry over to the next one. Credits from packs don’t expire and are used after plan credits. Credits have no cash value, can’t be transferred, sold or exchanged, and belong to your account.",
          "Subscriptions are bought through the App Store or Google Play, billed by them, and renew automatically until you cancel in your store account settings before the renewal date. You keep your plan until the end of the period you paid for. If a renewal payment fails, the store may keep your plan active for a short time while it retries, without new credits. Prices are shown in the app before you buy. Refunds are decided by Apple or Google under their rules; when a purchase is refunded or a subscription ends early, the credits it gave that are left are removed. Deleting your account doesn’t cancel a subscription.",
        ],
      },
      {
        id: "ip",
        h: "Our intellectual property",
        body: [
          "The app, the website, the Chameleon AI name and logo, and their design and code belong to us or our licensors. You may use the app for your own personal, non-commercial purposes. You may freely use the documents generated for your own incidents.",
        ],
      },
      {
        id: "availability",
        h: "Availability and changes",
        body: [
          "We work to keep Chameleon AI available and secure, but we can’t guarantee it will be uninterrupted or error-free. Recording and emergency numbers are designed to work offline. We may change, suspend or end features, and we’ll give reasonable notice of important changes when we can.",
        ],
      },
      {
        id: "liability",
        h: "Disclaimer and limitation of liability",
        body: [
          "Chameleon AI is provided “as is”. To the extent permitted by law, we disclaim all warranties, and we are not liable for indirect or consequential damages, or for decisions you make based on AI output, official information, nearby places or documents generated by the app. Nothing in these terms limits liability that cannot be limited by law, or your rights as a consumer.",
        ],
      },
      {
        id: "termination",
        h: "Ending your use",
        body: [
          "You can stop using Chameleon AI and delete your account at any time from Settings → Account. We may suspend or end your access if you seriously or repeatedly break these terms. The sections on your content, intellectual property and liability survive.",
        ],
      },
      {
        id: "law",
        h: "Applicable law",
        body: [
          "These terms are governed by the laws of the Kingdom of Morocco, without depriving you of the protection of mandatory rules of the country where you live. We’ll try to resolve any disagreement with you amicably first: please contact us.",
        ],
      },
      {
        id: "changes",
        h: "Changes to these terms",
        body: [
          "We may update these terms. The date of the latest version is shown at the top. If a change is important, we’ll tell you in the app before it applies. Continuing to use Chameleon AI after that means you accept the new terms.",
        ],
      },
      {
        id: "contact",
        h: "Contact",
        body: [
          "Questions about these terms: <a href=\"mailto:chameleonai.contact@gmail.com\">chameleonai.contact@gmail.com</a>.",
        ],
      },
    ],
  },

  disclaimer: {
    title: "Disclaimer",
    lead: "Before you rely on Chameleon AI, please keep these points in mind. You accept them in the app before your first use, and again whenever they change.",
    sections: [
      {
        id: "legal",
        h: "Guidance, not legal advice",
        body: ["Chameleon AI gives general guidance to help you understand your situation and get organised. It is not legal advice and doesn’t replace a lawyer. Chameleon AI isn’t a lawyer, a law firm or an official service."],
      },
      {
        id: "emergency",
        h: "Not an emergency service",
        body: ["If you or someone else is in danger, call your local emergency number first. The emergency numbers shown in the app are a convenience; always follow local instructions."],
      },
      {
        id: "ai",
        h: "The AI can make mistakes",
        body: ["Reports, plans and documents are generated by artificial intelligence. They describe what the evidence appears to show, separate what’s confirmed from what’s uncertain, and don’t decide who is at fault. They can still be incomplete or wrong: review them before relying on them or sharing them."],
      },
      {
        id: "official",
        h: "Official information can change",
        body: ["We check official information against the official page it comes from and show its status: verified, general information or requires confirmation. Procedures, deadlines and contact details change, so confirm them with the office concerned."],
      },
      {
        id: "privacy",
        h: "Respect other people’s privacy",
        body: ["When you record, respect the privacy and image rights of the people around you and the law where you are. Record only what you need."],
      },
      {
        id: "processing",
        h: "Processing by Google’s AI",
        body: ["When you ask for an analysis, your evidence is processed by Google’s AI, possibly outside your country. See our <a href=\"{privacy}\">Privacy Policy</a>."],
      },
    ],
  },

  deleteAccount: {
    title: "Delete your account",
    lead: "You can delete your Chameleon AI account and its data at any time, from the app or by email.",
    appTitle: "From the app (the fastest way)",
    appSteps: [
      "Open Chameleon AI, go to <strong>Settings → Account</strong> and open your profile (or tap your picture at the top of Home).",
      "Tap <strong>Delete account</strong>.",
      "Confirm with Face ID, your fingerprint or your passcode, then slide to delete.",
      "Choose whether incidents saved on this device are erased too.",
    ],
    appNote: "Want a copy first? Use <strong>Settings → Privacy & security → Download my data</strong>. Have a subscription? Cancel it first in your App Store or Google Play account settings: deleting your account doesn’t cancel it.",
    emailTitle: "By email",
    emailText: "If you no longer have the app, write to us from the email address of your account. We’ll confirm the request and delete your account within 30 days.",
    emailButton: "Request deletion by email",
    emailSubject: "Account deletion request",
    deletedTitle: "What is deleted",
    deleted: [
      "Your account (sign-in, name, email, profile picture)",
      "Every incident you sent for analysis, with its reports, answers, plans, progress and documents",
      "Your encrypted evidence in storage, and any copy held for an AI analysis",
      "Your recovery passphrase backup, your notification tokens and your notification inbox",
      "Your plan and credit records: balance, purchases and activity",
      "Your preferences and server chain-of-custody records",
    ],
    keptTitle: "What may be kept",
    kept: [
      "Incidents saved on your device, if you choose to keep them there. You can delete them from the app, or by uninstalling it.",
      "A coded fingerprint of your email address (never the address itself), with no link to your account, so the free analysis stays one per email address.",
      "Purchase records kept by Apple, Google and RevenueCat under their own terms.",
      "Anonymous usage events and error reports with no link to your account, for a limited time.",
      "Information we must keep by law, if any, for the time the law requires.",
    ],
  },

  notFound: {
    title: "Page not found",
    text: "The page you’re looking for doesn’t exist or has moved.",
    cta: "Back to home",
  },
};
