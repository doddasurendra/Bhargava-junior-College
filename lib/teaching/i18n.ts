import type { Lang } from '../i18n';

/**
 * Student-app labels for notes, DPPs and notifications in English / Telugu / Hindi.
 * TODO(college): have a native speaker review the Telugu and Hindi strings.
 */
const D = {
  newForYou: ['New for you', 'మీ కోసం కొత్తవి', 'आपके लिए नया'],
  seeAll: ['See all', 'అన్నీ చూడండి', 'सब देखें'],
  notifications: ['Notifications', 'నోటిఫికేషన్లు', 'सूचनाएँ'],
  noNotifications: ['Nothing new yet.', 'ఇంకా కొత్తవి ఏమీ లేవు.', 'अभी कुछ नया नहीं है।'],
  markAllRead: ['Mark all as read', 'అన్నీ చదివినట్లు గుర్తించు', 'सभी को पढ़ा हुआ करें'],
  notes: ['Notes & Study Material', 'నోట్స్ & స్టడీ మెటీరియల్', 'नोट्स और अध्ययन सामग्री'],
  noNotes: ['Your teachers haven’t shared anything yet.', 'మీ ఉపాధ్యాయులు ఇంకా ఏమీ పంచుకోలేదు.', 'आपके शिक्षकों ने अभी कुछ साझा नहीं किया है।'],
  download: ['Download', 'డౌన్‌లోడ్', 'डाउनलोड'],
  open: ['Open', 'తెరవండి', 'खोलें'],
  watch: ['Watch', 'చూడండి', 'देखें'],
  dpps: ['Daily Practice Papers (DPPs)', 'డైలీ ప్రాక్టీస్ పేపర్లు (DPPలు)', 'डेली प्रैक्टिस पेपर्स (DPP)'],
  dppsShort: ['DPPs', 'DPPలు', 'DPP'],
  noDpps: ['No DPPs right now.', 'ప్రస్తుతం DPPలు లేవు.', 'अभी कोई DPP नहीं है।'],
  due: ['Due', 'గడువు', 'अंतिम समय'],
  start: ['Start', 'ప్రారంభించండి', 'शुरू करें'],
  continue: ['Continue', 'కొనసాగించండి', 'जारी रखें'],
  submit: ['Submit', 'సమర్పించండి', 'जमा करें'],
  submitted: ['Submitted', 'సమర్పించారు', 'जमा किया'],
  missed: ['Missed', 'మిస్ అయింది', 'छूट गया'],
  score: ['Score', 'స్కోరు', 'अंक'],
  solutions: ['Solutions', 'సమాధానాలు', 'हल'],
  solutionsLater: ['Solutions open after the due time.', 'గడువు తర్వాత సమాధానాలు కనిపిస్తాయి.', 'हल अंतिम समय के बाद दिखेंगे।'],
  solutionsAfterSubmit: ['Solutions open after you submit.', 'సమర్పించిన తర్వాత సమాధానాలు కనిపిస్తాయి.', 'जमा करने के बाद हल दिखेंगे।'],
  askDoubt: ['Ask doubt', 'సందేహం అడగండి', 'संदेह पूछें'],
  timeLeft: ['Time left', 'మిగిలిన సమయం', 'बचा समय'],
  questions: ['questions', 'ప్రశ్నలు', 'प्रश्न'],
  closed: ['Closed: the due time has passed.', 'ముగిసింది: గడువు దాటిపోయింది.', 'बंद: अंतिम समय निकल गया।'],
  waitingMarks: ['Short answers are being marked by your teacher.', 'చిన్న సమాధానాలను మీ ఉపాధ్యాయులు దిద్దుతున్నారు.', 'छोटे उत्तर आपके शिक्षक जाँच रहे हैं।'],
  paper: ['Question paper', 'ప్రశ్నాపత్రం', 'प्रश्न पत्र'],
  answerKey: ['Answer key', 'జవాబు కీ', 'उत्तर कुंजी'],
  yourAnswer: ['Your answer', 'మీ జవాబు', 'आपका उत्तर'],
  correct: ['Correct answer', 'సరైన జవాబు', 'सही उत्तर'],
  turnOnAlerts: ['Turn on notifications', 'నోటిఫికేషన్లు ఆన్ చేయండి', 'सूचनाएँ चालू करें'],
  alertsOn: ['Notifications are on for this phone.', 'ఈ ఫోన్‌కు నోటిఫికేషన్లు ఆన్‌లో ఉన్నాయి.', 'इस फ़ोन पर सूचनाएँ चालू हैं।'],
  alertsBlocked: ['Notifications are blocked in this browser’s settings.', 'ఈ బ్రౌజర్ సెట్టింగ్‌లలో నోటిఫికేషన్లు బ్లాక్ చేయబడ్డాయి.', 'इस ब्राउज़र की सेटिंग में सूचनाएँ बंद हैं।'],
  alertsIos: ['On iPhone, add this app to your Home Screen first (Share → Add to Home Screen), then turn notifications on.', 'iPhoneలో ముందుగా ఈ యాప్‌ను హోమ్ స్క్రీన్‌కు జోడించండి (Share → Add to Home Screen), తర్వాత నోటిఫికేషన్లు ఆన్ చేయండి.', 'iPhone पर पहले इस ऐप को होम स्क्रीन पर जोड़ें (Share → Add to Home Screen), फिर सूचनाएँ चालू करें।'],
  extraPractice: ['Extra practice: question bank, XP & goals', 'అదనపు ప్రాక్టీస్: ప్రశ్నల బ్యాంక్, XP & లక్ష్యాలు', 'अतिरिक्त अभ्यास: प्रश्न बैंक, XP और लक्ष्य'],
  attempt: ['Attempt', 'ప్రయత్నించండి', 'हल करें'],
  numericAnswer: ['Your numerical answer', 'మీ సంఖ్యా జవాబు', 'आपका संख्यात्मक उत्तर'],
  shortAnswer: ['Write your answer', 'మీ జవాబు రాయండి', 'अपना उत्तर लिखें'],
  chooseOne: ['Choose one', 'ఒకటి ఎంచుకోండి', 'एक चुनें'],
  chooseAll: ['Choose all that are correct', 'సరైనవన్నీ ఎంచుకోండి', 'सभी सही विकल्प चुनें'],
  confirmSubmit: ['Submit now? You can’t change your answers after this.', 'ఇప్పుడే సమర్పించాలా? తర్వాత జవాబులు మార్చలేరు.', 'अभी जमा करें? इसके बाद उत्तर नहीं बदल सकेंगे।'],
  newBadge: ['New', 'కొత్తది', 'नया'],
} as const;

export type TKey = keyof typeof D;
const IDX: Record<Lang, number> = { en: 0, te: 1, hi: 2 };
export const tt = (lang: Lang, k: TKey) => D[k][IDX[lang] ?? 0];
export const ttAll = (lang: Lang) => Object.fromEntries(Object.keys(D).map((k) => [k, tt(lang, k as TKey)])) as Record<TKey, string>;
