import Link from 'next/link';
import { requireStudent } from '@/lib/app/portal';
import { getLang } from '@/lib/i18n-server';
import { ttAll } from '@/lib/teaching/i18n';
import { istLabel } from '@/lib/teaching/logic';
import { studentDpps } from '@/lib/teaching/service';

export const metadata = { title: 'Daily Practice Papers (DPPs)' };
export const dynamic = 'force-dynamic';

/** DPPs published to this student: due time, Start / Continue, and the score once submitted. */
export default async function DppsPage() {
  const { p } = await requireStudent();
  const t = ttAll(getLang());
  const list = await studentDpps(p.studentId);
  const open = list.filter((d) => d.status === 'todo' || d.status === 'started');
  const past = list.filter((d) => d.status === 'submitted' || d.status === 'missed').reverse();
  const row = (d: (typeof list)[number]) => (
    <li key={d.id} className="card p-3 text-sm" data-testid="dpp-row">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold text-heading">{d.title}</p>
          <p className="text-xs text-muted">{d.subject}{d.chapter ? ` · ${d.chapter}` : ''} · {d.questions} {t.questions}{d.timeLimitMin ? ` · ${d.timeLimitMin} min` : ''}</p>
          <p className="text-xs font-medium text-maroon dark:text-gold">{t.due}: {istLabel(d.dueAt)}</p>
        </div>
        {d.status === 'submitted' ? <Link href={`/app/dpp/${d.id}`} className="shrink-0 text-right text-xs"><span className="block font-mono text-base text-heading">{d.score ? `${d.score.score}/${d.score.max}` : '✓'}</span>{t.submitted}</Link>
          : d.status === 'missed' ? <Link href={`/app/dpp/${d.id}`} className="shrink-0 text-xs text-muted">{t.missed}</Link>
          : <Link href={`/app/dpp/${d.id}`} className="btn-primary shrink-0 px-4 py-2" data-testid="dpp-open">{d.status === 'started' ? t.continue : t.start}</Link>}
      </div>
    </li>
  );
  return (
    <div className="space-y-4">
      <h1 className="font-display text-2xl text-heading">{t.dpps}</h1>
      {list.length === 0 && <p className="card p-4 text-sm text-muted">{t.noDpps}</p>}
      {open.length > 0 && <ul className="space-y-2">{open.map(row)}</ul>}
      {past.length > 0 && <ul className="space-y-2 opacity-90">{past.map(row)}</ul>}
      <Link href="/app/practice" className="block text-sm underline">{t.extraPractice}</Link>
    </div>
  );
}
