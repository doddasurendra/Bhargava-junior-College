import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActionForm, Submit } from '@/components/crm/forms';
import { Empty, Panel } from '@/components/crm/ui';
import { decideCorrectionAction } from '@/app/crm/records-actions';
import { requireStaff } from '@/lib/crm/auth';
import { todayIST, addDays } from '@/lib/dates';
import { getRecordStore } from '@/lib/records';
import { completeness, dataChecks, withAutoFields } from '@/lib/studentRecords/calc';
import { srCorrections, srDocuments, srResults } from '@/lib/studentRecords/collections';
import * as R from '@/lib/studentRecords/service';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Student data checks' };

/** CRM → Students → Data checks (prompt §6, §7.14, §7.15): shown to the admin office, never changed silently. */
export default async function ChecksPage({ searchParams }: { searchParams: { kind?: string } }) {
  const user = await requireStaff();
  if (!R.canImport(user)) notFound();
  const [students, pays, settings, docs, results, corrections] = await Promise.all([R.listStudents(), R.allPayments(), R.feeSettings(), srDocuments.list(getRecordStore(), { limit: 20000 }), srResults.list(getRecordStore(), { limit: 20000 }), srCorrections.list(getRecordStore(), { k2: 'open' })]);
  const exams = new Map((await R.examsList()).map((e) => [e.examId, e]));
  const today = todayIST();
  const rows = students.map((s) => {
    const over = results.filter((r) => r.data.studentId === s.id).flatMap((r) => { const max = exams.get(r.data.examId)?.maxPerSubject ?? 100; return Object.entries(r.data.marks).filter(([, v]) => typeof v === 'number' && v > max).map(([k, v]) => `${r.data.examId} ${k} ${v} > ${max}`); });
    return { key: s.collegeId ?? s.id, profile: withAutoFields(R.effectiveProfile(s)), payments: pays.filter((p) => p.studentId === s.id || p.leadId === s.leadId), maxMarkIssues: over };
  });
  const issues = dataChecks(rows, today, settings.termDates);
  const kinds = [...new Set(issues.map((i) => i.kind))];
  const list = searchParams.kind ? issues.filter((i) => i.kind === searchParams.kind) : issues;
  const stale = docs.filter((d) => ['Submitted – pending verification', 'Pending'].includes(d.data.status) && d.updatedAt.slice(0, 10) <= addDays(today, -7));
  const avg = rows.length ? Math.round(rows.reduce((a, r) => a + completeness(r.profile).pct, 0) / rows.length) : 100;
  const incomplete = rows.filter((r) => completeness(r.profile).pct < 100).length;
  const byId = new Map(students.map((s) => [s.id, s]));

  return (
    <div className="space-y-4">
      <Link href="/crm/students" className="text-sm text-muted underline">← Students</Link>
      <h1 className="font-display text-3xl text-heading">Data checks</h1>
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-line bg-surface p-3"><p className="font-mono text-2xl text-heading" data-testid="checks-total">{issues.length}</p><p className="text-xs text-muted">issues found</p></div>
        <div className="rounded-2xl border border-line bg-surface p-3"><p className="font-mono text-2xl text-heading">{avg}%</p><p className="text-xs text-muted">average record completeness</p></div>
        <div className="rounded-2xl border border-line bg-surface p-3"><p className="font-mono text-2xl text-heading">{incomplete}</p><p className="text-xs text-muted">students with missing details</p></div>
        <div className="rounded-2xl border border-line bg-surface p-3"><p className="font-mono text-2xl text-heading">{stale.length}</p><p className="text-xs text-muted">documents pending &gt; 7 days</p></div>
      </div>
      <p className="text-sm text-muted">Nothing here is changed automatically. Open the student and correct the record, or confirm the value is right.</p>
      <div className="flex flex-wrap gap-1 text-xs">
        <Link href="/crm/students/checks" className={`rounded-full border px-2 py-0.5 ${!searchParams.kind ? 'bg-navy text-white' : 'border-line'}`}>All ({issues.length})</Link>
        {kinds.map((k) => <Link key={k} href={`/crm/students/checks?kind=${encodeURIComponent(k)}`} className={`rounded-full border px-2 py-0.5 ${searchParams.kind === k ? 'bg-navy text-white' : 'border-line'}`}>{k} ({issues.filter((i) => i.kind === k).length})</Link>)}
      </div>
      {list.length === 0 ? <Empty>No issues.</Empty> : (
        <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
          <table className="table-base text-xs" data-testid="checks-table"><thead><tr><th>Student</th><th>Name</th><th>Check</th><th>Detail</th></tr></thead>
            <tbody>{list.map((i, n) => <tr key={n}><td><Link href={`/crm/students/${i.studentKey}`} className="font-mono underline">{i.studentKey}</Link></td><td>{i.name}</td><td className="whitespace-nowrap font-semibold">{i.kind}</td><td>{i.detail}</td></tr>)}</tbody></table>
        </div>
      )}
      <Panel title={`Correction requests from students and parents (${corrections.length})`}>
        {corrections.length === 0 ? <Empty>None open.</Empty> : corrections.map((c) => (
          <div key={c.id} className="border-b border-line py-2 text-sm">
            <p><Link className="font-mono underline" href={`/crm/students/${byId.get(c.data.studentId)?.collegeId ?? c.data.studentId}`}>{byId.get(c.data.studentId)?.collegeId ?? c.data.studentId}</Link> · {c.data.field} · {c.data.by} · {c.data.at.slice(0, 10)}</p>
            <p className="text-muted">{c.data.message}</p>
            <ActionForm action={decideCorrectionAction} className="mt-1 flex flex-wrap gap-2"><input type="hidden" name="id" value={c.id} /><input name="reply" placeholder="Reply (optional)" className="input py-1 text-xs" /><select name="status" className="input py-1 text-xs"><option value="done">Corrected</option><option value="rejected">No change needed</option></select><Submit className="text-xs underline">Close</Submit></ActionForm>
          </div>
        ))}
      </Panel>
      {stale.length > 0 && (
        <Panel title="Documents pending verification for more than 7 days">
          <ul className="text-sm">{stale.map((d) => <li key={d.id}><Link className="font-mono underline" href={`/crm/students/${byId.get(d.data.studentId)?.collegeId}?tab=documents`}>{byId.get(d.data.studentId)?.collegeId}</Link> · {d.data.kind} · {d.data.status} since {d.updatedAt.slice(0, 10)}</li>)}</ul>
        </Panel>
      )}
    </div>
  );
}
