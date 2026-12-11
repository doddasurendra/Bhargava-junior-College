import 'server-only';
import { canSeeFees, FEES_PARENT_ONLY, getAppUser, hasConsent, type AppUser } from '../app/service';
import type { Profile } from '../app/types';
import { getCrmRepo } from '../crm/repo';
import { addDays, formatDate, todayIST, weekday } from '../dates';
import { formatINR } from '../fees';
import { getRecordStore } from '../records';
import { aiQueryAudit } from '../records/collections';
import { batchMaterials, batchRegisters, batchTests, batchTimetable, noticesFor, studentResults } from '../school/academics';
import { duesForStudent } from '../school/accounts';
import { homeworkForBatch, submissionsForStudent } from '../school/backoffice';
import { batchOf } from '../school/common';
import { attendanceSummary } from '../school/logic';
import { teachersFor } from '../school/mentoring';
import { resolveDate, type Context, type Lang, type PersonalIntent, type Understanding } from './nlu';

/**
 * Personal answers for signed-in students and parents (chat + voice). Rules:
 * - WHO is asking comes only from the server session cookie (getAppUser), never from the message or the client.
 * - A parent sees only children linked to their phone (resolveProfiles); a student only themselves. A name in
 *   the question is matched only against those profiles; any other name gets "I can only show…".
 * - Same data functions as the app pages, so scoping matches what the pages show. Wellbeing data is never read.
 * - Answers are built from records, not generated: nothing can be invented. Every read is written to ai_query_audit.
 * - Personal answers are NOT stored in the shared chat transcript (which counsellors and the LLM can see).
 */

export type Viewer = { kind: 'visitor' } | { kind: 'family'; u: AppUser; consent: boolean };

export async function currentViewer(): Promise<Viewer> {
  try {
    const u = await getAppUser();
    if (!u) return { kind: 'visitor' };
    return { kind: 'family', u, consent: await hasConsent(u.phone) };
  } catch {
    return { kind: 'visitor' };
  }
}

export interface PersonalReply {
  reply: string;
  links: { label: string; href: string }[];
  suggestions: string[];
  ctx: Context;
  /** the user is shown this answer only; it is not saved to the shared conversation */
  private: true;
}

const ENROLLED_ONLY: PersonalIntent[] = ['attendance', 'absence_reason', 'homework', 'timetable', 'teacher_contact'];

type Enrolled = Extract<Profile, { kind: 'parent' | 'student' }>;
const enrolledOf = (u: AppUser) => u.profiles.filter((p): p is Enrolled => (p.kind === 'parent' || p.kind === 'student') && !(p.kind === 'student' && p.pending));
const first = (name: string) => name.split(' ')[0];
const L = (lang: Lang, en: string, te: string, hi?: string) => (lang === 'te' ? te : lang === 'hi' ? hi ?? en : en);
const day = (d: string) => formatDate(d, { weekday: 'short', day: 'numeric', month: 'short' });
const TE_LABEL: Record<string, string> = { today: 'ఈ రోజు', yesterday: 'నిన్న', tomorrow: 'రేపు', 'the last 7 days': 'గత 7 రోజులు', 'the last 30 days': 'గత 30 రోజులు', 'the day before yesterday': 'మొన్న' };

const SIGN_IN = (lang: Lang): PersonalReply => ({
  reply: L(
    lang,
    'Attendance, marks, homework and fees are private. Please sign in to the Student & Parent app first (parents with their registered mobile, students with their College ID), then ask me again.',
    'హాజరు, మార్కులు, హోంవర్క్, ఫీజు వివరాలు వ్యక్తిగతమైనవి. ముందుగా Student & Parent app లో సైన్ ఇన్ చేయండి (తల్లిదండ్రులు రిజిస్టర్డ్ మొబైల్‌తో, విద్యార్థులు College ID తో), తర్వాత మళ్ళీ అడగండి.',
    'उपस्थिति, अंक, होमवर्क और फीस निजी जानकारी है। पहले Student & Parent app में साइन इन करें, फिर दोबारा पूछें।',
  ),
  links: [{ label: 'Sign in', href: '/app/login' }],
  suggestions: [],
  ctx: {},
  private: true,
});

