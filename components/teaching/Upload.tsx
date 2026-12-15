'use client';
import { useEffect, useRef, useState } from 'react';

export interface UFile { key: string; name: string; mime: string; size: number }

const kb = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
export const ACCEPT = '.pdf,.docx,.pptx,.jpg,.jpeg,.png,.mp4';

/**
 * Drag & drop (or tap to choose) several files at once. Each file goes straight to private storage through a
 * one-time upload URL (max 50 MB); the form only carries the list of uploaded files (hidden JSON input).
 */
export function FileUploader({ name, initial = [], label = 'Files', hint = 'PDF, DOCX, PPTX, JPG/PNG or MP4 · up to 50 MB each · several at once', max = 10, testId, onChange }: { name: string; initial?: UFile[]; label?: string; hint?: string; max?: number; testId?: string; onChange?: (f: UFile[]) => void }) {
  const [files, setFiles] = useState<UFile[]>(initial);
  const cb = useRef(onChange);
  cb.current = onChange;
  useEffect(() => { cb.current?.(files); }, [files]);
  const [busy, setBusy] = useState<Record<string, number>>({});
  const [err, setErr] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  async function upload(list: FileList | File[]) {
    setErr(null);
    for (const f of Array.from(list)) {
      if (files.length + Object.keys(busy).length >= max) { setErr(`At most ${max} files.`); break; }
      setBusy((b) => ({ ...b, [f.name]: 0 }));
      try {
        const r = await fetch('/api/teaching/upload-url', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: f.name, mime: f.type, size: f.size }) });
        const j = (await r.json()) as { key?: string; mime?: string; url?: string; headers?: Record<string, string>; error?: string };
        if (!r.ok || !j.url || !j.key) throw new Error(j.error ?? 'Upload could not start.');
        await new Promise<void>((resolve, reject) => {
          const x = new XMLHttpRequest();
          x.open('PUT', j.url!);
          x.setRequestHeader('Content-Type', j.mime ?? f.type);
          x.setRequestHeader('x-upsert', 'false');
          x.upload.onprogress = (e) => e.lengthComputable && setBusy((b) => ({ ...b, [f.name]: Math.round((e.loaded / e.total) * 100) }));
          x.onload = () => (x.status < 300 ? resolve() : reject(new Error(`Upload failed (${x.status}).`)));
          x.onerror = () => reject(new Error('Upload failed: check the connection.'));
          x.send(f);
        });
        setFiles((fs) => [...fs, { key: j.key!, name: f.name, mime: j.mime ?? f.type, size: f.size }]);
      } catch (e) {
        setErr(`${f.name}: ${(e as Error).message}`);
      } finally {
        setBusy((b) => { const c = { ...b }; delete c[f.name]; return c; });
      }
    }
  }

  return (
    <div data-testid={testId}>
      <span className="label">{label}</span>
      <input type="hidden" name={name} value={JSON.stringify(files)} />
      <div
        role="button"
        tabIndex={0}
        onClick={() => input.current?.click()}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && input.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); void upload(e.dataTransfer.files); }}
        className={`flex min-h-24 cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-5 text-center text-sm ${over ? 'border-maroon bg-maroon/5 dark:border-gold' : 'border-line'}`}
      >
        <span className="font-semibold text-heading">Drop files here or tap to choose</span>
        <span className="mt-1 text-xs text-muted">{hint}</span>
        <input ref={input} type="file" multiple accept={ACCEPT} className="hidden" onChange={(e) => { if (e.target.files) void upload(e.target.files); e.target.value = ''; }} />
      </div>
      {err && <p role="alert" className="mt-2 text-xs font-medium text-red-700 dark:text-red-300">{err}</p>}
      {(files.length > 0 || Object.keys(busy).length > 0) && (
        <ul className="mt-2 space-y-1 text-sm">
          {files.map((f) => (
            <li key={f.key} className="flex items-center justify-between gap-2 rounded-lg bg-bg px-3 py-1.5">
              <span className="min-w-0 truncate">{f.name} <span className="text-xs text-muted">· {kb(f.size)}</span></span>
              <button type="button" onClick={() => setFiles(files.filter((x) => x.key !== f.key))} className="text-xs font-semibold text-maroon underline dark:text-gold">Remove</button>
            </li>
          ))}
          {Object.entries(busy).map(([n, p]) => <li key={n} className="rounded-lg bg-bg px-3 py-1.5 text-muted">{n} · uploading {p}%</li>)}
        </ul>
      )}
    </div>
  );
}

