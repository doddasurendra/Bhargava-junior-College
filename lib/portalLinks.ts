/**
 * Separate domain links for Bhargava Portal (login, authentication, dashboards & admissions portal).
 * The public website NEVER handles sessions, login cookies or personal student data.
 */
export const PORTAL_URL = (process.env.NEXT_PUBLIC_PORTAL_URL || 'https://bhargava-portal.vercel.app').replace(/\/$/, '');
export const ADMISSIONS_URL = (process.env.NEXT_PUBLIC_ADMISSIONS_URL || PORTAL_URL).replace(/\/$/, '');

export const portalHref = (path = '/login') => `${PORTAL_URL}${path.startsWith('/') ? path : `/${path}`}`;
export const admissionsHref = (path = '/apply') => `${ADMISSIONS_URL}${path.startsWith('/') ? path : `/${path}`}`;
