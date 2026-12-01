import { ALL_FIELDS, SECTION, type Profile } from './fields';

/** Pure calculations for the student record. All auto fields come from here, never from typed values. */

export const isNA = (v: unknown) => typeof v === 'string' && /^\s*n\/?a\b/i.test(v);
export function num(v: unknown): number | null {
  if (v === null || v === undefined || v === '' || isNA(v)) return null;
  const n = typeof v === 'number' ? v : Number(String(v).replace(/[₹,\s%]/g, ''));
  return Number.isFinite(n) ? n : null;
}
export const round1 = (n: number) => Math.round(n * 10) / 10;
const val = (p: Profile, s: string, k: string) => p?.[s]?.[k] ?? null;

// ---------------------------------------------------------------- SSC, fee structure, BSAT
export function sscPercentage(obtained: unknown, max: unknown): number | null {
  const o = num(obtained), m = num(max);
  return o === null || !m ? null : round1((o / m) * 100);
}

export interface FeeStructure { applicationFee: number; registrationFee: number; courseFee: number; miscFee: number; concessionAmount: number; concessionPct: number | null; committed: number; term1: number; term2: number; term3: number; hostelFee: number; transportFee: number; otherFee: number; totalFee: number }
export function feeStructure(p: Profile): FeeStructure {
  const g = (k: string) => num(val(p, 'fee', k)) ?? 0;
  const course = g('courseFee'), conc = g('concessionAmount');
  const committed = Math.max(0, course - conc);
  let [t1, t2, t3] = [g('term1'), g('term2'), g('term3')];
  if (!t1 && !t2 && !t3 && committed) { t1 = Math.round(committed / 3 / 100) * 100; t2 = t1; t3 = committed - t1 - t2; }
  return {
    applicationFee: g('applicationFee'), registrationFee: g('registrationFee'), courseFee: course, miscFee: g('miscFee'), concessionAmount: conc,
    concessionPct: course ? round1((conc / course) * 100) : null, committed, term1: t1, term2: t2, term3: t3,
    hostelFee: g('hostelFee'), transportFee: g('transportFee'), otherFee: g('otherFee'),
    totalFee: g('applicationFee') + g('registrationFee') + course + g('miscFee') + g('hostelFee') + g('transportFee') + g('otherFee'),
  };
}

export interface PaymentLite { amount: number; paidOn: string; component: string | null; receiptNo: string | null; status: string; deletedAt: string | null }
export type FeeStatus = 'Paid' | 'Partially Paid' | 'Overdue' | 'Not Paid';
export interface FeeSummary { totalFee: number; totalConcession: number; committed: number; paid: number; pending: number; status: FeeStatus; nextDue: string | null; overdue: number; otherPaid: number; lastPaymentDate: string | null; lastReceipt: string | null }

/** About sheet: Committed = Course − Concession; Paid / Pending against Committed; Overdue = terms due by today − paid. */
export function feeSummary(p: Profile, payments: PaymentLite[], termDates: [string, string, string], asOf: string): FeeSummary {
  const fs = feeStructure(p);
  const live = payments.filter((x) => !x.deletedAt && x.status === 'approved');
  const towardCommitted = (c: string | null) => !c || /course|term/i.test(c);
  const paid = live.filter((x) => towardCommitted(x.component)).reduce((a, x) => a + x.amount, 0);
  const otherPaid = live.filter((x) => !towardCommitted(x.component)).reduce((a, x) => a + x.amount, 0);
  const terms = [fs.term1, fs.term2, fs.term3];
  let due = 0, cum = 0, nextDue: string | null = null;
  terms.forEach((t, i) => {
    cum += t;
    if (termDates[i] && termDates[i] <= asOf) due += t;
    if (!nextDue && t > 0 && cum > paid) nextDue = termDates[i] || null;
  });
  const pending = Math.max(0, fs.committed - paid);
  const overdue = Math.max(0, Math.min(due, fs.committed) - paid);
  const status: FeeStatus = pending <= 0 ? 'Paid' : overdue > 0 ? 'Overdue' : paid > 0 ? 'Partially Paid' : 'Not Paid';
  const last = [...live].sort((a, b) => b.paidOn.localeCompare(a.paidOn))[0];
  return { totalFee: fs.totalFee, totalConcession: fs.concessionAmount, committed: fs.committed, paid, pending, status, nextDue: pending > 0 ? nextDue : null, overdue, otherPaid, lastPaymentDate: last?.paidOn ?? null, lastReceipt: last?.receiptNo ?? null };
}

