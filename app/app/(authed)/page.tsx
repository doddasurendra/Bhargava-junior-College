import { accountSummary } from '@/lib/app/studentAccount';
import { st as signupText } from '@/lib/app/signupText';
import { getLang } from '@/lib/i18n-server';
import Link from 'next/link';
import { Crest } from '@/components/ui';
import { college } from '@/content/college';
import { getProgram } from '@/content/programs';
import { getContent } from '@/lib/cms';
import { profileData, requireAppUser } from '@/lib/app/service';
import { formatDate, formatDateTime } from '@/lib/dates';
import { formatINR } from '@/lib/fees';
import { HomeTiles } from './HomeTiles';
import { comingUp } from '@/lib/app/reminders';
import { myPendingMessages, verificationNotice } from '@/lib/app/pendingAdmin';
import { myNotifications } from '@/lib/teaching/notify';
import { studentDpps } from '@/lib/teaching/service';
import { tt } from '@/lib/teaching/i18n';
import { istLabel } from '@/lib/teaching/logic';

export const metadata = { title: 'Home' };

function Timeline({ steps }: { steps: Awaited<ReturnType<typeof profileData>>['timeline'] }) {
  return (
    <ol className="space-y-0">
      {steps.map((s, i) => (
        <li key={s.key} className="relative flex gap-3 pb-4 last:pb-0">
          {i < steps.length - 1 && <span aria-hidden className={`absolute left-[11px] top-6 h-[calc(100%-1rem)] w-0.5 ${s.status === 'done' ? 'bg-gold' : 'bg-line'}`} />}
          <span aria-hidden className={`relative z-10 grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-bold ${s.status === 'done' ? 'bg-gold text-navy-950' : s.status === 'current' ? 'bg-maroon text-white' : 'border-2 border-line bg-surface text-muted'}`}>
            {s.status === 'done' ? '✓' : i + 1}
          </span>
          <div className="min-w-0">
            <p className={`text-sm font-medium ${s.status === 'pending' ? 'text-muted' : 'text-heading'}`}>
              {s.label}
              {s.status === 'current' && <span className="ml-1.5 rounded-full bg-maroon/10 px-1.5 py-0.5 text-[10px] font-semibold text-maroon dark:text-gold">In progress</span>}
            </p>
            <p className="text-[11px] text-muted">
              {s.owner}
              {s.at && ` · ${formatDateTime(s.at)}`}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}

export default async function AppHome({ searchParams }: { searchParams?: { welcome?: string } }) {
  const lang0 = getLang();
  const { visitSlots } = await getContent();
  const u = await requireAppUser();
  const p = u.active;

  if (!p) {
    return (
      <div className="card p-5 text-sm">
        <p className="font-semibold text-heading">Nothing linked to this number yet</p>
        <p className="mt-1 text-muted">
          Once your enquiry or admission is registered with this mobile number, it will appear here. Call {college.phones[0].display} if you think this is a mistake.
        </p>
      </div>
    );
  }

  if (p.kind === 'alumni') {
    return (
      <div className="space-y-4">
        <section className="card p-4"><p className="text-xs font-semibold uppercase tracking-wider text-muted">Alumni network</p><p className="mt-1 font-display text-2xl text-heading">{p.name}</p><p className="mt-1 text-sm text-muted">Mentor current students, share your story, and refer families.</p></section>
        <Link href="/app/alumni" className="btn-gold w-full">Open alumni page</Link>
      </div>
    );
  }

  // a self-sign-up waiting for the admin office: general features only (no college record is linked yet)
  if (p.kind === 'student' && p.pending) {
    const notes = await myPendingMessages(p.studentId.replace(/^pending-/, ''));
    return (
      <div className="space-y-4">
        {searchParams?.welcome === 'pending' && <p role="status" data-testid="signup-pending" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-200">{signupText(lang0, 'pendingDone')}</p>}
        <section className="card p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">Student account</p>
          <p className="mt-1 font-display text-2xl text-heading">{p.name}</p>
          <p className="mt-1 text-sm text-muted">{signupText(lang0, 'pendingBanner')} Your marks, attendance, fees and class details appear here once it is verified.</p>
        </section>
        {notes.length > 0 && <section className="card p-4 text-sm" data-testid="office-messages"><p className="text-xs font-semibold uppercase tracking-wider text-muted">From the admin office</p><ul className="mt-1 space-y-1">{notes.map((n, i) => <li key={i}>{n.text} <span className="text-[11px] text-muted">· {formatDateTime(n.at)}</span></li>)}</ul></section>}
        <nav className="grid grid-cols-2 gap-2 text-sm" aria-label="Available now">
          {[['/app/openbook', '📘 Open Book library'], ['/app/openbook/generate', '🤖 AI practice questions'], ['/app/openbook/flashcards', '🗂️ Flashcards'], ['/app/openbook/path', '🧭 Learning path'], ['/app/openbook/challenge', '🔥 Daily challenge'], ['/app/practice', '✍️ Practice'], ['/app/openbook/mock', '📝 Mock tests'], ['/app/knowledge', '📖 Knowledge base'], ['/app/notices', '📢 Notices'], ['/app/more', '👤 My profile']].map(([href, label]) => <Link key={href} href={href} className="card p-3 font-medium text-heading">{label}</Link>)}
        </nav>
      </div>
    );
  }

  const d = await profileData(p);

  if (p.kind === 'applicant') {
    const slot = d.upcomingVisit ? visitSlots.slots.find((s) => s.slot === d.upcomingVisit!.slot)?.label ?? d.upcomingVisit.slot : null;
    return (
      <div className="space-y-4">
        <section className="card p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">Admission status</p>
          <p className="mt-1 font-display text-2xl text-heading">{p.name}</p>
          {d.lead?.program && <p className="text-sm text-muted">{getProgram(d.lead.program)?.name}</p>}
          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="text-[11px] text-muted">Your counsellor</dt>
              <dd className="font-medium">{d.counsellor ?? 'Admissions team'}</dd>
            </div>
            <div>
              <dt className="text-[11px] text-muted">Campus visit</dt>
              <dd className="font-medium">{d.upcomingVisit ? `${formatDate(d.upcomingVisit.date, { day: 'numeric', month: 'short' })}, ${slot}` : '—'}</dd>
            </div>
          </dl>
        </section>
        <section className="card p-4">
          <Timeline steps={d.timeline} />
        </section>
        {d.payments.length > 0 && <PaymentsSummary payments={d.payments} />}
        <nav className="grid grid-cols-2 gap-2 text-sm" aria-label="Application">
          <Link href="/app/apply" className="card p-3 font-medium text-heading">Online application →</Link>
          <Link href="/app/documents" className="card p-3 font-medium text-heading">Upload documents →</Link>
          <Link href="/app/visit" className="card p-3 font-medium text-heading">{d.upcomingVisit ? 'Reschedule visit →' : 'Book a campus visit →'}</Link>
          <Link href="/app/fees" className="card p-3 font-medium text-heading">Fees & receipts →</Link>
        </nav>
        <p className="text-center text-xs text-muted">When the College ID is issued, this becomes your child’s student page automatically.</p>
      </div>
    );
  }

  const s = d.student!;
  const account = p.kind === 'parent' ? await accountSummary(s.id) : null;
  const lang = getLang();
  // a student account created in the last 14 days: the in-app notice to the parent (the WhatsApp message is the other half)
  const verified = p.kind === 'student' ? await verificationNotice(s.id) : null;
  const reminders = p.kind === 'student' || p.kind === 'parent' ? await comingUp({ kind: p.kind, studentId: s.id, phone: p.kind === 'parent' ? u.phone : null }).catch((e) => { console.error('[reminders]', (e as Error).message); return []; }) : [];
  // "New for you": what teachers just published (students) / results, absences, missed DPPs (parents)
  const fresh = (await myNotifications(p.kind, s.id, 20).catch(() => [])).filter((n) => !n.data.readAt).slice(0, 5);
  const dueDpps = p.kind === 'student' ? (await studentDpps(s.id).catch(() => [])).filter((d) => d.status === 'todo' || d.status === 'started').slice(0, 3) : [];
  const recentAccount = account?.exists && account.status === 'active' && account.createdAt && Date.now() - new Date(account.createdAt).getTime() < 14 * 86_400_000;
  return (
    <div className="space-y-4">
      {p.kind === 'student' && searchParams?.welcome === '1' && <p role="status" data-testid="signup-active" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-200">{signupText(lang, 'created')} {signupText(lang, 'welcome')}, {s.fullName}!</p>}
      {recentAccount && (
        <section className="card border-l-4 border-gold p-4 text-sm">
          <p className="font-semibold text-heading">A student account was created for {s.fullName} ({s.collegeId}) on {formatDate(account!.createdAt!.slice(0, 10), { day: 'numeric', month: 'short' })}.</p>
          <p className="mt-1 text-muted">If this wasn’t your child, block it now or call the admin office at {college.phones[0].display}.</p>
          <Link href="/app/student-account" className="mt-2 inline-block font-semibold text-maroon underline dark:text-gold">Manage student account →</Link>
        </section>
      )}
      {verified && <p role="status" data-testid="verified-notice" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-200">✓ {verified.text}</p>}
      {(fresh.length > 0 || dueDpps.length > 0) && (
        <section className="card border-l-4 border-gold p-4 text-sm" aria-label={tt(lang, 'newForYou')} data-testid="new-for-you">
          <p className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-muted"><span>{tt(lang, 'newForYou')}</span><Link href="/app/notifications" className="normal-case tracking-normal underline">{tt(lang, 'seeAll')}</Link></p>
          <ul className="mt-2 space-y-1.5">
            {fresh.map((n) => <li key={n.id}><Link href={n.data.href} className="block hover:underline"><span className="font-medium text-heading">{n.data.title}</span> <span className="text-[11px] text-muted">· {istLabel(n.data.at)}</span></Link></li>)}
            {dueDpps.filter((d) => !fresh.some((n) => n.data.href === `/app/dpp/${d.id}`)).map((d) => <li key={d.id}><Link href={`/app/dpp/${d.id}`} className="flex items-center justify-between gap-2 hover:underline"><span><span className="font-medium text-heading">{d.title}</span> <span className="text-[11px] text-muted">· {tt(lang, 'due')} {istLabel(d.dueAt)}</span></span><span className="text-xs font-semibold text-maroon dark:text-gold">{d.status === 'started' ? tt(lang, 'continue') : tt(lang, 'start')} →</span></Link></li>)}
          </ul>
        </section>
      )}
      {reminders.length > 0 && (
        <section className="card border-l-4 border-maroon p-4 text-sm dark:border-gold" aria-label="Coming up">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Coming up: today &amp; tomorrow</p>
          <ul className="mt-2 space-y-1.5">{reminders.map((r, i) => <li key={i}><Link href={r.href} className="flex justify-between gap-3 hover:underline"><span><span className="font-medium text-heading">{r.title}</span><span className="block text-xs text-muted">{r.detail}</span></span><span className="shrink-0 text-right text-xs">{formatDate(r.date, { weekday: 'short', day: 'numeric', month: 'short' })}{r.time ? ` · ${r.time}` : ''}</span></Link></li>)}</ul>
        </section>
      )}
      {/* Digital College ID */}
      <section className="overflow-hidden rounded-2xl bg-navy text-white shadow-lg">
        <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
          <Crest size={40} />
          <div className="min-w-0">
            <p className="truncate font-display text-lg">{college.name}</p>
            <p className="text-[10px] uppercase tracking-[0.16em] text-gold-300">{college.motto}</p>
          </div>
        </div>
        <div className="flex gap-4 px-4 py-4">
          <div aria-hidden className="grid h-20 w-16 shrink-0 place-items-center rounded-lg bg-white/10 text-[10px] text-white/60">
            Photo
          </div>
          <dl className="min-w-0 space-y-1 text-sm">
            <div>
              <dt className="sr-only">Name</dt>
              <dd className="font-semibold">{s.fullName}</dd>
            </div>
            <div>
              <dt className="sr-only">College ID</dt>
              <dd className="font-mono text-lg font-semibold text-gold-300">{s.collegeId}</dd>
            </div>
            <div>
              <dt className="sr-only">Program</dt>
              <dd className="text-white/80">
                {getProgram(s.program)?.name} · {s.stay === 'hostel' ? 'Hostel' : 'Day scholar'}
              </dd>
            </div>
          </dl>
        </div>
      </section>

      {d.hostel && d.hostel[0] && (
        <Link href="/app/hostel" className="card flex items-center justify-between p-4 text-sm">
          <span>
            <span className="block text-[11px] uppercase tracking-wider text-muted">Last hostel movement</span>
            <span className="font-medium text-heading">
              {d.hostel[0].direction === 'in' ? 'Checked in' : 'Checked out'} · {formatDateTime(d.hostel[0].at)}
            </span>
          </span>
          <span aria-hidden>→</span>
        </Link>
      )}

      {/* fees: parents only (students never see fee information) */}
      {p.kind === 'parent' && <PaymentsSummary payments={d.payments} />}

      <section className="card p-4 text-sm">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Guardians with app access</p>
        <ul className="mt-2 space-y-1">
          {d.guardians.map((g) => (
            <li key={g.phone} className="flex justify-between">
              <span>{g.name}</span>
              <span className="text-xs capitalize text-muted">{g.relation}</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-[11px] text-muted">To add another parent or guardian, ask the admin office.</p>
      </section>

      <HomeTiles studentId={s.id} parent={p.kind === 'parent'} />
    </div>
  );
}

function PaymentsSummary({ payments }: { payments: Awaited<ReturnType<typeof profileData>>['payments'] }) {
  const paid = payments.filter((x) => x.status === 'approved').reduce((n, x) => n + x.amount, 0);
  return (
    <Link href="/app/fees" className="card flex items-center justify-between p-4 text-sm">
      <span>
        <span className="block text-[11px] uppercase tracking-wider text-muted">Fees paid</span>
        <span className="font-mono text-lg font-semibold text-heading">{formatINR(paid)}</span>
        {payments.some((x) => x.status === 'pending_approval') && <span className="block text-[11px] text-muted">A payment is being confirmed by Accounts</span>}
      </span>
      <span className="text-xs font-semibold text-maroon dark:text-gold">Receipts →</span>
    </Link>
  );
}
