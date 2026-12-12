import type { Metadata } from 'next';
import Link from 'next/link';
import { Crest } from '@/components/ui';
import { LOGIN_GROUPS } from '@/content/loginTypes';

export const metadata: Metadata = {
  title: 'Log in',
  description: 'Log in to Bhargava Junior College as a student, parent, applicant, alumnus, teacher, principal, management or any staff member.',
  alternates: { canonical: '/login' },
};

/** One simple line icon per login group (same order as LOGIN_GROUPS). */
const GROUP_ICON: Record<string, string> = {
  'Students & families': 'M12 3 2 8l10 5 10-5-10-5Zm-6 7.5V15c0 1.7 2.7 3 6 3s6-1.3 6-3v-4.5',
  Developer: 'M8 9l-4 3 4 3m8-6 4 3-4 3M14 5l-4 14',
  Leadership: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3Z',
  'Teaching staff': 'M4 5a2 2 0 0 1 2-2h12v16H6a2 2 0 0 0-2 2V5Zm0 14a2 2 0 0 1 2-2h12',
  'Admissions team': 'M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm13 9v-1a4 4 0 0 0-3-3.9M16 4.1a3 3 0 0 1 0 5.8',
  'Office & operations staff': 'M3 21h18M5 21V9l7-5 7 5v12M9 21v-6h6v6',
};
const slug = (s: string) => s.toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '');

function GroupIcon({ title, className = 'h-5 w-5' }: { title: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={GROUP_ICON[title] ?? GROUP_ICON['Office & operations staff']} />
    </svg>
  );
}

/** §9 multiple logins: every account type has its own entry; the account decides which dashboard opens. */
export default function LoginHub() {
  return (
    <>
      <section className="border-b border-line bg-surface">
        <div className="container-x py-10 sm:py-14">
          <div className="flex flex-col items-start gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="flex items-center gap-4">
              <Crest size={64} />
              <div>
                <p className="eyebrow">Log in</p>
                <h1 className="mt-1 text-3xl text-heading sm:text-4xl">Who is signing in?</h1>
                <p className="mt-2 max-w-2xl text-[15px] leading-7 text-muted">Choose your role. If you have several roles, or more than one child at the college, you switch between them inside without signing out.</p>
              </div>
            </div>
          </div>
          {/* the six login sections at a glance */}
          <nav aria-label="Login sections" className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {LOGIN_GROUPS.map((g) => (
              <a key={g.title} href={`#${slug(g.title)}`} className="group flex items-center gap-3 rounded-xl border border-line bg-bg px-3.5 py-3 text-sm font-semibold text-heading transition hover:border-maroon/40 hover:bg-surface hover:shadow-sm">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-maroon/10 text-maroon dark:bg-gold/15 dark:text-gold">
                  <GroupIcon title={g.title} />
                </span>
                <span className="leading-tight">{g.title}</span>
              </a>
            ))}
          </nav>
        </div>
      </section>
      {LOGIN_GROUPS.map((g, i) => (
        <section key={g.title} id={slug(g.title)} className={`scroll-mt-24 py-10 sm:py-12 ${i % 2 ? 'bg-surface' : ''}`}>
          <div className="container-x">
            <div className="mb-6 flex items-start gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-navy text-white dark:bg-gold dark:text-navy-950">
                <GroupIcon title={g.title} className="h-[22px] w-[22px]" />
              </span>
              <div>
                <h2 className="text-2xl text-heading">{g.title}</h2>
                <p className="mt-1 max-w-3xl text-sm leading-6 text-muted">{g.intro}</p>
              </div>
            </div>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {g.items.map((r) => (
                <li key={r.key}>
                  <Link href={r.href} className="card group flex h-full flex-col p-5 transition hover:-translate-y-0.5 hover:border-maroon/40 hover:shadow-md dark:hover:border-gold">
                    <span className="flex items-center gap-3">
                      <Crest size={32} className="h-8 w-8 rounded-full" />
                      <span className="font-display text-lg font-bold text-heading">{r.title}</span>
                    </span>
                    <span className="mt-3 flex-1 text-sm leading-6 text-ink">{r.body}</span>
                    <span className="mt-4 flex items-center justify-between gap-2 border-t border-line pt-3">
                      <span className="text-xs font-semibold uppercase tracking-wider text-muted">{r.how}</span>
                      <span className="shrink-0 whitespace-nowrap rounded-lg bg-maroon px-3 py-1.5 text-xs font-semibold text-white transition group-hover:bg-maroon-600 dark:bg-gold dark:text-navy-950">Log in →</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ))}
      <section className="py-10">
        <div className="container-x">
          <div className="card flex flex-col gap-3 p-5 sm:flex-row sm:items-start">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-gold/15 text-navy dark:text-gold" aria-hidden>?</span>
            <p className="text-sm leading-6 text-muted">
              New teacher or staff member? <Link href="/crm/login/register" className="underline">Request an account</Link>; the college administrator approves it before you can sign in. Principal, management, Super Admin and Developer accounts are created by the administrator only. Forgot your password? Use <Link href="/crm/login/forgot" className="underline">Forgot password</Link>. Admitted students and their parents can <Link href="/app/register/student" className="underline">register as a student</Link> or <Link href="/app/register/parent" className="underline">register as a parent</Link>, then sign in.
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
