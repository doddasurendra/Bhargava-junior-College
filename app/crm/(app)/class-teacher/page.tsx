import Link from 'next/link';
import { decideStudentLeaveAction } from '@/app/crm/backoffice-actions';
import { QuickForm } from '@/components/crm/QuickForm';
import { Empty, Panel } from '@/components/crm/ui';
import { requireStaff } from '@/lib/crm/auth';
import { addDays, formatDate, todayIST } from '@/lib/dates';
import { batchRegisters, batchTests } from '@/lib/school/academics';
import { overallRemarksAction, sectionNoticeAction } from '@/app/crm/teaching-actions';
import { ActionForm, Submit } from '@/components/crm/forms';
import { overallRemarks } from '@/lib/teaching/marks';
import { leaveQueue } from '@/lib/school/backoffice';
import { allBatches, studentsById } from '@/lib/school/common';
import { attendanceSummary } from '@/lib/school/logic';

export const metadata = { title: 'Class Teacher' };
export const dynamic = 'force-dynamic';

const SHORTAGE = 75;

/** A class teacher's own sections: overview, attendance shortage list and leave approvals (existing data and actions). */
export default async function ClassTeacherPage({ searchParams }: { searchParams: { remarks?: string } }) {
  const user = await requireStaff('attendance.mark');
  const today = todayIST();
  const [batches, byId, leave] = await Promise.all([allBatches(), studentsById(), leaveQueue(user)]);
  const mine = batches.filter((b) => b.data.active && b.data.classTeacherId === user.id);
  if (mine.length === 0) {
    return (
      <div className="max-w-xl space-y-4">
        <h1 className="font-display text-3xl text-heading">Class Teacher</h1>
        <Panel title="No section yet"><p className="text-sm text-muted">You are not the class teacher of any section. The academic coordinator assigns class teachers on Batches & timetable.</p></Panel>
      </div>
    );
  }
  const sections = await Promise.all(mine.map(async (b) => {
    const regs = await batchRegisters(b.id, addDays(today, -30), today);
    const rows = b.data.studentIds.map((id) => ({ id, s: byId.get(id), a: attendanceSummary(regs, id) }));
    const known = rows.filter((r) => r.a.pct !== null);
    const avg = known.length ? Math.round(known.reduce((t, r) => t + (r.a.pct ?? 0), 0) / known.length) : null;
    return { b, rows, avg, short: rows.filter((r) => r.a.pct !== null && r.a.pct < SHORTAGE).sort((x, y) => (x.a.pct ?? 0) - (y.a.pct ?? 0)) };
  }));
  const sectionStudents = new Set(mine.flatMap((b) => b.data.studentIds));
  const myLeave = leave.filter((l) => sectionStudents.has(l.studentId));
  // report-card overall remarks: exams of my sections
  const exams = (await Promise.all(mine.map(async (b) => (await batchTests(b.id)).map((t) => ({ ...t, section: b.data.name }))))).flat().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 20);
  const exam = exams.find((e) => e.id === searchParams.remarks) ?? null;
  const overall = exam ? await overallRemarks(exam.id) : new Map<string, string>();
  const examBatch = exam ? mine.find((b) => b.id === exam.batchId) : null;

  return (
    <div className="max-w-4xl space-y-5">
      <div>
        <h1 className="font-display text-3xl text-heading">Class Teacher</h1>
        <p className="text-sm text-muted">Your section{mine.length > 1 ? 's' : ''}: attendance over the last 30 days and leave applications from parents.</p>
      </div>
      <Panel title="Section overview">
        <ul className="divide-y divide-line text-sm">
          {sections.map(({ b, rows, avg, short }) => (
            <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span><span className="font-medium text-heading">{b.data.name}</span> <span className="text-xs text-muted">· {rows.length} students · attendance {avg === null ? '–' : `${avg}%`} · {short.length} below {SHORTAGE}%</span></span>
              <Link href={`/crm/academics/batch/${b.id}`} className="text-xs font-semibold text-maroon underline dark:text-gold">Attendance register</Link>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title={`Attendance shortage (below ${SHORTAGE}%, last 30 days)`}>
        {sections.every((x) => x.short.length === 0) ? <Empty>No student is below {SHORTAGE}%.</Empty> : (
          <table className="w-full text-sm" data-testid="shortage-list">
            <thead><tr className="text-left text-xs text-muted"><th className="py-1">Student</th><th>Section</th><th>Attendance</th><th>Absent days</th></tr></thead>
            <tbody>
              {sections.flatMap(({ b, short }) => short.map((r) => (
                <tr key={`${b.id}-${r.id}`} className="border-t border-line">
                  <td className="py-1.5">{r.s?.fullName ?? 'Student'} <span className="font-mono text-xs text-muted">{r.s?.collegeId}</span></td>
                  <td>{b.data.name}</td>
                  <td className="font-mono">{r.a.pct}%</td>
                  <td className="font-mono">{r.a.absent}</td>
                </tr>
              )))}
            </tbody>
          </table>
        )}
      </Panel>
      <Panel title={`Leave approvals for my section (${myLeave.filter((l) => l.status === 'pending').length} pending)`}>
        {myLeave.length === 0 ? <Empty>No leave applications.</Empty> : (
          <ul className="divide-y divide-line text-sm">
            {myLeave.map((l) => (
              <li key={l.id} className="flex flex-wrap items-start justify-between gap-3 py-2">
                <div>
                  <p className="font-medium text-heading">{l.student?.fullName ?? 'Student'} <span className="font-mono text-xs text-muted">{l.student?.collegeId}</span></p>
                  <p className="text-xs text-muted">{formatDate(l.from, { day: 'numeric', month: 'short' })}{l.to !== l.from ? ` – ${formatDate(l.to, { day: 'numeric', month: 'short' })}` : ''} · {l.status}</p>
                  <p className="mt-1">{l.reason}</p>
                </div>
                {l.status === 'pending' && (
                  <div className="flex gap-2">
                    <QuickForm action={decideStudentLeaveAction} submit="Approve" cols={1} fields={[{ name: 'id', type: 'hidden', value: l.id }, { name: 'decision', type: 'hidden', value: 'approve' }]} />
                    <QuickForm action={decideStudentLeaveAction} submit="Reject" cols={1} fields={[{ name: 'id', type: 'hidden', value: l.id }, { name: 'decision', type: 'hidden', value: 'reject' }]} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Panel title="Section notice">
        <QuickForm action={sectionNoticeAction} submit="Post notice" cols={2} fields={[
          { name: 'batchId', label: 'Section', type: 'select', required: true, options: mine.map((b) => ({ value: b.id, label: b.data.name })) },
          { name: 'title', label: 'Title', type: 'text', required: true, maxLength: 140 },
          { name: 'body', label: 'Notice', type: 'textarea', required: true, wide: true, rows: 3, maxLength: 4000 },
        ]} />
        <p className="mt-2 text-xs text-muted">Students of the section see it in Notices with an app notification; parents see it in their Notices.</p>
      </Panel>

      <Panel title="Report card: overall remark">
        {exams.length === 0 ? <Empty>No exams for your section yet.</Empty> : (
          <>
            <form method="get" className="mb-3 flex flex-wrap items-end gap-2">
              <select name="remarks" defaultValue={exam?.id ?? ''} className="input"><option value="" disabled>Choose exam…</option>{exams.map((e) => <option key={e.id} value={e.id}>{e.title} · {e.section}</option>)}</select>
              <button className="btn-outline py-1.5 text-sm">Open</button>
            </form>
            {exam && examBatch && (
              <ActionForm action={overallRemarksAction} reset={false} className="space-y-2">
                <input type="hidden" name="testId" value={exam.id} />
                {examBatch.data.studentIds.map((sid) => (
                  <label key={sid} className="grid gap-1 text-sm sm:grid-cols-[14rem_1fr] sm:items-center">
                    <span>{byId.get(sid)?.fullName ?? 'Student'}</span>
                    <input name={`r:${sid}`} defaultValue={overall.get(sid) ?? ''} maxLength={500} className="input py-1 text-sm" aria-label={`Overall remark for ${byId.get(sid)?.fullName ?? 'student'}`} />
                  </label>
                ))}
                <Submit className="btn-primary py-1.5 text-sm">Save remarks</Submit>
                <p className="text-xs text-muted">Shown on the student’s report card once the exam’s results are published.</p>
              </ActionForm>
            )}
          </>
        )}
      </Panel>
    </div>
  );
}
