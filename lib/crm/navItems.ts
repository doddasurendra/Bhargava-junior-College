import type { Staff } from './types';
import { can, isDeveloper } from './permissions';
import { homeFor } from './home';
import { canUseAssistant } from '../staffAssistant/service';
import { exportsFor } from '../school/exports';
import { BLOCK_KEYS, canEditBlock } from '../cms/blocks';
import { centresFor, hubNav } from '../kb/nav';
import type { Viewer } from '../kb/access';

/**
 * The staff portal menu. Every item, its condition and its destination are exactly what the CRM layout always
 * showed (lib/crm/navItems.test.ts checks all 19 roles against the saved list); only `group` is new, so the
 * sidebar can fold related items together.
 */
export type NavGroup = 'home' | 'admissions' | 'academics' | 'campus' | 'office' | 'comms' | 'me' | 'admin';
export type NavItem = { href: string; label: string; group: NavGroup; sub?: boolean; badge?: number };

export const NAV_GROUPS: { key: NavGroup; label: string; icon: string }[] = [
  { key: 'home', label: 'Overview', icon: 'home' },
  { key: 'admissions', label: 'Admissions', icon: 'users' },
  { key: 'academics', label: 'Students & academics', icon: 'book' },
  { key: 'campus', label: 'Campus life', icon: 'campus' },
  { key: 'office', label: 'Fees & reports', icon: 'money' },
  { key: 'comms', label: 'Communication & knowledge', icon: 'chat' },
  { key: 'me', label: 'My work', icon: 'user' },
  { key: 'admin', label: 'Administration', icon: 'shield' },
];

