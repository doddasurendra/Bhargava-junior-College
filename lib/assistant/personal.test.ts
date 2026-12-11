import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({ cookies: () => ({ get: () => undefined, set: () => undefined, delete: () => undefined }), headers: () => new Map() }));

let dir: string, cwd: string;
let P: typeof import('./personal');
let N: typeof import('./nlu');
let C: typeof import('../records/collections');
let store: () => import('../records/types').RecordStore;
const today = '2026-12-11'; // a Friday
const asha = { key: 'p:s-asha', kind: 'parent' as const, studentId: 's-asha', leadId: 'l1', name: 'Asha Rao', collegeId: 'BJC-2026-JEE-001', relation: 'mother' as const };
const ravi = { key: 'p:s-ravi', kind: 'parent' as const, studentId: 's-ravi', leadId: 'l2', name: 'Ravi Rao', collegeId: 'BJC-2026-JEE-002', relation: 'mother' as const };
const family = (profiles: import('../app/types').Profile[], active: import('../app/types').Profile | null, consent = true) => ({ kind: 'family' as const, consent, u: { phone: '+919999900001', sid: 'x', profiles, active } });

beforeAll(async () => {
  cwd = process.cwd();
  dir = mkdtempSync(path.join(tmpdir(), 'bjc-personal-'));
  process.chdir(dir);
  delete process.env.SUPABASE_URL;
  C = await import('../records/collections');
  store = (await import('../records')).getRecordStore;
  P = await import('./personal');
  N = await import('./nlu');
  const b = await C.batches.put(store(), { name: 'JEE-1A', program: 'iit-jee', year: 1, section: 'A', capacity: 40, classTeacherId: null, studentIds: ['s-asha', 's-ravi', 's-other'], active: true });
  const reg = (date: string, marks: Record<string, string>, remarks: Record<string, string> = {}) => C.attendance.put(store(), { batchId: b.id, date, period: 'day', marks: marks as never, remarks, markedBy: 'staff-t', notifiedAbsent: [], corrections: [] });
  await reg('2026-12-09', { 's-asha': 'present', 's-ravi': 'present', 's-other': 'absent' });
  await reg('2026-12-10', { 's-asha': 'absent', 's-ravi': 'present', 's-other': 'absent' }, { 's-asha': 'Fever, mother called', 's-other': 'SECRET other remark' });
  await C.timetable.put(store(), { batchId: b.id, day: 5, start: '09:00', end: '10:00', subject: 'Physics', facultyId: 'staff-t', room: null });
});
afterAll(() => {
  process.chdir(cwd);
  rmSync(dir, { recursive: true, force: true });
});

const ask = (q: string, viewer: Parameters<typeof P.personalAnswer>[1], ctx = {}) => P.personalAnswer(N.understand(q, ctx), viewer, ctx, today);

