import Image from 'next/image';
import Link from 'next/link';
import { ClosingBanner, FacultyPreview } from '@/components/brochure';
import { Crest, Faq, initials, JsonLd, SampleBadge, Section } from '@/components/ui';
import { BROCHURE_PDF, brochureText, media } from '@/content/brochure';
import { college, mapsEmbedUrl } from '@/content/college';
import { programs } from '@/content/programs';
import { getContent } from '@/lib/cms';
import { formatDate, todayIST } from '@/lib/dates';
import { formatINR } from '@/lib/fees';
import { getLang } from '@/lib/i18n-server';
import { admissionsHref } from '@/lib/portalLinks';
import { faqJsonLd } from '@/lib/seo';

/** Saveetha-style institutional credentials wall — verified college facts only, zero invented ranks. */
const CREDENTIALS = [
  { tag: 'GOVT. OF TELANGANA', title: 'Recognised Junior College', sub: `Official College Code: ${college.collegeCode}`, action: 'Brochure Proof (PDF)', href: BROCHURE_PDF, external: true },
  { tag: 'EDUCATIONAL SOCIETY', title: college.society, sub: 'Dedicated to principled Intermediate education', action: 'About the Society', href: '/about', external: false },
  { tag: 'PERSONAL ATTENTION', title: `Batch Cap ≤ ${college.maxBatchSize} Students`, sub: `Individual mentor ratio of 1:${college.mentorRatio}`, action: 'Why Bhargava', href: '/why-bhargava', external: false },
  { tag: 'SENIOR FACULTY', title: `${college.facultyAvgExperience} Avg. Experience`, sub: '16 experienced professors across MPC & BiPC', action: 'Meet the Faculty', href: '/faculty', external: false },
  { tag: 'INTEGRATED TRACK', title: 'Board + JEE / NEET', sub: 'TS Intermediate combined with national entrance preparation', action: 'View Programmes', href: '/programs', external: false },
  { tag: 'TRANSPARENT ETHOS', title: 'Verified Results Only', sub: 'We never promise ranks or guaranteed seats', action: 'Results Wall', href: '/results', external: false },
];

const CAMPUS_GALLERY = [
  { title: 'Boys’ Residential Campus', place: 'Kuntloor', img: '/images/brochure/campuses/boys-residential-kuntloor.webp', href: '/hostel' },
  { title: 'Girls’ Residential Campus', place: 'Bairamalguda', img: '/images/brochure/campuses/girls-residential-bairamalguda.webp', href: '/hostel' },
  { title: 'Day Scholar Campus', place: 'LB Nagar', img: '/images/brochure/campuses/day-scholar-lb-nagar.webp', href: '/campus' },
  { title: 'Physics & Chemistry Labs', place: 'Modern Practical Labs', img: '/images/brochure/campus-life/physics-lab.webp', href: '/campus' },
  { title: 'Sports & Basketball Court', place: 'Outdoor Recreation', img: '/images/brochure/campus-life/basketball-court.webp', href: '/campus-life' },
  { title: 'Yoga & Balanced Living', place: 'Daily Wellness Routine', img: '/images/brochure/campus-life/environment-yoga-1.webp', href: '/campus-life' },
];

