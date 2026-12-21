import Link from 'next/link';
import { ADDRESSES, BROCHURE_PDF, brochureText } from '@/content/brochure';
import { college, whatsappLink } from '@/content/college';
import { programs } from '@/content/programs';
import { getDict, getLang } from '@/lib/i18n-server';
import { LangSwitch, MobileMenu, NavDropdown, NavLink, ThemeToggle } from './HeaderControls';
import { PlatformBar } from './PlatformBar';
import { Crest } from './ui';
import type { Content } from '@/lib/cms/blocks';
import { admissionsHref, portalHref } from '@/lib/portalLinks';

function navItems(t: ReturnType<typeof getDict>) {
  return [
    { href: '/about', label: t.nav.about },
    { href: '/programs', label: t.nav.programs },
    { href: '/fees', label: t.nav.fees },
    { href: '/results', label: t.nav.results },
    { href: '/campus', label: 'Campus & Facilities' },
    { href: '/hostel', label: t.nav.hostel },
    { href: '/campus-life', label: 'Sports & Wellbeing' },
    { href: '/faculty', label: 'Faculty' },
    { href: '/why-bhargava', label: 'Why Bhargava' },
    { href: '/syllabus', label: 'Syllabus' },
    { href: '/knowledge-base', label: 'Knowledge Base' },
    { href: '/open-book', label: 'Open Book' },
    { href: '/parent-counselling', label: 'Parent Counselling' },
    { href: '/news', label: 'News & Media' },
    { href: '/alumni', label: 'Alumni' },
    { href: '/contact', label: t.nav.contact },
  ];
}

type MenuEntry = { href: string; label: string } | { label: string; children: { href: string; label: string }[] };
/** Saveetha-style clean institutional top menu with mega-style dropdown groups. */
function mainMenu(_items: { href: string; label: string }[], t: ReturnType<typeof getDict>): MenuEntry[] {
  return [
    {
      label: t.nav.about,
      children: [
        { href: '/about', label: 'Society, Vision & Mission' },
        { href: '/why-bhargava', label: 'Why Bhargava (10 Points)' },
        { href: '/faculty', label: 'Faculty' },
        { href: '/privacy', label: 'Policies & DPDP' },
      ],
    },
    {
      label: t.nav.programs,
      children: [
        { href: '/programs', label: 'All Programmes' },
        { href: '/compare', label: 'Compare Programmes' },
        { href: '/syllabus', label: 'Official Syllabus' },
        { href: '/fees', label: 'Fees & Scholarships' },
        { href: '/mock-test', label: 'Mock Test & Predictor' },
      ],
    },
    {
      label: 'Campus',
      children: [
        { href: '/campus', label: 'Campuses & Labs' },
        { href: '/hostel', label: 'Boys’ & Girls’ Hostels' },
        { href: '/campus-life', label: 'Sports, Yoga & Wellbeing' },
        { href: '/news', label: 'News & Media' },
        { href: '/alumni', label: 'Alumni' },
      ],
    },
    {
      label: 'Resources',
      children: [
        { href: '/knowledge-base', label: 'Knowledge Base (22 Centres)' },
        { href: '/open-book', label: 'Open Book Digital Library' },
        { href: '/parent-counselling', label: 'Parent Counselling Guide' },
        { href: '/resources', label: 'Free Study Resources' },
      ],
    },
    { href: '/results', label: t.nav.results },
    { href: '/contact', label: t.nav.contact },
  ];
}

