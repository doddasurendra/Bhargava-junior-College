import 'server-only';
import type { Staff } from '../crm/types';
import { excelSerialToIso, readXlsxSheets, XlsxError } from '../crm/xlsx';
import { todayIST } from '../dates';
import { getRecordStore } from '../records';
import { studentFlags } from '../records/collections';
import { feeSummary, isNA, normPhone, num, PHONE_RE, round1, sscPercentage, validateSection, withAutoFields } from './calc';
import { DOC_KINDS, srAttendance, srDocuments, srExams, srHistory, srResults } from './collections';
import { ATTENDANCE_STATUSES, DOC_STATUSES, SECTION, type Profile } from './fields';
import { createStudent, feeSettings, getStudentRec, listStudents, modeToDb, normCid, RecordsError, sb, syncGuardians, type StudentRec } from './service';

/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * CRM → Students → Import from Excel (prompt §2). Each data sheet maps to its part of the record; the About,
 * Empty Cells Report, Data Quality Notes, Lookups, Original Data and Fee Summary sheets are not imported (Fee
 * Summary is used only to check our calculations). Upsert by Student ID: importing again updates, never duplicates.
 */
type H = Record<string, [string, string]>; // Excel header → [section, field]
const PROFILE: H = {
  'Student ID': ['student', 'collegeId'], 'Application Number': ['student', 'applicationNo'], 'Student Name': ['student', 'name'], Gender: ['student', 'gender'], 'Date of Birth': ['student', 'dob'],
  'Student Mobile Number': ['student', 'mobile'], 'Student Email': ['student', 'email'], 'Student Photo': ['student', 'photo'], 'Blood Group': ['student', 'bloodGroup'],
  'Father Name': ['father', 'name'], 'Father Mobile Number': ['father', 'mobile'], 'Father Email': ['father', 'email'], 'Father Occupation': ['father', 'occupation'],
  'Mother Name': ['mother', 'name'], 'Mother Mobile Number': ['mother', 'mobile'], 'Mother Email': ['mother', 'email'], 'Mother Occupation': ['mother', 'occupation'],
  'Guardian Name': ['guardian', 'name'], 'Guardian Relationship': ['guardian', 'relationship'], 'Guardian Mobile Number': ['guardian', 'mobile'], 'Guardian Email': ['guardian', 'email'],
  'Emergency Contact Name': ['emergency', 'name'], 'Emergency Contact Number': ['emergency', 'number'],
  'Village / Area': ['address', 'village'], 'House Number': ['address', 'house'], Street: ['address', 'street'], Mandal: ['address', 'mandal'], District: ['address', 'district'], State: ['address', 'state'], 'PIN Code': ['address', 'pin'], 'Residential Address': ['address', 'residential'],
  'Current / Previous School Name': ['ssc', 'school'], 'School Board': ['ssc', 'board'], 'SSC Hall Ticket / Roll Number': ['ssc', 'hallTicket'], 'SSC Passing Year': ['ssc', 'passingYear'], 'SSC Marks Obtained': ['ssc', 'marksObtained'], 'SSC Maximum Marks': ['ssc', 'maxMarks'], 'SSC Grade': ['ssc', 'grade'],
};
const ADMISSION: H = {
  'Admission Date': ['admission', 'admissionDate'], 'Academic Year': ['admission', 'academicYear'], 'Admission Class': ['admission', 'admissionClass'], 'Course / Stream': ['admission', 'stream'], 'Competitive Exam Track': ['admission', 'track'],
  'Admission Mode': ['admission', 'mode'], 'Admission Source': ['admission', 'source'], 'Assigned Counsellor': ['admission', 'counsellor'], 'Admission Status': ['admission', 'admissionStatus'], 'Student Status': ['admission', 'studentStatus'],
  Campus: ['admission', 'campus'], Section: ['admission', 'section'], 'Assigned Academic Mentor': ['admission', 'mentor'], 'Documents Verified Status': ['admission', 'docsVerified'], 'Parent Portal Access Status': ['admission', 'parentPortal'],
  'BSAT-27 Score': ['bsat', 'score'], 'BSAT-27 Discount Percentage': ['bsat', 'discountPct'], 'Discount Amount': ['bsat', 'discountAmount'], 'Discount Approval By': ['bsat', 'approvedBy'], 'Discount Approval Date': ['bsat', 'approvedDate'],
};
const CLASS: H = { 'Academic Year': ['class', 'academicYear'], Campus: ['class', 'campus'], Class: ['class', 'cls'], Stream: ['class', 'stream'], Section: ['class', 'section'], 'Class Teacher': ['class', 'classTeacher'] };
const HOSTEL: H = {
  'Residential Status': ['hostel', 'residential'], 'Hostel Name': ['hostel', 'hostelName'], 'Hostel Block': ['hostel', 'block'], 'Hostel Floor': ['hostel', 'floor'], 'Room Number': ['hostel', 'room'], 'Bed Number': ['hostel', 'bed'],
  'Hostel Joining Date': ['hostel', 'joining'], 'Hostel Leaving Date': ['hostel', 'leaving'], 'Hostel Allocation Status': ['hostel', 'allocationStatus'], 'Transport Required': ['hostel', 'transportRequired'], 'Transport Route': ['hostel', 'transportRoute'],
};
const FEE: H = {
  'Application Fee': ['fee', 'applicationFee'], 'Registration Fee': ['fee', 'registrationFee'], 'Course Fee': ['fee', 'courseFee'], 'Miscellaneous Fee': ['fee', 'miscFee'], 'Concession Amount': ['fee', 'concessionAmount'],
  'Term 1 Fee': ['fee', 'term1'], 'Term 2 Fee': ['fee', 'term2'], 'Term 3 Fee': ['fee', 'term3'], 'Hostel Fee': ['fee', 'hostelFee'], 'Transport Fee': ['fee', 'transportFee'], 'Other Fee': ['fee', 'otherFee'],
};
const ENTRANCE: H = { 'JEE Main Score / Percentile': ['entrance', 'jeeMain'], 'JEE Advanced Score': ['entrance', 'jeeAdvanced'], 'NEET Score': ['entrance', 'neet'] };
export const PROFILE_SHEETS: [string, H][] = [['Student Profile', PROFILE], ['Admission', ADMISSION], ['Class Allocation', CLASS], ['Hostel & Transport', HOSTEL], ['Fee Structure', FEE], ['Entrance Exam Scores', ENTRANCE]];
export const IGNORED_SHEETS = ['About', 'Empty Cells Report', 'Data Quality Notes', 'Lookups', 'Original Data', 'Fee Summary'];
export const IMPORTED_SHEETS = ['Student Profile', 'Admission', 'Class Allocation', 'Hostel & Transport', 'Fee Structure', 'Fee Payments', 'Documents', 'Attendance', 'Exams', 'IPE Results', 'Competitive Results', 'Entrance Exam Scores'];
export const DOC_COLS: Record<string, (typeof DOC_KINDS)[number]> = { 'SSC Marks Memo': 'ssc_memo', 'SSC Transfer Certificate': 'ssc_tc', Aadhaar: 'aadhaar', 'Student Photo': 'photo', 'Birth Certificate': 'birth', 'Study Certificate': 'study' };

