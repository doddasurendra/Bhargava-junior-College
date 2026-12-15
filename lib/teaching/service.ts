import 'server-only';
import { randomUUID } from 'node:crypto';
import { can } from '../crm/permissions';
import type { Staff } from '../crm/types';
import { todayIST } from '../dates';
import { batches, timetable } from '../records/collections';
import type { Rec } from '../records/types';
import { allBatches, batchOf, SchoolError, store, studentsById } from '../school/common';
import { dpps, dppSubmissions, studyItems, studyItemViews, teachingAudit, type DppAnswer, type DppQuestion, type FileRef, type MaterialType, type Target } from './collections';
import { isLive, isScheduled, istLabel, mostMissed, scoreDpp, solutionsOpen, streamOf, visibleScore, visibleTo } from './logic';
import { notify, refreshApps, withdraw } from './notify';
import { removeFiles } from './files';

const st = () => store();
const nowIso = () => new Date().toISOString();
const fail = (m: string): never => { throw new SchoolError(m); };

// ---------------------------------------------------------------- who may publish what to whom

/** Principal, academic coordinator and super admin see and manage everything; teachers only their own subjects and sections. */
export const isHead = (u: Staff) => u.roles.some((r) => r === 'super_admin' || r === 'principal' || r === 'academic_coordinator' || r === 'developer');

/** batchId → subjects this teacher takes there (timetable). Heads: every active section, every subject. */
export async function teachingScope(user: Staff): Promise<Map<string, Set<string>>> {
  const all = (await allBatches()).filter((b) => b.data.active !== false);
  const out = new Map<string, Set<string>>();
  if (isHead(user)) {
    const subjects = new Set((await timetable.list(st())).map((p) => p.data.subject));
    for (const b of all) out.set(b.id, new Set(subjects));
    return out;
  }
  const live = new Set(all.map((b) => b.id));
  for (const p of await timetable.list(st(), { k2: user.id })) {
    if (p.data.facultyId !== user.id || !live.has(p.data.batchId)) continue;
    (out.get(p.data.batchId) ?? out.set(p.data.batchId, new Set()).get(p.data.batchId)!).add(p.data.subject);
  }
  return out;
}

/** Sections + subjects for the publish forms. */
export async function publishOptions(user: Staff) {
  const scope = await teachingScope(user);
  const bs = (await allBatches()).filter((b) => scope.has(b.id)).sort((a, b) => a.data.name.localeCompare(b.data.name));
  const byId = await studentsById();
  return {
    head: isHead(user),
    subjects: [...new Set([...scope.values()].flatMap((s) => [...s]))].sort(),
    sections: bs.map((b) => ({ id: b.id, name: b.data.name, stream: streamOf(b.data.program), subjects: [...scope.get(b.id)!].sort(), students: b.data.studentIds.map((s) => ({ id: s, name: byId.get(s)?.fullName ?? 'Student', collegeId: byId.get(s)?.collegeId ?? '' })) })),
  };
}

/**
 * Checks and normalises the audience. A stream means this teacher's own sections in that stream for this subject
 * (heads: every section in it). Individual students must be in a section the teacher takes this subject in.
 * Publishing to another teacher's section or subject is refused.
 */
export async function resolveTarget(user: Staff, subject: string, t: { batchIds?: string[]; studentIds?: string[]; stream?: 'MPC' | 'BiPC' | null }): Promise<Target> {
  const scope = await teachingScope(user);
  const okBatch = (id: string) => scope.get(id)?.has(subject) || (isHead(user) && scope.has(id));
  const all = (await allBatches()).filter((b) => b.data.active !== false);
  let batchIds = [...new Set(t.batchIds ?? [])];
  for (const id of batchIds) if (!okBatch(id)) fail(`You don’t teach ${subject} in ${all.find((b) => b.id === id)?.data.name ?? 'that section'}, so you can’t publish to it.`);
  if (t.stream) {
    const inStream = all.filter((b) => streamOf(b.data.program) === t.stream && okBatch(b.id)).map((b) => b.id);
    if (!inStream.length) fail(`You don’t teach ${subject} in any ${t.stream} section.`);
    batchIds = [...new Set([...batchIds, ...inStream])];
  }
  const studentIds = [...new Set(t.studentIds ?? [])];
  for (const sid of studentIds) {
    const b = all.find((x) => x.data.studentIds.includes(sid));
    if (!b || !okBatch(b.id)) fail('One of the students chosen is not in a section where you teach this subject.');
  }
  if (!batchIds.length && !studentIds.length) fail('Choose who gets it: a section, a stream or students.');
  return { batchIds, studentIds, stream: t.stream ?? null };
}