export function Header() {
  const lang = getLang();
  const t = getDict();
  const items = navItems(t);
  return (
    <>
      <PlatformBar />
      <div className="bg-navy-950 text-xs text-white/85">
        <div className="container-x flex flex-wrap items-center justify-between gap-2 py-2">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="font-semibold text-gold-300">{t.admissionsOpen}</span>
            <a href={`mailto:${college.email}`} className="hidden hover:text-white lg:inline">
              {college.email}
            </a>
            {college.phones.map((p, i) => (
              <a key={p.tel} href={`tel:${p.tel}`} className={`font-mono hover:text-white ${i > 0 ? 'hidden sm:inline' : ''}`}>
                {p.display}
              </a>
            ))}
          </div>
          <div className="flex shrink-0 items-center gap-2.5">
            <Link href="/parent-counselling" className="hidden text-white/80 underline-offset-2 hover:text-white hover:underline md:inline">
              Parent Counselling
            </Link>
            <a href={portalHref('/login')} className="rounded-full border border-gold/60 bg-gold/10 px-3 py-0.5 font-semibold text-gold-300 transition hover:bg-gold hover:text-navy-950">
              Bhargava Portal Login ↗
            </a>
            <a href={admissionsHref('/apply')} className="hidden rounded-full bg-maroon px-3 py-0.5 font-semibold text-white transition hover:bg-maroon-600 sm:inline">
              Apply / Admissions ↗
            </a>
            <LangSwitch current={lang} label={t.language} />
          </div>
        </div>
      </div>
      <header className="sticky top-0 z-40 border-b border-line bg-surface/95 shadow-[0_1px_8px_rgba(21,28,54,0.04)] backdrop-blur supports-[backdrop-filter]:bg-surface/90">
        <div className="container-x relative flex h-[76px] items-center justify-between gap-4 sm:h-[88px]">
          <Link href="/" className="group flex min-w-0 items-center gap-3 sm:gap-4" aria-label={`${college.name} — home`}>
            <Crest size={160} className="h-14 w-14 shrink-0 object-contain drop-shadow-sm transition-transform duration-200 ease-out group-hover:scale-[1.06] motion-reduce:transition-none motion-reduce:group-hover:scale-100 sm:h-16 sm:w-16" />
            <span className="min-w-0 leading-tight">
              <span className="line-clamp-2 block font-display text-[16px] font-bold leading-tight text-heading sm:text-[18px]">{college.name}</span>
              <span className="block truncate text-[11px] uppercase tracking-[0.15em] text-muted">Hyderabad · College Code {college.collegeCode}</span>
            </span>
          </Link>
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
            <a href={portalHref('/login')} className="btn-outline hidden lg:inline-flex xl:hidden 2xl:inline-flex">
              Portal Login ↗
            </a>
            <a href={admissionsHref('/apply')} className="btn-primary hidden sm:inline-flex">
              Apply 2027 ↗
            </a>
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
              ['/compare', 'Compare programmes'],
              ['/syllabus', 'Official syllabus'],
              [admissionsHref('/scholarship'), 'BSAT scholarship test ↗'],
              [admissionsHref('/visit'), 'Book a campus visit ↗'],
              [admissionsHref('/track'), 'Track your admission ↗'],
              [admissionsHref('/apply'), 'Apply online ↗'],
              ['/hostel', 'Hostel'],
            ].map(([href, label]) => (
              <li key={href}>
                {href.startsWith('http') ? (
                  <a href={href} className="hover:text-white">{label}</a>
                ) : (
                  <Link href={href} className="hover:text-white">{label}</Link>
                )}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="font-semibold text-white">Explore</p>
          <ul className="mt-3 space-y-2 text-sm">
            {[
              ['/results', 'Results'],
              ['/knowledge-base', 'Knowledge Base'],
              ['/open-book', 'Open Book Library'],
              ['/mock-test', 'Free mock test'],
              ['/predictor', 'Rank predictor (estimate)'],
              ['/campus', 'Campus & gallery'],
              ['/campus-life', 'Sports & Wellbeing'],
              ['/faculty', 'Faculty'],
              ['/news', 'News & Media'],
              ['/alumni', 'Alumni'],
              ['/parent-counselling', 'Parent Counselling'],
              ['/privacy', 'Privacy, DPDP & Refund'],
              ['/about', 'About us'],
              [portalHref('/login'), 'Bhargava Portal Login ↗'],
            ].map(([href, label]) => (
              <li key={href}>
                {href.startsWith('http') ? (
                  <a href={href} className="font-semibold text-gold-300 hover:text-white">{label}</a>
                ) : (
                  <Link href={href} className="hover:text-white">{label}</Link>
                )}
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
    { href: admissionsHref('/visit'), label: t.bar.visit, icon: 'M8 7V3m8 4V3M4 11h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z' },
    { href: '/fees', label: t.bar.fees, icon: 'M7 5h10M7 9h10M9 5c3 0 5 1.5 5 4s-2 4-5 4H7l7 6' },
    { href: `tel:${college.phones[0].tel}`, label: t.bar.call, icon: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2' },
    { href: whatsappLink(), label: t.bar.whatsapp, icon: 'M3 21l1.7-5A8.5 8.5 0 1 1 8 19.3L3 21Z' },
    { href: portalHref('/login'), label: 'Login', icon: 'M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3' },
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
