'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { requireStaff } from '@/lib/crm/auth';
import { SchoolError } from '@/lib/school/common';
import { batches } from '@/lib/records/collections';
import { getRecordStore } from '@/lib/records';
import { dppQuestion, fileRef, MATERIAL_TYPES } from '@/lib/teaching/collections';
import { istLocalToIso } from '@/lib/teaching/logic';
import * as K from '@/lib/teaching/marks';
import * as T from '@/lib/teaching/service';
import { pickQuestions } from '@/lib/practice/logic';
import type { Subject } from '@/lib/practice/bank';
import { notices } from '@/lib/records/collections';
import { todayIST } from '@/lib/dates';
import type { ActionState } from './actions';

const s = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === 'string' && v.trim() ? v.trim() : null;
};
const json = <T,>(fd: FormData, k: string, schema: z.ZodType<T, z.ZodTypeDef, unknown>, fallback: T): T => {
  const v = s(fd, k);
  if (!v) return fallback;
  try {
    return schema.parse(JSON.parse(v));
  } catch (e) {
    if (e instanceof z.ZodError) throw e;
    throw new SchoolError('The form was not sent correctly. Reload the page and try again.');
  }
};
const intentOf = (fd: FormData): T.Intent => (s(fd, 'intent') === 'publish' ? 'publish' : s(fd, 'intent') === 'schedule' ? 'schedule' : 'draft');
const when = (fd: FormData, k: string) => { const v = s(fd, k); return v ? istLocalToIso(v) : null; };

function failState(e: unknown): ActionState {
  if (e instanceof SchoolError) return { error: e.message };
  if (e instanceof z.ZodError) return { error: e.issues[0]?.message ?? 'Check the form.' };
  if (e instanceof Error && /permission|Use a date/i.test(e.message)) return { error: e.message };
  console.error('[teaching] action failed', e);
  return { error: 'Something went wrong. Please try again.' };
}
async function run(fn: () => Promise<string | void>, paths: string[]): Promise<ActionState> {
  try {
    const message = await fn();
    for (const p of paths) revalidatePath(p);
    return { ok: true, message: message || 'Saved.' };
  } catch (e) {
    return failState(e);
  }
}
const targetSchema = z.object({ batchIds: z.array(z.string()).max(40).default([]), studentIds: z.array(z.string()).max(300).default([]), stream: z.enum(['MPC', 'BiPC']).nullable().default(null) });
const said = (i: T.Intent) => (i === 'publish' ? 'Published. Students in the chosen sections see it now.' : i === 'schedule' ? 'Scheduled. Students see it at the time you chose.' : 'Saved as a draft. Students don’t see drafts.');

// ---------------------------------------------------------------- notes & study material

export async function saveMaterialAction(_: ActionState, fd: FormData): Promise<ActionState> {
  let id: string;
  const intent = intentOf(fd);
  try {
    const user = await requireStaff('materials.upload');
    const type = s(fd, 'type') ?? 'notes';
    if (!(MATERIAL_TYPES as readonly string[]).includes(type)) throw new SchoolError('Choose the type.');
    const links = (s(fd, 'links') ?? '').split(/\s+/).map((x) => x.trim()).filter(Boolean);
    const rec = await T.saveMaterial(user, {
      title: s(fd, 'title') ?? '', subject: s(fd, 'subject') ?? '', chapter: s(fd, 'chapter') ?? '', topic: s(fd, 'topic') ?? '', type: type as (typeof MATERIAL_TYPES)[number],
      files: json(fd, 'files', z.array(fileRef).max(10), []), links, description: s(fd, 'description'), target: json(fd, 'target', targetSchema, { batchIds: [], studentIds: [], stream: null }), publishAt: when(fd, 'publishAt'),
    }, intent, s(fd, 'id') ?? undefined);
    id = rec.id;
    revalidatePath('/crm/materials');
  } catch (e) {
    return failState(e);
  }
  redirect(`/crm/materials/${id}?saved=${intent}`);
}

