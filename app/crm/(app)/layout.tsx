import Link from 'next/link';
import type { ReactNode } from 'react';
import { logoutAction } from '@/app/crm/actions';
import { LangSwitch, ThemeToggle } from '@/components/HeaderControls';
import { getLang } from '@/lib/i18n-server';
import { dictFor, translate } from '@/lib/crm-i18n';
import { RoleSwitcher } from '@/components/crm/RoleSwitcher';
import { CrmBreadcrumb, CrmSidebar, QuickAccess } from '@/components/crm/CrmSidebar';
import { Crest } from '@/components/ui';
import { OPERATING_PRINCIPLE } from '@/content/admissionSystem';
import { inboxCounts } from '@/lib/chat/inbox';
import { requireStaff } from '@/lib/crm/auth';
import { can } from '@/lib/crm/permissions';
import { ROLE_LABELS } from '@/lib/crm/types';
import { homeFor } from '@/lib/crm/home';
import { crmNavItems, NAV_GROUPS } from '@/lib/crm/navItems';
import { quickAccess } from '@/lib/crm/quickAccess';
import { staffViewer } from '@/lib/kb/service';
import { teachingDuties } from '@/lib/school/common';

export const dynamic = 'force-dynamic';

export default async function CrmShell({ children }: { children: ReactNode }) {
  const user = await requireStaff();
  const inbox = await inboxCounts(user);
  const allRoles = user.allRoles ?? user.roles;
  const switchable = allRoles.length > 1;
  const roleOptions = allRoles.map((r) => ({ value: r, label: ROLE_LABELS[r] }));
  const admissions = can(user, 'lead.call') || can(user, 'lead.viewAll') || can(user, 'visit.view');
  const home = homeFor(user.roles[0]);
  const kbViewer = await staffViewer(user);
  // the same menu as always (every item, condition and page), now grouped: see lib/crm/navItems.ts
  // Teaching Staff: "My Mentees" / "Class Teacher" appear only for teachers who have mentees / a section
  const duties = user.roles[0] === 'teaching_staff' ? await teachingDuties(user.id) : undefined;
  const nav = crmNavItems(user, { inbox, kbViewer, duties });
  const quick = quickAccess(nav, home);
  const waiting = inbox.waiting + inbox.unreadMine;
  const bell = can(user, 'inbox.reply') ? { href: '/crm/inbox', label: waiting > 0 ? `Chat inbox: ${waiting} waiting` : 'Chat inbox' } : { href: '/crm/notices', label: 'Notices' };
  const initials = user.fullName.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  const lang = getLang();
  const brand = (
    <Link href={home} className="flex min-w-0 items-center gap-2.5">
      <Crest size={36} />
      <span className="min-w-0 leading-tight">
        <span className="block truncate font-display text-[15px] font-bold text-white">Bhargava CRM</span>
        <span className="block truncate text-[10.5px] uppercase tracking-[0.14em] text-gold-300">{admissions ? 'Admissions & staff' : 'Staff portal'}</span>
      </span>
    </Link>
  );
  const footer = (
    <div>
      <div className="flex items-center gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gold text-xs font-bold text-navy-950" aria-hidden>{initials}</span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-white">{user.fullName}</p>
          {!switchable && <p className="truncate text-xs text-white/60">{ROLE_LABELS[user.roles[0]]}</p>}
        </div>
      </div>
      {switchable && <RoleSwitcher roles={roleOptions} active={user.roles[0]} />}
      <div className="mt-3 flex gap-4">
        <Link href="/crm/account" className="text-xs text-white/70 underline hover:text-white">
          My account
        </Link>
        <form action={logoutAction}>
          <button className="text-xs text-white/70 underline hover:text-white">Sign out</button>
        </form>
      </div>
    </div>
  );
  return (
    <div className="lg:grid lg:min-h-screen lg:grid-cols-[264px_1fr] print:block">
      <CrmSidebar items={nav} groups={NAV_GROUPS} brand={brand} footer={footer} />
      <div className="min-w-0">
        <header className="sticky top-0 z-30 border-b border-line bg-surface/95 px-4 py-2.5 backdrop-blur print:hidden lg:px-8">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <CrmBreadcrumb items={nav} groups={NAV_GROUPS} home={home} />
              <p className="hidden truncate text-[11px] text-muted/80 xl:block" title={OPERATING_PRINCIPLE}>
                {OPERATING_PRINCIPLE}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <form action="/crm/search" method="get" role="search" className="hidden sm:block" data-testid="global-search">
                <input name="q" placeholder="Search students…" aria-label="Search everywhere" className="w-48 rounded-lg border border-line bg-bg px-3 py-1.5 text-sm text-ink placeholder:text-muted focus:border-gold focus:bg-surface focus:outline-none focus:ring-2 focus:ring-gold/30 lg:w-64" />
              </form>
              <Link href="/crm/search" aria-label="Search" className="grid h-9 w-9 place-items-center rounded-lg border border-line text-muted hover:text-heading sm:hidden">
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
              </Link>
              <Link href={bell.href} aria-label={bell.label} title={bell.label} className="relative grid h-9 w-9 place-items-center rounded-lg border border-line text-muted hover:text-heading">
                <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 0 0 4 0" /></svg>
                {waiting > 0 && <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-maroon px-1 text-[10px] font-bold text-white">{waiting}</span>}
              </Link>
              {switchable && (
                <div className="lg:hidden">
                  <RoleSwitcher roles={roleOptions} active={user.roles[0]} variant="bar" />
                </div>
              )}
              <LangSwitch current={lang} label={lang === 'en' ? 'Language of the staff screens' : translate(dictFor(lang as 'te'), 'Language of the staff screens') ?? 'Language'} tone="light" />
              <ThemeToggle />
              <Link href="/crm/account" className="hidden items-center gap-2 rounded-lg py-1 pl-1 pr-2 hover:bg-bg md:flex" title="My account">
                <span className="grid h-8 w-8 place-items-center rounded-full bg-navy text-[11px] font-bold text-white dark:bg-gold dark:text-navy-950" aria-hidden>{initials}</span>
                <span className="hidden max-w-[9rem] truncate text-sm font-medium text-heading xl:block">{user.fullName}</span>
              </Link>
              <form action={logoutAction} className="lg:hidden">
                <button className="text-xs underline">Sign out</button>
              </form>
            </div>
          </div>
        </header>
        {user.viewedBy && (
          <div role="status" className="flex flex-wrap items-center justify-between gap-2 bg-maroon px-4 py-2 text-sm text-white lg:px-8">
            <span>Viewing as <strong>{user.fullName}</strong> ({ROLE_LABELS[user.roles[0]]}): read-only, every page you open is as they see it.</span>
            <a href="/crm/view-as/stop" className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-maroon">Stop viewing</a>
          </div>
        )}
        <QuickAccess tiles={quick} home={home} />
        <main className="px-4 py-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
