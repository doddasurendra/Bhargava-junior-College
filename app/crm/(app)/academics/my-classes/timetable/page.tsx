import Link from 'next/link';
import { Empty, Panel } from '@/components/crm/ui';
import { requireStaff } from '@/lib/crm/auth';
import { DAYS, teacherDay } from '../data';

export const metadata = { title: 'My Classes & Timetable' };
export const dynamic = 'force-dynamic';

export default async function MyTimetablePage() {
  const user = await requireStaff('attendance.mark');
  const { tt, mine, batchName } = await teacherDay(user);
  return (
    <div className="space-y-5">
      <h1 className="font-display text-3xl text-heading">My Classes & Timetable</h1>
      <Panel title="My batches">
        {mine.length === 0 ? <Empty>You are not on any timetable yet. The academic coordinator adds you.</Empty> : (
          <ul className="space-y-1 text-sm">
            {mine.map((id) => <li key={id}><Link href={`/crm/academics/batch/${id}`} className="font-medium text-heading underline">{batchName.get(id) ?? 'Batch'}</Link></li>)}
          </ul>
        )}
      </Panel>
      <Panel title="Weekly timetable">
        {tt.length === 0 ? <Empty>No periods.</Empty> : (
          <ul className="grid gap-1 text-sm sm:grid-cols-2 lg:grid-cols-3">
            {tt.map((p) => <li key={p.id} className="rounded-lg bg-bg px-3 py-1.5"><span className="font-mono">{DAYS[p.day]} {p.start}</span> · {p.subject} · {batchName.get(p.batchId)}</li>)}
          </ul>
        )}
      </Panel>
    </div>
  );
}
