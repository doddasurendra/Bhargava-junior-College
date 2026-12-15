import Link from 'next/link';
import { requireStudent } from '@/lib/app/portal';
import { formatDate, todayIST } from '@/lib/dates';
import { getLang } from '@/lib/i18n-server';
import { batchMaterials } from '@/lib/school/academics';
import { batchOf } from '@/lib/school/common';
import { ttAll } from '@/lib/teaching/i18n';
import { istLabel } from '@/lib/teaching/logic';
import { studentMaterials } from '@/lib/teaching/service';

export const metadata = { title: 'Notes & Study Material' };
export const dynamic = 'force-dynamic';
const TYPE: Record<string, string> = { notes: 'Notes', ppt: 'PPT', pdf: 'PDF', video: 'Video', formula: 'Formula sheet', assignment: 'Assignment' };
const OLD: Record<string, string> = { notes: 'Notes', dpp: 'DPPs', assignment: 'Assignments', recording: 'Recorded classes', live: 'Live classes' };

/** What teachers published for this student (their section, stream or them by name), newest first; plus older batch links. */
export default async function StudyPage() {
  const { p } = await requireStudent();
  const t = ttAll(getLang());
  const [items, b] = await Promise.all([studentMaterials(p.studentId), batchOf(p.studentId)]);
  const older = b ? await batchMaterials(b.id) : [];
  const subjects = [...new Set(items.map((i) => i.subject))];
  const today = todayIST();
  const due = older.filter((m) => m.dueDate && m.dueDate >= today).sort((a, c) => a.dueDate!.localeCompare(c.dueDate!));
  return (
    <div className="space-y-4">
      <h1 className="font-display text-2xl text-heading">{t.notes}</h1>
      {items.length === 0 && older.length === 0 && <p className="card p-4 text-sm text-muted">{t.noNotes}</p>}
      {subjects.map((s) => (
        <section key={s} className="card p-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">{s}</p>
          <ul className="mt-1 divide-y divide-line" data-testid="material-list">
            {items.filter((i) => i.subject === s).map((i) => (
              <li key={i.id} className="py-2">
                <Link href={`/app/study/${i.id}`} className="block">
                  <span className="font-medium text-heading">{!i.seen && <span className="mr-1 rounded-full bg-maroon px-1.5 py-0.5 text-[10px] font-bold text-white">{t.newBadge}</span>}{i.title}</span>
                  <span className="block text-xs text-muted">{TYPE[i.type]}{i.chapter ? ` · ${i.chapter}` : ''} · {istLabel(i.at)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {due.length > 0 && (
        <section className="card p-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">Planner: due next</p>
          <ul className="mt-1 text-sm">{due.slice(0, 6).map((m) => <li key={m.id}><span className="font-mono">{formatDate(m.dueDate!, { day: 'numeric', month: 'short' })}</span> {m.title} · {m.subject}</li>)}</ul>
        </section>
      )}
      {Object.keys(OLD).map((k) => {
        const list = older.filter((m) => m.kind === k);
        if (!list.length) return null;
        return (
          <section key={k} className="card p-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">{OLD[k]}</p>
            <ul className="mt-1 space-y-1 text-sm">{list.map((m) => <li key={m.id}>{m.url ? <a href={m.url} target="_blank" rel="noopener noreferrer" className="font-medium text-heading underline">{m.title}</a> : <span className="font-medium text-heading">{m.title}</span>} <span className="text-xs text-muted">· {m.subject}</span></li>)}</ul>
          </section>
        );
      })}
    </div>
  );
}
