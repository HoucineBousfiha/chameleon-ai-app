// Modern Standard Arabic. Needs review by a native speaker (PLAN.md, open risk 4).
import type { Translation } from "./en";

export const ar: Translation = {
  brand: {
    a11yLabel: "شاميليون AI، دليل الحوادث",
  },
  onboarding: {
    back: "رجوع",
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
    comingSoon: "الصفحة الرئيسية قادمة قريبًا.",
    resetOnboarding: "إعادة ضبط التهيئة (للمطورين)",
  },
};
