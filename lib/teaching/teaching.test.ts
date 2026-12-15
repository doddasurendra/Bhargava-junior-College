import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { DppQuestion } from './collections';
import { istLocalToIso, isoToIstLocal, mostMissed, parseMark, scoreDpp, scoreQuestion, solutionsOpen, streamOf, visibleScore, visibleTo, youtubeId } from './logic';

vi.mock('server-only', () => ({}));

const q = (x: Partial<DppQuestion> & Pick<DppQuestion, 'id' | 'type'>): DppQuestion => ({ text: '', options: [], answer: [], value: null, tolerance: 0, marks: 4, negative: 0, solution: '', rubric: '', chapter: '', ...x });

describe('teaching logic (pure)', () => {
  it('India time in forms, visibility, streams, YouTube ids, marks grid', () => {
    expect(istLocalToIso('2026-12-16T21:00')).toBe('2026-12-16T15:30:00.000Z');
    expect(isoToIstLocal('2026-12-16T15:30:00.000Z')).toBe('2026-12-16T21:00');
    const t = { batchIds: ['A'], studentIds: ['x'], stream: null };
    const now = new Date('2026-12-16T10:00:00Z');
    const pub = { status: 'published' as const, publishAt: null, hidden: false, target: t };
    expect(visibleTo(pub, { studentId: 's1', batchId: 'A' }, now)).toBe(true);
    expect(visibleTo(pub, { studentId: 's2', batchId: 'B' }, now)).toBe(false); // Section B doesn't get Section A's notes
    expect(visibleTo(pub, { studentId: 'x', batchId: 'B' }, now)).toBe(true); // picked individually
    expect(visibleTo({ ...pub, status: 'draft' }, { studentId: 's1', batchId: 'A' }, now)).toBe(false);
    expect(visibleTo({ ...pub, status: 'unpublished' }, { studentId: 's1', batchId: 'A' }, now)).toBe(false);
    expect(visibleTo({ ...pub, hidden: true }, { studentId: 's1', batchId: 'A' }, now)).toBe(false);
    expect(visibleTo({ ...pub, publishAt: '2026-12-16T10:00:01Z' }, { studentId: 's1', batchId: 'A' }, now)).toBe(false); // scheduled
    expect(visibleTo({ ...pub, publishAt: '2026-12-16T10:00:00Z' }, { studentId: 's1', batchId: 'A' }, now)).toBe(true);
    expect([streamOf('neet'), streamOf('iit-jee'), streamOf('eamcet-bipc')]).toEqual(['BiPC', 'MPC', 'BiPC']);
    expect(youtubeId('https://youtu.be/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(youtubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1')).toBe('dQw4w9WgXcQ');
    expect(youtubeId('https://example.com/x')).toBeNull();
    expect(parseMark('AB', 50)).toEqual({ absent: true });
    expect(parseMark('51', 50)).toEqual({ error: 'Marks must be at most 50.' });
    expect(parseMark('42.5', 50)).toEqual({ value: 42.5 });
    expect(parseMark('', 50)).toBeNull();
  });

  it('marks MCQ single and multiple, numerical with tolerance, negative marking; short answers wait for the teacher', () => {
    const qs = [
      q({ id: 'a', type: 'mcq_single', options: ['1', '2', '3', '4'], answer: [2], negative: 1 }),
      q({ id: 'b', type: 'mcq_multi', options: ['1', '2', '3', '4'], answer: [0, 3], negative: 2 }),
      q({ id: 'c', type: 'numerical', value: 9.8, tolerance: 0.05 }),
      q({ id: 'd', type: 'short', marks: 5 }),
    ];
    expect(scoreQuestion(qs[0], { choice: [2] })).toBe(4);
    expect(scoreQuestion(qs[0], { choice: [1] })).toBe(-1);
    expect(scoreQuestion(qs[0], {})).toBe(0);
    expect(scoreQuestion(qs[1], { choice: [3, 0] })).toBe(4);
    expect(scoreQuestion(qs[1], { choice: [0] })).toBe(-2); // partly right = wrong
    expect(scoreQuestion(qs[2], { value: 9.84 })).toBe(4);
    expect(scoreQuestion(qs[2], { value: 9.9 })).toBe(0);
    const s = scoreDpp(qs, { a: { choice: [2] }, b: { choice: [1] }, c: { value: 9.8 }, d: { text: 'F = ma' } });
    expect(s).toMatchObject({ score: 6, max: 17, pending: 1, scores: { a: 4, b: -2, c: 4, d: null } });
    expect(visibleScore({ questions: qs, marksPublished: false }, s)).toEqual({ score: 6, max: 12, final: false });
    const marked = scoreDpp(qs, { a: { choice: [2] }, b: { choice: [1] }, c: { value: 9.8 }, d: { text: 'F = ma' } }, { d: 3 });
    expect(visibleScore({ questions: qs, marksPublished: true }, marked)).toEqual({ score: 9, max: 17, final: true });
    expect(mostMissed(qs, [{ scores: { a: 4, b: -2, c: 0, d: 5 } }, { scores: { a: 4, b: 4, c: 0, d: 2 } }]).map((x) => [x.n, x.pct])).toEqual([[3, 100], [2, 50], [4, 50]]);
  });

  it('solutions open after the due time, or straight after submitting', () => {
    const due = '2026-12-16T15:30:00.000Z';
    expect(solutionsOpen({ solutionsWhen: 'after_due', dueAt: due }, true, new Date('2026-12-16T15:00:00Z'))).toBe(false);
    expect(solutionsOpen({ solutionsWhen: 'after_due', dueAt: due }, false, new Date('2026-12-16T15:31:00Z'))).toBe(true);
    expect(solutionsOpen({ solutionsWhen: 'immediately', dueAt: due }, false, new Date('2026-12-16T15:00:00Z'))).toBe(false);
    expect(solutionsOpen({ solutionsWhen: 'immediately', dueAt: due }, true, new Date('2026-12-16T15:00:00Z'))).toBe(true);
  });
});