const dateOf = (v: string) => { const t = String(v ?? '').trim(); if (!t || isNA(t)) return t; return excelSerialToIso(t) ?? (/^\d{4}-\d{2}-\d{2}/.test(t) ? t.slice(0, 10) : t); };
const DATE_FIELDS = new Set(['student.dob', 'admission.admissionDate', 'bsat.approvedDate', 'hostel.joining', 'hostel.leaving']);
function cellValue(section: string, field: string, raw: string): string | number | null {
  let v: any = String(raw ?? '').trim();
  if (!v) return null;
  if (DATE_FIELDS.has(`${section}.${field}`)) return dateOf(v);
  if (section === 'bsat' && field === 'discountPct') { const n = num(v); return n === null ? v : n <= 1 ? round1(n * 100) : round1(n); }
  if (section === 'student' && field === 'collegeId') return normCid(v);
  v = v.replace(/\s+/g, ' ');
  return v;
}
function table(rows: string[][]) {
  const header = (rows[0] ?? []).map((h) => String(h).trim());
  return { header, body: rows.slice(1).map((r, i) => ({ n: i + 2, get: (h: string) => String(r[header.indexOf(h)] ?? '').trim(), has: (h: string) => header.includes(h) })).filter((r) => header.some((h) => r.get(h))) };
}

