# Frontend redesign, December 2026

The look and layout changed. No backend, database, route, permission or sign-in change. The pre-redesign version is tagged `pre-redesign-2026-12-12`.

## Pages with new layout work

- **Staff portal shell (all 19 roles)** (`app/crm/(app)/layout.tsx`, `components/crm/CrmSidebar.tsx`):
  - Sidebar grouped into Overview, Admissions, Students & academics, Campus life, Fees & reports, Communication & knowledge, My work and Administration. Groups have icons and fold open or closed; on phones the sidebar is a ☰ drawer.
  - Top bar: breadcrumb, search, a bell that opens the chat inbox (Notices for roles without the inbox), and a profile link.
  - Kept unchanged: the operating-principle line, role switcher, language, dark mode and the "view as" banner.
- **Menu items:** every item, condition and link is the same as before (`lib/crm/navItems.ts`). `lib/crm/navItems.test.ts` compares every role's menu with a saved copy of the old one.
- **Quick access:** tiles on each staff member's home page, taken only from that person's own menu (`lib/crm/quickAccess.ts`).
- **`/login`:** the six login sections have icons and a jump bar. All role cards, text and links are kept.
- **Staff sign-in:** Show/Hide password button. Field names and autocomplete are unchanged.
- **Family app:** clearer header (name, role line, Sign out button) and a highlighted active tab.

## Shared-style changes only (every other page)

- Headings use Montserrat.
- Cards, buttons and inputs have smaller corner radii and softer shadows.
- Table rows highlight on hover.
- The main menu marks the current page with an underline.
- Brand colours (navy, maroon, gold) are unchanged.

## Public main menu (added after first release)

- **Desktop:** two dropdowns, plus four direct links.
  - Admissions: Programs, Fees, Scholarship, Campus visit, Track admission.
  - Student life: Hostel, Parents, Resources.
  - Direct links: Results, About, Contact.
- **Summary removed** from the public menu (desktop and phone) at the college's request. The Summary dashboard is unchanged; staff open it from the staff portal sidebar.
- **How the dropdowns work:** they open on hover, click or keyboard and close with Escape. Their links stay in the page when closed, for search engines.
- **Unchanged:** the phone menu still lists every page, and the Platform bar is unchanged.

## Would need a backend change (not built)

- A real notifications feed: unread notices and alerts per person. The bell links to existing pages for now.
- Live KPI cards with new figures: the dashboards keep the numbers they already compute.

## Checks

- Type check passes.
- 398 unit tests pass.
- All 30 public pages were crawled before and after: no heading, button or form field is missing.
- Checked in Chrome on a local build: teacher (desktop and 390 px, light and dark) and the local demo parent.