/** Competition ranking (1, 2, 2, 4) by value, highest first; null values get no rank. */
export function rankBy<T>(items: T[], value: (t: T) => number | null): Map<T, number> {
  const scored = items.filter((t) => value(t) !== null).sort((a, b) => value(b)! - value(a)!);
  const out = new Map<T, number>();
  scored.forEach((t, i) => out.set(t, i > 0 && value(t) === value(scored[i - 1]) ? out.get(scored[i - 1])! : i + 1));
  return out;
}

// ---------------------------------------------------------------- exams
export const SUBJECTS = ['Maths', 'Physics', 'Chemistry', 'Botany', 'Zoology'] as const;
export type Subject = (typeof SUBJECTS)[number];
export function subjectsFor(stream: unknown): Subject[] {
  return /bipc|neet/i.test(String(stream ?? '')) ? ['Physics', 'Chemistry', 'Botany', 'Zoology'] : ['Maths', 'Physics', 'Chemistry'];
}
export interface ExamComputed { total: number | null; max: number | null; pct: number | null; status: string }
/** IPE: Pass when every subject taken is ≥ 35. Competitive: Qualified at ≥ 40 %, else Needs improvement. */
export function examComputed(marks: Partial<Record<Subject, number | null>>, stream: unknown, kind: 'IPE' | 'Competitive', maxPer = 100, absent = false): ExamComputed {
  if (absent) return { total: null, max: null, pct: null, status: 'Absent' };
  const subs = subjectsFor(stream);
  const got = subs.map((s) => marks[s]).filter((m): m is number => typeof m === 'number');
  if (!got.length) return { total: null, max: null, pct: null, status: 'Not entered' };
  const total = got.reduce((a, b) => a + b, 0);
  const max = maxPer * subs.length;
  const pct = round1((total / max) * 100);
  const status = kind === 'IPE'
    ? (got.length < subs.length ? 'Incomplete' : got.every((m) => m >= 0.35 * maxPer) ? 'Pass' : 'Fail')
    : pct >= 40 ? 'Qualified' : 'Needs improvement';
  return { total, max, pct, status };
}

// ---------------------------------------------------------------- validation
export const PHONE_RE = /^[6-9]\d{9}$/;
export const normPhone = (v: unknown) => String(v ?? '').replace(/\D/g, '').replace(/^(91|0)(?=[6-9]\d{9}$)/, '');
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const PIN_RE = /^\d{6}$/;
export function ageOn(dob: string, on: string) {
  const [y, m, d] = dob.split('-').map(Number), [Y, M, D] = on.split('-').map(Number);
  return Y - y - (M < m || (M === m && D < d) ? 1 : 0);
}

/** Field-level problems for one section; '' values are skipped unless required. */
export function validateSection(section: string, values: Record<string, unknown>, today: string): Record<string, string> {
  const def = SECTION[section];
  const e: Record<string, string> = {};
  if (!def) return { _: 'Unknown section' };
  for (const fd of def.fields) {
    if (fd.auto) continue;
    const raw = values[fd.key];
    const v = raw === null || raw === undefined ? '' : String(raw).trim();
    if (!v || isNA(v)) { if (fd.required && !v) e[fd.key] = `${fd.label} is required.`; continue; }
    if (fd.type === 'phone' && !PHONE_RE.test(normPhone(v))) e[fd.key] = 'Enter a 10-digit Indian mobile number.';
    if (fd.type === 'email' && !EMAIL_RE.test(v)) e[fd.key] = 'Enter a valid email address.';
    if (fd.type === 'pin' && !PIN_RE.test(v)) e[fd.key] = 'Enter a 6-digit PIN code.';
    if (fd.type === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(v)) e[fd.key] = 'Enter a date (YYYY-MM-DD).';
    if (['number', 'money', 'percent'].includes(fd.type) && num(v) === null) e[fd.key] = 'Enter a number.';
    if (['money'].includes(fd.type) && (num(v) ?? 0) < 0) e[fd.key] = 'Cannot be negative.';
    if (fd.type === 'year' && !/^(19|20)\d{2}$/.test(v)) e[fd.key] = 'Enter a year like 2025.';
    if (fd.options && !fd.options.includes(v)) e[fd.key] = `Choose one of: ${fd.options.join(', ')}.`;
  }
  if (section === 'student' && values.dob && /^\d{4}-\d{2}-\d{2}$/.test(String(values.dob))) {
    const age = ageOn(String(values.dob), today);
    if (age < 14 || age > 25) e.dob = `Age ${age}: date of birth must give an age of 14–25 years.`;
  }
  if (section === 'student' && values.collegeId && !/^(BJC-\d{4}-(JEE|NEET)-\d{4}|BJC-TEST-\d{4,})$/i.test(String(values.collegeId))) e.collegeId = 'Format: BJC-2027-JEE-0001, BJC-2027-NEET-0001, or BJC-TEST-0001 for test data.';
  if (section === 'ssc') {
    const o = num(values.marksObtained), m = num(values.maxMarks);
    if (o !== null && m !== null && o > m) e.marksObtained = 'SSC marks obtained cannot be more than the maximum.';
  }
  if (section === 'fee') {
    const c = num(values.courseFee) ?? 0, k = num(values.concessionAmount) ?? 0;
    if (k > c) e.concessionAmount = 'Concession cannot be more than the course fee.';
  }
  return e;
}

