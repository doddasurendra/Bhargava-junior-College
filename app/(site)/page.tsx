import Image from 'next/image';
import Link from 'next/link';
import { ClosingBanner, CollegeCodeLine, DifferentCompact, FacultyPreview, PhotoNote } from '@/components/brochure';
import { HeroCarousel } from '@/components/HeroCarousel';
import { ModuleButtons } from '@/components/ModuleButtons';
import { OpenChatButton } from '@/components/OpenChatButton';
import { Crest, Faq, initials, JsonLd, SampleBadge, Section } from '@/components/ui';
import { BROCHURE_PDF, brochureText, media } from '@/content/brochure';
import { college, mapsEmbedUrl } from '@/content/college';
import { programs } from '@/content/programs';
import { getContent } from '@/lib/cms';
import { formatDate, todayIST } from '@/lib/dates';
import { formatINR } from '@/lib/fees';
import { getLang } from '@/lib/i18n-server';
import { admissionsHref, portalHref } from '@/lib/portalLinks';
import { faqJsonLd } from '@/lib/seo';

function GalleryImg({ src, alt }: { src: string; alt: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  if (!src.startsWith('/')) return <img src={src} alt={alt} loading="lazy" className="aspect-[4/3] w-full object-cover" />;
  return <Image src={src} alt={alt} width={800} height={600} sizes="(min-width: 768px) 33vw, 50vw" loading="lazy" className="aspect-[4/3] w-full object-cover" />;
}

/** Verified Recognition & Institutional Highlights wall (Saveetha-style badge grid, zero invented ranks). */
const RECOGNITIONS = [
  { badge: 'GOVT. OF TELANGANA', title: 'Recognised Junior College', detail: `College Code: ${college.collegeCode}`, proofLabel: 'View Brochure Proof', href: BROCHURE_PDF, external: true },
  { badge: 'SOCIETY', title: college.society, detail: 'Registered Educational Society', proofLabel: 'About the Society', href: '/about', external: false },
  { badge: 'ACADEMIC MODEL', title: `Batches Capped at ≤ ${college.maxBatchSize}`, detail: `Mentor Ratio 1:${college.mentorRatio}`, proofLabel: 'Why Bhargava', href: '/why-bhargava', external: false },
  { badge: 'FACULTY', title: `${college.facultyAvgExperience} Avg. Experience`, detail: '16 Senior Professors (MPC & BiPC)', proofLabel: 'Meet the Faculty', href: '/faculty', external: false },
  { badge: 'EXAMINATIONS', title: 'Integrated Board + Competitive', detail: 'TS Inter · JEE Main & Adv · NEET UG', proofLabel: 'Official Syllabi', href: '/syllabus', external: false },
  { badge: 'RESULTS & PROOF', title: 'Verifiable Scorecards Only', detail: 'Zero promised ranks or fake claims', proofLabel: 'Results Wall', href: '/results', external: false },
];

export default async function HomePage() {
  const { blog, bsat, faqs, fees, gallery, heroSlides, results, testimonials } = await getContent();
  const nextBsat = bsat.sessions.find((s) => s.date >= todayIST());
  const lang = getLang();
  const t = brochureText(lang);
  const slides =
    lang === 'en'
      ? heroSlides.slides
      : heroSlides.slides.map((s, i) =>
          i === 0 && s.title === 'Two Years. One Dream.'
            ? { ...s, eyebrow: t.cover.eyebrow, title: t.cover.title, highlight: null, body: `${t.cover.sub} ${t.cover.exams}.` }
            : s,
        );

  return (
    <>
      {/* 1. Saveetha-style Institutional Full-Width Hero */}
      <section className="relative overflow-hidden bg-navy text-white">
        <Image src={media.hero.building.src} alt="Bhargava Junior College campus building" fill priority sizes="100vw" className="object-cover opacity-30" />
        <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-navy-950/95 via-navy/85 to-navy/55" />
        <div aria-hidden className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(201,162,74,0.24),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgba(125,31,44,0.38),transparent_50%)]" />
        <div aria-hidden className="pointer-events-none absolute -right-24 top-1/2 hidden h-[520px] w-[520px] -translate-y-1/2 opacity-[0.07] lg:block">
          <Crest size={520} className="h-full w-full" />
        </div>
        <div className="container-x relative py-14 sm:py-20 lg:py-24">
          <div className="max-w-3xl animate-rise">
            <div className="mb-4 inline-flex flex-wrap items-center gap-2 rounded-full border border-gold/40 bg-white/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-gold-300 backdrop-blur">
              <span>{college.society}</span>
              <span aria-hidden>·</span>
              <span>Hyderabad</span>
              <span aria-hidden>·</span>
              <span>Code {college.collegeCode}</span>
            </div>
            <CollegeCodeLine t={t} light />
            <div className="mt-4">
              <HeroCarousel slides={slides} intervalSec={heroSlides.intervalSec} />
            </div>
            <div className="mt-7 flex flex-wrap gap-3">
              <a href={admissionsHref('/apply')} className="btn-gold px-7 py-3.5 text-base font-bold">
                Admissions 2027 ↗
              </a>
              <a href={admissionsHref('/visit')} className="btn-outline-light px-7 py-3.5 text-base">
                Book a Campus Visit ↗
              </a>
              <a href={portalHref('/login')} className="rounded-full border border-white/25 bg-white/10 px-6 py-3.5 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/20">
                Bhargava Portal Login ↗
              </a>
            </div>
            <p className="mt-5 text-xs text-white/65">{t.photoNote}</p>
          </div>
        </div>
      </section>

      {/* 2. Quick Utility Strip */}
      <div className="border-b border-line bg-bg">
        <div className="container-x flex flex-wrap items-center justify-between gap-3 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-sm font-semibold text-heading">Quick access:</span>
            <Link href="/knowledge-base" className="btn-primary px-3.5 py-1.5 text-xs">Knowledge Base</Link>
            <Link href="/open-book" className="btn-outline px-3.5 py-1.5 text-xs">Open Book</Link>
            <Link href="/syllabus" className="btn-outline px-3.5 py-1.5 text-xs">Official Syllabus</Link>
            <Link href="/compare" className="btn-outline px-3.5 py-1.5 text-xs">Compare</Link>
            <Link href="/voice-assistant" className="btn-outline px-3.5 py-1.5 text-xs">AI Voice</Link>
            <OpenChatButton className="btn-outline px-3.5 py-1.5 text-xs">AI Chat</OpenChatButton>
          </div>
          <Link href="/parent-counselling" className="text-xs font-semibold text-maroon hover:underline dark:text-gold">
            Parent Counselling (EN / తె / हि) →
          </Link>
        </div>
      </div>

      {/* 3. Recognition & Achievements Wall (Saveetha-style verified badge grid) */}
      <Section eyebrow="Recognition & Credentials" title="Verified Institutional Highlights" intro="Official recognition, academic structure and verifiable proof links. We never publish unverified or invented rankings." className="bg-surface">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {RECOGNITIONS.map((r) => (
            <div key={r.title} className="card flex flex-col justify-between border-t-4 border-t-gold p-5 transition hover:-translate-y-0.5 hover:shadow-md">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-maroon dark:text-gold">{r.badge}</p>
                <h3 className="mt-2 font-display text-xl text-heading">{r.title}</h3>
                <p className="mt-1 text-sm text-muted">{r.detail}</p>
              </div>
              {r.external ? (
                <a href={r.href} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex text-xs font-semibold text-navy underline-offset-2 hover:underline dark:text-gold-300">
                  {r.proofLabel} (PDF) ↗
                </a>
              ) : (
                <Link href={r.href} className="mt-4 inline-flex text-xs font-semibold text-navy underline-offset-2 hover:underline dark:text-gold-300">
                  {r.proofLabel} →
                </Link>
              )}
            </div>
          ))}
        </div>
      </Section>

      {/* 4. Stats Counters (CMS / DB driven, never hardcoded fake values) */}
      <section className="bg-navy py-12 text-white">
        <div className="container-x grid grid-cols-2 gap-6 md:grid-cols-4">
          {results.aggregates.map((a) => (
            <div key={a.label} className="rounded-2xl border border-white/10 bg-white/5 p-5 text-center md:text-left">
              <p className="font-mono text-3xl font-semibold text-gold-300 sm:text-4xl">{a.value}</p>
              <p className="mt-1 text-sm text-white/75">{a.label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 5. Why Bhargava — All 10 Points (incl. 09 Knowledge Base & 10 Open Book) */}
      <DifferentCompact t={t} />

      {/* 6. Programmes Cards */}
      <Section eyebrow="Programmes" title="Focused Integrated & Long-Term Programmes" intro="Daily practice papers (DPPs), structured tests, official syllabus alignment, NCERT foundation and personal mentorship." className="bg-surface">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {programs.map((p) => (
            <article key={p.slug} className="card flex flex-col p-6 transition hover:-translate-y-0.5 hover:border-gold hover:shadow-md">
              <span className={`w-fit rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider ${p.goal === 'Medical' ? 'bg-maroon/10 text-maroon dark:text-red-200' : 'bg-navy/10 text-navy dark:text-gold-300'}`}>
                {p.goal} · {p.duration}
              </span>
              <h3 className="mt-4 font-display text-2xl text-heading">{p.name}</h3>
              <p className="mt-2 flex-1 text-sm leading-6 text-muted">{p.targets.join(' · ')}</p>
              <p className="mt-4 text-sm">
                <span className="text-muted">Tuition from </span>
                <span className="font-mono font-semibold text-heading">{formatINR(p.track === 'two-year' ? fees.twoYear.tuition : fees.longTerm.tuition)}</span>
                <span className="text-muted">/yr</span>
              </p>
              <div className="mt-4 flex gap-2">
                <Link href={`/programs/${p.slug}`} className="btn-outline flex-1 justify-center px-3 py-2 text-xs">Know more</Link>
                <a href={admissionsHref(`/apply?program=${p.slug}`)} className="btn-primary flex-1 justify-center px-3 py-2 text-xs">Apply ↗</a>
              </div>
            </article>
          ))}
        </div>
        <div className="mt-8 flex flex-wrap items-center gap-4 text-sm text-muted">
          <Link href="/compare" className="font-semibold text-maroon underline dark:text-gold">Compare all programmes side by side →</Link>
          <Link href="/course-finder" className="font-semibold text-maroon underline dark:text-gold">30-second course finder →</Link>
          <a href={admissionsHref('/scholarship')} className="font-semibold text-maroon underline dark:text-gold">BSAT Scholarship Test ↗</a>
        </div>
      </Section>

      {/* 7. Results Wall */}
      <section className="bg-navy py-14 text-white sm:py-20">
        <div className="container-x">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gold-300">Results &amp; Achievers</p>
              <h2 className="mt-2 font-display text-3xl sm:text-4xl">
                Toppers Wall <SampleBadge show={results.sample} />
              </h2>
            </div>
            <Link href="/results" className="btn-outline-light">View All Results &amp; Proofs</Link>
          </div>
          <ul className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
            {results.items.map((r) => (
              <li key={r.name} className="rounded-2xl border border-white/10 bg-white/5 p-4 text-center">
                <span className="mx-auto grid h-16 w-16 place-items-center rounded-full border-2 border-gold font-display text-xl text-gold-300">{initials(r.name)}</span>
                <p className="mt-3 text-sm font-semibold">{r.name}</p>
                <p className="text-xs text-white/60">{r.exam}</p>
                <p className="mt-1 font-mono font-semibold text-gold-300">{r.score}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* 8. BSAT Banner */}
      <section className="container-x py-12">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-maroon to-[#5a1520] p-8 text-white sm:p-12">
          <div aria-hidden className="absolute -right-10 -top-10 h-56 w-56 rounded-full border-[28px] border-gold/20" />
          <div className="relative grid gap-6 lg:grid-cols-[1.5fr_1fr] lg:items-center">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gold-300">
                BSAT · Scholarship &amp; Admission Test <SampleBadge show={bsat.sample} />
              </p>
              <h2 className="mt-2 font-display text-3xl sm:text-4xl">Up to {bsat.cap}% off tuition, based on one 90-minute test</h2>
              <p className="mt-3 max-w-xl text-white/80">
                For Class 10 students. Campus or online. Results within {bsat.resultsWithin}.
                {nextBsat && ` Next test: ${formatDate(nextBsat.date, { weekday: 'long', day: 'numeric', month: 'long' })} (${nextBsat.mode}).`}
              </p>
            </div>
            <div className="flex flex-wrap gap-3 lg:justify-end">
              <a href={admissionsHref('/scholarship#register')} className="btn-gold px-6 py-3">Register for BSAT ↗</a>
              <Link href="/fees" className="btn-outline-light px-6 py-3">See Published Fees</Link>
            </div>
          </div>
        </div>
      </section>

      {/* 9. Campus & Hostels */}
      <Section eyebrow={t.campusLife.motto} title="Campuses, Boys’ & Girls’ Hostels" intro={t.campusLife.intro} badge={gallery.sample} className="bg-surface">
        {gallery.items.some((g) => g.imageUrl) ? (
          <>
            <ul className="grid grid-cols-2 gap-3 md:grid-cols-3">
              {gallery.items.filter((g) => g.imageUrl).slice(0, 6).map((g) => (
                <li key={g.imageUrl!} className="overflow-hidden rounded-2xl border border-line">
                  <GalleryImg src={g.imageUrl!} alt={g.title} />
                  <p className="px-3 py-2 text-sm text-muted">{g.title}</p>
                </li>
              ))}
            </ul>
            {!gallery.sample && <PhotoNote t={t} />}
          </>
        ) : (
          <div className="grid gap-4 md:grid-cols-3">
            {[
              { title: 'Boys’ Residential Campus', body: 'Dedicated residential hostel with supervised study hours, biometric safety and nutritious dining.', img: '/images/brochure/campus-life/boys-hostel.webp', href: '/hostel' },
              { title: 'Girls’ Residential Campus', body: 'Safe, disciplined residential environment with wardens, CCTV security and parent communication.', img: '/images/brochure/campus-life/girls-hostel.webp', href: '/hostel' },
              { title: 'Day Scholar & Labs', body: 'Modern classrooms, Physics, Chemistry & Biology laboratories and library spaces.', img: '/images/brochure/campus-life/physics-lab.webp', href: '/campus' },
            ].map((c) => (
              <Link key={c.title} href={c.href} className="card overflow-hidden transition hover:-translate-y-0.5 hover:border-gold">
                <div className="relative aspect-[16/10] w-full">
                  <Image src={c.img} alt={c.title} fill sizes="(min-width: 768px) 33vw, 100vw" className="object-cover" />
                </div>
                <div className="p-5">
                  <h3 className="font-display text-xl text-heading">{c.title}</h3>
                  <p className="mt-1 text-sm text-muted">{c.body}</p>
                </div>
              </Link>
            ))}
          </div>
        )}
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/hostel" className="btn-outline">Explore Hostels</Link>
          <Link href="/campus" className="btn-outline">See All Campus Photos</Link>
          <a href={admissionsHref('/visit')} className="btn-primary">Book a Campus Visit ↗</a>
        </div>
      </Section>

      {/* 10. Faculty Highlights */}
      <Section eyebrow={t.faculty.eyebrow} title={t.faculty.title}>
        <FacultyPreview t={t} />
      </Section>

      {/* 11. Sports, Motivational Speakers, Yoga, Stress Relief & Wellbeing */}
      <Section eyebrow="Balanced Student Life" title="Sports, Speakers, Yoga & Wellbeing" intro="Because a healthy, supported student learns better. Managed by our Sports Coach and confidential Student Counsellor." className="bg-surface">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ['Sports & Outdoor Play', 'Basketball, playground games and fitness activities.', '/images/brochure/campus-life/basketball-court.webp'],
            ['Yoga & Stress Relief', 'Guided calm routines to reduce exam stress.', '/images/brochure/campus-life/environment-yoga-1.webp'],
            ['Motivational Speakers', 'Study skills, exam strategy and mentorship talks.', '/images/brochure/campus-life/spacious-classroom.webp'],
            ['Nutritious Dining', 'Balanced, hygienic meals for long study days.', '/images/brochure/campus-life/nutritious-meals.webp'],
          ].map(([title, desc, img]) => (
            <div key={title} className="card overflow-hidden">
              <div className="relative aspect-[4/3] w-full">
                <Image src={img} alt={title} fill sizes="(min-width: 1024px) 25vw, 50vw" className="object-cover" />
              </div>
              <div className="p-4">
                <h3 className="font-semibold text-heading">{title}</h3>
                <p className="mt-1 text-xs leading-5 text-muted">{desc}</p>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-6">
          <Link href="/campus-life" className="btn-outline">Explore Sports &amp; Wellbeing →</Link>
        </div>
      </Section>

      {/* 12. Parent Counselling */}
      <Section eyebrow="For Families" title="10-Step Parent Counselling Guide" intro="Interactive counselling session guide available in Telugu, English and Hindi—plus campus counselling booking.">
        <div className="card flex flex-col items-start justify-between gap-6 p-6 sm:flex-row sm:items-center sm:p-8">
          <div className="max-w-2xl">
            <h3 className="font-display text-2xl text-heading">Make an informed Intermediate decision for your child</h3>
            <p className="mt-2 text-sm leading-6 text-muted">
              Walk through our structured 10-step guide covering academic fit, board + JEE/NEET balance, hostel safety and realistic goals. Download the Telugu PDF or book a one-to-one counselling slot.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/parent-counselling" className="btn-primary">Open Counselling Guide</Link>
            <a href={admissionsHref('/visit')} className="btn-outline">Book Counselling Visit ↗</a>
          </div>
        </div>
      </Section>

      {/* 13. News & Media */}
      {blog.posts.length > 0 && (
        <Section eyebrow="News & Media" title="Latest Updates & Announcements" className="bg-surface">
          <div className="grid gap-4 md:grid-cols-3">
            {blog.posts.slice(0, 3).map((post) => (
              <article key={post.slug} className="card p-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-maroon dark:text-gold">{post.tag} · {formatDate(post.date)}</p>
                <h3 className="mt-2 font-display text-lg text-heading">{post.title}</h3>
                <p className="mt-1 text-sm text-muted">{post.summary}</p>
                <Link href={`/blog/${post.slug}`} className="mt-3 inline-block text-xs font-semibold text-maroon underline dark:text-gold">Read more →</Link>
              </article>
            ))}
          </div>
          <div className="mt-6">
            <Link href="/news" className="btn-outline">All News &amp; Media →</Link>
          </div>
        </Section>
      )}

      {/* 14. Explore Everything */}
      <Section eyebrow="Explore" title="Every Bhargava Resource in One Place">
        <ModuleButtons />
      </Section>

      {/* 15. Testimonials (Real names/roles only; never invent quotes) */}
      <Section eyebrow="Testimonials" title="What Parents Say" className="bg-surface">
        <ul className="grid gap-4 md:grid-cols-3">
          {testimonials.items.map((item) => (
            <li key={item.name} className="card p-6">
              <p className="font-display text-4xl leading-none text-gold" aria-hidden>“</p>
              {item.quote ? (
                <p className="text-[15px] leading-7 text-ink/85">{item.quote}</p>
              ) : (
                <p className="text-sm italic text-muted">Verified parent quote pending college approval.</p>
              )}
              <p className="mt-4 font-semibold text-heading">{item.name}</p>
              <p className="text-sm text-muted">Parent{item.role ? ` · ${item.role}` : ''}</p>
            </li>
          ))}
        </ul>
      </Section>

      {/* 16. FAQs */}
      <Section eyebrow="FAQs" title="Questions Parents Ask Most" badge={faqs.sample}>
        <div className="max-w-3xl">
          <Faq items={faqs.items} />
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/knowledge-base" className="btn-primary">Knowledge Base</Link>
          <Link href="/voice-assistant" className="btn-outline">Ask the AI Voice Assistant</Link>
        </div>
        <JsonLd data={faqJsonLd(faqs.items)} />
      </Section>

      <ClosingBanner t={t} photo={media.hero.student} />

      {/* Map & Visit */}
      <Section eyebrow="Visit the Campus" title="Come and see the classrooms, labs and hostel" className="bg-surface">
        <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <iframe title="Bhargava Junior College on Google Maps" src={mapsEmbedUrl} loading="lazy" referrerPolicy="no-referrer-when-downgrade" className="h-72 w-full rounded-2xl border border-line sm:h-96" />
          <div className="card flex flex-col justify-between gap-6 p-6">
            <div>
              <p className="font-semibold text-heading">Campus visits Monday to Saturday</p>
              <ul className="mt-3 space-y-1 text-sm text-muted">
                {college.hours.map((h) => (
                  <li key={h.days} className="flex justify-between gap-4">
                    <span>{h.days}</span>
                    <span className="font-mono">{h.time}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex flex-wrap gap-3">
              <a href={admissionsHref('/visit')} className="btn-primary">Book a Visit Slot ↗</a>
              <a href={`tel:${college.phones[0].tel}`} className="btn-outline font-mono">{college.phones[0].display}</a>
            </div>
          </div>
        </div>
      </Section>
    </>
  );
}
