import Link from 'next/link';
import { Empty, Panel } from '@/components/crm/ui';
import { statusPill } from '@/components/teaching/StatusPill';
import { requireStaff } from '@/lib/crm/auth';
import { can } from '@/lib/crm/permissions';
import { isBlockedFor } from '@/lib/crm/roleRoutes';
import { istLabel } from '@/lib/teaching/logic';
import { isHead, teacherDpps } from '@/lib/teaching/service';

export const metadata = { title: 'Daily Practice Papers (DPPs)' };
export const dynamic = 'force-dynamic';

/** The teacher's DPPs (principal / coordinator: everyone's) with submissions and averages. */
export default async function DppListPage({ searchParams }: { searchParams: { deleted?: string } }) {
  const user = await requireStaff('tests.manage');
  const list = await teacherDpps(user);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl text-heading">Daily Practice Papers (DPPs)</h1>
          <p className="text-sm text-muted">Publish a DPP and it appears in the student app with its due time and a Start button. MCQ and numerical answers are marked automatically.</p>
        </div>
        <Link href="/crm/dpp/new" className="btn-primary px-4 py-2" data-testid="create-dpp">Create DPP</Link>
      </div>
      {searchParams.deleted && <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-200">Deleted.</p>}
      <Panel title={`${isHead(user) ? 'All DPPs' : 'My DPPs'} (${list.length})`}>
        {list.length === 0 ? <Empty>No DPPs yet. Tap Create DPP.</Empty> : (
          <ul className="-my-2 divide-y divide-line">
            {list.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <div className="min-w-0">
                  <Link href={`/crm/dpp/${d.id}`} className="font-semibold text-heading hover:underline">{d.title}</Link>
                  <p className="text-xs text-muted">{d.subject}{d.chapter ? ` · ${d.chapter}` : ''} · {d.sections.join(', ') || `${d.target.studentIds.length} student(s)`} · due {istLabel(d.dueAt)}</p>
                </div>
                <div className="flex items-center gap-3 text-xs">
                  {statusPill(d)}
                  {(d.live || d.submitted > 0) && <span className="text-muted">{d.submitted}/{d.audience} submitted{d.avg !== null ? ` · avg ${d.avg}%` : ''}</span>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      {can(user, 'practice.view') && !isBlockedFor(user.roles[0], '/crm/practice') && <p className="text-sm text-muted">Question-bank practice by students: <Link href="/crm/practice" className="underline">practice reports</Link>.</p>}
    </div>
  );
}