describe('personal answers: who may see what', () => {
  it('visitors asking about "my son" are told to sign in; public questions are not intercepted', async () => {
    const r = await ask('my son attendance today', { kind: 'visitor' });
    expect(r?.reply).toMatch(/sign in/i);
    expect(r?.links[0].href).toBe('/app/login');
    expect(await ask('What is the NEET fee?', { kind: 'visitor' })).toBeNull();
    expect(await ask('Which courses are available?', { kind: 'visitor' })).toBeNull();
    // prospective parents talk about "my son/daughter": admission questions are never a sign-in wall
    for (const q of ['What is the NEET fee for my son?', 'My daughter got 9.8 GPA in SSC, how much scholarship will she get?', 'My son wants to join MPC, what are the fees?', 'When is the BSAT exam for my daughter?', 'my son fees']) expect(await ask(q, { kind: 'visitor' }), q).toBeNull();
  });

  it('spec: "my sun attandance yestarday" → the signed-in parent’s child, yesterday, with the teacher remark', async () => {
    const r = await ask('my sun attandance yestarday', family([asha], asha));
    expect(r?.reply).toMatch(/Asha's attendance for yesterday/);
    expect(r?.reply).toMatch(/Absent/);
    expect(r?.reply).toMatch(/Fever, mother called/);
    expect(r?.reply).toMatch(/I read/); // the correction is stated, not silent
    expect(r?.reply).not.toMatch(/SECRET/);
    expect(r?.ctx.child).toBe(asha.key);
    const log = await C.aiQueryAudit.list(store());
    expect(log.some((l) => l.data.studentIds.includes('s-asha') && l.data.intent === 'attendance')).toBe(true);
  });

  it('answers in Telugu for Tenglish', async () => {
    const r = await ask('Na son attendance entha?', family([asha], asha));
    expect(r?.reply).toMatch(/హాజరు/);
    expect(r?.ctx.lang).toBe('te');
  });

  it('absence reason and follow-up "what about Wednesday"', async () => {
    const r = await ask('Why was my child absent?', family([asha], asha));
    expect(r?.reply).toMatch(/Fever, mother called/);
    const f = await ask('what about wednesday', family([asha], asha), { intent: 'attendance', child: asha.key });
    expect(f?.reply).toMatch(/Present/);
  });

  it('a name that is not the user’s child reveals nothing', async () => {
    const r = await ask("What is Meena's attendance?", family([asha], asha));
    expect(r?.reply).toMatch(/only show records for Asha/);
    expect(r?.reply).not.toMatch(/Present|Absent|%/);
  });

  it('a forged child key from the client is ignored', async () => {
    const r = await ask('and yesterday?', family([asha], asha), { intent: 'attendance', child: 'p:s-other' });
    expect(r?.ctx.child).toBe(asha.key);
    expect(r?.reply).not.toMatch(/SECRET/);
  });

  it('two children and none active → asks which child; a name picks one', async () => {
    const r = await ask('my child attendance', family([asha, ravi], null));
    expect(r?.reply).toMatch(/Which child/);
    expect(r?.suggestions).toEqual(["Asha's attendance", "Ravi's attendance"]);
    const s = await ask("Ravi's attendance yesterday", family([asha, ravi], null));
    expect(s?.reply).toMatch(/Ravi's attendance/);
    expect(s?.reply).toMatch(/Present/);
  });

  it('no records before the privacy notice is accepted', async () => {
    const r = await ask('my son attendance', family([asha], asha, false));
    expect(r?.reply).toMatch(/privacy notice/);
    expect(r?.links[0].href).toBe('/app/consent');
  });

  it('pending sign-ups and applicants get an explanation, not records', async () => {
    const pend = { key: 's:pending-1', kind: 'student' as const, studentId: 'pending-1', leadId: '', name: 'New Kid', collegeId: 'X', pending: true as const };
    expect((await ask('my attendance', family([pend], pend)))?.reply).toMatch(/verified/);
    const app = { key: 'a:l9', kind: 'applicant' as const, leadId: 'l9', name: 'Applicant' };
    expect((await ask('my son attendance', family([app], app)))?.reply).toMatch(/College ID is issued/);
  });

  it('students do not see fee details', async () => {
    const me = { key: 's:s-asha', kind: 'student' as const, studentId: 's-asha', leadId: 'l1', name: 'Asha Rao', collegeId: 'BJC-2026-JEE-001' };
    expect((await ask('what are my pending fees', family([me], me)))?.reply).toMatch(/parent or guardian/);
    expect((await ask('What is my timetable today?', family([me], me)))?.reply).toMatch(/09:00–10:00 Physics/);
    // a signed-in parent asking the college fee for a program gets the public table, not their dues
    expect(await ask('What is the NEET fee for my son?', family([asha], asha))).toBeNull();
  });

  it('low confidence asks to confirm before opening records', async () => {
    const r = await ask('sun yestarday', family([asha], asha), { intent: 'attendance' });
    expect(r?.reply).toMatch(/Did you mean: “Show Asha's attendance for yesterday”/);
    expect(r?.reply).not.toMatch(/Absent|Present/);
  });
});

describe('proactive suggestions', () => {
  it('visitor chips are admission topics; parent chips come from real records', async () => {
    expect((await P.proactiveSuggestions({ kind: 'visitor' }, today)).chips.map((c) => c.label)).toContain('Explore courses');
    const s = await P.proactiveSuggestions(family([asha], asha), today);
    expect(s.role).toBe('parent');
    expect(s.chips.length).toBeGreaterThan(0);
    expect(s.chips.length).toBeLessThanOrEqual(4);
  });
});
