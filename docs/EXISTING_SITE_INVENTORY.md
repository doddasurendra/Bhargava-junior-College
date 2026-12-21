# Existing Site Inventory (`docs/EXISTING_SITE_INVENTORY.md`)

Audited from `doddasurendra/Bhargava-junior-College` (`edd0f6c`, tagged `v1-before-redesign`) and `doddasurendra/bhargava-smart-campus` (`c75b8be`).

| Page / Feature | Status Before Redesign | Action in Split Architecture |
|---|---|---|
| Home `/` | Built (old layout) | Redesigned Saveetha-style in `redesign-saveetha-style` branch |
| About, Programmes, Results, Faculty, Campus, Hostel, Fees, Contact | Built | Reused verified BJC content & 63 brochure images |
| Why Bhargava (10 points, 09 KB & 10 Open Book) | Partial (9 items on `/why-bhargava`) | Updated to all 10 points |
| Public Syllabus `/syllabus` | Missing | **Added** (official TS BIE / NTA / NMC / TG EAPCET / NCERT links) |
| Compare Programmes `/compare` | Missing | **Added** (factual side-by-side table from verified CMS) |
| Campus Life `/campus-life` | Missing (public) | **Added** (Sports, Motivational Speakers, Yoga, Stress Relief, Tele-MANAS 14416) |
| News & Media `/news` | Partial (`/blog` only) | **Added** `/news` |
| Alumni `/alumni` | Missing (public) | **Added** `/alumni` linking to Bhargava Portal |
| Privacy, DPDP & Refund `/privacy` | Missing | **Added** `/privacy` |
| Parent Counselling PDFs (TE/EN/HI) | Partial (TE PDF built) | Interactive TE/EN/HI guide live; EN/HI PDFs pending Director content check |
| Login Hub `/login` | Built inside public repo | **Removed from public website** → redirected to Bhargava Portal |
| Hidden Admin Route `/admin-access` | Missing | **Added** inside Bhargava Portal (`noindex`, Dev/Super Admin removed from public `/login`) |
| Admissions (`/apply`, `/track`, `/visit`, `/scholarship`) | Built inside website | Moved inside **Bhargava Portal**; website CTAs redirect cleanly with zero loops |
| Teaching Staff combined menu & DPPs | Built in `edd0f6c` / `bhargava-smart-campus` | Carried into Bhargava Portal |
| Parent menu cleaned (no KB, no teacher msg) | Built in `bhargava-smart-campus` | Enforced in Bhargava Portal |
| Student fees removal | Built (`feeGuard.ts` + redirect) | Enforced in Bhargava Portal |
| Academic Coordinator menu cleaned | Built (`lib/crm/roleRoutes.ts`) | Enforced in Bhargava Portal |
| Production dev-login & test-OTP hard block | Partial (`APP_ENV`) | Hardened to check `APP_ENV === 'production' \|\| VERCEL_ENV === 'production'` |
| Online Exams Engine (autosave/resume/idempotent) | Partial (closed-book runner built) | Next phase: migrate to normalized Postgres tables |
| Multiple Doubts (photo/voice/AI draft/SLA) | Partial (text-only built) | Next phase |
| Voice Admin (`/crm/voice`) | Missing | Next phase |
| 7 PM `pg_cron` report | Partial (Vercel cron built) | Move to Supabase `pg_cron` when new Supabase project is linked |
