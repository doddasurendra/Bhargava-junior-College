import Link from 'next/link';
import { Empty, Panel } from '@/components/crm/ui';
import { TYPE_LABEL } from '@/components/teaching/MaterialForm';
import { requireStaff } from '@/lib/crm/auth';
import { auditTrail, isHead, teacherMaterials } from '@/lib/teaching/service';
import { istLabel } from '@/lib/teaching/logic';
import { statusPill } from '@/components/teaching/StatusPill';

export const metadata = { title: 'Notes & Study Material' };
export const dynamic = 'force-dynamic';


/** The teacher's notes, PPTs, PDFs, videos, formula sheets and assignments (the principal / coordinator: everyone's). */
export default async function MaterialsPage({ searchParams }: { searchParams: { deleted?: string } }) {
  const user = await requireStaff('materials.upload');
  const [items, log] = await Promise.all([teacherMaterials(user), isHead(user) ? auditTrail(user, undefined, 30) : Promise.resolve([])]);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl text-heading">Notes & Study Material</h1>
          <p className="text-sm text-muted">Students in the sections you choose see an item the moment you publish it (or at the scheduled time). Drafts stay with you.</p>
        </div>
        <Link href="/crm/materials/new" className="btn-primary px-4 py-2" data-testid="upload-material">Upload material</Link>
      </div>
      {searchParams.deleted && <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-200">Deleted.</p>}
      <Panel title={`${isHead(user) ? 'All material' : 'My material'} (${items.length})`}>
        {items.length === 0 ? <Empty>Nothing yet. Tap Upload material to share notes with your sections.</Empty> : (
          <ul className="-my-2 divide-y divide-line">
            {items.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <div className="min-w-0">
                  <Link href={`/crm/materials/${m.id}`} className="font-semibold text-heading hover:underline">{m.title}</Link>
                  <p className="text-xs text-muted">{TYPE_LABEL[m.type]} · {m.subject}{m.chapter ? ` · ${m.chapter}` : ''} · {m.sections.join(', ') || `${m.target.studentIds.length} student(s)`}</p>
                </div>
                <div className="flex items-center gap-3">
                  {statusPill(m)}
                  {m.live && <span className="text-xs text-muted" data-testid="seen-count">Seen by {m.seen} of {m.audience}</span>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      {log.length > 0 && (
        <Panel title="Publishing log (notes, DPPs, results)">
          <ul className="space-y-1 text-xs">{log.map((l, i) => <li key={i}><span className="font-mono">{istLabel(l.at)}</span> · {l.action.replace('_', ' ')} · {l.kind} · <span className="font-medium">{l.title}</span> → {l.to || '–'}</li>)}</ul>
        </Panel>
      )}
    </div>
  );
}
