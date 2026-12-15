'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, useTransition } from 'react';
import { startDppAction, submitDppAction } from '@/app/app/teaching-actions';

type QType = 'mcq_single' | 'mcq_multi' | 'numerical' | 'short';
interface Q { id: string; type: QType; text: string; options: string[]; marks: number; negative: number; answer?: number[]; value?: number | null; tolerance?: number; solution?: string }
interface Ans { choice?: number[]; value?: number | null; text?: string }
export interface DppView {
  id: string; title: string; subject: string; dueAt: string; mode: 'paper' | 'built'; timeLimitMin: number | null;
  paperFiles: { name: string; key: string }[]; keyFiles: { name: string; key: string }[]; questions: Q[];
  submission: { startedAt: string; submittedAt: string | null; answers: Record<string, Ans>; scores: Record<string, number | null>; late: boolean; shown: { score: number; max: number; final: boolean } | null } | null;
  solutionsOpen: boolean; closed: boolean;
}
const L = 'ABCDEF';

/** Start → answer (timer when there is a limit) → Submit → score; solutions per the teacher's setting; Ask doubt on any question. */
export function DppAttempt({ d, t }: { d: DppView; t: Record<string, string> }) {
  const router = useRouter();
  const [pending, go] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const [started, setStarted] = useState(d.submission?.startedAt ?? null);
  const [ans, setAns] = useState<Record<string, Ans>>(d.submission?.answers ?? {});
  const [left, setLeft] = useState<number | null>(null);
  const done = !!d.submission?.submittedAt;
  useEffect(() => {
    if (!started || done || !d.timeLimitMin) return;
    const end = new Date(started).getTime() + d.timeLimitMin * 60_000;
    const tick = () => setLeft(Math.max(0, Math.round((end - Date.now()) / 1000)));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [started, done, d.timeLimitMin]);
  const file = (key: string) => `/api/teaching/file?kind=dpp&id=${d.id}&key=${encodeURIComponent(key)}`;
  const doubt = (i: number, q: Q) => `/app/doubts?subject=${encodeURIComponent(d.subject)}&q=${encodeURIComponent(`${d.title}, Q${i + 1}: ${q.text ? q.text.slice(0, 200) : '(question in the paper)'}\n`)}`;
  const submit = () => {
    if (!window.confirm(t.confirmSubmit)) return;
    go(async () => { const r = await submitDppAction(d.id, ans); if (r.error) setErr(r.error); else router.refresh(); });
  };
  if (!started && !done) {
    return (
      <div className="space-y-3">
        {d.closed ? <p className="card p-4 text-sm text-muted">{t.closed}</p> : (
          <button type="button" disabled={pending} onClick={() => go(async () => { const r = await startDppAction(d.id); if (r.error) setErr(r.error); else setStarted(r.startedAt ?? new Date().toISOString()); })} className="btn-primary w-full py-3 text-base" data-testid="dpp-start">{pending ? '…' : t.start}</button>
        )}
        {err && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{err}</p>}
      </div>
    );
  }
  return (
    <div className="space-y-3">
      {done && d.submission?.shown && (
        <section className="card p-4" data-testid="dpp-score">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">{t.score}</p>
          <p className="font-display text-3xl text-heading">{d.submission.shown.score}<span className="text-lg text-muted">/{d.submission.shown.max}</span></p>
          {!d.submission.shown.final && <p className="text-xs text-muted">{t.waitingMarks}</p>}
          {!d.solutionsOpen && <p className="mt-1 text-xs text-muted">{t.solutionsLater}</p>}
        </section>
      )}
      {!done && left !== null && <p className={`sticky top-16 z-10 rounded-lg px-3 py-1.5 text-center font-mono text-sm ${left < 120 ? 'bg-maroon text-white' : 'bg-bg'}`}>{t.timeLeft}: {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</p>}
      {d.paperFiles.length > 0 && <p className="card p-3 text-sm">{t.paper}: {d.paperFiles.map((f) => <a key={f.key} href={file(f.key)} target="_blank" rel="noopener noreferrer" className="mr-3 font-semibold underline">{f.name}</a>)}</p>}
      {d.solutionsOpen && d.keyFiles.length > 0 && <p className="card p-3 text-sm">{t.answerKey}: {d.keyFiles.map((f) => <a key={f.key} href={file(f.key)} target="_blank" rel="noopener noreferrer" className="mr-3 font-semibold underline">{f.name}</a>)}</p>}
      <ol className="space-y-3">
        {d.questions.map((q, i) => {
          const a = ans[q.id] ?? {};
          const sc = d.submission?.scores?.[q.id];
          return (
            <li key={q.id} className="card p-3 text-sm" data-testid="dpp-q">
              <p className="flex justify-between gap-2 text-xs text-muted"><span className="font-semibold">Q{i + 1}</span><span>+{q.marks}{q.negative ? ` / −${q.negative}` : ''}{done && d.solutionsOpen && sc !== undefined ? ` · ${sc === null ? '…' : sc}` : ''}</span></p>
              {q.text && <p className="mt-1 whitespace-pre-line font-medium text-heading">{q.text}</p>}
              {(q.type === 'mcq_single' || q.type === 'mcq_multi') && (
                <div className="mt-2 space-y-1" role={q.type === 'mcq_single' ? 'radiogroup' : 'group'} aria-label={q.type === 'mcq_single' ? t.chooseOne : t.chooseAll}>
                  {q.type === 'mcq_multi' && !done && <p className="text-[11px] text-muted">{t.chooseAll}</p>}
                  {q.options.map((o, k) => {
                    const chosen = (a.choice ?? []).includes(k);
                    const right = d.solutionsOpen && q.answer?.includes(k);
                    return (
                      <label key={k} className={`flex items-center gap-2 rounded-lg border px-3 py-2 ${right ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-400/10' : chosen ? 'border-navy bg-navy/5 dark:border-gold' : 'border-line'}`}>
                        <input type={q.type === 'mcq_single' ? 'radio' : 'checkbox'} name={q.id} disabled={done} checked={chosen} onChange={() => setAns({ ...ans, [q.id]: { choice: q.type === 'mcq_single' ? [k] : chosen ? (a.choice ?? []).filter((x) => x !== k) : [...(a.choice ?? []), k] } })} className="accent-maroon" />
                        <span className="font-mono text-xs">{L[k]}</span><span>{o}</span>
                      </label>
                    );
                  })}
                </div>
              )}
              {q.type === 'numerical' && <input type="number" step="any" inputMode="decimal" disabled={done} value={a.value ?? ''} onChange={(e) => setAns({ ...ans, [q.id]: { value: e.target.value === '' ? null : Number(e.target.value) } })} placeholder={t.numericAnswer} aria-label={t.numericAnswer} className="input mt-2 w-40" />}
              {q.type === 'short' && <textarea disabled={done} value={a.text ?? ''} onChange={(e) => setAns({ ...ans, [q.id]: { text: e.target.value } })} rows={3} maxLength={3000} placeholder={t.shortAnswer} aria-label={t.shortAnswer} className="input mt-2 w-full" />}
              {d.solutionsOpen && (q.solution || q.type === 'numerical') && (
                <div className="mt-2 rounded-lg bg-bg p-2 text-xs">
                  {q.type === 'numerical' && q.value !== null && q.value !== undefined && <p><span className="font-semibold">{t.correct}:</span> {q.value}{q.tolerance ? ` (±${q.tolerance})` : ''}</p>}
                  {q.solution && <p className="whitespace-pre-line"><span className="font-semibold">{t.solutions}:</span> {q.solution}</p>}
                </div>
              )}
              <Link href={doubt(i, q)} className="mt-2 inline-block text-xs font-semibold text-maroon underline dark:text-gold">{t.askDoubt}</Link>
            </li>
          );
        })}
      </ol>
      {!done && <button type="button" disabled={pending} onClick={submit} className="btn-primary sticky bottom-24 w-full py-3 text-base shadow-lg" data-testid="dpp-submit">{pending ? '…' : t.submit}</button>}
      {err && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{err}</p>}
    </div>
  );
}
