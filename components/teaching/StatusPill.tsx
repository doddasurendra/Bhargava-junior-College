import { istLabel } from '@/lib/teaching/logic';

/** Draft / Scheduled / Published / Unpublished / Hidden. */
export function statusPill(x: { status: string; live: boolean; scheduled: boolean; hidden: boolean; publishAt: string | null }) {
  const [t, c] = x.hidden ? ['Hidden by coordinator', 'bg-red-50 text-red-800 dark:bg-red-400/10 dark:text-red-200'] : x.scheduled ? [`Scheduled · ${istLabel(x.publishAt!)}`, 'bg-amber-50 text-amber-900 dark:bg-amber-400/10 dark:text-amber-100'] : x.live ? ['Published', 'bg-emerald-50 text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-200'] : x.status === 'unpublished' ? ['Unpublished', 'bg-bg text-muted'] : ['Draft', 'bg-bg text-muted'];
  return <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${c}`}>{t}</span>;
}
