# Domain & DNS Configuration Plan (`docs/DOMAINS.md`)

**Rule:** No DNS records or production domains are changed without written Director approval.

## Three Parts, Three Separate Addresses

| Part | Purpose | Proposed Custom Domain | Current / Fallback Vercel URL | Login / Cookies |
|---|---|---|---|---|
| **A. Public Website** | Saveetha-style redesign, zero logins, all verified BJC content | `www.bhargavajuniorcollege.com` | Preview branch `redesign-saveetha-style` (prod stays on `bhargava-junior-college.vercel.app` until approved) | **None.** Zero session cookies or personal data. |
| **B. Bhargava Portal** | Sole login & authentication domain for students, parents, teachers, office, leadership & alumni | `portal.bhargavajuniorcollege.com` (or `smartcampus.bhargavajuniorcollege.com`) | `https://bhargava-portal.vercel.app` | **Yes.** Host-only `HttpOnly; Secure; SameSite=Lax` cookies. |
| **C. Admissions Portal** | Enquiry, BSAT, Apply, Track, Campus Visit | `admissions.bhargavajuniorcollege.com` | Hosted inside Bhargava Portal (`/apply`, `/track`, `/visit`, `/scholarship`) | Applicant OTP only, host-only cookies. |

## DNS Records (Apply ONLY After Written Approval)

| Record Name | Type | Value | Target Project |
|---|---|---|---|
| `@` | `A` | `76.76.21.21` | Apex redirect → `www.bhargavajuniorcollege.com` |
| `www` | `CNAME` | `cname.vercel-dns.com` | Public Website (`Bhargava-junior-College`) |
| `portal` | `CNAME` | `cname.vercel-dns.com` | Bhargava Portal (`bhargava-smart-campus`) |
| `admissions` | `CNAME` | `cname.vercel-dns.com` | Bhargava Portal Admissions domain |

## Redirects on Cutover
- `https://bhargavajuniorcollege.com/*` → `308` → `https://www.bhargavajuniorcollege.com/$1`
- `www…/login`, `www…/app/*`, `www…/crm/*`, `www…/dashboard/*` → `308` → `https://portal.bhargavajuniorcollege.com/...`
- `www…/apply`, `www…/track`, `www…/visit`, `www…/scholarship`, `www…/bsat` → `308` → `https://admissions.bhargavajuniorcollege.com/...`

## Rollback Anchor
- Existing production snapshot tagged as **`v1-before-redesign`** in `doddasurendra/Bhargava-junior-College`.