/** Child chosen for this question: a name the user typed (only among their own), the last child talked about, then the active profile. */
function pickProfile(u: AppUser, un: Understanding, ctx: Context): { p: Enrolled } | { ask: Enrolled[] } | { notMine: string; mine: Enrolled[] } | null {
  const mine = enrolledOf(u);
  if (!mine.length) return null;
  if (un.nameHint) {
    const hit = mine.filter((p) => p.name.toLowerCase().split(/\s+/).includes(un.nameHint!.toLowerCase()));
    if (hit.length === 1) return { p: hit[0] };
    if (!hit.length) return { notMine: un.nameHint, mine };
  }
  const prev = ctx.child ? mine.find((p) => p.key === ctx.child) : undefined;
  if (prev && un.followUp) return { p: prev };
  const active = u.active && mine.find((p) => p.key === u.active!.key);
  if (active) return { p: active };
  if (mine.length === 1) return { p: mine[0] };
  return { ask: mine };
}

const LABEL: Record<PersonalIntent, [string, string]> = {
  attendance: ['attendance', 'హాజరు'],
  absence_reason: ['absence reason', 'గైర్హాజరు కారణం'],
  timetable: ['timetable', 'టైమ్‌టేబుల్'],
  homework: ['homework', 'హోంవర్క్'],
  marks: ['marks', 'మార్కులు'],
  fees: ['fee dues', 'ఫీజు బకాయి'],
  exams: ['upcoming exams', 'రాబోయే పరీక్షలు'],
  notices: ['notices', 'నోటీసులు'],
  teacher_contact: ['class teacher contact', 'క్లాస్ టీచర్ సంప్రదింపు'],
  study_material: ['study materials', 'స్టడీ మెటీరియల్'],
  progress: ['academic progress', 'చదువు ప్రగతి'],
};

/** Follow-up chips per intent, phrased so the NLU reads them back exactly. */
function nextSteps(intent: PersonalIntent, lang: Lang, parent: boolean): string[] {
  const te = lang === 'te';
  const m: Record<PersonalIntent, string[]> = {
    attendance: te ? ['గైర్హాజరు కారణం ఏమిటి?', 'ఈ నెల హాజరు', 'క్లాస్ టీచర్‌ను సంప్రదించాలి'] : [parent ? 'Why was my child absent?' : 'Why was I absent?', "This month's attendance", 'Contact the class teacher'],
    absence_reason: te ? ['క్లాస్ టీచర్‌ను సంప్రదించాలి', 'ఈ నెల హాజరు'] : ['Contact the class teacher', "This month's attendance"],
    timetable: te ? ['రేపటి టైమ్‌టేబుల్', 'పెండింగ్ హోంవర్క్'] : ["Tomorrow's timetable", 'Pending homework'],
    homework: te ? ['రేపటి టైమ్‌టేబుల్', 'రాబోయే పరీక్షలు'] : ["Tomorrow's timetable", 'Upcoming exams'],
    marks: te ? ['చదువు ప్రగతి చూపించు', 'రాబోయే పరీక్షలు'] : ['Show academic progress', 'Upcoming exams'],
    fees: te ? ['ఫీజు ఎలా కట్టాలి?'] : ['How can I pay the fees?'],
    exams: te ? ['తాజా మార్కులు', 'స్టడీ మెటీరియల్'] : ['Latest marks', 'Study materials'],
    notices: te ? ['రాబోయే పరీక్షలు', 'ఈ రోజు హాజరు'] : ['Upcoming exams', "Today's attendance"],
    teacher_contact: te ? ['ఈ రోజు హాజరు', 'తాజా మార్కులు'] : ["Today's attendance", 'Latest marks'],
    study_material: te ? ['పెండింగ్ హోంవర్క్', 'రాబోయే పరీక్షలు'] : ['Pending homework', 'Upcoming exams'],
    progress: te ? ['తాజా మార్కులు', 'ఈ నెల హాజరు'] : ['Latest marks', "This month's attendance"],
  };
  return m[intent];
}

