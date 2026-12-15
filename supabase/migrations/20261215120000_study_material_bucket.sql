-- Teaching Staff publishing: notes, PPTs, DPP papers and videos.
-- Private bucket (no public URLs, no storage policies: only the service role reads or writes).
-- The browser uploads through one-time signed upload URLs; downloads go through /api/teaching/file,
-- which checks the viewer and redirects to a 2-minute signed URL. 50 MB per file, these types only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('study-material', 'study-material', false, 52428800, array[
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'image/jpeg',
  'image/png',
  'video/mp4'
])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
