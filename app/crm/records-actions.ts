'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireStaff } from '@/lib/crm/auth';
import { todayIST } from '@/lib/dates';
import { getRecordStore } from '@/lib/records';
import { num, type Subject } from '@/lib/studentRecords/calc';
import { DOC_KINDS, srCorrections, srViews } from '@/lib/studentRecords/collections';
import { SECTION } from '@/lib/studentRecords/fields';
import { commitImport, planImport, type ImportPlan } from '@/lib/studentRecords/importer';
import * as R from '@/lib/studentRecords/service';
import { officeSetStudentPassword } from '@/lib/app/studentAccount';
import type { ActionState } from './actions';

const s = (fd: FormData, k: string) => { const v = fd.get(k); return typeof v === 'string' ? v.trim() : ''; };
async function run(fn: () => Promise<string>, path = '/crm/students'): Promise<ActionState> {
  try {
    const message = await fn();
    revalidatePath(path);
    return { ok: true, message };
  } catch (e) {
    if (e instanceof R.RecordsError) return { error: e.message };
    if ((e as Error)?.message?.includes('NEXT_REDIRECT')) throw e;
    console.error('[records] action failed', e);
    return { error: 'Something went wrong. Please try again.' };
  }
}
/** Section fields are posted as `${section}.${field}`. */
function sectionValues(fd: FormData, section: string) {
  const out: Record<string, string> = {};
  for (const f of SECTION[section]?.fields ?? []) { const k = `${section}.${f.key}`; if (fd.has(k)) out[f.key] = s(fd, k); }
  return out;
}

export const saveSectionAction = async (_: ActionState, fd: FormData) => run(async () => {
  const u = await requireStaff();
  const section = s(fd, 'section');
  const r = await R.saveSection(u, s(fd, 'studentId'), section, sectionValues(fd, section));
  return r.changed ? `Saved: ${r.changed} change${r.changed === 1 ? '' : 's'} in ${SECTION[section].label}.` : 'No changes to save.';
});

export async function addStudentAction(_: ActionState, fd: FormData): Promise<ActionState> {
  let cid = '';
  const res = await run(async () => {
    const u = await requireStaff();
    const sections: Record<string, Record<string, string>> = {};
    for (const key of Object.keys(SECTION)) { const v = sectionValues(fd, key); if (Object.values(v).some(Boolean)) sections[key] = v; }
    const st = await R.createStudent(u, sections, { isTest: s(fd, 'isTest') === '1' });
    cid = st.collegeId ?? '';
    return `Student ${st.fullName} (${cid}) created.`;
  });
  if (res.ok && cid) redirect(`/crm/students/${cid}?saved=1`);
  return res;
}

export const softDeleteAction = async (_: ActionState, fd: FormData) => {
  const r = await run(async () => { await R.softDelete(await requireStaff(), s(fd, 'studentId'), s(fd, 'typed'), s(fd, 'reason')); return 'Moved to the Recycle Bin (30 days).'; });
  if (r.ok) redirect('/crm/students/bin?moved=1');
  return r;
};
export const restoreAction = async (_: ActionState, fd: FormData) => run(async () => { await R.restore(await requireStaff(), s(fd, 'studentId')); return 'Restored. The student is back in every list.'; }, '/crm/students/bin');
export const purgeAction = async (_: ActionState, fd: FormData) => run(async () => { await R.purge(await requireStaff(), s(fd, 'studentId'), s(fd, 'typed'), s(fd, 'confirm')); return 'Deleted permanently.'; }, '/crm/students/bin');

export const addPaymentAction = async (_: ActionState, fd: FormData) => run(async () => {
  const p = await R.addPayment(await requireStaff(), s(fd, 'studentId'), { paidOn: s(fd, 'paidOn') || todayIST(), amount: num(s(fd, 'amount')) ?? 0, mode: s(fd, 'mode'), reference: s(fd, 'reference') || null, component: s(fd, 'component') || 'Course Fee', term: s(fd, 'term') || 'Term 1', remarks: s(fd, 'remarks') || null });
  return `Payment saved. Receipt ${p.receiptNo} is ready to download.`;
});
export const requestPaymentDeleteAction = async (_: ActionState, fd: FormData) => run(async () => { await R.requestPaymentDelete(await requireStaff(), s(fd, 'paymentId'), s(fd, 'reason')); return 'Deletion requested. Accounts must approve it.'; });
export const decidePaymentDeleteAction = async (_: ActionState, fd: FormData) => run(async () => { const yes = s(fd, 'approve') === '1'; await R.decidePaymentDelete(await requireStaff(), s(fd, 'paymentId'), yes); return yes ? 'Payment deleted. The fee summary is updated.' : 'Deletion rejected; the payment stays.'; });
export const feeSettingsAction = async (_: ActionState, fd: FormData) => run(async () => { await R.saveFeeSettings(await requireStaff(), [s(fd, 't1'), s(fd, 't2'), s(fd, 't3')]); return 'Term due dates saved.'; });

