import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { getContent } from '../cms';
import { getAppStore } from '../app/service';
import { usingSupabase } from '../crm/repo';
import { listLeads } from '../crm/service';
import { phoneFor } from '../crm/mask';
import { can } from '../crm/permissions';
import { getCrmRepo } from '../crm/repo';
import type { Staff } from '../crm/types';
import type { StudentRow } from '../crm/verification';
import { todayIST } from '../dates';
import { getRecordStore } from '../records';
import { aiQueryAudit, counselling, feeRequests, mentorNotes, notices } from '../records/collections';
import { weakChapters } from './insights';
import { search, type Doc } from './retrieve';
import { studentResults } from '../school/academics';
import { duesForStudent, duesList } from '../school/accounts';
import { allBatches, batchOf, myBatchIds, roomOf, studentsById, visibleStudentIds } from '../school/common';
import { homeworkSubmissions, timetable } from '../records/collections';
import { attendanceAnalytics } from '../school/attendanceTools';
import { subjectComparison } from '../school/performance';
import { listHomework } from '../school/backoffice';
import { myLeave } from '../school/staffAttendance';
import { addDays, formatDate, weekday } from '../dates';
import { studentFile, studentSignals } from '../school/mentoring';
import { sportsProfile } from '../studentLife/sports';
import { attendedBy } from '../studentLife/sessions';
import { busFor } from '../school/operations';
import { parseQuery, type Intent } from './parse';

/**
 * Staff AI assistant (§8.2). Every answer is built from tool results over the college's own records:
 * nothing is generated, so nothing can be invented. A question we can't answer from data says so.
 * Scoping is the same as the rest of the CRM (faculty see only their batches, masked phones without
 * `phone.view`), and every question is written to ai_query_audit.
 */

export const ASSISTANT_ROLES = ['developer', 'super_admin', 'management', 'principal', 'admission_manager', 'admission_office', 'admin_office', 'accounts', 'academic_coordinator', 'faculty', 'class_teacher'] as const;
export const canUseAssistant = (user: Pick<Staff, 'roles'>) => user.roles.some((r) => (ASSISTANT_ROLES as readonly string[]).includes(r));
export const canSeeAudit = (user: Pick<Staff, 'roles'>) => user.roles.some((r) => r === 'developer' || r === 'super_admin' || r === 'management' || r === 'principal');

export class AssistantError extends Error {}

export type Profile = Awaited<ReturnType<typeof studentProfile>>;

export type Answer =
  | { kind: 'profile'; text: string; profile: Profile }
  | { kind: 'students'; text: string; rows: { id: string; name: string; collegeId: string | null; batch: string | null; detail: string }[] }
  | { kind: 'compare'; text: string; student: { id: string; name: string; collegeId: string | null }; tests: { title: string; date: string; score: number; max: number; pct: number; rank: number; of: number }[] }
  | { kind: 'leads'; text: string; rows: { id: string; name: string; phone: string; category: string; owner: string | null; lastContact: string | null }[] }
  | { kind: 'dues'; text: string; rows: { id: string; name: string; collegeId: string | null; overdue: number; outstanding: number }[] }
  | { kind: 'notes'; text: string; rows: (Doc & { snippet: string; score: number })[] }
  | { kind: 'record'; text: string; lines: [string, string][]; href: string }
  | { kind: 'none'; text: string };

const istDate = (iso: string) => new Date(new Date(iso).getTime() + 5.5 * 3600_000).toISOString().slice(0, 10);

async function visibleStudents(user: Staff): Promise<StudentRow[]> {
  const [byId, vis] = await Promise.all([studentsById(), visibleStudentIds(user)]);
  const all = [...byId.values()];
  return vis === 'all' ? all : all.filter((s) => vis.has(s.id));
}