/** Every student an item is for. */
export async function targetStudents(t: Target): Promise<string[]> {
  const out = new Set(t.studentIds);
  for (const id of t.batchIds) for (const s of (await batches.get(st(), id))?.data.studentIds ?? []) out.add(s);
  return [...out];
}
async function targetLabel(t: Target) {
  const names = (await allBatches()).filter((b) => t.batchIds.includes(b.id)).map((b) => b.data.name);
  return [t.stream ? `${t.stream} (${names.join(', ')})` : names.join(', '), t.studentIds.length ? `${t.studentIds.length} student(s)` : ''].filter(Boolean).join(' + ');
}

type AuditAction = (typeof teachingAudit)['schema']['_output']['action'];
async function audit(user: Staff, action: AuditAction, kind: 'material' | 'dpp' | 'test' | 'attendance' | 'note' | 'remark', itemId: string, title: string, to: string) {
  try {
    await teachingAudit.put(st(), { actorId: user.id, role: user.roles[0] ?? 'staff', action, kind, itemId, title: title.slice(0, 240), to: to.slice(0, 500), at: nowIso() });
  } catch (e) {
    console.error('[teaching] audit failed', (e as Error).message);
  }
}
export { audit as teachingAuditLog };

export async function auditTrail(user: Staff, itemId?: string, limit = 200) {
  if (!isHead(user) && !itemId) fail('Only the principal and academic coordinator see the full log.');
  const rows = await teachingAudit.list(st(), itemId ? { k1: itemId } : undefined);
  const mine = isHead(user) ? rows : rows.filter((r) => r.data.actorId === user.id);
  return mine.sort((a, b) => b.data.at.localeCompare(a.data.at)).slice(0, limit).map((r) => r.data);
}

const needPublish = (user: Staff) => { if (!can(user, 'materials.upload')) fail('You do not have permission to do this.'); };
const ownerOrHead = (user: Staff, createdBy: string) => { if (createdBy !== user.id && !isHead(user)) fail('Only the teacher who made this (or the academic coordinator / principal) can change it.'); };
/** files a teacher attaches must be ones they uploaded (key prefix) or already on the item */
function checkFiles(user: Staff, files: FileRef[], keep: FileRef[] = []) {
  const known = new Set(keep.map((f) => f.key));
  for (const f of files) if (!known.has(f.key) && !f.key.startsWith(`${user.id}/`)) fail('A file in this form was not uploaded by you.');
  return files;
}

export type Intent = 'draft' | 'publish' | 'schedule';
function statusFor(intent: Intent, publishAt: string | null): { status: 'draft' | 'published'; publishAt: string | null } {
  if (intent === 'draft') return { status: 'draft', publishAt };
  if (intent === 'schedule') {
    if (!publishAt) fail('Choose the date and time to publish.');
    if (new Date(publishAt!).getTime() <= Date.now()) fail('The scheduled time has already passed. Use Publish now.');
    return { status: 'published', publishAt };
  }
  return { status: 'published', publishAt: null };
}

// ---------------------------------------------------------------- notes & study material

export interface MaterialInput { title: string; subject: string; chapter: string; topic: string; type: MaterialType; files: FileRef[]; links: string[]; description: string | null; target: { batchIds?: string[]; studentIds?: string[]; stream?: 'MPC' | 'BiPC' | null }; publishAt: string | null }

export async function saveMaterial(user: Staff, input: MaterialInput, intent: Intent, id?: string) {
  needPublish(user);
  const prev = id ? await studyItems.get(st(), id) : null;
  if (id && !prev) fail('Material not found.');
  if (prev) ownerOrHead(user, prev.data.createdBy);
  const target = await resolveTarget(user, input.subject, input.target);
  const files = checkFiles(user, input.files, prev?.data.files);
  if (!files.length && !input.links.length && !input.description) fail('Add a file, a link or a description.');
  const s = statusFor(intent, input.publishAt);
  const rec = await studyItems.put(st(), {
    title: input.title, subject: input.subject, chapter: input.chapter, topic: input.topic, type: input.type, files, links: input.links, description: input.description,
    target, status: s.status, publishAt: s.publishAt, releasedAt: s.status === 'published' && prev?.data.status === 'published' ? prev.data.releasedAt : null,
    hidden: prev?.data.hidden ?? false, hiddenBy: prev?.data.hiddenBy ?? null, createdBy: prev?.data.createdBy ?? user.id, updatedAt: nowIso(),
  }, id);
  // a replaced file is removed from storage
  if (prev) await removeFiles(prev.data.files.filter((f) => !files.some((x) => x.key === f.key)).map((f) => f.key));
  const to = await targetLabel(target);
  await audit(user, !prev ? (s.status === 'draft' ? 'create' : intent === 'schedule' ? 'schedule' : 'publish') : s.status === 'draft' ? 'edit' : intent === 'schedule' ? 'schedule' : prev.data.status === 'published' ? 'edit' : 'publish', 'material', rec.id, rec.data.title, to);
  // removed from someone's audience → their notification goes, their app refreshes
  if (prev) {
    const before = await targetStudents(prev.data.target), after = new Set(await targetStudents(target));
    const gone = before.filter((s) => !after.has(s) || rec.data.status !== 'published');
    if (gone.length) { await withdraw(`material:${rec.id}`, gone); await refreshApps(gone); }
  }
  if (isLive(rec.data)) await releaseMaterial(rec);
  else if (prev && isLive(prev.data)) await refreshApps(await targetStudents(prev.data.target));
  return rec;
}