export const uploadDocumentAction = async (_: ActionState, fd: FormData) => run(async () => {
  const kind = s(fd, 'kind') as (typeof DOC_KINDS)[number];
  if (!DOC_KINDS.includes(kind)) throw new R.RecordsError('Pick a document.');
  const file = fd.get('file');
  await R.uploadDocument(await requireStaff(), s(fd, 'studentId'), kind, file instanceof File ? file : null, s(fd, 'status') || 'Submitted – pending verification', { aadhaarLast4: s(fd, 'aadhaarLast4') || null, title: s(fd, 'title') || null, note: s(fd, 'note') || null, slot: s(fd, 'slot') || null });
  return 'Document saved.';
});
export const deleteDocumentAction = async (_: ActionState, fd: FormData) => run(async () => { await R.deleteDocument(await requireStaff(), s(fd, 'docId')); return 'Document deleted.'; });

export const markAttendanceAction = async (_: ActionState, fd: FormData) => run(async () => {
  const marks: Record<string, R.AttInput> = {};
  for (const [k, v] of fd.entries()) {
    const m = /^st:(.+)$/.exec(k);
    if (m && typeof v === 'string' && v) marks[m[1]] = { status: v, checkIn: s(fd, `in:${m[1]}`) || null, checkOut: s(fd, `out:${m[1]}`) || null, remarks: s(fd, `rm:${m[1]}`) || null };
  }
  if (!Object.keys(marks).length) throw new R.RecordsError('Mark at least one student.');
  const r = await R.markAttendance(await requireStaff(), s(fd, 'date'), marks);
  return `Attendance saved for ${r.saved} student${r.saved === 1 ? '' : 's'}${r.alerted ? `; ${r.alerted} absence alert${r.alerted === 1 ? '' : 's'} sent to parents` : ''}.`;
}, '/crm/students/attendance');

export const saveMarksAction = async (_: ActionState, fd: FormData) => run(async () => {
  const ids = fd.getAll('sid').map(String);
  const entries = ids.map((id) => {
    const marks: Partial<Record<Subject, number | null>> = {};
    for (const sub of ['Maths', 'Physics', 'Chemistry', 'Botany', 'Zoology'] as Subject[]) { const v = s(fd, `m:${id}:${sub}`); marks[sub] = v === '' ? null : num(v); }
    return { studentId: id, marks, absent: s(fd, `ab:${id}`) === '1', remarks: s(fd, `rm:${id}`) || null };
  });
  const n = await R.saveMarks(await requireStaff(), s(fd, 'examId'), entries);
  return `Marks saved for ${n} student${n === 1 ? '' : 's'}. Totals, percentages and ranks are recalculated.`;
}, '/crm/students/marks');
export const saveExamAction = async (_: ActionState, fd: FormData) => run(async () => {
  await R.saveExam(await requireStaff(), { examId: s(fd, 'examId'), name: s(fd, 'name'), kind: s(fd, 'kind') === 'IPE' ? 'IPE' : 'Competitive', date: s(fd, 'date'), maxPerSubject: num(s(fd, 'max')) ?? 100 });
  return 'Exam saved.';
}, '/crm/students/marks');

export const bulkClassAction = async (_: ActionState, fd: FormData) => run(async () => {
  const ids = fd.getAll('ids').map(String).filter(Boolean);
  if (!ids.length) throw new R.RecordsError('Tick at least one student.');
  const n = await R.bulkClassUpdate(await requireStaff(), ids, { section: s(fd, 'section') || undefined, classTeacher: s(fd, 'classTeacher') || undefined, promote: s(fd, 'promote') === '1', academicYear: s(fd, 'academicYear') || undefined });
  return `${n} student${n === 1 ? '' : 's'} updated.`;
});

