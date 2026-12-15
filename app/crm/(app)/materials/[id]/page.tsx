import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Panel } from '@/components/crm/ui';
import { MaterialForm } from '@/components/teaching/MaterialForm';
import { requireStaff } from '@/lib/crm/auth';
import { isoToIstLocal } from '@/lib/teaching/logic';
import { formData } from '@/lib/teaching/pageData';
import { auditTrail, getMaterialForStaff, isHead, teacherMaterials } from '@/lib/teaching/service';
import { statusPill } from '@/components/teaching/StatusPill';
import { StateButtons } from '../StateButtons';

export const metadata = { title: 'Material' };
export const dynamic = 'force-dynamic';

const SAVED: Record<string, string> = { publish: 'Published. Students in the chosen sections see it now.', schedule: 'Scheduled. Students see it at the time you chose.', draft: 'Saved as a draft. Students don’t see drafts.' };

export default async function MaterialPage({ params, searchParams }: { params: { id: string }; searchParams: { saved?: string } }) {
  const user = await requireStaff('materials.upload');
  const r = await getMaterialForStaff(user, params.id);
  if (!r) notFound();
  const [f, list, log] = await Promise.all([formData(user), teacherMaterials(user), auditTrail(user, r.id, 20)]);
  const m = list.find((x) => x.id === r.id)!;
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link href="/crm/materials" className="text-sm underline">← Notes & Study Material</Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-display text-3xl text-heading">{r.data.title}</h1>
        {statusPill(m)}
      </div>
      {searchParams.saved && SAVED[searchParams.saved] && <p role="status" data-testid="saved-banner" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-200">{SAVED[searchParams.saved]}</p>}
      <Panel title="Students">
        <p className="text-sm" data-testid="seen-count">{m.live ? <>Seen by <span className="font-semibold">{m.seen}</span> of {m.audience} students</> : `${m.audience} students will get it (${m.sections.join(', ') || 'individual students'}).`}</p>
        <div className="mt-3"><StateButtons kind="material" id={r.id} status={r.data.status} canDelete hidden={r.data.hidden} head={isHead(user)} /></div>
        {r.data.files.length > 0 && <ul className="mt-3 space-y-1 text-sm">{r.data.files.map((x) => <li key={x.key}><a className="underline" href={`/api/teaching/file?kind=material&id=${r.id}&key=${encodeURIComponent(x.key)}`} target="_blank" rel="noopener noreferrer">{x.name}</a></li>)}</ul>}
      </Panel>
      <Panel title="Edit, replace files, change who gets it">
        <MaterialForm sections={f.sections} subjects={f.subjects.includes(r.data.subject) ? f.subjects : [r.data.subject, ...f.subjects]} chapters={f.chapters} d={{ id: r.id, title: r.data.title, subject: r.data.subject, chapter: r.data.chapter, topic: r.data.topic, type: r.data.type, files: r.data.files, links: r.data.links, description: r.data.description ?? '', target: { batchIds: r.data.target.batchIds, studentIds: r.data.target.studentIds, stream: r.data.target.stream }, publishAt: r.data.publishAt ? isoToIstLocal(r.data.publishAt) : '' }} />
      </Panel>
      {log.length > 0 && <Panel title="History"><ul className="space-y-1 text-xs">{log.map((l, i) => <li key={i}>{new Date(l.at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} · {l.action} → {l.to}</li>)}</ul></Panel>}
    </div>
  );
}
