import Link from 'next/link';
import { Empty, Panel } from '@/components/crm/ui';
import { ApprovalBadge } from '@/components/crm/recordBits';
import { requireStaff } from '@/lib/crm/auth';
import { globalSearch } from '@/lib/studentRecords/extras';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Search' };

/** Search everywhere (the box in the CRM header): students by name, register no., application no. or phone; enquiries for admissions roles. */
export default async function SearchPage({ searchParams }: { searchParams: { q?: string } }) {
  const user = await requireStaff();
  const q = (searchParams.q ?? '').slice(0, 60);
  const r = await globalSearch(user, q);
  return (
    <div className="space-y-4">
      <h1 className="font-display text-3xl text-heading">Search</h1>
      <form method="get" role="search"><input name="q" defaultValue={q} autoFocus placeholder="Name, register no., application no. or phone" className="input w-full max-w-xl" aria-label="Search" /></form>
      {q.length < 2 ? <Empty>Type at least 2 characters.</Empty> : (
        <>
          <Panel title={`Students (${r.students.length})`}>
            {r.students.length === 0 ? <Empty>No student matches.</Empty> : (
              <table className="table-base text-sm" data-testid="search-students"><thead><tr><th>Register No.</th><th>Name</th><th>Class</th><th>Campus</th><th>Approval</th></tr></thead>
                <tbody>{r.students.map((s) => <tr key={s.collegeId}><td><Link href={`/crm/students/${s.collegeId}`} className="font-mono underline">{s.collegeId}</Link></td><td>{s.name}{s.isTest ? ' (test)' : ''}</td><td>{s.cls}</td><td>{s.campus}</td><td><ApprovalBadge status={s.approval} /></td></tr>)}</tbody></table>
            )}
          </Panel>
          {r.leads.length > 0 && (
            <Panel title={`Enquiries (${r.leads.length})`}>
              <ul className="text-sm">{r.leads.map((l) => <li key={l.id}><Link href={`/crm/leads/${l.id}`} className="underline">{l.name}</Link> <span className="text-xs text-muted">{l.status}</span></li>)}</ul>
            </Panel>
          )}
        </>
      )}
    </div>
  );
}
