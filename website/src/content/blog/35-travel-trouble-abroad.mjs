export default {
  id: "travel-trouble-abroad",
  order: 35,
  date: "2026-11-01",
  category: "safety",
  image: { query: "traveler backpack city map worried" },
  related: ["emergency-numbers-worldwide", "lost-id-passport", "phone-stolen"],
  en: {
    slug: "what-to-do-when-something-goes-wrong-abroad",
    title: "Something went wrong abroad: theft, accident or scam on a trip",
    description: "A stolen wallet in another country, a rental car accident, a tourist scam. Who to call, how to report it in a foreign language, how your embassy and travel insurance can help.",
    takeaways: [
      "Save the <strong>local emergency number and your embassy’s</strong> before you leave.",
      "Report thefts and accidents to the <strong>local police</strong> and get a written report for your insurer.",
      "Call your <strong>travel insurance assistance line</strong> early: they can advance costs and find help.",
      "Your <strong>embassy or consulate</strong> can issue emergency travel documents, not pay your bills.",
    ],
    body: [
      "Problems feel bigger far from home: a different language, unfamiliar procedures, no one to call. Most issues travellers face (theft, lost documents, minor accidents, scams) can be handled with a few calls in the right order. A little preparation before the trip makes the difference.",
      { h2: "Before you leave" },
      {
        ul: [
          "Save the local emergency numbers (see {post:emergency-numbers-worldwide}), your embassy’s phone number and your insurer’s assistance line.",
          "Keep copies of your passport, visa, licence and insurance, on paper and in a secure place online.",
          "Note your cards’ blocking numbers and your phone’s IMEI (see {post:find-imei-number}).",
          "Share your itinerary with someone at home.",
        ],
      },
      { h2: "If you’re robbed" },
      "Get to a safe place, block your cards and phone (see {post:phone-stolen} and {post:bank-card-fraud}), then report the theft to the local police. Ask for a copy of the report, even in the local language: your insurer and embassy will ask for it. If your passport was taken, see {post:lost-id-passport}.",
      { h2: "If you have an accident" },
      "Follow the same steps as at home: safety, emergency services, photos and details (see {post:car-accident-what-to-do}). With a rental car, call the rental company’s emergency line straight away and follow its procedure: they usually require a police report or an accident form. Never sign a document in a language you don’t understand without a translation.",
      { h2: "Tourist scams to know" },
      {
        ul: [
          "Unofficial taxis with no meter, or a “closed” hotel and a driver who takes you elsewhere.",
          "A friendly stranger who insists on guiding you, then demands money.",
          "Card terminals that “fail” and charge you twice, or payment in your home currency at a bad rate.",
          "Fake police officers asking to check your wallet. Real officers can show ID; ask to go to a station.",
        ],
      },
      { h2: "Who can help" },
      {
        ul: [
          "<strong>Travel insurance assistance:</strong> medical help, advancing hospital costs, repatriation, legal assistance depending on your contract.",
          "<strong>Your embassy or consulate:</strong> emergency passports, a list of local lawyers and doctors, contact with family, help if you’re arrested. They can’t pay fines or bills or interfere with local justice.",
          "<strong>Your bank:</strong> emergency cards or cash transfers in some cases.",
        ],
      },
      { note: "Chameleon AI follows the country you’re in: it shows the local emergency numbers, works offline, and builds next steps from official sources of the country where the incident happened, in English, French or Arabic." },
    ],
    faq: [
      { q: "Do I need a police report from abroad for my insurance?", a: "Usually yes for theft and accidents. Get one before you leave the country if you can; it’s much harder to obtain afterwards." },
      { q: "The police report is in a language I don’t speak. Is that a problem?", a: "Insurers generally accept foreign reports, sometimes with a translation. Ask the officer to note the key facts clearly, and keep your own written account in your language." },
      { q: "Can my embassy get me a lawyer?", a: "Embassies usually provide a list of local lawyers but don’t pay for them or act as your lawyer. Ask your travel insurance whether it covers legal assistance." },
    ],
  },
  fr: {
    slug: "probleme-a-l-etranger-que-faire",
    title: "Un problème à l’étranger : vol, accident ou arnaque en voyage",
    description: "Un portefeuille volé dans un autre pays, un accident en voiture de location, une arnaque aux touristes. Qui appeler, comment porter plainte dans une langue étrangère, comment votre ambassade et votre assurance voyage peuvent aider.",
    takeaways: [
      "Enregistrez <strong>le numéro d’urgence local et celui de votre ambassade</strong> avant de partir.",
      "Signalez vols et accidents à la <strong>police locale</strong> et obtenez un document écrit pour votre assureur.",
      "Appelez tôt l’<strong>assistance de votre assurance voyage</strong> : elle peut avancer des frais et trouver de l’aide.",
      "Votre <strong>ambassade ou consulat</strong> peut délivrer des documents de voyage d’urgence, pas payer vos factures.",
    ],
    body: [
      "Les problèmes semblent plus gros loin de chez soi : une autre langue, des procédures inconnues, personne à appeler. La plupart des soucis des voyageurs (vol, papiers perdus, petits accidents, arnaques) se règlent avec quelques appels dans le bon ordre. Un peu de préparation avant le départ fait la différence.",
      { h2: "Avant de partir" },
      {
        ul: [
          "Enregistrez les numéros d’urgence locaux (voir {post:emergency-numbers-worldwide}), le numéro de votre ambassade et la ligne d’assistance de votre assureur.",
          "Gardez des copies de votre passeport, visa, permis et assurance, sur papier et dans un espace sécurisé en ligne.",
          "Notez les numéros d’opposition de vos cartes et l’IMEI de votre téléphone (voir {post:find-imei-number}).",
          "Partagez votre itinéraire avec un proche resté chez vous.",
        ],
      },
      { h2: "Si vous êtes volé" },
      "Mettez-vous en sécurité, bloquez cartes et téléphone (voir {post:phone-stolen} et {post:bank-card-fraud}), puis déclarez le vol à la police locale. Demandez une copie de la déclaration, même dans la langue locale : votre assureur et votre ambassade la demanderont. Si votre passeport a été pris, voir {post:lost-id-passport}.",
      { h2: "En cas d’accident" },
      "Suivez les mêmes étapes que chez vous : sécurité, secours, photos et coordonnées (voir {post:car-accident-what-to-do}). Avec une voiture de location, appelez tout de suite l’assistance du loueur et suivez sa procédure : il exige en général un rapport de police ou un constat. Ne signez jamais un document dans une langue que vous ne comprenez pas sans traduction.",
      { h2: "Les arnaques aux touristes à connaître" },
      {
        ul: [
          "Taxis non officiels sans compteur, ou hôtel « fermé » et chauffeur qui vous emmène ailleurs.",
          "Un inconnu sympathique qui insiste pour vous guider, puis réclame de l’argent.",
          "Terminaux de paiement qui « échouent » et vous débitent deux fois, ou paiement dans votre devise à un mauvais taux.",
          "De faux policiers qui demandent à vérifier votre portefeuille. Les vrais peuvent montrer leur carte ; proposez d’aller au commissariat.",
        ],
      },
      { h2: "Qui peut aider" },
      {
        ul: [
          "<strong>L’assistance de l’assurance voyage :</strong> aide médicale, avance des frais d’hôpital, rapatriement, assistance juridique selon le contrat.",
          "<strong>Votre ambassade ou consulat :</strong> passeports d’urgence, liste d’avocats et de médecins locaux, contact avec la famille, aide en cas d’arrestation. Ils ne peuvent pas payer amendes ou factures, ni intervenir dans la justice locale.",
          "<strong>Votre banque :</strong> cartes de dépannage ou envoi d’argent dans certains cas.",
        ],
      },
      { note: "Chameleon AI suit le pays où vous êtes : il affiche les numéros d’urgence locaux, fonctionne hors ligne et établit les prochaines étapes à partir des sources officielles du pays où l’incident a eu lieu, en français, en anglais ou en arabe." },
    ],
    faq: [
      { q: "Faut-il une déclaration de police étrangère pour mon assurance ?", a: "En général oui pour un vol ou un accident. Obtenez-la avant de quitter le pays si possible ; elle est bien plus difficile à obtenir ensuite." },
      { q: "La déclaration est dans une langue que je ne parle pas. Est-ce un problème ?", a: "Les assureurs acceptent en général les déclarations étrangères, parfois avec une traduction. Demandez à l’agent de noter clairement les faits essentiels, et gardez votre propre récit écrit dans votre langue." },
      { q: "Mon ambassade peut-elle me trouver un avocat ?", a: "Les ambassades fournissent en général une liste d’avocats locaux, mais ne les paient pas et ne vous représentent pas. Demandez à votre assurance voyage si elle couvre l’assistance juridique." },
    ],
  },
  ar: {
    slug: "what-to-do-when-something-goes-wrong-abroad",
    title: "مشكلة في الخارج: سرقة أو حادث أو احتيال أثناء السفر",
    description: "محفظة مسروقة في بلد آخر، حادث بسيارة مكتراة، احتيال على السياح. بمن تتصل، وكيف تبلّغ بلغة أجنبية، وكيف تساعدك سفارتك وتأمين السفر.",
    takeaways: [
      "احفظ <strong>رقم الطوارئ المحلي ورقم سفارتك</strong> قبل السفر.",
      "بلّغ <strong>الشرطة المحلية</strong> عن السرقات والحوادث واحصل على وثيقة مكتوبة لشركة التأمين.",
      "اتصل مبكرًا بـ<strong>خط المساعدة في تأمين السفر</strong>: يمكنه تسبيق المصاريف وإيجاد المساعدة.",
      "يمكن لـ<strong>سفارتك أو قنصليتك</strong> إصدار وثائق سفر مستعجلة، لا دفع فواتيرك.",
    ],
    body: [
      "تبدو المشاكل أكبر بعيدًا عن الوطن: لغة مختلفة، وإجراءات غير مألوفة، ولا أحد تتصل به. معظم ما يواجهه المسافرون (السرقة، ضياع الوثائق، الحوادث البسيطة، الاحتيال) يُعالَج ببضع مكالمات بالترتيب الصحيح. وقليل من الاستعداد قبل السفر يصنع الفرق.",
      { h2: "قبل السفر" },
      {
        ul: [
          "احفظ أرقام الطوارئ المحلية (راجع {post:emergency-numbers-worldwide}) ورقم سفارتك وخط المساعدة لدى شركة تأمينك.",
          "احتفظ بنسخ من جوازك وتأشيرتك ورخصتك وتأمينك، ورقيًا وفي مكان آمن على الإنترنت.",
          "دوّن أرقام إيقاف بطاقاتك ورقم IMEI لهاتفك (راجع {post:find-imei-number}).",
          "شارك مسار رحلتك مع شخص بقي في البلد.",
        ],
      },
      { h2: "إن تعرضت للسرقة" },
      "انتقل إلى مكان آمن، وأوقف بطاقاتك وهاتفك (راجع {post:phone-stolen} و{post:bank-card-fraud})، ثم بلّغ الشرطة المحلية عن السرقة. اطلب نسخة من التصريح ولو باللغة المحلية: ستطلبها شركة التأمين والسفارة. وإن سُرق جوازك، فراجع {post:lost-id-passport}.",
      { h2: "إن تعرضت لحادث" },
      "اتبع الخطوات نفسها كما في بلدك: السلامة، والطوارئ، والصور، والمعلومات (راجع {post:car-accident-what-to-do}). ومع السيارة المكتراة، اتصل فورًا بخط مساعدة شركة الكراء واتبع إجراءاتها: تشترط عادة محضرًا للشرطة أو استمارة حادث. ولا توقّع أبدًا وثيقة بلغة لا تفهمها دون ترجمة.",
      { h2: "عمليات احتيال على السياح يجب معرفتها" },
      {
        ul: [
          "سيارات أجرة غير رسمية دون عدّاد، أو فندق «مغلق» وسائق يأخذك إلى مكان آخر.",
          "غريب لطيف يصرّ على إرشادك، ثم يطلب المال.",
          "أجهزة دفع «تتعطل» فتخصم مرتين، أو الدفع بعملتك بسعر صرف سيئ.",
          "رجال شرطة مزيفون يطلبون تفتيش محفظتك. الشرطي الحقيقي يستطيع إظهار بطاقته؛ اقترح الذهاب إلى المركز.",
        ],
      },
      { h2: "من يمكنه المساعدة" },
      {
        ul: [
          "<strong>مساعدة تأمين السفر:</strong> المساعدة الطبية، وتسبيق مصاريف المستشفى، والإعادة إلى الوطن، والمساعدة القانونية حسب العقد.",
          "<strong>سفارتك أو قنصليتك:</strong> جوازات مستعجلة، وقائمة بالمحامين والأطباء المحليين، والتواصل مع العائلة، والمساعدة عند الاعتقال. لكنها لا تدفع الغرامات أو الفواتير ولا تتدخل في القضاء المحلي.",
          "<strong>بنكك:</strong> بطاقات مستعجلة أو تحويلات نقدية في بعض الحالات.",
        ],
      },
      { note: "يتبع Chameleon AI البلد الذي توجد فيه: يعرض أرقام الطوارئ المحلية، ويعمل دون إنترنت، ويعدّ الخطوات التالية من المصادر الرسمية للبلد الذي وقع فيه الحادث، بالعربية أو الفرنسية أو الإنجليزية." },
    ],
    faq: [
      { q: "هل أحتاج تصريحًا من الشرطة الأجنبية لتأميني؟", a: "عادة نعم في السرقة والحوادث. احصل عليه قبل مغادرة البلد إن استطعت؛ فالحصول عليه بعد ذلك أصعب بكثير." },
      { q: "التصريح بلغة لا أتحدثها. هل هذه مشكلة؟", a: "تقبل شركات التأمين عادة التصاريح الأجنبية، أحيانًا مع ترجمة. اطلب من الموظف تدوين الوقائع الأساسية بوضوح، واحتفظ بروايتك المكتوبة بلغتك." },
      { q: "هل تستطيع سفارتي توفير محامٍ لي؟", a: "تقدم السفارات عادة قائمة بالمحامين المحليين، لكنها لا تدفع أتعابهم ولا تمثلك. اسأل تأمين السفر إن كان يغطي المساعدة القانونية." },
    ],
  },
};
