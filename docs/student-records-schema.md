# Student Records: schema mapping

Migration: `supabase/migrations/20261130090000_student_records.sql`. No duplicate tables were created: the existing
`students`, `student_guardians`, `payments` and `records` tables are extended. Every table keeps RLS on with no
anon/authenticated policies; all reads and writes go through the server, which checks the role
(`lib/studentRecords/service.ts`: `tabsFor`, `canEditSection`, `canReadStudent`).

| Prompt section | Where it is stored |
|---|---|
| 1.1–1.12, 1.19 single-valued fields | `students.profile` (jsonb, `profile[section][field]`, catalogue in `lib/studentRecords/fields.ts`). Mirrored columns: `college_id`, `application_no` (new, unique), `full_name`, `dob`, `gender`, `program` (from stream), `stay` (from residential status), `guardian_name/phone`, `login_phone` (student mobile). |
| Father / mother / guardian mobiles | also `student_guardians` (parent-app logins; one parent sees all their children; siblings share a phone). |
| 1.13 fee payments | `payments` (existing) + new columns `student_id`, `txn_id` (unique), `component`, `term`, `collected_by_name`, `remarks`, `is_test`, `deleted_*`, `delete_requested_*`. Receipt numbers: `next_counter('sr_receipt:<year>')`. |
| 1.14 fee summary | never stored: calculated (`calc.ts feeSummary`) from 1.12 + 1.13 + term due dates (`records/sr_settings`, set by Accounts). |
| 1.15 documents | `records` collection `sr_documents` (status, verified by/date, Aadhaar last 4 only) + files in the private Storage bucket `student-documents` (signed URLs, 2 min). |
| 1.16 attendance | `records` collection `sr_attendance`, id `<student uuid>:<date>` (one row per student per day). |
| 1.17 / 1.18 results | `records` collection `sr_results`, id `<student uuid>:<exam id>`; totals, max, %, status and rank are calculated per exam. |
| 1.20 exams master | `records` collection `sr_exams`, id = Exam ID. |
| Medical & safety, consent (DPDP) | `students.profile.medical`, `students.profile.consent`; views of the medical, fees and documents tabs and every export are logged in `records/sr_access_log`. |
| Change history | `records/sr_history` (section, field, old → new, who, when, action). |
| Soft delete / Recycle Bin | `students.deleted_at/deleted_by/delete_reason`; restore clears them; purge (Super Admin) deletes the student row, guardians, credentials, sr_* rows and files (the admission lead is kept). |
| Test data | `students.is_test` + `records/student_flags` (existing), `payments.is_test`; test rows are labelled and can be filtered out. |
| Student login | `records/student_credentials` (existing) + `mustChange` (temporary password from the admin office). |
| Corrections requested by students/parents | `records/sr_corrections`; saved list views `records/sr_views`. |

Auto fields (never typed): SSC %, BSAT-27 rank (by score), concession %, committed fee, every fee-summary figure,
exam totals / maximum (100 × subjects taken) / % / result status (IPE: every subject ≥ 35; competitive: ≥ 40 %) /
rank (per exam, by %).

Import: `CRM → Students → Import from Excel` or `npm run import:students -- <file.xlsx>` (the CLI needs
`SUPABASE_SERVICE_ROLE_KEY` locally; refuses production without `--allow-production`, and the sample workbook only
with `--as-test`).
