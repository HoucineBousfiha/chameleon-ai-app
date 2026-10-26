// Moroccan Darija, Arabic script. Needs review by a native speaker (PLAN.md, open risk 4).
import type { Translation } from "./en";

export const ary: Translation = {
  brand: {
    a11yLabel: "شاميليون AI، دليل الحوادث",
  },
  onboarding: {
    back: "رجع",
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
    comingSoon: "الصفحة الرئيسية جاية قريب.",
    resetOnboarding: "رجّع الإعداد من الأول (للمطورين)",
  },
};
