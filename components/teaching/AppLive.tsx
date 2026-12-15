'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

/**
 * The bell in the app header, and what makes an open app update by itself:
 *  - Supabase Realtime: a content-free "refresh" on this profile's private topic the moment a teacher publishes
 *    (the page then re-reads everything through the server's checks; nothing is sent over the channel);
 *  - a light poll every 30 s and when the tab comes back (works without Realtime, e.g. local testing), which also
 *    releases scheduled items whose time has come.
 */
export function AppBell({ initial, label, realtime }: { initial: number; label: string; realtime: { url: string; key: string; topic: string } | null }) {
  const router = useRouter();
  const [n, setN] = useState(initial);
  const last = useRef(initial);
  useEffect(() => setN(initial), [initial]);
  useEffect(() => {
    let stop = false;
    const pulse = async () => {
      if (document.visibilityState !== 'visible') return;
      const r = await fetch('/api/app/pulse', { cache: 'no-store' }).then((x) => x.json()).catch(() => null) as { unread?: number } | null;
      if (stop || !r || typeof r.unread !== 'number') return;
      if (r.unread !== last.current) router.refresh();
      last.current = r.unread;
      setN(r.unread);
    };
    const id = window.setInterval(pulse, 30_000);
    document.addEventListener('visibilitychange', pulse);
    let cleanup: (() => void) | null = null;
    if (realtime) {
      void import('@supabase/supabase-js').then(({ createClient }) => {
        if (stop) return;
        const sb = createClient(realtime.url, realtime.key, { auth: { persistSession: false, autoRefreshToken: false } });
        const ch = sb.channel(realtime.topic).on('broadcast', { event: 'refresh' }, () => { router.refresh(); void pulse(); }).subscribe();
        cleanup = () => { void sb.removeChannel(ch); };
      }).catch(() => undefined);
    }
    return () => { stop = true; window.clearInterval(id); document.removeEventListener('visibilitychange', pulse); cleanup?.(); };
  }, [realtime, router]);
  return (
    <Link href="/app/notifications" aria-label={`${label}${n ? ` (${n})` : ''}`} className="relative grid h-9 w-9 place-items-center rounded-lg border border-line text-ink hover:border-maroon/40" data-testid="app-bell">
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0" /></svg>
      {n > 0 && <span className="absolute -right-1.5 -top-1.5 min-w-5 rounded-full bg-maroon px-1 text-center text-[11px] font-bold leading-5 text-white" data-testid="app-badge">{n > 99 ? '99+' : n}</span>}
    </Link>
  );
}

/** "Turn on notifications" for this phone (Web Push through the app's service worker). */
export function PushToggle({ t }: { t: { turnOnAlerts: string; alertsOn: string; alertsBlocked: string; alertsIos: string } }) {
  const [state, setState] = useState<'unknown' | 'unsupported' | 'off' | 'on' | 'blocked' | 'ios' | 'nokey' | 'busy'>('unknown');
  useEffect(() => {
    void (async () => {
      const ios = /iphone|ipad/i.test(navigator.userAgent) && !(window.matchMedia('(display-mode: standalone)').matches);
      if (!('serviceWorker' in navigator) || !('PushManager' in window)) return setState(ios ? 'ios' : 'unsupported');
      if (Notification.permission === 'denied') return setState('blocked');
      const key = ((await fetch('/api/app/push').then((r) => r.json()).catch(() => ({}))) as { key?: string | null }).key;
      if (!key) return setState('nokey');
      const reg = await navigator.serviceWorker.register('/kb-sw.js', { scope: '/app/' });
      setState((await reg.pushManager.getSubscription()) ? 'on' : 'off');
    })();
  }, []);
  async function turnOn() {
    setState('busy');
    try {
      const key = ((await fetch('/api/app/push').then((r) => r.json())) as { key: string }).key;
      const reg = await navigator.serviceWorker.register('/kb-sw.js', { scope: '/app/' });
      await navigator.serviceWorker.ready;
      if ((await Notification.requestPermission()) !== 'granted') return setState('blocked');
      const raw = atob(key.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (key.length % 4)) % 4));
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(raw, (c) => c.charCodeAt(0)) });
      const r = await fetch('/api/app/push', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(sub.toJSON()) });
      setState(r.ok ? 'on' : 'off');
    } catch {
      setState('off');
    }
  }
  if (state === 'unknown' || state === 'unsupported' || state === 'nokey') return null;
  if (state === 'ios') return <p className="text-xs text-muted">{t.alertsIos}</p>;
  if (state === 'blocked') return <p className="text-xs text-muted">{t.alertsBlocked}</p>;
  if (state === 'on') return <p className="text-xs text-emerald-700 dark:text-emerald-300" data-testid="push-on">✓ {t.alertsOn}</p>;
  return <button type="button" onClick={turnOn} disabled={state === 'busy'} className="btn-outline w-full py-2 text-sm" data-testid="push-toggle">🔔 {t.turnOnAlerts}</button>;
}