/** Exact College ID first, then name matches (every word of the query must appear in the name). */
export function matchStudents<T extends Pick<StudentRow, 'fullName' | 'collegeId'>>(students: T[], q: string): T[] {
  const id = q.trim().toUpperCase();
  const exact = students.filter((s) => s.collegeId?.toUpperCase() === id);
  if (exact.length) return exact;
  const words = q.toLowerCase().split(/\s+/).filter((w) => w.length > 1);
  if (!words.length) return [];
  return students.filter((s) => words.every((w) => s.fullName.toLowerCase().includes(w))).slice(0, 25);
}

/** The full student file for one student the user may see. */
export async function studentProfile(user: Staff, s: StudentRow) {
  const repo = getCrmRepo();
  const [batch, room, bus, results, signals, lead, verification, guardians, dues, file, sessions, concessions] = await Promise.all([
    batchOf(s.id),
    roomOf(s.id),
    busFor(s.id),
    studentResults(s.id),
    studentSignals(s.id),
    repo.getLead(s.leadId),
    repo.getVerification(s.leadId),
    getAppStore().guardiansOf(s.id),
    can(user, 'fees.dues') ? duesForStudent(s.id) : Promise.resolve(null),
    studentFile(user, s.id),
    counselling.list(getRecordStore(), { k1: s.leadId }),
    can(user, 'fees.dues') ? feeRequests.list(getRecordStore(), { k2: s.leadId }) : Promise.resolve([]),
  ]);
  const [sport, attended] = await Promise.all([sportsProfile(s.id), attendedBy(s.id)]);
  const paid = verification.payments.filter((p) => p.status === 'approved');
  const pcts = results.map((r) => r.pct);
  const trend = pcts.length >= 2 ? Math.round(pcts[pcts.length - 1] - pcts[0]) : null;
  const seesFees = can(user, 'fees.dues');

  const people = [{ name: s.guardianName, relation: 'primary guardian', phone: phoneFor(user, s.guardianPhone) }];
  for (const g of guardians) if (g.phone !== s.guardianPhone) people.push({ name: g.name, relation: g.relation, phone: phoneFor(user, g.phone) });

  return {
    id: s.id,
    name: s.fullName,
    collegeId: s.collegeId,
    program: s.program,
    batch: batch?.data.name ?? null,
    section: batch?.data.section ?? null,
    dob: s.dob,
    gender: s.gender,
    stay: s.stay,
    hostelRoom: room?.data.room ?? null,
    bus: bus ? bus.data.busNo : null,
    previousSchool: lead?.school ?? null,
    board: lead?.board ?? null,
    classLevel: lead?.classLevel ?? null,
    guardians: people,
    phonesMasked: !can(user, 'phone.view'),
    attendance: { pct: signals.attendance.pct, absent: signals.attendance.absent, late: signals.attendance.late, recentAbsences: signals.attendance.absentDates.slice(-5) },
    tests: results.map((r) => ({ title: r.test.title, date: r.test.date, score: r.score, max: r.max, pct: Math.round(r.pct), rank: r.rank, of: r.of })),
    trend,
    weakChapters: weakChapters(results),
    // wellbeing is private: only the Student Counsellor sees wellbeing signals; never notes or check-ins here
    warnings: can(user, 'wellbeing.counsel') ? signals.warnings : signals.warnings.filter((w) => !w.startsWith('Wellbeing')),
    house: sport.house,
    sportsAchievements: sport.achievements,
    sessionsAttended: attended.map((a) => a.title),
    counsellorNotes: sessions.map((c) => ({ program: c.data.programDiscussed, decision: c.data.decision, concerns: c.data.concerns, notes: c.data.notes, scholarshipExplained: c.data.scholarshipExplained })),
    scholarship: seesFees ? concessions.filter((c) => c.data.kind === 'concession' && c.data.status === 'approved').map((c) => ({ amount: c.data.amount, percent: c.data.percentOfTuition, reason: c.data.reason })) : null,
    // Not captured by the admission form yet; shown as "not recorded" rather than guessed.
    sscMarks: null as string | null,
    email: null as string | null,
    area: lead?.area ?? null,
    fees: seesFees
      ? { paid: paid.reduce((t, p) => t + p.amount, 0), outstanding: dues?.outstanding ?? null, overdue: dues?.overdue ?? null, receipts: paid.filter((p) => p.receiptNo).map((p) => ({ no: p.receiptNo!, amount: p.amount, on: p.paidOn })) }
      : null,
    mentorNotes: file.notes.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3).map((n) => ({ date: n.date, note: n.note })),
    admission: lead ? { stage: lead.stage, status: lead.status, signOffs: verification.signOffs.map((x) => ({ stage: x.stage, at: x.at })) } : null,
  };
}