/** Fills the auto fields of a profile in place-safe way (returns a new profile). */
export function withAutoFields(p: Profile, bsatRank: number | null = null): Profile {
  const out: Profile = JSON.parse(JSON.stringify(p ?? {}));
  out.ssc = { ...(out.ssc ?? {}), percentage: sscPercentage(out.ssc?.marksObtained, out.ssc?.maxMarks) };
  const fs = feeStructure(out);
  out.fee = { ...(out.fee ?? {}), concessionPct: fs.concessionPct, committed: fs.committed };
  out.bsat = { ...(out.bsat ?? {}), rank: bsatRank };
  return out;
}

// ---------------------------------------------------------------- completeness & data checks
export function completeness(p: Profile): { pct: number; missing: string[] } {
  const req = ALL_FIELDS.filter((x) => x.required && !x.auto && x.section !== 'medical');
  const missing = req.filter((x) => { const v = p?.[x.section]?.[x.key]; return v === null || v === undefined || String(v).trim() === ''; }).map((x) => `${SECTION[x.section].label}: ${x.label}`);
  return { pct: Math.round(((req.length - missing.length) / req.length) * 100), missing };
}

export interface CheckIssue { studentKey: string; name: string; kind: string; detail: string }
/** Brochure: Bairamalguda = girls' residential, Kuntloor = boys' residential, LB Nagar = day scholars. */
export const KNOWN_CAMPUSES = ['Bairamalguda', 'Kuntloor', 'LB Nagar'];
export function dataChecks(rows: { key: string; profile: Profile; payments: PaymentLite[]; maxMarkIssues?: string[] }[], today: string, termDates: [string, string, string]): CheckIssue[] {
  const out: CheckIssue[] = [];
  const nameCount = new Map<string, number>();
  for (const r of rows) { const n = String(r.profile.student?.name ?? '').trim().toLowerCase().replace(/\s+/g, ' '); nameCount.set(n, (nameCount.get(n) ?? 0) + 1); }
  for (const r of rows) {
    const p = r.profile, name = String(p.student?.name ?? '');
    const add = (kind: string, detail: string) => out.push({ studentKey: r.key, name, kind, detail });
    const { missing } = completeness(p);
    if (missing.length) add('Missing required fields', missing.slice(0, 6).join('; ') + (missing.length > 6 ? ` (+${missing.length - 6} more)` : ''));
    for (const [sec, k, label] of [['student', 'mobile', 'Student mobile'], ['father', 'mobile', 'Father mobile'], ['mother', 'mobile', 'Mother mobile'], ['guardian', 'mobile', 'Guardian mobile'], ['emergency', 'number', 'Emergency number']] as const) {
      const v = p[sec]?.[k];
      if (v && !isNA(v) && !PHONE_RE.test(normPhone(v))) add('Invalid phone', `${label}: ${v}`);
    }
    for (const [sec, label] of [['student', 'Student'], ['father', 'Father'], ['mother', 'Mother'], ['guardian', 'Guardian']] as const) {
      const v = p[sec]?.email;
      if (v && !isNA(v) && !EMAIL_RE.test(String(v))) add('Invalid email', `${label}: ${v}`);
    }
    const pin = p.address?.pin;
    if (pin && !PIN_RE.test(String(pin))) add('Invalid PIN', String(pin));
    const dob = String(p.student?.dob ?? '');
    if (/^\d{4}-\d{2}-\d{2}$/.test(dob)) { const a = ageOn(dob, today); if (a < 14 || a > 25) add('DOB out of range', `${dob} (age ${a})`); }
    const campus = String(p.class?.campus ?? p.admission?.campus ?? '');
    const resid = /residential/i.test(String(p.hostel?.residential ?? p.admission?.mode ?? ''));
    const gender = String(p.student?.gender ?? '');
    if (resid && campus === 'Kuntloor' && gender === 'Female') add('Campus–gender mismatch', 'Girl (residential) at Kuntloor, the boys’ residential campus');
    if (resid && campus === 'Bairamalguda' && gender === 'Male') add('Campus–gender mismatch', 'Boy (residential) at Bairamalguda, the girls’ residential campus');
    if (campus && !KNOWN_CAMPUSES.includes(campus)) add('Unknown campus', `"${campus}" is not in the brochure (Bairamalguda, Kuntloor, LB Nagar). Campus or area?`);
    const cls = String(p.class?.cls ?? p.admission?.admissionClass ?? ''), yr = num(p.ssc?.passingYear);
    const ay = /^(\d{4})/.exec(String(p.class?.academicYear ?? p.admission?.academicYear ?? ''))?.[1];
    if (cls === 'XII' && yr && ay && yr >= +ay) add('SSC year vs class', `Class XII but SSC passing year ${yr} (expected ${+ay - 1} or earlier)`);
    const village = String(p.address?.village ?? '').trim(), resAddr = String(p.address?.residential ?? '');
    if (village && resAddr && !resAddr.toLowerCase().includes(village.toLowerCase())) add('Address mismatch', `Village/Area "${village}" is not in the residential address "${resAddr}"`);
    const fName = String(p.father?.name ?? ''), mName = String(p.mother?.name ?? '');
    const fem = /\b(anjali|sneha|priya|lakshmi|kavya|divya|swathi|anusha|deepika|pooja|sravani|harika|meghana|keerthi|bhavana|sowmya|ananya|ishita|aditi|neha|riya|saanvi|diya|aaradhya|moksha|navya|tanvi|shreya|nikitha|madhuri|sirisha|ramya|sindhu|padma|radha|sita|geetha|latha|rani|devi)\b/i;
    const mal = /\b(vihaan|arjun|rahul|ravi|suresh|ramesh|mahesh|rajesh|kiran|srinivas|venkat|krishna|naresh|praveen|sandeep|vikram|aditya|rohan|karthik|tejas|yash|aarav|vivaan|sai|harsha|chaitanya|anil|sunil|vijay|prakash|ganesh|nagaraju|raju|satish|mohan|gopal)\b/i;
    if ((fem.test(fName) && !mal.test(fName)) || (mal.test(mName) && !fem.test(mName))) add('Parent names look swapped', `Father "${fName}", Mother "${mName}" (check)`);
    if (nameCount.get(name.trim().toLowerCase().replace(/\s+/g, ' '))! > 1) add('Duplicate name', `"${name}" is used by more than one student. Identify by Student ID.`);
    const fs = feeStructure(p);
    if (fs.term1 + fs.term2 + fs.term3 && Math.abs(fs.term1 + fs.term2 + fs.term3 - fs.committed) > 1) add('Fee totals do not add up', `Terms ₹${fs.term1 + fs.term2 + fs.term3} ≠ committed ₹${fs.committed}`);
    const sum = feeSummary(p, r.payments, termDates, today);
    if (sum.paid > sum.committed && sum.committed > 0) add('Fee totals do not add up', `Paid ₹${sum.paid} is more than the committed fee ₹${sum.committed}`);
    const o = num(p.ssc?.marksObtained), m = num(p.ssc?.maxMarks);
    if (o !== null && m !== null && o > m) add('Marks above maximum', `SSC ${o} / ${m}`);
    for (const x of r.maxMarkIssues ?? []) add('Marks above maximum', x);
  }
  return out;
}
