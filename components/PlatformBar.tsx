'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { PLATFORM_LINKS } from '@/content/platform';

/** Top institutional utility strip: quick public tools + external links to Bhargava Portal & Admissions. */
export function PlatformBar() {
  const path = usePathname();
  return (
    <nav aria-label="Platform" className="border-b border-white/10 bg-[#0b1230] text-[11px] text-white/75">
      <div className="container-x flex items-center gap-1 overflow-x-auto py-1.5 [scrollbar-width:none]">
        <span className="mr-1.5 hidden shrink-0 font-semibold uppercase tracking-[0.14em] text-gold-300 sm:inline">BJC Network</span>
        {PLATFORM_LINKS.map((l) => {
          const active = !l.external && (l.href === '/' ? path === '/' : path.startsWith(l.href));
          const cls = `shrink-0 rounded-full px-2.5 py-1 transition hover:bg-white/10 hover:text-white ${active ? 'bg-white/15 font-semibold text-white' : ''} ${l.short === 'Login' ? 'bg-gold/20 font-semibold text-gold-300 ring-1 ring-gold/40' : ''}`;
          return l.external ? (
            <a key={l.href} href={l.href} className={cls}>
              <span className="sm:hidden">{l.short}</span>
              <span className="hidden sm:inline">{l.label} ↗</span>
            </a>
          ) : (
            <Link key={l.href} href={l.href} aria-current={active ? 'page' : undefined} className={cls}>
              <span className="sm:hidden">{l.short}</span>
              <span className="hidden sm:inline">{l.label}</span>
            </Link>
          );
        })}
        <Link href="/voice-assistant" className="shrink-0 rounded-full px-2.5 py-1 font-semibold text-gold-300 transition hover:bg-white/10 hover:text-white">
          🎙️ Voice
        </Link>
        <button type="button" onClick={() => window.dispatchEvent(new Event('bjc:open-chat'))} className="shrink-0 rounded-full px-2.5 py-1 font-semibold text-gold-300 transition hover:bg-white/10 hover:text-white">
          💬 Chat
        </button>
      </div>
    </nav>
  );
}