async function answer(user: Staff, intent: Intent): Promise<{ result: Answer; studentIds: string[] }> {
  switch (intent.kind) {
    case 'clarify':
      return { result: { kind: 'none', text: 'Do you mean students’ attendance (try “students below 75% attendance” or “students below 75% attendance in JEE-1A”) or your own staff attendance (My attendance page)?' }, studentIds: [] };
    case 'stats': {
      const none = (text: string) => ({ result: { kind: 'none' as const, text }, studentIds: [] as string[] });
      const rec = (text: string, lines: [string, string][], href: string) => ({ result: { kind: 'record' as const, text, lines, href }, studentIds: [] as string[] });
      if (intent.what === 'enrolled') {
        if (!can(user, 'students.view')) return none('Your role can’t view student records.');
        const vis = await visibleStudents(user);
        const ids = new Set(vis.map((s) => s.id));
        const lines = (await allBatches()).filter((b) => b.data.active).map((b): [string, string] => [b.data.name, `${b.data.studentIds.filter((x) => ids.has(x)).length} students`]).filter(([, v]) => !v.startsWith('0 '));
        return rec(`${vis.length} students with a College ID${can(user, 'academics.view') ? '' : ' in your classes'}`, lines, '/crm/students');
      }
      if (intent.what === 'attendance') {
        if (!can(user, 'academics.view') && !can(user, 'attendance.mark')) return none('Your role can’t view attendance analytics.');
        const t = todayIST();
        const a = await attendanceAnalytics(user, { from: addDays(t, -29), to: t });
        if (!a.registers) return none('No attendance registers in the last 30 days for the classes you can see.');
        const lines: [string, string][] = [
          ['Today', a.today_.pct === null ? `not marked yet (${a.today_.unmarked} students unmarked)` : `${a.today_.pct}% · ${a.today_.absent} absent · ${a.today_.unmarked} unmarked`],
          ['Last 30 days', `${a.overall.pct ?? '–'}% (${a.registers} registers)`],
          ...a.byBatch.map((b): [string, string] => [b.name, `${b.pct ?? '–'}%`]),
          ['Below 75%', `${a.below.length} students`],
        ];
        return rec(`Attendance · ${a.totalStudents} students`, lines, '/crm/analytics');
      }
      if (intent.what === 'performance') {
        if (!can(user, 'academics.view') && !can(user, 'attendance.mark')) return none('Your role can’t view class performance.');
        const rows = (await subjectComparison(user)).filter((r) => r.avg !== null);
        return rows.length ? rec('Average % by batch and subject (published tests)', rows.map((r): [string, string] => [`${r.batch} · ${r.subject}`, `${Math.round(r.avg!)}%`]), '/crm/analytics') : none('No published test results yet for the classes you can see.');
      }
      if (intent.what === 'admissions') {
        if (!can(user, 'lead.viewAll') && !can(user, 'lead.call')) return none('Your role can’t view admissions data.');
        const rows = await listLeads(user, {});
        const by = new Map<string, number>();
        for (const r of rows) by.set(r.lead.status, (by.get(r.lead.status) ?? 0) + 1);
        const month = todayIST().slice(0, 7);
        const fresh = rows.filter((r) => (r.lead.createdAt ?? '').slice(0, 7) === month).length;
        return rec(`${rows.length} enquiries${can(user, 'lead.viewAll') ? '' : ' assigned to you'} · ${fresh} new this month`, [...by].sort((a, b) => b[1] - a[1]).map(([k, v]): [string, string] => [k.replace(/_/g, ' '), String(v)]), '/crm/leads');
      }
      // homework_review: submissions waiting for this teacher's review
      if (!can(user, 'homework.assign') && !can(user, 'academics.manage')) return none('Your role doesn’t review homework.');
      const { open, past } = await listHomework(user);
      const lines: [string, string][] = [];
      for (const h of [...open, ...past]) {
        const waiting = (await homeworkSubmissions.list(getRecordStore(), { k1: h.id })).filter((x) => x.data.status !== 'reviewed').length;
        if (waiting) lines.push([`${h.batch} · ${h.subject}: ${h.title}`, `${waiting} to review`]);
      }
      return lines.length ? rec('Homework submissions waiting for review', lines, '/crm/homework') : none('No homework submissions are waiting for review.');
    }
    case 'mine': {
      // only the signed-in staff member's own records
      if (intent.what === 'leave') {
        const list = (await myLeave(user)).slice(0, 8);
        return { result: list.length ? { kind: 'record', text: `Your leave requests (${list.length})`, lines: list.map((l): [string, string] => [`${formatDate(l.from)} → ${formatDate(l.to)}`, `${l.status}${l.reason ? ` · ${l.reason}` : ''}`]), href: '/crm/leave' } : { kind: 'none', text: 'You have no leave requests on record.' }, studentIds: [] };
      }
      const ids = await myBatchIds(user);
      const batches = (await allBatches()).filter((b) => ids.has(b.id));
      if (intent.what === 'classes') {
        return { result: batches.length ? { kind: 'record', text: `Your classes (${batches.length})`, lines: batches.map((b): [string, string] => [b.data.name, `${b.data.studentIds.length} students${b.data.classTeacherId === user.id ? ' · you are class teacher' : ''}`]), href: '/crm/academics' } : { kind: 'none', text: 'No classes are assigned to you in the timetable yet.' }, studentIds: [] };
      }
      const date = intent.day === 'tomorrow' ? addDays(todayIST(), 1) : todayIST();
      const wd = weekday(date);
      const names = new Map(batches.map((b) => [b.id, b.data.name]));
      const periods = (await timetable.list(getRecordStore(), { k2: user.id })).map((p) => p.data).filter((p) => p.day === wd).sort((a, b) => a.start.localeCompare(b.start));
      const label = formatDate(date, { weekday: 'long', day: 'numeric', month: 'short' });
      return { result: periods.length ? { kind: 'record', text: `Your timetable · ${label}`, lines: periods.map((p): [string, string] => [`${p.start}–${p.end}`, `${p.subject} · ${names.get(p.batchId) ?? 'batch'}${p.room ? ` · ${p.room}` : ''}`]), href: '/crm/academics' } : { kind: 'none', text: wd === 0 ? `${label} is a Sunday: no classes.` : `You have no periods on ${label}.` }, studentIds: [] };
    }
    case 'leads': {
      if (!can(user, 'lead.call') && !can(user, 'lead.viewAll')) return { result: { kind: 'none', text: 'Your role can’t view leads.' }, studentIds: [] };
      const today = todayIST();
      const rows = (await listLeads(user, {}))
        .filter((r) => r.lead.category === intent.category && !['lost', 'admitted', 'invalid'].includes(r.lead.status))
        .filter((r) => !intent.notCalledToday || !r.lead.lastContactAt || istDate(r.lead.lastContactAt) !== today)
        .map((r) => ({ id: r.lead.id, name: r.lead.studentName ?? r.lead.contactName ?? 'Unnamed', phone: phoneFor(user, r.lead.phone), category: r.lead.category!, owner: r.owner?.fullName ?? null, lastContact: r.lead.lastContactAt }));
      const label = `${intent.category[0].toUpperCase()}${intent.category.slice(1)} leads${intent.notCalledToday ? ' not called today' : ''}`;
      return { result: rows.length ? { kind: 'leads', text: `${rows.length} ${label}.`, rows } : { kind: 'none', text: `No ${label.toLowerCase()} found.` }, studentIds: [] };
    }
    case 'dues': {
      if (!can(user, 'fees.dues')) return { result: { kind: 'none', text: 'Your role can’t view fee dues.' }, studentIds: [] };
      const vis = await visibleStudentIds(user);
      const rows = (await duesList(user))
        .filter((d) => d.overdue > 0 && (vis === 'all' || vis.has(d.student.id)))
        .map((d) => ({ id: d.student.id, name: d.student.fullName, collegeId: d.student.collegeId, overdue: d.overdue, outstanding: d.outstanding }));
      return { result: rows.length ? { kind: 'dues', text: `${rows.length} students with overdue fees.`, rows } : { kind: 'none', text: 'No students have overdue fees.' }, studentIds: rows.map((r) => r.id) };
    }
    case 'attendance': {
      if (!can(user, 'students.view')) return { result: { kind: 'none', text: 'Your role can’t view student records.' }, studentIds: [] };
      let students = await visibleStudents(user);
      let batchNote = '';
      if (intent.batch) {
        const q = intent.batch.toLowerCase();
        const batches = (await allBatches()).filter((b) => b.data.name.toLowerCase().includes(q));
        if (!batches.length) return { result: { kind: 'none', text: `No batch matching “${intent.batch}” found.` }, studentIds: [] };
        const ids = new Set(batches.flatMap((b) => b.data.studentIds));
        students = students.filter((s) => ids.has(s.id));
        batchNote = ` in ${batches.map((b) => b.data.name).join(', ')}`;
      }
      const rows = [];
      for (const s of students) {
        const sig = await studentSignals(s.id);
        if (sig.attendance.pct !== null && sig.attendance.pct < intent.below) rows.push({ id: s.id, name: s.fullName, collegeId: s.collegeId, batch: sig.batch, detail: `${sig.attendance.pct}% attendance (30 days), ${sig.attendance.absent} absent` });
      }
      rows.sort((a, b) => parseFloat(a.detail) - parseFloat(b.detail));
      return { result: rows.length ? { kind: 'students', text: `${rows.length} students below ${intent.below}% attendance${batchNote}.`, rows } : { kind: 'none', text: `No students below ${intent.below}% attendance${batchNote}.` }, studentIds: rows.map((r) => r.id) };
    }
    case 'compare': {
      if (!can(user, 'students.view')) return { result: { kind: 'none', text: 'Your role can’t view student records.' }, studentIds: [] };
      const matches = matchStudents(await visibleStudents(user), intent.who);
      if (matches.length !== 1) return { result: matches.length ? await listOf(matches, `${matches.length} students match “${intent.who}”. Use the College ID.`) : { kind: 'none', text: `No student matching “${intent.who}” found.` }, studentIds: matches.map((m) => m.id) };
      const s = matches[0];
      const tests = (await studentResults(s.id)).slice(-intent.count).map((r) => ({ title: r.test.title, date: r.test.date, score: r.score, max: r.max, pct: Math.round(r.pct), rank: r.rank, of: r.of }));
      if (!tests.length) return { result: { kind: 'none', text: `${s.fullName} has no published test results.` }, studentIds: [s.id] };
      const change = tests.length >= 2 ? tests[tests.length - 1].pct - tests[0].pct : 0;
      const text = `${s.fullName}: last ${tests.length} test${tests.length > 1 ? 's' : ''}${tests.length >= 2 ? `, ${change >= 0 ? 'up' : 'down'} ${Math.abs(change)} points from the first to the latest` : ''}.`;
      return { result: { kind: 'compare', text, student: { id: s.id, name: s.fullName, collegeId: s.collegeId }, tests }, studentIds: [s.id] };
    }
    case 'notes': {
      // Unstructured text the user may see: every notice/circular; mentor notes (mentor.notes) and counselling
      // notes for students they can see. Ranked keyword retrieval; answers only from these documents.
      const docs: Doc[] = (await notices.list(getRecordStore())).map((n) => ({ id: n.id, source: 'notice' as const, title: n.data.title, text: n.data.body, date: n.data.date, href: '/crm/notices' }));
      // Knowledge base: public and staff-only articles (staff are allowed both).
      (await getContent()).knowledgeBase.items.forEach((a, i) => {
        if (a.published) docs.push({ id: `kb-${i}`, source: 'kb', title: `${a.title}${a.audience === 'staff' ? ' (staff only)' : ''}`, text: a.body, date: null, href: '/crm/cms/knowledgeBase' });
      });
      if (can(user, 'students.view')) {
        const students = await visibleStudents(user);
        const byLead = new Map(students.map((s) => [s.leadId, s]));
        if (can(user, 'mentor.notes')) {
          const seen = new Set(students.map((s) => s.id));
          for (const m of await mentorNotes.list(getRecordStore())) {
            if (!seen.has(m.data.studentId)) continue;
            const s = students.find((x) => x.id === m.data.studentId)!;
            docs.push({ id: m.id, source: 'mentor_note', title: `Mentor note · ${s.fullName}`, text: m.data.note, date: m.data.date, href: `/crm/students/${s.id}` });
          }
        }
        for (const c of await counselling.list(getRecordStore())) {
          const s = byLead.get(c.data.leadId);
          if (!s) continue;
          const text = [c.data.concerns, c.data.notes].filter(Boolean).join(' · ');
          if (text) docs.push({ id: c.id, source: 'counselling', title: `Counselling · ${s.fullName}`, text, date: null, href: `/crm/students/${s.id}` });
        }
      }
      const hits = search(docs, intent.q);
      return {
        result: hits.length ? { kind: 'notes', text: `${hits.length} match${hits.length === 1 ? '' : 'es'} for “${intent.q}” in notices, mentor and counselling notes.`, rows: hits } : { kind: 'none', text: `Not found: nothing about “${intent.q}” in the notices and notes you can see.` },
        studentIds: hits.filter((h) => (h.source === 'mentor_note' || h.source === 'counselling') && h.href).map((h) => h.href!.split('/').pop()!),
      };
    }
    case 'lookup': {
      if (!can(user, 'students.view')) return { result: { kind: 'none', text: 'Your role can’t view student records.' }, studentIds: [] };
      const matches = matchStudents(await visibleStudents(user), intent.q);
      if (!matches.length) return { result: { kind: 'none', text: `Not found: no student matching “${intent.q}” that you can see.` }, studentIds: [] };
      if (matches.length > 1) return { result: await listOf(matches, `${matches.length} students match “${intent.q}”.`), studentIds: matches.map((m) => m.id) };
      const profile = await studentProfile(user, matches[0]);
      return { result: { kind: 'profile', text: `${profile.name} · ${profile.collegeId ?? 'no College ID'}`, profile }, studentIds: [profile.id] };
    }
  }
}