export function crmNavItems(user: Staff, o: { inbox: { waiting: number; unreadMine: number }; kbViewer: Viewer }): NavItem[] {
  const admissions = can(user, 'lead.call') || can(user, 'lead.viewAll') || can(user, 'visit.view');
  const home = homeFor(user.roles[0]);
  const waiting = o.inbox.waiting + o.inbox.unreadMine;
  const i = (group: NavGroup, href: string, label: string, extra: Partial<NavItem> = {}): NavItem => ({ group, href, label, ...extra });
  return [
    ...(isDeveloper(user) ? [i('home', '/crm/developer', 'Developer console')] : []),
    ...(can(user, 'dashboard.view') || can(user, 'academics.view') || can(user, 'students.view') || can(user, 'fees.dues') ? [i('home', '/crm/summary', 'Summary')] : []),
    ...(can(user, 'dashboard.view') ? [i('home', '/crm/dashboard', 'Dashboard')] : []),
    ...(admissions && home === '/crm' ? [i('home', '/crm', 'My tasks')] : []),
    ...(can(user, 'inbox.reply') ? [i('admissions', '/crm/inbox', `Chat inbox${waiting > 0 ? ` (${waiting})` : ''}`, waiting > 0 ? { badge: waiting } : {})] : []),
    ...(admissions ? [i('admissions', '/crm/leads', can(user, 'lead.viewAll') ? 'All leads' : 'My leads')] : []),
    ...(can(user, 'visit.view') ? [i('admissions', '/crm/visits', 'Campus visits')] : []),
    ...(can(user, 'counselling.record') ? [i('admissions', '/parent-counselling?mode=counsellor', 'Parent counselling')] : []),
    ...(can(user, 'visitor.log') ? [i('admissions', '/crm/front-desk', 'Front desk')] : []),
    ...(can(user, 'verify.view') ? [i('admissions', '/crm/verification', 'Verification')] : []),
    ...(can(user, 'fees.dues') || can(user, 'fees.export') || can(user, 'concession.approve.slab') || can(user, 'refund.approve') ? [i('office', '/crm/accounts', 'Accounts')] : []),
    ...(can(user, 'lead.import') ? [i('admissions', '/crm/import', 'Import leads')] : []),
    ...(can(user, 'academics.view') || can(user, 'attendance.mark') || can(user, 'tests.manage') || can(user, 'marketing.spend') || can(user, 'lead.viewAll') || can(user, 'sports.view') || can(user, 'sessions.manage') ? [i('home', '/crm/analytics', '📊 Analytics')] : []),
    ...(can(user, 'academics.view') ? [i('academics', '/crm/academics/overview', 'Academic overview')] : []),
    ...(can(user, 'academics.manage') ? [i('academics', '/crm/academics', 'Batches & timetable')] : []),
    ...(can(user, 'attendance.mark') && !can(user, 'academics.manage') ? [i('academics', '/crm/academics/my-classes', 'My classes')] : []),
    ...(can(user, 'mentor.notes') ? [i('academics', '/crm/mentor', 'Mentoring')] : []),
    ...(can(user, 'students.view') ? [i('academics', '/crm/students', ['faculty', 'class_teacher', 'academic_coordinator'].includes(user.roles[0]) ? 'Student 360' : 'Students')] : []),
    ...(can(user, 'alumni.manage') ? [i('campus', '/crm/alumni', 'Alumni')] : []),
    ...(can(user, 'hostel.view') ? [i('campus', '/crm/hostel', 'Hostel')] : []),
    ...(can(user, 'transport.view') ? [i('campus', '/crm/transport', 'Transport')] : []),
    ...(can(user, 'homework.assign') ? [i('academics', '/crm/homework', 'Homework')] : []),
    ...(can(user, 'homework.assign') || can(user, 'academics.view') ? [i('academics', '/crm/practice', 'Practice')] : []),
    ...(can(user, 'homework.assign') || can(user, 'academics.view') ? [i('academics', '/crm/syllabus', 'Syllabus')] : []),
    ...(can(user, 'library.manage') ? [i('academics', '/crm/library', 'Library')] : []),
    ...(can(user, 'sports.manage') || can(user, 'sports.view') ? [i('campus', '/crm/sports', 'Sports'), i('campus', '/crm/activities', 'Yoga & wellness')] : []),
    ...(can(user, 'sessions.manage') || can(user, 'academics.view') ? [i('campus', '/crm/sessions', 'Speaker sessions')] : []),
    ...(can(user, 'wellbeing.counsel') || can(user, 'wellbeing.trends') ? [i('campus', '/crm/wellbeing', can(user, 'wellbeing.counsel') ? 'Counsellor dashboard' : 'Wellbeing trends')] : []),
    ...(can(user, 'ob.teach') ? [i('academics', '/crm/openbook', '📘 Open Book')] : []),
    ...(can(user, 'ob.teach') ? [i('academics', '/crm/exams', 'Closed-book exams')] : []),
    ...(can(user, 'openbook.manage') ? [i('academics', '/crm/open-book', 'Open-book')] : []),
    i('comms', '/crm/notices', 'Notices'),
    i('comms', '/crm/events', 'Events calendar'),
    ...(exportsFor(user).length ? [i('office', '/crm/exports', 'Reports & exports')] : []),
    ...(can(user, 'leave.request') || can(user, 'leave.approve') ? [i('me', '/crm/leave', 'Leave')] : []),
    ...(isDeveloper(user) ? [] : [i('me', '/crm/me', 'My profile'), i('me', '/crm/my-attendance', 'My attendance')]),
    ...(can(user, 'staff.records') ? [i('admin', '/crm/staff-directory', 'Staff records')] : []),
    ...(can(user, 'staff.attendance') ? [i('admin', '/crm/staff-attendance', 'Staff attendance')] : []),
    ...(can(user, 'kb.view')
      ? [
          i('comms', '/crm/knowledge', '📚 Knowledge Hub'),
          ...hubNav(user, o.kbViewer, 'en').filter((x) => /\/(repository|documents|approvals|analytics|supabase)$/.test(x.href)).map((x) => i('comms', x.href, x.label, { sub: true })),
          ...centresFor(o.kbViewer).filter((c) => c.kind === 'content').map((c) => i('comms', `/crm/knowledge/centres/${c.id}`, `${c.icon} ${c.name.en.replace(/ (Knowledge )?Centre$/, '')}`, { sub: true })),
        ]
      : []),
    ...(canUseAssistant(user) ? [i('home', '/crm/college-assistant', 'College assistant')] : []),
    ...(can(user, 'whatsapp.setup') ? [i('comms', '/crm/assistant', 'Website chat analytics')] : []),
    ...(can(user, 'whatsapp.setup') ? [i('comms', '/crm/whatsapp', 'WhatsApp setup')] : []),
    ...(BLOCK_KEYS.some((k) => canEditBlock(user.roles, k)) ? [i('comms', '/crm/cms', 'Website content')] : []),
    ...(can(user, 'marketing.spend') ? [i('office', '/crm/marketing', 'Marketing spend')] : []),
    ...(can(user, 'guardians.manage') ? [i('admissions', '/crm/parent-requests', 'Parent access requests')] : []),
    ...(can(user, 'staff.manage') ? [i('admin', '/crm/staff', 'Staff accounts')] : []),
    ...(can(user, 'rbac.manage') ? [i('admin', '/crm/permissions', 'Permissions')] : []),
    ...(can(user, 'security.view') ? [i('admin', '/crm/security', 'Security')] : []),
  ];
}