export async function materialStateAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const action = s(fd, 'do');
  try {
    const user = await requireStaff('materials.upload');
    if (action !== 'unpublish' && action !== 'publish' && action !== 'delete') throw new SchoolError('Unknown action.');
    await T.setMaterialState(user, s(fd, 'id') ?? '', action);
    revalidatePath('/crm/materials');
  } catch (e) {
    return failState(e);
  }
  if (action === 'delete') redirect('/crm/materials?deleted=1');
  return { ok: true, message: action === 'unpublish' ? 'Unpublished. Students no longer see it.' : 'Published. Students in the chosen sections see it now.' };
}

export const hideItemAction = async (_: ActionState, fd: FormData) =>
  run(async () => {
    const kind = s(fd, 'kind') === 'dpp' ? 'dpp' : 'material';
    const hide = s(fd, 'hide') === '1';
    await T.setHidden(await requireStaff('materials.upload'), kind, s(fd, 'id') ?? '', hide);
    return hide ? 'Hidden from students.' : 'Visible to students again.';
  }, ['/crm/materials', '/crm/dpp']);

// ---------------------------------------------------------------- DPPs

const dppPayload = z.object({
  title: z.string(), subject: z.string(), chapter: z.string().default(''), topic: z.string().default(''), date: z.string(), dueAt: z.string(), publishAt: z.string().nullable().default(null),
  target: targetSchema, mode: z.enum(['paper', 'built']), paperFiles: z.array(fileRef).max(5).default([]), keyFiles: z.array(fileRef).max(5).default([]),
  questions: z.array(dppQuestion).max(100), timeLimitMin: z.number().int().min(1).max(300).nullable().default(null), solutionsWhen: z.enum(['after_due', 'immediately']),
});

export async function saveDppAction(_: ActionState, fd: FormData): Promise<ActionState> {
  let id: string;
  const intent = intentOf(fd);
  try {
    const user = await requireStaff('tests.manage');
    const p = json(fd, 'payload', dppPayload, null as never);
    if (!p) throw new SchoolError('The form was not sent correctly. Reload the page and try again.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(p.date)) throw new SchoolError('Choose the date.');
    if (!p.dueAt) throw new SchoolError('Choose the due date and time.');
    const rec = await T.saveDpp(user, { ...p, dueAt: istLocalToIso(p.dueAt), publishAt: p.publishAt ? istLocalToIso(p.publishAt) : null }, intent, s(fd, 'id') ?? undefined);
    id = rec.id;
    revalidatePath('/crm/dpp');
  } catch (e) {
    return failState(e);
  }
  redirect(`/crm/dpp/${id}?saved=${intent}`);
}

export async function dppStateAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const action = s(fd, 'do');
  try {
    const user = await requireStaff('tests.manage');
    if (action !== 'unpublish' && action !== 'publish' && action !== 'delete') throw new SchoolError('Unknown action.');
    await T.setDppState(user, s(fd, 'id') ?? '', action);
    revalidatePath('/crm/dpp');
  } catch (e) {
    return failState(e);
  }
  if (action === 'delete') redirect('/crm/dpp?deleted=1');
  return { ok: true, message: action === 'unpublish' ? 'Unpublished. Students no longer see it.' : 'Published. Students in the chosen sections see it now.' };
}

export const markShortAction = async (_: ActionState, fd: FormData) =>
  run(async () => {
    const given: Record<string, number> = {};
    for (const [k, v] of fd.entries()) if (k.startsWith('q:') && typeof v === 'string' && v.trim()) given[k.slice(2)] = Number(v);
    await T.markShortAnswers(await requireStaff('tests.manage'), s(fd, 'dppId') ?? '', s(fd, 'studentId') ?? '', given);
    return 'Marks saved.';
  }, ['/crm/dpp']);

