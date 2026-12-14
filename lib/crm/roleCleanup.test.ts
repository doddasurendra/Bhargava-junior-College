import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
const { crmNavItems } = await import('./navItems');
import { DEFAULT_RULES, permissionsFor } from './permissions';
import { isBlockedFor } from './roleRoutes';
import { normalizeRoles, ROLES, type Role, type Staff } from './types';
import { parentBlocked } from '../app/parentAccess';

const staff = (role: Role): Staff => ({ id: `s-${role}`, fullName: role, email: null, phone: null, roles: [role], active: true, perms: permissionsFor([role]) });
const nav = (role: Role, duties = { mentees: 0, classTeacherOf: 0 }) => crmNavItems(staff(role), { inbox: { waiting: 0, unreadMine: 0 }, kbViewer: { kind: 'staff', user: staff(role) } as never, duties });
const hrefs = (role: Role, duties?: { mentees: number; classTeacherOf: number }) => nav(role, duties).map((n) => n.href.split('?')[0]);

describe('Teaching Staff: one role for faculty, class teacher and mentor', () => {
  it('old faculty / class_teacher keys are read as teaching_staff, other roles kept', () => {
    expect(normalizeRoles(['faculty', 'class_teacher', 'hostel_warden'])).toEqual(['teaching_staff', 'hostel_warden']);
    expect(normalizeRoles(['faculty'])).toEqual(['teaching_staff']);
    expect(ROLES).not.toContain('faculty' as Role);
    expect(ROLES).not.toContain('class_teacher' as Role);
  });

  it('one grouped menu: Teaching · My Students · Me', () => {
    const groups = [...new Set(nav('teaching_staff').map((n) => n.group))];
    expect(groups).toEqual(['teaching', 'mystudents', 'self']);
    const h = hrefs('teaching_staff');
    for (const x of ['/crm/academics/my-classes', '/crm/academics/my-classes/timetable', '/crm/academics/my-classes/attendance', '/crm/academics/my-classes/marks', '/crm/students', '/crm/syllabus', '/crm/academics/my-classes/doubts', '/crm/notices', '/crm/leave', '/crm/me']) expect(h).toContain(x);
    expect(new Set(h).size).toBe(h.length); // no duplicates
    expect(nav('teaching_staff').filter((n) => /open.?book/i.test(n.label))).toHaveLength(1);
  });

  it('My Mentees and Class Teacher appear only for teachers who have them', () => {
    expect(hrefs('teaching_staff')).not.toContain('/crm/mentor');
    expect(hrefs('teaching_staff')).not.toContain('/crm/class-teacher');
    expect(hrefs('teaching_staff', { mentees: 3, classTeacherOf: 0 })).toContain('/crm/mentor');
    expect(hrefs('teaching_staff', { mentees: 0, classTeacherOf: 1 })).toContain('/crm/class-teacher');
  });

  it('admin, admissions, fees and campus pages are gone and refused', () => {
    const gone = ['/crm/leads', '/crm/inbox', '/crm/cms', '/crm/marketing', '/crm/assistant', '/crm/whatsapp', '/crm/accounts', '/crm/import', '/crm/staff', '/crm/permissions', '/crm/security', '/crm/hostel', '/crm/transport', '/crm/library', '/crm/alumni', '/crm/summary', '/crm/dashboard', '/crm/open-book'];
    const h = hrefs('teaching_staff');
    for (const x of gone) expect(h).not.toContain(x);
    for (const x of gone.filter((g) => g !== '/crm/open-book')) expect(isBlockedFor('teaching_staff', x)).toBe(true);
    expect(isBlockedFor('teaching_staff', '/crm/leads/123')).toBe(true);
    expect(isBlockedFor('teaching_staff', '/crm/academics/my-classes')).toBe(false);
    expect(isBlockedFor('teaching_staff', '/crm/staff-directory')).toBe(true);
  });
});

describe('Academic Coordinator / Exam Cell trimmed', () => {
  const ac = 'academic_coordinator' as Role;
  it('campus life, sports, yoga & wellbeing, speaker sessions, fees, homework and practice are gone and refused', () => {
    const h = hrefs(ac);
    for (const x of ['/crm/sports', '/crm/activities', '/crm/sessions', '/crm/homework', '/crm/practice', '/crm/accounts']) {
      expect(h).not.toContain(x);
      expect(isBlockedFor(ac, x)).toBe(true);
    }
    expect(nav(ac).some((n) => n.group === 'campus' || n.group === 'office')).toBe(false);
    const p = permissionsFor([ac]);
    for (const x of ['sports.view', 'sessions.manage', 'sessions.view', 'homework.assign', 'practice.view', 'events.manage']) expect(p).not.toContain(x);
  });
  it('keeps batches & timetable, syllabus, exams, results, overview, Student 360, attendance reports, notices, events, Open Book', () => {
    const h = hrefs(ac);
    for (const x of ['/crm/academics', '/crm/syllabus', '/crm/academics/overview', '/crm/students', '/crm/exports', '/crm/notices', '/crm/events', '/crm/openbook', '/crm/exams']) expect(h).toContain(x);
    const p = permissionsFor([ac]);
    for (const x of ['academics.manage', 'academics.view', 'tests.manage', 'results.publish', 'syllabus.mark', 'ob.manage', 'attendance.mark']) expect(p).toContain(x);
  });
  it('other roles keep sessions and practice exactly as before', () => {
    for (const r of ['super_admin', 'principal', 'management'] as Role[]) {
      expect(hrefs(r)).toContain('/crm/sessions');
      expect(hrefs(r)).toContain('/crm/practice');
    }
    expect(DEFAULT_RULES['sports.view']).toContain('principal');
  });
});

describe('Parent & guardian login', () => {
  it('knowledge base and teacher messaging pages are refused', () => {
    for (const x of ['/app/knowledge', '/app/knowledge/a/1', '/app/messages']) expect(parentBlocked(x)).toBe(true);
    for (const x of ['/app', '/app/fees', '/app/ptm', '/app/attendance', '/app/results', '/app/leave']) expect(parentBlocked(x)).toBe(false);
  });
});

describe('a permission matrix saved before the clean-up', () => {
  it('moves faculty / class_teacher grants to Teaching Staff and applies the coordinator trim once', async () => {
    const { loadRbac } = await import('./rbac');
    const grants = Object.fromEntries(Object.entries(DEFAULT_RULES).map(([p, r]) => [p, [...(r as string[])]]));
    grants['attendance.mark'] = ['super_admin', 'principal', 'academic_coordinator', 'faculty', 'class_teacher'];
    grants['sports.view'] = ['principal', 'academic_coordinator', 'class_teacher'];
    grants['homework.assign'] = ['super_admin', 'academic_coordinator', 'faculty'];
    const store = { get: async () => ({ id: 'rbac', data: { grants, customRoles: [], updatedBy: 'x' }, updatedAt: '2026-12-01' }) } as never;
    const { matrix } = await loadRbac(store);
    expect(matrix['attendance.mark']).toContain('teaching_staff');
    expect(matrix['attendance.mark']).toContain('academic_coordinator');
    expect(matrix['sports.view']).toEqual(['principal']);
    expect(matrix['homework.assign']).toEqual(['super_admin', 'teaching_staff']);
    // saved after the clean-up (version 2): the Super Admin's choice stands
    const store2 = { get: async () => ({ id: 'rbac', data: { grants, customRoles: [], updatedBy: 'x', version: 2 }, updatedAt: '2026-12-15' }) } as never;
    expect((await loadRbac(store2)).matrix['sports.view']).toContain('academic_coordinator');
  });
});
