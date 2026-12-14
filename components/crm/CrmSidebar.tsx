'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { NavGroup, NavItem } from '@/lib/crm/navItems';

/** Line icons (24×24, stroke) for the menu groups. */
export const ICONS: Record<string, string> = {
  home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1v-9Z',
  users: 'M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm13 9v-1a4 4 0 0 0-3-3.9M16 4.1a3 3 0 0 1 0 5.8',
  book: 'M4 5a2 2 0 0 1 2-2h12v16H6a2 2 0 0 0-2 2V5Zm0 14a2 2 0 0 1 2-2h12',
  campus: 'M3 21h18M5 21V9l7-5 7 5v12M9 21v-6h6v6',
  money: 'M3 7h18v10H3V7Zm9 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
  chat: 'M21 12a8 8 0 0 1-11.7 7.1L4 20l1-4.3A8 8 0 1 1 21 12Z',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 9a7 7 0 0 1 14 0',
  shield: 'M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6l8-3Z',
  chevron: 'M9 6l6 6-6 6',
  menu: 'M4 7h16M4 12h16M4 17h16',
  close: 'M6 6l12 12M18 6L6 18',
};

export function Icon({ name, className = 'h-[18px] w-[18px]' }: { name: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={ICONS[name]} />
    </svg>
  );
}

/** The item that best matches the current page: the longest href that the path starts with. */
export function activeItem(items: NavItem[], path: string) {
  let best: NavItem | null = null;
  for (const n of items) {
    const h = n.href.split('?')[0];
    if (path === h || (h !== '/crm' && path.startsWith(h + '/'))) if (!best || h.length > best.href.split('?')[0].length) best = n;
  }
  return best ?? (path === '/crm' ? items.find((n) => n.href === '/crm') ?? null : null);
}

const KEY = 'bjc_crm_nav_open';

/**
 * Staff portal sidebar. Every menu item the role is allowed (unchanged list from lib/crm/navItems.ts), folded into
 * groups; the group holding the current page is open. On phones it is a drawer behind the ☰ button.
 */
