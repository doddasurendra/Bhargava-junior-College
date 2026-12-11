import { clientIp, fail, ok, rateLimit } from '@/lib/api';
import { currentViewer, proactiveSuggestions } from '@/lib/assistant/personal';

export const dynamic = 'force-dynamic';

/** Opening suggestions for the assistant, from the signed-in user's real records (visitors get admission topics). */
export async function GET(req: Request) {
  if (!rateLimit(`suggest:${clientIp(req)}`, 30, 60_000)) return fail('Too many requests.', 429);
  const s = await proactiveSuggestions(await currentViewer());
  const res = ok(s);
  res.headers.set('Cache-Control', 'private, no-store');
  return res;
}
