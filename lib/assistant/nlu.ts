/**
 * Query understanding for the BJC assistant (chat + voice). Pure and deterministic, so every rule is unit-tested
 * and nothing here can reach a database or an LLM.
 *
 *   raw text → normalise (spelling, speech errors, repeated words, Telugu-English mixing) → language
 *   → intent + entities (date, subject, which child) → follow-up resolution from the conversation context
 *   → a clarification question when two readings are possible.
 *
 * Personal intents (attendance, marks, homework…) are only ever answered from the signed-in user's own records
 * (see personal.ts); this module never decides WHO the user is.
 */
export type Lang = 'en' | 'te' | 'hi';

export const PERSONAL_INTENTS = ['attendance', 'absence_reason', 'timetable', 'homework', 'marks', 'fees', 'exams', 'notices', 'teacher_contact', 'study_material', 'progress'] as const;
export type PersonalIntent = (typeof PERSONAL_INTENTS)[number];

export type DateRef = { kind: 'today' | 'yesterday' | 'tomorrow' | 'week' | 'month' | 'weekday'; day?: number };

/** What the client sends back each turn. Only hints: the server re-checks everything (child against the session). */
export interface Context {
  intent?: PersonalIntent | null;
  date?: DateRef | null;
  subject?: string | null;
  /** profile key of the child last talked about (re-validated against the session every turn) */
  child?: string | null;
  lang?: Lang | null;
  /** last public topic (knowledge-base section), for follow-ups like "what documents are required?" */
  topic?: string | null;
}

export interface Understanding {
  raw: string;
  /** cleaned English-ish text used for intent matching and search */
  normalized: string;
  /** words we corrected, e.g. [["sun","son"],["attandance","attendance"]] — shown back to the user */
  corrections: [string, string][];
  lang: Lang;
  /** the user wrote Telugu in English letters (Tenglish) */
  tenglish: boolean;
  intent: PersonalIntent | null;
  /** the user clearly means their own / their child's records (my, my son, he, she…) */
  personalMarker: boolean;
  date: DateRef | null;
  subject: string | null;
  /** a name mentioned in the text, for matching against the user's own children */
  nameHint: string | null;
  /** intent or entities were taken from the previous turn */
  followUp: boolean;
  /** 0–1: how sure we are of the reading; below 0.5 we ask before answering personal questions */
  confidence: number;
}

// ---------------------------------------------------------------- normalisation

/** Common misspellings and speech-recognition slips → the intended word (only for words in our domain). */
const FIXES: Record<string, string> = {
  sun: 'son', sunn: 'son', sone: 'son', dauter: 'daughter', doughter: 'daughter', daugter: 'daughter', daughtr: 'daughter', dotter: 'daughter',
  attandance: 'attendance', atendance: 'attendance', attendence: 'attendance', atendence: 'attendance', attendace: 'attendance', attandence: 'attendance', attendnce: 'attendance', atandance: 'attendance', 'at tendance': 'attendance',
  yestarday: 'yesterday', yesterdy: 'yesterday', yestday: 'yesterday', yesturday: 'yesterday', yesteday: 'yesterday', yday: 'yesterday', ystrdy: 'yesterday',
  tomorow: 'tomorrow', tommorow: 'tomorrow', tommorrow: 'tomorrow', tmrw: 'tomorrow', tmr: 'tomorrow', tdy: 'today', tody: 'today', todays: 'today', "today's": 'today',
  marx: 'marks', mark: 'marks', makrs: 'marks', mraks: 'marks', scor: 'score', scores: 'score', reslt: 'result', resuls: 'results', resluts: 'results',
  homewrk: 'homework', homwork: 'homework', hw: 'homework', homeworks: 'homework', asignment: 'assignment', assignmnt: 'assignment', assigment: 'assignment',
  fess: 'fees', fee: 'fees', feez: 'fees', fes: 'fees', dues: 'due',
  timtable: 'timetable', timetabel: 'timetable', timetble: 'timetable', shedule: 'schedule', schedual: 'schedule', schedul: 'schedule',
  exm: 'exam', exams: 'exam', examination: 'exam', examinations: 'exam', exame: 'exam', tests: 'test',
  techer: 'teacher', teachr: 'teacher', teecher: 'teacher', tutor: 'teacher', noticee: 'notice', notices: 'notice', circular: 'notice', circulars: 'notice', announcement: 'notice', announcements: 'notice',
  absant: 'absent', absnt: 'absent', abscent: 'absent', apsent: 'absent', presant: 'present', presnt: 'present',
  maths: 'maths', math: 'maths', mathematics: 'maths', mathes: 'maths', phisics: 'physics', physic: 'physics', chemestry: 'chemistry', chemistri: 'chemistry', biolgy: 'biology',
  wat: 'what', wht: 'what', whats: 'what', "what's": 'what', pls: 'please', plz: 'please', ur: 'your',
  hez: 'he', shez: 'she',
};

