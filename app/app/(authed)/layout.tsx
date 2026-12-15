import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Crest } from '@/components/ui';
import { college } from '@/content/college';
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { pendingAllowed } from '@/lib/app/pendingAccess';
import { ADMIN_OFFICE_PHONE, PARENT_CONTACT_LINE, parentBlocked } from '@/lib/app/parentAccess';
import { st as sText } from '@/lib/app/signupText';
import { getLang } from '@/lib/i18n-server';
import { hasConsent, requireAppUser } from '@/lib/app/service';
import { mustChangePassword } from '@/lib/app/studentAccount';
import { logoutAction, switchProfileAction } from '../actions';
import { AppNav } from './AppNav';
import { LiveRefresh } from '@/components/LiveRefresh';
import { ChatWidget } from '@/components/ChatWidget';
import { getContent } from '@/lib/cms';
import { AppBell } from '@/components/teaching/AppLive';
import { topicFor, unreadCount } from '@/lib/teaching/notify';
import { releaseDue } from '@/lib/teaching/service';
import { tt } from '@/lib/teaching/i18n';
import { usingSupabase } from '@/lib/crm/repo';

export const metadata: Metadata = { title: { default: 'Student & Parent app', template: '%s · Bhargava' }, robots: { index: false } };
export const dynamic = 'force-dynamic';

export default async function AppShell({ children }: { children: ReactNode }) {
  const u = await requireAppUser();
  // DPDP Act 2023: notice and consent before showing any personal records (§9A.4)
  if (!(await hasConsent(u.phone))) redirect('/app/consent');
  const p = u.active;
  // a temporary password from the admin office must be replaced before anything else (STUDENT RECORDS §5)
  if (p?.kind === 'student' && !p.pending && p.collegeId && !(headers().get('x-bjc-path') ?? '').startsWith('/app/change-password') && (await mustChangePassword(p.collegeId))) redirect('/app/change-password');
  const pending = p?.kind === 'student' && !!p.pending;
  // server-side gate: a pending sign-up never renders batch-specific or private pages
  const blocked = pending && !pendingAllowed(headers().get('x-bjc-path'));
  // parents: no knowledge base and no teacher messaging (refused even when the URL is typed in)
  const parentOff = p?.kind === 'parent' && parentBlocked(headers().get('x-bjc-path'));
  const lang = getLang();
  const { fees, bsat, hostel } = await getContent();
  // the bell: notifications for a student or a parent (scheduled notes/DPPs whose time has come are released first)
  const me = !pending && (p?.kind === 'student' || p?.kind === 'parent') ? { audience: p.kind, studentId: p.studentId } : null;
  const audience = me?.audience ?? null;
  if (me) await releaseDue().catch((e) => console.error('[app] release', (e as Error).message));
  const unread = me ? await unreadCount(me.audience, me.studentId).catch(() => 0) : 0;
  const realtime = me && usingSupabase() && process.env.SUPABASE_ANON_KEY ? { url: process.env.SUPABASE_URL!, key: process.env.SUPABASE_ANON_KEY, topic: topicFor(me.audience, me.studentId) } : null;
  return (
    <div className="mx-auto min-h-screen max-w-md bg-bg pb-40">
      <header className="sticky top-0 z-30 border-b border-line bg-surface/95 px-4 py-3 shadow-[0_1px_8px_rgba(21,28,54,0.04)] backdrop-blur print:hidden">
        <div className="flex items-center gap-3">
          <Link href="/app" aria-label="Home">
            <Crest size={36} />
          </Link>
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-[15px] font-bold text-heading">{p ? p.name : college.name}</p>
            <p className="mt-0.5 truncate text-[11px] font-medium text-maroon dark:text-gold-300">
              {p?.kind === 'parent' ? `Parent view · ${p.collegeId}` : p?.kind === 'student' ? (pending ? 'Student · verification pending' : `Student · ${p.collegeId}`) : p?.kind === 'applicant' ? 'Admission in progress' : p?.kind === 'alumni' ? 'Alumni' : 'No linked student'}
            </p>
          </div>
          {audience && <AppBell initial={unread} label={tt(lang, 'notifications')} realtime={realtime} />}
          <form action={logoutAction}>
            <button className="rounded-lg border border-line px-2.5 py-1.5 text-xs font-semibold text-ink hover:border-maroon/40 hover:text-maroon">Sign out</button>
          </form>
        </div>
        {u.profiles.length > 1 && (
          <nav aria-label="Switch child or profile" className="-mx-1 mt-3 flex gap-1.5 overflow-x-auto px-1 pb-1">
            {u.profiles.map((x) => (
              <form key={x.key} action={switchProfileAction}>
                <input type="hidden" name="key" value={x.key} />
                <input type="hidden" name="back" value="/app" />
                <button
                  aria-pressed={x.key === p?.key}
                  className={`whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium ${x.key === p?.key ? 'border-navy bg-navy text-white dark:border-gold dark:bg-gold dark:text-navy-950' : 'border-line bg-surface text-ink'}`}
                >
                  {x.name.split(' ')[0]}
                  <span className="ml-1 opacity-70">{x.kind === 'parent' ? 'child' : x.kind === 'student' ? 'me' : x.kind === 'alumni' ? 'alumni' : 'application'}</span>
                </button>
              </form>
            ))}
          </nav>
        )}
      </header>
      {pending && <p role="status" data-testid="pending-banner" className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs font-medium text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-100">{sText(lang, 'pendingBanner')}</p>}
      <main className="px-4 py-4">{blocked ? (
        <section className="card p-5 text-sm" data-testid="pending-blocked">
          <p className="font-semibold text-heading">Available after verification</p>
          <p className="mt-1 text-muted">This page shows class-specific or private records (marks, attendance, fees, hostel, parent details). It opens once the admin office verifies your account. Until then you can use Open Book, practice, flashcards, the daily challenge, the knowledge base and notices.</p>
          <Link href="/app/openbook" className="btn-primary mt-3 inline-block px-4 py-2">Go to Open Book</Link>
        </section>
      ) : parentOff ? (
        <section className="card p-5 text-sm" data-testid="page-unavailable">
          <p className="font-semibold text-heading">This page isn’t available</p>
          <p className="mt-1 text-muted">This part of the app is not available in the parent login.</p>
          <a href={`tel:${ADMIN_OFFICE_PHONE.tel}`} className="mt-2 block font-medium text-heading">📞 {PARENT_CONTACT_LINE}</a>
          <Link href="/app" className="btn-primary mt-3 inline-block px-4 py-2">Back to home</Link>
        </section>
      ) : children}</main>
      <LiveRefresh seconds={30} />
      <AppNav kind={pending ? 'pending' : p?.kind ?? null} />
      {/* the assistant answers from this signed-in profile's own records (attendance, homework, marks…) */}
      <ChatWidget facts={{ fees, bsat, hostel }} />
    </div>
  );
}
