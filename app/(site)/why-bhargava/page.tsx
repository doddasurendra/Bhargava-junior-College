import type { Metadata } from 'next';
import Link from 'next/link';
import { BPhoto, PhotoNote } from '@/components/brochure';
import { Check, PageHero, Section } from '@/components/ui';
import { brochureText, media } from '@/content/brochure';
import { college } from '@/content/college';
import { getLang } from '@/lib/i18n-server';
import { admissionsHref } from '@/lib/portalLinks';

export const metadata: Metadata = {
  title: 'Why Bhargava',
  description: `More than a classroom. Expert faculty & mentorship, classes capped at ${college.maxBatchSize}, a structured academic system, safe residential campus life, Board + IIT-JEE / NEET preparation and modern infrastructure.`,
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

export default function WhyBhargavaPage() {
  const t = brochureText(getLang());
  const D = t.different;
  // Clean Saveetha-style institutional page: strictly the 8 authentic brochure pillars (no software/KB/Open Book clutter).
  const pillars = D.items.slice(0, 8);
  return (
    <>
      <PageHero
        eyebrow="Why Bhargava"
        title={D.eyebrow}
        intro={`${college.name}: IIT-JEE and NEET integrated with the TS Intermediate Board, run by ${college.society}. ${D.difference}`}
      />

      <Section eyebrow={D.eyebrow} title={D.title} intro={D.intro}>
        <ol className="grid gap-6 md:grid-cols-2">
          {pillars.map((it, i) => (
            <li key={it.title} className="card overflow-hidden">
              {media.different[i] && (
                <BPhoto p={media.different[i]} rounded="rounded-none" className="aspect-[3/2]" sizes="(min-width: 768px) 50vw, 100vw" />
              )}
              <div className="flex gap-4 p-6">
                <span className="font-display text-3xl leading-none text-gold">{String(i + 1).padStart(2, '0')}</span>
                <div>
                  <h2 className="font-display text-xl text-heading">{it.title}</h2>
                  <p className="mt-1.5 text-[15px] leading-7 text-muted">{it.body}</p>
                </div>
              </div>
            </li>
          ))}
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
