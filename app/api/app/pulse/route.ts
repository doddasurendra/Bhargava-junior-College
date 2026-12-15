import { getAppUser } from '@/lib/app/service';
import { unreadCount } from '@/lib/teaching/notify';
import { releaseDue } from '@/lib/teaching/service';

export const dynamic = 'force-dynamic';

/** Polled by the open app (with Realtime as the fast path): releases scheduled items whose time has come, returns the badge count. */
export async function GET() {
  const u = await getAppUser();
  const p = u?.active;
  if (!p || (p.kind !== 'student' && p.kind !== 'parent') || !p.studentId) return Response.json({ unread: 0 });
  await releaseDue().catch((e) => console.error('[pulse] release', (e as Error).message));
  return Response.json({ unread: await unreadCount(p.kind, p.studentId) }, { headers: { 'Cache-Control': 'no-store' } });
}
