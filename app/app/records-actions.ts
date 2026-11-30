'use server';
import { redirect } from 'next/navigation';
import { requireEnrolled, requireStudent } from '@/lib/app/portal';
import { StudentAccountError, studentChangePassword } from '@/lib/app/studentAccount';
import { getAppStore } from '@/lib/app/service';
import { getRecordStore } from '@/lib/records';
import { srCorrections } from '@/lib/studentRecords/collections';

export interface PwState { error?: string; ok?: boolean; message?: string }
const s = (fd: FormData, k: string) => { const v = fd.get(k); return typeof v === 'string' ? v.trim() : ''; };

export async function changePasswordAction(_: PwState, fd: FormData): Promise<PwState> {
  const { p } = await requireStudent();
  const st = await getAppStore().getStudent(p.studentId);
  if (!st?.collegeId) return { error: 'Account not found.' };
  try {
    await studentChangePassword(st.collegeId, String(fd.get('password') ?? ''), String(fd.get('confirm') ?? ''));
  } catch (e) {
    return { error: e instanceof StudentAccountError ? e.message : 'Something went wrong. Please try again.' };
  }
  redirect('/app?password=changed');
}

/** Student (or parent): "this detail is wrong" → admin office queue (CRM → Students → Data checks). */
export async function correctionRequestAction(_: PwState, fd: FormData): Promise<PwState> {
  const { u, p } = await requireEnrolled();
  const message = s(fd, 'message');
  if (message.length < 5) return { error: 'Say what is wrong and what it should be.' };
  await srCorrections.put(getRecordStore(), { studentId: p.studentId, field: s(fd, 'field').slice(0, 120) || 'Profile', message: message.slice(0, 1000), status: 'open', by: p.kind === 'student' ? 'Student' : `Parent ${u.phone.slice(-4)}`, at: new Date().toISOString(), decidedBy: null, decidedAt: null, reply: null });
  return { ok: true, message: 'Sent to the admin office. You will see their reply here.' };
}
