'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';

type Hit = { collegeId: string; name: string; cls: string; campus: string; viewOnly: boolean };

/**
 * Student 360 search: one box. An exact Register Number (or Application Number) opens the student; a partial number
 * or a name lists matches. Suggestions after 3 characters (debounced). Filters never apply to this search.
 */
export function StudentSearch({ initial = '' }: { initial?: string }) {
  const [q, setQ] = useState(initial);
  const [hits, setHits] = useState<Hit[]>([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [searching, setSearching] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => {
    window.clearTimeout(timer.current);
    if (q.trim().length < 3) { setHits([]); return; }
    timer.current = window.setTimeout(async () => {
      setBusy(true);
      try {
        const r = await fetch(`/api/crm/students/suggest?q=${encodeURIComponent(q.trim())}`, { cache: 'no-store' });
        if (r.ok) setHits(((await r.json()) as { rows: Hit[] }).rows);
      } catch { /* suggestions are optional */ } finally { setBusy(false); }
    }, 300);
    return () => window.clearTimeout(timer.current);
  }, [q]);
  return (
    <form method="get" action="/crm/students" role="search" className="relative" onSubmit={() => setSearching(true)} data-testid="student-search">
      <label htmlFor="student-search" className="label">Enter Register Number (e.g. BJC-2027-JEE-0023), Application Number or name</label>
      <div className="flex gap-2">
        <input id="student-search" name="q" value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onBlur={() => window.setTimeout(() => setOpen(false), 150)}
          autoComplete="off" spellCheck={false} placeholder="BJC-2027-JEE-0023" className="input flex-1 py-3 font-mono text-base" aria-autocomplete="list" aria-controls="student-suggestions" data-testid="student-search-input" />
        <button className="btn-primary min-w-[96px] py-3" data-testid="student-search-button" disabled={searching}>
          {searching ? <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent align-middle" aria-label="Searching…" /> : 'Search'}
        </button>
      </div>
      {open && q.trim().length >= 3 && (busy || hits.length > 0) && (
        <ul id="student-suggestions" role="listbox" className="absolute z-30 mt-1 w-full overflow-hidden rounded-xl border border-line bg-surface shadow-lg" data-testid="student-suggestions">
          {busy && hits.length === 0 && <li className="px-3 py-2 text-sm text-muted">Searching…</li>}
          {hits.map((h) => (
            <li key={h.collegeId} role="option" aria-selected={false}>
              <Link href={`/crm/students/${h.collegeId}`} className="flex flex-wrap items-baseline justify-between gap-2 px-3 py-2 text-sm hover:bg-bg">
                <span><span className="font-mono font-semibold text-heading">{h.collegeId}</span> · {h.name}</span>
                <span className="text-xs text-muted">{h.cls} · {h.campus}{h.viewOnly ? ' · view only' : ''}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}
