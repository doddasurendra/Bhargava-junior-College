import Link from 'next/link';
import { Panel } from '@/components/crm/ui';
import { requireStaff } from '@/lib/crm/auth';
import { ROLE_LABELS } from '@/lib/crm/types';
import { homeFor } from '@/lib/crm/home';

export const metadata = { title: 'No access' };
export const dynamic = 'force-dynamic';

export default async function ForbiddenPage({ searchParams }: { searchParams: { unavailable?: string } }) {
  const user = await requireStaff();
  const role = user.roles[0];
  if (searchParams.unavailable) {
    return (
      <div className="max-w-xl space-y-4" data-testid="page-unavailable">
        <h1 className="font-display text-3xl text-heading">This page isn’t available</h1>
        <Panel title="Not part of your role">
          <p className="text-sm">You are signed in as <b>{user.fullName}</b> ({role ? ROLE_LABELS[role] : 'staff'}). This page is not used by your role, so it is switched off for you.</p>
          <Link href={homeFor(role)} className="btn-outline mt-3 inline-block text-xs">Back to my dashboard</Link>
        </Panel>
      </div>
    );
  }
  return (
    <div className="max-w-xl space-y-4">
      <h1 className="font-display text-3xl text-heading">No access</h1>
      <Panel title="This page is not part of your role">
        <p className="text-sm">
          You are signed in as <b>{user.fullName}</b> ({role ? ROLE_LABELS[role] : 'staff'}). This page belongs to another role or department, so it is not shown to you.
        </p>
        <p className="mt-2 text-sm text-muted">If you need it for your work, ask the Super Admin to change your role or permissions. Every access attempt is checked on the server.</p>
        <Link href="/crm" className="btn-outline mt-3 inline-block text-xs">Back to my dashboard</Link>
      </Panel>
    </div>
  );
}
