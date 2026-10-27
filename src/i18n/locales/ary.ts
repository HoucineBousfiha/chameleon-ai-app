// Moroccan Darija, Arabic script. Needs review by a native speaker (PLAN.md, open risk 4).
import type { Translation } from "./en";

export const ary: Translation = {
  brand: {
    // Kept in Latin script in every language (decision: no Arabic wordmark in v1).
    name: "Chameleon AI",
    a11yLabel: "شاميليون AI، دليل الحوادث",
  },
  common: {
    back: "رجع",
  },
  onboarding: {
    step: "الخطوة {{current}} من {{total}}",
    next: "التالي",
    language: {
      slogan: "صوّر اللحظة.\nوحنا نوجّهوك.",
      title: "ختار اللغة ديالك",
      listLabel: "اللغات",
      optionHint: "كيبيّن التطبيق بهاد اللغة",
      continue: "كمّل",
    },
    capture: {
      title: "صوّر اللحظة",
      body: "سجّل اللي واقع بضغطة وحدة: فيديو، تصويرة، صوت ولا كتابة.",
      offline: "خدام بلا أنترنيت وبلا حساب",
      private: "كيتحفظ غير عندك فالتيليفون",
      proof: "فيه الوقت والبصمة ديالو باش يكون دليل",
    },
    guide: {
      title: "حنا نوجّهوك",
      body: "الذكاء الاصطناعي كيشوف داكشي اللي سجّلتي وكيعطيك الخطوات الجاية بوضوح، حسب الإجراءات الرسمية.",
      disclaimerTitle: "قبل ما تبدا",
      notLegalAdvice:
        "هادي غير توجيهات، ماشي استشارة قانونية، وما كتعوّضش المحامي.",
      notEmergency:
        "هادا ماشي خدمة ديال الطوارئ. إلا كنتي فخطر، عيّط لـ 19 (البوليس) ولا 15 (الإسعاف).",
      privacy: "احترم الخصوصية ديال الناس ملي كتسجّل.",
      processing:
        "ملي كتطلب التحليل، الأدلة ديالك كيتعالجو بالذكاء الاصطناعي ديال Google، وممكن يكون برّا البلاد ديالك.",
      accept: "فهمت",
      slideHint: "سحب باش تأكّد",
      acceptA11yHint: "نقر جوج مرات باش تقبل وتحلّ التطبيق",
    },
  },
  home: {
    recordTitle: "سجّل حادثة",
    recordModes: "فيديو • تصويرة",
    recordHint: "كيحلّ الكاميرا باش تسجّل الأدلة",
    recentTitle: "الحوادث الأخيرة ديالك",
    viewAll: "شوف كلشي",
  },
  incident: {
    untitled: "حادثة بلا عنوان",
    statusDraft: "مسودة",
    videos: "فيديوات: {{count}}",
    photos: "تصاور: {{count}}",
  },
  record: {
    close: "سدّ",
    modeVideo: "فيديو",
    modePhoto: "تصويرة",
    flipCamera: "بدّل الكاميرا",
    lightOn: "شعل الضو",
    lightOff: "طفي الضو",
    startRecording: "بدا التسجيل",
    stopRecording: "وقّف التسجيل",
    takePhoto: "صوّر",
    done: "صافي",
    saving: "كيتحفظ…",
    saved: "تحفظ",
    saveFailed: "ما قدرناش نحفظو هاد التسجيل. عاود جرّب.",
    noSound: "بلا صوت",
    elapsed: "كيسجّل، {{time}}",
    permissionTitle: "خلّي التطبيق يستعمل الكاميرا",
    permissionBody:
      "باش تسجّل حادثة، Chameleon AI محتاج الكاميرا، والميكرو باش يتسجّل الصوت. كلشي كيبقى عندك فالتيليفون.",
    permissionAllow: "كمّل",
    permissionDeniedTitle: "الكاميرا مسدودة",
    permissionDeniedBody:
      "حلّ الكاميرا لـ Chameleon AI من الإعدادات باش تسجّل حادثة.",
    openSettings: "حلّ الإعدادات",
  },
  tabs: {
    home: "الرئيسية",
    incidents: "الحوادث",
    settings: "الإعدادات",
  },
  incidents: {
    title: "الحوادث",
    emptyTitle: "ما كاين حتى حادثة دابا",
    emptyBody: "الحوادث اللي كتسجّل غادي يبانو هنا، حتى بلا أنترنيت.",
  },
  emergency: {
    title: "نمرات الطوارئ",
    police: "البوليس",
    gendarmerie: "الجدارمية",
    ambulance: "الإسعاف",
    fire: "الوقاية المدنية",
    callA11y: "عيّط لـ{{service}}، {{number}}",
    cannotCallTitle: "ما يمكنش تعيّط",
    cannotCallBody: "هاد الجهاز ما كيعيّطش. عيّط لـ {{number}} من شي تيليفون.",
  },
  settings: {
    title: "الإعدادات",
    preferences: "التفضيلات",
    language: "اللغة",
    appearance: "الشكل",
    appearanceSystem: "بحال التيليفون",
    appearanceLight: "فاتح",
    appearanceDark: "غامق",
    about: "على التطبيق",
    version: "النسخة {{version}}",
    developer: "المطوّر",
    resetOnboarding: "رجّع الإعداد من الأول",
  },
};
