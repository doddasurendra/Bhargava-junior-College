import { getAppUser } from '@/lib/app/service';
import { pushConfigured, removePushSubscription, savePushSubscription } from '@/lib/teaching/notify';

export const dynamic = 'force-dynamic';

/** The app's public VAPID key (null until push is set up). */
export async function GET() {
  return Response.json({ key: pushConfigured() ? process.env.VAPID_PUBLIC_KEY : null });
}

/** This phone turns notifications on for the active profile (a student, or the parent of a student). */
export async function POST(req: Request) {
  const u = await getAppUser();
  const p = u?.active;
  if (!p || (p.kind !== 'student' && p.kind !== 'parent') || !p.studentId) return Response.json({ error: 'Sign in first.' }, { status: 401 });
  const b = (await req.json().catch(() => null)) as { endpoint?: string; keys?: { p256dh?: string; auth?: string } } | null;
  if (!b?.endpoint || !b.keys?.p256dh || !b.keys.auth) return Response.json({ error: 'Bad subscription' }, { status: 400 });
  try {
    await savePushSubscription(p.kind, p.studentId, u!.phone ?? null, { endpoint: b.endpoint, keys: { p256dh: b.keys.p256dh, auth: b.keys.auth } });
  } catch {
    return Response.json({ error: 'Bad subscription' }, { status: 400 });
  }
  return Response.json({ ok: true });
}

export async function DELETE(req: Request) {
  const u = await getAppUser();
  if (!u) return Response.json({ error: 'Sign in first.' }, { status: 401 });
  const b = (await req.json().catch(() => null)) as { endpoint?: string } | null;
  if (b?.endpoint) await removePushSubscription(b.endpoint);
  return Response.json({ ok: true });
}
