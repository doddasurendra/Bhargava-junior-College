import { isNA } from '@/lib/studentRecords/calc';
import { labelOf, SECTION, type FieldDef } from '@/lib/studentRecords/fields';

const inputType = (f: FieldDef) => (f.type === 'phone' ? 'tel' : f.type === 'email' ? 'email' : f.type === 'date' ? 'date' : f.type === 'time' ? 'time' : 'text');
const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });

export function fmtValue(f: FieldDef | undefined, v: unknown): string {
  if (v === null || v === undefined || v === '') return '—';
  if (isNA(v)) return String(v);
  if (f?.type === 'money' && typeof v === 'number') return money.format(v);
  if (f?.type === 'percent' && typeof v === 'number') return `${v}%`;
  if (f?.type === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(String(v))) return new Date(`${v}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  return String(v);
}

/** Inputs for one section, named `${section}.${field}` (auto fields are shown read-only). */
/** noRequired: tabbed forms hide some fields, and browsers refuse to submit a hidden required field, so the server checks instead. */
export function FieldInputs({ section, values = {}, lang = 'en', locked = [], suggest, noRequired = false }: { section: string; values?: Record<string, unknown>; lang?: string; locked?: string[]; suggest?: Record<string, string>; noRequired?: boolean }) {
  const def = SECTION[section];
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {def.fields.map((f) => {
        const name = `${section}.${f.key}`;
        const v = values[f.key];
        const dv = v === null || v === undefined ? '' : String(v);
        const label = <span className="label">{labelOf(f, lang)}{f.required && !f.auto ? <span className="text-maroon dark:text-gold"> *</span> : null}{f.auto ? <span className="ml-1 rounded bg-bg px-1 text-[10px] uppercase text-muted">auto</span> : null}</span>;
        if (f.auto) return <label key={f.key} className="block">{label}<input disabled value={fmtValue(f, v)} className="input bg-bg" readOnly /></label>;
        const dis = locked.includes(f.key);
        if (f.options) {
          const opts = dv && !f.options.includes(dv) ? [dv, ...f.options] : f.options;
          return <label key={f.key} className="block">{label}<select name={name} defaultValue={dv || suggest?.[f.key] || ''} disabled={dis} className="input" required={f.required && !noRequired}><option value="">—</option>{opts.map((o) => <option key={o} value={o}>{o}</option>)}</select></label>;
        }
        if (f.type === 'textarea') return <label key={f.key} className="block sm:col-span-2 lg:col-span-3">{label}<textarea name={name} defaultValue={dv} disabled={dis} rows={2} maxLength={1000} className="input" /></label>;
        const isDate = f.type === 'date' && (!dv || /^\d{4}-\d{2}-\d{2}$/.test(dv));
        return (
          <label key={f.key} className="block">{label}
            <input name={name} type={isDate ? 'date' : f.type === 'date' ? 'text' : inputType(f)} defaultValue={dv || suggest?.[f.key] || ''} disabled={dis} required={f.required && !noRequired} className={`input ${['phone', 'pin', 'number', 'money'].includes(f.type) || f.key === 'collegeId' ? 'font-mono' : ''}`}
              inputMode={['phone', 'pin', 'number', 'money', 'percent', 'year'].includes(f.type) ? 'numeric' : undefined}
              pattern={noRequired ? undefined : f.type === 'phone' ? '(N/A.*|[6-9][0-9]{9})' : f.type === 'pin' ? '[0-9]{6}' : undefined}
              maxLength={200} placeholder={f.note ?? (f.type === 'phone' ? '10-digit mobile' : undefined)} />
          </label>
        );
      })}
    </div>
  );
}

/** Read-only grid of one section. `mask` replaces phone values (roles without contact permission). */
export function FieldView({ section, values = {}, lang = 'en', mask }: { section: string; values?: Record<string, unknown>; lang?: string; mask?: (v: unknown) => string }) {
  const def = SECTION[section];
  return (
    <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
      {def.fields.map((f) => (
        <div key={f.key} className="min-w-0">
          <dt className="text-[11px] uppercase tracking-wide text-muted">{labelOf(f, lang)}</dt>
          <dd className={`break-words ${f.type === 'phone' || f.key === 'collegeId' ? 'font-mono' : ''}`} data-field={`${section}.${f.key}`}>{f.type === 'phone' && mask ? mask(values[f.key]) || '—' : fmtValue(f, values[f.key])}</dd>
        </div>
      ))}
    </dl>
  );
}