export function CrmSidebar({ items, groups, brand, footer }: { items: NavItem[]; groups: { key: NavGroup; label: string; icon: string }[]; brand: ReactNode; footer: ReactNode }) {
  const path = usePathname();
  const active = activeItem(items, path);
  const present = useMemo(() => groups.filter((g) => items.some((n) => n.group === g.key)), [groups, items]);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [drawer, setDrawer] = useState(false);

  useEffect(() => {
    let saved: Record<string, boolean> = {};
    try { saved = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { /* ignore */ }
    // small menus stay fully open; bigger ones open the current group (and whatever the person opened before)
    // the Teaching Staff menu (Teaching · My Students · Me) is always shown as one open list
    const all = items.filter((n) => !n.sub).length <= 14 || present.every((g) => g.key === 'teaching' || g.key === 'mystudents' || g.key === 'self');
    const next: Record<string, boolean> = {};
    for (const g of present) next[g.key] = all || g.key === active?.group || g.key === 'home' || saved[g.key] === true;
    setOpen(next);
  }, [present, active?.group, items]);

  useEffect(() => setDrawer(false), [path]);

  const toggle = (k: string) => setOpen((o) => {
    const next = { ...o, [k]: !o[k] };
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* ignore */ }
    return next;
  });

  const list = (
    <nav aria-label="CRM" className="space-y-1">
      {present.map((g) => {
        const gItems = items.filter((n) => n.group === g.key);
        const isOpen = open[g.key] ?? true;
        const hasActive = gItems.some((n) => n === active);
        const badge = gItems.reduce((s, n) => s + (n.badge ?? 0), 0);
        return (
          <div key={g.key}>
            <button type="button" onClick={() => toggle(g.key)} aria-expanded={isOpen} className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-[0.08em] transition hover:bg-white/5 ${hasActive ? 'text-gold-300' : 'text-white/55'}`}>
              <Icon name={g.icon} className="h-4 w-4 shrink-0" />
              <span className="flex-1">{g.label}</span>
              {!isOpen && badge > 0 && <span className="rounded-full bg-gold px-1.5 text-[10px] font-bold text-navy-950">{badge}</span>}
              <Icon name="chevron" className={`h-3.5 w-3.5 shrink-0 transition-transform ${isOpen ? 'rotate-90' : ''}`} />
            </button>
            <ul className={isOpen ? 'mb-2 space-y-0.5' : 'hidden'}>
              {gItems.map((n) => {
                const on = n === active;
                return (
                  <li key={n.href + n.label}>
                    <Link
                      href={n.href}
                      aria-current={on ? 'page' : undefined}
                      className={`${n.sub ? 'py-1 pl-10 text-xs' : 'py-2 pl-9 text-sm font-medium'} flex items-center justify-between gap-2 rounded-lg pr-3 transition ${on ? 'bg-white text-navy-950 shadow-sm' : 'text-white/80 hover:bg-white/10 hover:text-white'}`}
                    >
                      <span className="truncate">{n.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );

  return (
    <>
      {/* phone / tablet bar */}
      <div className="flex items-center justify-between gap-3 bg-navy-950 px-4 py-2.5 text-white print:hidden lg:hidden">
        {brand}
        <button type="button" onClick={() => setDrawer(true)} aria-label="Open menu" aria-expanded={drawer} className="grid h-10 w-10 place-items-center rounded-lg bg-white/10 hover:bg-white/20" data-testid="crm-menu-button">
          <Icon name="menu" className="h-5 w-5" />
        </button>
      </div>
      {drawer && <button type="button" aria-label="Close menu" onClick={() => setDrawer(false)} className="fixed inset-0 z-40 bg-black/40 lg:hidden" />}
      <aside
        className={`bjc-scroll fixed inset-y-0 left-0 z-50 flex w-[284px] max-w-[85vw] flex-col bg-navy-950 text-white/80 transition-transform print:hidden lg:sticky lg:top-0 lg:z-auto lg:h-screen lg:w-auto lg:max-w-none lg:translate-x-0 ${drawer ? 'translate-x-0 shadow-2xl' : '-translate-x-full'}`}
      >
        <div className="flex items-center justify-between gap-2 px-5 pb-4 pt-5">
          {brand}
          <button type="button" onClick={() => setDrawer(false)} aria-label="Close menu" className="grid h-9 w-9 place-items-center rounded-lg bg-white/10 lg:hidden">
            <Icon name="close" className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 px-3 pb-4">{list}</div>
        <div className="border-t border-white/10 px-5 py-4">{footer}</div>
      </aside>
    </>
  );
}

/** "Home › Group › Page" for the current page, from the same menu. */
export function CrmBreadcrumb({ items, groups, home }: { items: NavItem[]; groups: { key: NavGroup; label: string }[]; home: string }) {
  const path = usePathname();
  const a = activeItem(items, path);
  const g = a ? groups.find((x) => x.key === a.group) : null;
  const deeper = a && path !== a.href.split('?')[0];
  return (
    <nav aria-label="Breadcrumb" className="min-w-0 truncate text-xs text-muted">
      <Link href={home} className="hover:text-heading">Home</Link>
      {g && <span> › {g.label}</span>}
      {a && (
        <span>
          {' › '}
          {deeper ? <Link href={a.href} className="hover:text-heading">{a.label}</Link> : <span className="font-semibold text-heading">{a.label}</span>}
        </span>
      )}
    </nav>
  );
}

/** Quick access tiles, shown only on the staff member's own home page. Tiles come from their own menu. */
export function QuickAccess({ tiles, home }: { tiles: { href: string; label: string; help: string }[]; home: string }) {
  const path = usePathname();
  if (path !== home || !tiles.length) return null;
  return (
    <section aria-labelledby="quick-access" className="px-4 pt-6 print:hidden lg:px-8" data-testid="quick-access">
      <h2 id="quick-access" className="mb-3 text-xs font-semibold uppercase tracking-[0.16em] text-muted">Quick access</h2>
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {tiles.map((q) => (
          <li key={q.href}>
            <Link href={q.href} className="card group flex h-full flex-col gap-1 p-4 transition hover:-translate-y-0.5 hover:border-gold hover:shadow-md">
              <span className="flex items-center justify-between gap-2 text-sm font-semibold text-heading">
                {q.label}
                <Icon name="chevron" className="h-4 w-4 shrink-0 text-muted transition group-hover:translate-x-0.5 group-hover:text-maroon" />
              </span>
              <span className="text-xs leading-5 text-muted">{q.help}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
