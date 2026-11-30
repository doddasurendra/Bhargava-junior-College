-- Student Records (docs/student-records-schema.md)
-- Extends the existing tables; adds no duplicate tables. Many-valued data (attendance, exams, results, documents,
-- change history) lives in the existing `records` table (RLS on, service role only) as sr_* collections.

-- 1. students: the whole single-valued record (sections 1.1–1.12, 1.19, medical, consent) + lifecycle columns
alter table public.students
  add column if not exists application_no text,
  add column if not exists profile jsonb not null default '{}'::jsonb,
  add column if not exists is_test boolean not null default false,
  add column if not exists updated_at timestamptz not null default now(),
  add column if not exists updated_by uuid references public.profiles(id),
  add column if not exists deleted_at timestamptz,
  add column if not exists deleted_by uuid references public.profiles(id),
  add column if not exists delete_reason text;

create unique index if not exists students_application_no_uidx on public.students (upper(application_no)) where application_no is not null;
create index if not exists students_deleted_at_idx on public.students (deleted_at);
create index if not exists students_profile_gin on public.students using gin (profile jsonb_path_ops);

-- 2. payments: the student fee ledger (section 1.13) reuses the admission payments table
alter table public.payments
  add column if not exists student_id uuid references public.students(id) on delete set null,
  add column if not exists txn_id text,
  add column if not exists component text,
  add column if not exists term text,
  add column if not exists collected_by_name text,
  add column if not exists remarks text,
  add column if not exists is_test boolean not null default false,
  add column if not exists deleted_at timestamptz,
  add column if not exists deleted_by uuid references public.profiles(id),
  add column if not exists delete_reason text,
  add column if not exists delete_requested_by uuid references public.profiles(id),
  add column if not exists delete_requested_at timestamptz;

-- not partial, so imports can upsert on txn_id (NULLs stay allowed more than once)
create unique index if not exists payments_txn_id_key on public.payments (txn_id);
create index if not exists payments_student_id_idx on public.payments (student_id);

-- RLS stays on (already enabled); no anon/authenticated policies: every read and write goes through the server,
-- which checks the role (lib/studentRecords/access.ts).
alter table public.students enable row level security;
alter table public.payments enable row level security;
alter table public.student_guardians enable row level security;

-- 3. private bucket for student documents and photos (signed URLs only)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('student-documents', 'student-documents', false, 5242880, array['application/pdf', 'image/jpeg', 'image/png'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
