import Link from 'next/link';
import { notFound } from 'next/navigation';
import { LiveRefresh } from '@/components/LiveRefresh';
import { Empty } from '@/components/crm/ui';
import { requireStaff } from '@/lib/crm/auth';
import { loginStatus } from '@/lib/studentRecords/extras';
import * as R from '@/lib/studentRecords/service';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Student logins' };

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');

/**
 * Student app logins at a glance (Admin Office, Admission Office, Super Admin): who has a login, its status, when the
 * password was set and the last sign-in. Passwords are never shown or stored readably; reset one on the student's page.
 */
export default async function StudentLogins({ searchParams: sp }: { searchParams: { show?: string; test?: string } }) {
  const user = await requireStaff();
  if (!R.canDelete(user)) notFound();
  await R.logAccess(user, null, 'view:student-logins');
  const all = (await loginStatus()).filter((r) => (sp.test === '1' ? r.isTest : !r.isTest));
  const rows = all.filter((r) => (sp.show === 'none' ? !r.hasLogin : sp.show === 'never' ? r.hasLogin && !r.signIns : sp.show === 'problem' ? r.locked || (r.status && r.status !== 'active') : true));
  const c = { login: all.filter((r) => r.hasLogin).length, signed: all.filter((r) => r.signIns > 0).length, none: all.filter((r) => !r.hasLogin).length, problem: all.filter((r) => r.locked || (r.status && r.status !== 'active')).length };
  const chip = (k: string | undefined, label: string) => <Link href={`/crm/students/logins?${new URLSearchParams({ ...(k ? { show: k } : {}), ...(sp.test ? { test: sp.test } : {}) })}`} className={`rounded-full border px-2.5 py-0.5 ${sp.show === k ? 'bg-navy text-white' : 'border-line'}`}>{label}</Link>;
  return (
    <div className="space-y-4">
      <LiveRefresh seconds={30} />
      <Link href="/crm/students" className="text-sm text-muted underline">← Students</Link>
      <h1 className="font-display text-3xl text-heading">Student logins</h1>
      <p className="text-sm text-muted">Students sign in to the app at <b>/app/login</b> (Student tab) with Register Number + Name + Password. Passwords are never shown here: to set or reset one, open the student and use <b>Student login → Set / reset password</b>.</p>
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-line bg-surface p-3"><p className="font-mono text-2xl text-heading" data-testid="logins-created">{c.login}/{all.length}</p><p className="text-xs text-muted">have a login</p></div>
        <div className="rounded-2xl border border-line bg-surface p-3"><p className="font-mono text-2xl text-heading" data-testid="logins-signed">{c.signed}</p><p className="text-xs text-muted">have signed in at least once</p></div>
        <div className="rounded-2xl border border-line bg-surface p-3"><p className="font-mono text-2xl text-heading">{c.none}</p><p className="text-xs text-muted">no login yet</p></div>
        <div className="rounded-2xl border border-line bg-surface p-3"><p className={`font-mono text-2xl ${c.problem ? 'text-maroon' : 'text-heading'}`}>{c.problem}</p><p className="text-xs text-muted">locked, blocked or disabled</p></div>
      </div>
      <div className="flex flex-wrap gap-1 text-xs">{chip(undefined, 'All')}{chip('none', 'No login yet')}{chip('never', 'Never signed in')}{chip('problem', 'Locked / blocked')}
        <Link href={`/crm/students/logins?${new URLSearchParams({ ...(sp.show ? { show: sp.show } : {}), ...(sp.test === '1' ? {} : { test: '1' }) })}`} className="ml-2 rounded-full border border-line px-2.5 py-0.5">{sp.test === '1' ? 'Show real students' : 'Show test students'}</Link>
      </div>
      {rows.length === 0 ? <Empty>No students here.</Empty> : (
        <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
          <table className="table-base min-w-[900px] text-[13px]" data-testid="logins-table">
            <thead><tr><th>Register No.</th><th>Student</th><th>Class</th><th>Campus</th><th>Login</th><th>Password set</th><th>Last sign-in</th><th className="text-right">Sign-ins</th><th></th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.id}>
                <td><Link href={`/crm/students/${r.collegeId}`} className="font-mono font-semibold text-heading hover:underline">{r.collegeId}</Link></td>
                <td>{r.name}</td><td>{r.cls}</td><td>{r.campus}</td>
                <td>{!r.hasLogin ? <span className="text-muted">No login</span> : r.locked ? <span className="font-semibold text-maroon">Locked (15 min)</span> : r.status !== 'active' ? <span className="font-semibold text-maroon">{r.status === 'blocked' ? 'Blocked by parent' : 'Disabled'}</span> : <span className="font-semibold text-green-800 dark:text-green-300">Active{r.mustChange ? ' · must change password' : ''}</span>}</td>
                <td className="text-xs">{when(r.passwordSetAt)}</td>
                <td className="text-xs">{when(r.lastSignIn)}</td>
                <td className="text-right font-mono">{r.signIns}</td>
                <td><Link href={`/crm/students/${r.collegeId}`} className="rounded border border-line px-1.5 py-0.5 text-xs hover:bg-bg">Set / reset</Link></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </div>
  );
}
