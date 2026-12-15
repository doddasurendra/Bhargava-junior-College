'use client';
import { useState, useTransition } from 'react';
import { bankQuestionsAction, saveDppAction } from '@/app/crm/teaching-actions';
import { ActionForm, Submit } from '@/components/crm/forms';
import { FileUploader, TargetPicker, type Section, type TargetValue, type UFile } from './Upload';

export type QType = 'mcq_single' | 'mcq_multi' | 'numerical' | 'short';
export interface Q { id: string; type: QType; text: string; options: string[]; answer: number[]; value: number | null; tolerance: number; marks: number; negative: number; solution: string; rubric: string; chapter: string }
export interface DppDefaults { id?: string; title: string; subject: string; chapter: string; topic: string; date: string; dueAt: string; publishAt: string; target: TargetValue; mode: 'paper' | 'built'; paperFiles: UFile[]; keyFiles: UFile[]; questions: Q[]; timeLimitMin: number | null; solutionsWhen: 'after_due' | 'immediately' }

const QT: Record<QType, string> = { mcq_single: 'MCQ (one answer)', mcq_multi: 'MCQ (more than one)', numerical: 'Numerical', short: 'Short answer' };
const L = 'ABCDEF';
let n = 0;
const nid = () => `q${Date.now().toString(36)}${(n++).toString(36)}`;
export const blankQ = (type: QType = 'mcq_single'): Q => ({ id: nid(), type, text: '', options: type.startsWith('mcq') ? ['', '', '', ''] : [], answer: [], value: null, tolerance: 0, marks: 4, negative: type.startsWith('mcq') ? 1 : 0, solution: '', rubric: '', chapter: '' });

