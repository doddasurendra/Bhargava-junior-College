'use client';
import { useState, type ReactNode } from 'react';
import { useFormState } from 'react-dom';
import { importAction, type ImportState } from '@/app/crm/records-actions';
import { Submit } from './forms';

/** CRM → Students → Import from Excel: Preview (nothing saved) → Import. Errors per row; upsert by Student ID. */
export function ImportForm() {
  const [st, act] = useFormState<ImportState, FormData>(importAction, {});
  const p = st.plan;
  return (
    <div className="space-y-4">
      <form action={act} className="space-y-3 rounded-2xl border border-line bg-surface p-4" data-testid="import-form">
        <label className="block"><span className="label">Excel workbook (.xlsx, up to 5 MB)</span><input type="file" name="file" accept=".xlsx" required className="input" /></label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="isTest" value="1" className="h-4 w-4 accent-maroon" /> Mark these records as <b>Test</b> data (left out of dashboards; removable). The sample workbook is always imported as Test.</label>
        <div className="flex flex-wrap gap-2">
          <Submit name="mode" value="preview" className="btn-outline py-2 text-sm">1. Preview</Submit>
          <Submit name="mode" value="commit" className="btn-primary py-2 text-sm">2. Import</Submit>
        </div>
        {st.error && <p role="alert" className="text-sm font-semibold text-red-700 dark:text-red-300">{st.error}</p>}
        {st.ok && <p role="status" data-testid="import-message" className="text-sm font-semibold text-green-800 dark:text-green-300">{st.message}</p>}
      </form>
      {p && (
        <div className="space-y-3" data-testid="import-preview">
          <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4 lg:grid-cols-6">
            {Object.entries(st.result ?? p.counts).map(([k, v]) => <div key={k} className="rounded-xl border border-line bg-surface p-2 text-center"><p className="font-mono text-xl text-heading" data-testid={`count-${k}`}>{v}</p><p className="text-[11px] capitalize text-muted">{k}</p></div>)}
          </div>
          <p className="text-xs text-muted">Sheets read: {p.sheetsFound.join(' · ')}{p.sheetsMissing.length ? ` · missing: ${p.sheetsMissing.join(', ')}` : ''}. Not imported: About, Empty Cells Report, Data Quality Notes, Lookups, Original Data (and Fee Summary, used only as a check).</p>
          {p.errors.length > 0 && (
            <details open className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm dark:bg-red-950/30">
              <summary className="font-semibold">{p.errors.length} row error{p.errors.length === 1 ? '' : 's'} (these rows are skipped)</summary>
              <table className="table-base mt-2 text-xs"><thead><tr><th>Sheet</th><th>Row</th><th>Student ID</th><th>Problem</th></tr></thead><tbody>{p.errors.slice(0, 300).map((e, i) => <tr key={i}><td>{e.sheet}</td><td>{e.row}</td><td className="font-mono">{e.studentId}</td><td>{e.message}</td></tr>)}</tbody></table>
            </details>
          )}
          {p.checks.length > 0 && (
            <details className="rounded-xl border border-line bg-surface p-3 text-sm">
              <summary className="font-semibold">{p.checks.length} calculation difference{p.checks.length === 1 ? '' : 's'} vs the workbook&apos;s formulas (the database values are used)</summary>
              <table className="table-base mt-2 text-xs"><thead><tr><th>Student</th><th>Field</th><th>Excel</th><th>Calculated</th></tr></thead><tbody>{p.checks.map((c, i) => <tr key={i}><td className="font-mono">{c.studentId}</td><td>{c.what}</td><td>{c.excel}</td><td>{c.ours}</td></tr>)}</tbody></table>
            </details>
          )}
          <details className="rounded-xl border border-line bg-surface p-3 text-sm">
            <summary className="font-semibold">Students ({p.students.length})</summary>
            <table className="table-base mt-2 text-xs"><thead><tr><th>Student ID</th><th>Name</th><th>Action</th><th>Problems</th></tr></thead><tbody>{p.students.map((x) => <tr key={x.collegeId}><td className="font-mono">{x.collegeId}</td><td>{x.name}</td><td className="capitalize">{x.action}</td><td>{x.problems.join('; ')}</td></tr>)}</tbody></table>
          </details>
        </div>
      )}
    </div>
  );
}

/** Tabbed manual-entry form: every section on its own tab; one Save for the whole record. */
export function Tabs({ tabs }: { tabs: { key: string; label: string; body: ReactNode }[] }) {
  const [cur, setCur] = useState(tabs[0]?.key);
  return (
    <div>
      <div role="tablist" className="mb-3 flex flex-wrap gap-1 border-b border-line">
        {tabs.map((t) => <button key={t.key} type="button" role="tab" aria-selected={cur === t.key} onClick={() => setCur(t.key)} className={`rounded-t-lg px-3 py-1.5 text-sm ${cur === t.key ? 'bg-navy text-white dark:bg-gold dark:text-navy' : 'text-muted hover:text-heading'}`}>{t.label}</button>)}
      </div>
      {tabs.map((t) => <div key={t.key} role="tabpanel" hidden={cur !== t.key}>{t.body}</div>)}
    </div>
  );
}

/** "Mark everyone present" for the section-wise attendance screen. */
export function MarkAllButton({ value = 'Present' }: { value?: string }) {
  return <button type="button" className="btn-outline py-1.5 text-sm" onClick={(e) => { e.currentTarget.form?.querySelectorAll<HTMLSelectElement>('select[name^="st:"]').forEach((s) => (s.value = value)); }}>Mark all {value.toLowerCase()}</button>;
}

/** Select-all checkbox for bulk actions. */
export function CheckAll({ name = 'ids' }: { name?: string }) {
  return <input type="checkbox" aria-label="Select all" className="h-4 w-4 accent-maroon" onChange={(e) => { e.currentTarget.form?.querySelectorAll<HTMLInputElement>(`input[name="${name}"]`).forEach((c) => (c.checked = e.currentTarget.checked)); }} />;
}
