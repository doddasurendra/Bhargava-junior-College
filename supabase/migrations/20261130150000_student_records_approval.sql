-- Student Records: approval by the admin office / admission office (imported and hand-entered records start 'pending').
alter table public.students
  add column if not exists approval_status text not null default 'approved' check (approval_status in ('pending', 'approved', 'rejected')),
  add column if not exists approved_by uuid references public.profiles(id),
  add column if not exists approved_at timestamptz,
  add column if not exists approval_note text;
create index if not exists students_approval_idx on public.students (approval_status);
-- the 50 sample students came in through the Excel import: they wait for the office's approval like any import
update public.students set approval_status = 'pending' where is_test and college_id ~ '^BJC-2027-(JEE|NEET)-00[0-9]{2}$';
