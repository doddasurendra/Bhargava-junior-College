'use server';
import { revalidatePath } from 'next/cache';
import { requireEnrolled, requireStudent } from '@/lib/app/portal';
import { SchoolError } from '@/lib/school/common';
import type { DppAnswer } from '@/lib/teaching/collections';
import { markRead } from '@/lib/teaching/notify';
import { startDpp, submitDpp } from '@/lib/teaching/service';

const msg = (e: unknown) => (e instanceof SchoolError ? e.message : (console.error('[app/teaching]', e), 'Something went wrong. Please try again.'));

export async function startDppAction(id: string): Promise<{ startedAt?: string; error?: string }> {
  try {
    const { p } = await requireStudent();
    const startedAt = await startDpp(p.studentId, id);
    revalidatePath(`/app/dpp/${id}`);
    return { startedAt };
  } catch (e) {
    return { error: msg(e) };
  }
}

export async function submitDppAction(id: string, answers: Record<string, DppAnswer>): Promise<{ ok?: true; error?: string }> {
  try {
    const { p } = await requireStudent();
    await submitDpp(p.studentId, id, answers);
    revalidatePath(`/app/dpp/${id}`);
    revalidatePath('/app/dpp');
    return { ok: true };
  } catch (e) {
    return { error: msg(e) };
  }
}

export async function markAllReadAction() {
  const { p } = await requireEnrolled();
  await markRead(p.kind, p.studentId, 'all');
  revalidatePath('/app', 'layout');
}
