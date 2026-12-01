import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActionForm, Submit } from '@/components/crm/forms';
import { Empty } from '@/components/crm/ui';
import { purgeAction, purgeAllTestAction, restoreAction } from '@/app/crm/records-actions';
import { requireStaff } from '@/lib/crm/auth';
import * as R from '@/lib/studentRecords/service';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Recycle Bin' };

/** Soft-deleted students stay 30 days with Restore; permanent delete is Super Admin only, after a second confirmation. */
export default async function BinPage({ searchParams }: { searchParams: { moved?: string } }) {
  const user = await requireStaff();
  if (!R.canDelete(user)) notFound();
  const rows = await R.listStudents({ deleted: true });
  const days = (d: string) => Math.max(0, 30 - Math.floor((Date.now() - new Date(d).getTime()) / 86_400_000));
  return (
    <div className="space-y-4">
      <Link href="/crm/students" className="text-sm text-muted underline">← Students</Link>
      <h1 className="font-display text-3xl text-heading">Recycle Bin</h1>
      {searchParams.moved && <p role="status" className="rounded-xl bg-green-50 px-3 py-2 text-sm text-green-900">The student was moved to the Recycle Bin.</p>}
      {R.canPurge(user) && (
        <details className="rounded-2xl border border-maroon/40 bg-surface p-3" data-testid="purge-all-test"><summary className="cursor-pointer text-sm font-semibold text-maroon dark:text-gold">Delete all test data…</summary>
          <p className="mt-1 text-xs text-muted">Permanently removes every student marked Test (and BJC-TEST- IDs) with all linked data, plus test sign-ups. Real students are never touched.</p>
          <ActionForm action={purgeAllTestAction} className="mt-2 flex flex-wrap gap-2"><input name="confirm" required placeholder="Type DELETE ALL TEST DATA" className="input py-1.5 text-sm" /><Submit className="btn-outline py-1.5 text-sm text-maroon">Delete all test data</Submit></ActionForm>
        </details>
      )}
      <p className="text-sm text-muted">Deleted students are hidden everywhere for 30 days and can be restored with all their data. After 30 days the Super Admin may delete them permanently.</p>
      {rows.length === 0 ? <Empty>The Recycle Bin is empty.</Empty> : (
        <table className="table-base text-sm" data-testid="bin-table">
          <thead><tr><th>Student ID</th><th>Name</th><th>Deleted</th><th>Reason</th><th>Days left</th><th></th></tr></thead>
          <tbody>{rows.map((s) => (
            <tr key={s.id}>
              <td className="font-mono">{s.collegeId}</td><td>{s.fullName}</td><td>{s.deletedAt?.slice(0, 10)}</td><td>{s.deleteReason ?? '—'}</td><td>{days(s.deletedAt!)}</td>
              <td className="space-y-1">
                <ActionForm action={restoreAction} quiet><input type="hidden" name="studentId" value={s.id} /><Submit className="text-sm underline">Restore</Submit></ActionForm>
                {R.canPurge(user) && (
                  <details><summary className="cursor-pointer text-xs text-maroon underline">Delete permanently…</summary>
                    <ActionForm action={purgeAction} className="mt-1 space-y-1">
                      <input type="hidden" name="studentId" value={s.id} />
                      <input name="typed" required placeholder={`Type ${s.collegeId}`} className="input py-1 text-xs font-mono" />
                      <input name="confirm" required placeholder="Type DELETE FOREVER" className="input py-1 text-xs" />
                      <Submit className="text-xs text-maroon underline">Delete permanently</Submit>
                    </ActionForm>
                  </details>
                )}
              </td>
            </tr>
          ))}</tbody>
        </table>
      )}
    </div>
  );
}