async function listOf(students: StudentRow[], text: string): Promise<Answer> {
  const rows = await Promise.all(students.map(async (s) => ({ id: s.id, name: s.fullName, collegeId: s.collegeId, batch: (await batchOf(s.id))?.data.name ?? null, detail: s.program })));
  return { kind: 'students', text, rows };
}

export async function ask(user: Staff, question: string): Promise<Answer> {
  if (!canUseAssistant(user)) throw new AssistantError('Your role can’t use the college assistant.');
  const q = question.trim().slice(0, 500);
  if (!q) return { kind: 'none', text: 'Type a College ID, a student name or a question.' };
  const intent = parseQuery(q);
  // A Register Number on its own → the Student Records summary (per role) with a link to Student 360°
  const rec = /^\s*BJC-?(\d{4}-?(JEE|NEET)-?\d{1,4}|TEST-?\d{4,})\s*$/i.test(q) ? await recordAnswer(user, q) : null;
  const { result, studentIds } = rec ?? (await answer(user, intent));
  const entry = {
    actorId: user.id,
    role: user.roles[0] ?? 'staff',
    query: q,
    intent: intent.kind,
    resultCount: result.kind === 'none' ? 0 : result.kind === 'profile' || result.kind === 'compare' || result.kind === 'record' ? 1 : result.rows.length,
    studentIds: studentIds.slice(0, 200),
    at: new Date().toISOString(),
  };
  await aiQueryAudit.put(getRecordStore(), entry);
  // With Supabase connected, also write the dedicated ai_query_audit table (RLS: heads read, server writes).
  if (usingSupabase()) {
    const sb = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
    const { error } = await sb.from('ai_query_audit').insert({ actor_id: entry.actorId, role: entry.role, query: entry.query, intent: entry.intent, result_count: entry.resultCount, student_ids: entry.studentIds, at: entry.at });
    if (error) console.error('[assistant] ai_query_audit insert failed', error.message);
  }
  return result;
}