const MARK: Record<string, [string, string]> = { present: ['Present', 'హాజరు'], absent: ['Absent', 'గైర్హాజరు'], late: ['Late (counted present)', 'ఆలస్యం (హాజరుగా లెక్క)'], leave: ['On approved leave', 'అనుమతి సెలవు'] };

async function audit(u: AppUser, p: Enrolled, un: Understanding, count: number) {
  try {
    await aiQueryAudit.put(getRecordStore(), { actorId: `app:${p.key}`.slice(0, 80), role: p.kind, query: un.raw.slice(0, 500) || '-', intent: un.intent ?? 'none', resultCount: count, studentIds: [p.studentId], at: new Date().toISOString() });
  } catch (e) {
    console.error('[assistant] personal audit failed', (e as Error).message);
  }
}

/**
 * Answers a personal question for the signed-in family, or returns null when the question is not personal (the
 * public knowledge-base assistant handles it). Visitors asking about "my son's attendance" get a sign-in prompt.
 */
export async function personalAnswer(un: Understanding, viewer: Viewer, ctx: Context = {}, today = todayIST()): Promise<PersonalReply | null> {
  const intent = un.intent;
  if (!intent) return null;
  const lang = un.lang;
  // Visitors: only questions that can only mean an enrolled student get the sign-in prompt; fees, marks, exams
  // and materials may be prospective parents asking about admission, so the public assistant answers them.
  if (viewer.kind === 'visitor') return un.personalMarker && ENROLLED_ONLY.includes(intent) ? SIGN_IN(lang) : null;
  const { u } = viewer;
  const mine = enrolledOf(u);
  // applicants, alumni, pending sign-ups: no student records yet → only "my …" questions get an explanation
  if (!mine.length) {
    if (!un.personalMarker) return null;
    const pending = u.profiles.some((p) => p.kind === 'student' && p.pending);
    return {
      reply: pending
        ? L(lang, 'Your sign-up is still being verified by the admin office. Attendance, marks and homework appear here once it is approved.', 'మీ సైన్-అప్ ఇంకా అడ్మిన్ ఆఫీస్ ధృవీకరణలో ఉంది. ఆమోదం తర్వాత హాజరు, మార్కులు, హోంవర్క్ ఇక్కడ కనిపిస్తాయి.')
        : L(lang, 'Student records appear once the College ID is issued. You can follow the admission at Track admission.', 'College ID ఇచ్చిన తర్వాత విద్యార్థి వివరాలు కనిపిస్తాయి. అడ్మిషన్ స్థితిని Track admission లో చూడవచ్చు.'),
      links: pending ? [] : [{ label: 'Track admission', href: '/track' }],
      suggestions: [],
      ctx: { lang },
      private: true,
    };
  }
  // DPDP Act 2023: the privacy notice must be accepted before any record is shown (same gate as the app)
  if (!viewer.consent) {
    return { reply: L(lang, 'Before I can show student records, please accept the privacy notice in the app.', 'విద్యార్థి వివరాలు చూపించే ముందు, దయచేసి యాప్‌లో గోప్యతా నోటీసును అంగీకరించండి.'), links: [{ label: 'Privacy notice', href: '/app/consent' }], suggestions: [], ctx: { lang }, private: true };
  }

  const pick = pickProfile(u, un, ctx);
  if (!pick) return null;
  if ('notMine' in pick) {
    return { reply: L(lang, `I can only show records for ${pick.mine.map((p) => first(p.name)).join(', ')}, linked to this sign-in.`, `ఈ సైన్-ఇన్‌కు లింక్ అయిన ${pick.mine.map((p) => first(p.name)).join(', ')} వివరాలు మాత్రమే చూపించగలను.`), links: [], suggestions: pick.mine.map((p) => `${first(p.name)}'s ${LABEL[intent][0]}`), ctx: { intent, lang }, private: true };
  }
  if ('ask' in pick) {
    return { reply: L(lang, 'Which child do you mean?', 'ఏ పిల్లల గురించి అడుగుతున్నారు?', 'आप किस बच्चे के बारे में पूछ रहे हैं?'), links: [], suggestions: pick.ask.map((p) => `${first(p.name)}'s ${LABEL[intent][0]}`), ctx: { intent, date: un.date, subject: un.subject, lang }, private: true };
  }
  const p = pick.p;
  const parent = p.kind === 'parent';
  const who = parent ? first(p.name) : L(lang, 'you', 'మీరు');
  const whose = parent ? `${first(p.name)}'s` : L(lang, 'your', 'మీ');
  const nextCtx: Context = { intent, date: un.date, subject: un.subject, child: p.key, lang };

  // Low confidence (heavy rewriting of what was heard): confirm before opening any record.
  if (un.confidence < 0.5) {
    const canon = `Show ${whose} ${LABEL[intent][0]}${un.date ? ` for ${resolveDate(un.date, today)!.label}` : ''}`;
    return { reply: L(lang, `Did you mean: “${canon}”?`, `మీరు అడిగింది ఇదేనా: “${canon}”?`), links: [], suggestions: [canon], ctx: nextCtx, private: true };
  }

  const b = await batchOf(p.studentId);
  const header = L(lang, `Showing ${whose} ${LABEL[intent][0]}`, `${parent ? `${first(p.name)} ` : ''}${LABEL[intent][1]} వివరాలు`);
  const r0 = resolveDate(un.date, today);
  const range = r0 && lang === 'te' ? { ...r0, label: TE_LABEL[r0.label] ?? r0.label } : r0;
  let lines: string[] = [];
  let links: { label: string; href: string }[] = [];
  let count = 0;

  switch (intent) {
    case 'attendance':
    case 'absence_reason': {
      const from = range?.from ?? addDays(today, -29);
      const to = range ? (range.to > today ? today : range.to) : today;
      const regs = b ? (await batchRegisters(b.id, from, to)) : [];
      const marked = regs.filter((r) => r.marks[p.studentId]).sort((a, c) => a.date.localeCompare(c.date));
      count = marked.length;
      links = [{ label: 'Attendance', href: '/app/attendance' }];
      if (intent === 'absence_reason') {
        const absences = marked.filter((r) => r.marks[p.studentId] === 'absent');
        const last = absences[absences.length - 1];
        if (!last) {
          lines.push(L(lang, `No absence is recorded for ${who} ${range ? `for ${range.label}` : 'in the last 30 days'}.`, `${range ? range.label : 'గత 30 రోజుల్లో'} ${who} గైర్హాజరు నమోదు కాలేదు.`));
        } else {
          const reason = last.remarks?.[p.studentId];
          lines.push(reason
            ? L(lang, `Absent on ${day(last.date)}. Teacher's remark: “${reason}”.`, `${day(last.date)} న గైర్హాజరు. టీచర్ నోట్: “${reason}”.`)
            : L(lang, `Absent on ${day(last.date)}. No reason was recorded by the teacher. You can message the class teacher to explain or ask for a correction.`, `${day(last.date)} న గైర్హాజరు. టీచర్ కారణం నమోదు చేయలేదు. వివరణ లేదా సవరణ కోసం క్లాస్ టీచర్‌కు మెసేజ్ చేయవచ్చు.`));
          if (parent) links.push({ label: 'Message the class teacher', href: '/app/messages' });
        }
        break;
      }
      if (range && range.from === range.to) {
        const r = marked.find((x) => x.date === range.from);
        if (weekday(range.from) === 0) lines.push(L(lang, `${day(range.from)} is a Sunday: no classes.`, `${day(range.from)} ఆదివారం: తరగతులు లేవు.`));
        else if (!r) lines.push(L(lang, `No attendance has been recorded for ${who} on ${day(range.from)} yet.`, `${day(range.from)} న ${who} హాజరు ఇంకా నమోదు కాలేదు.`));
        else {
          const m = r.marks[p.studentId];
          lines.push(L(lang, `${day(range.from)}: ${MARK[m][0]}.`, `${day(range.from)}: ${MARK[m][1]}.`));
          const rem = r.remarks?.[p.studentId];
          if (rem) lines.push(L(lang, `Teacher's remark: “${rem}”.`, `టీచర్ నోట్: “${rem}”.`));
        }
      } else {
        const s = attendanceSummary(marked, p.studentId);
        if (!s.days) lines.push(L(lang, `No attendance is recorded for ${who} in ${range?.label ?? 'the last 30 days'}.`, `${range?.label ?? 'గత 30 రోజుల్లో'} హాజరు నమోదు కాలేదు.`));
        else {
          lines.push(L(lang, `${range ? 'Overall' : 'Last 30 days'}: ${s.pct ?? '–'}% (present ${s.present}, late ${s.late}, absent ${s.absent}, leave ${s.leave}, of ${s.days} marked days).`, `${range ? 'మొత్తం' : 'గత 30 రోజులు'}: ${s.pct ?? '–'}% (హాజరు ${s.present}, ఆలస్యం ${s.late}, గైర్హాజరు ${s.absent}, సెలవు ${s.leave}; మొత్తం ${s.days} రోజులు).`));
          if (s.absentDates.length) lines.push(L(lang, `Absent on: ${s.absentDates.slice(-5).map(day).join(', ')}.`, `గైర్హాజరు తేదీలు: ${s.absentDates.slice(-5).map(day).join(', ')}.`));
        }
      }
      break;
    }
    case 'timetable': {
      const date = range?.from ?? today;
      const wd = weekday(date);
      const tt = b ? (await batchTimetable(b.id)).filter((x) => x.day === wd && (!un.subject || x.subject.toLowerCase().includes(un.subject.toLowerCase()))) : [];
      count = tt.length;
      links = [{ label: 'Timetable', href: '/app/timetable' }];
      if (!b) lines.push(L(lang, 'The timetable appears once the batch is allotted.', 'బ్యాచ్ కేటాయించిన తర్వాత టైమ్‌టేబుల్ కనిపిస్తుంది.'));
      else if (wd === 0) lines.push(L(lang, `${day(date)} is a Sunday: no classes.`, `${day(date)} ఆదివారం: తరగతులు లేవు.`));
      else if (!tt.length) lines.push(L(lang, `No periods are set for ${day(date)}${un.subject ? ` in ${un.subject}` : ''}.`, `${day(date)} కి పీరియడ్లు లేవు.`));
      else lines.push(`${day(date)} (${b.data.name}):`, ...tt.map((x) => `• ${x.start}–${x.end} ${x.subject}${x.room ? ` · ${x.room}` : ''}`));
      break;
    }
    case 'homework': {
      const { open } = await homeworkForBatch(b?.id ?? null, today);
      const subs = await submissionsForStudent(p.studentId);
      const list = open.filter((h) => !un.subject || h.subject.toLowerCase().includes(un.subject.toLowerCase()));
      count = list.length;
      links = [{ label: 'Homework', href: '/app/homework' }];
      if (!list.length) lines.push(L(lang, `No pending homework${un.subject ? ` in ${un.subject}` : ''} for ${who}.`, `${who} కి పెండింగ్ హోంవర్క్ లేదు.`));
      else lines.push(...list.slice(0, 6).map((h) => `• ${h.subject}: ${h.title} — ${L(lang, 'due', 'గడువు')} ${day(h.dueOn)}${subs.has(h.id) ? L(lang, ' (submitted)', ' (సమర్పించారు)') : ''}`));
      break;
    }
    case 'marks':
    case 'progress': {
      const res = await studentResults(p.studentId);
      count = res.length;
      links = [{ label: 'Results', href: '/app/results' }];
      if (!res.length) { lines.push(L(lang, `No published marks for ${who} yet.`, `${who} కి ఇంకా ప్రచురించిన మార్కులు లేవు.`)); break; }
      if (intent === 'marks') {
        const latest = res[res.length - 1];
        const subj = un.subject ? Object.entries(latest.bySubject ?? {}).find(([k]) => k.toLowerCase().includes(un.subject!.toLowerCase())) : null;
        lines.push(L(lang, `Latest published test: ${latest.test.title} (${day(latest.test.date)}).`, `తాజా ప్రచురించిన పరీక్ష: ${latest.test.title} (${day(latest.test.date)}).`));
        if (un.subject && !subj) lines.push(L(lang, `${un.subject} marks are not recorded separately for this test.`, `ఈ పరీక్షలో ${un.subject} మార్కులు విడిగా నమోదు కాలేదు.`));
        if (subj) lines.push(`${subj[0]}: ${subj[1]}`);
        lines.push(L(lang, `Total: ${latest.score}/${latest.max} (${Math.round(latest.pct)}%), rank ${latest.rank} of ${latest.of}.`, `మొత్తం: ${latest.score}/${latest.max} (${Math.round(latest.pct)}%), ర్యాంక్ ${latest.rank} / ${latest.of}.`));
        if (!un.subject && Object.keys(latest.bySubject ?? {}).length) lines.push(Object.entries(latest.bySubject).map(([k, v]) => `${k} ${v}`).join(' · '));
      } else {
        const pcts = res.map((r) => Math.round(r.pct));
        const trend = pcts.length >= 2 ? pcts[pcts.length - 1] - pcts[0] : null;
        lines.push(L(lang, `${res.length} published tests. Scores: ${pcts.slice(-5).join('% → ')}%.`, `${res.length} ప్రచురించిన పరీక్షలు. స్కోర్లు: ${pcts.slice(-5).join('% → ')}%.`));
        if (trend !== null) lines.push(L(lang, trend > 0 ? `Up ${trend} points since the first test.` : trend < 0 ? `Down ${-trend} points since the first test.` : 'Steady since the first test.', trend > 0 ? `మొదటి పరీక్ష నుండి ${trend} పాయింట్లు పెరిగింది.` : trend < 0 ? `మొదటి పరీక్ష నుండి ${-trend} పాయింట్లు తగ్గింది.` : 'మొదటి పరీక్ష నుండి స్థిరంగా ఉంది.'));
        const regs = b ? await batchRegisters(b.id, addDays(today, -29), today) : [];
        const s = attendanceSummary(regs, p.studentId);
        if (s.pct !== null) lines.push(L(lang, `Attendance (30 days): ${s.pct}%.`, `హాజరు (30 రోజులు): ${s.pct}%.`));
      }
      break;
    }
    case 'fees': {
      links = [{ label: 'Fees', href: '/app/fees' }];
      if (!canSeeFees(p)) { lines.push(L(lang, FEES_PARENT_ONLY, 'ఫీజు వివరాలు మీ తల్లిదండ్రులు/గార్డియన్‌కు చూపిస్తాం. దయచేసి వారిని లేదా అకౌంట్స్ ఆఫీస్‌ను అడగండి.')); break; }
      const d = await duesForStudent(p.studentId, today);
      count = d ? d.rows.length : 0;
      if (!d) { lines.push(L(lang, `No fee schedule is on record for ${who} yet. Please contact the accounts office.`, `${who} కి ఫీజు షెడ్యూల్ ఇంకా నమోదు కాలేదు. అకౌంట్స్ ఆఫీస్‌ను సంప్రదించండి.`)); break; }
      const next = d.rows.find((r) => r.outstanding > 0);
      lines.push(L(lang, `Outstanding: ${formatINR(d.outstanding)}${d.overdue ? ` (overdue ${formatINR(d.overdue)})` : ''}.`, `బకాయి: ${formatINR(d.outstanding)}${d.overdue ? ` (గడువు దాటినది ${formatINR(d.overdue)})` : ''}.`));
      if (next) lines.push(L(lang, `Next: ${next.label} — ${formatINR(next.outstanding)} due ${day(next.due)}.`, `తదుపరి: ${next.label} — ${formatINR(next.outstanding)}, గడువు ${day(next.due)}.`));
      if (!d.outstanding) lines.push(L(lang, 'All instalments are paid.', 'అన్ని వాయిదాలు చెల్లించారు.'));
      break;
    }
    case 'exams': {
      const list = b ? (await batchTests(b.id)).filter((t) => t.date >= today).sort((a, c) => a.date.localeCompare(c.date)) : [];
      count = list.length;
      links = [{ label: 'Tests', href: '/app/tests' }];
      if (!list.length) lines.push(L(lang, `No upcoming tests are scheduled for ${b?.data.name ?? who}.`, `రాబోయే పరీక్షలు ఏవీ షెడ్యూల్ కాలేదు.`));
      else lines.push(...list.slice(0, 5).map((t) => `• ${day(t.date)}: ${t.title} (${t.subjects.join(', ')}, ${t.durationMin} min)`));
      break;
    }
    case 'notices': {
      const list = (await noticesFor(parent ? 'parents' : 'students', b?.id ?? null)).slice(0, 4);
      count = list.length;
      links = [{ label: 'Notices', href: '/app/notices' }];
      if (!list.length) lines.push(L(lang, 'No notices right now.', 'ప్రస్తుతం నోటీసులు లేవు.'));
      else lines.push(...list.map((n) => `• ${day(n.date)}: ${n.title}`));
      break;
    }
    case 'teacher_contact': {
      const t = await teachersFor(p.studentId);
      const repo = getCrmRepo();
      const [ct, mentor] = await Promise.all([t.classTeacherId ? repo.getStaff(t.classTeacherId) : null, t.mentorId ? repo.getStaff(t.mentorId) : null]);
      count = Number(Boolean(ct)) + Number(Boolean(mentor));
      if (ct) lines.push(L(lang, `Class teacher: ${ct.fullName}.`, `క్లాస్ టీచర్: ${ct.fullName}.`));
      if (mentor) lines.push(L(lang, `Mentor: ${mentor.fullName}.`, `మెంటర్: ${mentor.fullName}.`));
      if (!count) lines.push(L(lang, 'No class teacher is assigned yet. Please call the college office.', 'క్లాస్ టీచర్ ఇంకా కేటాయించలేదు. కాలేజీ ఆఫీస్‌కు కాల్ చేయండి.'));
      if (parent) {
        lines.push(L(lang, 'You can message them in the app (Messages) or book a parent-teacher meeting.', 'యాప్‌లో Messages ద్వారా మెసేజ్ చేయవచ్చు లేదా PTM బుక్ చేయవచ్చు.'));
        links = [{ label: 'Messages', href: '/app/messages' }, { label: 'Book a PTM', href: '/app/ptm' }];
      }
      break;
    }
    case 'study_material': {
      const list = b ? (await batchMaterials(b.id)).filter((m) => !un.subject || m.subject.toLowerCase().includes(un.subject.toLowerCase())).sort((a, c) => c.createdAt.localeCompare(a.createdAt)) : [];
      count = list.length;
      links = [{ label: 'Study', href: '/app/study' }];
      if (!list.length) lines.push(L(lang, `No study materials${un.subject ? ` for ${un.subject}` : ''} have been uploaded for ${b?.data.name ?? 'the batch'} yet.`, `ఇంకా స్టడీ మెటీరియల్ అప్‌లోడ్ కాలేదు.`));
      else lines.push(...list.slice(0, 5).map((m) => `• ${m.subject}: ${m.title} (${m.kind})`));
      break;
    }
  }

  await audit(u, p, un, count);
  const corrected = un.corrections.length ? L(lang, ` (I read “${un.raw.trim()}” as “${un.normalized}”)`, ` (“${un.raw.trim()}” ని “${un.normalized}” గా అర్థం చేసుకున్నాను)`) : '';
  const when = range && ['attendance', 'absence_reason', 'timetable'].includes(intent) ? L(lang, ` for ${range.label}`, ` (${range.label})`) : '';
  return { reply: `${header}${when}${corrected}:\n${lines.join('\n')}`, links, suggestions: nextSteps(intent, lang, parent), ctx: nextCtx, private: true };
}