export interface Section { id: string; name: string; stream: 'MPC' | 'BiPC'; subjects: string[]; students: { id: string; name: string; collegeId: string }[] }
export interface TargetValue { batchIds: string[]; studentIds: string[]; stream: 'MPC' | 'BiPC' | null }

/** Who gets it: sections, a whole stream (your own sections in it), or individual students. Only sections where you teach the subject. */
export function TargetPicker({ sections, subject, value, onChange }: { sections: Section[]; subject: string; value: TargetValue; onChange: (v: TargetValue) => void }) {
  const mine = sections.filter((s) => s.subjects.includes(subject));
  const [q, setQ] = useState('');
  const pool = mine.flatMap((s) => s.students.map((x) => ({ ...x, section: s.name })));
  const found = q.trim().length >= 2 ? pool.filter((x) => `${x.name} ${x.collegeId}`.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 8) : [];
  const toggle = (arr: string[], id: string) => (arr.includes(id) ? arr.filter((x) => x !== id) : [...arr, id]);
  if (!subject) return <p className="text-sm text-muted">Choose the subject first.</p>;
  if (!mine.length) return <p className="text-sm text-red-700 dark:text-red-300">You don’t teach {subject} in any section on the timetable.</p>;
  const streams = [...new Set(mine.map((s) => s.stream))];
  return (
    <fieldset className="space-y-3" data-testid="target-picker">
      <legend className="label">Who gets it</legend>
      <div className="flex flex-wrap gap-2">
        {mine.map((s) => (
          <label key={s.id} className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm ${value.batchIds.includes(s.id) ? 'border-navy bg-navy/5 dark:border-gold' : 'border-line'}`}>
            <input type="checkbox" checked={value.batchIds.includes(s.id)} onChange={() => onChange({ ...value, batchIds: toggle(value.batchIds, s.id) })} className="h-4 w-4 accent-maroon" />
            {s.name} <span className="text-xs text-muted">({s.students.length})</span>
          </label>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-xs text-muted">Whole stream:</span>
        {streams.map((st) => (
          <label key={st} className="flex items-center gap-1">
            <input type="checkbox" checked={value.stream === st} onChange={() => onChange({ ...value, stream: value.stream === st ? null : st })} className="h-4 w-4 accent-maroon" /> {st} <span className="text-xs text-muted">(your {st} sections)</span>
          </label>
        ))}
      </div>
      <div>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Add individual students: name or register number" aria-label="Find a student" className="input w-full text-sm" />
        {found.length > 0 && (
          <ul className="mt-1 rounded-lg border border-line text-sm">
            {found.map((x) => <li key={x.id}><button type="button" onClick={() => { onChange({ ...value, studentIds: toggle(value.studentIds, x.id) }); setQ(''); }} className="w-full px-3 py-1.5 text-left hover:bg-bg">{value.studentIds.includes(x.id) ? '✓ ' : ''}{x.name} <span className="text-xs text-muted">{x.collegeId} · {x.section}</span></button></li>)}
          </ul>
        )}
        {value.studentIds.length > 0 && (
          <p className="mt-2 flex flex-wrap gap-1">
            {value.studentIds.map((id) => { const x = pool.find((p) => p.id === id); return <button type="button" key={id} onClick={() => onChange({ ...value, studentIds: value.studentIds.filter((s) => s !== id) })} className="rounded-full bg-bg px-2 py-0.5 text-xs">{x?.name ?? 'Student'} ✕</button>; })}
          </p>
        )}
      </div>
    </fieldset>
  );
}