async function releaseMaterial(rec: Rec<(typeof studyItems)['schema']['_output']>) {
  const students = await targetStudents(rec.data.target);
  if (!rec.data.releasedAt) await studyItems.put(st(), { ...rec.data, releasedAt: nowIso() }, rec.id);
  await notify('student', students, { kind: 'material', title: `New ${rec.data.type === 'assignment' ? 'assignment' : 'notes'}: ${rec.data.title}`, body: `${rec.data.subject}${rec.data.chapter ? ` · ${rec.data.chapter}` : ''}`, href: `/app/study/${rec.id}`, ref: `material:${rec.id}` });
  await refreshApps(students);
}

export async function setMaterialState(user: Staff, id: string, action: 'unpublish' | 'publish' | 'delete') {
  needPublish(user);
  const rec = await studyItems.get(st(), id);
  if (!rec) fail('Material not found.');
  ownerOrHead(user, rec!.data.createdBy);
  const students = await targetStudents(rec!.data.target);
  const to = await targetLabel(rec!.data.target);
  if (action === 'delete') {
    await studyItems.remove(st(), id);
    for (const v of await studyItemViews.list(st(), { k1: id })) await studyItemViews.remove(st(), v.id);
    await removeFiles(rec!.data.files.map((f) => f.key));
    await withdraw(`material:${id}`, students);
    await refreshApps(students);
    await audit(user, 'delete', 'material', id, rec!.data.title, to);
    return null;
  }
  if (action === 'unpublish') {
    const r = await studyItems.put(st(), { ...rec!.data, status: 'unpublished', releasedAt: null, updatedAt: nowIso() }, id);
    await withdraw(`material:${id}`, students);
    await refreshApps(students);
    await audit(user, 'unpublish', 'material', id, rec!.data.title, to);
    return r;
  }
  const r = await studyItems.put(st(), { ...rec!.data, status: 'published', publishAt: null, updatedAt: nowIso() }, id);
  await audit(user, 'publish', 'material', id, rec!.data.title, to);
  if (isLive(r.data)) await releaseMaterial(r);
  return r;
}

/** The teacher's own items (heads: everyone's), newest first, with "seen by x of y". */
export async function teacherMaterials(user: Staff) {
  needPublish(user);
  const rows = isHead(user) ? await studyItems.list(st()) : await studyItems.list(st(), { k1: user.id });
  const names = new Map((await allBatches()).map((b) => [b.id, b.data.name]));
  const out = [];
  for (const r of rows.sort((a, b) => b.data.updatedAt.localeCompare(a.data.updatedAt))) {
    const students = await targetStudents(r.data.target);
    const seen = (await studyItemViews.list(st(), { k1: r.id })).filter((v) => students.includes(v.data.studentId)).length;
    out.push({ id: r.id, ...r.data, sections: r.data.target.batchIds.map((b) => names.get(b) ?? 'Section'), audience: students.length, seen, live: isLive(r.data), scheduled: isScheduled(r.data), mine: r.data.createdBy === user.id });
  }
  return out;
}
export async function getMaterialForStaff(user: Staff, id: string) {
  needPublish(user);
  const r = await studyItems.get(st(), id);
  if (!r) return null;
  if (r.data.createdBy !== user.id && !isHead(user)) return null;
  return r;
}

// ---------------------------------------------------------------- the student side (always through visibleTo)