async function recordAnswer(user: Staff, q: string): Promise<{ result: Answer; studentIds: string[] } | null> {
  const R = await import('../studentRecords/service');
  if (!R.recordsAvailable()) return null;
  const s = await R.getStudentRec(q);
  if (!s || !(await R.canReadStudent(user, s))) return { result: { kind: 'none', text: 'No student with that Register Number in your records.' }, studentIds: [] };
  const full = await R.fullRecord(s);
  const p = full.profile, tabs = R.tabsFor(user);
  const v = (x: unknown) => (x === null || x === undefined || x === '' ? '—' : String(x));
  const lines: [string, string][] = [['Register No.', v(s.collegeId)], ['Name', s.fullName], ['Class', `${v(p.class?.cls)} ${v(p.class?.stream)} · Section ${v(p.class?.section)}`], ['Campus', v(p.class?.campus ?? p.admission?.campus)], ['Status', v(p.admission?.studentStatus)]];
  if (tabs.includes('personal')) lines.push(['Guardian', `${v(p.guardian?.name)} · ${R.maskPhone(user, p.guardian?.mobile)}`], ['Emergency', `${v(p.emergency?.name)} · ${R.maskPhone(user, p.emergency?.number)}`]);
  if (tabs.includes('admission')) lines.push(['Admission', `${v(p.admission?.admissionDate)} · ${v(p.admission?.track)} · ${v(p.admission?.mode)}`]);
  if (tabs.includes('hostel')) lines.push(['Hostel', `${v(p.hostel?.residential)} · ${v(p.hostel?.hostelName)} room ${v(p.hostel?.room)}`]);
  if (tabs.includes('attendance') && full.attendance.length) { const a = full.attendance; lines.push(['Attendance', `${Math.round(((a.filter((x) => x.status === 'Present' || x.status === 'Late').length + a.filter((x) => x.status === 'Half Day').length * 0.5) / a.length) * 1000) / 10}% over ${a.length} days`]); }
  if (tabs.includes('ipe')) { const last = full.results.filter((r) => r.row).sort((a, b) => (a.exam?.date ?? '').localeCompare(b.exam?.date ?? '')).at(-1); if (last) lines.push(['Last exam', `${last.exam?.name}: ${last.row!.pct}% (rank ${last.row!.rank})`]); }
  if (tabs.includes('fees')) lines.push(['Fees', `${full.fees.status} · paid ₹${full.fees.paid.toLocaleString('en-IN')} · pending ₹${full.fees.pending.toLocaleString('en-IN')}`]);
  return { result: { kind: 'record', text: `${s.fullName} (${s.collegeId})`, lines, href: `/crm/students/${s.collegeId}` }, studentIds: [s.id] };
}

export async function recentQueries(user: Staff, limit = 30) {
  if (!canSeeAudit(user)) return [];
  const rows = await aiQueryAudit.list(getRecordStore());
  return rows.map((r) => r.data).sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
}
