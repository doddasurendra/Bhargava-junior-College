import type { Role } from './types';

/**
 * Pages a role does not use (Dec 2026 clean-up). They are taken out of that role's menu, home tiles and quick
 * links, and the staff layout refuses them on the server ("This page isn't available"), even when the URL is
 * typed in. Nothing is deleted: every other role keeps these pages exactly as before, and the permission matrix
 * removes the matching rights where a right existed.
 */
const BLOCKED: Partial<Record<Role, string[]>> = {
  // Academic Coordinator / Exam Cell: no campus life, sports, yoga & wellbeing, speaker sessions, fees, homework, practice
  academic_coordinator: ['/crm/sports', '/crm/activities', '/crm/sessions', '/crm/wellbeing', '/crm/accounts', '/crm/homework', '/crm/practice', '/crm/hostel', '/crm/transport', '/crm/alumni'],
  // Teaching Staff (Faculty / Class Teacher / Mentor): teaching only
  teaching_staff: [
    '/crm/summary', '/crm/dashboard', '/crm/reports',
    '/crm/leads', '/crm/inbox', '/crm/visits', '/crm/verification', '/crm/front-desk', '/crm/import', '/crm/parent-requests',
    '/crm/cms', '/crm/marketing', '/crm/assistant', '/crm/whatsapp',
    '/crm/accounts',
    '/crm/staff', '/crm/staff-directory', '/crm/staff-attendance', '/crm/permissions', '/crm/security',
    '/crm/hostel', '/crm/transport', '/crm/library', '/crm/alumni',
    '/crm/sports', '/crm/activities', '/crm/sessions', '/crm/wellbeing',
  ],
};

const under = (path: string, root: string) => path === root || path.startsWith(root + '/');

/** True when this page is switched off for the person's active role. */
export function isBlockedFor(role: Role | undefined, path: string | null | undefined): boolean {
  if (!role || !path) return false;
  const p = path.split(/[?#]/)[0].replace(/\/+$/, '') || '/';
  return (BLOCKED[role] ?? []).some((r) => under(p, r));
}

/** A link for this role, or null when it points at a page the role doesn't use (so cards and tiles drop it). */
export function allowedHref<T extends string | null | undefined>(role: Role | undefined, href: T): T | undefined {
  return href && isBlockedFor(role, href) ? undefined : href;
}

export const blockedRoutes = (role: Role) => [...(BLOCKED[role] ?? [])];
