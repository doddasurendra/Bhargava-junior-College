import Link from 'next/link';
import { ADDRESSES, BROCHURE_PDF, brochureText } from '@/content/brochure';
import { college, whatsappLink } from '@/content/college';
import { programs } from '@/content/programs';
import { getDict, getLang } from '@/lib/i18n-server';
import { LangSwitch, MobileMenu, NavDropdown, NavLink, ThemeToggle } from './HeaderControls';
import { PlatformBar } from './PlatformBar';
import { Crest } from './ui';
import type { Content } from '@/lib/cms/blocks';

function navItems(t: ReturnType<typeof getDict>) {
  return [
    { href: '/results', label: t.nav.results },
    // Staff summary dashboard; anyone not signed in is taken to the staff login first.
    { href: '/crm/summary', label: t.nav.summary },
    { href: '/programs', label: t.nav.programs },
    { href: '/fees', label: t.nav.fees },
    { href: '/scholarship', label: t.nav.scholarship },
    { href: '/hostel', label: t.nav.hostel },
    { href: '/visit', label: t.nav.visit },
    { href: '/parents', label: t.nav.parents },
    { href: '/resources', label: t.nav.resources },
    { href: '/about', label: t.nav.about },
    { href: '/contact', label: t.nav.contact },
  ];
}

type MenuEntry = { href: string; label: string } | { label: string; children: { href: string; label: string }[] };
/** Desktop menu: Admissions and Student life as dropdowns; every page from navItems appears exactly once. */
function mainMenu(items: { href: string; label: string }[], t: ReturnType<typeof getDict>): MenuEntry[] {
  const by = (h: string) => items.find((i) => i.href === h)!;
  const pick = (hs: string[]) => hs.map(by);
  return [
    { label: t.navGroups.admissions, children: [...pick(['/programs', '/fees', '/scholarship', '/visit']), { href: '/track', label: t.track }] },
    { label: t.navGroups.life, children: pick(['/hostel', '/parents', '/resources']) },
    by('/results'),
    by('/crm/summary'),
    by('/about'),
    by('/contact'),
  ];
}

export function Header() {
  const lang = getLang();
  const t = getDict();
  const items = navItems(t);
  return (
    <>
      <PlatformBar />
      <div className="bg-navy-950 text-xs text-white/80">
        <div className="container-x flex items-center justify-between gap-3 py-2">
          <p className="truncate">
            <span className="font-semibold text-gold-300">{t.admissionsOpen}</span>
            <span className="hidden md:inline"> · {college.hoursShort}</span>
          </p>
          <div className="flex shrink-0 items-center gap-3">
            <Link href="/login" className="rounded-full border border-gold/50 px-2.5 py-0.5 font-semibold text-gold-300 hover:bg-gold hover:text-navy-950">
              Log in
            </Link>
            {college.phones.map((p, i) => (
              <a key={p.tel} href={`tel:${p.tel}`} className={`font-mono hover:text-white ${i > 0 ? 'hidden sm:inline' : ''}`}>
                {p.display}
              </a>
            ))}
            <LangSwitch current={lang} label={t.language} />
          </div>
        </div>
      </div>
      <header className="sticky top-0 z-40 border-b border-line bg-surface/95 shadow-[0_1px_8px_rgba(21,28,54,0.04)] backdrop-blur supports-[backdrop-filter]:bg-surface/90">
        <div className="container-x relative flex h-[76px] items-center justify-between gap-4 sm:h-[92px]">
          <Link href="/" className="group flex min-w-0 items-center gap-3 sm:gap-4" aria-label={`${college.name} — home`}>
            {/* larger crest, same place; 512 px source keeps it sharp; subtle hover zoom */}
            <Crest size={160} className="h-16 w-16 shrink-0 object-contain drop-shadow-sm transition-transform duration-200 ease-out group-hover:scale-[1.06] motion-reduce:transition-none motion-reduce:group-hover:scale-100 sm:h-20 sm:w-20" />
            <span className="min-w-0 leading-tight">
              <span className="line-clamp-2 block font-display text-[16px] font-bold leading-tight text-heading sm:text-[17px] xl:max-w-[13rem] 2xl:max-w-none">{college.name}</span>
              <span className="block truncate text-[11px] uppercase tracking-[0.16em] text-muted xl:hidden 2xl:block">Hyderabad · College Code {college.collegeCode}</span>
            </span>
          </Link>
          {/* same 11 pages as before (the phone menu still lists them all); two groups open as dropdowns */}
          <nav aria-label="Main" className="hidden items-center xl:flex">
            {mainMenu(items, t).map((m) =>
              'children' in m ? (
                <NavDropdown key={m.label} label={m.label} items={m.children} />
              ) : (
                <NavLink key={m.href} href={m.href}>
                  {m.label}
                </NavLink>
              ),
            )}
          </nav>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Link href="/track" className="btn-outline hidden lg:inline-flex xl:hidden 2xl:inline-flex">
              {t.track}
            </Link>
            <Link href="/contact#enquire" className="btn-primary hidden sm:inline-flex">
              {t.enquire}
            </Link>
            <MobileMenu items={items} track={t.track} enquire={t.enquire} menuLabel={t.menu} />
          </div>
        </div>
      </header>
    </>
  );
}

