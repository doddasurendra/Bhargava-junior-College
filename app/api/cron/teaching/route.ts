import { cronHandler } from '@/lib/cron';
import { dppMissedSummary, releaseDue } from '@/lib/teaching/service';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * Teaching Staff daily job (Vercel cron, 15:30 UTC = 9 PM IST): releases any scheduled notes/DPPs not yet
 * announced (normally an open app or page load does this within seconds of the time) and sends parents the
 * "DPP not submitted" summary for DPPs that fell due in the last 24 hours.
 */
const handle = cronHandler('teaching', async () => {
  const released = await releaseDue(new Date(), true);
  const missed = await dppMissedSummary();
  return { released, ...missed };
});

export const GET = handle;
export const POST = handle;
