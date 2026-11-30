import { CorrectionForm } from '@/components/app/RecordForms';
import { LiveRefresh } from '@/components/LiveRefresh';
import { requireEnrolled } from '@/lib/app/portal';
import { getRecordStore } from '@/lib/records';
import { isNA } from '@/lib/studentRecords/calc';
import { DOC_LABELS, srCorrections } from '@/lib/studentRecords/collections';
import { SECTION } from '@/lib/studentRecords/fields';
import * as R from '@/lib/studentRecords/service';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'My record' };

const show = (v: unknown) => (v === null || v === undefined || v === '' ? '—' : String(v));
const money = (n: number) => `₹${n.toLocaleString('en-IN')}`;

/**
 * Student app: own profile (read-only; "request a correction"), attendance, IPE and competitive results, entrance
 * scores, hostel, documents status. Never fees. Parent app: the same for their own child plus fees and receipts.
 * Same tables as the CRM: a change in the admin office shows here on the next load.
 */
export default async function RecordPage() {
  const { p } = await requireEnrolled();
  const parent = p.kind === 'parent';
  if (!R.recordsAvailable()) return <p className="card p-4 text-sm text-muted">Your record is not available right now.</p>;
  const s = await R.getStudentRec(p.studentId);
  if (!s) return <p className="card p-4 text-sm text-muted">Your record has not been set up yet. Please contact the admin office.</p>;
  const rec = await R.fullRecord(s);
  const pr = rec.profile;
  const att = rec.attendance;
  const pct = att.length ? Math.round(((att.filter((a) => a.status === 'Present' || a.status === 'Late').length + att.filter((a) => a.status === 'Half Day').length * 0.5) / att.length) * 1000) / 10 : null;
  const recentAbsent = att.filter((a) => a.status === 'Absent').slice(-5).reverse();
  const corrections = (await srCorrections.list(getRecordStore(), { k1: s.id })).slice(0, 5);
  const view = (sec: string, hide: string[] = []) => (
    <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-sm">
      {SECTION[sec].fields.filter((f) => !hide.includes(f.key)).map((f) => <div key={f.key} className="min-w-0"><dt className="text-[11px] text-muted">{f.label}</dt><dd className="break-words">{show(pr[sec]?.[f.key])}</dd></div>)}
    </dl>
  );
  const results = (kind: 'IPE' | 'Competitive') => rec.results.filter((r) => (kind === 'IPE' ? r.exam?.kind === 'IPE' : r.exam?.kind !== 'IPE')).sort((a, b) => (a.exam?.date ?? '').localeCompare(b.exam?.date ?? ''));
  const comp = results('Competitive');

  return (
    <div className="space-y-4" data-testid="app-record">
      <LiveRefresh seconds={30} />
      <header>
        <h1 className="font-display text-2xl text-heading">{parent ? `${s.fullName.split(' ')[0]}'s record` : 'My record'}</h1>
        <p className="text-sm text-muted"><span className="font-mono">{s.collegeId}</span> · {show(pr.class?.cls)} {show(pr.class?.stream)} · Section {show(pr.class?.section)} · {show(pr.class?.campus)}</p>
      </header>

      {parent && recentAbsent.length > 0 && (
        <section className="card border-l-4 border-maroon p-4 text-sm" data-testid="absence-alerts">
          <h2 className="font-semibold text-heading">Attendance alerts</h2>
          <ul className="mt-1 list-disc pl-5">{recentAbsent.map((a) => <li key={a.date}>Absent on {a.date}{a.remarks ? ` (${a.remarks})` : ''}</li>)}</ul>
        </section>
      )}

      {parent && (
        <section className="card p-4" data-testid="parent-fees">
          <h2 className="font-semibold text-heading">Fees</h2>
          <dl className="mt-2 grid grid-cols-2 gap-2 text-sm">
            <div><dt className="text-[11px] text-muted">Committed fee</dt><dd className="font-mono">{money(rec.fees.committed)}</dd></div>
            <div><dt className="text-[11px] text-muted">Paid</dt><dd className="font-mono" data-testid="parent-fee-paid">{money(rec.fees.paid)}</dd></div>
            <div><dt className="text-[11px] text-muted">Pending</dt><dd className="font-mono" data-testid="parent-fee-pending">{money(rec.fees.pending)}</dd></div>
            <div><dt className="text-[11px] text-muted">Status</dt><dd className="font-semibold">{rec.fees.status}{rec.fees.nextDue ? ` · next due ${rec.fees.nextDue}` : ''}</dd></div>
            {rec.fees.overdue > 0 && <div className="col-span-2 text-maroon dark:text-gold">Overdue: {money(rec.fees.overdue)}</div>}
          </dl>
          {rec.payments.length > 0 && (
            <ul className="mt-3 divide-y divide-line text-sm">{rec.payments.map((x) => <li key={x.id} className="flex justify-between gap-2 py-1.5"><span>{x.paidOn} · {x.component} {x.term ? `· ${x.term}` : ''}<span className="block text-[11px] text-muted">{x.mode}</span></span><span className="text-right font-mono">{money(x.amount)}{x.receiptNo && <a href={`/api/app/receipt/${x.id}`} className="block text-[11px] underline">{x.receiptNo}</a>}</span></li>)}</ul>
          )}
        </section>
      )}

      <section className="card p-4">
        <h2 className="mb-2 font-semibold text-heading">Attendance {pct !== null && <span className="font-mono">· {pct}%</span>}</h2>
        {att.length === 0 ? <p className="text-sm text-muted">Not recorded yet.</p> : (
          <ul className="grid grid-cols-7 gap-1 text-[11px]" aria-label="Attendance calendar">
            {att.slice(-35).map((a) => <li key={a.date} title={`${a.date}: ${a.status}`} className={`rounded px-1 py-0.5 text-center ${a.status === 'Absent' ? 'bg-maroon text-white' : a.status === 'Late' ? 'bg-amber-100 text-amber-900' : a.status === 'Half Day' ? 'bg-sky-100 text-sky-900' : 'bg-green-100 text-green-900'}`}>{a.date.slice(8)} {a.status === 'Half Day' ? '½' : a.status[0]}</li>)}
          </ul>
        )}
      </section>

      {(['IPE', 'Competitive'] as const).map((k) => { const rs = results(k); return rs.length === 0 ? null : (
        <section key={k} className="card overflow-x-auto p-4">
          <h2 className="mb-2 font-semibold text-heading">{k === 'IPE' ? 'IPE results' : 'Competitive exam results'}</h2>
          {k === 'Competitive' && comp.length >= 2 && (
            <svg viewBox="0 0 320 90" className="mb-2 w-full" role="img" aria-label="Percentage trend">
              <polyline fill="none" stroke="#1D2A5E" strokeWidth="2" points={comp.map((r, i) => `${10 + (i * 300) / (comp.length - 1)},${80 - ((r.row?.pct ?? 0) / 100) * 70}`).join(' ')} />
              {comp.map((r, i) => <text key={i} x={10 + (i * 300) / (comp.length - 1)} y={76 - ((r.row?.pct ?? 0) / 100) * 70} fontSize="8" textAnchor="middle">{r.row?.pct}</text>)}
            </svg>
          )}
          <table className="table-base text-xs"><thead><tr><th>Exam</th><th>Marks</th><th>Total</th><th>%</th><th>Rank</th><th>Result</th></tr></thead>
            <tbody>{rs.map((r) => <tr key={r.r.examId}><td>{r.exam?.name}</td><td>{(['Maths', 'Physics', 'Chemistry', 'Botany', 'Zoology'] as const).filter((x) => typeof r.r.marks[x] === 'number').map((x) => `${x.slice(0, 3)} ${r.r.marks[x]}`).join(' · ')}</td><td className="font-mono">{r.row?.total}/{r.row?.max}</td><td className="font-mono">{r.row?.pct}</td><td className="font-mono">{r.row?.rank}</td><td>{r.row?.status}</td></tr>)}</tbody></table>
        </section>
      ); })}

      <section className="card p-4"><h2 className="mb-2 font-semibold text-heading">Entrance exam scores</h2>{view('entrance')}</section>
      <section className="card p-4"><h2 className="mb-2 font-semibold text-heading">Profile</h2>{view('student', ['photo'])}<div className="mt-3 border-t border-line pt-3">{view('address')}</div></section>
      <section className="card p-4"><h2 className="mb-2 font-semibold text-heading">Parents & emergency contact</h2>{view('father')}<div className="mt-2">{view('mother')}</div><div className="mt-2">{view('emergency')}</div></section>
      <section className="card p-4"><h2 className="mb-2 font-semibold text-heading">School / SSC</h2>{view('ssc')}</section>
      <section className="card p-4"><h2 className="mb-2 font-semibold text-heading">Class</h2>{view('class')}</section>
      {(!isNA(pr.hostel?.hostelName) || /residential/i.test(String(pr.hostel?.residential ?? ''))) && <section className="card p-4"><h2 className="mb-2 font-semibold text-heading">Hostel & transport</h2>{view('hostel')}</section>}
      <section className="card p-4">
        <h2 className="mb-2 font-semibold text-heading">Documents</h2>
        <ul className="text-sm">{rec.documents.map((d) => <li key={d.id} className="flex justify-between gap-2 border-b border-line py-1"><span>{d.kind === 'other' ? d.title ?? 'Other' : DOC_LABELS[d.kind]}</span><span className={d.status === 'Verified' ? 'text-green-800 dark:text-green-300' : 'text-maroon dark:text-gold'}>{d.status}</span></li>)}</ul>
      </section>
      <section className="card p-4">
        <h2 className="mb-2 font-semibold text-heading">Something wrong?</h2>
        <CorrectionForm fields={['Name / date of birth', 'Parents’ details', 'Address', 'School / SSC', 'Class / section', 'Hostel', 'Documents', 'Other']} />
        {corrections.length > 0 && <ul className="mt-3 space-y-1 text-xs">{corrections.map((c) => <li key={c.id}><b>{c.data.field}</b>: {c.data.message} · <i>{c.data.status === 'open' ? 'waiting for the office' : `${c.data.status}${c.data.reply ? `: ${c.data.reply}` : ''}`}</i></li>)}</ul>}
      </section>
    </div>
  );
}