export const publishDppMarksAction = async (_: ActionState, fd: FormData) =>
  run(async () => {
    await T.publishDppMarks(await requireStaff('tests.manage'), s(fd, 'dppId') ?? '');
    return 'Marks published. Students see their scores now.';
  }, ['/crm/dpp']);

export const remindDppAction = async (_: ActionState, fd: FormData) =>
  run(async () => {
    const n = await T.remindDpp(await requireStaff('tests.manage'), s(fd, 'dppId') ?? '');
    return n ? `Reminder sent to ${n} student(s).` : 'Everyone who hasn’t submitted was already reminded today.';
  }, ['/crm/dpp']);

/** Questions from the question bank for the DPP builder (single-answer MCQs; the teacher can edit them). */
export async function bankQuestionsAction(subject: string, chapter: string, count: number) {
  await requireStaff('tests.manage');
  const picked = pickQuestions({ subject: subject as Subject, chapter: chapter || null, difficulty: null }, new Set(), String(Date.now()), Math.min(Math.max(1, count), 20));
  return picked.map((q) => ({ id: `b${Math.random().toString(36).slice(2, 9)}`, type: 'mcq_single' as const, text: q.stem, options: q.options, answer: [q.answer], value: null, tolerance: 0, marks: 4, negative: 1, solution: q.solution, rubric: '', chapter: q.chapter }));
}

// ---------------------------------------------------------------- marks, remarks, class teacher

export const saveMarksAction = async (_: ActionState, fd: FormData) =>
  run(async () => {
    const user = await requireStaff('tests.manage');
    const values: Record<string, string> = {}, remarks: Record<string, string> = {};
    for (const [k, v] of fd.entries()) {
      if (typeof v !== 'string') continue;
      if (k.startsWith('m:')) values[k.slice(2)] = v;
      if (k.startsWith('r:')) remarks[k.slice(2)] = v;
    }
    const testId = s(fd, 'testId') ?? '', subject = s(fd, 'subject') ?? '';
    const n = await K.saveMarksGrid(user, testId, subject, values, remarks);
    if (s(fd, 'intent') === 'publish') {
      await K.publishSubjectResults(user, testId, subject);
      return `Results published (${n} students). Students and parents see them now.`;
    }
    return `Draft saved (${n} students). Students don’t see marks until you publish.`;
  }, ['/crm/academics/my-classes/marks']);

export const overallRemarksAction = async (_: ActionState, fd: FormData) =>
  run(async () => {
    const remarks: Record<string, string> = {};
    for (const [k, v] of fd.entries()) if (k.startsWith('r:') && typeof v === 'string') remarks[k.slice(2)] = v;
    await K.saveOverallRemarks(await requireStaff('attendance.mark'), s(fd, 'testId') ?? '', remarks);
    return 'Report-card remarks saved.';
  }, ['/crm/class-teacher']);

/** Class teacher: a notice to their own section's students (and parents). */
export const sectionNoticeAction = async (_: ActionState, fd: FormData) =>
  run(async () => {
    const user = await requireStaff('attendance.mark');
    const b = await batches.get(getRecordStore(), s(fd, 'batchId') ?? '');
    if (!b || b.data.classTeacherId !== user.id) throw new SchoolError('Only the class teacher of this section can post its notice.');
    await notices.put(getRecordStore(), { title: s(fd, 'title') ?? '', body: s(fd, 'body') ?? '', audience: `batch:${b.id}`, date: todayIST(), publishedBy: user.id, attachmentUrl: null });
    const { notify } = await import('@/lib/teaching/notify');
    await notify('student', b.data.studentIds, { kind: 'reminder', title: `Notice from your class teacher: ${s(fd, 'title') ?? ''}`, href: '/app/notices', ref: `notice:${b.id}:${Date.now()}` });
    return `Notice posted to ${b.data.name}.`;
  }, ['/crm/class-teacher', '/crm/notices']);
