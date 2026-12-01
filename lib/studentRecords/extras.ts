import 'server-only';
import { z } from 'zod';
import { collection } from '../records/collection';
import { getRecordStore } from '../records';
import type { Staff } from '../crm/types';
import { addDays, todayIST } from '../dates';
import { can } from '../crm/permissions';
import { feeSummary, normPhone, num, withAutoFields } from './calc';
import { srAttendance, srHistory } from './collections';
import * as R from './service';

/**
 * Student Records additions: concession approval workflow, fee instalment reminders on the student fee structure,
 * hostel bed-wise occupancy board, global search, biometric CSV attendance import.
 */
const st = () => getRecordStore();
const now = () => new Date().toISOString();

// ---------------------------------------------------------------- concessions (request → Principal / Management approves)
export const srConcessions = collection({
  name: 'sr_concessions',
  schema: z.object({
    studentId: z.string().max(80), amount: z.number().int().min(1).max(10_000_000), reason: z.string().min(5).max(500),
    status: z.enum(['pending', 'approved', 'rejected']), requestedBy: z.string().max(120), at: z.string(),
    decidedBy: z.string().max(120).nullable().default(null), decidedAt: z.string().nullable().default(null), note: z.string().max(300).nullable().default(null),
  }),
  k1: (d) => d.studentId,
  k2: (d) => d.status,
});
const isSuper = (u: Staff) => u.roles.includes('super_admin') || u.roles.includes('developer');
export const canRequestConcession = (u: Staff) => isSuper(u) || ['accounts', 'admin_office', 'admission_office', 'admission_manager', 'admission_counsellor'].some((r) => (u.roles as string[]).includes(r));
export const canDecideConcession = (u: Staff) => isSuper(u) || ['principal', 'management'].some((r) => (u.roles as string[]).includes(r));

export async function requestConcession(u: Staff, studentId: string, amount: number, reason: string) {
  if (!canRequestConcession(u)) throw new R.RecordsError('You cannot request concessions.');
  const s = await R.getStudentRec(studentId);
  if (!s) throw new R.RecordsError('Student not found.');
  const course = num(s.profile.fee?.courseFee) ?? 0;
  const current = num(s.profile.fee?.concessionAmount) ?? 0;
  if (!(amount > 0)) throw new R.RecordsError('Enter the concession amount.');
  if (course && current + amount > course) throw new R.RecordsError(`The total concession would be more than the course fee (₹${course.toLocaleString('en-IN')}).`);
  if (reason.trim().length < 5) throw new R.RecordsError('Give the reason (BSAT score, sibling, financial need…).');
  await srConcessions.put(st(), { studentId: s.id, amount: Math.round(amount), reason: reason.trim(), status: 'pending', requestedBy: u.fullName, at: now() });
}
export async function decideConcession(u: Staff, id: string, approve: boolean, note: string | null) {
  if (!canDecideConcession(u)) throw new R.RecordsError('Only the Principal or Management (Chairman / Director) approves concessions.');
  const c = await srConcessions.get(st(), id);
  if (!c || c.data.status !== 'pending') throw new R.RecordsError('This request was already decided.');
  if (approve) {
    const s = await R.getStudentRec(c.data.studentId);
    if (!s) throw new R.RecordsError('Student not found.');
    const fee = { ...(s.profile.fee ?? {}) };
    const before = num(fee.concessionAmount) ?? 0;
    fee.concessionAmount = before + c.data.amount;
    const bsat = { ...(s.profile.bsat ?? {}), discountAmount: (num(s.profile.bsat?.discountAmount) ?? 0) + c.data.amount, approvedBy: u.fullName, approvedDate: todayIST() };
    const { error } = await R.sb().from('students').update({ profile: { ...s.profile, fee, bsat }, updated_at: now(), updated_by: u.id }).eq('id', s.id);
    if (error) throw new R.RecordsError(error.message);
    await srHistory.put(st(), { studentId: s.id, section: 'fee', field: 'concessionAmount', action: 'update', old: String(before), new: `${fee.concessionAmount} (approved by ${u.fullName}: ${c.data.reason})`, by: u.fullName, byId: u.id, at: now() });
  }
  await srConcessions.put(st(), { ...c.data, status: approve ? 'approved' : 'rejected', decidedBy: u.fullName, decidedAt: now(), note: note?.trim() || null }, c.id);
}
export async function concessionsFor(studentId?: string) {
  const rows = studentId ? await srConcessions.list(st(), { k1: studentId }) : await srConcessions.list(st(), { k2: 'pending' });
  return rows.map((r) => ({ id: r.id, ...r.data }));
}

