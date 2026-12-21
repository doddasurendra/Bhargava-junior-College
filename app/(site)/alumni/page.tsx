import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHero, Section } from '@/components/ui';
import { college } from '@/content/college';
import { portalHref } from '@/lib/portalLinks';

export const metadata: Metadata = {
  title: 'Alumni Network',
  description: 'Connect with Bhargava Junior College alumni, mentor current IIT-JEE and NEET aspirants, and stay in touch with the college.',
  alternates: { canonical: '/alumni' },
};

export default function AlumniPage() {
  return (
    <>
      <PageHero
        eyebrow="Alumni"
        title="Once a Bhargava Student, Always Family"
        intro={`Join the official ${college.name} alumni network to stay connected, mentor current Intermediate aspirants and refer families.`}
      />
      <Section eyebrow="Bhargava Alumni" title="Sign in through Bhargava Portal">
        <div className="grid gap-6 md:grid-cols-3">
          {[
            ['Mentoring Aspirants', 'Share study strategies, college life insights and encouragement with current MPC and BiPC batches.'],
            ['Verified Alumni Profile', 'Keep your higher-education and career milestones updated after verification by the admin office.'],
            ['Refer Families', 'Help prospective parents and Class 10 students discover transparent, caring Intermediate education.'],
          ].map(([title, body]) => (
            <div key={title} className="card p-6">
              <h2 className="font-display text-xl text-heading">{title}</h2>
              <p className="mt-2 text-sm leading-6 text-muted">{body}</p>
            </div>
          ))}
        </div>
        <div className="mt-8 flex flex-wrap gap-3">
          <a href={portalHref('/login?as=alumni')} className="btn-primary px-6 py-3">Alumni Login (Bhargava Portal) ↗</a>
          <Link href="/contact" className="btn-outline px-6 py-3">Contact the Admin Office</Link>
        </div>
      </Section>
    </>
  );
}
