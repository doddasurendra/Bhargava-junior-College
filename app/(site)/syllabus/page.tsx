import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHero, Section } from '@/components/ui';
import { admissionsHref } from '@/lib/portalLinks';

export const metadata: Metadata = {
  title: 'Official Syllabus Directory',
  description: 'Verified official syllabus links for TS Intermediate (MPC / BiPC), JEE Main, JEE Advanced, NEET UG and AP / TS EAPCET.',
  alternates: { canonical: '/syllabus' },
};

const OFFICIAL_SYLLABI = [
  {
    exam: 'TS Intermediate Board (1st & 2nd Year)',
    body: 'Official curriculum, model papers and textbooks for Intermediate MPC, BiPC, MEC and CEC prescribed by the Telangana State Board of Intermediate Education.',
    authority: 'TS BIE (Official Board)',
    url: 'https://tsbie.cgg.gov.in/',
    subjects: 'Mathematics, Physics, Chemistry, Botany, Zoology, Languages',
  },
  {
    exam: 'JEE Main',
    body: 'Official syllabus bulletin published by the National Testing Agency (NTA) covering Physics, Chemistry and Mathematics.',
    authority: 'NTA — JEE Main',
    url: 'https://jeemain.nta.nic.in/',
    subjects: 'Physics, Chemistry, Mathematics',
  },
  {
    exam: 'JEE Advanced',
    body: 'Official JEE Advanced information brochure and detailed topic syllabus published annually by the organising IIT.',
    authority: 'Organising IIT — JEE Advanced',
    url: 'https://jeeadv.ac.in/',
    subjects: 'Physics, Chemistry, Mathematics',
  },
  {
    exam: 'NEET UG',
    body: 'Official undergraduate medical entrance syllabus finalised by the National Medical Commission (NMC) and conducted by NTA.',
    authority: 'NMC / NTA — NEET UG',
    url: 'https://neet.nta.nic.in/',
    subjects: 'Physics, Chemistry, Biology (Botany & Zoology)',
  },
  {
    exam: 'TG EAPCET (Engineering, Agriculture & Pharmacy)',
    body: 'Official syllabus and exam pattern released by TGCHE / JNTUH for Telangana engineering and medical-allied admissions.',
    authority: 'TG EAPCET Official',
    url: 'https://eapcet.tgche.ac.in/',
    subjects: 'MPC / BiPC streams',
  },
  {
    exam: 'NCERT Official Textbooks',
    body: 'Official NCERT e-textbooks for Classes XI and XII—the verified foundation for TS Inter, JEE Main and NEET UG.',
    authority: 'NCERT Official',
    url: 'https://ncert.nic.in/textbook.php',
    subjects: 'Physics, Chemistry, Mathematics, Biology',
  },
];

export default function SyllabusPage() {
  return (
    <>
      <PageHero
        eyebrow="Official Syllabus"
        title="Verified Official Syllabus & Source Links"
        intro="Bhargava Junior College never invents or alters official syllabus statements. Below are direct links to the official examination boards and authorities."
      />
      <Section eyebrow="Authoritative Sources" title="Board & Entrance Exam Syllabi">
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {OFFICIAL_SYLLABI.map((s) => (
            <article key={s.exam} className="card flex flex-col p-6">
              <span className="w-fit rounded-full bg-navy/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-navy dark:bg-gold/15 dark:text-gold">
                {s.authority}
              </span>
              <h2 className="mt-4 font-display text-xl text-heading">{s.exam}</h2>
              <p className="mt-2 flex-1 text-sm leading-6 text-muted">{s.body}</p>
              <p className="mt-3 text-xs font-medium text-heading">Subjects: {s.subjects}</p>
              <a
                href={s.url}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-outline mt-5 w-full justify-center py-2 text-sm"
              >
                Open Official Website ↗
              </a>
            </article>
          ))}
        </div>
        <div className="mt-10 rounded-2xl border border-gold/40 bg-gold-50 p-6 text-sm text-navy dark:bg-gold/10 dark:text-white">
          <p className="font-semibold">Note for Students &amp; Parents</p>
          <p className="mt-1 text-muted dark:text-white/80">
            Always verify the latest exam-year syllabus notification directly on the official authority website above. Enrolled students can also track chapter-wise syllabus completion inside Bhargava Portal.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link href="/open-book" className="btn-primary px-4 py-2 text-sm">Browse Open Book Library</Link>
            <a href={admissionsHref('/apply')} className="btn-outline px-4 py-2 text-sm">Apply for 2027-28 ↗</a>
          </div>
        </div>
      </Section>
    </>
  );
}
