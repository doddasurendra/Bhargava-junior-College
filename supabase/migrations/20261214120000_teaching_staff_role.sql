-- Faculty, Class Teacher and Mentor become one role: Teaching Staff (Dec 2026).
-- Every user who held faculty or class_teacher gets teaching_staff; their other roles (e.g. hostel_warden)
-- are untouched. Subjects, sections, class-teacher sections and mentees are keyed by the person, not the role,
-- so they carry over unchanged. The old role rows stay in public.roles for history; the app reads any
-- leftover faculty / class_teacher as teaching_staff (lib/crm/types.ts normalizeRoles).
-- Before this ran on 14 Dec 2026 the live database had exactly two such rows:
--   QA Faculty / Teacher       -> faculty
--   QA Class Teacher / Mentor  -> class_teacher
-- Undo: re-insert those two rows and delete their teaching_staff rows.

insert into public.roles (key, label, is_staff)
values ('teaching_staff', 'Teaching Staff (Faculty / Class Teacher / Mentor)', true)
on conflict (key) do nothing;

insert into public.user_roles (user_id, role)
select distinct user_id, 'teaching_staff' from public.user_roles where role in ('faculty', 'class_teacher')
on conflict do nothing;

delete from public.user_roles where role in ('faculty', 'class_teacher');