export function Footer({ social }: { social: Content['social'] }) {
  const b = brochureText(getLang());
  const socials = ([['Instagram', social.instagram], ['YouTube', social.youtube], ['Facebook', social.facebook], ['Google reviews', social.googleBusiness]] as const).filter(([, u]) => u);
  return (
    <footer className="bg-navy-950 text-white/75">
      <div className="container-x grid gap-10 py-14 md:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1fr_1fr_1.2fr]">
        <div>
          <div className="flex items-center gap-3">
            <Crest size={56} />
            <div>
              <p className="font-display text-xl text-white">{college.name}</p>
              <p className="text-xs uppercase tracking-[0.16em] text-gold-300">{college.motto}</p>
            </div>
          </div>
          <p className="mt-4 max-w-sm text-sm leading-6">
            {b.cover.society}. <span className="text-gold-300">{b.cover.recognised}</span>. {b.cover.exams}.
          </p>
          <p className="mt-3 max-w-sm font-display text-base italic leading-6 text-white">“{b.contact.quote}”</p>
          <p className="mt-2 text-xs uppercase tracking-[0.14em] text-gold-300">{b.contact.motto}</p>
          {socials.length > 0 && (
            <ul className="mt-4 flex flex-wrap gap-3 text-sm">
              {socials.map(([label, href]) => (
                <li key={label}>
                  <a href={href!} target="_blank" rel="noopener noreferrer" className="underline hover:text-white">
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <p className="font-semibold text-white">Programs</p>
          <ul className="mt-3 space-y-2 text-sm">
            {programs.map((p) => (
              <li key={p.slug}>
                <Link href={`/programs/${p.slug}`} className="hover:text-white">
                  {p.name}
                </Link>
              </li>
            ))}
            <li>
              <Link href="/course-finder" className="hover:text-white">
                Course finder
              </Link>
            </li>
          </ul>
        </div>
        <div>
          <p className="font-semibold text-white">Admissions</p>
          <ul className="mt-3 space-y-2 text-sm">
            {[
              ['/admissions', 'Admission process'],
              ['/admission-system', 'Our admission system'],
              ['/why-bhargava', 'Why Bhargava'],
              ['/fees', 'Fees & calculator'],
              ['/scholarship', 'BSAT scholarship test'],
              ['/visit', 'Book a campus visit'],
              ['/track', 'Track your admission'],
              ['/apply', 'Apply online'],
              ['/hostel', 'Hostel'],
            ].map(([href, label]) => (
              <li key={href}>
                <Link href={href} className="hover:text-white">
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="font-semibold text-white">Explore</p>
          <ul className="mt-3 space-y-2 text-sm">
            {[
              ['/results', 'Results'],
              ['/resources', 'Free resources'],
              ['/mock-test', 'Free mock test'],
              ['/predictor', 'Rank & college predictor'],
              ['/campus', 'Campus & gallery'],
              ['/faculty', 'Faculty'],
              ['/blog', 'Blog & exam news'],
              ['/parents', 'Parent corner'],
              ['/downloads', 'Downloads'],
              ['/careers', 'Careers'],
              ['/about', 'About us'],
              ['/login', 'Log in'],
            ].map(([href, label]) => (
              <li key={href}>
                <Link href={href} className="hover:text-white">
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div className="text-sm">
          <p className="font-semibold text-white">{b.contact.addressesTitle}</p>
          <ul className="mt-3 space-y-3">
            {ADDRESSES.map((a, i) => (
              <li key={a.address}>
                <p className="text-xs font-semibold uppercase tracking-wider text-gold-300">{b.contact.offices[i]}</p>
                <address className="not-italic leading-6">
                  <a href={a.mapsUrl} target="_blank" rel="noopener noreferrer" className="hover:text-white">{a.address}</a>
                </address>
              </li>
            ))}
          </ul>
          <ul className="mt-3 space-y-1">
            {college.phones.map((p) => (
              <li key={p.tel}>
                <a href={`tel:${p.tel}`} className="font-mono hover:text-white">
                  {p.display}
                </a>
              </li>
            ))}
            <li>
              <a href={`mailto:${college.email}`} className="hover:text-white">
                {college.email}
              </a>
            </li>
            <li>
              <a href={`https://${college.website}`} target="_blank" rel="noopener noreferrer" className="hover:text-white">
                {college.website}
              </a>
            </li>
            <li>
              <a href={BROCHURE_PDF} download className="font-semibold text-gold-300 underline hover:text-white">
                {b.contact.download}
              </a>
            </li>
          </ul>
          <ul className="mt-3 space-y-0.5 text-xs text-white/60">
            {college.hours.map((h) => (
              <li key={h.days}>
                {h.days}: {h.time}
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="container-x flex flex-col gap-2 py-5 text-xs text-white/50 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {new Date().getFullYear()} {college.name} · {college.society}
          </p>
          <p>We never promise ranks or seats.</p>
        </div>
      </div>
    </footer>
  );
}

export function MobileBar() {
  const t = getDict();
  const items = [
    { href: '/visit', label: t.bar.visit, icon: 'M8 7V3m8 4V3M4 11h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z' },
    { href: '/fees', label: t.bar.fees, icon: 'M7 5h10M7 9h10M9 5c3 0 5 1.5 5 4s-2 4-5 4H7l7 6' },
    { href: `tel:${college.phones[0].tel}`, label: t.bar.call, icon: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2' },
    { href: whatsappLink(), label: t.bar.whatsapp, icon: 'M3 21l1.7-5A8.5 8.5 0 1 1 8 19.3L3 21Z' },
    { href: '/contact#enquire', label: t.bar.enquire, icon: 'M4 6h16v10H8l-4 4V6Z' },
  ];
  return (
    <nav aria-label="Quick actions" data-floating-widget="quickbar" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 backdrop-blur md:hidden">
      <ul className="grid grid-cols-5">
        {items.map((i, idx) => {
          const external = i.href.startsWith('http') || i.href.startsWith('tel:');
          const cls = `flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${idx === 4 ? 'text-maroon dark:text-gold' : 'text-ink/80'}`;
          const icon = (
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d={i.icon} />
            </svg>
          );
          return (
            <li key={i.label}>
              {external ? (
                <a href={i.href} className={cls} {...(i.href.startsWith('http') ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
                  {icon}
                  {i.label}
                </a>
              ) : (
                <Link href={i.href} className={cls}>
                  {icon}
                  {i.label}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function WhatsAppButton() {
  return (
    <a
      href={whatsappLink()}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat with admissions on WhatsApp"
      data-floating-widget="whatsapp"
      className="fixed bottom-[9rem] right-4 z-40 grid h-12 w-12 place-items-center rounded-full bg-[#25D366] text-white shadow-lg transition hover:scale-105 md:bottom-24 md:right-6"
    >
      <svg viewBox="0 0 32 32" className="h-7 w-7" fill="currentColor" aria-hidden>
        <path d="M16 3a13 13 0 0 0-11.2 19.6L3 29l6.6-1.7A13 13 0 1 0 16 3Zm0 23.6a10.6 10.6 0 0 1-5.4-1.5l-.4-.2-3.9 1 1-3.8-.2-.4A10.6 10.6 0 1 1 16 26.6Zm5.8-7.9c-.3-.2-1.9-.9-2.2-1s-.5-.2-.7.2-.8 1-1 1.2-.4.2-.7 0a8.7 8.7 0 0 1-4.3-3.8c-.3-.6.3-.5.9-1.7a.6.6 0 0 0 0-.5l-1-2.4c-.3-.6-.5-.5-.7-.5h-.6a1.2 1.2 0 0 0-.9.4 3.6 3.6 0 0 0-1.1 2.7 6.3 6.3 0 0 0 1.3 3.3 14.4 14.4 0 0 0 5.5 4.9c2 .9 2.8 1 3.9.8a3.3 3.3 0 0 0 2.1-1.5 2.7 2.7 0 0 0 .2-1.5c-.1-.2-.3-.3-.6-.4Z" />
      </svg>
    </a>
  );
}
