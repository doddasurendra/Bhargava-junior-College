import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { revalidatePath } from 'next/cache';
import { can } from '../crm/permissions';
import { usingSupabase } from '../crm/repo';
import type { Staff } from '../crm/types';
import { todayIST } from '../dates';
import { getRecordStore } from '../records';
import { studentFlags } from '../records/collections';
import { visibleStudentIds } from '../school/common';
import { examComputed, feeSummary, isNA, normPhone, num, PHONE_RE, rankBy, subjectsFor, validateSection, withAutoFields, type PaymentLite, type Subject } from './calc';
import { DOC_KINDS, srAccess, srAccessLog, srAttendance, srDocuments, srExams, srHistory, srResults, srSettings } from './collections';
import { ATTENDANCE_STATUSES, SECTION, SECTION_EDITORS, TRANSPORT_FIELDS, type Profile, type TabKey } from './fields';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;
export class RecordsError extends Error {}
const st = () => getRecordStore();
const now = () => new Date().toISOString();

let client: SupabaseClient | null = null;
export function sb(): SupabaseClient {
  if (!usingSupabase() || !process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) throw new RecordsError('Student Records needs the Supabase database (SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY).');
  return (client ??= createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } }));
}
function ok<T>(r: { data: T; error: { message: string; code?: string } | null }): T {
  if (r.error) throw new RecordsError(r.error.message);
  return r.data;
}
/** Students from the sample workbook: normal records, but their (sample) phone numbers are never messaged. */
export const isSampleData = (s: { profile: Profile }) => !!(s.profile as Record<string, Record<string, unknown>>).meta?.sampleData;
export const recordsAvailable = () => usingSupabase() && !!process.env.SUPABASE_URL && !!process.env.SUPABASE_SERVICE_ROLE_KEY;

// ---------------------------------------------------------------- the student row
export interface StudentRec {
  id: string; leadId: string; collegeId: string | null; applicationNo: string | null; fullName: string; dob: string; gender: string; program: string; stay: string;
  guardianName: string; guardianPhone: string; loginPhone: string | null; profile: Profile; isTest: boolean; createdAt: string; updatedAt: string; updatedBy: string | null; deletedAt: string | null; deletedBy: string | null; deleteReason: string | null;
  approval: 'pending' | 'approved' | 'rejected'; approvedBy: string | null; approvedAt: string | null; approvalNote: string | null;
}
const toRec = (r: Row): StudentRec => ({ id: r.id, leadId: r.lead_id, collegeId: r.college_id, applicationNo: r.application_no, fullName: r.full_name, dob: r.dob, gender: r.gender, program: r.program, stay: r.stay, guardianName: r.guardian_name, guardianPhone: r.guardian_phone, loginPhone: r.login_phone, profile: r.profile ?? {}, isTest: !!r.is_test, createdAt: r.created_at, updatedAt: r.updated_at, updatedBy: r.updated_by, deletedAt: r.deleted_at, deletedBy: r.deleted_by, deleteReason: r.delete_reason, approval: r.approval_status ?? 'approved', approvedBy: r.approved_by ?? null, approvedAt: r.approved_at ?? null, approvalNote: r.approval_note ?? null });
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const local10 = (p: string | null | undefined) => (p ? p.replace(/^\+91/, '') : null);

/** The record as the screens see it: profile + the base columns (older students have only those). */
export function effectiveProfile(s: StudentRec): Profile {
  const p: Profile = JSON.parse(JSON.stringify(s.profile ?? {}));
  p.student = { ...(p.student ?? {}), collegeId: s.collegeId, applicationNo: s.applicationNo ?? p.student?.applicationNo ?? null, name: s.fullName, gender: cap(s.gender), dob: s.dob };
  if (!p.student.mobile && s.loginPhone) p.student.mobile = local10(s.loginPhone);
  if (!p.guardian?.name) p.guardian = { ...(p.guardian ?? {}), name: s.guardianName, mobile: local10(s.guardianPhone), relationship: p.guardian?.relationship ?? 'Guardian' };
  if (!p.admission?.stream) p.admission = { ...(p.admission ?? {}), stream: /neet/.test(s.program) ? 'BiPC - NEET' : 'MPC + IIT-JEE' };
  if (!p.hostel?.residential) p.hostel = { ...(p.hostel ?? {}), residential: s.stay === 'hostel' ? 'AC Residential' : 'Day Scholar' };
  return p;
}