async function studentCtx(studentId: string) {
  const b = await batchOf(studentId);
  return { studentId, batchId: b?.id ?? null };
}
export async function studentMaterials(studentId: string, now = new Date()) {
  const ctx = await studentCtx(studentId);
  const seen = new Set((await studyItemViews.list(st(), { k2: studentId })).map((v) => v.data.itemId));
  return (await studyItems.list(st(), { k2: 'published' }))
    .filter((r) => visibleTo(r.data, ctx, now))
    .map((r) => ({ id: r.id, title: r.data.title, subject: r.data.subject, chapter: r.data.chapter, topic: r.data.topic, type: r.data.type, description: r.data.description, files: r.data.files.map((f) => ({ name: f.name, mime: f.mime, size: f.size, key: f.key })), links: r.data.links, at: r.data.publishAt ?? r.data.releasedAt ?? r.data.updatedAt, seen: seen.has(r.id) }))
    .sort((a, b) => b.at.localeCompare(a.at));
}
export async function studentMaterial(studentId: string, id: string, now = new Date()) {
  const r = await studyItems.get(st(), id);
  if (!r || !visibleTo(r.data, await studentCtx(studentId), now)) return null;
  return r;
}
export async function markSeen(studentId: string, itemId: string) {
  const vid = `${itemId}:${studentId}`;
  if (!(await studyItemViews.get(st(), vid))) await studyItemViews.put(st(), { itemId, studentId, at: nowIso() }, vid);
}

// ---------------------------------------------------------------- Daily Practice Papers

export interface DppInput { title: string; subject: string; chapter: string; topic: string; date: string; dueAt: string; target: { batchIds?: string[]; studentIds?: string[]; stream?: 'MPC' | 'BiPC' | null }; mode: 'paper' | 'built'; paperFiles: FileRef[]; keyFiles: FileRef[]; questions: DppQuestion[]; timeLimitMin: number | null; solutionsWhen: 'after_due' | 'immediately'; publishAt: string | null }

export function checkQuestions(qs: DppQuestion[]) {
  qs.forEach((q, i) => {
    const n = `Question ${i + 1}`;
    if (q.type === 'mcq_single' || q.type === 'mcq_multi') {
      const opts = q.options.filter((o) => o.trim()).length;
      if (opts < 2 && q.options.length < 2) fail(`${n}: give at least two options.`);
      if (!q.answer.length) fail(`${n}: mark the correct option.`);
      if (q.type === 'mcq_single' && q.answer.length !== 1) fail(`${n}: a single-answer MCQ has exactly one correct option.`);
      if (q.answer.some((a) => a >= q.options.length)) fail(`${n}: the correct option is not one of the options.`);
    }
    if (q.type === 'numerical' && (q.value === null || !Number.isFinite(q.value))) fail(`${n}: enter the numerical answer.`);
    if (q.marks <= 0) fail(`${n}: marks must be more than 0.`);
  });
}

export async function saveDpp(user: Staff, input: DppInput, intent: Intent, id?: string) {
  if (!can(user, 'tests.manage') && !can(user, 'materials.upload')) fail('You do not have permission to do this.');
  const prev = id ? await dpps.get(st(), id) : null;
  if (id && !prev) fail('DPP not found.');
  if (prev) ownerOrHead(user, prev.data.createdBy);
  const subs = prev ? await dppSubmissions.list(st(), { k1: prev.id }) : [];
  const target = await resolveTarget(user, input.subject, input.target);
  if (input.mode === 'paper' && !input.paperFiles.length && !prev?.data.paperFiles.length) fail('Upload the question paper (PDF or image).');
  if (intent !== 'draft') {
    if (!input.questions.length) fail(input.mode === 'paper' ? 'Add the answer key: one row per question in the paper.' : 'Add at least one question.');
    checkQuestions(input.questions);
  }
  if (new Date(input.dueAt).getTime() <= Date.now() && intent !== 'draft') fail('The due time has already passed.');
  const s = statusFor(intent, input.publishAt);
  if (s.publishAt && new Date(s.publishAt).getTime() >= new Date(input.dueAt).getTime()) fail('Publish it before it is due.');
  const files = checkFiles(user, input.paperFiles, prev?.data.paperFiles), keys = checkFiles(user, input.keyFiles, prev?.data.keyFiles);
  const rec = await dpps.put(st(), {
    title: input.title, subject: input.subject, chapter: input.chapter, topic: input.topic, date: input.date, dueAt: input.dueAt, target, mode: input.mode,
    paperFiles: files, keyFiles: keys, questions: input.questions, timeLimitMin: input.timeLimitMin, solutionsWhen: input.solutionsWhen,
    status: s.status, publishAt: s.publishAt, releasedAt: s.status === 'published' && prev?.data.status === 'published' ? prev.data.releasedAt : null,
    hidden: prev?.data.hidden ?? false, hiddenBy: prev?.data.hiddenBy ?? null, marksPublished: prev?.data.marksPublished ?? false, createdBy: prev?.data.createdBy ?? user.id, updatedAt: nowIso(),
  }, id);
  if (prev) {
    await removeFiles([...prev.data.paperFiles, ...prev.data.keyFiles].filter((f) => ![...files, ...keys].some((x) => x.key === f.key)).map((f) => f.key));
    // a corrected answer key re-marks every submission (teacher marks for short answers are kept)
    for (const sub of subs) if (sub.data.submittedAt) {
      const r = scoreDpp(rec.data.questions, sub.data.answers, Object.fromEntries(Object.entries(sub.data.scores).filter(([q]) => rec.data.questions.find((x) => x.id === q)?.type === 'short')));
      await dppSubmissions.put(st(), { ...sub.data, scores: r.scores, score: r.score, max: r.max }, sub.id);
    }
  }
  const to = await targetLabel(target);
  await audit(user, !prev ? (s.status === 'draft' ? 'create' : intent === 'schedule' ? 'schedule' : 'publish') : s.status === 'draft' ? 'edit' : intent === 'schedule' ? 'schedule' : prev.data.status === 'published' ? 'edit' : 'publish', 'dpp', rec.id, rec.data.title, to);
  if (prev) {
    const after = new Set(await targetStudents(target));
    const gone = (await targetStudents(prev.data.target)).filter((x) => !after.has(x) || rec.data.status !== 'published');
    if (gone.length) { await withdraw(`dpp:${rec.id}`, gone); await refreshApps(gone); }
  }
  if (isLive(rec.data)) await releaseDpp(rec);
  return rec;
}