export interface RowError { sheet: string; row: number; studentId: string; message: string }
export interface ImportPlan {
  fileName: string; isTest: boolean; sheetsFound: string[]; sheetsMissing: string[];
  students: { collegeId: string; name: string; action: 'create' | 'update' | 'skip'; sections: Profile; problems: string[] }[];
  payments: { studentId: string; txnId: string; receiptNo: string | null; paidOn: string; amount: number; mode: string; reference: string | null; component: string; term: string; collectedBy: string | null; remarks: string | null }[];
  documents: { studentId: string; kind: (typeof DOC_KINDS)[number]; status: string; verifiedBy: string | null; verifiedAt: string | null; note: string | null }[];
  attendance: { attId: string | null; studentId: string; date: string; academicYear: string | null; campus: string | null; cls: string | null; section: string | null; status: string; type: string | null; checkIn: string | null; checkOut: string | null; markedBy: string | null; remarks: string | null }[];
  exams: { examId: string; name: string; kind: 'IPE' | 'Competitive'; date: string; maxPerSubject: number; subjectsMPC: string[]; subjectsBiPC: string[] }[];
  results: { resultId: string | null; examId: string; studentId: string; marks: Record<string, number | null>; absent: boolean; remarks: string | null; kind: 'IPE' | 'Competitive' }[];
  errors: RowError[];
  checks: { studentId: string; what: string; excel: string; ours: string }[];
  counts: Record<string, number>;
}

