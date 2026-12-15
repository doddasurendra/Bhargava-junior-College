'use client';
import { useState } from 'react';
import { saveMarksAction } from '@/app/crm/teaching-actions';
import { ActionForm, Submit } from '@/components/crm/forms';

/** Rows = students, one marks cell each (number or AB) and a subject remark. Save as draft, then Publish results. */
export function MarksGrid({ testId, subject, max, published, rows }: { testId: string; subject: string; max: number; published: boolean; rows: { studentId: string; name: string; collegeId: string; value: string; remark: string }[] }) {
  const [vals, setVals] = useState<Record<string, string>>(() => Object.fromEntries(rows.map((r) => [r.studentId, r.value])));
  const bad = (v: string) => v.trim() !== '' && !/^(ab|a|absent)$/i.test(v.trim()) && (!Number.isFinite(Number(v)) || Number(v) > max || Number(v) < -max);
  const errors = rows.filter((r) => bad(vals[r.studentId] ?? '')).length;
  const filled = rows.filter((r) => (vals[r.studentId] ?? '').trim()).length;
  return (
    <ActionForm action={saveMarksAction} reset={false} className="space-y-3">
      <input type="hidden" name="testId" value={testId} />
      <input type="hidden" name="subject" value={subject} />
      <p className="text-xs text-muted">Marks out of <span className="font-semibold">{max}</span>. Type <span className="font-mono">AB</span> for absent (not ranked). Blank = not entered. {filled}/{rows.length} entered.</p>
      <div className="overflow-x-auto">
        <table className="w-full text-sm" data-testid="marks-grid">
          <thead><tr className="text-left text-xs text-muted"><th className="py-1">Student</th><th className="w-24">Marks</th><th>Remark (report card)</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.studentId} className="border-t border-line align-top">
                <td className="py-1.5 pr-2">{r.name}<span className="block font-mono text-[11px] text-muted">{r.collegeId}</span></td>
                <td className="py-1.5 pr-2">
                  <input name={`m:${r.studentId}`} value={vals[r.studentId] ?? ''} onChange={(e) => setVals({ ...vals, [r.studentId]: e.target.value })} inputMode="decimal" aria-label={`Marks for ${r.name}`} aria-invalid={bad(vals[r.studentId] ?? '')} className={`input w-20 py-1 text-right font-mono ${bad(vals[r.studentId] ?? '') ? 'border-red-500 ring-1 ring-red-400' : ''}`} />
                </td>
                <td className="py-1.5"><input name={`r:${r.studentId}`} defaultValue={r.remark} maxLength={500} aria-label={`Remark for ${r.name}`} className="input w-full min-w-40 py-1 text-sm" /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {errors > 0 && <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-300">{errors} mark(s) are not valid: use a number up to {max}, or AB.</p>}
      <div className="sticky bottom-0 -mx-4 flex flex-wrap gap-2 border-t border-line bg-surface px-4 py-3">
        <Submit name="intent" value="draft" className="btn-outline py-2">Save as draft</Submit>
        {!published && (
          <button type="submit" name="intent" value="publish" disabled={errors > 0} onClick={(e) => { if (!window.confirm(`Publish ${subject} results? Students and parents see the marks at once.`)) e.preventDefault(); }} className="btn-primary py-2" data-testid="publish-results">Publish results</button>
        )}
        {published && <span className="self-center text-sm text-muted">Published: students see these marks. Changes go live when saved.</span>}
      </div>
    </ActionForm>
  );
}
