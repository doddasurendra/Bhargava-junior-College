import Link from 'next/link';
import { Empty, Panel } from '@/components/crm/ui';
import { requireStaff } from '@/lib/crm/auth';
import { teacherDay } from '../data';

export const metadata = { title: 'Attendance' };
export const dynamic = 'force-dynamic';

/** Attendance for the teacher's own sections: the register itself is on each batch page (unchanged). */
export default async function MyAttendancePage() {
  const user = await requireStaff('attendance.mark');
  const { mine, batchName, todays } = await teacherDay(user);
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-3xl text-heading">Attendance</h1>
        <p className="text-sm text-muted">Open a section to mark Present, Absent, Late or On leave and save the register.</p>
      </div>
      <Panel title="Today’s periods">
        {todays.length === 0 ? <Empty>No periods today.</Empty> : (
          <ul className="space-y-2 text-sm">
            {todays.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2 rounded-lg bg-bg px-3 py-2">
                <span><span className="font-mono">{p.start}–{p.end}</span> · {p.subject} · {batchName.get(p.batchId)}</span>
                <Link href={`/crm/academics/batch/${p.batchId}`} className="text-xs font-semibold text-maroon underline dark:text-gold">Take attendance</Link>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Panel title="My sections">
        {mine.length === 0 ? <Empty>You are not on any timetable yet. The academic coordinator adds you.</Empty> : (
          <ul className="space-y-2 text-sm">
            {mine.map((id) => (
              <li key={id} className="flex items-center justify-between gap-2 rounded-lg bg-bg px-3 py-2">
                <span className="font-medium text-heading">{batchName.get(id) ?? 'Batch'}</span>
                <Link href={`/crm/academics/batch/${id}`} className="text-xs font-semibold text-maroon underline dark:text-gold">Attendance register</Link>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <p className="text-sm text-muted">Need a file? <Link href="/crm/exports" className="underline">Export my sections’ attendance</Link>.</p>
    </div>
  );
}