// ---------------------------------------------------------------- fee instalment reminders (daily cron, 10:00 IST)
export async function studentFeeReminders(today = todayIST()) {
  if (!R.recordsAvailable()) return { sent: 0, students: 0 };
  const { sendTemplate } = await import('../whatsapp/service');
  const [students, pays, settings] = await Promise.all([R.listStudents(), R.allPayments(), R.feeSettings()]);
  let sent = 0, studentsDue = 0;
  for (const s of students) {
    if (s.isTest || R.isSampleData(s) || s.approval !== 'approved') continue; // test and sample-workbook records are never messaged
    const f = feeSummary(withAutoFields(R.effectiveProfile(s)), pays.filter((p) => p.studentId === s.id || p.leadId === s.leadId), settings.termDates, today);
    if (f.pending <= 0 || !f.nextDue || f.nextDue > addDays(today, 3)) continue;
    studentsDue++;
    const due = f.overdue > 0 ? f.overdue : f.pending;
    const { data: gs } = await R.sb().from('student_guardians').select('phone').eq('student_id', s.id);
    for (const g of gs ?? []) {
      await sendTemplate({ template: 'fee_reminder', to: g.phone, params: [`₹${due.toLocaleString('en-IN')}`, s.fullName, f.nextDue], dedupeKey: `sr-fee:${s.id}:${today}:${g.phone}` }).then(() => sent++).catch((e: Error) => console.error('[records] fee reminder failed', e.message));
    }
  }
  return { sent, students: studentsDue };
}

// ---------------------------------------------------------------- hostel: bed-wise occupancy board
export interface BedRow { hostel: string; block: string; floor: string; room: string; bed: string; student: { id: string; collegeId: string; name: string; gender: string; since: string } | null }
export async function hostelBoard() {
  const all = await R.listStudents();
  const beds: BedRow[] = [];
  for (const s of all) {
    const h = R.effectiveProfile(s).hostel ?? {};
    if (!/residential/i.test(String(h.residential ?? '')) || /^n\/?a/i.test(String(h.room ?? 'n/a')) || String(h.allocationStatus ?? '') === 'Vacated') continue;
    beds.push({ hostel: String(h.hostelName ?? 'Hostel'), block: String(h.block ?? '—'), floor: String(h.floor ?? '—'), room: String(h.room ?? '—'), bed: String(h.bed ?? '—'), student: { id: s.id, collegeId: s.collegeId ?? '', name: s.fullName, gender: String(R.effectiveProfile(s).student?.gender ?? ''), since: String(h.joining ?? '') } });
  }
  beds.sort((a, b) => `${a.hostel}|${a.block}|${a.floor}|${a.room.padStart(6, '0')}|${a.bed}`.localeCompare(`${b.hostel}|${b.block}|${b.floor}|${b.room.padStart(6, '0')}|${b.bed}`));
  const clashes = beds.filter((b, i) => beds.some((c, j) => j !== i && c.hostel === b.hostel && c.room === b.room && c.bed === b.bed));
  const waitlisted = all.filter((s) => String(R.effectiveProfile(s).hostel?.allocationStatus ?? '') === 'Waitlisted');
  return { beds, clashes, waitlisted };
}
/** Room changes from the change history (hostel.room / hostel.bed). */
export async function roomChanges(limit = 50) {
  const rows = (await srHistory.list(st(), { limit: 20000 })).map((r) => r.data).filter((h) => h.section === 'hostel' && ['room', 'bed', 'hostelName', 'block'].includes(h.field) && h.old);
  return rows.sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
}

// ---------------------------------------------------------------- global CRM search
export async function globalSearch(u: Staff, q: string) {
  const term = q.trim().toLowerCase().slice(0, 60);
  if (term.length < 2) return { students: [], leads: [] };
  const phone = normPhone(term);
  const students = [];
  if (R.canOpenRecords(u) && R.recordsAvailable()) {
    for (const s of await R.listStudents()) {
      const p = R.effectiveProfile(s);
      const phones = [p.student?.mobile, p.father?.mobile, p.mother?.mobile, p.guardian?.mobile].map((x) => normPhone(x));
      if ([s.fullName, s.collegeId ?? '', s.applicationNo ?? ''].some((x) => x.toLowerCase().includes(term)) || (phone.length >= 4 && phones.some((x) => x.includes(phone)))) {
        if (await R.canReadStudent(u, s)) students.push({ collegeId: s.collegeId ?? '', name: s.fullName, cls: `${p.class?.cls ?? ''} ${p.class?.stream ?? ''} ${p.class?.section ?? ''}`.trim(), campus: String(p.class?.campus ?? ''), isTest: s.isTest, approval: s.approval });
      }
      if (students.length >= 50) break;
    }
  }
  let leads: { id: string; name: string; status: string }[] = [];
  if (can(u, 'lead.viewAll') && R.recordsAvailable()) {
    const esc = term.replace(/[%_,()]/g, ' ');
    let qb = R.sb().from('leads').select('id, student_name, contact_name, status, phone').is('merged_into', null).limit(25);
    qb = phone.length >= 4 ? qb.ilike('phone', `%${phone}%`) : qb.or(`student_name.ilike.%${esc}%,contact_name.ilike.%${esc}%`);
    const { data } = await qb;
    leads = (data ?? []).map((l: { id: string; student_name: string | null; contact_name: string | null; status: string }) => ({ id: l.id, name: l.student_name ?? l.contact_name ?? '—', status: l.status }));
  }
  return { students, leads };
}