export const setPasswordAction = async (_: ActionState, fd: FormData) => run(async () => {
  const u = await requireStaff();
  if (!R.canDelete(u)) throw new R.RecordsError('Only the admin office sets student passwords.');
  const st = await R.getStudentRec(s(fd, 'studentId'));
  if (!st) throw new R.RecordsError('Student not found.');
  const must = s(fd, 'mustChange') === '1';
  const pw = await officeSetStudentPassword(st.id, s(fd, 'password') || null, u.fullName, must);
  return must ? `Temporary password for ${st.collegeId}: ${pw}  (shown once; the student must change it at first login).` : `Password for ${st.collegeId}: ${pw}  (shown once; the student keeps it).`;
});

export const decideCorrectionAction = async (_: ActionState, fd: FormData) => run(async () => {
  const u = await requireStaff();
  if (!R.canDelete(u)) throw new R.RecordsError('Only the admin office answers correction requests.');
  const r = await srCorrections.get(getRecordStore(), s(fd, 'id'));
  if (!r) throw new R.RecordsError('Request not found.');
  await srCorrections.put(getRecordStore(), { ...r.data, status: s(fd, 'status') === 'done' ? 'done' : 'rejected', decidedBy: u.fullName, decidedAt: new Date().toISOString(), reply: s(fd, 'reply') || null }, r.id);
  return 'Request closed. The student sees the reply.';
});

export const saveViewAction = async (_: ActionState, fd: FormData) => run(async () => {
  const u = await requireStaff();
  await srViews.put(getRecordStore(), { staffId: u.id, name: s(fd, 'name') || 'My view', query: s(fd, 'query').slice(0, 1000) });
  return 'View saved.';
});

export interface ImportState extends ActionState { plan?: Omit<ImportPlan, 'students' | 'payments' | 'documents' | 'attendance' | 'results'> & { students: { collegeId: string; name: string; action: string; problems: string[] }[] }; result?: Record<string, number> }
export async function importAction(_: ImportState, fd: FormData): Promise<ImportState> {
  try {
    const u = await requireStaff();
    if (!R.canImport(u)) return { error: 'Only the admin office imports students.' };
    const file = fd.get('file');
    if (!(file instanceof File) || !file.size) return { error: 'Choose the Excel file (.xlsx).' };
    if (file.size > 5 * 1024 * 1024) return { error: 'The file is larger than 5 MB.' };
    const sample = /Bhargava_50_Students_Complete/i.test(file.name);
    // the sample workbook imports as normal records marked sample data (its phone numbers are never messaged)
    const isTest = s(fd, 'isTest') === '1';
    const plan = await planImport(file.name, Buffer.from(await file.arrayBuffer()), { isTest });
    const slim = { ...plan, students: plan.students.map((x) => ({ collegeId: x.collegeId, name: x.name, action: x.action, problems: x.problems })), payments: undefined, documents: undefined, attendance: undefined, results: undefined } as unknown as ImportState['plan'];
    if (s(fd, 'mode') !== 'commit') return { ok: true, message: `Preview ready${sample ? ' (sample workbook: its phone numbers will never be messaged)' : ''}. Nothing has been saved yet.`, plan: slim };
    const result = await commitImport(u, plan);
    await R.logAccess(u, null, `import:${file.name}`);
    revalidatePath('/crm/students');
    return { ok: true, message: `Imported: ${result.created} created, ${result.updated} updated, ${result.skipped} skipped${isTest ? ' (flagged Test)' : ''}.`, plan: slim, result };
  } catch (e) {
    if (e instanceof R.RecordsError) return { error: e.message };
    console.error('[records] import failed', e);
    return { error: `Import failed: ${(e as Error).message?.slice(0, 200) ?? 'unknown error'}` };
  }
}

// ---------------------------------------------------------------- approval (admin office / admission office)
export const approveAction = async (_: ActionState, fd: FormData) => run(async () => {
  const u = await requireStaff();
  const status = s(fd, 'status') === 'rejected' ? 'rejected' : s(fd, 'status') === 'pending' ? 'pending' : 'approved';
  const ids = await approvalIds(fd);
  const n = await R.setApproval(u, ids, status, s(fd, 'note') || null);
  return `${n} student record${n === 1 ? '' : 's'} ${status === 'approved' ? 'approved' : status === 'rejected' ? 'rejected' : 'sent back for approval'}.`;
});

