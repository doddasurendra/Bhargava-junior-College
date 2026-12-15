import Link from 'next/link';
import { markAllReadAction } from '@/app/app/teaching-actions';
import { PushToggle } from '@/components/teaching/AppLive';
import { requireEnrolled } from '@/lib/app/portal';
import { getLang } from '@/lib/i18n-server';
import { ttAll } from '@/lib/teaching/i18n';
import { istLabel } from '@/lib/teaching/logic';
import { myNotifications } from '@/lib/teaching/notify';

export const metadata = { title: 'Notifications' };
export const dynamic = 'force-dynamic';

/** New notes, DPPs, results and reminders (students); results, absences and missed DPPs (parents). */
export default async function NotificationsPage() {
  const { p } = await requireEnrolled();
  const t = ttAll(getLang());
  const list = await myNotifications(p.kind, p.studentId, 60);
  const unread = list.filter((n) => !n.data.readAt).length;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="font-display text-2xl text-heading">{t.notifications}</h1>
        {unread > 0 && <form action={markAllReadAction}><button className="text-xs font-semibold underline">{t.markAllRead}</button></form>}
      </div>
      <PushToggle t={t} />
      {list.length === 0 ? <p className="card p-4 text-sm text-muted">{t.noNotifications}</p> : (
        <ul className="space-y-2" data-testid="notification-list">
          {list.map((n) => (
            <li key={n.id}>
              <Link href={n.data.href} className={`card block p-3 text-sm ${n.data.readAt ? '' : 'border-l-4 border-l-maroon dark:border-l-gold'}`}>
                <p className="font-medium text-heading">{!n.data.readAt && <span className="mr-1 rounded-full bg-maroon px-1.5 py-0.5 text-[10px] font-bold text-white">{t.newBadge}</span>}{n.data.title}</p>
                <p className="mt-0.5 text-[11px] text-muted">{istLabel(n.data.at)}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
