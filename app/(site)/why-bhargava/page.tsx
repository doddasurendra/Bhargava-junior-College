import type { Metadata } from 'next';
import Link from 'next/link';
import { BPhoto, PhotoNote } from '@/components/brochure';
import { Check, PageHero, Section } from '@/components/ui';
import { brochureText, media } from '@/content/brochure';
import { college } from '@/content/college';
import { getLang } from '@/lib/i18n-server';
import { admissionsHref, portalHref } from '@/lib/portalLinks';

export const metadata: Metadata = {
  title: 'Why Bhargava',
  description: `More than a classroom. All 10 reasons families choose ${college.name}: expert faculty, smart learning, ≤${college.maxBatchSize} batch cap, structured testing, safe campus life, integrated Board + IIT-JEE / NEET, modern infrastructure, beyond academics, Knowledge Base and Open Book.`,
  alternates: { canonical: '/why-bhargava' },
};

const COMMITMENTS = [
  { title: 'Fees published transparently', body: 'Our full fee structure and scholarship slabs are open for every family to review before admission.', href: '/fees' },
  { title: `Batches capped at ${college.maxBatchSize}`, body: 'Small, focused classrooms ensure every student is seen, heard and personally guided.', href: '/about' },
  { title: `1 : ${college.mentorRatio} Personal Mentorship`, body: 'Regular one-to-one check-ins, academic tracking and supportive communication with parents.', href: '/parents' },
  { title: 'Safe Boys’ & Girls’ Hostels', body: 'Separate residential campuses with CCTV security, wardens, nutritious dining and calm study hours.', href: '/hostel' },
  { title: 'Verified Results Only', body: 'We share honest academic progress and never promise guaranteed ranks or seats.', href: '/results' },
  { title: 'Sports, Yoga & Wellbeing', body: 'Balanced student routines with outdoor games, workshops, stress relief and caring support.', href: '/campus-life' },
];

function PillarIcon({ kind }: { kind: 'kb' | 'book' }) {
  return kind === 'kb' ? (
    <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="h-24 w-24" aria-hidden="true">
      <path d="M10 46V14a4 4 0 0 1 4-4h22v40H14a4 4 0 0 0-4 4" /><path d="M10 50a4 4 0 0 0 4 4h22" /><path d="M18 18h10M18 24h10" />
      <path d="M48 12a9 9 0 0 0-5 16.5V33h10v-4.5A9 9 0 0 0 48 12z" /><path d="M44 38h8M45 42h6" /><path d="M48 6v2M37 9l1.5 1.5M59 9l-1.5 1.5" />
    </svg>
  ) : (
    <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="h-24 w-24" aria-hidden="true">
      <path d="M32 18c-6-5-15-6-24-5v36c9-1 18 0 24 5 6-5 15-6 24-5V13c-9-1-18 0-24 5z" /><path d="M32 18v36" /><path d="M14 22c4-.5 8 0 12 2M14 29c4-.5 8 0 12 2M38 24c4-2 8-2.5 12-2M38 31c4-2 8-2.5 12-2" />
    </svg>
  );
}

export default function WhyBhargavaPage() {
  const t = brochureText(getLang());
  const D = t.different;
  return (
    <>
      <PageHero
        eyebrow="Why Bhargava"
        title={D.eyebrow}
        intro={`${college.name}: IIT-JEE and NEET integrated with the TS Intermediate Board, run by ${college.society}. ${D.difference}`}
      />

      <Section eyebrow={D.eyebrow} title={D.title} intro={D.intro}>
        <ol className="grid gap-6 md:grid-cols-2">
          {D.items.map((it, i) => {
            const isExtra = i === 8 || i === 9;
            const anchorId = i === 8 ? 'knowledge-base' : i === 9 ? 'open-book' : undefined;
            return (
              <li key={it.title} id={anchorId} className="card scroll-mt-24 overflow-hidden">
                {isExtra ? (
                  <div className="grid aspect-[3/2] place-items-center bg-gradient-to-br from-navy-950 via-navy to-navy-900 text-gold">
                    <div className="flex flex-col items-center gap-3 text-center">
                      <PillarIcon kind={i === 8 ? 'kb' : 'book'} />
                      <span className="rounded-full border border-gold/40 bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-gold-300">
                        Included inside Bhargava Portal
                      </span>
                    </div>
                  </div>
                ) : (
                  media.different[i] && (
                    <BPhoto p={media.different[i]} rounded="rounded-none" className="aspect-[3/2]" sizes="(min-width: 768px) 50vw, 100vw" />
                  )
                )}
                <div className="flex gap-4 p-6">
                  <span className="font-display text-3xl leading-none text-gold">{String(i + 1).padStart(2, '0')}</span>
                  <div className="flex-1">
                    <h2 className="font-display text-xl text-heading">{it.title}</h2>
                    <p className="mt-1.5 text-[15px] leading-7 text-muted">{it.body}</p>
                    {isExtra && (
                      <a href={portalHref('/login')} className="mt-4 inline-flex text-xs font-semibold uppercase tracking-wider text-maroon underline-offset-4 hover:underline dark:text-gold">
                        Open in Bhargava Portal ↗
                      </a>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
        <PhotoNote t={t} />
      </Section>

      <Section eyebrow="Beyond Academics" title={D.beyondTitle} className="bg-surface">
        <div className="grid gap-8 lg:grid-cols-[1fr_1.3fr] lg:items-center">
          <BPhoto p={media.different[8]} className="aspect-[3/2]" sizes="(min-width: 1024px) 40vw, 100vw" />
          <ul className="grid gap-4 sm:grid-cols-2">
            {D.beyond.map((b) => (
              <li key={b.title} className="card p-5">
                <h3 className="font-display text-lg text-heading">{b.title}</h3>
                <p className="mt-1.5 text-sm leading-6 text-muted">{b.body}</p>
              </li>
            ))}
          </ul>
        </div>
      </Section>

      <Section eyebrow="Our Commitments" title="What Sets Bhargava Apart">
        <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {COMMITMENTS.map((r) => (
            <li key={r.title}>
              <Link href={r.href} className="card flex h-full gap-3 p-5 transition hover:border-gold hover:shadow-md">
                <Check className="mt-0.5 shrink-0" />
                <span>
                  <span className="block font-display text-lg text-heading">{r.title}</span>
                  <span className="mt-1 block text-sm leading-6 text-muted">{r.body}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <div className="mt-10 flex flex-wrap gap-3">
          <a href={admissionsHref('/apply')} className="btn-primary px-7 py-3">Admissions 2027 ↗</a>
          <a href={admissionsHref('/visit')} className="btn-outline px-7 py-3">Book a Campus Visit ↗</a>
        </div>
      </Section>
    </>
  );
}
