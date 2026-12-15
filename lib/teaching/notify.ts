import 'server-only';
import { createHash, createHmac } from 'node:crypto';
import { usingSupabase } from '../crm/repo';
import { getRecordStore } from '../records';
import { appNotifications, pushSubscriptions, NOTE_KINDS } from './collections';

/**
 * Telling the student app something changed:
 *  1. an in-app notification row ("New for you", the badge), once per item per person;
 *  2. a Web Push message to every phone that turned notifications on (needs VAPID keys; skipped without them);
 *  3. a content-free Supabase Realtime broadcast ("refresh") on the student's private topic, so an open app
 *     re-renders at once. The ping carries no data: the page re-reads everything through the server's checks.
 */
type Kind = (typeof NOTE_KINDS)[number];
const st = () => getRecordStore();
const now = () => new Date().toISOString();

/** Unguessable per-student topic name (HMAC of the id), so nobody can listen in on someone else's pings. */
export function topicFor(audience: 'student' | 'parent', studentId: string): string {
  const key = process.env.SESSION_SECRET || 'local-dev-topic-key';
  return `bjc-${audience[0]}-${createHmac('sha256', key).update(`${audience}:${studentId}`).digest('hex').slice(0, 32)}`;
}

/** Content-free "refresh" ping over Supabase Realtime (REST broadcast). Only with the live database; local apps poll. */
export async function ping(topics: string[]) {
  if (!topics.length || !usingSupabase()) return;
  const url = process.env.SUPABASE_URL!.replace(/\/$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  for (let i = 0; i < topics.length; i += 100) {
    const messages = topics.slice(i, i + 100).map((topic) => ({ topic, event: 'refresh', payload: { t: Date.now() } }));
    await fetch(`${url}/realtime/v1/api/broadcast`, { method: 'POST', headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ messages }) }).catch((e) => console.error('[teaching] realtime ping failed', (e as Error).message));
  }
}

export const pushConfigured = () => Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);

async function push(audience: 'student' | 'parent', studentIds: string[], msg: { title: string; body: string; href: string; tag: string }) {
  if (!pushConfigured() || !studentIds.length) return 0;
  const webpush = (await import('web-push')).default;
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:admin@bhargavajuniorcollege.in', process.env.VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!);
  let sent = 0;
  for (const sid of studentIds) {
    for (const s of await pushSubscriptions.list(st(), { k1: `${audience}:${sid}` })) {
      try {
        await webpush.sendNotification({ endpoint: s.data.endpoint, keys: s.data.keys }, JSON.stringify(msg), { TTL: 60 * 60 * 24 });
        sent++;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await pushSubscriptions.remove(st(), s.id); // the phone unsubscribed
        else console.error('[teaching] push failed', code ?? (e as Error).message);
      }
    }
  }
  return sent;
}

/**
 * One notification to each of these students (or their parents). `ref` makes it idempotent: the same item
 * never notifies the same person twice (re-publishing, a scheduled item released by two requests at once).
 */
export async function notify(audience: 'student' | 'parent', studentIds: string[], n: { kind: Kind; title: string; body?: string; href: string; ref: string }) {
  const fresh: string[] = [];
  for (const sid of [...new Set(studentIds)]) {
    const rid = `${n.ref}:${audience}:${sid}`.slice(0, 200);
    if (await appNotifications.get(st(), rid)) continue;
    await appNotifications.put(st(), { audience, studentId: sid, kind: n.kind, title: n.title, href: n.href, ref: n.ref, at: now(), readAt: null }, rid);
    fresh.push(sid);
  }
  await push(audience, fresh, { title: n.title, body: n.body ?? 'Bhargava Junior College', href: n.href, tag: n.ref }).catch((e) => console.error('[teaching] push', (e as Error).message));
  await ping(fresh.map((s) => topicFor(audience, s)));
  return fresh.length;
}

/** The item changed for these students without a new notification (unpublished, hidden, marks edited): refresh open apps. */
export async function refreshApps(studentIds: string[]) {
  await ping([...new Set(studentIds)].map((s) => topicFor('student', s)));
}

export async function myNotifications(audience: 'student' | 'parent', studentId: string, limit = 40) {
  return (await appNotifications.list(st(), { k1: `${audience}:${studentId}` })).sort((a, b) => b.data.at.localeCompare(a.data.at)).slice(0, limit);
}
export async function unreadCount(audience: 'student' | 'parent', studentId: string) {
  return (await appNotifications.list(st(), { k1: `${audience}:${studentId}` })).filter((n) => !n.data.readAt).length;
}
export async function markRead(audience: 'student' | 'parent', studentId: string, ids: string[] | 'all') {
  for (const n of await appNotifications.list(st(), { k1: `${audience}:${studentId}` })) {
    if (n.data.readAt || (ids !== 'all' && !ids.includes(n.id))) continue;
    await appNotifications.put(st(), { ...n.data, readAt: now() }, n.id);
  }
}
/** The notification for an item that is no longer visible (unpublished / hidden / deleted) is withdrawn. */
export async function withdraw(ref: string, studentIds: string[]) {
  for (const sid of studentIds) for (const a of ['student', 'parent'] as const) {
    const rid = `${ref}:${a}:${sid}`.slice(0, 200);
    if (await appNotifications.get(st(), rid)) await appNotifications.remove(st(), rid);
  }
}

export async function savePushSubscription(audience: 'student' | 'parent', studentId: string, phone: string | null, sub: { endpoint: string; keys: { p256dh: string; auth: string } }) {
  if (!/^https:\/\//.test(sub.endpoint)) throw new Error('Bad subscription');
  const id = createHash('sha256').update(`${audience}:${studentId}:${sub.endpoint}`).digest('hex').slice(0, 40);
  await pushSubscriptions.put(st(), { audience, studentId, phone, endpoint: sub.endpoint, keys: sub.keys, at: now() }, id);
}
export async function removePushSubscription(endpoint: string) {
  for (const s of await pushSubscriptions.list(st())) if (s.data.endpoint === endpoint) await pushSubscriptions.remove(st(), s.id);
}