async function releaseDpp(rec: Rec<(typeof dpps)['schema']['_output']>) {
  const students = await targetStudents(rec.data.target);
  if (!rec.data.releasedAt) await dpps.put(st(), { ...rec.data, releasedAt: nowIso() }, rec.id);
  await notify('student', students, { kind: 'dpp', title: `New DPP: ${rec.data.title}, due ${istLabel(rec.data.dueAt)}`, body: rec.data.subject, href: `/app/dpp/${rec.id}`, ref: `dpp:${rec.id}` });
  await refreshApps(students);
}

export async function setDppState(user: Staff, id: string, action: 'unpublish' | 'publish' | 'delete') {
  const rec = await dpps.get(st(), id);
  if (!rec) fail('DPP not found.');
  ownerOrHead(user, rec!.data.createdBy);
  const students = await targetStudents(rec!.data.target);
  const to = await targetLabel(rec!.data.target);
  if (action === 'delete') {
    if ((await dppSubmissions.list(st(), { k1: id })).some((s) => s.data.submittedAt)) fail('Students have already submitted this DPP, so it can’t be deleted. Unpublish it instead.');
    for (const s of await dppSubmissions.list(st(), { k1: id })) await dppSubmissions.remove(st(), s.id);
    await dpps.remove(st(), id);
    await removeFiles([...rec!.data.paperFiles, ...rec!.data.keyFiles].map((f) => f.key));
    await withdraw(`dpp:${id}`, students);
    await refreshApps(students);
    await audit(user, 'delete', 'dpp', id, rec!.data.title, to);
    return null;
  }
  if (action === 'unpublish') {
    const r = await dpps.put(st(), { ...rec!.data, status: 'unpublished', releasedAt: null, updatedAt: nowIso() }, id);
    await withdraw(`dpp:${id}`, students);
    await refreshApps(students);
    await audit(user, 'unpublish', 'dpp', id, rec!.data.title, to);
    return r;
  }
  if (!rec!.data.questions.length) fail('Add the questions or the answer key first.');
  if (new Date(rec!.data.dueAt).getTime() <= Date.now()) fail('The due time has passed. Edit the due date first.');
  const r = await dpps.put(st(), { ...rec!.data, status: 'published', publishAt: null, updatedAt: nowIso() }, id);
  await audit(user, 'publish', 'dpp', id, rec!.data.title, to);
  if (isLive(r.data)) await releaseDpp(r);
  return r;
}

export async function teacherDpps(user: Staff) {
  const rows = isHead(user) ? await dpps.list(st()) : await dpps.list(st(), { k1: user.id });
  const names = new Map((await allBatches()).map((b) => [b.id, b.data.name]));
  const out = [];
  for (const r of rows.sort((a, b) => b.data.updatedAt.localeCompare(a.data.updatedAt))) {
    const students = await targetStudents(r.data.target);
    const subs = (await dppSubmissions.list(st(), { k1: r.id })).filter((s) => s.data.submittedAt && students.includes(s.data.studentId));
    out.push({ id: r.id, ...r.data, sections: r.data.target.batchIds.map((b) => names.get(b) ?? 'Section'), audience: students.length, submitted: subs.length, avg: subs.length ? Math.round((subs.reduce((s, x) => s + (x.data.max ? x.data.score / x.data.max : 0), 0) / subs.length) * 100) : null, live: isLive(r.data), scheduled: isScheduled(r.data), mine: r.data.createdBy === user.id });
  }
  return out;
}

