import Link from 'next/link';
import { notFound } from 'next/navigation';
import { LiveRefresh } from '@/components/LiveRefresh';
import { Empty, Panel } from '@/components/crm/ui';
import { requireStaff } from '@/lib/crm/auth';
import { hostelBoard, roomChanges } from '@/lib/studentRecords/extras';
import * as R from '@/lib/studentRecords/service';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Hostel beds' };

/** Bed-wise occupancy from the student records (hostel name → block → floor → room → bed), clashes, waitlist, room changes. */
export default async function HostelBeds({ searchParams }: { searchParams: { hostel?: string } }) {
  const user = await requireStaff();
  if (!R.canOpenRecords(user) || !R.tabsFor(user).includes('hostel')) notFound();
  const [{ beds, clashes, waitlisted }, changes] = await Promise.all([hostelBoard(), roomChanges()]);
  const hostels = [...new Set(beds.map((b) => b.hostel))];
  const list = searchParams.hostel ? beds.filter((b) => b.hostel === searchParams.hostel) : beds;
  const rooms = new Map<string, typeof beds>();
  for (const b of list) { const k = `${b.hostel} · ${b.block} · floor ${b.floor} · room ${b.room}`; rooms.set(k, [...(rooms.get(k) ?? []), b]); }
  return (
    <div className="space-y-4">
      <LiveRefresh seconds={30} />
      <Link href="/crm/students" className="text-sm text-muted underline">← Students</Link>
      <h1 className="font-display text-3xl text-heading">Hostel beds</h1>
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-line bg-surface p-3"><p className="font-mono text-2xl text-heading" data-testid="beds-occupied">{beds.length}</p><p className="text-xs text-muted">beds occupied</p></div>
        <div className="rounded-2xl border border-line bg-surface p-3"><p className="font-mono text-2xl text-heading">{rooms.size}</p><p className="text-xs text-muted">rooms in use{searchParams.hostel ? ' (this hostel)' : ''}</p></div>
        <div className="rounded-2xl border border-line bg-surface p-3"><p className="font-mono text-2xl text-heading">{waitlisted.length}</p><p className="text-xs text-muted">waitlisted</p></div>
        <div className="rounded-2xl border border-line bg-surface p-3"><p className={`font-mono text-2xl ${clashes.length ? 'text-maroon' : 'text-heading'}`}>{clashes.length}</p><p className="text-xs text-muted">bed clashes (two students, one bed)</p></div>
      </div>
      <div className="flex flex-wrap gap-1 text-xs">
        <Link href="/crm/students/hostel" className={`rounded-full border px-2 py-0.5 ${!searchParams.hostel ? 'bg-navy text-white' : 'border-line'}`}>All hostels</Link>
        {hostels.map((h) => <Link key={h} href={`/crm/students/hostel?hostel=${encodeURIComponent(h)}`} className={`rounded-full border px-2 py-0.5 ${searchParams.hostel === h ? 'bg-navy text-white' : 'border-line'}`}>{h}</Link>)}
      </div>
      {rooms.size === 0 ? <Empty>No residential students with a room yet.</Empty> : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3" data-testid="bed-board">
          {[...rooms].map(([k, bs]) => (
            <div key={k} className="rounded-2xl border border-line bg-surface p-3">
              <p className="text-sm font-semibold text-heading">{k}</p>
              <ul className="mt-2 grid grid-cols-2 gap-1 text-xs">
                {bs.map((b, i) => <li key={i} className={`rounded-lg border px-2 py-1 ${clashes.includes(b) ? 'border-maroon bg-red-50' : 'border-green-700/40 bg-green-50 dark:bg-green-950/30'}`}><b>Bed {b.bed}</b><br /><Link className="underline" href={`/crm/students/${b.student!.collegeId}?tab=hostel`}>{b.student!.name}</Link><br /><span className="text-muted">{b.student!.collegeId}{b.student!.since && !/^n\/?a/i.test(b.student!.since) ? ` · since ${b.student!.since}` : ''}</span></li>)}
              </ul>
            </div>
          ))}
        </div>
      )}
      {waitlisted.length > 0 && <Panel title="Waitlisted"><ul className="text-sm">{waitlisted.map((s) => <li key={s.id}><Link className="font-mono underline" href={`/crm/students/${s.collegeId}?tab=hostel`}>{s.collegeId}</Link> {s.fullName}</li>)}</ul></Panel>}
      <Panel title="Room change history">
        {changes.length === 0 ? <Empty>No room changes yet. Change a room or bed on the student&apos;s Hostel tab; it is recorded here.</Empty> : (
          <ul className="text-sm">{changes.map((c, i) => <li key={i} className="border-b border-line py-1">{c.at.slice(0, 10)} · {c.by} · {c.field}: {c.old} → {c.new}</li>)}</ul>
        )}
      </Panel>
    </div>
  );
}