// ---------------------------------------------------------------- concessions, biometric attendance
export const requestConcessionAction = async (_: ActionState, fd: FormData) => run(async () => {
  const { requestConcession } = await import('@/lib/studentRecords/extras');
  await requestConcession(await requireStaff(), s(fd, 'studentId'), num(s(fd, 'amount')) ?? 0, s(fd, 'reason'));
  return 'Concession request sent to the Principal / Management for approval.';
});
export const decideConcessionAction = async (_: ActionState, fd: FormData) => run(async () => {
  const { decideConcession } = await import('@/lib/studentRecords/extras');
  const yes = s(fd, 'approve') === '1';
  await decideConcession(await requireStaff(), s(fd, 'id'), yes, s(fd, 'note') || null);
  return yes ? 'Concession approved; the fee structure and fee summary are updated.' : 'Concession rejected.';
});
export const biometricAction = async (_: ActionState, fd: FormData) => run(async () => {
  const { importBiometric } = await import('@/lib/studentRecords/extras');
  const f = fd.get('file');
  if (!(f instanceof File) || !f.size) throw new R.RecordsError('Choose the CSV file from the biometric machine.');
  if (f.size > 3 * 1024 * 1024) throw new R.RecordsError('The file is larger than 3 MB.');
  const r = await importBiometric(await requireStaff(), await f.text(), { lateAfter: s(fd, 'late') || '08:45', halfDayBefore: s(fd, 'half') || '13:00' });
  return `Biometric import: ${r.saved} marks over ${r.days} day${r.days === 1 ? '' : 's'}${r.alerted ? `, ${r.alerted} absence alerts` : ''}${r.errors.length ? `. Skipped ${r.errors.length}: ${r.errors.slice(0, 3).join('; ')}` : ''}.`;
}, '/crm/students/attendance');
/** One row (studentId) wins over the ticked boxes; all=1 means every pending record. */
async function approvalIds(fd: FormData) {
  if (s(fd, 'all') === '1') return R.pendingApprovalIds();
  if (s(fd, 'studentId')) return [s(fd, 'studentId')];
  return fd.getAll('ids').map(String).filter(Boolean);
}
/**
 * Button form actions inside the Students table form. React does not pass the clicked button's name/value to a
 * server action used as formAction, so each button binds what it means: one student, ticked rows, or all pending.
 */
export async function approveFormAction(opts: { studentId?: string; status: 'approved' | 'rejected'; all?: boolean }, fd: FormData) {
  const u = await requireStaff();
  let msg: string;
  try {
    const ids = opts.all ? await R.pendingApprovalIds() : opts.studentId ? [opts.studentId] : fd.getAll('ids').map(String).filter(Boolean);
    const n = await R.setApproval(u, ids, opts.status, s(fd, 'note') || (opts.status === 'rejected' ? null : null));
    msg = `${n} record${n === 1 ? '' : 's'} ${opts.status}`;
  } catch (e) {
    msg = e instanceof R.RecordsError ? e.message : 'Could not save. Try again.';
  }
  const back = s(fd, 'back').startsWith('/crm/students') ? s(fd, 'back') : '/crm/students';
  redirect(`${back}${back.includes('?') ? '&' : '?'}msg=${encodeURIComponent(msg)}`);
}
export const purgeAllTestAction = async (_: ActionState, fd: FormData) => run(async () => {
  const r = await R.purgeAllTestData(await requireStaff(), s(fd, 'confirm'));
  return `Deleted ${r.students} test student${r.students === 1 ? '' : 's'} and ${r.pendingSignups} test sign-up${r.pendingSignups === 1 ? '' : 's'} permanently.`;
}, '/crm/students/bin');
export const facultyAccessAction = async (_: ActionState, fd: FormData) => run(async () => {
  const on = s(fd, 'ownOnly') === '1';
  await R.setFacultyOwnSectionsOnly(await requireStaff(), on);
  return on ? 'Teachers now see only their own sections.' : 'Teachers can open any student by Register Number (read-only outside their sections).';
});