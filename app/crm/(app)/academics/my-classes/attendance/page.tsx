import Link from 'next/link';
import { AttendanceForm } from '@/components/crm/AttendanceForm';
import { Empty, Panel } from '@/components/crm/ui';
import { requireStaff } from '@/lib/crm/auth';
import { addDays, formatDate, todayIST, weekday } from '@/lib/dates';
import { batches } from '@/lib/records/collections';
import { CORRECTION_DAYS, batchRegisters } from '@/lib/school/academics';
import { subjectRegister } from '@/lib/school/attendanceTools';
import { store, studentsById } from '@/lib/school/common';
import { can } from '@/lib/crm/permissions';
import { teacherDay } from '../data';

export const metadata = { title: 'Attendance' };
export const dynamic = 'force-dynamic';

/**
 * Pick section + date + period → the class list (photo, name, register number) → Present / Absent / Late / Half day
 * (everyone Present to start) → Save. Only the teacher's own sections and periods. An Absent sends the parent alert.
 */
export default async function MyAttendancePage({ searchParams }: { searchParams: { batch?: string; date?: string; period?: string } }) {
  const user = await requireStaff('attendance.mark');
  const { tt, mine, batchName, todays } = await teacherDay(user);
  const today = todayIST();
  const date = searchParams.date && /^\d{4}-\d{2}-\d{2}$/.test(searchParams.date) && searchParams.date <= today ? searchParams.date : today;
  const batchId = mine.includes(searchParams.batch ?? '') ? searchParams.batch! : todays[0]?.batchId ?? mine[0] ?? null;
  const b = batchId ? await batches.get(store(), batchId) : null;
  // periods: this teacher's periods in this section on that weekday; the class teacher also takes the whole-day register
  const periods = tt.filter((p) => p.batchId === batchId && p.day === weekday(date)).sort((x, y) => x.start.localeCompare(y.start));
  const subjectsHere = [...new Set(tt.filter((p) => p.batchId === batchId).map((p) => p.subject))];
  const options = [...(b?.data.classTeacherId === user.id || !subjectsHere.length ? [{ v: 'day', l: 'Whole day (class register)' }] : []), ...periods.map((p) => ({ v: p.subject, l: `${p.start}–${p.end} · ${p.subject}` })), ...subjectsHere.filter((s) => !periods.some((p) => p.subject === s)).map((s) => ({ v: s, l: `${s} (extra period)` }))];
  const period = options.some((o) => o.v === searchParams.period) ? searchParams.period! : options[0]?.v ?? 'day';
  const subject = period === 'day' ? null : period;
  const byId = await studentsById();
  const students = (b?.data.studentIds ?? []).map((sid) => ({ id: sid, name: byId.get(sid)?.fullName ?? 'Student', collegeId: byId.get(sid)?.collegeId ?? null })).sort((x, y) => x.name.localeCompare(y.name));
  const reg = b && !subject ? (await batchRegisters(b.id, date, date))[0] ?? null : null;
  const sreg = b && subject ? await subjectRegister(b.id, date, subject) : null;
  const existing = (subject ? sreg : reg) as { marks: Record<string, string>; remarks?: Record<string, string> } | null;
  const needsReason = !!existing && date < addDays(today, -CORRECTION_DAYS) && !can(user, 'academics.manage');
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-3xl text-heading">Attendance</h1>
        <p className="text-sm text-muted">Everyone starts Present: tap to change, then Save. Absent sends the parent an alert.</p>
      </div>
      {mine.length === 0 ? <Empty>You are not on any timetable yet. The academic coordinator adds you.</Empty> : (
        <>
          <form method="get" className="card flex flex-wrap items-end gap-2 p-3" data-testid="attendance-picker">
            <label className="block"><span className="label">Section</span><select name="batch" defaultValue={batchId ?? ''} className="input">{mine.map((id) => <option key={id} value={id}>{batchName.get(id) ?? 'Section'}</option>)}</select></label>
            <label className="block"><span className="label">Date</span><input type="date" name="date" defaultValue={date} max={today} className="input" /></label>
            <label className="block"><span className="label">Period</span><select name="period" defaultValue={period} className="input">{options.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}</select></label>
            <button className="btn-primary py-2">Open list</button>
          </form>
          {b && (
            <Panel title={`${b.data.name} · ${subject ?? 'whole day'} · ${formatDate(date)}${existing ? ' · saved' : ''}`}>
              {students.length === 0 ? <Empty>No students in this section yet.</Empty> : (
                <AttendanceForm key={`${b.id}:${date}:${period}`} batchId={b.id} date={date} today={today} students={students} subject={subject} photos needsReason={needsReason} existing={existing?.marks ?? {}} existingRemarks={existing?.remarks ?? {}} />
              )}
            </Panel>
          )}
        </>
      )}
      <p className="text-sm text-muted">Need a file? <Link href="/crm/exports" className="underline">Export my sections’ attendance</Link>.</p>
    </div>
  );
}