/** Two-word phrases written apart. */
const PHRASES: [RegExp, string][] = [
  [/\bhome\s+work\b/g, 'homework'],
  [/\btime\s+table\b/g, 'timetable'],
  [/\bclass\s+teacher\b/g, 'classteacher'],
  [/\bstudy\s+materials?\b/g, 'studymaterial'],
  [/\bday before yesterday\b/g, 'daybeforeyesterday'],
  [/\bthis week\b/g, 'thisweek'],
  [/\blast week\b/g, 'thisweek'],
  [/\bthis month\b/g, 'thismonth'],
  [/\blast month\b/g, 'thismonth'],
];

/**
 * Telugu written in English letters (and a few Hindi words) → English. A word here also marks the message as
 * Tenglish, so the reply comes back in Telugu.
 */
const TENGLISH: Record<string, string> = {
  entha: 'how much', enta: 'how much', enthaa: 'how much', yenta: 'how much', yentha: 'how much', enni: 'how many', ennii: 'how many',
  ela: 'how', elaa: 'how', yela: 'how', emiti: 'what', enti: 'what', yenti: 'what', endhuku: 'why', enduku: 'why', yenduku: 'why', eppudu: 'when', yeppudu: 'when', ekkada: 'where', yekkada: 'where',
  naa: 'my', na: 'my', maa: 'my', mana: 'our', meeru: 'you', nenu: 'i', nannu: 'me',
  abbayi: 'son', abbai: 'son', kodukku: 'son', koduku: 'son', ammayi: 'daughter', ammai: 'daughter', kuthuru: 'daughter', kuturu: 'daughter', pillalu: 'children', pilladu: 'son', pilla: 'daughter',
  ivala: 'today', ivvala: 'today', eeroju: 'today', iroju: 'today', ivaala: 'today', ninna: 'yesterday', ninnaa: 'yesterday', monna: 'daybeforeyesterday', repu: 'tomorrow', reepu: 'tomorrow',
  unda: 'is there', undha: 'is there', undi: 'is', ledu: 'not', ledhu: 'not', raledu: 'absent', raaledu: 'absent', vachada: 'present', vachaada: 'present', vachindi: 'present', vachinda: 'present', vellada: 'went', vellindi: 'went',
  kavali: 'need', kaavali: 'need', cheppandi: 'tell', cheppu: 'tell', chupinchu: 'show', chupinchandi: 'show', choopinchu: 'show', chudali: 'see',
  kattali: 'due', kattaali: 'due', baaki: 'pending', baki: 'pending', panilu: 'homework', paatalu: 'classes', klaslu: 'classes', parikshalu: 'exam', pariksha: 'exam', guruvu: 'teacher', sir: 'sir', madam: 'madam',
  gurinchi: 'about', ki: 'to', lo: 'in', ga: '', gaa: '', andi: '', garu: '', ra: '', amma: '', nanna: '',
};
/** Words that only appear in romanised Telugu — enough on their own to switch the reply to Telugu. */
const TENGLISH_STRONG = /\b(entha|enta|enthaa|yentha|enni|ela|elaa|emiti|enti|yenti|endhuku|enduku|eppudu|ekkada|naa|maa|abbayi|abbai|koduku|ammayi|ammai|kuthuru|ivala|ivvala|eeroju|ninna|monna|repu|unda|undi|ledu|raledu|vachada|vachindi|kavali|cheppandi|chupinchu|kattali|baaki|gurinchi|andi|garu)\b/i;

