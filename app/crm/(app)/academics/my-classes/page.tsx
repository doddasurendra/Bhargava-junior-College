import Link from 'next/link';
import { Empty, Panel } from '@/components/crm/ui';
import { requireStaff } from '@/lib/crm/auth';
import { can } from '@/lib/crm/permissions';
import { doubtInbox } from '@/lib/school/academics';
import { leaveQueue } from '@/lib/school/backoffice';
import { teacherDay } from './data';

export const metadata = { title: 'My Dashboard' };
export const dynamic = 'force-dynamic';

export default async function MyClassesPage() {
  const user = await requireStaff('attendance.mark');
  const [{ mine, batchName, todays }, doubts, leave] = await Promise.all([
    teacherDay(user),
    can(user, 'doubts.answer') ? doubtInbox(user) : Promise.resolve([]),
    leaveQueue(user),
  ]);
  const pendingLeave = leave.filter((l) => l.status === 'pending').length;
  const tasks = [
    { n: todays.length, label: `period${todays.length === 1 ? '' : 's'} today: take attendance`, href: '/crm/academics/my-classes/attendance' },
    { n: doubts.length, label: `open doubt${doubts.length === 1 ? '' : 's'} to answer`, href: '/crm/academics/my-classes/doubts' },
    { n: pendingLeave, label: `student leave application${pendingLeave === 1 ? '' : 's'} waiting`, href: '/crm/homework' },
  ].filter((t) => t.n > 0);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-3xl text-heading">My Dashboard</h1>
        <p className="text-sm text-muted">Today’s periods and what is waiting for you.</p>
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <Panel title="Today">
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
        <Panel title="Pending tasks">
          {tasks.length === 0 ? <Empty>Nothing waiting. Well done.</Empty> : (
            <ul className="space-y-2 text-sm" data-testid="pending-tasks">
              {tasks.map((t) => (
                <li key={t.href}><Link href={t.href} className="flex items-center justify-between gap-2 rounded-lg bg-bg px-3 py-2 hover:underline"><span><b className="font-mono">{t.n}</b> {t.label}</span><span aria-hidden>→</span></Link></li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
      <Panel title="My batches">
        {mine.length === 0 ? <Empty>You are not on any timetable yet. The academic coordinator adds you.</Empty> : (
          <ul className="space-y-1 text-sm">
            {mine.map((id) => <li key={id}><Link href={`/crm/academics/batch/${id}`} className="font-medium text-heading underline">{batchName.get(id) ?? 'Batch'}</Link></li>)}
          </ul>
        )}
      </Panel>
      <p className="text-sm"><Link href="/crm/academics/my-classes/timetable" className="underline">Weekly timetable</Link> · <Link href="/crm/leave" className="underline">Leave requests</Link> · <Link href="/crm/notices" className="underline">Notices</Link></p>
    </div>
  );
}
