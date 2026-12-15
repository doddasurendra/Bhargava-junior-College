import Link from 'next/link';
import { notFound } from 'next/navigation';
import { markShortAction, publishDppMarksAction, remindDppAction } from '@/app/crm/teaching-actions';
import { ActionForm, Submit } from '@/components/crm/forms';
import { Empty, Panel, Stat } from '@/components/crm/ui';
import { DppBuilder } from '@/components/teaching/DppBuilder';
import { statusPill } from '@/components/teaching/StatusPill';
import { requireStaff } from '@/lib/crm/auth';
import { isoToIstLocal, isLive, isScheduled, istLabel } from '@/lib/teaching/logic';
import { formData } from '@/lib/teaching/pageData';
import { dppReport, isHead } from '@/lib/teaching/service';
import { StateButtons } from '../../materials/StateButtons';

export const metadata = { title: 'DPP' };
export const dynamic = 'force-dynamic';

const SAVED: Record<string, string> = { publish: 'Published. Students in the chosen sections see it now.', schedule: 'Scheduled. Students see it at the time you chose.', draft: 'Saved as a draft. Students don’t see drafts.' };

export default async function DppPage({ params, searchParams }: { params: { id: string }; searchParams: { saved?: string; mark?: string } }) {
  const user = await requireStaff('tests.manage');
  const rep = await dppReport(user, params.id).catch(() => null);
  if (!rep) notFound();
  const d = rep.dpp;
  const f = await formData(user);
  const live = isLive(d.data), sch = isScheduled(d.data);
  const shortQs = d.data.questions.filter((q) => q.type === 'short');
  const marking = searchParams.mark ? rep.rows.find((r) => r.studentId === searchParams.mark && r.submitted) : null;
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <Link href="/crm/dpp" className="text-sm underline">← DPPs</Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-display text-3xl text-heading">{d.data.title}</h1>
        {statusPill({ status: d.data.status, live, scheduled: sch, hidden: d.data.hidden, publishAt: d.data.publishAt })}
      </div>
      <p className="text-sm text-muted">{d.data.subject}{d.data.chapter ? ` · ${d.data.chapter}` : ''} · due {istLabel(d.data.dueAt)} · {d.data.questions.length} questions · solutions {d.data.solutionsWhen === 'after_due' ? 'after the due time' : 'right after submitting'}</p>
      {searchParams.saved && SAVED[searchParams.saved] && <p role="status" data-testid="saved-banner" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-200">{SAVED[searchParams.saved]}</p>}
      <StateButtons kind="dpp" id={d.id} status={d.data.status} canDelete={rep.submitted === 0} hidden={d.data.hidden} head={isHead(user)} />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" data-testid="dpp-stats">
        <Stat label="Submitted" value={rep.submitted} tone="good" />
        <Stat label="Not submitted" value={rep.notSubmitted} tone={rep.notSubmitted ? 'warn' : 'default'} />
        <Stat label="Average" value={rep.average === null ? '–' : `${rep.average}%`} />
        <Stat label="Short answers to mark" value={rep.toMark} tone={rep.toMark ? 'warn' : 'default'} />
      </div>
      <div className="flex flex-wrap gap-2">
        {live && rep.notSubmitted > 0 && new Date(d.data.dueAt) > new Date() && (
          <ActionForm action={remindDppAction} reset={false}><input type="hidden" name="dppId" value={d.id} /><Submit className="btn-outline py-1.5 text-sm">Send reminder to {rep.notSubmitted} student(s)</Submit></ActionForm>
        )}
        {shortQs.length > 0 && rep.submitted > 0 && !d.data.marksPublished && (
          <ActionForm action={publishDppMarksAction} reset={false}><input type="hidden" name="dppId" value={d.id} /><Submit className="btn-primary py-1.5 text-sm">Publish marks</Submit></ActionForm>
        )}
        {d.data.marksPublished && <span className="text-sm text-muted">Marks published.</span>}
      </div>

      {rep.missed.length > 0 && (
        <Panel title="Most-missed questions">
          <ul className="space-y-1 text-sm">{rep.missed.map((m) => <li key={m.id}>Q{m.n} · {m.pct}% missed{m.text ? <span className="text-muted"> · {m.text.slice(0, 90)}</span> : ''}</li>)}</ul>
        </Panel>
      )}

      {marking && shortQs.length > 0 && (
        <Panel title={`Mark short answers: ${marking.name}`}>
          <ActionForm action={markShortAction} reset={false} className="space-y-3">
            <input type="hidden" name="dppId" value={d.id} />
            <input type="hidden" name="studentId" value={marking.studentId} />
            {shortQs.map((q) => {
              const i = d.data.questions.indexOf(q);
              return (
                <div key={q.id} className="rounded-lg bg-bg p-3 text-sm">
                  <p className="font-medium">Q{i + 1}. {q.text}</p>
                  {q.rubric && <p className="text-xs text-muted">Rubric: {q.rubric}</p>}
                  <p className="mt-1 whitespace-pre-line rounded border border-line bg-surface p-2">{marking.answers[q.id]?.text ?? <span className="text-muted">(no answer)</span>}</p>
                  <label className="mt-2 flex items-center gap-2">Marks (0–{q.marks}) <input name={`q:${q.id}`} type="number" min={0} max={q.marks} step={0.5} defaultValue={marking.scores[q.id] ?? ''} className="input w-20 py-1" /></label>
                </div>
              );
            })}
            <Submit className="btn-primary py-1.5 text-sm">Save marks</Submit>
          </ActionForm>
        </Panel>
      )}

      <Panel title="Submissions">
        {rep.rows.length === 0 ? <Empty>No students in the audience.</Empty> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm" data-testid="dpp-submissions">
              <thead><tr className="text-left text-xs text-muted"><th className="py-1">Student</th><th>Status</th><th className="text-right">Score</th><th /></tr></thead>
              <tbody>
                {rep.rows.map((r) => (
                  <tr key={r.studentId} className="border-t border-line">
                    <td className="py-1.5">{r.name} <span className="font-mono text-[11px] text-muted">{r.collegeId}</span></td>
                    <td>{r.submitted ? `Submitted${r.late ? ' (over time)' : ''}` : r.started ? 'Started' : 'Not submitted'}</td>
                    <td className="text-right font-mono">{r.submitted ? `${r.score}/${r.max}` : '–'}</td>
                    <td className="text-right">{r.submitted && r.pending > 0 && <Link href={`/crm/dpp/${d.id}?mark=${r.studentId}`} className="text-xs font-semibold underline">Mark ({r.pending})</Link>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <details className="card p-4">
        <summary className="cursor-pointer font-semibold text-heading">Edit DPP{rep.submitted > 0 ? ' (changing the answer key re-marks every submission)' : ''}</summary>
        <div className="mt-4">
          <DppBuilder sections={f.sections} subjects={f.subjects.includes(d.data.subject) ? f.subjects : [d.data.subject, ...f.subjects]} chapters={f.chapters} d={{ id: d.id, title: d.data.title, subject: d.data.subject, chapter: d.data.chapter, topic: d.data.topic, date: d.data.date, dueAt: isoToIstLocal(d.data.dueAt), publishAt: d.data.publishAt ? isoToIstLocal(d.data.publishAt) : '', target: { batchIds: d.data.target.batchIds, studentIds: d.data.target.studentIds, stream: d.data.target.stream }, mode: d.data.mode, paperFiles: d.data.paperFiles, keyFiles: d.data.keyFiles, questions: d.data.questions, timeLimitMin: d.data.timeLimitMin, solutionsWhen: d.data.solutionsWhen }} />
        </div>
      </details>
      {d.data.paperFiles.length > 0 && <p className="text-sm">Paper: {d.data.paperFiles.map((x) => <a key={x.key} className="mr-3 underline" href={`/api/teaching/file?kind=dpp&id=${d.id}&key=${encodeURIComponent(x.key)}`} target="_blank" rel="noopener noreferrer">{x.name}</a>)}</p>}
    </div>
  );
}