let dir: string, cwd: string;
beforeAll(() => { cwd = process.cwd(); dir = mkdtempSync(path.join(tmpdir(), 'bjc-teach-')); process.chdir(dir); delete process.env.SUPABASE_URL; });
afterAll(() => { process.chdir(cwd); rmSync(dir, { recursive: true, force: true }); });

const staff = (id: string, role: 'teaching_staff' | 'academic_coordinator' = 'teaching_staff') => ({ id, fullName: id, email: null, phone: null, roles: [role], active: true });
const physics = staff('t-phy'), bio = staff('t-bio'), coord = staff('t-coord', 'academic_coordinator');

describe('publishing to students (record store)', () => {
  it('drafts hidden, Section A only, unpublish hides, scheduled waits, other teachers refused, coordinator can hide', async () => {
    const C = await import('../records/collections');
    const { getRecordStore } = await import('../records');
    const S = await import('./service');
    const N = await import('./notify');
    const st = getRecordStore();
    const A = await C.batches.put(st, { name: 'NEET-A', program: 'neet', year: 1, section: 'A', capacity: 40, classTeacherId: null, studentIds: ['a1', 'a2'], active: true });
    const B = await C.batches.put(st, { name: 'NEET-B', program: 'neet', year: 1, section: 'B', capacity: 40, classTeacherId: null, studentIds: ['b1'], active: true });
    await C.timetable.put(st, { batchId: A.id, day: 1, start: '09:00', end: '10:00', subject: 'Physics', facultyId: physics.id, room: null });
    await C.timetable.put(st, { batchId: B.id, day: 1, start: '10:00', end: '11:00', subject: 'Physics', facultyId: physics.id, room: null });
    await C.timetable.put(st, { batchId: B.id, day: 2, start: '10:00', end: '11:00', subject: 'Biology', facultyId: bio.id, room: null });
    const base = { title: 'Thermodynamics notes', subject: 'Physics', chapter: 'Thermodynamics', topic: '', type: 'notes' as const, files: [], links: ['https://youtu.be/dQw4w9WgXcQ'], description: 'Read before class', target: { batchIds: [A.id] }, publishAt: null };

    // a teacher cannot publish to another teacher's section or subject
    await expect(S.saveMaterial(bio, { ...base, target: { batchIds: [A.id] } }, 'publish')).rejects.toThrow(/don’t teach Physics in NEET-A/);
    await expect(S.saveMaterial(bio, { ...base, subject: 'Biology' }, 'publish')).rejects.toThrow(/don’t teach Biology in NEET-A/);
    await expect(S.saveMaterial(physics, { ...base, target: { studentIds: ['zz'] } }, 'publish')).rejects.toThrow(/not in a section/);

    const draft = await S.saveMaterial(physics, base, 'draft');
    expect(await S.studentMaterials('a1')).toEqual([]);
    expect(await N.unreadCount('student', 'a1')).toBe(0);

    await S.setMaterialState(physics, draft.id, 'publish');
    expect((await S.studentMaterials('a1')).map((m) => m.title)).toEqual(['Thermodynamics notes']);
    expect(await S.studentMaterials('b1')).toEqual([]); // Section B doesn't see it
    expect((await N.myNotifications('student', 'a1'))[0].data).toMatchObject({ kind: 'material', title: 'New notes: Thermodynamics notes', href: `/app/study/${draft.id}` });
    expect(await N.unreadCount('parent', 'a1')).toBe(0); // parents never get notes

    await S.markSeen('a1', draft.id);
    expect((await S.teacherMaterials(physics))[0]).toMatchObject({ seen: 1, audience: 2 });
    await expect(S.setMaterialState(bio, draft.id, 'unpublish')).rejects.toThrow(/Only the teacher who made this/);

    await S.setMaterialState(physics, draft.id, 'unpublish');
    expect(await S.studentMaterials('a1')).toEqual([]);
    expect(await S.studentMaterial('a1', draft.id)).toBeNull();
    expect(await N.unreadCount('student', 'a1')).toBe(0); // the notification is withdrawn

    // stream: this teacher's own NEET (BiPC) sections for Physics = A and B
    const stream = await S.saveMaterial(physics, { ...base, title: 'Formula sheet', type: 'formula', target: { stream: 'BiPC' } }, 'publish');
    expect(stream.data.target.batchIds.sort()).toEqual([A.id, B.id].sort());
    expect((await S.studentMaterials('b1')).map((m) => m.title)).toEqual(['Formula sheet']);

    // the coordinator can hide it from students
    await S.setHidden(coord, 'material', stream.id, true);
    expect(await S.studentMaterials('b1')).toEqual([]);
    await expect(S.setHidden(physics, 'material', stream.id, false)).rejects.toThrow(/Only the academic coordinator/);
    await S.setHidden(coord, 'material', stream.id, false);
    expect(await S.studentMaterials('b1')).toHaveLength(1);

    // scheduled: invisible until its time, released (notified) once when it comes
    const at = new Date(Date.now() + 3600_000).toISOString();
    const sch = await S.saveMaterial(physics, { ...base, title: 'Tomorrow’s notes', publishAt: at }, 'schedule');
    expect((await S.studentMaterials('a1')).map((m) => m.title)).not.toContain('Tomorrow’s notes');
    expect((await S.studentMaterials('a1', new Date(Date.now() + 2 * 3600_000))).map((m) => m.title)).toContain('Tomorrow’s notes');
    expect(await S.releaseDue(new Date(Date.now() + 2 * 3600_000), true)).toBe(1);
    expect(await S.releaseDue(new Date(Date.now() + 2 * 3600_000), true)).toBe(0);
    expect((await N.myNotifications('student', 'a2')).map((n) => n.data.ref)).toContain(`material:${sch.id}`);

    const trail = await S.auditTrail(coord);
    expect(trail.map((t) => t.action)).toEqual(expect.arrayContaining(['create', 'publish', 'unpublish', 'hide', 'unhide', 'schedule']));
    expect(trail.find((t) => t.action === 'unpublish')).toMatchObject({ actorId: physics.id, to: 'NEET-A', title: 'Thermodynamics notes' });
  });

  it('DPP: publish → attempt → auto-marked → teacher report; solutions per setting; short answers marked then published', async () => {
    const C = await import('../records/collections');
    const { getRecordStore } = await import('../records');
    const S = await import('./service');
    const N = await import('./notify');
    const st = getRecordStore();
    const A = (await C.batches.list(st)).find((b) => b.data.name === 'NEET-A')!;
    const due = new Date(Date.now() + 6 * 3600_000).toISOString();
    const input = {
      title: 'DPP-12 Rotational Motion', subject: 'Physics', chapter: 'Rotational Motion', topic: '', date: '2026-12-16', dueAt: due, target: { batchIds: [A.id] }, mode: 'built' as const, paperFiles: [], keyFiles: [],
      questions: [
        q({ id: 'q1', type: 'mcq_single', text: 'Moment of inertia of a ring?', options: ['MR²', 'MR²/2', '2MR²/5', 'MR²/3'], answer: [0], negative: 1, solution: 'All mass at R.' }),
        q({ id: 'q2', type: 'numerical', text: 'ω after 2 s at α = 3 rad/s²?', value: 6, solution: 'ω = αt' }),
        q({ id: 'q3', type: 'short', text: 'State the parallel axis theorem.', marks: 2, rubric: 'I = Icm + Md²' }),
      ],
      timeLimitMin: 30, solutionsWhen: 'after_due' as const, publishAt: null,
    };
    await expect(S.saveDpp(physics, { ...input, questions: [q({ id: 'x', type: 'mcq_single', options: ['a', 'b'], answer: [] })] }, 'publish')).rejects.toThrow(/mark the correct option/);
    const d = await S.saveDpp(physics, input, 'publish');
    expect((await S.studentDpps('a1')).map((x) => [x.title, x.status])).toEqual([['DPP-12 Rotational Motion', 'todo']]);
    expect(await S.studentDpps('b1')).toEqual([]);
    expect((await N.myNotifications('student', 'a1')).find((n) => n.data.kind === 'dpp')!.data.title).toMatch(/^New DPP: DPP-12 Rotational Motion, due /);

    // before submitting: no answers or solutions reach the browser
    const view = (await S.studentDpp('a1', d.id))!;
    expect(view.questions[0]).not.toHaveProperty('answer');
    expect(view.questions[0]).not.toHaveProperty('solution');
    await S.startDpp('a1', d.id);
    const res = await S.submitDpp('a1', d.id, { q1: { choice: [0] }, q2: { value: 6 }, q3: { text: 'I = Icm + Md^2' } });
    expect(res).toMatchObject({ score: 8, max: 8, final: false, pending: 1, late: false });
    await expect(S.submitDpp('a1', d.id, {})).rejects.toThrow(/already submitted/);
    expect((await S.studentDpp('a1', d.id))!.solutionsOpen).toBe(false); // after the due time
    const later = new Date(Date.now() + 7 * 3600_000);
    const after = (await S.studentDpp('a1', d.id, later))!;
    expect(after.solutionsOpen).toBe(true);
    expect(after.questions[0]).toMatchObject({ answer: [0], solution: 'All mass at R.' });
    await expect(S.submitDpp('a2', d.id, {}, later)).rejects.toThrow(/closed/);

    const rep = await S.dppReport(physics, d.id);
    expect(rep).toMatchObject({ submitted: 1, notSubmitted: 1, average: 80, toMark: 1 });
    await expect(S.publishDppMarks(physics, d.id)).rejects.toThrow(/short answers to mark/);
    await S.markShortAnswers(physics, d.id, 'a1', { q3: 2 });
    await S.publishDppMarks(physics, d.id);
    expect((await S.studentDpps('a1'))[0].score).toEqual({ score: 10, max: 10, final: true });

    expect(await S.remindDpp(physics, d.id)).toBe(1); // a2 only
    await expect(S.dppReport(bio, d.id)).rejects.toThrow(/not found/);

    // daily parent summary: a2 missed it
    const sum = await S.dppMissedSummary(later);
    expect(sum.students).toBe(1);
    expect((await N.myNotifications('parent', 'a2'))[0].data.title).toBe('DPP not submitted: DPP-12 Rotational Motion');
    expect(await N.unreadCount('parent', 'a1')).toBe(0);

    // "immediately": solutions open right after submitting
    const imm = await S.saveDpp(physics, { ...input, title: 'DPP-13', solutionsWhen: 'immediately' }, 'publish');
    await S.submitDpp('a2', imm.id, { q1: { choice: [1] } });
    expect((await S.studentDpp('a2', imm.id))!.solutionsOpen).toBe(true);
    await expect(S.setDppState(physics, imm.id, 'delete')).rejects.toThrow(/already submitted/);
    await S.setDppState(physics, imm.id, 'unpublish');
    expect((await S.studentDpps('a2')).map((x) => x.title)).not.toContain('DPP-13');

    // a scheduled DPP appears only at its time
    const sch = await S.saveDpp(physics, { ...input, title: 'DPP-14', publishAt: new Date(Date.now() + 3600_000).toISOString() }, 'schedule');
    expect((await S.studentDpps('a1')).map((x) => x.title)).not.toContain('DPP-14');
    expect((await S.studentDpps('a1', new Date(Date.now() + 2 * 3600_000))).map((x) => x.title)).toContain('DPP-14');
    expect(sch.data.releasedAt).toBeNull();
  });
});