export default async function HomePage() {
  const { blog, bsat, faqs, fees, results, testimonials } = await getContent();
  const nextBsat = bsat.sessions.find((s) => s.date >= todayIST());
  const lang = getLang();
  const t = brochureText(lang);

  return (
    <>
      {/* 0. First Section: Why Bhargava Junior College — all 10 points (01–10) */}
      <section aria-labelledby="why-bhargava-top" className="border-b border-line bg-surface py-12 sm:py-16">
        <div className="container-x">
          <div className="max-w-3xl">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-maroon dark:text-gold">
              Why Bhargava Junior College
            </p>
            <h2 id="why-bhargava-top" className="mt-2 font-display text-3xl leading-[1.15] text-heading sm:text-5xl">
              {t.different.title}
            </h2>
            <p className="mt-3 text-[15px] leading-7 text-muted sm:text-base">
              {t.different.intro}
            </p>
          </div>
          <ol className="mt-8 grid grid-cols-2 gap-3.5 sm:gap-4 md:grid-cols-5">
            {t.different.items.map((item, i) => {
              const href = i === 8 ? '/why-bhargava#knowledge-base' : i === 9 ? '/why-bhargava#open-book' : '/why-bhargava';
              return (
                <li key={item.title}>
                  <Link
                    href={href}
                    className="group flex h-full flex-col justify-between rounded-2xl border border-line bg-bg p-4 transition hover:-translate-y-0.5 hover:border-gold hover:bg-surface hover:shadow-md sm:p-5"
                  >
                    <span className="font-display text-2xl leading-none text-gold sm:text-3xl">
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    <span className="mt-3 text-sm font-semibold leading-snug text-heading group-hover:text-maroon dark:group-hover:text-gold">
                      {item.title}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ol>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link href="/why-bhargava" className="btn-primary px-6 py-3">
              {t.different.seeAll} →
            </Link>
            <a href={admissionsHref('/apply')} className="btn-outline px-6 py-3">
              Admissions 2027 ↗
            </a>
          </div>
        </div>
      </section>

      {/* 1. Grand Full-Bleed Institutional Hero (Saveetha-style elegance) */}
      <section className="relative overflow-hidden bg-navy-950 text-white">
        <Image
          src={media.hero.building.src}
          alt="Bhargava Junior College campus"
          fill
          priority
          sizes="100vw"
          className="object-cover opacity-35"
        />
        <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-navy-950/95 via-navy/80 to-navy-950/50" />
        <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-navy-950/80 via-transparent to-navy-950/40" />
        <div aria-hidden className="pointer-events-none absolute -right-28 top-1/2 hidden h-[560px] w-[560px] -translate-y-1/2 opacity-[0.06] lg:block">
          <Crest size={560} className="h-full w-full" />
        </div>

        <div className="container-x relative flex min-h-[540px] flex-col justify-center py-20 pb-28 sm:py-24 sm:pb-32 lg:min-h-[600px]">
          <div className="max-w-3xl">
            <div className="mb-6 flex flex-wrap items-center gap-3 text-xs font-semibold uppercase tracking-[0.18em] text-gold-300">
              <span>{college.society}</span>
              <span aria-hidden className="text-white/40">|</span>
              <span>Hyderabad</span>
              <span aria-hidden className="text-white/40">|</span>
              <span>Govt. Code {college.collegeCode}</span>
            </div>

            <h1 className="font-display text-4xl leading-[1.12] tracking-tight text-white sm:text-6xl lg:text-7xl">
              Two Years. <span className="text-gold-300">One Dream.</span>
            </h1>

            <p className="mt-5 max-w-2xl text-lg font-light leading-relaxed text-white/85 sm:text-xl">
              {college.name} — Integrated Intermediate (MPC &amp; BiPC) with IIT-JEE (Main &amp; Advanced) and NEET-UG preparation, built on personal mentorship and academic discipline.
            </p>

            <div className="mt-9 flex flex-wrap items-center gap-4">
              <a href={admissionsHref('/apply')} className="btn-gold px-8 py-4 text-base font-bold shadow-lg">
                Admissions 2027 ↗
              </a>
              <a href={admissionsHref('/visit')} className="btn-outline-light px-8 py-4 text-base">
                Book a Campus Visit ↗
              </a>
            </div>

            <p className="mt-8 text-xs tracking-wide text-white/60">
              {t.photoNote}
            </p>
          </div>
        </div>
      </section>

      {/* Overlapping 4-card Saveetha-style institutional highlights ribbon */}
      <div className="relative z-10 -mt-12 bg-transparent pb-6">
        <div className="container-x grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: 'Govt. of Telangana', value: `Code ${college.collegeCode}`, sub: 'Recognised Junior College' },
            { label: 'Personal Attention', value: `≤ ${college.maxBatchSize}`, sub: 'Students per batch cap' },
            { label: 'Dedicated Mentorship', value: `1 : ${college.mentorRatio}`, sub: 'Mentor to student ratio' },
            { label: 'Senior Faculty', value: college.facultyAvgExperience, sub: 'Average teaching experience' },
          ].map((item) => (
            <div key={item.label} className="rounded-2xl border border-line border-t-4 border-t-gold bg-surface px-6 py-5 shadow-lg">
              <p className="text-[11px] font-bold uppercase tracking-[0.15em] text-maroon dark:text-gold">{item.label}</p>
              <p className="mt-1 font-display text-3xl text-heading">{item.value}</p>
              <p className="mt-0.5 text-xs text-muted">{item.sub}</p>
            </div>
          ))}
        </div>
      </div>

      {/* 2. Recognitions & Credentials Showcase (Saveetha signature wall) */}
      <Section
        eyebrow="Recognitions & Credentials"
        title="Institutional Standing & Academic Pillars"
        intro="Verified credentials and commitments that guide every classroom, laboratory and hostel at Bhargava Junior College."
        className="bg-surface"
      >
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {CREDENTIALS.map((c) => (
            <div key={c.title} className="card flex flex-col justify-between border-t-4 border-t-gold p-6 transition hover:-translate-y-0.5 hover:shadow-md">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-maroon dark:text-gold">{c.tag}</p>
                <h3 className="mt-2.5 font-display text-2xl text-heading">{c.title}</h3>
                <p className="mt-1.5 text-sm leading-6 text-muted">{c.sub}</p>
              </div>
              {c.external ? (
                <a href={c.href} target="_blank" rel="noopener noreferrer" className="mt-5 inline-flex text-xs font-semibold uppercase tracking-wider text-navy underline-offset-4 hover:underline dark:text-gold-300">
                  {c.action} ↗
                </a>
              ) : (
                <Link href={c.href} className="mt-5 inline-flex text-xs font-semibold uppercase tracking-wider text-navy underline-offset-4 hover:underline dark:text-gold-300">
                  {c.action} →
                </Link>
              )}
            </div>
          ))}
        </div>
      </Section>

      {/* 3. Institutional Numbers Band */}
      <section className="border-y border-white/10 bg-navy py-14 text-white">
        <div className="container-x grid grid-cols-2 gap-8 md:grid-cols-4">
          {results.aggregates.map((a) => (
            <div key={a.label} className="border-l-2 border-gold/60 pl-5">
              <p className="font-mono text-3xl font-semibold text-gold-300 sm:text-5xl">{a.value}</p>
              <p className="mt-2 text-sm text-white/80">{a.label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 4. Academic Programmes (Constituent tracks, Saveetha card aesthetic) */}
      <Section
        eyebrow="Academic Programmes"
        title="Focused Engineering & Medical Tracks"
        intro="Structured two-year integrated Intermediate programmes and intensive one-year long-term coaching with daily practice and weekly evaluation."
      >
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {programs.map((p) => {
            const img = p.goal === 'Medical' ? '/images/brochure/courses/medical-neet.webp' : '/images/brochure/courses/engineering-jee.webp';
            return (
              <article key={p.slug} className="card group flex flex-col overflow-hidden transition hover:-translate-y-1 hover:shadow-lg">
                <div className="relative h-44 w-full overflow-hidden bg-navy">
                  <Image src={img} alt={p.name} fill sizes="(min-width: 1024px) 25vw, 50vw" className="object-cover object-top transition duration-500 group-hover:scale-105" />
                  <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-navy-950/85 via-navy-950/20 to-transparent" />
                  <span className="absolute bottom-3 left-3 rounded-full bg-gold px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-navy-950">
                    {p.goal} · {p.duration}
                  </span>
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <h3 className="font-display text-2xl text-heading">{p.name}</h3>
                  <p className="mt-2 flex-1 text-sm leading-6 text-muted">{p.targets.join(' · ')}</p>
                  <p className="mt-4 text-sm text-muted">
                    Published tuition:{' '}
                    <span className="font-mono font-semibold text-heading">
                      {formatINR(p.track === 'two-year' ? fees.twoYear.tuition : fees.longTerm.tuition)}
                    </span>/yr
                  </p>
                  <div className="mt-5 flex gap-2">
                    <Link href={`/programs/${p.slug}`} className="btn-outline flex-1 justify-center px-3 py-2 text-xs">
                      Details
                    </Link>
                    <a href={admissionsHref(`/apply?program=${p.slug}`)} className="btn-primary flex-1 justify-center px-3 py-2 text-xs">
                      Apply ↗
                    </a>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </Section>

      {/* 5. Chairman's Message & Vision Band */}
      <section className="bg-surface py-16 sm:py-24">
        <div className="container-x grid gap-10 lg:grid-cols-[minmax(0,380px)_1fr] lg:items-center">
          <figure className="overflow-hidden rounded-3xl border border-line shadow-sm">
            <Image
              src={media.chairman.src}
              width={media.chairman.w}
              height={media.chairman.h}
              alt={t.leadership.name}
              sizes="(min-width: 1024px) 380px, 100vw"
              className="h-auto w-full object-cover"
            />
            <figcaption className="bg-navy px-6 py-4 text-white">
              <p className="font-display text-xl">{t.leadership.name}</p>
              <p className="text-xs uppercase tracking-[0.14em] text-gold-300">{t.leadership.role}</p>
            </figcaption>
          </figure>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-maroon dark:text-gold">Our Leadership &amp; Vision</p>
            <h2 className="mt-2 font-display text-3xl text-heading sm:text-4xl">{t.leadership.title}</h2>
            <blockquote className="mt-5 border-l-4 border-gold pl-5 font-display text-xl leading-8 text-heading/90">
              “{college.vision}”
            </blockquote>
            <p className="mt-5 text-[15px] leading-7 text-muted">{t.leadership.message[1]}</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/about" className="btn-primary px-6 py-3">Read Full Message &amp; Mission</Link>
              <Link href="/why-bhargava" className="btn-outline px-6 py-3">Why Bhargava</Link>
            </div>
          </div>
        </div>
      </section>

      {/* 6. Results & Hall of Fame Wall */}
      <section className="bg-navy py-16 text-white sm:py-24">
        <div className="container-x">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gold-300">Academic Excellence</p>
              <h2 className="mt-2 font-display text-3xl sm:text-5xl">
                Results &amp; Hall of Fame <SampleBadge show={results.sample} />
              </h2>
            </div>
            <Link href="/results" className="btn-outline-light px-6 py-2.5">All Results &amp; Proofs</Link>
          </div>
          <ul className="mt-10 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
            {results.items.map((r) => (
              <li key={r.name} className="rounded-2xl border border-white/15 bg-white/5 p-5 text-center backdrop-blur">
                <span className="mx-auto grid h-16 w-16 place-items-center rounded-full border-2 border-gold font-display text-xl text-gold-300">
                  {initials(r.name)}
                </span>
                <p className="mt-3 text-sm font-semibold">{r.name}</p>
                <p className="text-xs text-white/65">{r.exam}</p>
                <p className="mt-1 font-mono font-semibold text-gold-300">{r.score}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* 7. BSAT Scholarship Banner */}
      <section className="container-x py-14">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-maroon to-[#5a1520] p-8 text-white shadow-md sm:p-14">
          <div aria-hidden className="absolute -right-14 -top-14 h-64 w-64 rounded-full border-[32px] border-gold/20" />
          <div className="relative grid gap-6 lg:grid-cols-[1.5fr_1fr] lg:items-center">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gold-300">
                Bhargava Scholarship &amp; Admission Test <SampleBadge show={bsat.sample} />
              </p>
              <h2 className="mt-2 font-display text-3xl sm:text-4xl">Up to {bsat.cap}% tuition scholarship on merit</h2>
              <p className="mt-3 max-w-xl text-white/85">
                For Class 10 students joining Intermediate MPC or BiPC. Campus or online options. Results within {bsat.resultsWithin}.
                {nextBsat && ` Next session: ${formatDate(nextBsat.date, { weekday: 'long', day: 'numeric', month: 'long' })} (${nextBsat.mode}).`}
              </p>
            </div>
            <div className="flex flex-wrap gap-3 lg:justify-end">
              <a href={admissionsHref('/scholarship')} className="btn-gold px-7 py-3.5 font-bold">Register for BSAT ↗</a>
              <Link href="/fees" className="btn-outline-light px-7 py-3.5">Fee Structure</Link>
            </div>
          </div>
        </div>
      </section>

      {/* 8. Multi-Campus, Boys' & Girls' Hostels & Student Life */}
      <Section
        eyebrow={college.lifeMotto}
        title="Campuses, Hostels & Student Wellbeing"
        intro="Separate Boys’ and Girls’ residential campuses, modern laboratories, sports grounds, nutritious dining and calm yoga routines."
        className="bg-surface"
      >
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {CAMPUS_GALLERY.map((c) => (
            <Link key={c.title} href={c.href} className="group relative overflow-hidden rounded-2xl border border-line bg-navy">
              <div className="relative aspect-[16/10] w-full">
                <Image src={c.img} alt={c.title} fill sizes="(min-width: 1024px) 33vw, 50vw" className="object-cover transition duration-500 group-hover:scale-105" />
                <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-navy-950/90 via-navy-950/25 to-transparent" />
              </div>
              <div className="absolute inset-x-0 bottom-0 p-5 text-white">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-gold-300">{c.place}</p>
                <h3 className="mt-1 font-display text-2xl">{c.title}</h3>
              </div>
            </Link>
          ))}
        </div>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/campus" className="btn-outline px-6 py-2.5">Campus Tour &amp; Labs</Link>
          <Link href="/hostel" className="btn-outline px-6 py-2.5">Boys’ &amp; Girls’ Hostels</Link>
          <Link href="/campus-life" className="btn-outline px-6 py-2.5">Sports &amp; Wellbeing</Link>
        </div>
      </Section>

      {/* 9. Experienced Faculty */}
      <Section eyebrow={t.faculty.eyebrow} title={t.faculty.title}>
        <FacultyPreview t={t} />
      </Section>

      {/* 10. Parent Counselling */}
      <section className="bg-surface py-16">
        <div className="container-x">
          <div className="rounded-3xl border border-line bg-bg p-8 sm:p-12">
            <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
              <div className="max-w-2xl">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-maroon dark:text-gold">For Parents &amp; Guardians</p>
                <h2 className="mt-2 font-display text-3xl text-heading">10-Step Parent Counselling Guide</h2>
                <p className="mt-3 text-[15px] leading-7 text-muted">
                  Guidance in Telugu, English and Hindi to help your family evaluate academic fit, Board + JEE/NEET balance, hostel safety and realistic goals before admission.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Link href="/parent-counselling" className="btn-primary px-6 py-3">Open Counselling Guide</Link>
                <a href={admissionsHref('/visit')} className="btn-outline px-6 py-3">Book a Campus Visit ↗</a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 11. News & Parent Testimonials */}
      <Section eyebrow="Updates & Voices" title="News, Events & Parent Testimonials">
        {blog.posts.length > 0 && (
          <div className="mb-12 grid gap-5 md:grid-cols-3">
            {blog.posts.slice(0, 3).map((post) => (
              <article key={post.slug} className="card flex flex-col p-6">
                <p className="text-xs font-semibold uppercase tracking-wider text-maroon dark:text-gold">
                  {post.tag} · {formatDate(post.date)}
                </p>
                <h3 className="mt-2 font-display text-xl text-heading">{post.title}</h3>
                <p className="mt-2 flex-1 text-sm leading-6 text-muted">{post.summary}</p>
                <Link href={`/blog/${post.slug}`} className="mt-4 text-xs font-semibold uppercase tracking-wider text-navy underline-offset-4 hover:underline dark:text-gold-300">
                  Read More →
                </Link>
              </article>
            ))}
          </div>
        )}
        <ul className="grid gap-5 md:grid-cols-3">
          {testimonials.items.map((item) => (
            <li key={item.name} className="card p-6">
              <p className="font-display text-4xl leading-none text-gold" aria-hidden>“</p>
              {item.quote ? (
                <p className="text-[15px] leading-7 text-ink/85">{item.quote}</p>
              ) : (
                <p className="text-sm italic text-muted">Verified parent testimonial pending college approval.</p>
              )}
              <p className="mt-4 font-semibold text-heading">{item.name}</p>
              <p className="text-sm text-muted">Parent{item.role ? ` · ${item.role}` : ''}</p>
            </li>
          ))}
        </ul>
      </Section>

      {/* 12. FAQs & Visit Map */}
      <Section eyebrow="FAQs" title="Frequently Asked Questions" badge={faqs.sample} className="bg-surface">
        <div className="max-w-3xl">
          <Faq items={faqs.items} />
        </div>
        <JsonLd data={faqJsonLd(faqs.items)} />
      </Section>

      <ClosingBanner t={t} photo={media.hero.student} />

      <Section eyebrow="Visit Us" title="Central Administration Office & Campus Visits">
        <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <iframe
            title="Bhargava Junior College on Google Maps"
            src={mapsEmbedUrl}
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            className="h-72 w-full rounded-2xl border border-line sm:h-96"
          />
          <div className="card flex flex-col justify-between gap-6 p-7">
            <div>
              <p className="font-display text-2xl text-heading">Meet our counsellors in person</p>
              <p className="mt-2 text-sm text-muted">Campus visits open Monday to Saturday across our administrative and residential campuses.</p>
              <ul className="mt-5 space-y-2 text-sm text-muted">
                {college.hours.map((h) => (
                  <li key={h.days} className="flex justify-between gap-4 border-b border-line pb-1.5">
                    <span>{h.days}</span>
                    <span className="font-mono text-heading">{h.time}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex flex-wrap gap-3">
              <a href={admissionsHref('/visit')} className="btn-primary px-6 py-3">Book a Visit Slot ↗</a>
              <a href={`tel:${college.phones[0].tel}`} className="btn-outline px-6 py-3 font-mono">{college.phones[0].display}</a>
            </div>
          </div>
        </div>
      </Section>
    </>
  );
}
