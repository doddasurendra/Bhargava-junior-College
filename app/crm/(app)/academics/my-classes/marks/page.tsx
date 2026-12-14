import Link from 'next/link';
import { Empty, Panel } from '@/components/crm/ui';
import { requireStaff } from '@/lib/crm/auth';
import { can } from '@/lib/crm/permissions';
import { formatDate } from '@/lib/dates';
import { batchTests } from '@/lib/school/academics';
import { teacherDay } from '../data';

export const metadata = { title: 'Marks & Exams' };
export const dynamic = 'force-dynamic';

/** Tests of the teacher's own sections: open one to enter marks (the test page is unchanged). */
export default async function MyMarksPage() {
  const user = await requireStaff('tests.manage');
  const { mine, batchName } = await teacherDay(user);
  const rows = (await Promise.all(mine.map(async (b) => (await batchTests(b)).map((t) => ({ ...t, batch: batchName.get(b) ?? 'Batch' }))))).flat().sort((a, b) => b.date.localeCompare(a.date));
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-3xl text-heading">Marks & Exams</h1>
        <p className="text-sm text-muted">Enter marks for your subjects and sections. Results reach students and parents once the exam cell publishes them.</p>
      </div>
      <Panel title={`Tests in my sections (${rows.length})`}>
        {rows.length === 0 ? <Empty>No tests yet. Create one from a section’s page.</Empty> : (
          <ul className="divide-y divide-line text-sm">
            {rows.slice(0, 80).map((t) => (
              <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span><span className="font-medium text-heading">{t.title}</span> <span className="text-xs text-muted">· {t.batch} · {formatDate(t.date, { day: 'numeric', month: 'short' })} · {t.mode} · {t.published ? 'results published' : 'not published'}</span></span>
                <Link href={`/crm/academics/test/${t.id}`} className="text-xs font-semibold text-maroon underline dark:text-gold">Enter marks / results</Link>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      {mine.length > 0 && (
        <Panel title="Create a test">
          <ul className="space-y-1 text-sm">{mine.map((id) => <li key={id}><Link href={`/crm/academics/batch/${id}`} className="underline">{batchName.get(id) ?? 'Batch'}</Link></li>)}</ul>
        </Panel>
      )}
      <p className="text-sm">
        {can(user, 'ob.teach') && <><Link href="/crm/exams" className="underline">Closed-book exams</Link> · </>}
        {can(user, 'openbook.manage') && <><Link href="/crm/open-book" className="underline">Open-book assignments & marks</Link> · </>}
        <Link href="/crm/analytics" className="underline">Marks and attendance charts</Link>
      </p>
    </div>
  );
}
