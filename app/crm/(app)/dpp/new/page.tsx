import Link from 'next/link';
import { DppBuilder, blankQ } from '@/components/teaching/DppBuilder';
import { requireStaff } from '@/lib/crm/auth';
import { todayIST } from '@/lib/dates';
import { formData } from '@/lib/teaching/pageData';

export const metadata = { title: 'Create DPP' };
export const dynamic = 'force-dynamic';

export default async function NewDppPage() {
  const user = await requireStaff('tests.manage');
  const f = await formData(user);
  const today = todayIST();
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link href="/crm/dpp" className="text-sm underline">← DPPs</Link>
      <h1 className="font-display text-3xl text-heading">Create DPP</h1>
      {f.sections.length === 0 ? <p className="card p-4 text-sm text-muted">You are not on any timetable yet, so there is nobody to publish to.</p> : (
        <section className="card p-4">
          <DppBuilder sections={f.sections} subjects={f.subjects} chapters={f.chapters} d={{ title: '', subject: f.subjects[0] ?? '', chapter: '', topic: '', date: today, dueAt: `${today}T21:00`, publishAt: '', target: { batchIds: [], studentIds: [], stream: null }, mode: 'built', paperFiles: [], keyFiles: [], questions: [blankQ()], timeLimitMin: null, solutionsWhen: 'after_due' }} />
        </section>
      )}
    </div>
  );
}
