import Link from 'next/link';
import { notFound } from 'next/navigation';
import { DppAttempt } from '@/components/teaching/DppAttempt';
import { requireStudent } from '@/lib/app/portal';
import { getLang } from '@/lib/i18n-server';
import { ttAll } from '@/lib/teaching/i18n';
import { istLabel } from '@/lib/teaching/logic';
import { studentDpp } from '@/lib/teaching/service';

export const metadata = { title: 'DPP' };
export const dynamic = 'force-dynamic';

export default async function DppPage({ params }: { params: { id: string } }) {
  const { p } = await requireStudent();
  const d = await studentDpp(p.studentId, params.id);
  if (!d) notFound();
  const t = ttAll(getLang());
  return (
    <div className="space-y-4">
      <Link href="/app/dpp" className="text-sm underline">← {t.dppsShort}</Link>
      <div>
        <h1 className="font-display text-2xl text-heading" data-testid="dpp-title">{d.title}</h1>
        <p className="text-xs text-muted">{d.subject} · {d.questions.length} {t.questions}{d.timeLimitMin ? ` · ${d.timeLimitMin} min` : ''} · {t.due}: {istLabel(d.dueAt)}</p>
        {!d.submission?.submittedAt && <p className="mt-1 text-xs text-muted">{d.solutionsWhen === 'after_due' ? t.solutionsLater : t.solutionsAfterSubmit}</p>}
      </div>
      <DppAttempt d={d as never} t={t} />
    </div>
  );
}
