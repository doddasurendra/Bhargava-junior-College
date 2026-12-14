import Link from 'next/link';
import { decideStudentLeaveAction } from '@/app/crm/backoffice-actions';
import { QuickForm } from '@/components/crm/QuickForm';
import { Empty, Panel } from '@/components/crm/ui';
import { requireStaff } from '@/lib/crm/auth';
import { addDays, formatDate, todayIST } from '@/lib/dates';
import { batchRegisters } from '@/lib/school/academics';
import { leaveQueue } from '@/lib/school/backoffice';
import { allBatches, studentsById } from '@/lib/school/common';
import { attendanceSummary } from '@/lib/school/logic';

export const metadata = { title: 'Class Teacher' };
export const dynamic = 'force-dynamic';

const SHORTAGE = 75;

/** A class teacher's own sections: overview, attendance shortage list and leave approvals (existing data and actions). */
export default async function ClassTeacherPage() {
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
    </div>
  );
}