/** Reads the workbook and plans the import. Nothing is written. */
export async function planImport(fileName: string, bytes: Buffer, o: { isTest: boolean }): Promise<ImportPlan> {
  let sheets: Map<string, string[][]>;
  try { sheets = readXlsxSheets(bytes); } catch (e) { throw new RecordsError(e instanceof XlsxError ? e.message : 'The Excel file could not be read.'); }
  const errors: RowError[] = [];
  const err = (sheet: string, row: number, studentId: string, message: string) => errors.push({ sheet, row, studentId, message });
  const plan: ImportPlan = { fileName, isTest: o.isTest, sheetsFound: [...sheets.keys()], sheetsMissing: IMPORTED_SHEETS.filter((s) => !sheets.has(s)), students: [], payments: [], documents: [], attendance: [], exams: [], results: [], errors, checks: [], counts: {} };
  if (!sheets.has('Student Profile')) throw new RecordsError('The workbook has no "Student Profile" sheet. Download the template to see the expected sheets.');

  // ---- profile sheets → one profile per Student ID
  const profiles = new Map<string, { name: string; p: Profile; rows: Record<string, number> }>();
  const appNos = new Map<string, string>();
  for (const [sheet, map] of PROFILE_SHEETS) {
    const t = sheets.get(sheet);
    if (!t) continue;
    const { header, body } = table(t);
    if (!header.includes('Student ID')) { err(sheet, 1, '', 'No "Student ID" column.'); continue; }
    const seen = new Set<string>();
    for (const r of body) {
      const cid = normCid(r.get('Student ID'));
      if (!/^(BJC-\d{4}-(JEE|NEET)-\d{4}|BJC-TEST-\d{4,})$/.test(cid)) { err(sheet, r.n, r.get('Student ID'), 'Student ID must look like BJC-2027-JEE-0001 (or BJC-TEST-0001 for test data).'); continue; }
      if (o.isTest && /^BJC-\d{4}-/.test(cid)) { err(sheet, r.n, cid, 'Test data must use BJC-TEST- Student IDs, never the real BJC-<year>- range.'); continue; }
      if (seen.has(cid)) { err(sheet, r.n, cid, 'Duplicate Student ID in this sheet.'); continue; }
      seen.add(cid);
      if (sheet !== 'Student Profile' && !profiles.has(cid)) { err(sheet, r.n, cid, 'Student ID is not on the Student Profile sheet.'); continue; }
      const cur = profiles.get(cid) ?? { name: r.get('Student Name'), p: {}, rows: {} };
      cur.rows[sheet] = r.n;
      for (const [h, [sec, field]] of Object.entries(map)) if (r.has(h)) (cur.p[sec] ??= {})[field] = cellValue(sec, field, r.get(h));
      if (sheet === 'Student Profile') {
        const app = String(cur.p.student?.applicationNo ?? '').toUpperCase();
        if (app && appNos.has(app) && appNos.get(app) !== cid) err(sheet, r.n, cid, `Application Number ${app} is also used by ${appNos.get(app)}.`);
        if (app) appNos.set(app, cid);
        const excelPct = num(r.get('SSC Percentage')), ours = sscPercentage(cur.p.ssc?.marksObtained, cur.p.ssc?.maxMarks);
        if (excelPct !== null && ours !== null && Math.abs(excelPct - ours) > 0.11) plan.checks.push({ studentId: cid, what: 'SSC %', excel: String(excelPct), ours: String(ours) });
      }
      profiles.set(cid, cur);
    }
  }

  // ---- existing records (upsert by Student ID)
  const existing = new Map((await listStudents()).map((s) => [s.collegeId!, s]));
  const deleted = new Map((await listStudents({ deleted: true })).map((s) => [s.collegeId!, s]));
  const testIds = new Set((await studentFlags.list(getRecordStore())).filter((f) => f.data.isTest).map((f) => f.data.studentId));
  const dbApp = new Map([...existing.values()].filter((s) => s.applicationNo).map((s) => [s.applicationNo!.toUpperCase(), s.collegeId!]));
  for (const [cid, x] of profiles) {
    const problems: string[] = [];
    for (const sec of Object.keys(x.p)) {
      const e = validateSection(sec, x.p[sec], todayIST());
      for (const m of Object.values(e)) problems.push(`${SECTION[sec].label}: ${m}`);
    }
    const app = String(x.p.student?.applicationNo ?? '').toUpperCase();
    if (app && dbApp.has(app) && dbApp.get(app) !== cid) problems.push(`Application Number ${app} already belongs to ${dbApp.get(app)} in the college records.`);
    if (deleted.has(cid)) problems.push('This Student ID is in the Recycle Bin. Restore it first.');
    // test data never overwrites a real record, and real data never silently takes over a test record
    const ex = existing.get(cid);
    if (ex && plan.isTest && !ex.isTest && !testIds.has(ex.id)) problems.push(`Student ID ${cid} belongs to a real student (${ex.fullName}). Test data is never written over real records.`);
    if (ex && !plan.isTest && (ex.isTest || testIds.has(ex.id))) problems.push(`Student ID ${cid} is a Test record. Delete it (Recycle Bin) before importing real data with this ID.`);
    const g = x.p.guardian ?? {}, fa = x.p.father ?? {};
    if (!existing.has(cid) && !PHONE_RE.test(normPhone(g.mobile || fa.mobile))) problems.push('A guardian or father mobile number is needed to create the student.');
    for (const m of problems) err('Student Profile', x.rows['Student Profile'] ?? 0, cid, m);
    plan.students.push({ collegeId: cid, name: x.name, action: problems.length ? 'skip' : existing.has(cid) ? 'update' : 'create', sections: x.p, problems });
  }
  const okIds = new Set(plan.students.filter((s) => s.action !== 'skip').map((s) => s.collegeId));
  const known = (cid: string) => okIds.has(cid) || existing.has(cid);

  // ---- fee payments
  const pay = sheets.get('Fee Payments');
  if (pay) {
    const txns = new Set<string>();
    for (const r of table(pay).body) {
      const cid = normCid(r.get('Student ID')), txn = r.get('Payment Transaction ID');
      const amount = num(r.get('Payment Amount')), paidOn = dateOf(r.get('Payment Date'));
      if (!known(cid)) { err('Fee Payments', r.n, cid, 'Unknown or skipped Student ID.'); continue; }
      if (!txn) { err('Fee Payments', r.n, cid, 'Payment Transaction ID is required.'); continue; }
      if (txns.has(txn)) { err('Fee Payments', r.n, cid, `Duplicate Payment Transaction ID ${txn}.`); continue; }
      if (!amount || amount <= 0 || amount > 1_000_000) { err('Fee Payments', r.n, cid, 'Payment Amount must be ₹1–₹10,00,000.'); continue; }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(paidOn)) { err('Fee Payments', r.n, cid, `Bad Payment Date "${r.get('Payment Date')}".`); continue; }
      txns.add(txn);
      plan.payments.push({ studentId: cid, txnId: txn, receiptNo: r.get('Receipt Number') || null, paidOn, amount, mode: r.get('Payment Mode') || 'Cash', reference: r.get('Transaction Reference Number') || null, component: r.get('Fee Component') || 'Course Fee', term: r.get('Term / Installment') || 'Term 1', collectedBy: r.get('Collected By') || null, remarks: r.get('Remarks') || null });
    }
  }
  // ---- documents (status per document)
  const docs = sheets.get('Documents');
  if (docs) for (const r of table(docs).body) {
    const cid = normCid(r.get('Student ID'));
    if (!known(cid)) { err('Documents', r.n, cid, 'Unknown or skipped Student ID.'); continue; }
    const vBy = r.get('Verified By') || null, vAt = dateOf(r.get('Verified Date')) || null;
    for (const [h, kind] of Object.entries(DOC_COLS)) {
      const raw = r.get(h);
      const status = DOC_STATUSES.find((s) => raw.toLowerCase().startsWith(s.toLowerCase().split(' ')[0])) ?? (raw ? 'Pending' : null);
      if (!status) continue;
      plan.documents.push({ studentId: cid, kind, status, verifiedBy: status === 'Verified' ? vBy : null, verifiedAt: status === 'Verified' && /^\d{4}-/.test(vAt ?? '') ? vAt : null, note: kind === 'aadhaar' ? 'Aadhaar number is not stored (document status only).' : null });
    }
    const other = r.get('Other Documents');
    if (other && !/^none/i.test(other)) plan.documents.push({ studentId: cid, kind: 'other', status: /verified/i.test(other) ? 'Verified' : /pending/i.test(other) ? 'Pending' : 'Submitted – pending verification', verifiedBy: /verified/i.test(other) ? vBy : null, verifiedAt: /verified/i.test(other) && /^\d{4}-/.test(vAt ?? '') ? vAt : null, note: other.slice(0, 300) });
  }
  // ---- attendance
  const att = sheets.get('Attendance');
  if (att) {
    const seen = new Set<string>();
    for (const r of table(att).body) {
      const cid = normCid(r.get('Student ID')), date = dateOf(r.get('Attendance Date')), status = r.get('Attendance Status');
      if (!known(cid)) { err('Attendance', r.n, cid, 'Unknown or skipped Student ID.'); continue; }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { err('Attendance', r.n, cid, `Bad Attendance Date "${r.get('Attendance Date')}".`); continue; }
      if (!(ATTENDANCE_STATUSES as readonly string[]).includes(status)) { err('Attendance', r.n, cid, `Attendance Status must be ${ATTENDANCE_STATUSES.join(', ')}.`); continue; }
      if (seen.has(`${cid}:${date}`)) { err('Attendance', r.n, cid, `Two rows for ${date}.`); continue; }
      seen.add(`${cid}:${date}`);
      const t = (h: string) => { const v = r.get(h); return v && !isNA(v) ? v : null; };
      const time = (h: string) => { const v = t(h); if (!v) return null; const n = Number(v); return Number.isFinite(n) && n < 1 ? `${String(Math.floor(n * 24)).padStart(2, '0')}:${String(Math.round((n * 1440) % 60)).padStart(2, '0')}` : v.slice(0, 5); };
      plan.attendance.push({ attId: t('Attendance ID'), studentId: cid, date, academicYear: t('Academic Year'), campus: t('Campus'), cls: t('Class'), section: t('Section'), status, type: t('Attendance Type'), checkIn: time('Check-In Time'), checkOut: time('Check-Out Time'), markedBy: t('Marked By'), remarks: t('Remarks') });
    }
  }
  // ---- exams master
  const ex = sheets.get('Exams');
  if (ex) for (const r of table(ex).body) {
    const id = r.get('Exam ID').toUpperCase(), date = dateOf(r.get('Exam Date')), kind = /ipe/i.test(r.get('Exam Type')) ? 'IPE' : 'Competitive';
    if (!id || !/^\d{4}-\d{2}-\d{2}$/.test(date)) { err('Exams', r.n, '', `Exam ${id || '(no ID)'}: Exam ID and Exam Date are required.`); continue; }
    const split = (v: string) => v.split(',').map((x) => x.trim()).filter(Boolean);
    plan.exams.push({ examId: id, name: r.get('Exam Name') || id, kind, date, maxPerSubject: num(r.get('Max Marks per Subject')) ?? 100, subjectsMPC: split(r.get('Subjects (MPC)')), subjectsBiPC: split(r.get('Subjects (BiPC)')) });
  }
  const dbExams = new Map((await srExams.list(getRecordStore())).map((e) => [e.data.examId, e.data]));
  const examOf = (id: string) => plan.exams.find((e) => e.examId === id) ?? dbExams.get(id);
  // ---- results
  for (const [sheet, kind] of [['IPE Results', 'IPE'], ['Competitive Results', 'Competitive']] as const) {
    const t = sheets.get(sheet);
    if (!t) continue;
    const seen = new Set<string>();
    for (const r of table(t).body) {
      const cid = normCid(r.get('Student ID')), examId = r.get('Exam ID').toUpperCase();
      if (!known(cid)) { err(sheet, r.n, cid, 'Unknown or skipped Student ID.'); continue; }
      const exam = examOf(examId);
      if (!exam) { err(sheet, r.n, cid, `Unknown exam ${examId}. Add it to the Exams sheet.`); continue; }
      if (seen.has(`${cid}:${examId}`)) { err(sheet, r.n, cid, `Two results for ${examId}.`); continue; }
      seen.add(`${cid}:${examId}`);
      const marks: Record<string, number | null> = {};
      let bad = '';
      for (const s of ['Maths', 'Physics', 'Chemistry', 'Botany', 'Zoology']) {
        const v = r.get(`${s} Marks`), n = num(v);
        if (v && !isNA(v) && n === null) bad = `${s}: "${v}" is not a number.`;
        if (n !== null && (n < 0 || n > exam.maxPerSubject)) bad = `${s} ${n} is above the maximum ${exam.maxPerSubject}.`;
        marks[s] = n;
      }
      if (bad) { err(sheet, r.n, cid, bad); continue; }
      plan.results.push({ resultId: r.get('Result ID') || null, examId, studentId: cid, marks, absent: /absent/i.test(r.get('Absent Status')), remarks: r.get('Remarks') || null, kind });
    }
  }
  // ---- checks against the workbook's own formula results (Fee Summary)
  const sum = sheets.get('Fee Summary');
  if (sum) {
    const { termDates } = await feeSettings();
    for (const r of table(sum).body) {
      const cid = normCid(r.get('Student ID'));
      const st = plan.students.find((s) => s.collegeId === cid);
      if (!st) continue;
      const pays = plan.payments.filter((p) => p.studentId === cid).map((p) => ({ amount: p.amount, paidOn: p.paidOn, component: p.component, receiptNo: p.receiptNo, status: 'approved', deletedAt: null }));
      const ours = feeSummary(withAutoFields(st.sections), pays, termDates, todayIST());
      for (const [h, v] of [['Total Fee', ours.totalFee], ['Committed Fee', ours.committed], ['Total Fee Paid', ours.paid], ['Total Fee Pending', ours.pending], ['Overdue Amount', ours.overdue]] as const) {
        const x = num(r.get(h));
        if (x !== null && Math.abs(x - v) > 1) plan.checks.push({ studentId: cid, what: h, excel: String(x), ours: String(v) });
      }
    }
  }
  plan.counts = { create: plan.students.filter((s) => s.action === 'create').length, update: plan.students.filter((s) => s.action === 'update').length, skip: plan.students.filter((s) => s.action === 'skip').length, payments: plan.payments.length, documents: plan.documents.length, attendance: plan.attendance.length, exams: plan.exams.length, ipe: plan.results.filter((r) => r.kind === 'IPE').length, competitive: plan.results.filter((r) => r.kind === 'Competitive').length, errors: errors.length, checks: plan.checks.length };
  return plan;
}

