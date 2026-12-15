import 'server-only';
import { can } from '../crm/permissions';
import type { Staff } from '../crm/types';
import { batches, testResults, tests } from '../records/collections';
import { announceResults, markableSubjects, subjectMax } from '../school/academics';
import { requireTeaches, SchoolError, store, studentsById } from '../school/common';
import { reportRemarks } from './collections';
import { parseMark } from './logic';
import { refreshApps } from './notify';
import { teachingAuditLog } from './service';

/**
 * Marks & Exams for Teaching Staff: pick exam + section + subject → a grid (students × marks) → Save as draft →
 * Publish results. Drafts are never shown to students. Marks ≤ the subject maximum, "AB" = absent (not ranked).
 * A subject remark per student per exam goes on the report card; the class teacher adds the overall remark.
 */
const st = () => store();
const fail = (m: string): never => { throw new SchoolError(m); };

async function load(user: Staff, testId: string, subject: string) {
  if (!can(user, 'tests.manage')) fail('You do not have permission to do this.');
  const t = await tests.get(st(), testId);
  if (!t) fail('Exam not found.');
  await requireTeaches(user, t!.data.batchId);
  if (!(await markableSubjects(user, t!.data)).includes(subject)) fail(`You don’t teach ${subject} to this section, so you can’t enter these marks.`);
  return t!;
}

export async function marksGrid(user: Staff, testId: string, subject: string) {
  const t = await load(user, testId, subject);
  const b = await batches.get(st(), t.data.batchId);
  const byId = await studentsById();
  const res = new Map((await testResults.list(st(), { k1: testId })).map((r) => [r.data.studentId, r.data]));
  const rem = new Map((await reportRemarks.list(st(), { k1: testId })).filter((r) => r.data.subject === subject).map((r) => [r.data.studentId, r.data.remark]));
  const max = subjectMax(t.data, subject);
  return {
    test: { id: t.id, title: t.data.title, date: t.data.date, batchId: t.data.batchId, section: b?.data.name ?? '', subjects: t.data.subjects },
    subject, max,
    published: t.data.published || (t.data.publishedSubjects ?? []).includes(subject),
    rows: (b?.data.studentIds ?? []).map((sid) => {
      const r = res.get(sid);
      const v = (r?.absentSubjects ?? []).includes(subject) ? 'AB' : r && subject in r.bySubject ? String(r.bySubject[subject]) : t.data.subjects.length === 1 && r?.submittedAt ? String(r.score) : '';
      return { studentId: sid, name: byId.get(sid)?.fullName ?? 'Student', collegeId: byId.get(sid)?.collegeId ?? '', value: v, remark: rem.get(sid) ?? '' };
    }).sort((a, c) => a.name.localeCompare(c.name)),
  };
}

/** Saves the grid as a draft (students don't see it until "Publish results"). Every cell is checked first; nothing is saved if one is wrong. */
export async function saveMarksGrid(user: Staff, testId: string, subject: string, values: Record<string, string>, remarks: Record<string, string>) {
  const t = await load(user, testId, subject);
  const already = t.data.published || (t.data.publishedSubjects ?? []).includes(subject);
  if (already && !can(user, 'results.publish')) fail('These results are published. Ask the exam cell to correct them.');
  const b = await batches.get(st(), t.data.batchId);
  const max = subjectMax(t.data, subject);
  const byId = await studentsById();
  const parsed = new Map<string, ReturnType<typeof parseMark>>();
  for (const sid of b?.data.studentIds ?? []) {
    const p = parseMark(values[sid] ?? '', max);
    if (p && 'error' in p) fail(`${byId.get(sid)?.fullName ?? 'A student'}: ${p.error}`);
    parsed.set(sid, p);
  }
  const existing = new Map((await testResults.list(st(), { k1: testId })).map((r) => [r.data.studentId, r]));
  let saved = 0;
  for (const [sid, p] of parsed) {
    const prev = existing.get(sid);
    const bySubject = { ...(prev?.data.bySubject ?? {}) };
    let absent = (prev?.data.absentSubjects ?? []).filter((s) => s !== subject);
    if (!p) { if (!prev) continue; delete bySubject[subject]; }
    else if ('absent' in p) { delete bySubject[subject]; absent = [...absent, subject]; }
    else if ('value' in p) bySubject[subject] = p.value;
    const score = Object.values(bySubject).reduce((s, x) => s + x, 0);
    await testResults.put(st(), { testId, studentId: sid, score, max: t.data.maxMarks, bySubject, submittedAt: prev?.data.submittedAt || new Date().toISOString(), enteredBy: user.id, absentSubjects: absent, answers: prev?.data.answers ?? {}, byChapter: prev?.data.byChapter ?? {}, secondsPerQuestion: prev?.data.secondsPerQuestion ?? {}, startedAt: prev?.data.startedAt ?? null }, prev?.id);
    saved++;
  }
  for (const [sid, text] of Object.entries(remarks)) {
    if (!parsed.has(sid)) continue;
    const id = `${testId}:${sid}:${subject}`;
    const r = text.trim().slice(0, 500);
    if (r) await reportRemarks.put(st(), { testId, studentId: sid, subject, remark: r, by: user.id, at: new Date().toISOString() }, id);
    else if (await reportRemarks.get(st(), id)) await reportRemarks.remove(st(), id);
  }
  await teachingAuditLog(user, 'enter_marks', 'test', testId, `${t.data.title} · ${subject}`, b?.data.name ?? '');
  if (already) await refreshApps(b?.data.studentIds ?? []);
  return saved;
}

