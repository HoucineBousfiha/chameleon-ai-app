// Modern Standard Arabic. Needs review by a native speaker (PLAN.md, open risk 4).
import type { Translation } from "./en";

export const ar: Translation = {
  brand: {
    // Kept in Latin script in every language (decision: no Arabic wordmark in v1).
    name: "Chameleon AI",
    a11yLabel: "شاميليون AI، دليل الحوادث",
  },
  common: {
    back: "رجوع",
  },
  onboarding: {
    step: "الخطوة {{current}} من {{total}}",
    next: "التالي",
    language: {
      slogan: "وثِّق اللحظة.\nونحن نرشدك.",
      title: "اختر لغتك",
      listLabel: "اللغات",
      optionHint: "يعرض التطبيق بهذه اللغة",
      continue: "متابعة",
    },
    capture: {
      title: "وثِّق اللحظة",
      body: "سجّل ما يحدث بلمسة واحدة: فيديو أو صورة أو صوت أو نص.",
      offline: "يعمل دون اتصال ودون حساب",
      private: "يُحفظ بشكل خاص على هاتفك",
      proof: "مؤرَّخ وموثَّق ليكون دليلًا",
    },
    guide: {
      title: "نحن نرشدك",
      body: "يحلّل الذكاء الاصطناعي ما سجّلته ويقدّم لك الخطوات التالية بوضوح، وفق الإجراءات الرسمية المعمول بها.",
      disclaimerTitle: "قبل أن تبدأ",
      notLegalAdvice: "هذه إرشادات وليست استشارة قانونية، ولا تغني عن محامٍ.",
      notEmergency:
        "هذا ليس خدمة طوارئ. إذا كنت في خطر، اتصل بالرقم 19 (الشرطة) أو 15 (الإسعاف).",
      privacy: "احترم خصوصية الآخرين عند التسجيل.",
      processing:
        "عند طلب التحليل، تُعالَج أدلتك بواسطة الذكاء الاصطناعي من Google، وقد يتم ذلك خارج بلدك.",
      accept: "فهمت",
      slideHint: "اسحب للتأكيد",
      acceptA11yHint: "انقر مرتين للقبول وفتح التطبيق",
    },
  },
  home: {
    recordTitle: "سجّل حادثًا",
    recordModes: "فيديو • صورة",
    recordHint: "يفتح الكاميرا لتسجيل الأدلة",
    recentTitle: "حوادثك الأخيرة",
    viewAll: "عرض الكل",
  },
  incident: {
    untitled: "حادث بلا عنوان",
    statusDraft: "مسودة",
    videos: "فيديوهات: {{count}}",
    photos: "صور: {{count}}",
  },
  record: {
    close: "إغلاق",
    modeVideo: "فيديو",
    modePhoto: "صورة",
    flipCamera: "تبديل الكاميرا",
    lightOn: "تشغيل الضوء",
    lightOff: "إطفاء الضوء",
    startRecording: "بدء التسجيل",
    stopRecording: "إيقاف التسجيل",
    takePhoto: "التقاط صورة",
    done: "تم",
    saving: "جارٍ الحفظ…",
    saved: "تم الحفظ",
    saveFailed: "تعذّر حفظ هذا التسجيل. حاول مرة أخرى.",
    noSound: "بدون صوت",
    elapsed: "جارٍ التسجيل، {{time}}",
    permissionTitle: "اسمح بالوصول إلى الكاميرا",
    permissionBody:
      "لتسجيل حادث، يحتاج Chameleon AI إلى الكاميرا، وإلى الميكروفون لتسجيل الصوت. يبقى كل شيء على هاتفك.",
    permissionAllow: "متابعة",
    permissionDeniedTitle: "الوصول إلى الكاميرا متوقف",
    permissionDeniedBody:
      "فعّل وصول Chameleon AI إلى الكاميرا من الإعدادات لتسجيل حادث.",
    openSettings: "فتح الإعدادات",
  },
  tabs: {
    home: "الرئيسية",
    incidents: "الحوادث",
    settings: "الإعدادات",
  },
  incidents: {
    title: "الحوادث",
    emptyTitle: "لا توجد حوادث بعد",
    emptyBody: "ستظهر هنا الحوادث التي تسجّلها، حتى دون اتصال.",
  },
  emergency: {
    title: "أرقام الطوارئ",
    police: "الشرطة",
    gendarmerie: "الدرك",
    ambulance: "الإسعاف",
    fire: "الوقاية المدنية",
    callA11y: "اتصل بـ{{service}}، {{number}}",
    cannotCallTitle: "تعذّر الاتصال",
    cannotCallBody:
      "لا يمكن لهذا الجهاز إجراء مكالمات. اتصل بالرقم {{number}} من هاتف.",
  },
  settings: {
    title: "الإعدادات",
    preferences: "التفضيلات",
    language: "اللغة",
    appearance: "المظهر",
    appearanceSystem: "النظام",
    appearanceLight: "فاتح",
    appearanceDark: "داكن",
    about: "حول التطبيق",
    version: "الإصدار {{version}}",
    developer: "المطوّر",
    resetOnboarding: "إعادة ضبط التهيئة",
  },
};