export async function getDppForStaff(user: Staff, id: string) {
  const r = await dpps.get(st(), id);
  if (!r) return null;
  if (r.data.createdBy !== user.id && !isHead(user)) return null;
  return r;
}

/** Submitted / not submitted, scores, average, most-missed questions, short answers waiting to be marked. */
export async function dppReport(user: Staff, id: string) {
  const r = await getDppForStaff(user, id);
  if (!r) fail('DPP not found.');
  const students = await targetStudents(r!.data.target);
  const byId = await studentsById();
  const subs = new Map((await dppSubmissions.list(st(), { k1: id })).map((s) => [s.data.studentId, s]));
  const rows = students.map((sid) => {
    const s = subs.get(sid);
    return { studentId: sid, name: byId.get(sid)?.fullName ?? 'Student', collegeId: byId.get(sid)?.collegeId ?? '', submitted: !!s?.data.submittedAt, started: !!s, submittedAt: s?.data.submittedAt ?? null, late: s?.data.late ?? false, score: s?.data.score ?? null, max: s?.data.max ?? null, pending: s ? r!.data.questions.filter((q) => s.data.scores[q.id] === null).length : 0, answers: s?.data.answers ?? {}, scores: s?.data.scores ?? {} };
  }).sort((a, b) => Number(b.submitted) - Number(a.submitted) || a.name.localeCompare(b.name));
  const done = rows.filter((x) => x.submitted);
  return {
    dpp: r!,
    rows,
    submitted: done.length,
    notSubmitted: rows.length - done.length,
    average: done.length ? Math.round((done.reduce((s, x) => s + (x.max ? (x.score ?? 0) / x.max : 0), 0) / done.length) * 1000) / 10 : null,
    missed: mostMissed(r!.data.questions, done.map((x) => ({ scores: x.scores }))),
    toMark: done.filter((x) => x.pending > 0).length,
  };
}

/** Teacher marks short answers (0…marks per question, simple rubric shown alongside). */
export async function markShortAnswers(user: Staff, dppId: string, studentId: string, given: Record<string, number>) {
  const r = await getDppForStaff(user, dppId);
  if (!r) fail('DPP not found.');
  const sub = (await dppSubmissions.list(st(), { k1: dppId, k2: studentId }))[0];
  if (!sub?.data.submittedAt) fail('This student has not submitted.');
  const keep: Record<string, number | null> = {};
  for (const q of r!.data.questions) if (q.type === 'short') {
    const v = given[q.id];
    if (v === undefined || Number.isNaN(v)) { keep[q.id] = sub!.data.scores[q.id] ?? null; continue; }
    if (v < 0 || v > q.marks) fail(`Marks for a short answer must be between 0 and ${q.marks}.`);
    keep[q.id] = v;
  }
  const s = scoreDpp(r!.data.questions, sub!.data.answers, keep);
  await dppSubmissions.put(st(), { ...sub!.data, scores: s.scores, score: s.score, max: s.max, markedBy: user.id }, sub!.id);
  if (r!.data.marksPublished) await refreshApps([studentId]);
}

export async function publishDppMarks(user: Staff, dppId: string) {
  const r = await getDppForStaff(user, dppId);
  if (!r) fail('DPP not found.');
  const subs = (await dppSubmissions.list(st(), { k1: dppId })).filter((s) => s.data.submittedAt);
  const waiting = subs.filter((s) => r!.data.questions.some((q) => s.data.scores[q.id] === null)).length;
  if (waiting) fail(`${waiting} submission(s) still have short answers to mark.`);
  await dpps.put(st(), { ...r!.data, marksPublished: true, updatedAt: nowIso() }, r!.id);
  await notify('student', subs.map((s) => s.data.studentId), { kind: 'dpp_marks', title: `DPP marks published: ${r!.data.title}`, href: `/app/dpp/${r!.id}`, ref: `dppmarks:${r!.id}` });
  await audit(user, 'publish_marks', 'dpp', r!.id, r!.data.title, `${subs.length} student(s)`);
}

/** "Send reminder" to students who haven't submitted (once a day per DPP). */
export async function remindDpp(user: Staff, dppId: string) {
  const rep = await dppReport(user, dppId);
  if (!isLive(rep.dpp.data)) fail('Publish the DPP first.');
  if (new Date(rep.dpp.data.dueAt).getTime() <= Date.now()) fail('This DPP is already past its due time.');
  const pending = rep.rows.filter((x) => !x.submitted).map((x) => x.studentId);
  const n = await notify('student', pending, { kind: 'reminder', title: `Reminder: ${rep.dpp.data.title} is due ${istLabel(rep.dpp.data.dueAt)}`, href: `/app/dpp/${dppId}`, ref: `remind:${dppId}:${todayIST()}` });
  await audit(user, 'remind', 'dpp', dppId, rep.dpp.data.title, `${n} student(s)`);
  return n;
}

