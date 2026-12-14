import type { NavItem } from './navItems';

/**
 * Quick access tiles on a staff member's home page: the most used pages, picked only from that person's own
 * menu (so no role sees anything it could not open before), each with one line saying what it is for.
 */
const PRIORITY: [href: string, help: string][] = [
  ['/crm/academics/my-classes', 'Take attendance and enter marks'],
  ['/crm/academics/my-classes/attendance', 'Take attendance for your sections'],
  ['/crm/academics/my-classes/marks', 'Enter marks and see results'],
  ['/crm/academics/my-classes/doubts', 'Answer your subjects’ doubts'],
  ['/crm/class-teacher', 'Your section: shortage list and leave approvals'],
  ['/crm/leads', 'Call, follow up and move enquiries forward'],
  ['/crm/visits', 'Today’s campus visits'],
  ['/crm/front-desk', 'Walk-ins, visitors and gate passes'],
  ['/crm/verification', 'Documents and fee payment before a seat is confirmed'],
  ['/crm/accounts', 'Payments, receipts, dues and refunds'],
  ['/crm/students', 'Find a student and open the full record'],
  ['/crm/academics', 'Batches, sections and timetable'],
  ['/crm/homework', 'Set homework and review submissions'],
  ['/crm/mentor', 'Mentor notes and parent calls'],
  ['/crm/hostel', 'Rooms, night attendance and out-passes'],
  ['/crm/transport', 'Buses, routes and bus attendance'],
  ['/crm/sports', 'Fixtures, results and attendance'],
  ['/crm/wellbeing', 'Student check-ins and bookings'],
  ['/crm/cms', 'Edit the public website'],
  ['/crm/summary', 'The college today on one page'],
  ['/crm/dashboard', 'Admissions, collections and the 7 PM report'],
  ['/crm/analytics', 'Attendance, marks and admissions charts'],
  ['/crm/notices', 'College notices for staff'],
  ['/crm/exports', 'Download reports'],
  ['/crm/staff', 'Staff logins and approvals'],
  ['/crm/security', 'Login audit, unlock accounts, backups'],
  ['/crm/leave', 'Apply for or approve leave'],
];

export function quickAccess(items: NavItem[], currentPath: string, max = 8): { href: string; label: string; help: string }[] {
  const out: { href: string; label: string; help: string }[] = [];
  for (const [href, help] of PRIORITY) {
    const n = items.find((x) => !x.sub && x.href.split('?')[0] === href);
    if (n && href !== currentPath) out.push({ href: n.href, label: n.label, help });
    if (out.length >= max) break;
  }
  return out;
}