export async function listStudents(opts: { deleted?: boolean } = {}): Promise<StudentRec[]> {
  const out: Row[] = [];
  for (let from = 0; ; from += 1000) {
    let q = sb().from('students').select('*').not('college_id', 'is', null).order('college_id').range(from, from + 999);
    q = opts.deleted ? q.not('deleted_at', 'is', null) : q.is('deleted_at', null);
    const rows = ok(await q) as Row[];
    out.push(...rows);
    if (rows.length < 1000) break;
  }
  return out.map(toRec);
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const normCid = (raw: string) => {
  const s = decodeURIComponent(raw).trim().toUpperCase().replace(/[\s_]/g, '');
  const t = /^BJC-?TEST-?(\d{4,})$/.exec(s);
  if (t) return `BJC-TEST-${t[1]}`;
  const m = /^BJC-?(\d{4})-?(JEE|NEET)-?(\d{1,4})$/.exec(s);
  return m ? `BJC-${m[1]}-${m[2]}-${m[3].padStart(4, '0')}` : s;
};
export async function getStudentRec(idOrCid: string, includeDeleted = false): Promise<StudentRec | null> {
  const q = UUID.test(idOrCid) ? sb().from('students').select('*').eq('id', idOrCid) : sb().from('students').select('*').eq('college_id', normCid(idOrCid));
  const r = ok(await q.maybeSingle()) as Row | null;
  if (!r || (!includeDeleted && r.deleted_at)) return null;
  return toRec(r);
}

// ---------------------------------------------------------------- access (who sees which tab; who edits which section)
const isSuper = (u: Staff) => u.roles.includes('super_admin') || u.roles.includes('developer');
const roleIs = (u: Staff, ...r: string[]) => r.some((x) => u.roles[0] === x || (u.roles as string[]).includes(x));
export function tabsFor(u: Staff): TabKey[] {
  if (isSuper(u) || roleIs(u, 'admin_office', 'principal')) return ['overview', 'personal', 'address', 'school', 'admission', 'class', 'hostel', 'fees', 'documents', 'attendance', 'ipe', 'competitive', 'entrance', 'medical', 'history', 'notes'];
  const r = u.roles[0];
  if (r === 'management') return ['overview', 'personal', 'address', 'school', 'admission', 'class', 'hostel', 'fees', 'documents', 'attendance', 'ipe', 'competitive', 'entrance', 'history', 'notes'];
  if (r === 'accounts') return ['overview', 'fees'];
  if (r === 'faculty' || r === 'class_teacher' || r === 'academic_coordinator') return ['overview', 'school', 'class', 'attendance', 'ipe', 'competitive', 'entrance', 'notes'];
  if (r === 'hostel_warden') return ['overview', 'hostel', 'medical'];
  if (r === 'transport_incharge') return ['overview', 'hostel'];
  if (r === 'student_counsellor') return ['overview', 'medical'];
  if (r === 'admission_office') return ['overview', 'personal', 'address', 'school', 'admission', 'class', 'hostel', 'documents', 'entrance', 'history'];
  if (['telecaller', 'admission_counsellor', 'admission_manager'].includes(r)) return ['overview', 'admission'];
  return ['overview'];
}
export const canOpenRecords = (u: Staff) => can(u, 'students.view') || can(u, 'lead.call') || isSuper(u);
export function canEditSection(u: Staff, section: string, field?: string): boolean {
  if (isSuper(u)) return true;
  const r = u.roles as string[];
  if (section === 'hostel' && field) return TRANSPORT_FIELDS.includes(field) ? r.some((x) => ['admin_office', 'transport_incharge'].includes(x)) : r.some((x) => ['admin_office', 'hostel_warden'].includes(x));
  return (SECTION_EDITORS[section] ?? []).some((x) => r.includes(x));
}
export const canSeeFees = (u: Staff) => tabsFor(u).includes('fees');
export const canSeePhones = (u: Staff) => can(u, 'phone.view') || isSuper(u) || roleIs(u, 'hostel_warden');
export const maskPhone = (u: Staff, p: unknown) => { const s = String(p ?? ''); if (!s || isNA(s)) return s; return canSeePhones(u) ? s : s.length >= 10 ? `${s.slice(0, 2)}••••••${s.slice(-2)}` : '••••'; };
export const canAttendance = (u: Staff) => can(u, 'attendance.mark') || isSuper(u);
export const canMarks = (u: Staff) => can(u, 'tests.manage') || isSuper(u);
export const canPayments = (u: Staff) => can(u, 'payment.record') && (roleIs(u, 'accounts') || isSuper(u));
export const canApprovePayment = (u: Staff) => can(u, 'payment.approve') || isSuper(u);
export const canDelete = (u: Staff) => isSuper(u) || roleIs(u, 'admin_office', 'admission_office');
export const canPurge = (u: Staff) => isSuper(u);
export const canImport = (u: Staff) => isSuper(u) || roleIs(u, 'admin_office', 'admission_office');
/** Approve / reject imported and hand-entered records: the admin office and the admission office. */
export const canApprove = (u: Staff) => isSuper(u) || roleIs(u, 'admin_office', 'admission_office');

export async function setApproval(u: Staff, studentIds: string[], status: 'approved' | 'rejected' | 'pending', note: string | null = null) {
  if (!canApprove(u)) throw new RecordsError('Only the admin office or the admission office approves student records.');
  if (!studentIds.length) throw new RecordsError('Tick at least one student.');
  if (status === 'rejected' && !(note && note.trim().length >= 3)) throw new RecordsError('Give the reason for rejecting.');
  const at = now();
  let n = 0;
  for (let i = 0; i < studentIds.length; i += 200) {
    const ids = studentIds.slice(i, i + 200);
    const rows = ok(await sb().from('students').update({ approval_status: status, approved_by: status === 'pending' ? null : u.id, approved_at: status === 'pending' ? null : at, approval_note: note?.trim().slice(0, 300) || null }).in('id', ids).is('deleted_at', null).select('id')) as Row[];
    n += rows.length;
    await srHistory.putMany(st(), rows.map((r, j) => ({ id: `${r.id}:${at}:approval:${j}`, data: { studentId: r.id, section: 'approval', field: 'status', action: 'update' as const, old: null, new: `${status}${note ? `: ${note}` : ''}`, by: u.fullName, byId: u.id, at } })));
  }
  try { revalidatePath('/crm/students'); } catch { /* CLI */ }
  return n;
}
export async function pendingApprovalIds() {
  return ((ok(await sb().from('students').select('id').eq('approval_status', 'pending').is('deleted_at', null)) as Row[]) ?? []).map((r) => r.id as string);
}

/** Faculty / class teachers: only students of their own sections (legacy batches or the class teacher named on the record). */
const isTeacher = (u: Staff) => ['faculty', 'class_teacher'].includes(u.roles[0]);
/** A teacher's own sections: legacy batches they teach, or the class teacher named on the record. Other roles: everyone. */
export async function isOwnStudent(u: Staff, s: StudentRec): Promise<boolean> {
  if (!isTeacher(u)) return true;
  const mine = await visibleStudentIds(u);
  if (mine === 'all' || mine.has(s.id)) return true;
  const ct = String(s.profile.class?.classTeacher ?? '').toLowerCase().replace(/^(prof|dr|mr|mrs|ms)\.?\s+/, '');
  const me = u.fullName.toLowerCase().replace(/^(prof|dr|mr|mrs|ms)\.?\s+/, '');
  return !!ct && (me.includes(ct) || ct.includes(me.split(' ')[0]));
}
/** Super Admin switch: teachers see only their own sections (off = any student, read-only outside their sections). */
export async function facultyOwnSectionsOnly(): Promise<boolean> {
  return !!(await srAccess.get(st(), 'access'))?.data.facultyOwnSectionsOnly;
}
export async function setFacultyOwnSectionsOnly(u: Staff, on: boolean) {
  if (!isSuper(u)) throw new RecordsError('Only the Super Admin changes this setting.');
  await srAccess.put(st(), { facultyOwnSectionsOnly: on, updatedBy: u.fullName, updatedAt: now() }, 'access');
}
/**
 * Teachers open any student by Register Number in a read-only academic view (fees, documents, address, medical and
 * parent contacts hidden), unless the Super Admin restricts them to their own sections. Writing (attendance, marks)
 * always needs the student to be in their own sections: see isOwnStudent.
 */
export async function canReadStudent(u: Staff, s: StudentRec, ownOnly?: boolean): Promise<boolean> {
  if (!canOpenRecords(u)) return false;
  if (!isTeacher(u)) return true;
  if (await isOwnStudent(u, s)) return true;
  return !(ownOnly ?? (await facultyOwnSectionsOnly()));
}

export async function logAccess(u: Staff, studentId: string | null, what: string) {
  await srAccessLog.put(st(), { studentId, what, by: u.fullName, byId: u.id, role: u.roles[0], at: now() }).catch((e) => console.error('[records] access log failed', (e as Error).message));
}
async function history(studentId: string, u: Staff | null, entries: { section: string; field: string; action: (typeof srHistory)['schema']['_output']['action']; old?: unknown; new?: unknown }[]) {
  const at = now();
  const str = (v: unknown) => (v === null || v === undefined ? null : String(v).slice(0, 2000));
  await srHistory.putMany(st(), entries.map((e, i) => ({ id: `${studentId}:${at}:${i}:${e.field}`.slice(0, 200), data: { studentId, section: e.section, field: e.field, action: e.action, old: str(e.old), new: str(e.new), by: u?.fullName ?? 'system', byId: u?.id ?? null, at } })));
}
export async function historyFor(studentId: string) {
  return (await srHistory.list(st(), { k1: studentId, limit: 2000 })).map((r) => r.data).sort((a, b) => b.at.localeCompare(a.at));
}

// ---------------------------------------------------------------- settings
export async function feeSettings(): Promise<{ termDates: [string, string, string]; receiptPrefix: string }> {
  const r = await srSettings.get(st(), 'fees');
  return r ? r.data : { termDates: ['2026-06-15', '2026-10-15', '2027-01-15'], receiptPrefix: 'BJC/RCPT' };
}
export async function saveFeeSettings(u: Staff, termDates: [string, string, string]) {
  if (!(roleIs(u, 'accounts') || isSuper(u))) throw new RecordsError('Only Accounts sets the term due dates.');
  if (!termDates.every((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)) || !(termDates[0] < termDates[1] && termDates[1] < termDates[2])) throw new RecordsError('Enter three dates in order (Term 1 < Term 2 < Term 3).');
  await srSettings.put(st(), { ...(await feeSettings()), termDates, updatedBy: u.fullName }, 'fees');
}

// ---------------------------------------------------------------- payments (existing payments table)
const MODE_TO_DB: Record<string, string> = { UPI: 'upi', 'Bank Transfer (NEFT)': 'bank_transfer', Cash: 'cash', 'Debit/Credit Card': 'card', Cheque: 'cheque' };
const MODE_FROM_DB: Record<string, string> = Object.fromEntries(Object.entries(MODE_TO_DB).map(([k, v]) => [v, k]));
export const modeToDb = (m: string) => MODE_TO_DB[m] ?? (/upi/i.test(m) ? 'upi' : /neft|bank|transfer/i.test(m) ? 'bank_transfer' : /card/i.test(m) ? 'card' : /cheque|check/i.test(m) ? 'cheque' : 'cash');
export interface PaymentRec extends PaymentLite { id: string; studentId: string | null; leadId: string | null; txnId: string | null; mode: string; reference: string | null; term: string | null; collectedBy: string | null; remarks: string | null; deleteRequestedAt: string | null; deleteReason: string | null; isTest: boolean }
const toPay = (r: Row): PaymentRec => ({ id: r.id, studentId: r.student_id, leadId: r.lead_id, txnId: r.txn_id, amount: r.amount, paidOn: r.paid_on, mode: MODE_FROM_DB[r.mode] ?? r.mode, reference: r.reference, component: r.component, term: r.term, collectedBy: r.collected_by_name, remarks: r.remarks, receiptNo: r.receipt_no, status: r.status, deletedAt: r.deleted_at, deleteRequestedAt: r.delete_requested_at, deleteReason: r.delete_reason, isTest: !!r.is_test });
export async function paymentsFor(s: StudentRec, includeDeleted = false): Promise<PaymentRec[]> {
  let q = sb().from('payments').select('*').or(`student_id.eq.${s.id},lead_id.eq.${s.leadId}`).order('paid_on');
  if (!includeDeleted) q = q.is('deleted_at', null);
  return (ok(await q) as Row[]).map(toPay);
}
export async function allPayments(): Promise<PaymentRec[]> {
  const out: Row[] = [];
  for (let from = 0; ; from += 1000) {
    const rows = ok(await sb().from('payments').select('*').is('deleted_at', null).range(from, from + 999)) as Row[];
    out.push(...rows);
    if (rows.length < 1000) break;
  }
  return out.map(toPay);
}
/** Real receipts use the college series; test students use TEST/RCPT/… so tests never consume real receipt numbers. */
export async function nextReceiptNo(year = todayIST().slice(0, 4), test = false) {
  const { receiptPrefix } = await feeSettings();
  const n = ok(await sb().rpc('next_counter', { p_key: test ? `sr_receipt_test:${year}` : `sr_receipt:${year}` })) as number;
  return `${test ? 'TEST/RCPT' : receiptPrefix}/${year}/${String(n).padStart(5, '0')}`;
}
export interface PaymentInput { paidOn: string; amount: number; mode: string; reference: string | null; component: string; term: string; remarks: string | null }
export async function addPayment(u: Staff, studentId: string, p: PaymentInput): Promise<PaymentRec> {
  if (!canPayments(u)) throw new RecordsError('Only Accounts records student fee payments.');
  const s = await getStudentRec(studentId);
  if (!s) throw new RecordsError('Student not found.');
  if (!(p.amount > 0 && p.amount <= 1_000_000)) throw new RecordsError('Amount must be between ₹1 and ₹10,00,000.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.paidOn) || p.paidOn > todayIST()) throw new RecordsError('Enter the payment date (not in the future).');
  const receipt = await nextReceiptNo(p.paidOn.slice(0, 4), s.isTest);
  // from the whole receipt number (series + year + seq): unique across the college and TEST series
  const txn = `TXN-${receipt.replace(/\//g, '-')}`;
  const row = ok(await sb().from('payments').insert({ lead_id: s.leadId, student_id: s.id, amount: Math.round(p.amount), mode: modeToDb(p.mode), reference: p.reference, paid_on: p.paidOn, status: 'approved', recorded_by: u.id, approved_by: u.id, approved_at: now(), receipt_no: receipt, receipt_at: now(), txn_id: txn, component: p.component, term: p.term, collected_by_name: u.fullName, remarks: p.remarks, is_test: s.isTest }).select('*').single()) as Row;
  await history(s.id, u, [{ section: 'payments', field: receipt, action: 'payment', new: `₹${p.amount} ${p.mode} ${p.component} ${p.term}` }]);
  touch(s);
  return toPay(row);
}
/** Deleting a payment needs a reason; Accounts approves the deletion (a second person when the requester isn't Accounts). */
export async function requestPaymentDelete(u: Staff, paymentId: string, reason: string) {
  if (!canPayments(u) && !canDelete(u)) throw new RecordsError('You cannot delete payments.');
  if (reason.trim().length < 5) throw new RecordsError('Give the reason for deleting this payment.');
  ok(await sb().from('payments').update({ delete_requested_by: u.id, delete_requested_at: now(), delete_reason: reason.trim().slice(0, 300) }).eq('id', paymentId));
}
export async function decidePaymentDelete(u: Staff, paymentId: string, approve: boolean) {
  if (!canApprovePayment(u)) throw new RecordsError('Only Accounts approves payment deletions.');
  const p = ok(await sb().from('payments').select('*').eq('id', paymentId).single()) as Row;
  if (!p.delete_requested_at) throw new RecordsError('No deletion was requested for this payment.');
  if (approve) ok(await sb().from('payments').update({ deleted_at: now(), deleted_by: u.id }).eq('id', paymentId));
  else ok(await sb().from('payments').update({ delete_requested_by: null, delete_requested_at: null, delete_reason: null }).eq('id', paymentId));
  if (p.student_id) await history(p.student_id, u, [{ section: 'payments', field: p.receipt_no ?? p.id, action: 'payment_delete', old: `₹${p.amount}`, new: approve ? `deleted: ${p.delete_reason}` : 'deletion rejected' }]);
}
export async function pendingPaymentDeletes() {
  return (ok(await sb().from('payments').select('*').not('delete_requested_at', 'is', null).is('deleted_at', null)) as Row[]).map(toPay);
}

// ---------------------------------------------------------------- full record for Student 360°
export async function bsatRanks(): Promise<Map<string, number>> {
  const all = await listStudents();
  const r = rankBy(all, (s) => num(s.profile.bsat?.score));
  return new Map([...r].map(([s, n]) => [s.id, n]));
}
/** ctx: precomputed exam rank lists and BSAT ranks, so exporting many students computes each once. */
export async function fullRecord(s: StudentRec, ctx?: { tables?: Map<string, ExamRow[]>; ranks?: Map<string, number> }) {
  const [payments, settings, docs, att, results, exams, ranks] = await Promise.all([
    paymentsFor(s), feeSettings(), srDocuments.list(st(), { k1: s.id }), srAttendance.list(st(), { k1: s.id, limit: 5000 }), srResults.list(st(), { k1: s.id }), examsList(), ctx?.ranks ?? bsatRanks(),
  ]);
  const profile = withAutoFields(effectiveProfile(s), ranks.get(s.id) ?? null);
  const fees = feeSummary(profile, payments, settings.termDates, todayIST());
  const examTables = await Promise.all(results.map(async (r) => ({ r: r.data, exam: exams.find((e) => e.examId === r.data.examId) ?? null, row: (ctx?.tables?.get(r.data.examId) ?? (await examTable(r.data.examId))).find((x) => x.studentId === s.id) ?? null })));
  return { s, profile, payments, fees, settings, documents: docs.map((d) => ({ id: d.id, ...d.data })), attendance: att.map((a) => a.data).sort((a, b) => a.date.localeCompare(b.date)), results: examTables, exams };
}

// ---------------------------------------------------------------- save a section (manual entry / edit)
const BASE_COLUMNS: Record<string, (v: any) => Row> = {
  'student.name': (v) => ({ full_name: String(v).trim() }),
  'student.dob': (v) => ({ dob: v }),
  'student.gender': (v) => ({ gender: String(v).toLowerCase() }),
  'student.applicationNo': (v) => ({ application_no: v ? String(v).trim().toUpperCase() : null }),
  'student.mobile': (v) => ({ login_phone: v && PHONE_RE.test(normPhone(v)) ? `+91${normPhone(v)}` : null }),
  'admission.stream': (v) => ({ program: /neet|bipc/i.test(String(v)) ? 'neet' : 'iit-jee' }),
  'hostel.residential': (v) => ({ stay: /residential/i.test(String(v)) ? 'hostel' : 'day' }),
  'guardian.name': (v) => ({ guardian_name: String(v).trim() }),
  'guardian.mobile': (v) => (v && PHONE_RE.test(normPhone(v)) ? { guardian_phone: `+91${normPhone(v)}` } : {}),
};
function cleanValue(section: string, key: string, raw: unknown): string | number | null {
  const fd = SECTION[section]?.fields.find((x) => x.key === key);
  if (raw === null || raw === undefined) return null;
  const v = String(raw).trim();
  if (!v) return null;
  if (!fd) return v;
  if (['number', 'money', 'percent'].includes(fd.type)) return isNA(v) ? v : num(v);
  if (fd.type === 'phone') return isNA(v) ? v : normPhone(v);
  if (fd.type === 'email') return v.toLowerCase();
  return v;
}

export async function saveSection(u: Staff, studentId: string, section: string, values: Record<string, unknown>, opts: { skipPermission?: boolean; action?: 'update' | 'import' | 'create' } = {}) {
  const def = SECTION[section];
  if (!def) throw new RecordsError('Unknown section.');
  const s = await getStudentRec(studentId);
  if (!s) throw new RecordsError('Student not found.');
  const errs = validateSection(section, values, todayIST());
  if (Object.keys(errs).length) throw new RecordsError(Object.values(errs)[0]);
  const before = effectiveProfile(s)[section] ?? {};
  const next: Record<string, string | number | null> = { ...(s.profile[section] ?? {}) };
  const changes: { field: string; old: unknown; new: unknown }[] = [];
  for (const fd of def.fields) {
    if (fd.auto || !(fd.key in values)) continue;
    if (!opts.skipPermission && !canEditSection(u, section, fd.key)) {
      if (cleanValue(section, fd.key, values[fd.key]) !== (before[fd.key] ?? null)) throw new RecordsError(`You cannot change ${fd.label}.`);
      continue;
    }
    const v = cleanValue(section, fd.key, values[fd.key]);
    if (String(v ?? '') !== String(before[fd.key] ?? '')) changes.push({ field: fd.key, old: before[fd.key] ?? null, new: v });
    next[fd.key] = v;
  }
  if (!changes.length) return { changed: 0 };
  if (section === 'student' && changes.some((c) => c.field === 'collegeId')) throw new RecordsError('The Student ID cannot be changed after admission. Contact the Super Admin.');
  if (section === 'student' && next.applicationNo) {
    const dup = ok(await sb().from('students').select('id').ilike('application_no', String(next.applicationNo)).neq('id', s.id)) as Row[];
    if (dup.length) throw new RecordsError(`Application Number ${next.applicationNo} is already used by another student.`);
  }
  let cols: Row = {};
  for (const c of changes) cols = { ...cols, ...(BASE_COLUMNS[`${section}.${c.field}`]?.(c.new) ?? {}) };
  const profile = { ...s.profile, [section]: next };
  ok(await sb().from('students').update({ ...cols, profile, updated_at: now(), updated_by: u.id }).eq('id', s.id));
  if (['father', 'mother', 'guardian'].includes(section)) await syncGuardians(u, { ...s, profile });
  await history(s.id, u, changes.map((c) => ({ section, field: c.field, action: opts.action ?? 'update', old: c.old, new: c.new })));
  touch(s);
  return { changed: changes.length };
}

/** Father / mother / guardian mobiles become parent-app logins (student_guardians); one parent sees all their children. */
export async function syncGuardians(u: Staff | null, s: StudentRec) {
  const want = [['father', 'father'], ['mother', 'mother'], ['guardian', 'guardian']] as const;
  const existing = ok(await sb().from('student_guardians').select('phone, relation').eq('student_id', s.id)) as Row[];
  for (const [sec, rel] of want) {
    const m = s.profile[sec]?.mobile, name = s.profile[sec]?.name;
    if (!m || !PHONE_RE.test(normPhone(m)) || !name) continue;
    const phone = `+91${normPhone(m)}`;
    if (existing.some((g) => g.phone === phone)) continue;
    const r = await sb().from('student_guardians').insert({ student_id: s.id, phone, name: String(name).slice(0, 120), relation: rel === 'guardian' ? 'guardian' : rel, added_by: u?.id ?? null });
    if (r.error && r.error.code !== '23505') console.error('[records] guardian sync failed', r.error.message);
    existing.push({ phone, relation: rel });
  }
}

// ---------------------------------------------------------------- create (manual "Add student")
export async function suggestNextId(track: 'JEE' | 'NEET', year = '2027') {
  const prefix = `BJC-${year}-${track}-`;
  const rows = ok(await sb().from('students').select('college_id').like('college_id', `${prefix}%`)) as Row[];
  // 9000+ numbers are QA / test series: the next real number follows the highest below 9000
  const max = rows.reduce((m, r) => { const n = Number(String(r.college_id).slice(prefix.length)) || 0; return n < 9000 ? Math.max(m, n) : m; }, 0);
  return `${prefix}${String(max + 1).padStart(4, '0')}`;
}
export async function createStudent(u: Staff, sections: Record<string, Record<string, unknown>>, o: { isTest?: boolean; action?: 'create' | 'import'; baseOnly?: boolean } = {}): Promise<StudentRec> {
  if (!canImport(u)) throw new RecordsError('Only the admin office adds students.');
  const stu = sections.student ?? {};
  const errs = validateSection('student', stu, todayIST());
  if (Object.keys(errs).length) throw new RecordsError(Object.values(errs)[0]);
  // every section is checked before anything is written, so a bad field never leaves a half-created student
  if (!o.baseOnly) for (const [sec, vals] of Object.entries(sections)) {
    if (!SECTION[sec]) continue;
    const e = validateSection(sec, vals, todayIST());
    if (Object.keys(e).length) throw new RecordsError(`${SECTION[sec].label}: ${Object.values(e)[0]}`);
  }
  const cid = normCid(String(stu.collegeId));
  if (await getStudentRec(cid, true)) throw new RecordsError(`Student ID ${cid} already exists.`);
  // test data lives in its own range: BJC-TEST-… is always test; test records never take a real BJC-<year>- ID
  if (/^BJC-TEST-/.test(cid)) o = { ...o, isTest: true };
  else if (o.isTest) throw new RecordsError('Test students use BJC-TEST- Student IDs (e.g. BJC-TEST-0001), never the real BJC-<year>- range.');
  if (stu.applicationNo) {
    const dup = ok(await sb().from('students').select('id').ilike('application_no', String(stu.applicationNo).trim())) as Row[];
    if (dup.length) throw new RecordsError(`Application Number ${stu.applicationNo} is already used.`);
  }
  const g = sections.guardian ?? {}, fa = sections.father ?? {};
  const gPhone = normPhone(g.mobile || fa.mobile);
  if (!PHONE_RE.test(gPhone)) throw new RecordsError('A guardian or father mobile number (10 digits) is needed.');
  const rel = String(g.relationship ?? 'guardian').toLowerCase();
  const id = ok(await sb().rpc('office_add_student', { p_actor: u.id, p: { college_id: cid, full_name: String(stu.name).trim(), dob: stu.dob, gender: String(stu.gender).toLowerCase(), program: /NEET/.test(cid) ? 'neet' : 'iit-jee', stay: /residential/i.test(String(sections.hostel?.residential ?? sections.admission?.mode ?? '')) ? 'hostel' : 'day', guardian_name: String(g.name || fa.name).trim(), guardian_phone: `+91${gPhone}`, relation: ['father', 'mother', 'guardian', 'other'].includes(rel) ? rel : 'guardian' } })) as string;
  // new records (hand-entered or imported) wait for the admin / admission office's approval
  ok(await sb().from('students').update({ application_no: stu.applicationNo ? String(stu.applicationNo).trim().toUpperCase() : null, is_test: !!o.isTest, updated_by: u.id, approval_status: 'pending' }).eq('id', id));
  if (o.isTest) await studentFlags.put(st(), { studentId: id, isTest: true, by: u.fullName, at: now() }, `flag-${id}`).catch(() => undefined);
  await history(id, u, [{ section: 'student', field: '*', action: o.action ?? 'create', new: cid }]);
  if (!o.baseOnly) for (const [sec, vals] of Object.entries(sections)) if (SECTION[sec]) await saveSection(u, id, sec, vals, { skipPermission: true, action: o.action ?? 'create' });
  return (await getStudentRec(id))!;
}

// ---------------------------------------------------------------- delete / restore / purge
export async function softDelete(u: Staff, studentId: string, typed: string, reason: string) {
  if (!canDelete(u)) throw new RecordsError('Only the admin office or Super Admin deletes students.');
  const s = await getStudentRec(studentId);
  if (!s) throw new RecordsError('Student not found.');
  if (normCid(typed) !== s.collegeId) throw new RecordsError(`Type the Student ID ${s.collegeId} exactly to confirm.`);
  ok(await sb().from('students').update({ deleted_at: now(), deleted_by: u.id, delete_reason: reason.trim().slice(0, 300) || null }).eq('id', s.id));
  await history(s.id, u, [{ section: 'student', field: '*', action: 'delete', new: reason || 'deleted' }]);
  touch(s);
}
export async function restore(u: Staff, studentId: string) {
  if (!canDelete(u)) throw new RecordsError('Only the admin office or Super Admin restores students.');
  const s = await getStudentRec(studentId, true);
  if (!s?.deletedAt) throw new RecordsError('This student is not in the Recycle Bin.');
  ok(await sb().from('students').update({ deleted_at: null, deleted_by: null, delete_reason: null }).eq('id', s.id));
  await history(s.id, u, [{ section: 'student', field: '*', action: 'restore' }]);
  touch(s);
}
/** Super Admin only, after a second confirmation; the admission lead is kept (it has its own audit trail). */
export async function purge(u: Staff, studentId: string, typed: string, confirmWord: string) {
  if (!canPurge(u)) throw new RecordsError('Only the Super Admin deletes permanently.');
  const s = await getStudentRec(studentId, true);
  if (!s?.deletedAt) throw new RecordsError('Move the student to the Recycle Bin first.');
  if (normCid(typed) !== s.collegeId || confirmWord.trim().toUpperCase() !== 'DELETE FOREVER') throw new RecordsError('Type the Student ID and DELETE FOREVER to confirm.');
  for (const c of [srAttendance, srResults, srDocuments]) { const rows = await c.list(st(), { k1: s.id, limit: 10000 }); for (const r of rows) await c.remove(st(), r.id); }
  const docs = ok(await sb().storage.from('student-documents').list(s.id)) as { name: string }[] | null;
  if (docs?.length) await sb().storage.from('student-documents').remove(docs.map((d) => `${s.id}/${d.name}`));
  await sb().from('payments').update({ student_id: null }).eq('student_id', s.id);
  ok(await sb().from('student_guardians').delete().eq('student_id', s.id));
  const creds = (await getRecordStore().list<any>('student_credentials', { k1: s.collegeId ?? '' })).filter((c) => c.data.studentId === s.id);
  for (const c of creds) await getRecordStore().remove('student_credentials', c.id);
  ok(await sb().from('students').delete().eq('id', s.id));
  // the admission lead keeps its own audit trail but releases the Student ID so it can be issued again
  await sb().from('leads').update({ college_id: null, status: 'invalid' }).eq('id', s.leadId);
  await history(s.id, u, [{ section: 'student', field: '*', action: 'purge', old: s.collegeId }]);
}

// ---------------------------------------------------------------- documents (private bucket, signed URLs)
export async function uploadDocument(u: Staff, studentId: string, kind: (typeof DOC_KINDS)[number], file: File | null, status: string, opts: { aadhaarLast4?: string | null; title?: string | null; note?: string | null; slot?: string | null }) {
  if (!canEditSection(u, 'student')) throw new RecordsError('Only the admin office manages documents.');
  const s = await getStudentRec(studentId);
  if (!s) throw new RecordsError('Student not found.');
  if (opts.aadhaarLast4 && !/^\d{4}$/.test(opts.aadhaarLast4)) throw new RecordsError('Aadhaar: enter only the last 4 digits.');
  const id = `${s.id}:${kind}${kind === 'other' ? `:${opts.slot || Date.now()}` : ''}`;
  const cur = await srDocuments.get(st(), id);
  let path = cur?.data.path ?? null, fileName = cur?.data.fileName ?? null, mime = cur?.data.mime ?? null;
  if (file && file.size) {
    if (file.size > 5 * 1024 * 1024) throw new RecordsError('Files must be 5 MB or smaller.');
    if (!['application/pdf', 'image/jpeg', 'image/png'].includes(file.type)) throw new RecordsError('Upload a PDF, JPG or PNG.');
    const ext = file.type === 'application/pdf' ? 'pdf' : file.type === 'image/png' ? 'png' : 'jpg';
    const newPath = `${s.id}/${kind}-${Date.now()}.${ext}`;
    ok(await sb().storage.from('student-documents').upload(newPath, Buffer.from(await file.arrayBuffer()), { contentType: file.type, upsert: false }));
    if (path) await sb().storage.from('student-documents').remove([path]);
    path = newPath; fileName = file.name.slice(0, 200); mime = file.type;
  }
  const verified = status === 'Verified';
  await srDocuments.put(st(), { studentId: s.id, kind, title: opts.title ?? cur?.data.title ?? null, status, path, fileName, mime, aadhaarLast4: kind === 'aadhaar' ? (opts.aadhaarLast4 ?? cur?.data.aadhaarLast4 ?? null) : null, verifiedBy: verified ? (cur?.data.verifiedBy && cur.data.status === 'Verified' ? cur.data.verifiedBy : u.fullName) : null, verifiedAt: verified ? (cur?.data.status === 'Verified' ? cur.data.verifiedAt : todayIST()) : null, note: opts.note ?? cur?.data.note ?? null, uploadedAt: file?.size ? now() : cur?.data.uploadedAt ?? null, uploadedBy: file?.size ? u.fullName : cur?.data.uploadedBy ?? null, isTest: s.isTest }, id);
  await history(s.id, u, [{ section: 'documents', field: kind, action: 'document', old: cur?.data.status ?? null, new: `${status}${file?.size ? ` · file ${file.name}` : ''}` }]);
  touch(s);
}
export async function deleteDocument(u: Staff, docId: string) {
  if (!canEditSection(u, 'student')) throw new RecordsError('Only the admin office manages documents.');
  const d = await srDocuments.get(st(), docId);
  if (!d) return;
  if (d.data.path) await sb().storage.from('student-documents').remove([d.data.path]);
  await srDocuments.remove(st(), docId);
  await history(d.data.studentId, u, [{ section: 'documents', field: d.data.kind, action: 'document', old: d.data.status, new: 'deleted' }]);
}
export async function documentUrl(path: string) {
  const r = ok(await sb().storage.from('student-documents').createSignedUrl(path, 120)) as { signedUrl: string };
  return r.signedUrl;
}

// ---------------------------------------------------------------- attendance
export interface AttInput { status: string; checkIn?: string | null; checkOut?: string | null; remarks?: string | null; type?: string | null }
export async function markAttendance(u: Staff, date: string, marks: Record<string, AttInput>) {
  if (!canAttendance(u)) throw new RecordsError('You cannot mark attendance.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > todayIST()) throw new RecordsError('Pick a date that is not in the future.');
  const ids = Object.keys(marks);
  const studs = (await listStudents()).filter((s) => ids.includes(s.id));
  for (const s of studs) if (!(await isOwnStudent(u, s))) throw new RecordsError(`${s.fullName} is not in your sections: view only.`);
  const prev = new Map((await srAttendance.list(st(), { k2: date, limit: 10000 })).map((r) => [r.data.studentId, r.data]));
  const rows = studs.map((s) => {
    const m = marks[s.id];
    if (!(ATTENDANCE_STATUSES as readonly string[]).includes(m.status)) throw new RecordsError('Status must be Present, Absent, Late or Half Day.');
    const p = effectiveProfile(s);
    return { id: `${s.id}:${date}`, data: { attId: prev.get(s.id)?.attId ?? null, studentId: s.id, date, academicYear: String(p.class?.academicYear ?? '') || null, campus: String(p.class?.campus ?? '') || null, cls: String(p.class?.cls ?? '') || null, section: String(p.class?.section ?? '') || null, status: m.status, type: m.type ?? 'Classroom', checkIn: m.checkIn || null, checkOut: m.checkOut || null, markedBy: u.fullName, remarks: m.remarks || null, alerted: prev.get(s.id)?.alerted ?? false, isTest: s.isTest } };
  });
  await srAttendance.putMany(st(), rows);
  const changed = rows.filter((r) => prev.get(r.data.studentId)?.status !== r.data.status);
  for (const r of changed) await history(r.data.studentId, u, [{ section: 'attendance', field: date, action: 'attendance', old: prev.get(r.data.studentId)?.status ?? null, new: r.data.status }]);
  const absent = rows.filter((r) => r.data.status === 'Absent' && !r.data.alerted);
  const alerted = await alertAbsent(absent.map((r) => r.data.studentId), date, studs);
  if (alerted.length) await srAttendance.putMany(st(), rows.filter((r) => alerted.includes(r.data.studentId)).map((r) => ({ id: r.id, data: { ...r.data, alerted: true } })));
  revalidatePath('/app');
  return { saved: rows.length, alerted: alerted.length };
}
/** Parent alert on absence: in-app (parent home shows today's absence) + WhatsApp when WhatsApp is connected. */
async function alertAbsent(ids: string[], date: string, studs: StudentRec[]): Promise<string[]> {
  if (!ids.length) return [];
  const { sendTemplate } = await import('../whatsapp/service');
  const { college } = await import('../../content/college');
  const out: string[] = [];
  for (const id of ids) {
    const s = studs.find((x) => x.id === id)!;
    if (s.isTest || isSampleData(s)) { out.push(id); continue; } // test / sample-workbook records: alert shown in the app, never messaged
    const gs = ok(await sb().from('student_guardians').select('phone').eq('student_id', id)) as Row[];
    for (const g of gs) await sendTemplate({ template: 'absence_alert', to: g.phone, params: [s.fullName.split(' ')[0], date, String(s.profile.class?.section ?? s.program), college.phones[0].display], dedupeKey: `sr-absent:${id}:${date}:${g.phone}` }).catch((e: Error) => console.error('[records] absence alert failed', e.message));
    out.push(id);
  }
  return out;
}

// ---------------------------------------------------------------- exams & marks
export async function examsList() {
  return (await srExams.list(st())).map((r) => r.data).sort((a, b) => a.date.localeCompare(b.date));
}
export async function saveExam(u: Staff, e: { examId: string; name: string; kind: 'IPE' | 'Competitive'; date: string; maxPerSubject: number }) {
  if (!canMarks(u)) throw new RecordsError('Only the exam cell and faculty manage exams.');
  if (!/^[A-Z0-9][A-Z0-9.\-]{1,38}$/i.test(e.examId)) throw new RecordsError('Exam ID: letters, digits, dots and dashes (e.g. EX-PT-3.1).');
  await srExams.put(st(), { ...e, examId: e.examId.toUpperCase(), subjectsMPC: ['Maths', 'Physics', 'Chemistry'], subjectsBiPC: ['Physics', 'Chemistry', 'Botany', 'Zoology'], published: true, isTest: false }, e.examId.toUpperCase());
}
export interface ExamRow { studentId: string; collegeId: string; name: string; applicationNo: string | null; campus: string; cls: string; section: string; stream: string; marks: Partial<Record<Subject, number | null>>; absent: boolean; remarks: string | null; total: number | null; max: number | null; pct: number | null; status: string; rank: number | null; isTest: boolean }
/** Every result of one exam with computed totals and the rank (per exam, by percentage). */
export async function examTable(examId: string, studentsCache?: StudentRec[]): Promise<ExamRow[]> {
  const exam = (await srExams.get(st(), examId))?.data;
  const res = await srResults.list(st(), { k2: examId, limit: 10000 });
  const studs = new Map((studentsCache ?? (await listStudents())).map((s) => [s.id, s]));
  const rows: ExamRow[] = res.flatMap((r) => {
    const s = studs.get(r.data.studentId);
    if (!s) return [];
    const p = effectiveProfile(s);
    const c = examComputed(r.data.marks, p.class?.stream ?? p.admission?.stream, exam?.kind ?? 'Competitive', exam?.maxPerSubject ?? 100, r.data.absent);
    return [{ studentId: s.id, collegeId: s.collegeId ?? '', name: s.fullName, applicationNo: s.applicationNo, campus: String(p.class?.campus ?? ''), cls: String(p.class?.cls ?? ''), section: String(p.class?.section ?? ''), stream: subjectsFor(p.class?.stream ?? p.admission?.stream).includes('Maths') ? 'MPC' : 'BiPC', marks: r.data.marks, absent: r.data.absent, remarks: r.data.remarks, ...c, rank: null, isTest: s.isTest }];
  });
  const ranks = rankBy(rows, (x) => x.pct);
  rows.forEach((x) => (x.rank = ranks.get(x) ?? null));
  return rows.sort((a, b) => (a.rank ?? 1e9) - (b.rank ?? 1e9));
}
export async function saveMarks(u: Staff, examId: string, entries: { studentId: string; marks: Partial<Record<Subject, number | null>>; absent: boolean; remarks?: string | null }[]) {
  if (!canMarks(u)) throw new RecordsError('Only the exam cell and faculty enter marks.');
  const exam = (await srExams.get(st(), examId))?.data;
  if (!exam) throw new RecordsError('Exam not found.');
  const studs = new Map((await listStudents()).map((s) => [s.id, s]));
  const items = [];
  for (const e of entries) {
    const s = studs.get(e.studentId);
    if (!s) continue;
    if (!(await isOwnStudent(u, s))) throw new RecordsError(`${s.fullName} is not in your sections: view only.`);
    const subs = subjectsFor(effectiveProfile(s).class?.stream ?? effectiveProfile(s).admission?.stream);
    const marks: Partial<Record<Subject, number | null>> = {};
    for (const sub of ['Maths', 'Physics', 'Chemistry', 'Botany', 'Zoology'] as Subject[]) {
      const m = e.marks[sub];
      if (!subs.includes(sub)) { marks[sub] = null; continue; }
      if (m !== null && m !== undefined && (m < 0 || m > exam.maxPerSubject)) throw new RecordsError(`${s.fullName}: ${sub} must be 0–${exam.maxPerSubject}.`);
      marks[sub] = m ?? null;
    }
    const prev = (await srResults.get(st(), `${s.id}:${examId}`))?.data;
    items.push({ id: `${s.id}:${examId}`, data: { resultId: prev?.resultId ?? null, examId, studentId: s.id, marks, absent: e.absent, remarks: e.remarks ?? prev?.remarks ?? null, enteredBy: u.fullName, isTest: s.isTest } });
    if (JSON.stringify(prev?.marks ?? {}) !== JSON.stringify(marks) || !!prev?.absent !== e.absent) await history(s.id, u, [{ section: 'marks', field: examId, action: 'marks', old: prev ? JSON.stringify(prev.marks) : null, new: e.absent ? 'Absent' : JSON.stringify(marks) }]);
  }
  await srResults.putMany(st(), items);
  revalidatePath('/app');
  return items.length;
}

// ---------------------------------------------------------------- bulk class updates & promotion
export async function bulkClassUpdate(u: Staff, studentIds: string[], patch: { section?: string; classTeacher?: string; promote?: boolean; academicYear?: string }) {
  if (!canEditSection(u, 'class')) throw new RecordsError('You cannot change class allocation.');
  let n = 0;
  for (const id of studentIds) {
    const s = await getStudentRec(id);
    if (!s) continue;
    const c = { ...(effectiveProfile(s).class ?? {}) };
    if (patch.section) c.section = patch.section;
    if (patch.classTeacher) c.classTeacher = patch.classTeacher;
    if (patch.promote) { if (c.cls !== 'XI') continue; c.cls = 'XII'; if (patch.academicYear) c.academicYear = patch.academicYear; }
    await saveSection(u, id, 'class', c);
    n++;
  }
  return n;
}

function touch(s: StudentRec) {
  try { revalidatePath('/crm/students'); revalidatePath(`/crm/students/${s.collegeId}`); revalidatePath('/app'); } catch { /* outside a request (CLI import) */ }
}

// ---------------------------------------------------------------- "Delete all test data" (Super Admin)
/** Every student flagged Test (is_test or the Test flag, BJC-TEST- IDs), with all linked data, permanently. */
export async function purgeAllTestData(u: Staff, confirmWord: string) {
  if (!canPurge(u)) throw new RecordsError('Only the Super Admin deletes all test data.');
  if (confirmWord.trim().toUpperCase() !== 'DELETE ALL TEST DATA') throw new RecordsError('Type DELETE ALL TEST DATA to confirm.');
  const flagged = new Set((await studentFlags.list(st())).filter((f) => f.data.isTest).map((f) => f.data.studentId));
  const all = [...(await listStudents()), ...(await listStudents({ deleted: true }))];
  const targets = all.filter((s) => s.isTest || flagged.has(s.id) || /^BJC-TEST-/.test(s.collegeId ?? ''));
  let n = 0;
  for (const s of targets) {
    if (!s.deletedAt) ok(await sb().from('students').update({ deleted_at: now(), deleted_by: u.id, delete_reason: 'Delete all test data' }).eq('id', s.id));
    await purge(u, s.id, s.collegeId ?? '', 'DELETE FOREVER');
    n++;
  }
  const pend = (await getRecordStore().list<{ isTest?: boolean }>('pending_signups')).filter((p) => p.data.isTest);
  for (const p of pend) await getRecordStore().remove('pending_signups', p.id);
  return { students: n, pendingSignups: pend.length };
}