function QEditor({ q, i, paper, set, remove, move }: { q: Q; i: number; paper: boolean; set: (q: Q) => void; remove: () => void; move: (d: -1 | 1) => void }) {
  const mcq = q.type === 'mcq_single' || q.type === 'mcq_multi';
  return (
    <li className="rounded-xl border border-line p-3" data-testid="dpp-question">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-sm font-semibold">Q{i + 1}</span>
        <select value={q.type} onChange={(e) => { const t = e.target.value as QType; set({ ...q, type: t, options: t.startsWith('mcq') ? (q.options.length ? q.options : ['', '', '', '']) : [], answer: t === 'mcq_single' ? q.answer.slice(0, 1) : t === 'mcq_multi' ? q.answer : [] }); }} className="input py-1 text-sm" aria-label={`Question ${i + 1} type`}>
          {Object.entries(QT).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <label className="flex items-center gap-1 text-xs">Marks <input type="number" min={0.5} step={0.5} value={q.marks} onChange={(e) => set({ ...q, marks: Number(e.target.value) })} className="input w-16 py-1 text-sm" /></label>
        {q.type !== 'short' && <label className="flex items-center gap-1 text-xs">Negative <input type="number" min={0} step={0.25} value={q.negative} onChange={(e) => set({ ...q, negative: Number(e.target.value) })} className="input w-16 py-1 text-sm" /></label>}
        <span className="ml-auto flex gap-1 text-xs">
          <button type="button" onClick={() => move(-1)} aria-label="Move up" className="rounded border border-line px-2">↑</button>
          <button type="button" onClick={() => move(1)} aria-label="Move down" className="rounded border border-line px-2">↓</button>
          <button type="button" onClick={remove} className="rounded border border-line px-2 text-red-700 dark:text-red-300">Remove</button>
        </span>
      </div>
      {!paper && <textarea value={q.text} onChange={(e) => set({ ...q, text: e.target.value })} rows={2} maxLength={3000} placeholder="Question" aria-label={`Question ${i + 1}`} className="input mt-2 w-full text-sm" />}
      {mcq && (
        <div className="mt-2 grid gap-1 sm:grid-cols-2">
          {q.options.map((o, k) => (
            <label key={k} className="flex items-center gap-2 text-sm">
              <input type={q.type === 'mcq_single' ? 'radio' : 'checkbox'} name={`ans-${q.id}`} checked={q.answer.includes(k)} onChange={() => set({ ...q, answer: q.type === 'mcq_single' ? [k] : q.answer.includes(k) ? q.answer.filter((x) => x !== k) : [...q.answer, k].sort() })} className="accent-maroon" aria-label={`Option ${L[k]} is correct`} />
              <span className="w-4 font-mono text-xs">{L[k]}</span>
              {paper ? <span className="text-xs text-muted">option {L[k]}</span> : <input value={o} onChange={(e) => set({ ...q, options: q.options.map((x, j) => (j === k ? e.target.value : x)) })} maxLength={500} className="input flex-1 py-1 text-sm" aria-label={`Option ${L[k]}`} />}
            </label>
          ))}
          <span className="flex gap-2 text-xs">
            {q.options.length < 6 && <button type="button" onClick={() => set({ ...q, options: [...q.options, ''] })} className="underline">+ option</button>}
            {q.options.length > 2 && <button type="button" onClick={() => set({ ...q, options: q.options.slice(0, -1), answer: q.answer.filter((a) => a < q.options.length - 1) })} className="underline">− option</button>}
          </span>
        </div>
      )}
      {q.type === 'numerical' && (
        <div className="mt-2 flex flex-wrap gap-3 text-sm">
          <label className="flex items-center gap-1">Answer <input type="number" step="any" value={q.value ?? ''} onChange={(e) => set({ ...q, value: e.target.value === '' ? null : Number(e.target.value) })} className="input w-28 py-1" /></label>
          <label className="flex items-center gap-1">± allowed <input type="number" step="any" min={0} value={q.tolerance} onChange={(e) => set({ ...q, tolerance: Number(e.target.value) })} className="input w-24 py-1" /></label>
        </div>
      )}
      {q.type === 'short' && <input value={q.rubric} onChange={(e) => set({ ...q, rubric: e.target.value })} maxLength={1000} placeholder="Rubric: what earns the marks (for you while marking)" className="input mt-2 w-full py-1 text-sm" />}
      {!paper && <textarea value={q.solution} onChange={(e) => set({ ...q, solution: e.target.value })} rows={1} maxLength={3000} placeholder="Solution (students see it when solutions open)" className="input mt-2 w-full text-sm" />}
    </li>
  );
}

/** Create / edit a DPP: details, audience, questions (paper + answer key, or built in the app), settings → Save draft · Publish now · Schedule. */
export function DppBuilder({ sections, subjects, chapters, d }: { sections: Section[]; subjects: string[]; chapters: Record<string, string[]>; d: DppDefaults }) {
  const [v, setV] = useState({ title: d.title, subject: d.subject || subjects[0] || '', chapter: d.chapter, topic: d.topic, date: d.date, dueAt: d.dueAt, publishAt: d.publishAt, mode: d.mode, timeLimitMin: d.timeLimitMin, solutionsWhen: d.solutionsWhen });
  const [target, setTarget] = useState<TargetValue>(d.target);
  const [qs, setQs] = useState<Q[]>(d.questions.length ? d.questions : [blankQ()]);
  const [papers, setPapers] = useState<UFile[]>(d.paperFiles);
  const [keys, setKeys] = useState<UFile[]>(d.keyFiles);
  const [bank, setBank] = useState({ chapter: '', count: 5 });
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const paper = v.mode === 'paper';
  const total = qs.reduce((s, q) => s + (Number(q.marks) || 0), 0);
  const ch = chapters[v.subject] ?? [];
  const payload = JSON.stringify({ ...v, target, paperFiles: papers, keyFiles: keys, questions: qs.map((q) => ({ ...q, options: q.type.startsWith('mcq') ? q.options.map((o, k) => o.trim() || (paper ? `Option ${L[k]}` : o)) : [], text: q.text || (paper ? '' : q.text) })), publishAt: v.publishAt || null });
  return (
    <ActionForm action={saveDppAction} reset={false} className="space-y-4">
      {d.id && <input type="hidden" name="id" value={d.id} />}
      <input type="hidden" name="payload" value={payload} />
      <label className="block"><span className="label">Title</span><input value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} required maxLength={160} placeholder="e.g. DPP-12 Rotational Motion" className="input w-full" /></label>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block"><span className="label">Subject</span><select value={v.subject} onChange={(e) => { setV({ ...v, subject: e.target.value }); setTarget({ batchIds: [], studentIds: [], stream: null }); }} className="input w-full">{subjects.map((s) => <option key={s}>{s}</option>)}</select></label>
        <label className="block"><span className="label">Chapter (syllabus)</span><input value={v.chapter} onChange={(e) => setV({ ...v, chapter: e.target.value })} list="dpp-chapters" maxLength={120} className="input w-full" /><datalist id="dpp-chapters">{ch.map((c) => <option key={c} value={c} />)}</datalist></label>
        <label className="block"><span className="label">Topic</span><input value={v.topic} onChange={(e) => setV({ ...v, topic: e.target.value })} maxLength={160} className="input w-full" /></label>
        <label className="block"><span className="label">Date</span><input type="date" value={v.date} onChange={(e) => setV({ ...v, date: e.target.value })} required className="input w-full" /></label>
        <label className="block"><span className="label">Due (date and time)</span><input type="datetime-local" value={v.dueAt} onChange={(e) => setV({ ...v, dueAt: e.target.value })} required className="input w-full" /></label>
        <label className="block"><span className="label">Time limit (minutes, optional)</span><input type="number" min={1} max={300} value={v.timeLimitMin ?? ''} onChange={(e) => setV({ ...v, timeLimitMin: e.target.value ? Number(e.target.value) : null })} className="input w-full" /></label>
      </div>
      <TargetPicker sections={sections} subject={v.subject} value={target} onChange={setTarget} />

      <fieldset>
        <legend className="label">Questions</legend>
        <div className="flex flex-wrap gap-2 text-sm">
          <label className="flex items-center gap-1 rounded-lg border border-line px-3 py-1.5"><input type="radio" checked={!paper} onChange={() => setV({ ...v, mode: 'built' })} className="accent-maroon" /> Build questions in the app</label>
          <label className="flex items-center gap-1 rounded-lg border border-line px-3 py-1.5"><input type="radio" checked={paper} onChange={() => setV({ ...v, mode: 'paper' })} className="accent-maroon" /> Upload a paper + answer key</label>
        </div>
      </fieldset>
      {paper && (
        <div className="grid gap-3 sm:grid-cols-2">
          <FileUploader name="_paper" label="Question paper (PDF or image)" initial={d.paperFiles} onChange={setPapers} max={5} hint="PDF, JPG or PNG · up to 50 MB" testId="dpp-paper" />
          <FileUploader name="_key" label="Answer key / solutions file (optional; students get it when solutions open)" initial={d.keyFiles} onChange={setKeys} max={5} hint="PDF, JPG or PNG · up to 50 MB" />
          <p className="text-xs text-muted sm:col-span-2">Add one row per question in the paper below with its type and correct answer, so the app can mark it.</p>
        </div>
      )}
      <ol className="space-y-3">
        {qs.map((q, i) => (
          <QEditor key={q.id} q={q} i={i} paper={paper} set={(x) => setQs(qs.map((y) => (y.id === q.id ? x : y)))} remove={() => setQs(qs.filter((y) => y.id !== q.id))} move={(dir) => { const j = i + dir; if (j < 0 || j >= qs.length) return; const c = [...qs]; [c[i], c[j]] = [c[j], c[i]]; setQs(c); }} />
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {(['mcq_single', 'mcq_multi', 'numerical', 'short'] as QType[]).map((t) => <button key={t} type="button" onClick={() => setQs([...qs, blankQ(t)])} className="btn-outline py-1 text-xs">+ {QT[t]}</button>)}
        <span className="text-muted">{qs.length} questions · {total} marks</span>
      </div>
      {!paper && ['Physics', 'Chemistry', 'Mathematics', 'Biology'].includes(v.subject) && (
        <div className="flex flex-wrap items-end gap-2 rounded-xl bg-bg p-3 text-sm">
          <span className="w-full text-xs font-semibold uppercase tracking-wider text-muted">Pick from the question bank</span>
          <select value={bank.chapter} onChange={(e) => setBank({ ...bank, chapter: e.target.value })} className="input py-1 text-sm"><option value="">Any chapter</option>{ch.map((c) => <option key={c}>{c}</option>)}</select>
          <input type="number" min={1} max={20} value={bank.count} onChange={(e) => setBank({ ...bank, count: Number(e.target.value) })} className="input w-16 py-1 text-sm" aria-label="How many" />
          <button type="button" disabled={pending} onClick={() => start(async () => { const got = await bankQuestionsAction(v.subject, bank.chapter, bank.count); setQs([...qs.filter((q) => q.text.trim() || q.options.some((o) => o.trim())), ...got]); setMsg(`${got.length} question(s) added. Check them before publishing.`); })} className="btn-outline py-1 text-xs">{pending ? 'Adding…' : 'Add questions'}</button>
          {msg && <span className="text-xs text-muted">{msg}</span>}
        </div>
      )}
      <fieldset className="text-sm">
        <legend className="label">Solutions open</legend>
        <label className="mr-4 inline-flex items-center gap-1"><input type="radio" checked={v.solutionsWhen === 'after_due'} onChange={() => setV({ ...v, solutionsWhen: 'after_due' })} className="accent-maroon" /> after the due time</label>
        <label className="inline-flex items-center gap-1"><input type="radio" checked={v.solutionsWhen === 'immediately'} onChange={() => setV({ ...v, solutionsWhen: 'immediately' })} className="accent-maroon" /> immediately after the student submits</label>
      </fieldset>
      <p className="text-xs text-muted">MCQ and numerical answers are marked automatically. Short answers wait for you to mark them, then Publish marks.</p>
      <div className="sticky bottom-0 -mx-4 flex flex-wrap items-end gap-2 border-t border-line bg-surface px-4 py-3">
        <Submit name="intent" value="draft" className="btn-outline py-2">Save draft</Submit>
        <Submit name="intent" value="publish" className="btn-primary py-2">Publish now</Submit>
        <label className="flex flex-col text-xs"><span className="label">Schedule for</span><input type="datetime-local" value={v.publishAt} onChange={(e) => setV({ ...v, publishAt: e.target.value })} className="input py-1.5 text-sm" /></label>
        <Submit name="intent" value="schedule" className="btn-outline py-2">Schedule</Submit>
      </div>
    </ActionForm>
  );
}
