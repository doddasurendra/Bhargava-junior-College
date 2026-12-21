import { admissionsHref, portalHref } from '@/lib/portalLinks';

/**
 * The platform at a glance: public website links stay local, while Login and Admissions
 * point directly to the separate Bhargava Portal domain.
 */
export const PLATFORM_LINKS: { href: string; label: string; short: string; external?: boolean }[] = [
  { href: '/', label: 'Website', short: 'Home' },
  { href: portalHref('/login'), label: 'Bhargava Portal Login', short: 'Login', external: true },
  { href: admissionsHref('/apply'), label: 'Admissions Portal', short: 'Apply', external: true },
  { href: admissionsHref('/track'), label: 'Track Admission', short: 'Track', external: true },
  { href: '/syllabus', label: 'Syllabus', short: 'Syllabus' },
  { href: '/compare', label: 'Compare', short: 'Compare' },
  { href: '/open-book', label: 'Open Book', short: 'Open Book' },
  { href: '/knowledge-base', label: 'Knowledge Base', short: 'KB' },
  { href: '/parent-counselling', label: 'Parent Counselling', short: 'Counselling' },
  { href: '/why-bhargava', label: 'Why Bhargava', short: 'Why us' },
];

export type ModuleButton = { href: string; title: string; body: string; icon: string; group: 'Admissions' | 'Academics' | 'Campus' | 'Tools'; external?: boolean };

export const MODULE_BUTTONS: ModuleButton[] = [
  { href: '/programs', title: 'Programs', body: 'IIT-JEE and NEET, two-year integrated and one-year long term.', icon: '🎯', group: 'Academics' },
  { href: '/course-finder', title: 'Course finder', body: 'Class and goal in, the right program out, in 30 seconds.', icon: '🧭', group: 'Tools' },
  { href: '/compare', title: 'Compare programs', body: 'Side-by-side comparison of duration, exams, batch cap and fees.', icon: '⚖️', group: 'Tools' },
  { href: '/syllabus', title: 'Official syllabus', body: 'Direct links to TS BIE, NTA JEE, NMC NEET and EAPCET syllabi.', icon: '📋', group: 'Academics' },
  { href: '/fees', title: 'Fees & calculator', body: 'Every fee published, with your scholarship and instalments.', icon: '💳', group: 'Admissions' },
  { href: admissionsHref('/scholarship'), title: 'BSAT scholarship', body: 'Register, get a hall ticket, see the slab table.', icon: '🏅', group: 'Admissions', external: true },
  { href: '/parent-counselling', title: 'Parent Counselling', body: '10-step parent counselling guide, in Telugu, English and Hindi.', icon: '🤝', group: 'Admissions' },
  { href: admissionsHref('/visit'), title: 'Book a campus visit', body: 'Pick a slot, Monday to Saturday.', icon: '📅', group: 'Admissions', external: true },
  { href: admissionsHref('/track'), title: 'Track my admission', body: 'Every step, its owner and the date, by mobile number.', icon: '📍', group: 'Admissions', external: true },
  { href: '/admission-system', title: 'Admission system', body: 'Tracked stages from enquiry to College ID.', icon: '🗂️', group: 'Admissions' },
  { href: '/results', title: 'Results & Hall of Fame', body: 'Verified achievements and toppers with proof links.', icon: '🏆', group: 'Academics' },
  { href: '/mock-test', title: 'Free mock test', body: 'Timed, auto-marked, with your score at the end.', icon: '📝', group: 'Tools' },
  { href: '/predictor', title: 'Rank predictor', body: 'Estimate only: JEE percentile or NEET score to a rank band.', icon: '📈', group: 'Tools' },
  { href: '/knowledge-base', title: 'Knowledge base', body: '22 verified centres covering admissions, fees, hostel and more.', icon: '📖', group: 'Tools' },
  { href: '/open-book', title: 'Open Book library', body: 'Official NCERT & Telugu Akademi books and digital practice.', icon: '📚', group: 'Tools' },
  { href: '/campus-life', title: 'Sports & Wellbeing', body: 'Sports, motivational speakers, yoga and stress-relief support.', icon: '🌿', group: 'Campus' },
  { href: '/hostel', title: 'Hostel', body: 'Boys’ and girls’ hostels, mess menu, schedule and parent alerts.', icon: '🏠', group: 'Campus' },
  { href: '/campus', title: 'Campus & gallery', body: 'Classrooms, labs, library and original campus photos.', icon: '🏫', group: 'Campus' },
  { href: '/faculty', title: 'Faculty', body: 'Experienced professors across MPC and BiPC.', icon: '👩‍🏫', group: 'Academics' },
  { href: portalHref('/login'), title: 'Bhargava Portal Login', body: 'Separate login portal for students, parents, teachers & staff.', icon: '🔐', group: 'Campus', external: true },
];
