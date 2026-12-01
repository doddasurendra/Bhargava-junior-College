import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActionForm, Submit } from '@/components/crm/forms';
import { MarkAllButton } from '@/components/crm/records';
import { Empty, Panel } from '@/components/crm/ui';
import { biometricAction, markAttendanceAction } from '@/app/crm/records-actions';
import { requireStaff } from '@/lib/crm/auth';
import { todayIST } from '@/lib/dates';
import { getRecordStore } from '@/lib/records';
import { srAttendance } from '@/lib/studentRecords/collections';
import { ATTENDANCE_STATUSES, CAMPUSES, CLASSES, SECTIONS, STREAM_SHORT } from '@/lib/studentRecords/fields';
import * as R from '@/lib/studentRecords/service';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Attendance' };

/** One screen per section and day (prompt §3 bulk actions, §7.8): mark, monthly report, shortage list (< 75 %). */
export default async function AttendancePage({ searchParams: sp }: { searchParams: { campus?: string; cls?: string; stream?: string; section?: string; date?: string; month?: string; test?: string } }) {
  const user = await requireStaff();
  if (!R.canAttendance(user)) notFound();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(sp.date ?? '') && sp.date! <= todayIST() ? sp.date! : todayIST();
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? '') ? sp.month! : date.slice(0, 7);
  const all = (await Promise.all((await R.listStudents()).map(async (s) => ((await R.canReadStudent(user, s)) ? s : null)))).filter(Boolean) as R.StudentRec[];
  const inSection = all.filter((s) => {
    const p = R.effectiveProfile(s);
    if (sp.test === '1' && !s.isTest) return false;
    if (sp.test === '0' && s.isTest) return false;
    return (!sp.campus || p.class?.campus === sp.campus) && (!sp.cls || p.class?.cls === sp.cls) && (!sp.stream || p.class?.stream === sp.stream) && (!sp.section || p.class?.section === sp.section);
  });
  const chosen = !!(sp.campus || sp.cls || sp.section);
  const day = new Map((await srAttendance.list(getRecordStore(), { k2: date, limit: 10000 })).map((r) => [r.data.studentId, r.data]));
  const monthRows = (await srAttendance.list(getRecordStore(), { k2From: `${month}-01`, k2To: `${month}-31`, limit: 50000 })).map((r) => r.data);
  const report = inSection.map((s) => {
    const r = monthRows.filter((a) => a.studentId === s.id);
    const c = (x: string) => r.filter((a) => a.status === x).length;
    const pct = r.length ? Math.round(((c('Present') + c('Late') + c('Half Day') * 0.5) / r.length) * 1000) / 10 : null;
    return { s, days: r.length, present: c('Present'), absent: c('Absent'), late: c('Late'), half: c('Half Day'), pct };
  });
  const sel = 'input py-2 text-sm';
  const opt = (n: keyof typeof sp, label: string, list: readonly string[]) => <select name={n} defaultValue={sp[n] ?? ''} aria-label={label} className={sel}><option value="">{label}: all</option>{list.map((x) => <option key={x}>{x}</option>)}</select>;

  return (
    <div className="space-y-4">
      <Link href="/crm/students" className="text-sm text-muted underline">← Students</Link>
      <h1 className="font-display text-3xl text-heading">Attendance</h1>
      <form method="get" className="flex flex-wrap items-end gap-2">
        {opt('campus', 'Campus', CAMPUSES)}{opt('cls', 'Class', CLASSES)}{opt('stream', 'Stream', STREAM_SHORT)}{opt('section', 'Section', SECTIONS)}
        <label><span className="label">Date</span><input type="date" name="date" defaultValue={date} max={todayIST()} className={sel} /></label>
        <button className="btn-primary py-2 text-sm">Open</button>
        <a className="btn-outline py-2 text-sm" href={`/api/crm/students/attendance-report?month=${month}&${new URLSearchParams(Object.entries(sp).filter(([k, v]) => v && ['campus', 'cls', 'stream', 'section'].includes(k)) as [string, string][])}`}>Monthly report (Excel)</a>
      </form>
      <details className="rounded-2xl border border-line bg-surface p-3" data-testid="biometric"><summary className="cursor-pointer text-sm font-semibold">Import biometric CSV</summary>
        <ActionForm action={biometricAction} className="mt-2 flex flex-wrap items-end gap-2">
          <input type="file" name="file" accept=".csv,text/csv" required className="text-sm" />
          <label><span className="label">Late after</span><input type="time" name="late" defaultValue="08:45" className="input py-1.5" /></label>
          <label><span className="label">Half day if out before</span><input type="time" name="half" defaultValue="13:00" className="input py-1.5" /></label>
          <Submit className="btn-outline py-1.5 text-sm">Import</Submit>
        </ActionForm>
        <p className="mt-1 text-xs text-muted">Columns: Register Number, Date (YYYY-MM-DD or DD/MM/YYYY), Check-In, Check-Out. No check-in = Absent (parents alerted).</p>
      </details>
      {!chosen ? <Empty>Choose a campus, class or section to mark attendance ({all.length} students you can mark).</Empty> : inSection.length === 0 ? <Empty>No students in this section.</Empty> : (
        <Panel title={`${inSection.length} students · ${date}`}>
          <ActionForm action={markAttendanceAction} reset={false} className="space-y-2">
            <input type="hidden" name="date" value={date} />
            <div className="flex gap-2"><MarkAllButton /><MarkAllButton value="Absent" /></div>
            <div className="overflow-x-auto"><table className="table-base text-xs" data-testid="att-grid">
              <thead><tr><th>Register No.</th><th>Name</th><th>Status</th><th>Check-in</th><th>Check-out</th><th>Remarks</th></tr></thead>
              <tbody>{inSection.map((s) => { const d = day.get(s.id); return (
                <tr key={s.id}><td><Link href={`/crm/students/${s.collegeId}?tab=attendance`} className="font-mono underline">{s.collegeId}</Link></td><td>{s.fullName}</td>
                  <td><select name={`st:${s.id}`} defaultValue={d?.status ?? 'Present'} className="input py-1 text-xs">{ATTENDANCE_STATUSES.map((x) => <option key={x}>{x}</option>)}</select></td>
                  <td><input type="time" name={`in:${s.id}`} defaultValue={d?.checkIn ?? ''} className="input py-1 text-xs" /></td>
                  <td><input type="time" name={`out:${s.id}`} defaultValue={d?.checkOut ?? ''} className="input py-1 text-xs" /></td>
                  <td><input name={`rm:${s.id}`} defaultValue={d?.remarks ?? ''} className="input py-1 text-xs" /></td></tr>
              ); })}</tbody>
            </table></div>
            <Submit className="btn-primary py-1.5 text-sm">Save attendance</Submit>
            <p className="text-xs text-muted">Absent students&apos; parents get an alert (in the parent app; WhatsApp when it is connected). Biometric CSV: export the machine&apos;s file as Excel with the Attendance sheet columns and use Import from Excel.</p>
          </ActionForm>
        </Panel>
      )}
      {chosen && (
        <Panel title={`Monthly report ${month} · shortage list (below 75%)`}>
          <table className="table-base text-xs" data-testid="att-report"><thead><tr><th>Register No.</th><th>Name</th><th>Days</th><th>Present</th><th>Absent</th><th>Late</th><th>Half day</th><th>%</th></tr></thead>
            <tbody>{report.sort((a, b) => (a.pct ?? 101) - (b.pct ?? 101)).map((r) => <tr key={r.s.id} className={r.pct !== null && r.pct < 75 ? 'bg-red-50 dark:bg-red-950/30' : ''}><td className="font-mono"><Link href={`/crm/students/${r.s.collegeId}?tab=attendance`} className="underline">{r.s.collegeId}</Link></td><td>{r.s.fullName}</td><td>{r.days}</td><td>{r.present}</td><td>{r.absent}</td><td>{r.late}</td><td>{r.half}</td><td className="font-mono font-semibold">{r.pct ?? '—'}{r.pct !== null && r.pct < 75 ? ' ⚠' : ''}</td></tr>)}</tbody></table>
        </Panel>
      )}
    </div>
  );
}
