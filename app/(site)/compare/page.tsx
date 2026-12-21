import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHero, SampleBadge, Section } from '@/components/ui';
import { college } from '@/content/college';
import { programs } from '@/content/programs';
import { getContent } from '@/lib/cms';
import { formatINR } from '@/lib/fees';
import { admissionsHref } from '@/lib/portalLinks';

export const metadata: Metadata = {
  title: 'Compare Programs',
  description: 'Side-by-side factual comparison of Bhargava Junior College IIT-JEE and NEET programs, duration, batch size, mentorship and published tuition.',
  alternates: { canonical: '/compare' },
};

export default async function ComparePage() {
  const { fees } = await getContent();
  return (
    <>
      <PageHero
        eyebrow="Compare Programs"
        title="Compare Bhargava Programs Side by Side"
        intro="Every figure below comes directly from our published program structure and official fee table—no hidden fees, no invented claims."
      />
      <Section eyebrow="Program Comparison" title="Which track fits your goal?" badge={fees.sample}>
        <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
          <table className="w-full min-w-[720px] border-collapse text-left text-sm">
            <thead className="bg-navy text-white">
              <tr>
                <th className="p-4 font-semibold">Feature</th>
                {programs.map((p) => (
                  <th key={p.slug} className="p-4 font-semibold">
                    <span className="block font-display text-base">{p.name}</span>
                    <span className="text-[11px] font-normal uppercase tracking-wider text-gold-300">{p.goal}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              <tr>
                <td className="p-4 font-semibold text-heading">Duration</td>
                {programs.map((p) => <td key={p.slug} className="p-4 text-ink">{p.duration}</td>)}
              </tr>
              <tr className="bg-bg/50">
                <td className="p-4 font-semibold text-heading">Target Exams</td>
                {programs.map((p) => <td key={p.slug} className="p-4 text-ink">{p.targets.join(', ')}</td>)}
              </tr>
              <tr>
                <td className="p-4 font-semibold text-heading">Intermediate Board</td>
                {programs.map((p) => <td key={p.slug} className="p-4 text-ink">{p.track === 'two-year' ? 'Integrated TS Inter' : 'After Inter (Repeater)'}</td>)}
              </tr>
              <tr className="bg-bg/50">
                <td className="p-4 font-semibold text-heading">Max Batch Size</td>
                {programs.map((p) => <td key={p.slug} className="p-4 font-mono text-ink">≤ {college.maxBatchSize} students</td>)}
              </tr>
              <tr>
                <td className="p-4 font-semibold text-heading">Mentor Ratio</td>
                {programs.map((p) => <td key={p.slug} className="p-4 font-mono text-ink">1 : {college.mentorRatio}</td>)}
              </tr>
              <tr className="bg-bg/50">
                <td className="p-4 font-semibold text-heading">Published Tuition / yr <SampleBadge show={fees.sample} /></td>
                {programs.map((p) => (
                  <td key={p.slug} className="p-4 font-mono font-semibold text-maroon dark:text-gold">
                    {formatINR(p.track === 'two-year' ? fees.twoYear.tuition : fees.longTerm.tuition)}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-semibold text-heading">DPPs &amp; Mock Series</td>
                {programs.map((p) => <td key={p.slug} className="p-4 text-ink">Included</td>)}
              </tr>
              <tr className="bg-bg/50">
                <td className="p-4 font-semibold text-heading">Hostel Option</td>
                {programs.map((p) => <td key={p.slug} className="p-4 text-ink">Separate Boys’ &amp; Girls’</td>)}
              </tr>
              <tr>
                <td className="p-4 font-semibold text-heading">Action</td>
                {programs.map((p) => (
                  <td key={p.slug} className="p-4">
                    <div className="flex flex-col gap-2">
                      <Link href={`/programs/${p.slug}`} className="btn-outline px-3 py-1.5 text-center text-xs">Know more</Link>
                      <a href={admissionsHref(`/apply?program=${p.slug}`)} className="btn-primary px-3 py-1.5 text-center text-xs">Apply ↗</a>
                    </div>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/course-finder" className="btn-outline">Try 30-second course finder</Link>
          <Link href="/fees" className="btn-outline">Open fee &amp; scholarship calculator</Link>
          <a href={admissionsHref('/visit')} className="btn-primary">Book a campus visit ↗</a>
        </div>
      </Section>
    </>
  );
}
