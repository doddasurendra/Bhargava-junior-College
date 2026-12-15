import Link from 'next/link';
import { Empty, Panel } from '@/components/crm/ui';
import { MarksGrid } from '@/components/teaching/MarksGrid';
import { requireStaff } from '@/lib/crm/auth';
import { can } from '@/lib/crm/permissions';
import { formatDate } from '@/lib/dates';
import { marksGrid, myExams } from '@/lib/teaching/marks';
import { teacherDay } from '../data';

export const metadata = { title: 'Marks & Exams' };
export const dynamic = 'force-dynamic';

/** Pick exam + section + subject → the marks grid → Save as draft → Publish results. Only your own subjects and sections. */
export default async function MyMarksPage({ searchParams }: { searchParams: { test?: string; subject?: string } }) {
  const user = await requireStaff('tests.manage');
  const [exams, day] = await Promise.all([myExams(user), teacherDay(user)]);
  const exam = exams.find((e) => e.id === searchParams.test) ?? null;
  const subject = exam ? (exam.subjects.includes(searchParams.subject ?? '') ? searchParams.subject! : exam.subjects[0]) : null;
  const grid = exam && subject ? await marksGrid(user, exam.id, subject) : null;
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-3xl text-heading">Marks & Exams</h1>
        <p className="text-sm text-muted">Pick the exam and your subject, enter marks, save as a draft, then Publish results. Students and parents see marks only after you publish.</p>
      </div>
      <Panel title="Choose exam and subject">
        {exams.length === 0 ? <Empty>No exams in your sections yet. Create one from a section’s page below.</Empty> : (
          <form className="flex flex-wrap items-end gap-2" method="get">
            <label className="block min-w-60 flex-1"><span className="label">Exam · section</span>
              <select name="test" defaultValue={exam?.id ?? ''} className="input w-full">
                <option value="" disabled>Choose…</option>
                {exams.map((e) => <option key={e.id} value={e.id}>{e.title} · {e.section} · {formatDate(e.date, { day: 'numeric', month: 'short' })}{e.published ? ' · published' : e.publishedSubjects.length ? ` · ${e.publishedSubjects.join(', ')} published` : ''}</option>)}
              </select>
            </label>
            {exam && exam.subjects.length > 1 && (
              <label className="block"><span className="label">Subject</span><select name="subject" defaultValue={subject ?? ''} className="input">{exam.subjects.map((s) => <option key={s}>{s}</option>)}</select></label>
            )}
            <button className="btn-primary py-2">Open grid</button>
          </form>
        )}
      </Panel>
      {grid && (
        <Panel title={`${grid.test.title} · ${grid.test.section} · ${grid.subject}`}>
          <MarksGrid key={`${grid.test.id}:${grid.subject}`} testId={grid.test.id} subject={grid.subject} max={grid.max} published={grid.published} rows={grid.rows} />
        </Panel>
      )}
      {day.mine.length > 0 && (
        <Panel title="Create an exam">
          <p className="mb-2 text-sm text-muted">New tests are created on the section page (online with questions, or offline for marks entry).</p>
          <ul className="flex flex-wrap gap-3 text-sm">{day.mine.map((id) => <li key={id}><Link href={`/crm/academics/batch/${id}`} className="underline">{day.batchName.get(id) ?? 'Batch'}</Link></li>)}</ul>
        </Panel>
      )}
      <p className="text-sm">
        {can(user, 'ob.teach') && <><Link href="/crm/exams" className="underline">Closed-book exams</Link> · </>}
        {can(user, 'openbook.manage') && <><Link href="/crm/open-book" className="underline">Open-book assignments & marks</Link> · </>}
        <Link href="/crm/exports" className="underline">Export my sections’ marks</Link> · <Link href="/crm/analytics" className="underline">Marks and attendance charts</Link>
      </p>
    </div>
  );
}