// ---------------------------------------------------------------- DPPs: the student side

type DppRec = Rec<(typeof dpps)['schema']['_output']>;
async function visibleDpp(studentId: string, id: string, now = new Date()): Promise<DppRec | null> {
  const r = await dpps.get(st(), id);
  if (!r || !visibleTo(r.data, await studentCtx(studentId), now)) return null;
  return r;
}

export async function studentDpps(studentId: string, now = new Date()) {
  const ctx = await studentCtx(studentId);
  const mine = new Map((await dppSubmissions.list(st(), { k2: studentId })).map((s) => [s.data.dppId, s.data]));
  return (await dpps.list(st(), { k2: 'published' }))
    .filter((r) => visibleTo(r.data, ctx, now))
    .map((r) => {
      const s = mine.get(r.id);
      const shown = s?.submittedAt ? visibleScore(r.data, s) : null;
      return { id: r.id, title: r.data.title, subject: r.data.subject, chapter: r.data.chapter, dueAt: r.data.dueAt, questions: r.data.questions.length, timeLimitMin: r.data.timeLimitMin, status: s?.submittedAt ? 'submitted' : new Date(r.data.dueAt) < now ? 'missed' : s ? 'started' : 'todo', score: shown };
    })
    .sort((a, b) => a.dueAt.localeCompare(b.dueAt));
}

/** What the student may see of one DPP: answers and solutions only once they are open. */
export async function studentDpp(studentId: string, id: string, now = new Date()) {
  const r = await visibleDpp(studentId, id, now);
  if (!r) return null;
  const s = (await dppSubmissions.list(st(), { k1: id, k2: studentId }))[0]?.data ?? null;
  const submitted = !!s?.submittedAt;
  const open = solutionsOpen(r.data, submitted, now);
  const closed = new Date(r.data.dueAt).getTime() <= now.getTime();
  return {
    id: r.id, title: r.data.title, subject: r.data.subject, chapter: r.data.chapter, topic: r.data.topic, dueAt: r.data.dueAt, mode: r.data.mode, timeLimitMin: r.data.timeLimitMin, solutionsWhen: r.data.solutionsWhen,
    paperFiles: r.data.paperFiles.map((f) => ({ name: f.name, key: f.key, mime: f.mime })), keyFiles: open ? r.data.keyFiles.map((f) => ({ name: f.name, key: f.key, mime: f.mime })) : [],
    questions: r.data.questions.map((q) => ({ id: q.id, type: q.type, text: q.text, options: q.options, marks: q.marks, negative: q.negative, ...(open ? { answer: q.answer, value: q.value, tolerance: q.tolerance, solution: q.solution } : {}) })),
    submission: s ? { startedAt: s.startedAt, submittedAt: s.submittedAt, answers: s.answers, scores: submitted && open ? s.scores : {}, late: s.late, shown: submitted ? visibleScore(r.data, s) : null } : null,
    solutionsOpen: open, closed, marksPublished: r.data.marksPublished,
  };
}

const GRACE_MS = 60_000;
export async function startDpp(studentId: string, id: string, now = new Date()) {
  const r = await visibleDpp(studentId, id, now);
  if (!r) fail('This DPP is not available.');
  if (new Date(r!.data.dueAt).getTime() <= now.getTime()) fail('This DPP is closed: the due time has passed.');
  const prev = (await dppSubmissions.list(st(), { k1: id, k2: studentId }))[0];
  if (prev?.data.submittedAt) fail('You have already submitted this DPP.');
  if (prev) return prev.data.startedAt;
  const b = await batchOf(studentId);
  await dppSubmissions.put(st(), { dppId: id, studentId, batchId: b?.id ?? null, startedAt: now.toISOString(), submittedAt: null, answers: {}, scores: {}, score: 0, max: 0, late: false, markedBy: null }, `${id}:${studentId}`);
  return now.toISOString();
}

