import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { PageHero, Section } from '@/components/ui';
import { college } from '@/content/college';
import { admissionsHref } from '@/lib/portalLinks';

export const metadata: Metadata = {
  title: 'Sports, Yoga & Wellbeing',
  description: 'Balanced student life at Bhargava Junior College: sports, motivational speaker sessions, yoga, stress relief and confidential student counselling.',
  alternates: { canonical: '/campus-life' },
};

const PILLARS = [
  {
    title: 'Games & Sports',
    body: 'Scheduled outdoor playtime, basketball and playground activities keep IIT-JEE and NEET aspirants physically active, refreshed and resilient.',
    img: '/images/brochure/campus-life/basketball-court.webp',
    alt: 'Basketball court at Bhargava Junior College campus',
  },
  {
    title: 'Yoga & Stress Relief',
    body: 'Calm morning routines, breathing exercises and guided relaxation help students manage exam pressure without burnout.',
    img: '/images/brochure/campus-life/environment-yoga-1.webp',
    alt: 'Yoga and calm campus environment at Bhargava Junior College',
  },
  {
    title: 'Motivational Speakers & Workshops',
    body: 'Regular workshops on study strategy, time management, exam temperament and guidance sessions to keep students confident and goal-focused.',
    img: '/images/brochure/campus-life/spacious-classroom.webp',
    alt: 'Spacious classroom at Bhargava Junior College',
  },
  {
    title: 'Nutritious Meals & Rest',
    body: 'Fresh, balanced and hygienic dining ensures students have sustained energy throughout study days and hostel routines.',
    img: '/images/brochure/campus-life/nutritious-meals.webp',
    alt: 'Nutritious dining meals at Bhargava Junior College',
  },
];

export default function CampusLifePage() {
  return (
    <>
      <PageHero
        eyebrow={college.lifeMotto}
        title="Sports, Motivational Speakers, Yoga & Wellbeing"
        intro="Strong minds need healthy bodies and calm support. Our campus life balances focused IIT-JEE / NEET preparation with daily care and wellbeing."
      />
      <Section eyebrow="Holistic Life" title="Beyond textbooks and tests">
        <div className="grid gap-6 md:grid-cols-2">
          {PILLARS.map((p) => (
            <article key={p.title} className="card overflow-hidden">
              <div className="relative aspect-[16/10] w-full">
                <Image src={p.img} alt={p.alt} fill sizes="(min-width: 768px) 50vw, 100vw" className="object-cover" />
              </div>
              <div className="p-6">
                <h2 className="font-display text-2xl text-heading">{p.title}</h2>
                <p className="mt-2 text-sm leading-6 text-muted">{p.body}</p>
              </div>
            </article>
          ))}
        </div>
        <div className="mt-10 rounded-2xl border border-line bg-surface p-6 sm:p-8">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-maroon dark:text-gold">Confidential Student Support</p>
          <h3 className="mt-2 font-display text-2xl text-heading">Dedicated Student Counsellor &amp; Mentors</h3>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-muted">
            Every batch has personal mentorship (1:{college.mentorRatio}). Private wellbeing check-ins are handled confidentially by our Student Counsellor and are never shown to peers or other students.
          </p>
          <p className="mt-4 rounded-xl bg-bg p-4 text-sm text-heading">
            <strong>24×7 National Mental Health Helpline (Tele-MANAS):</strong> Call <a href="tel:14416" className="font-mono font-semibold text-maroon underline dark:text-gold">14416</a> or <a href="tel:18008914416" className="font-mono font-semibold text-maroon underline dark:text-gold">1800-891-4416</a> (free, confidential, Government of India).
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/hostel" className="btn-outline">Explore Boys’ &amp; Girls’ Hostels</Link>
            <a href={admissionsHref('/visit')} className="btn-primary">Book a Campus Visit ↗</a>
          </div>
        </div>
      </Section>
    </>
  );
}
