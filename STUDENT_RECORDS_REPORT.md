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

## Update 30 Nov 2026 (second round): approval + items that were not built

Live tests: `tests/e2e/student-approval.spec.ts` (3 passed).

| Item | Result |
|---|---|
| Approval: imported / hand-entered records start "Pending approval"; Admin Office and Admission Office approve or reject | **PASS**: the 50 workbook students were pending; one approved with its row **Approve** button, then **Approve all pending (49)**; database: 50 approved, 0 pending. |
| Buttons for the office | **PASS**: every row on Students has **View · Edit · Approve · Delete**; bulk **Approve ticked · Reject ticked · Approve all pending**; Student 360° has **Approve · Reject… · Edit / Update · Delete · Print · ID card · Excel**; every section has an **Edit** button with **Save changes / Cancel**. Re-imported records that change go back to Pending. |
| Admission Office rights | Can now add, edit, approve, delete (Recycle Bin) and import students; sees all tabs except Fees and Medical. |
| Concession workflow | **PASS**: Accounts requested ₹1,000 on BJC-2027-JEE-0005 → Principal approved in the queue on Students → committed fee ₹1,90,000 → ₹1,89,000 (test record). Requesters: Accounts, Admin/Admission Office, admission staff; approvers: Principal, Management (Chairman / Director). |
| Fee instalment reminders | Built into the daily 10:00 cron for approved, non-test students (due within 3 days or overdue). Sending needs WhatsApp to be connected. |
| Hostel bed-wise board + room change history | **PASS**: `/crm/students/hostel` (beds by hostel → block → floor → room, clashes, waitlist). |
| Global CRM search | **PASS**: search box in the CRM header → `/crm/search` (students; enquiries for admissions roles). |
| Biometric CSV attendance | **PASS**: 2 rows saved, 1 unknown Register Number skipped. |
| Auto-refresh | Students, Student 360° (not while editing), Hostel beds and the student/parent record page refresh every 30 s while open. This is refresh, not Supabase Realtime push (the tables are server-only by design). |
| Telugu / Hindi | New screen text added to the staff dictionary (d8); 34 phrases were already translated. |
| Student ID suggestion | Now skips the 9000+ QA series (suggests the next real number). |
| Still not done | WhatsApp sending (needs the WhatsApp account), Realtime push, merging the older class registers / tests with the new records, the 47 test admission leads (waiting for your answer). |
## Update 30 Nov 2026 (third round): Excel students are normal college records

- The 50 workbook students are no longer Test: no Test badge, counted in Summary / dashboards / reports (live: Students list 51 real students; Summary 50 students, 110 parents/guardians, 31 hostel students). Their 67 payments, 1,200 attendance rows, 400 results and 310 document statuses changed with them.
- Safety: these 50 carry a hidden "sample data" marker (`profile.meta.sampleData`). The phone numbers in the workbook are sample numbers, so absence alerts and fee reminders are **never sent** to them (shown in the app only). Replace them with real numbers when you have them; real records are messaged normally once WhatsApp is connected.
- Test changes reverted to the Excel values: BJC-2027-JEE-0005 concession back to ₹10,000 (approved by Principal, 23 May 2026); the 27 Nov attendance of BJC-2027-NEET-0001 and BJC-2027-JEE-0001 back to Present 08:27–16:30; today's test attendance row removed. Two ₹1,000 test payments stay deleted (not counted).
- The 47 admission leads are kept (as you asked).
## 1 Dec 2026: old test students on BJC-2027-JEE-0001…0007 removed; separate test ID range

Excel import: production YES (50 students, 67 payments, 1,200 attendance, 100 IPE, 300 competitive). Local NO (the local
JSON store is the demo seed; Student Records needs Supabase, and there is no service key on this computer).
Production had no duplicates: JEE-0001/0002/0007 were QA rows the 30 Nov import wrote over. Removed their QA leftovers
(QA login accounts + Supabase Auth users, QA parent links, two ₹25,000 QA admission payments, the "Suri" sign-up, 720 QA
activity/sign-in rows); the Excel students stay. Backup: table backup_removed_test_students (734 rows). Local: demo
students Rahul Kumar K., Vamshi Yadav, Pranav Gupta, Sathvik Patel, Vikram Sharma, Teja Rao, Akhil Yadav removed (backup in
backups/, not committed). Admission counters moved past the Excel IDs (next: JEE-0027, NEET-0025); issue_college_id skips
taken numbers and gives "QA …" students BJC-TEST-####; demo seeds, test sign-ups and test imports refuse BJC-<year>- IDs;
"Delete all test data" (Super Admin, Recycle Bin). Checked live: search JEE-0001…0007 = 7 Excel students only; old QA
login refused; Summary 50 students.
## 1 Dec 2026 (later): Yash's test login removed; tests fixed to use test data only

- BJC-2027-NEET-0001 (Yash Kumar, Excel): the login created by the earlier live tests and its auth user removed (backed up).
- QA family rebuilt through the real admission workflow: BJC-TEST-0001 "QA Test Student", parent +91 90000 99101 (QA_FAMILY=1),
  alumni sign-in (+91 90000 99104) and mentor assignment restored from the backup. Sign-up test target: BJC-TEST-0002.
- Student Records / approval tests now use seed/sample-data/Bhargava_50_Students_TEST.xlsx (BJC-TEST-1001…, -2001…, TEST27-…,
  TXN-TEST-…, TEST/RCPT/…, phones 6…): real records are never edited (checked: last change to a real student 30 Nov).
- Bugs found and fixed while doing this: test payments used real receipt numbers (now TEST/RCPT series), imported test receipts
  didn't move their counter, payment transaction IDs could clash across series, full Excel export slowed with the square of the
  student count (now one rank list per exam), the assistant didn't recognise BJC-TEST IDs, Google Books "add" showed a raw id.
- Live results: workflow 10/10 (twice), family 6/6, student-records 12/12, approval 3/3, activities, sports, mentoring, closed
  exam, no-fees and piracy checks pass; assistant unit test date-safe (337/337 unit tests).
- Blocked, not code: Open Book paper extraction needs OpenRouter credit (402: "can only afford 1161 tokens"); paid AI/Google
  tests not run. Sign-up tests limited to 5 sign-ups per hour per address: run in sequence.