/**
 * Proactive chips when the assistant opens, built only from real records (no fabricated predictions), at most four.
 */
export async function proactiveSuggestions(viewer: Viewer, today = todayIST()): Promise<{ role: 'visitor' | 'parent' | 'student'; name: string | null; chips: { label: string; ask: string }[] }> {
  const visitor = { role: 'visitor' as const, name: null, chips: [{ label: 'Explore courses', ask: 'Which courses are available?' }, { label: 'Admission process', ask: 'What is the admission procedure?' }, { label: 'Fee details', ask: 'What are the fees for JEE and NEET?' }, { label: 'Book a campus visit', ask: 'How can I book a campus visit?' }] };
  if (viewer.kind === 'visitor' || !viewer.consent) return visitor;
  const p = viewer.u.active && enrolledOf(viewer.u).find((x) => x.key === viewer.u.active!.key);
  if (!p) return visitor;
  const parent = p.kind === 'parent';
  const b = await batchOf(p.studentId);
  const chips: { label: string; ask: string }[] = [];
  const name = first(p.name);
  const [regs, hw, res, notes, tests] = await Promise.all([
    b ? batchRegisters(b.id, today, today) : Promise.resolve([]),
    homeworkForBatch(b?.id ?? null, today),
    studentResults(p.studentId),
    noticesFor(parent ? 'parents' : 'students', b?.id ?? null),
    b ? batchTests(b.id) : Promise.resolve([]),
  ]);
  const mark = regs.find((r) => r.marks[p.studentId])?.marks[p.studentId];
  if (mark) chips.push({ label: `Today: ${MARK[mark][0]}`, ask: parent ? `Is ${name} present today?` : 'What is my attendance today?' });
  else if (!parent) chips.push({ label: "Today's timetable", ask: 'What is my timetable today?' });
  if (hw.open.length) chips.push({ label: `${hw.open.length} homework due`, ask: parent ? 'What homework was assigned?' : 'What is my homework?' });
  const upcoming = tests.filter((t) => t.date >= today);
  if (upcoming.length) chips.push({ label: `Next test ${day(upcoming[upcoming.length - 1].date)}`, ask: 'What is the upcoming examination?' });
  if (res.length) chips.push({ label: `Marks: ${res[res.length - 1].test.title}`, ask: parent ? `How many marks did ${name} get?` : 'What are my examination marks?' });
  const recent = notes.filter((n) => n.date >= addDays(today, -7));
  if (recent.length && chips.length < 4) chips.push({ label: `${recent.length} new notice${recent.length > 1 ? 's' : ''}`, ask: 'Any new notices?' });
  if (!chips.length) chips.push({ label: 'Attendance this month', ask: parent ? `${name}'s attendance this month` : 'My attendance this month' });
  return { role: parent ? 'parent' : 'student', name, chips: chips.slice(0, 4) };
}