export async function submitDpp(studentId: string, id: string, raw: Record<string, DppAnswer>, now = new Date()) {
  const r = await visibleDpp(studentId, id, now);
  if (!r) fail('This DPP is not available.');
  if (new Date(r!.data.dueAt).getTime() + GRACE_MS <= now.getTime()) fail('This DPP is closed: the due time has passed.');
  const prev = (await dppSubmissions.list(st(), { k1: id, k2: studentId }))[0];
  if (prev?.data.submittedAt) fail('You have already submitted this DPP.');
  const startedAt = prev?.data.startedAt ?? now.toISOString();
  const over = r!.data.timeLimitMin !== null && now.getTime() - new Date(startedAt).getTime() > r!.data.timeLimitMin * 60_000 + GRACE_MS;
  // only answers to this paper's questions, in the right shape
  const answers: Record<string, DppAnswer> = {};
  for (const q of r!.data.questions) {
    const a = raw[q.id];
    if (!a) continue;
    if ((q.type === 'mcq_single' || q.type === 'mcq_multi') && Array.isArray(a.choice)) answers[q.id] = { choice: a.choice.filter((c) => Number.isInteger(c) && c >= 0 && c < Math.max(q.options.length, 4)).slice(0, q.type === 'mcq_single' ? 1 : 6) };
    else if (q.type === 'numerical' && typeof a.value === 'number' && Number.isFinite(a.value)) answers[q.id] = { value: a.value };
    else if (q.type === 'short' && typeof a.text === 'string' && a.text.trim()) answers[q.id] = { text: a.text.trim().slice(0, 3000) };
  }
  const s = scoreDpp(r!.data.questions, over ? {} : answers);
  const b = await batchOf(studentId);
  await dppSubmissions.put(st(), { dppId: id, studentId, batchId: b?.id ?? null, startedAt, submittedAt: now.toISOString(), answers: over ? {} : answers, scores: s.scores, score: s.score, max: s.max, late: over, markedBy: null }, prev?.id ?? `${id}:${studentId}`);
  return { ...visibleScore(r!.data, { ...s }), late: over, pending: s.pending };
}

// ---------------------------------------------------------------- academic coordinator / principal: hide or show

export async function setHidden(user: Staff, kind: 'material' | 'dpp', id: string, hidden: boolean) {
  if (!isHead(user)) fail('Only the academic coordinator or principal can hide an item.');
  const col = kind === 'material' ? studyItems : dpps;
  const r = await (col as typeof studyItems).get(st(), id);
  if (!r) fail('Not found.');
  const rec = await (col as typeof studyItems).put(st(), { ...r!.data, hidden, hiddenBy: hidden ? user.id : null, updatedAt: nowIso() } as never, id);
  const students = await targetStudents(r!.data.target);
  if (hidden) await withdraw(`${kind}:${id}`, students);
  await refreshApps(students);
  await audit(user, hidden ? 'hide' : 'unhide', kind, id, r!.data.title, await targetLabel(r!.data.target));
  if (!hidden && isLive(rec.data)) {
    if (kind === 'material') await releaseMaterial(rec);
    else await releaseDpp(rec as unknown as DppRec);
  }
}

// ---------------------------------------------------------------- scheduled items reach students when their time comes

let lastSweep = 0;
/**
 * Scheduled items are invisible until publishAt (checked on every read, so they never show early). When the time
 * has come, the first request after it — any open app's refresh, a page load, or the daily job — sends the
 * notifications and the live refresh, once (releasedAt).
 */
export async function releaseDue(now = new Date(), force = false) {
  if (!force && Date.now() - lastSweep < 20_000) return 0;
  lastSweep = Date.now();
  let n = 0;
  for (const r of await studyItems.list(st(), { k2: 'published' })) if (!r.data.releasedAt && isLive(r.data, now)) { await releaseMaterial(r); n++; }
  for (const r of await dpps.list(st(), { k2: 'published' })) if (!r.data.releasedAt && isLive(r.data, now)) { await releaseDpp(r); n++; }
  return n;
}

/** Daily: parents hear about DPPs their child did not submit (one summary per child per day). */
export async function dppMissedSummary(now = new Date()) {
  const since = now.getTime() - 24 * 3600_000;
  const missed = new Map<string, string[]>();
  for (const r of await dpps.list(st(), { k2: 'published' })) {
    const due = new Date(r.data.dueAt).getTime();
    if (r.data.hidden || due > now.getTime() || due <= since) continue;
    const done = new Set((await dppSubmissions.list(st(), { k1: r.id })).filter((s) => s.data.submittedAt).map((s) => s.data.studentId));
    for (const sid of await targetStudents(r.data.target)) if (!done.has(sid)) missed.set(sid, [...(missed.get(sid) ?? []), r.data.title]);
  }
  let n = 0;
  for (const [sid, titles] of missed) n += await notify('parent', [sid], { kind: 'dpp_missed', title: `DPP not submitted: ${titles.join(', ')}`, href: '/app/record', ref: `dppmissed:${todayIST(now)}` });
  return { students: missed.size, notified: n };
}

export { randomUUID as newId };