/** Writes the plan: students first (create or update), then payments, documents, attendance, exams, results. */
export async function commitImport(u: Staff, plan: ImportPlan, onProgress: (m: string) => void = () => undefined) {
  const store = getRecordStore();
  const ids = new Map<string, StudentRec>();
  let created = 0, updated = 0;
  for (const s of plan.students) {
    if (s.action === 'skip') continue;
    let rec = await getStudentRec(s.collegeId);
    if (!rec) {
      rec = await createStudent(u, { student: s.sections.student ?? {}, guardian: s.sections.guardian ?? {}, father: s.sections.father ?? {}, hostel: s.sections.hostel ?? {}, admission: s.sections.admission ?? {} }, { isTest: plan.isTest, action: 'import', baseOnly: true });
      created++;
    } else updated++;
    // the whole profile in one write (+ history), mirrored base columns
    const profile: Profile = { ...rec.profile };
    if (/Bhargava_50_Students_Complete/i.test(plan.fileName)) profile.meta = { ...(profile.meta ?? {}), sampleData: 'yes', source: plan.fileName.slice(0, 120) };
    const changes: { section: string; field: string; old: unknown; new: unknown }[] = [];
    for (const [sec, vals] of Object.entries(s.sections)) {
      const next = { ...(profile[sec] ?? {}) };
      for (const [k, v] of Object.entries(vals)) {
        const nv = typeof v === 'string' && ['number', 'money', 'percent'].includes(SECTION[sec]?.fields.find((f) => f.key === k)?.type ?? '') && !isNA(v) ? num(v) : typeof v === 'string' && SECTION[sec]?.fields.find((f) => f.key === k)?.type === 'phone' && !isNA(v) ? normPhone(v) : v;
        if (String(next[k] ?? '') !== String(nv ?? '')) changes.push({ section: sec, field: k, old: next[k] ?? null, new: nv });
        next[k] = nv as any;
      }
      profile[sec] = next;
    }
    const st = s.sections.student ?? {}, g = s.sections.guardian ?? {};
    const cols: Record<string, unknown> = { profile, updated_at: new Date().toISOString(), updated_by: u.id, full_name: String(st.name ?? rec.fullName).trim(), dob: st.dob ?? rec.dob, gender: String(st.gender ?? rec.gender).toLowerCase(), application_no: st.applicationNo ? String(st.applicationNo).toUpperCase() : rec.applicationNo, program: /NEET/.test(s.collegeId) ? 'neet' : 'iit-jee', stay: /residential/i.test(String(s.sections.hostel?.residential ?? '')) ? 'hostel' : 'day' };
    if (PHONE_RE.test(normPhone(st.mobile))) cols.login_phone = `+91${normPhone(st.mobile)}`;
    if (g.name) cols.guardian_name = String(g.name);
    if (PHONE_RE.test(normPhone(g.mobile))) cols.guardian_phone = `+91${normPhone(g.mobile)}`;
    if (plan.isTest) cols.is_test = true;
    // changed data goes back to the office for approval
    if (changes.length) cols.approval_status = 'pending';
    const r = await sb().from('students').update(cols).eq('id', rec.id);
    if (r.error) throw new RecordsError(`${s.collegeId}: ${r.error.message}`);
    if (plan.isTest) await studentFlags.put(store, { studentId: rec.id, isTest: true, by: u.fullName, at: new Date().toISOString() }, `flag-${rec.id}`).catch(() => undefined);
    rec = { ...rec, profile };
    await syncGuardians(u, rec);
    if (changes.length) {
      const at = new Date().toISOString();
      await srHistory.putMany(store, changes.map((c, i) => ({ id: `${rec!.id}:${at}:${i}:${c.field}`.slice(0, 200), data: { studentId: rec!.id, section: c.section, field: c.field, action: 'import' as const, old: c.old === null || c.old === undefined ? null : String(c.old).slice(0, 2000), new: c.new === null || c.new === undefined ? null : String(c.new).slice(0, 2000), by: u.fullName, byId: u.id, at } })));
    }
    ids.set(s.collegeId, rec);
    if ((created + updated) % 10 === 0) onProgress(`students ${created + updated}`);
  }
  for (const s of await listStudents()) if (s.collegeId && !ids.has(s.collegeId)) ids.set(s.collegeId, s);
  const sid = (cid: string) => ids.get(cid);

  // payments → existing payments table (upsert on txn_id)
  const payRows = plan.payments.filter((p) => sid(p.studentId)).map((p) => { const s = sid(p.studentId)!; return { lead_id: s.leadId, student_id: s.id, txn_id: p.txnId, amount: Math.round(p.amount), mode: modeToDb(p.mode), reference: p.reference, paid_on: p.paidOn, status: 'approved', recorded_by: u.id, approved_by: u.id, approved_at: new Date().toISOString(), receipt_no: p.receiptNo, receipt_at: new Date().toISOString(), component: p.component, term: p.term, collected_by_name: p.collectedBy, remarks: p.remarks, is_test: plan.isTest || s.isTest }; });
  for (let i = 0; i < payRows.length; i += 500) { const r = await sb().from('payments').upsert(payRows.slice(i, i + 500), { onConflict: 'txn_id' }); if (r.error) throw new RecordsError(`payments: ${r.error.message}`); }
  // keep the receipt counter ahead of imported receipt numbers
  const byYear = new Map<string, number>();
  // TEST/RCPT/… receipts move the test counter, real ones the college counter (sr_receipt:<year>)
  for (const p of plan.payments) { const m = /\/(\d{4})\/(\d+)$/.exec(p.receiptNo ?? ''); if (m) { const k = `:${m[1]}`; byYear.set(k, Math.max(byYear.get(k) ?? 0, +m[2])); } }
  for (const [y, n] of byYear) {
    const cur = (await sb().from('id_counters').select('value').eq('key', y).maybeSingle()).data as { value: number } | null;
    if (!cur || cur.value < n) await sb().from('id_counters').upsert({ key: y, value: n });
  }
  onProgress(`payments ${payRows.length}`);

  const docRows = plan.documents.filter((d) => sid(d.studentId)).map((d) => { const s = sid(d.studentId)!; return { id: `${s.id}:${d.kind}${d.kind === 'other' ? ':import' : ''}`, data: { studentId: s.id, kind: d.kind, title: d.kind === 'other' ? 'Other documents' : null, status: d.status, path: null, fileName: null, mime: null, aadhaarLast4: null, verifiedBy: d.verifiedBy, verifiedAt: d.verifiedAt, note: d.note, uploadedAt: null, uploadedBy: null, isTest: plan.isTest } }; });
  // keep any uploaded file already attached to a document
  const curDocs = new Map((await srDocuments.list(store, { limit: 20000 })).map((d) => [d.id, d.data]));
  await srDocuments.putMany(store, docRows.map((d) => { const c = curDocs.get(d.id); return c?.path ? { id: d.id, data: { ...d.data, path: c.path, fileName: c.fileName, mime: c.mime, uploadedAt: c.uploadedAt, uploadedBy: c.uploadedBy, aadhaarLast4: c.aadhaarLast4 } } : d; }));
  onProgress(`documents ${docRows.length}`);

  const attRows = plan.attendance.filter((a) => sid(a.studentId)).map((a) => { const s = sid(a.studentId)!; return { id: `${s.id}:${a.date}`, data: { ...a, studentId: s.id, alerted: true, isTest: plan.isTest || s.isTest } }; });
  await srAttendance.putMany(store, attRows);
  onProgress(`attendance ${attRows.length}`);

  await srExams.putMany(store, plan.exams.map((e) => ({ id: e.examId, data: { ...e, published: true, isTest: false } })));
  const resRows = plan.results.filter((r) => sid(r.studentId)).map((r) => { const s = sid(r.studentId)!; return { id: `${s.id}:${r.examId}`, data: { resultId: r.resultId, examId: r.examId, studentId: s.id, marks: r.marks, absent: r.absent, remarks: r.remarks, enteredBy: 'Excel import', isTest: plan.isTest || s.isTest } }; });
  await srResults.putMany(store, resRows);
  onProgress(`results ${resRows.length}`);
  return { created, updated, skipped: plan.students.filter((s) => s.action === 'skip').length, payments: payRows.length, documents: docRows.length, attendance: attRows.length, exams: plan.exams.length, results: resRows.length };
}
