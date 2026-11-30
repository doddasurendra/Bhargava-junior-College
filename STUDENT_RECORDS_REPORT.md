# Student Records: report (30 Nov 2026)

Live: https://bhargava-junior-college.vercel.app · commits `7833d6a` → `52837a8` on `main` (Vercel: Ready).
Data: the 50 students of `Bhargava_50_Students_Complete (1).xlsx` were imported into the **live** database, every record
flagged **Test** (your choice). Schema mapping: `docs/student-records-schema.md`.
Live tests: `QA_RUN_RECORDS=1 npx playwright test tests/e2e/student-records.spec.ts --workers=1` (12 tests, all passed).
Unit tests: `lib/studentRecords/calc.test.ts` (11 passed). `npm run build`: compiled, 0 errors.

## Section 12

| # | Check | Result | Evidence |
|---|---|---|---|
| 1 | Import creates 50 students; 67 payments, 1,200 attendance, 100 IPE, 300 competitive results; importing again updates | **PASS** | Preview counts 67 / 1,200 / 100 / 300, 0 errors. Second import: "0 created, 50 updated". Database: 50 test students, 67 payments, 400 results, 8 exams, 310 document statuses. **See issue A.** |
| 2 | Every Section 1 field visible on Student 360°; add manually, edit, delete (soft delete → restore) | **PASS** | All 16 tabs for the admin office; every catalogue field is shown. Live: a student added through the tabbed form (a bad mobile number was refused first); a field edited and restored, both changes in Change history; soft delete (404 while in the bin) → restore; permanent delete by the Super Admin. Only some fields were typed in the live test; the same code path saves every field. |
| 3 | Auto fields match the Excel (Yash Kumar IPE 1 = 77.8 %; paid ₹80,000, pending ₹1,70,000; SSC %) | **PASS** | Live 360°: 77.8, ₹80,000, ₹1,70,000, SSC 88.5 %. Unit tests also check total fee ₹2,64,500 and overdue ₹86,600 (both as in the workbook). |
| 4 | A payment updates the fee summary and the parent app at once; receipt PDF | **PASS (CRM)** / not live-tested in the parent app | ₹1,000 added → paid ₹81,000; receipt `BJC/RCPT/2026/00068` PDF served; deletion requested and approved by Accounts → ₹80,000. The parent app reads the same rows on every load, but the sample parents' phone numbers cannot receive a sign-in code, so the parent view of this payment was not tested. |
| 5 | Marking attendance updates the student and parent apps; Absent sends a parent alert | **PARTIAL** | Section screen saved; Absent shows on Student 360° and in the app record (same rows). The alert: parents see "Attendance alerts" in the parent app; the WhatsApp message needs WhatsApp to be connected (not configured). Test records are never messaged. |
| 6 | Clicking a registration number opens Student 360°, tabs limited by role | **PASS** | Admin Office 16 tabs; Accounts: Overview, Fees; Warden: Overview, Hostel & Transport, Medical & Safety; Telecaller: Overview, Admission & BSAT; Faculty: students outside their sections are hidden (404). A faculty member's own-section view was not tested (no QA teacher is assigned to a sample section). |
| 7 | Student login: Register Number + Name + Password only; wrong name or password fails; lockout after 5; no fees | **PASS** | 3 fields only (no mobile, OTP, email, DOB); `bjc2027neet1` + "kumar YASH" accepted; wrong name gets "Register number, name or password is incorrect."; temporary password must be changed before any page; locked after 5 wrong tries; no fees on the student record. |
| 8 | A parent sees only their own children, with fees | **PASS** | QA parent: own child with the Fees section; no other student. |
| 9 | Data checks page lists the Section 6 issues | **PASS** | Campus–gender mismatch, Unknown campus (Karmanghat), Parent names look swapped, SSC year vs class, Address mismatch, Duplicate name. The page calculates them from the data; the workbook's own notes count 5 campus–gender cases, your prompt says 7. |
| 10 | Template download, export to Excel/PDF, ID cards | **PASS** | Template 14 KB, Excel export 164 KB, PDF list 11 KB, record PDF 51 KB, ID card PDF 43 KB (QR to `/verify-student/<ID>`). |
| 11 | `npm run build` passes with 0 errors | **PASS** | Compiled successfully. |
| + | College assistant: a Register Number returns the record with a link | **PASS** | Record card per role + "Open Student 360°". |

## Issues and side effects (please read)

- **A. Three QA test records were overwritten by the first import.** The workbook uses `BJC-2027-JEE-0001`, `-0002` and `-0007`, which already existed as QA test students. The import updated them with the sample students' data (for example, the QA family's student is now "Tejas Naidu"). No real student was affected. Fixed for the future: a Test import now refuses to overwrite any record that is not already Test, and a real import refuses Test records. The local QA file was updated to the new name and date of birth.
- **B. 47 admission leads.** Creating a student also creates an "admitted" admission lead (existing design). Leads have no Test flag, so these 47 leads count in the admissions lead lists and dashboard. I can remove the 50 test students and their leads when you have finished checking.
- **C. One extra attendance row**: today's row for BJC-2027-NEET-0001 from the live attendance test (set back to Present), so 1,201 rows.

## Built but limited, or not built

| Item | Status |
|---|---|
| Supabase Realtime push | **Not built.** Every screen reads the same tables fresh on each load (`force-dynamic`), so changes show on the next page load, not instantly on an open page. |
| Telugu / Hindi | Field and section labels in all three languages (`fields.ts`); page text, buttons and messages are English. |
| WhatsApp / SMS (absence, result published, fee reminders) | Code calls the existing WhatsApp sender; **WhatsApp is not configured**, so nothing is sent yet. |
| Fee reminders and concession workflow | The existing Accounts concession / refund / reminder features still use the older admission fee schedules, not the new fee structure. Payments are shared (same table). |
| Older academic screens | Older class registers, tests, rank lists, Learning Path and analytics are separate from the new attendance/results; they are not merged. Student 360° shows them under "Notes & mentoring". |
| Hostel bed-wise occupancy board, global CRM search box | **Not built.** Hostel fields per student are editable; search is on the Students page (name, register no., application no., phone). |
| Biometric CSV | Import the machine's file through the Attendance sheet of the Excel import; no separate CSV reader. |
| Document reminders | Documents pending > 7 days are listed on Data checks; no automatic message. |
| CLI `npm run import:students` | Works through vite-node, but this computer has no `SUPABASE_SERVICE_ROLE_KEY`, so the import was run through the live CRM screen instead. |
| Student ID suggestion | Suggests the next number after the highest in use; a QA record `BJC-2027-JEE-9105` makes it suggest `…-9106`. |

Screenshots: `Desktop\BJC-screenshots\records-*.png` (import preview, 360° fees, attendance, data checks, student login, student app, parent app).
