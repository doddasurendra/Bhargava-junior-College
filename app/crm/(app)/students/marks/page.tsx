import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActionForm, Submit } from '@/components/crm/forms';
import { Empty, Panel } from '@/components/crm/ui';
import { saveExamAction, saveMarksAction } from '@/app/crm/records-actions';
import { requireStaff } from '@/lib/crm/auth';
import { getRecordStore } from '@/lib/records';
import { subjectsFor } from '@/lib/studentRecords/calc';
import { srResults } from '@/lib/studentRecords/collections';
import { CAMPUSES, CLASSES, SECTIONS, STREAM_SHORT } from '@/lib/studentRecords/fields';
import * as R from '@/lib/studentRecords/service';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Marks' };

const SUBS = ['Maths', 'Physics', 'Chemistry', 'Botany', 'Zoology'] as const;

/** Exams master + marks-entry grid (rows = students, columns = subjects) + the rank list for one exam. */
export default async function MarksPage({ searchParams: sp }: { searchParams: { exam?: string; campus?: string; cls?: string; stream?: string; section?: string } }) {
  const user = await requireStaff();
  if (!R.canMarks(user)) notFound();
  const exams = await R.examsList();
  const exam = exams.find((e) => e.examId === sp.exam);
  const students = (await Promise.all((await R.listStudents()).map(async (s) => ((await R.isOwnStudent(user, s)) ? s : null)))).filter(Boolean) as R.StudentRec[];
  const inSection = students.filter((s) => { const p = R.effectiveProfile(s); return (!sp.campus || p.class?.campus === sp.campus) && (!sp.cls || p.class?.cls === sp.cls) && (!sp.stream || p.class?.stream === sp.stream) && (!sp.section || p.class?.section === sp.section); });
  const res = exam ? new Map((await srResults.list(getRecordStore(), { k2: exam.examId, limit: 10000 })).map((r) => [r.data.studentId, r.data])) : new Map();
  // ranks are over everyone who took the exam; a teacher's list then shows their own students
  const mineIds = new Set(students.map((s) => s.id));
  const table = exam ? (await R.examTable(exam.examId)).filter((r) => mineIds.has(r.studentId)) : [];
  const sel = 'input py-2 text-sm';
  const opt = (n: 'campus' | 'cls' | 'stream' | 'section', label: string, list: readonly string[]) => <select name={n} defaultValue={sp[n] ?? ''} aria-label={label} className={sel}><option value="">{label}: all</option>{list.map((x) => <option key={x}>{x}</option>)}</select>;

  return (
    <div className="space-y-4">
      <Link href="/crm/students" className="text-sm text-muted underline">← Students</Link>
      <h1 className="font-display text-3xl text-heading">Exams &amp; marks</h1>
      <form method="get" className="flex flex-wrap items-end gap-2">
        <select name="exam" defaultValue={sp.exam ?? ''} aria-label="Exam" className={sel}><option value="">Choose an exam</option>{exams.map((e) => <option key={e.examId} value={e.examId}>{e.name} ({e.kind}, {e.date})</option>)}</select>
        {opt('campus', 'Campus', CAMPUSES)}{opt('cls', 'Class', CLASSES)}{opt('stream', 'Stream', STREAM_SHORT)}{opt('section', 'Section', SECTIONS)}
        <button className="btn-primary py-2 text-sm">Open</button>
      </form>
      {!exam ? <Empty>Choose an exam to enter marks and see its rank list.</Empty> : (
        <>
          <Panel title={`${exam.name}: marks grid (${inSection.length} students, max ${exam.maxPerSubject} per subject)`}>
            <ActionForm action={saveMarksAction} reset={false} className="space-y-2">
              <input type="hidden" name="examId" value={exam.examId} />
              <div className="overflow-x-auto"><table className="table-base text-xs" data-testid="marks-grid">
                <thead><tr><th>Register No.</th><th>Name</th>{SUBS.map((x) => <th key={x}>{x}</th>)}<th>Absent</th><th>Remarks</th></tr></thead>
                <tbody>{inSection.map((s) => { const r = res.get(s.id); const subs = subjectsFor(R.effectiveProfile(s).class?.stream ?? R.effectiveProfile(s).admission?.stream); return (
                  <tr key={s.id}><td><input type="hidden" name="sid" value={s.id} /><Link className="font-mono underline" href={`/crm/students/${s.collegeId}?tab=${exam.kind === 'IPE' ? 'ipe' : 'competitive'}`}>{s.collegeId}</Link></td><td>{s.fullName}</td>
                    {SUBS.map((x) => <td key={x}>{subs.includes(x) ? <input name={`m:${s.id}:${x}`} defaultValue={r?.marks[x] ?? ''} inputMode="numeric" className="input w-16 py-1 text-xs font-mono" aria-label={`${s.fullName} ${x}`} /> : <span className="text-muted">N/A</span>}</td>)}
                    <td><input type="checkbox" name={`ab:${s.id}`} value="1" defaultChecked={r?.absent} className="accent-maroon" /></td>
                    <td><input name={`rm:${s.id}`} defaultValue={r?.remarks ?? ''} className="input py-1 text-xs" /></td></tr>
                ); })}</tbody>
              </table></div>
              <Submit className="btn-primary py-1.5 text-sm">Save marks</Submit>
            </ActionForm>
          </Panel>
          <Panel title="Rank list (calculated)">
            <div className="overflow-x-auto"><table className="table-base text-xs" data-testid="rank-list"><thead><tr><th>Rank</th><th>Register No.</th><th>Name</th><th>Campus</th><th>Class</th><th>Sec</th>{SUBS.map((x) => <th key={x}>{x}</th>)}<th>Total</th><th>Max</th><th>%</th><th>Status</th></tr></thead>
              <tbody>{table.map((r) => <tr key={r.studentId}><td className="font-mono">{r.rank ?? '—'}</td><td><Link className="font-mono underline" href={`/crm/students/${r.collegeId}`}>{r.collegeId}</Link></td><td>{r.name}{r.isTest ? ' (test)' : ''}</td><td>{r.campus}</td><td>{r.cls}</td><td>{r.section}</td>{SUBS.map((x) => <td key={x} className="font-mono">{r.marks[x] ?? 'N/A'}</td>)}<td className="font-mono">{r.total ?? '—'}</td><td className="font-mono">{r.max ?? '—'}</td><td className="font-mono">{r.pct ?? '—'}</td><td>{r.status}</td></tr>)}</tbody></table></div>
            <p className="mt-2 text-xs"><a className="underline" href={`/api/crm/students/report-cards?exam=${exam.examId}`}>Progress report cards (PDF, every student in this exam)</a></p>
          </Panel>
        </>
      )}
      <Panel title="Add or change an exam">
        <ActionForm action={saveExamAction} className="grid gap-2 sm:grid-cols-5">
          <label><span className="label">Exam ID</span><input name="examId" required placeholder="EX-PT-3.1" defaultValue={exam?.examId} className="input font-mono" /></label>
          <label><span className="label">Exam name</span><input name="name" required defaultValue={exam?.name} className="input" /></label>
          <label><span className="label">Type</span><select name="kind" defaultValue={exam?.kind ?? 'Competitive'} className="input"><option>IPE</option><option>Competitive</option></select></label>
          <label><span className="label">Date</span><input type="date" name="date" required defaultValue={exam?.date} className="input" /></label>
          <label><span className="label">Max per subject</span><input name="max" defaultValue={exam?.maxPerSubject ?? 100} inputMode="numeric" className="input" /></label>
          <div className="sm:col-span-5"><Submit className="btn-outline py-1.5 text-sm">Save exam</Submit></div>
        </ActionForm>
      </Panel>
    </div>
  );
}
