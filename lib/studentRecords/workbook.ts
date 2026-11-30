import 'server-only';
import { writeXlsx, type Cell, type SheetSpec } from '../crm/xlsxWrite';
import { todayIST } from '../dates';
import { feeSummary, withAutoFields } from './calc';
import { DOC_LABELS } from './collections';
import { ATTENDANCE_STATUSES, DOC_STATUSES, FEE_COMPONENTS, PAYMENT_MODES, SECTION, TERMS } from './fields';
import { DOC_COLS, PROFILE_SHEETS } from './importer';
import type { ExamRow, fullRecord } from './service';

/**
 * The import template and every Excel export use the same sheets and columns as the import, so an export can be
 * edited and imported again. Fee sheets are left out for roles that may not see fees.
 */
type Full = Awaited<ReturnType<typeof fullRecord>>;
const SUBJ = ['Maths', 'Physics', 'Chemistry', 'Botany', 'Zoology'] as const;
const listsFor = (map: Record<string, [string, string]>, headers: string[]) =>
  headers.flatMap((h, col) => { const m = map[h]; const opts = m ? SECTION[m[0]]?.fields.find((f) => f.key === m[1])?.options : undefined; return opts ? [{ col, values: opts }] : []; });

export function buildWorkbook(records: Full[] | null, o: { fees: boolean; exams: { examId: string; name: string; kind: string; date: string; maxPerSubject: number }[]; examTables?: Map<string, ExamRow[]> }) {
  const sheets: SheetSpec[] = [];
  const example = records === null;
  for (const [name, map] of PROFILE_SHEETS) {
    if (!o.fees && name === 'Fee Structure') continue;
    const headers = name === 'Student Profile' ? Object.keys(map).flatMap((h) => (h === 'SSC Maximum Marks' ? [h, 'SSC Percentage'] : [h])) : ['Student ID', 'Student Name', ...Object.keys(map).flatMap((h) => (name === 'Admission' && h === 'BSAT-27 Score' ? [h, 'BSAT-27 Rank'] : name === 'Fee Structure' && h === 'Concession Amount' ? [h, 'Concession Percentage', 'Committed Fee'] : [h]))];
    const rows: Cell[][] = [headers];
    const ex: Record<string, Cell> = { 'Student ID': 'BJC-2027-JEE-0001', 'Application Number': 'BJC27-1001', 'Student Name': 'Example Student', Gender: 'Male', 'Date of Birth': '2010-06-15', 'Student Mobile Number': '9000000001', 'Father Name': 'Example Father', 'Father Mobile Number': '9000000002', 'Guardian Name': 'Example Father', 'Guardian Relationship': 'Father', 'Guardian Mobile Number': '9000000002', 'Emergency Contact Name': 'Example Father', 'Emergency Contact Number': '9000000002', 'Village / Area': 'LB Nagar', District: 'Rangareddy', State: 'Telangana', 'PIN Code': '500074', 'Current / Previous School Name': 'Example High School', 'School Board': 'SSC', 'SSC Passing Year': 2026, 'SSC Marks Obtained': 540, 'SSC Maximum Marks': 600, 'Admission Date': '2026-06-01', 'Academic Year': '2026-27', 'Admission Class': 'XI', 'Course / Stream': 'MPC + IIT-JEE', 'Competitive Exam Track': 'JEE Main', 'Admission Mode': 'Day Scholar', 'Student Status': 'Active', Campus: 'LB Nagar', Section: 'A', Class: 'XI', Stream: 'MPC', 'Residential Status': 'Day Scholar', 'Hostel Allocation Status': 'N/A – Day Scholar', 'Transport Required': 'No', 'Course Fee': 220000, 'Term 1 Fee': 73300, 'Term 2 Fee': 73300, 'Term 3 Fee': 73400 };
    if (example) rows.push(headers.map((h) => ex[h] ?? null));
    for (const r of records ?? []) {
      const p = r.profile;
      rows.push(headers.map((h) => {
        if (h === 'Student ID') return r.s.collegeId;
        if (h === 'Student Name') return r.s.fullName;
        if (h === 'SSC Percentage') return p.ssc?.percentage ?? null;
        if (h === 'BSAT-27 Rank') return p.bsat?.rank ?? null;
        if (h === 'Concession Percentage') return p.fee?.concessionPct ?? null;
        if (h === 'Committed Fee') return p.fee?.committed ?? null;
        const m = map[h];
        return m ? (p[m[0]]?.[m[1]] ?? null) : null;
      }));
    }
    sheets.push({ name, rows, lists: listsFor(map, headers), exampleRow: example ? 1 : undefined });
  }
  if (o.fees) {
    const ph = ['Payment Transaction ID', 'Student ID', 'Student Name', 'Receipt Number', 'Payment Date', 'Payment Amount', 'Payment Mode', 'Transaction Reference Number', 'Fee Component', 'Term / Installment', 'Collected By', 'Remarks'];
    const pr: Cell[][] = [ph];
    if (example) pr.push(['TXN-2026-00001', 'BJC-2027-JEE-0001', 'Example Student', '', '2026-06-10', 50000, 'UPI', 'UPI-REF-123', 'Course Fee', 'Term 1', 'Accounts Office', 'Part payment']);
    for (const r of records ?? []) for (const x of r.payments) pr.push([x.txnId, r.s.collegeId, r.s.fullName, x.receiptNo, x.paidOn, x.amount, x.mode, x.reference, x.component, x.term, x.collectedBy, x.remarks]);
    sheets.push({ name: 'Fee Payments', rows: pr, lists: [{ col: 6, values: PAYMENT_MODES }, { col: 8, values: FEE_COMPONENTS }, { col: 9, values: TERMS }], exampleRow: example ? 1 : undefined });
    const sh = ['Student ID', 'Student Name', 'Total Fee', 'Total Concession', 'Committed Fee', 'Total Fee Paid', 'Total Fee Pending', 'Fee Payment Status', 'Next Due Date', 'Overdue Amount', 'Last Payment Date', 'Last Receipt Number'];
    const sr: Cell[][] = [sh];
    for (const r of records ?? []) { const f = feeSummary(withAutoFields(r.profile), r.payments, r.settings.termDates, todayIST()); sr.push([r.s.collegeId, r.s.fullName, f.totalFee, f.totalConcession, f.committed, f.paid, f.pending, f.status, f.nextDue, f.overdue, f.lastPaymentDate, f.lastReceipt]); }
    if (!example) sheets.push({ name: 'Fee Summary', rows: sr });
  }
  const dh = ['Student ID', 'Student Name', ...Object.keys(DOC_COLS), 'Other Documents', 'Documents Verified Status', 'Verified By', 'Verified Date'];
  const dr: Cell[][] = [dh];
  if (example) dr.push(['BJC-2027-JEE-0001', 'Example Student', 'Verified', 'Verified', 'Verified', 'Verified', 'Pending', 'Verified', 'None submitted', 'Verified', 'Admission Office', '2026-06-04']);
  for (const r of records ?? []) {
    const d = (k: string) => r.documents.find((x) => x.kind === k);
    const verified = r.documents.find((x) => x.verifiedBy);
    dr.push([r.s.collegeId, r.s.fullName, ...Object.values(DOC_COLS).map((k) => d(k)?.status ?? 'Pending'), r.documents.filter((x) => x.kind === 'other').map((x) => `${x.title ?? x.note ?? DOC_LABELS.other} – ${x.status}`).join('; ') || 'None submitted', r.profile.admission?.docsVerified ?? null, verified?.verifiedBy ?? null, verified?.verifiedAt ?? null]);
  }
  sheets.push({ name: 'Documents', rows: dr, lists: [2, 3, 4, 5, 6, 7].map((col) => ({ col, values: DOC_STATUSES })), exampleRow: example ? 1 : undefined });
  const ah = ['Attendance ID', 'Student ID', 'Student Name', 'Attendance Date', 'Academic Year', 'Campus', 'Class', 'Section', 'Attendance Status', 'Attendance Type', 'Check-In Time', 'Check-Out Time', 'Marked By', 'Remarks'];
  const ar: Cell[][] = [ah];
  if (example) ar.push(['ATT-000001', 'BJC-2027-JEE-0001', 'Example Student', '2026-11-02', '2026-27', 'LB Nagar', 'XI', 'A', 'Present', 'Classroom (biometric)', '08:20', '16:30', 'Class teacher', 'On time']);
  for (const r of records ?? []) for (const a of r.attendance) ar.push([a.attId, r.s.collegeId, r.s.fullName, a.date, a.academicYear, a.campus, a.cls, a.section, a.status, a.type, a.checkIn, a.checkOut, a.markedBy, a.remarks]);
  sheets.push({ name: 'Attendance', rows: ar, lists: [{ col: 8, values: ATTENDANCE_STATUSES }], exampleRow: example ? 1 : undefined });
  const eh = ['Exam ID', 'Exam Name', 'Exam Type', 'Exam Date', 'Max Marks per Subject', 'Subjects (MPC)', 'Subjects (BiPC)'];
  sheets.push({ name: 'Exams', rows: [eh, ...(example ? [['EX-IPE-1', 'IPE Exam 1', 'IPE', '2026-09-15', 100, 'Maths, Physics, Chemistry', 'Physics, Chemistry, Botany, Zoology']] : o.exams.map((e) => [e.examId, e.name, e.kind, e.date, e.maxPerSubject, 'Maths, Physics, Chemistry', 'Physics, Chemistry, Botany, Zoology']))], lists: [{ col: 2, values: ['IPE', 'Competitive'] }], exampleRow: example ? 1 : undefined });
  for (const kind of ['IPE', 'Competitive'] as const) {
    const head = kind === 'IPE' ? ['Student ID', 'Student Name', 'Exam ID', 'Exam Name', 'Exam Date', ...SUBJ.map((s) => `${s} Marks`), 'Total Marks Obtained', 'Maximum Marks', 'Percentage', 'Result Status', 'Rank', 'Remarks']
      : ['Result ID', 'Exam ID', 'Exam Name', 'Student ID', 'Application Number', 'Student Name', 'Campus', 'Class', 'Section', ...SUBJ.map((s) => `${s} Marks`), 'Total Marks Obtained', 'Maximum Marks', 'Percentage', 'Rank', 'Result Status', 'Absent Status', 'Remarks'];
    const rows: Cell[][] = [head];
    if (example) rows.push(kind === 'IPE' ? ['BJC-2027-JEE-0001', 'Example Student', 'EX-IPE-1', 'IPE Exam 1', '2026-09-15', 80, 75, 70, 'N/A', 'N/A', null, null, null, null, null, 'Good'] : ['RES-00001', 'EX-PT-1.1', 'Part Test 1.1', 'BJC-2027-JEE-0001', 'BJC27-1001', 'Example Student', 'LB Nagar', 'XI', 'A', 60, 55, 50, 'N/A', 'N/A', null, null, null, null, null, 'Present', 'Average']);
    for (const e of o.exams.filter((x) => (kind === 'IPE' ? x.kind === 'IPE' : x.kind !== 'IPE'))) for (const r of o.examTables?.get(e.examId) ?? []) {
      if (records && !records.some((x) => x.s.id === r.studentId)) continue;
      const m = SUBJ.map((s) => r.marks[s] ?? 'N/A');
      rows.push(kind === 'IPE' ? [r.collegeId, r.name, e.examId, e.name, e.date, ...m, r.total, r.max, r.pct, r.status, r.rank, r.remarks] : [null, e.examId, e.name, r.collegeId, r.applicationNo, r.name, r.campus, r.cls, r.section, ...m, r.total, r.max, r.pct, r.rank, r.status, r.absent ? 'Absent' : 'Present', r.remarks]);
    }
    sheets.push({ name: kind === 'IPE' ? 'IPE Results' : 'Competitive Results', rows, exampleRow: example ? 1 : undefined });
  }
  if (example) sheets.unshift({ name: 'About', rows: [['Bhargava Junior College – student import template'], ['How to use', 'Fill one row per student in each sheet (Student ID links the sheets). The yellow row is an example: delete it. Use the drop-down lists. Leave calculated columns empty (SSC %, BSAT rank, concession %, committed fee, totals, percentages, ranks): the system calculates them.'], ['Privacy', 'This file will hold real student data: keep it in seed/real-data/ or name it *.real.xlsx, never commit it to GitHub.']] });
  return writeXlsx(sheets);
}