/** Hindi in English letters (the site also serves Hindi). */
const HINGLISH: Record<string, string> = { kitna: 'how much', kitne: 'how many', kya: 'what', kyon: 'why', kyun: 'why', kab: 'when', aaj: 'today', mera: 'my', meri: 'my', beta: 'son', beti: 'daughter', batao: 'tell', hai: '' };
const HINGLISH_STRONG = /\b(kitna|kitne|kyon|kyun|batao|mera|meri|beta|beti)\b/i;

function editDistance(a: string, b: string, max: number) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      best = Math.min(best, cur[j]);
    }
    if (best > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

/** Domain words a long misspelling may be corrected to (edit distance 1, or 2 for 8+ letters). */
const DOMAIN = ['attendance', 'yesterday', 'tomorrow', 'homework', 'assignment', 'timetable', 'schedule', 'daughter', 'teacher', 'classteacher', 'results', 'present', 'absent', 'physics', 'chemistry', 'biology', 'botany', 'zoology', 'english', 'sanskrit', 'telugu', 'notice', 'progress', 'performance', 'material', 'pending', 'balance', 'instalment', 'upcoming', 'admission', 'documents', 'hostel', 'transport', 'scholarship'];

export function detectLang(s: string): { lang: Lang; tenglish: boolean } {
  if (/[ఀ-౿]/.test(s)) return { lang: 'te', tenglish: false };
  if (/[ऀ-ॿ]/.test(s)) return { lang: 'hi', tenglish: false };
  if (TENGLISH_STRONG.test(s)) return { lang: 'te', tenglish: true };
  if (HINGLISH_STRONG.test(s)) return { lang: 'hi', tenglish: false };
  return { lang: 'en', tenglish: false };
}

export function normalize(raw: string): { text: string; corrections: [string, string][] } {
  const corrections: [string, string][] = [];
  let s = raw.toLowerCase().replace(/[’`]/g, "'").replace(/[^\p{L}\p{M}\p{N}\s'?%-]/gu, ' ');
  for (const [re, to] of PHRASES) s = s.replace(re, to);
  const out: string[] = [];
  for (const w0 of s.split(/\s+/).filter(Boolean)) {
    const w = w0.replace(/^'+|'+$/g, '');
    const bare = w.replace(/'s$/, '').replace(/\?$/, '');
    let to: string | undefined = FIXES[w] ?? FIXES[bare] ?? TENGLISH[bare] ?? HINGLISH[bare];
    if (to === undefined && /^[a-z]{5,}$/.test(bare) && !DOMAIN.includes(bare)) {
      const max = bare.length >= 8 ? 2 : 1;
      to = DOMAIN.find((d) => d[0] === bare[0] && editDistance(bare, d, max) <= max);
    }
    const word = to ?? bare;
    // plural / spelling-variant fixes (mark→marks, exams→exam) are not meaning changes, so they are not listed
    if (to !== undefined && to !== bare && to !== '' && !(bare in TENGLISH) && !(bare in HINGLISH) && !to.startsWith(bare) && !bare.startsWith(to)) corrections.push([bare, to]);
    if (!word) continue;
    // repeated words from speech recognition ("my my son son") are dropped
    if (out[out.length - 1] === word) continue;
    out.push(word);
  }
  return { text: out.join(' ').replace(/\s+/g, ' ').trim(), corrections };
}

// ---------------------------------------------------------------- intents and entities

const TE = {
  attendance: /హాజరు|అటెండెన్స్|అటెండన్స్|గైర్హాజరు|రాలేదు|వచ్చాడా|వచ్చిందా/,
  why: /ఎందుకు|కారణం/,
  timetable: /టైమ్\s?టేబుల్|టైంటేబుల్|క్లాసులు|తరగతులు|పీరియడ్/,
  homework: /హోంవర్క్|హోమ్\s?వర్క్|ఇంటిపని|అసైన్‌?మెంట్/,
  marks: /మార్కులు|మార్కు|ఫలితాలు|ర్యాంక్|రిజల్ట్/,
  fees: /ఫీజు|రుసుము|బకాయి|కట్టాల/,
  exams: /పరీక్ష|ఎగ్జామ్|టెస్ట్/,
  notices: /నోటీసు|ప్రకటన|సర్క్యులర్/,
  teacher: /టీచర్|ఉపాధ్యాయ|క్లాస్ టీచర్|మెంటర్/,
  material: /స్టడీ మెటీరియల్|నోట్స్|మెటీరియల్/,
  progress: /ప్రగతి|ప్రోగ్రెస్|పనితీరు/,
  mine: /నా |మా |మీ అబ్బాయి|అబ్బాయి|అమ్మాయి|కొడుకు|కూతురు|నా$/,
  today: /ఈ\s?రోజు|ఇవాళ|నేడు/,
  yesterday: /నిన్న/,
  tomorrow: /రేపు/,
};
const HI = {
  attendance: /हाज़िरी|हाजिरी|उपस्थिति|अटेंडेंस|गैरहाज़िर|अनुपस्थित/,
  why: /क्यों|कारण/,
  timetable: /टाइम\s?टेबल|समय\s?सारणी|कक्षाएँ/,
  homework: /होमवर्क|गृहकार्य/,
  marks: /अंक|मार्क्स|नंबर|रिजल्ट|परिणाम/,
  fees: /फीस|शुल्क|बकाया/,
  exams: /परीक्षा|एग्जाम|टेस्ट/,
  notices: /सूचना|नोटिस/,
  teacher: /शिक्षक|टीचर|अध्यापक/,
  material: /स्टडी मटेरियल|नोट्स/,
  progress: /प्रगति|प्रदर्शन/,
  mine: /मेरा|मेरी|मेरे|हमारा|बेटा|बेटी|बच्चा|बच्चे/,
  today: /आज/,
  yesterday: /कल/,
  tomorrow: /कल/,
};

const MINE = /\b(my|mine|our|son|daughter|child|children|kid|kids|ward|he|she|him|her|his|hers)\b/;
const PRONOUN = /\b(he|she|him|her|his|hers)\b/;
const SUBJECTS: [RegExp, string][] = [
  [/\bmaths\b|గణితం|గణితము|गणित/, 'Maths'],
  [/\bphysics\b|భౌతిక|भौतिकी/, 'Physics'],
  [/\bchemistry\b|రసాయన|रसायन/, 'Chemistry'],
  [/\bbotany\b|వృక్ష/, 'Botany'],
  [/\bzoology\b|జంతు/, 'Zoology'],
  [/\bbiology\b|జీవ|जीव/, 'Biology'],
  [/\benglish\b|ఇంగ్లీష్|अंग्रेज़ी/, 'English'],
  [/\bsanskrit\b|సంస్కృత|संस्कृत/, 'Sanskrit'],
  [/\btelugu\b(?! medium)/, 'Telugu'],
];
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

function intentOf(n: string, raw: string): PersonalIntent | null {
  const T = (k: keyof typeof TE) => TE[k].test(raw) || (k in HI && HI[k as keyof typeof HI].test(raw));
  const why = /\b(why|reason)\b/.test(n) || T('why');
  const absentish = /\b(absent|leave|miss(ed)?|not come|didn't come|did not come|not present)\b/.test(n) || /రాలేదు|గైర్హాజరు|गैरहाज़िर|अनुपस्थित/.test(raw);
  if (why && absentish) return 'absence_reason';
  if (/\b(contact|call|talk|speak|message|meet|reach|number of)\b.*\b(classteacher|teacher|mentor|sir|madam)\b|\b(classteacher|mentor)\b/.test(n) || T('teacher')) return 'teacher_contact';
  if (/\b(homework|assignment|assignments)\b/.test(n) || T('homework')) return 'homework';
  if (/\b(attendance|present|absent|absence|came to college|come to college|attend)\b/.test(n) || T('attendance')) return 'attendance';
  if (/\b(timetable|schedule|periods?|classes today|today's classes|class timings)\b/.test(n) || T('timetable')) return 'timetable';
  if (/\b(studymaterial|notes|materials?|question papers?|previous papers?)\b/.test(n) || T('material')) return 'study_material';
  if (/\b(progress|performance|improve|improving|weak|strong)\b/.test(n) || T('progress')) return 'progress';
  if (/\b(marks|score|result|results|rank|grade|percentage|got in|scored)\b/.test(n) || T('marks')) return 'marks';
  if (/\b(fees|due|pending amount|balance|instalments?|installments?|paid|payment|outstanding)\b/.test(n) || T('fees')) return 'fees';
  if (/\b(exam|test|unit test|weekly test)\b/.test(n) || T('exams')) return 'exams';
  if (/\b(notice|news|holiday|holidays)\b/.test(n) || T('notices')) return 'notices';
  return null;
}

function dateOf(n: string, raw: string): DateRef | null {
  if (/\bdaybeforeyesterday\b/.test(n)) return { kind: 'weekday', day: -2 };
  if (/\byesterday\b/.test(n) || TE.yesterday.test(raw)) return { kind: 'yesterday' };
  if (/\btomorrow\b/.test(n) || TE.tomorrow.test(raw)) return { kind: 'tomorrow' };
  if (/\btoday\b|\bnow\b/.test(n) || TE.today.test(raw) || HI.today.test(raw)) return { kind: 'today' };
  if (/\bthisweek\b/.test(n)) return { kind: 'week' };
  if (/\bthismonth\b/.test(n)) return { kind: 'month' };
  const wd = WEEKDAYS.findIndex((d) => new RegExp(`\\b${d}\\b`).test(n));
  if (wd >= 0) return { kind: 'weekday', day: wd };
  return null;
}

/** "Ravi's marks", "marks of Ravi", "for Sita" → "Ravi" / "Sita" (matched only against the user's own children). */
function nameOf(raw: string): string | null {
  const m = raw.match(/\b([A-Z][a-z]{2,})(?:'s|’s)\b/) ?? raw.match(/\b(?:of|for)\s+([A-Z][a-z]{2,})\b/);
  if (!m) return null;
  const n = m[1];
  return /^(What|When|Where|Which|How|Show|Tell|Today|Yesterday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|Maths|Physics|Chemistry|Biology|English|Telugu|Bhargava|NEET|JEE)$/i.test(n) ? null : n;
}

/** Fees questions about the college's published fee table ("What is the NEET fee?") are public, not personal. */
const PUBLIC_FEES = /\b(neet|jee|iit|mpc|bipc|long term|hostel|course|courses|program|programme|structure|scholarship|bsat|per year|yearly|admission|admissions|join|joining|apply|ssc|10th|gpa|eligibility|seat|seats)\b/;
/** Exam questions about the course/entrance exams (JEE, NEET dates) are public. */
const PUBLIC_EXAM = /\b(neet|jee|eamcet|eapcet|mains?|advanced|entrance|bsat|scholarship|admission|join)\b/;
/** Admission-shaped questions ("my daughter got 9.8 GPA, how much scholarship?") are never about enrolled marks. */
const ADMISSION = /\b(scholarship|bsat|ssc|10th|gpa|admission|admissions|join|joining|apply|eligib\w*|seat|seats)\b/;

const FOLLOW_UP = /^(and|what about|how about|also|then|same|for|on)\b|^(and )?(yesterday|today|tomorrow|this ?week|this ?month|monday|tuesday|wednesday|thursday|friday|saturday|maths|physics|chemistry|biology|botany|zoology|english)\b|\b(he|she|him|her|his)\b/;

export function understand(input: string, ctx: Context = {}): Understanding {
  // zero-width joiners (common in typed Telugu: టైమ్‌టేబుల్) would break word matching
  const raw = input.replace(/[\u200B-\u200D\uFEFF]/g, '');
  const { text: n, corrections } = normalize(raw);
  const det = detectLang(raw);
  // keep the language the user chose until they write in another one (a one- or two-word reply like
  // "yesterday?" or "Ravi" after a Telugu conversation stays Telugu; a full English sentence switches)
  const lang: Lang = det.lang !== 'en' || !ctx.lang || n.split(' ').length > 2 ? det.lang : ctx.lang;
  let intent = intentOf(n, raw);
  const date = dateOf(n, raw);
  const subject = SUBJECTS.find(([re]) => re.test(n) || re.test(raw))?.[1] ?? null;
  let personalMarker = MINE.test(n) || TE.mine.test(raw) || HI.mine.test(raw);

  // college fee table / entrance exams / admission questions are public even when a parent says "my son"
  if (intent === 'fees' && PUBLIC_FEES.test(n)) intent = null;
  if (intent === 'exams' && PUBLIC_EXAM.test(n)) intent = null;
  if ((intent === 'marks' || intent === 'progress') && ADMISSION.test(n)) intent = null;

  // Follow-ups: "and yesterday?", "what about maths?", "how many marks did he get?" reuse the last personal intent.
  let followUp = false;
  if (!intent && ctx.intent && (FOLLOW_UP.test(n) || date || subject) && n.split(' ').length <= 8) {
    intent = ctx.intent;
    followUp = true;
    personalMarker = true;
  }
  if (intent && ctx.intent && PRONOUN.test(n)) followUp = true;

  // Confidence: every personal reading is stated back to the user; heavy rewriting or a bare word lowers it.
  let confidence = intent ? 0.9 : 0.6;
  const words = n.split(' ').filter(Boolean).length;
  // every word rewritten ("sun yestarday") → confirm first; most words rewritten → answer but say how we read it
  const rewritten = corrections.length / Math.max(1, words);
  if (rewritten > 0.75) confidence -= 0.45;
  else if (rewritten > 0.5) confidence -= 0.3;
  if (words <= 1 && !followUp) confidence -= 0.2;
  return { raw, normalized: n, corrections, lang, tenglish: det.tenglish, intent, personalMarker, date: date ?? (followUp && intent === ctx.intent ? ctx.date ?? null : null), subject: subject ?? (followUp && intent === ctx.intent ? ctx.subject ?? null : null), nameHint: nameOf(raw), followUp, confidence: Math.max(0, Math.min(1, confidence)) };
}

/**
 * Rewrites a short public follow-up with the previous topic ("What documents are required?" right after
 * intermediate admissions → "admission documents required"), so retrieval keeps the conversation's subject.
 */
export function withTopic(q: string, topic: string | null | undefined) {
  if (!topic) return q;
  const short = normalize(q).text.split(' ').length <= 7;
  const refers = /\b(it|that|this|those|them|there|its|same|also|and|what about|how about|required|needed|documents?|fees?|eligibility|timings?|duration|last date|process)\b/i.test(q);
  return short && refers && !q.toLowerCase().includes(topic.toLowerCase()) ? `${q} ${topic}` : q;
}

// ---------------------------------------------------------------- dates

/** Resolves a DateRef to concrete IST dates. Weekday names mean the most recent such day (today included). */
export function resolveDate(d: DateRef | null, today: string): { from: string; to: string; label: string } | null {
  if (!d) return null;
  const add = (date: string, n: number) => {
    const x = new Date(`${date}T00:00:00Z`);
    x.setUTCDate(x.getUTCDate() + n);
    return x.toISOString().slice(0, 10);
  };
  switch (d.kind) {
    case 'today': return { from: today, to: today, label: 'today' };
    case 'yesterday': { const y = add(today, -1); return { from: y, to: y, label: 'yesterday' }; }
    case 'tomorrow': { const t = add(today, 1); return { from: t, to: t, label: 'tomorrow' }; }
    case 'week': return { from: add(today, -6), to: today, label: 'the last 7 days' };
    case 'month': return { from: add(today, -29), to: today, label: 'the last 30 days' };
    case 'weekday': {
      if (d.day !== undefined && d.day < 0) { const x = add(today, d.day); return { from: x, to: x, label: 'the day before yesterday' }; }
      const now = new Date(`${today}T00:00:00Z`).getUTCDay();
      const back = (now - (d.day ?? now) + 7) % 7;
      const x = add(today, -back);
      return { from: x, to: x, label: WEEKDAYS[d.day ?? now].replace(/^./, (c) => c.toUpperCase()) };
    }
  }
}

// ---------------------------------------------------------------- unclear speech

export const UNCLEAR: Record<Lang, string> = {
  en: "Sorry, I couldn't understand that clearly. Could you repeat?",
  te: 'క్షమించండి, మీరు చెప్పింది సరిగ్గా అర్థం కాలేదు. మరొకసారి చెప్పగలరా?',
  hi: 'माफ़ कीजिए, मैं ठीक से समझ नहीं पाई। क्या आप दोबारा बता सकते हैं?',
};
