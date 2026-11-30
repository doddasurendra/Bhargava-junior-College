import { ActionForm, Submit } from '@/components/crm/forms';
import { decideConcessionAction } from '@/app/crm/records-actions';

export function ApprovalBadge({ status }: { status: 'pending' | 'approved' | 'rejected' }) {
  const tone = status === 'approved' ? 'bg-green-100 text-green-900' : status === 'pending' ? 'bg-amber-100 text-amber-900' : 'bg-red-100 text-red-900';
  return <span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${tone}`} data-testid="approval-badge">{status === 'approved' ? 'Approved' : status === 'pending' ? 'Pending approval' : 'Rejected'}</span>;
}

/** Principal / Management: concession requests waiting for a decision. */
export function ConcessionQueue({ rows, names }: { rows: { id: string; studentId: string; amount: number; reason: string; requestedBy: string; at: string }[]; names: Map<string, string> }) {
  return (
    <section className="rounded-2xl border border-gold bg-surface p-3 text-sm" data-testid="concession-queue">
      <h2 className="font-semibold text-heading">Concession requests waiting for your approval ({rows.length})</h2>
      <ul className="mt-2 divide-y divide-line">
        {rows.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span><b>{names.get(c.studentId) ?? c.studentId}</b> · ₹{c.amount.toLocaleString('en-IN')} · {c.reason} <span className="text-xs text-muted">({c.requestedBy}, {c.at.slice(0, 10)})</span></span>
            <span className="flex gap-2">
              <ActionForm action={decideConcessionAction} quiet className="flex gap-1"><input type="hidden" name="id" value={c.id} /><input type="hidden" name="approve" value="1" /><Submit className="rounded bg-green-700 px-2 py-1 text-xs font-semibold text-white">Approve</Submit></ActionForm>
              <ActionForm action={decideConcessionAction} quiet className="flex gap-1"><input type="hidden" name="id" value={c.id} /><input type="hidden" name="approve" value="0" /><input name="note" placeholder="Reason" className="input py-0.5 text-xs" /><Submit className="text-xs text-maroon underline">Reject</Submit></ActionForm>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