/** "Publish results" for this subject: students and parents see the marks at once (notification + push + live refresh). */
export async function publishSubjectResults(user: Staff, testId: string, subject: string) {
  const t = await load(user, testId, subject);
  if (t.data.published || (t.data.publishedSubjects ?? []).includes(subject)) fail('These results are already published.');
  const rows = (await testResults.list(st(), { k1: testId })).filter((r) => subject in r.data.bySubject || (r.data.absentSubjects ?? []).includes(subject) || (t.data.subjects.length === 1 && r.data.submittedAt));
  if (!rows.length) fail('Enter the marks and save them first.');
  const publishedSubjects = [...new Set([...(t.data.publishedSubjects ?? []), subject])];
  const all = t.data.subjects.every((s) => publishedSubjects.includes(s));
  await tests.put(st(), { ...t.data, publishedSubjects, published: all }, t.id);
  const b = await batches.get(st(), t.data.batchId);
  await teachingAuditLog(user, 'publish_results', 'test', testId, `${t.data.title} · ${subject}`, b?.data.name ?? '');
  // one subject of several: "Results published: Part Test 2.2 (Physics)"; the last one: the whole test (+ parents' WhatsApp)
  await announceResults(testId, t.data.title, all ? null : subject);
}

/** Class teacher's overall remark on the report card (subject '*'). */
export async function saveOverallRemarks(user: Staff, testId: string, remarks: Record<string, string>) {
  const t = await tests.get(st(), testId);
  if (!t) fail('Exam not found.');
  const b = await batches.get(st(), t!.data.batchId);
  if (!b || (b.data.classTeacherId !== user.id && !can(user, 'academics.manage'))) fail('Only the class teacher of this section adds the overall remark.');
  for (const [sid, text] of Object.entries(remarks)) {
    if (!b!.data.studentIds.includes(sid)) continue;
    const id = `${testId}:${sid}:*`;
    const r = text.trim().slice(0, 500);
    if (r) await reportRemarks.put(st(), { testId, studentId: sid, subject: '*', remark: r, by: user.id, at: new Date().toISOString() }, id);
    else if (await reportRemarks.get(st(), id)) await reportRemarks.remove(st(), id);
  }
  await teachingAuditLog(user, 'edit', 'remark', testId, `${t!.data.title} · overall remarks`, b!.data.name);
}

export async function overallRemarks(testId: string) {
  return new Map((await reportRemarks.list(st(), { k1: testId })).filter((r) => r.data.subject === '*').map((r) => [r.data.studentId, r.data.remark]));
}

/** Remarks a student/parent sees: only for tests (or subjects) that are published. */
export async function remarksForStudent(studentId: string) {
  const out: { testId: string; subject: string; remark: string }[] = [];
  for (const r of await reportRemarks.list(st(), { k2: studentId })) {
    const t = await tests.get(st(), r.data.testId);
    if (!t) continue;
    const ok = t.data.published || (r.data.subject !== '*' && (t.data.publishedSubjects ?? []).includes(r.data.subject));
    if (ok) out.push({ testId: r.data.testId, subject: r.data.subject, remark: r.data.remark });
  }
  return out;
}

/** Exams the teacher can enter marks for (own sections), with their subjects there. */
export async function myExams(user: Staff) {
  const { myBatchIds, allBatches } = await import('../school/common');
  const mine = can(user, 'academics.manage') ? null : await myBatchIds(user);
  const names = new Map((await allBatches()).map((b) => [b.id, b.data.name]));
  const out = [];
  for (const t of await tests.list(st())) {
    if (mine && !mine.has(t.data.batchId)) continue;
    const subjects = await markableSubjects(user, t.data);
    if (!subjects.length) continue;
    out.push({ id: t.id, title: t.data.title, date: t.data.date, mode: t.data.mode, section: names.get(t.data.batchId) ?? '', batchId: t.data.batchId, subjects, published: t.data.published, publishedSubjects: (t.data.publishedSubjects ?? []) });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}