// ---------------------------------------------------------------- biometric CSV attendance
/**
 * CSV from the biometric machine: Register Number, Date, Check-In, Check-Out (headers may vary; dates as
 * YYYY-MM-DD or DD/MM/YYYY). Status: no check-in → Absent; check-in after the late time → Late; out before the
 * half-day time → Half Day; else Present.
 */
export async function importBiometric(u: Staff, csv: string, o: { lateAfter: string; halfDayBefore: string }) {
  const lines = csv.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) throw new R.RecordsError('The file has no rows under the header.');
  const split = (l: string) => l.split(/[,;\t]/).map((x) => x.trim().replace(/^"|"$/g, ''));
  const head = split(lines[0]).map((h) => h.toLowerCase());
  const col = (re: RegExp) => head.findIndex((h) => re.test(h));
  const iId = col(/register|college|student ?id|emp|enroll/), iDate = col(/date/), iIn = col(/in\b|check.?in|first/), iOut = col(/out\b|check.?out|last/);
  if (iId < 0 || iDate < 0) throw new R.RecordsError('The CSV needs a Register Number column and a Date column.');
  const byCid = new Map((await R.listStudents()).map((s) => [s.collegeId!, s]));
  const byDate = new Map<string, Record<string, R.AttInput>>();
  const errors: string[] = [];
  lines.slice(1).forEach((l, i) => {
    const c = split(l);
    const s = byCid.get(R.normCid(c[iId] ?? ''));
    const d = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(c[iDate] ?? '');
    const date = d ? `${d[3]}-${d[2].padStart(2, '0')}-${d[1].padStart(2, '0')}` : (c[iDate] ?? '').slice(0, 10);
    if (!s) { errors.push(`row ${i + 2}: unknown Register Number ${c[iId]}`); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { errors.push(`row ${i + 2}: bad date ${c[iDate]}`); return; }
    const tin = (iIn >= 0 ? c[iIn] : '')?.slice(0, 5) || null, tout = (iOut >= 0 ? c[iOut] : '')?.slice(0, 5) || null;
    const status = !tin ? 'Absent' : tout && tout < o.halfDayBefore ? 'Half Day' : tin > o.lateAfter ? 'Late' : 'Present';
    (byDate.get(date) ?? byDate.set(date, {}).get(date)!)[s.id] = { status, checkIn: tin, checkOut: tout, type: 'Classroom (biometric)', remarks: null };
  });
  let saved = 0, alerted = 0;
  for (const [date, marks] of byDate) { const r = await R.markAttendance(u, date, marks); saved += r.saved; alerted += r.alerted; }
  return { saved, alerted, days: byDate.size, errors };
}

/** Documents pending verification for more than 7 days (banner on Students, list on Data checks). */
export async function staleDocumentCount() {
  const { srDocuments } = await import('./collections');
  const cutoff = addDays(todayIST(), -7);
  return (await srDocuments.list(st(), { limit: 20000 })).filter((d) => ['Submitted – pending verification', 'Pending'].includes(d.data.status) && d.updatedAt.slice(0, 10) <= cutoff).length;
}
export { srAttendance };

// ---------------------------------------------------------------- student logins (status only, never passwords)
export interface LoginRow { id: string; collegeId: string; name: string; cls: string; campus: string; isTest: boolean; hasLogin: boolean; status: string | null; mustChange: boolean; locked: boolean; passwordSetAt: string | null; lastSignIn: string | null; signIns: number; failed: number }
/** One row per student: login created?, status, last sign-in, when the password was set. Passwords are never read. */
export async function loginStatus(): Promise<LoginRow[]> {
  const { studentCredentials, studentAuthAudit } = await import('../records/collections');
  const [students, creds, audit] = await Promise.all([R.listStudents(), studentCredentials.list(st(), { limit: 20000 }), studentAuthAudit.list(st(), { limit: 20000 })]);
  const nowIso = new Date().toISOString();
  return students.map((s) => {
    const c = creds.find((x) => x.data.collegeId === s.collegeId && !x.data.pendingId && x.data.studentId === s.id);
    const a = audit.filter((x) => x.data.collegeId === s.collegeId).map((x) => x.data);
    const logins = a.filter((x) => x.action === 'login' && x.outcome === 'ok').map((x) => x.at).sort();
    const sets = a.filter((x) => (x.action === 'reset' && /^office_password|changed_by_student/.test(x.outcome)) || (x.action === 'signup' && x.outcome === 'created')).map((x) => x.at).sort();
    const p = R.effectiveProfile(s);
    return {
      id: s.id, collegeId: s.collegeId ?? '', name: s.fullName, isTest: s.isTest,
      cls: [p.class?.cls, p.class?.stream, p.class?.section].filter(Boolean).join(' '), campus: String(p.class?.campus ?? p.admission?.campus ?? ''),
      hasLogin: !!c, status: c?.data.status ?? null, mustChange: !!c?.data.mustChange, locked: !!(c?.data.lockedUntil && c.data.lockedUntil > nowIso),
      passwordSetAt: sets.at(-1) ?? c?.data.createdAt ?? null, lastSignIn: logins.at(-1) ?? null, signIns: logins.length, failed: c?.data.failed ?? 0,
    };
  });
}