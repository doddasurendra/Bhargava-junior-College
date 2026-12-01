import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { CRASH, staffFor, staffLogin } from './helpers';

/**
 * STUDENT RECORDS prompt §12, on the live site, against TEST data only: seed/sample-data/Bhargava_50_Students_TEST.xlsx
 * (python scripts/make-test-workbook.py) has the same 50 students on BJC-TEST- IDs, imported flagged Test.
 * The real Excel students (BJC-2027-…) are never edited by these tests.
 * QA_RUN_RECORDS=1 npx playwright test tests/e2e/student-records.spec.ts --workers=1
 */
test.describe.configure({ mode: 'serial' });
test.setTimeout(10 * 60_000);
const SHOTS = path.join(os.homedir(), 'Desktop', 'BJC-screenshots');
mkdirSync(SHOTS, { recursive: true });
const SAMPLE = path.join(process.cwd(), 'seed', 'sample-data', 'Bhargava_50_Students_TEST.xlsx');
const FAM = path.join(process.cwd(), '.data', 'qa-family.json');
const qa = existsSync(FAM) ? JSON.parse(readFileSync(FAM, 'utf8')) : null;
const RESULTS = path.join(process.cwd(), '.data', 'student-records-results.json');
const results: Record<string, { pass: boolean; note: string }> = existsSync(RESULTS) ? JSON.parse(readFileSync(RESULTS, 'utf8')) : {};
const record = (k: string, pass: boolean, note: string) => { results[k] = { pass, note }; writeFileSync(RESULTS, JSON.stringify(results, null, 2)); };
test.skip(process.env.QA_RUN_RECORDS !== '1', 'Set QA_RUN_RECORDS=1 (writes Test records to the live database)');

async function as(browser: Browser, role: string): Promise<Page> {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, acceptDownloads: true });
  const p = await ctx.newPage();
  await staffLogin(p, staffFor(role));
  return p;
}
const YASH = 'BJC-TEST-2001'; // "Test Yash Kumar" in the test workbook

test('1. import the sample workbook (preview, import, import again = update)', async ({ browser }) => {
  const p = await as(browser, 'admin_office');
  await p.goto('/crm/students/import');
  await p.locator('input[type=file]').setInputFiles(SAMPLE);
  await p.locator('input[name=isTest]').check();
  await p.getByRole('button', { name: '1. Preview' }).click();
  await expect(p.getByTestId('import-preview')).toBeVisible({ timeout: 120_000 });
  const n = async (k: string) => Number(await p.getByTestId(`count-${k}`).innerText());
  const plan = { create: await n('create'), update: await n('update'), payments: await n('payments'), attendance: await n('attendance'), ipe: await n('ipe'), competitive: await n('competitive'), errors: await n('errors') };
  console.log('preview', plan);
  expect(plan.create + plan.update).toBe(50);
  expect([plan.payments, plan.attendance, plan.ipe, plan.competitive]).toEqual([67, 1200, 100, 300]);
  await p.screenshot({ path: path.join(SHOTS, 'records-import-preview.png'), fullPage: true });
  await p.getByRole('button', { name: '2. Import' }).click();
  await expect(p.getByTestId('import-message')).toContainText('Imported', { timeout: 300_000 });
  console.log('import 1:', await p.getByTestId('import-message').innerText());
  // import again → all 50 updated, none created
  await p.locator('input[type=file]').setInputFiles(SAMPLE);
  await p.locator('input[name=isTest]').check();
  await p.getByRole('button', { name: '2. Import' }).click();
  await expect(p.getByTestId('import-message')).toContainText(/Imported: 0 created, 50 updated/, { timeout: 300_000 });
  await p.goto('/crm/students?q=BJC-TEST-&test=1');
  expect(Number((await p.getByTestId('students-count').innerText()).split(' ')[0])).toBeGreaterThanOrEqual(50);
  record('import', true, `preview ${JSON.stringify(plan)}; second import: 0 created, 50 updated`);
});

test('2. Student 360°: auto fields match the Excel; tabs; field edit with history', async ({ browser }) => {
  const p = await as(browser, 'admin_office');
  await p.goto('/crm/students?q=test%20yash');
  await p.getByTestId('reg-link').filter({ hasText: YASH }).click();
  await expect(p.getByTestId('s360-id')).toHaveText(YASH);
  const tabs = await p.getByTestId('s360-tabs').getByRole('tab').allInnerTexts();
  console.log('admin office tabs', tabs.join(' | '));
  expect(tabs.length).toBe(16);
  await p.goto(`/crm/students/${YASH}?tab=ipe`);
  await expect(p.getByTestId('pct-EX-IPE-1')).toHaveText('77.8');
  await p.goto(`/crm/students/${YASH}?tab=fees`);
  await expect(p.getByTestId('fee-total-fee-paid')).toHaveText('₹80,000');
  await expect(p.getByTestId('fee-total-fee-pending')).toHaveText('₹1,70,000');
  await p.screenshot({ path: path.join(SHOTS, 'records-360-fees.png'), fullPage: true });
  await p.goto(`/crm/students/${YASH}?tab=school`);
  await expect(p.locator('[data-field="ssc.percentage"]')).toHaveText('88.5%');
  record('auto-fields', true, 'IPE Exam 1 = 77.8 %, paid ₹80,000, pending ₹1,70,000, SSC 88.5 %');
  // edit a field → saved → change history
  await p.goto(`/crm/students/${YASH}?tab=address&edit=address`);
  const street = p.locator('input[name="address.street"]');
  const before = await street.inputValue();
  await street.fill(`${before} (QA edit)`);
  await p.getByRole('button', { name: 'Save changes' }).click();
  await expect(p.getByText(/Saved: 1 change/)).toBeVisible({ timeout: 30_000 });
  await p.goto(`/crm/students/${YASH}?tab=history`);
  await expect(p.getByText('(QA edit)').first()).toBeVisible();
  await p.goto(`/crm/students/${YASH}?tab=address&edit=address`);
  await p.locator('input[name="address.street"]').fill(before);
  await p.getByRole('button', { name: 'Save changes' }).click();
  await expect(p.getByText(/Saved: 1 change/)).toBeVisible({ timeout: 30_000 });
  record('edit-history', true, 'address.street edited and restored; both changes in history');
});

test('3. soft delete → Recycle Bin → restore', async ({ browser }) => {
  const p = await as(browser, 'admin_office');
  const id = 'BJC-TEST-1010';
  await p.goto(`/crm/students/${id}`);
  await p.getByLabel('Type the Student ID').fill(id);
  await p.getByRole('button', { name: 'Move to Recycle Bin' }).click();
  await p.waitForURL(/\/crm\/students\/bin/);
  await expect(p.getByTestId('bin-table')).toContainText(id);
  const res = await p.goto(`/crm/students/${id}`);
  expect(res?.status()).toBe(404);
  await p.goto('/crm/students/bin');
  await p.getByTestId('bin-table').locator('tr', { hasText: id }).getByRole('button', { name: 'Restore' }).click();
  await expect.poll(async () => (await p.request.get(`/crm/students/${id}`)).status(), { timeout: 30_000 }).toBe(200);
  await p.goto(`/crm/students/${id}`);
  await expect(p.getByTestId('s360-id')).toHaveText(id);
  record('delete-restore', true, `${id} deleted (404 while in the bin) and restored`);
});

test('3b. add a student by hand (tabbed form), then delete permanently (Super Admin)', async ({ browser }) => {
  const p = await as(browser, 'admin_office');
  await p.goto('/crm/students/new');
  // test data uses the BJC-TEST- range (a real BJC-<year>- ID is refused for test data)
  const id = `BJC-TEST-9${String(Date.now()).slice(-3)}`;
  await p.locator('input[name="student.collegeId"]').fill(id);
  const fill = async (tab: string, values: Record<string, string>) => {
    await p.getByRole('tab', { name: tab }).click();
    for (const [k, v] of Object.entries(values)) {
      const el = p.locator(`[name="${k}"]`);
      if ((await el.evaluate((n) => n.tagName)) === 'SELECT') await el.selectOption(v); else await el.fill(v);
    }
  };
  // a bad mobile number is refused with a message and nothing is created
  await fill('Student details', { 'student.applicationNo': `QA-${id.slice(-4)}`, 'student.name': 'QA Manual Entry', 'student.gender': 'Female', 'student.dob': '2010-08-14', 'student.mobile': '12345' });
  await p.getByRole('button', { name: 'Save student' }).click();
  await expect(p.getByText('Enter a 10-digit Indian mobile number.')).toBeVisible({ timeout: 90_000 });
  await fill('Student details', { 'student.mobile': '9000077001' });
  await fill('Parents & guardian', { 'father.name': 'QA Father', 'father.mobile': '9000077002', 'mother.name': 'QA Mother', 'guardian.name': 'QA Father', 'guardian.relationship': 'Father', 'guardian.mobile': '9000077002', 'emergency.name': 'QA Father', 'emergency.number': '9000077002' });
  await fill('Address', { 'address.village': 'LB Nagar', 'address.district': 'Rangareddy', 'address.pin': '500074' });
  await fill('Admission & BSAT', { 'admission.admissionDate': '2026-06-02', 'admission.admissionClass': 'XI', 'admission.stream': 'MPC + IIT-JEE', 'admission.mode': 'Day Scholar', 'admission.campus': 'LB Nagar' });
  await fill('Class allocation', { 'class.campus': 'LB Nagar', 'class.cls': 'XI', 'class.stream': 'MPC', 'class.section': 'A' });
  await p.getByLabel('This is test data').check();
  await p.getByRole('button', { name: 'Save student' }).click();
  await p.waitForURL(new RegExp(`/crm/students/${id}`), { timeout: 60_000 });
  await expect(p.getByTestId('s360-name')).toContainText('QA Manual Entry');
  await p.goto(`/crm/students/${id}?tab=personal`);
  await expect(p.locator('[data-field="father.name"]')).toHaveText('QA Father');
  // soft delete, then the Super Admin deletes permanently with the second confirmation
  await p.goto(`/crm/students/${id}`);
  await p.getByLabel('Type the Student ID').fill(id);
  await p.getByRole('button', { name: 'Move to Recycle Bin' }).click();
  await p.waitForURL(/\/crm\/students\/bin/);
  const sa = await as(browser, 'super_admin');
  await sa.goto('/crm/students/bin');
  const row = sa.getByTestId('bin-table').locator('tr', { hasText: id });
  await row.getByText('Delete permanently…').click();
  await row.locator('input[name=typed]').fill(id);
  await row.locator('input[name=confirm]').fill('DELETE FOREVER');
  await row.getByRole('button', { name: 'Delete permanently' }).click();
  await expect.poll(async () => { await sa.reload(); return sa.locator('body').innerText(); }, { timeout: 30_000 }).not.toContain(id);
  record('manual-add-purge', true, `${id} added through the tabbed form (bad mobile refused first), shown on Student 360°, moved to the bin and deleted permanently by the Super Admin`);
});

test('4. payment: summary updates, receipt PDF, deletion needs Accounts approval', async ({ browser }) => {
  const p = await as(browser, 'accounts');
  await p.goto(`/crm/students/${YASH}?tab=fees`);
  // leftovers of an earlier run: approve pending deletions of QA payments
  for (let i = 0; i < 5 && (await p.getByRole('button', { name: 'Approve delete' }).count()); i++) {
    await p.getByRole('button', { name: 'Approve delete' }).first().click();
    await p.waitForTimeout(3000);
    await p.reload();
  }
  await expect(p.getByTestId('fee-total-fee-paid')).toHaveText('₹80,000');
  await p.getByTestId('pay-amount').fill('1000');
  await p.getByRole('button', { name: 'Add payment + receipt' }).click();
  // test students get the TEST/RCPT/… receipt series, never a real receipt number
  await expect(p.getByText(/Receipt TEST\/RCPT\/\d{4}\/\d+ is ready/)).toBeVisible({ timeout: 30_000 });
  await p.reload();
  await expect(p.getByTestId('fee-total-fee-paid')).toHaveText('₹81,000');
  const href = await p.getByTestId('payments').locator('a', { hasText: /TEST\/RCPT/ }).last().getAttribute('href');
  const pdf = await p.request.get(href!);
  expect(pdf.headers()['content-type']).toContain('application/pdf');
  // delete the QA payment again: request + approve
  const row = p.getByTestId('payments').locator('tr', { hasText: '₹1,000' }).last();
  await row.getByText('Delete…').click();
  await row.locator('input[name=reason]').fill('QA test payment');
  await row.getByRole('button', { name: 'Request deletion' }).click();
  // the request re-renders the table; Accounts then sees "Approve delete" on that row
  await expect.poll(async () => { await p.reload(); return p.getByRole('button', { name: 'Approve delete' }).count(); }, { timeout: 30_000 }).toBeGreaterThan(0);
  await p.getByTestId('payments').locator('tr', { hasText: '₹1,000' }).last().getByRole('button', { name: 'Approve delete' }).click();
  await expect.poll(async () => { await p.reload(); return p.getByTestId('fee-total-fee-paid').innerText(); }, { timeout: 30_000 }).toBe('₹80,000');
  record('payment', true, '₹1,000 added → paid ₹81,000, receipt PDF served; deletion requested + approved → ₹80,000');
});

test('5. attendance: section screen, Absent alert, shows on the record', async ({ browser }) => {
  const p = await as(browser, 'academic_coordinator');
  await p.goto('/crm/students/attendance?campus=Kuntloor&cls=XI&section=A&test=1');
  const grid = p.getByTestId('att-grid');
  await expect(grid).toBeVisible();
  const row = grid.locator('tr', { hasText: YASH });
  await row.locator('select').selectOption('Absent');
  await p.getByRole('button', { name: 'Save attendance' }).click();
  await expect(p.getByText(/Attendance saved for \d+ students?; \d+ absence alert/)).toBeVisible({ timeout: 60_000 });
  await p.screenshot({ path: path.join(SHOTS, 'records-attendance.png'), fullPage: true });
  await p.goto(`/crm/students/${YASH}?tab=attendance`);
  await expect(p.locator('li[title*="Absent"]').last()).toBeVisible();
  // put it back to Present
  await p.goto('/crm/students/attendance?campus=Kuntloor&cls=XI&section=A&test=1');
  await p.getByTestId('att-grid').locator('tr', { hasText: YASH }).locator('select').selectOption('Present');
  await p.getByRole('button', { name: 'Save attendance' }).click();
  await expect(p.getByText(/Attendance saved/)).toBeVisible({ timeout: 60_000 });
  record('attendance', true, 'Section screen saved; Absent recorded with alert flag (test records are never messaged); restored to Present');
});

test('6. registration number opens Student 360° with role-limited tabs', async ({ browser }) => {
  const want: Record<string, string[] | 'hidden'> = { accounts: ['Overview', 'Fees'], hostel_warden: ['Overview', 'Hostel & Transport', 'Medical & Safety'], telecaller: ['Overview', 'Admission & BSAT'], faculty: 'hidden' };
  const notes: string[] = [];
  for (const [role, tabs] of Object.entries(want)) {
    const p = await as(browser, role);
    const res = await p.goto(`/crm/students/${YASH}`);
    if (tabs === 'hidden') { expect(res?.status()).toBe(404); notes.push(`${role}: not their section → hidden`); continue; }
    const got = await p.getByTestId('s360-tabs').getByRole('tab').allInnerTexts();
    expect(got).toEqual(tabs);
    if (role !== 'accounts') await expect(p.getByTestId('s360-fee-status')).toHaveCount(0);
    notes.push(`${role}: ${got.join(', ')}`);
    await p.context().close();
  }
  record('role-tabs', true, notes.join(' · '));
});

test('7. student login: Register Number + Name + Password only; wrong name fails; lockout; no fees', async ({ browser }) => {
  const office = await as(browser, 'admin_office');
  await office.goto(`/crm/students/${YASH}`);
  await office.getByRole('button', { name: 'Set / reset password' }).click();
  const msg = await office.getByText(/Temporary password for/).innerText({ timeout: 30_000 });
  const temp = /: (\S+)\s+\(shown once/.exec(msg)![1];
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  await p.goto('/app/login?as=student');
  const form = p.locator('form').filter({ has: p.getByTestId('login-register') });
  await expect(form.locator('input:not([type=hidden])')).toHaveCount(3);
  await expect(p.locator('input[name=dob], input[type=email], input[name=email]')).toHaveCount(0);
  await p.screenshot({ path: path.join(SHOTS, 'records-student-login.png') });
  // wrong name → general message
  await p.getByTestId('login-register').fill('bjc-test-2001');
  await p.getByTestId('login-name').fill('Someone Else');
  await p.getByTestId('login-password').fill(temp);
  await p.getByRole('button', { name: 'Sign in' }).click();
  await expect(p.getByText('Register number, name or password is incorrect.')).toBeVisible({ timeout: 30_000 });
  // right: lower case, no dashes, name in another order
  await p.getByTestId('login-register').fill('bjc-test-2001');
  await p.getByTestId('login-name').fill('kumar  YASH test');
  await p.getByTestId('login-password').fill(temp);
  await p.getByRole('button', { name: 'Sign in' }).click();
  await p.waitForURL(/\/app\/(change-password|consent)/, { timeout: 60_000 });
  if (p.url().includes('/app/consent')) { await p.locator('input[name=agree]').check({ force: true }); await p.getByRole('button', { name: /agree|continue|accept/i }).first().click(); await p.waitForURL(/\/app\/change-password/, { timeout: 60_000 }); }
  await p.locator('input[name=password]').fill('Yash-Records-2026');
  await p.locator('input[name=confirm]').fill('Yash-Records-2026');
  await p.getByRole('button', { name: 'Save my password' }).click();
  await p.waitForURL(/\/app(\?|$)/, { timeout: 60_000 });
  await p.goto('/app/record');
  await expect(p.getByTestId('app-record')).toBeVisible();
  await expect(p.getByTestId('parent-fees')).toHaveCount(0);
  await expect(p.locator('body')).not.toContainText(/₹|Fee Payment|Committed fee/);
  await p.screenshot({ path: path.join(SHOTS, 'records-student-app.png'), fullPage: true });
  await ctx.close();
  // lockout: 5 wrong passwords, then even the right one is refused
  const c2 = await browser.newContext();
  const q = await c2.newPage();
  for (let i = 0; i < 6; i++) {
    await q.goto('/app/login?as=student');
    await q.getByTestId('login-register').fill(YASH);
    await q.getByTestId('login-name').fill('Test Yash Kumar');
    await q.getByTestId('login-password').fill(i < 5 ? `wrong-pass-${i}` : 'Yash-Records-2026');
    await q.getByRole('button', { name: 'Sign in' }).click();
    await expect(q.getByRole('alert').or(q.locator('p[role=alert]')).first()).toBeVisible({ timeout: 30_000 });
  }
  await expect(q.getByText(/locked for 15 minutes/)).toBeVisible();
  await c2.close();
  record('student-login', true, 'Only 3 fields; wrong name refused with the general message; lower-case/no-dash ID + reordered name accepted; temporary password changed at first login; no fees on the record; locked after 5 wrong tries');
});

test('8. parent sees only their own child, with fees', async ({ browser }) => {
  test.skip(!qa, 'needs .data/qa-family.json');
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  await p.goto('/app/login');
  await p.locator('input[type=tel]').first().fill(qa.numbers.parent.replace(/^\+91/, ''));
  await p.getByRole('button', { name: 'Send sign-in code' }).click();
  await p.locator('input[name=code]').fill(qa.otpCode);
  await p.locator('form').filter({ has: p.locator('input[name=code]') }).getByRole('button', { name: 'Sign in' }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/app/login'), { timeout: 60_000 });
  if (p.url().includes('/app/consent')) { await p.locator('input[name=agree]').check({ force: true }); await p.getByRole('button', { name: /agree|continue|accept/i }).first().click(); }
  await p.goto('/app/record');
  await expect(p.getByTestId('parent-fees')).toBeVisible();
  await expect(p.locator('body')).toContainText(qa.collegeId);
  await expect(p.locator('body')).not.toContainText(YASH);
  await p.screenshot({ path: path.join(SHOTS, 'records-parent-app.png'), fullPage: true });
  await ctx.close();
  record('parent', true, `QA parent sees ${qa.collegeId} with the Fees section; no other student`);
});

test('9. data checks list the workbook issues', async ({ browser }) => {
  const p = await as(browser, 'admin_office');
  await p.goto('/crm/students/checks');
  const body = await p.getByTestId('checks-table').innerText();
  const kinds = ['Campus–gender mismatch', 'Unknown campus', 'Parent names look swapped', 'SSC year vs class', 'Address mismatch', 'Duplicate name'];
  for (const k of kinds) expect(body, k).toContain(k);
  await p.screenshot({ path: path.join(SHOTS, 'records-data-checks.png'), fullPage: true });
  record('data-checks', true, kinds.join(', '));
});

test('10. template, Excel/PDF export, record PDF, ID cards', async ({ browser }) => {
  const p = await as(browser, 'admin_office');
  const check = async (url: string, type: RegExp) => { const r = await p.request.get(url, { timeout: 120_000 }); expect(r.status(), url).toBe(200); expect(r.headers()['content-type'], url).toMatch(type); return (await r.body()).length; };
  const sizes = {
    template: await check('/api/crm/students/template', /spreadsheetml/),
    exportXlsx: await check('/api/crm/students/export?ids=all', /spreadsheetml/),
    exportPdf: await check('/api/crm/students/export?format=pdf&ids=all', /pdf/),
    recordPdf: await check(`/api/crm/students/${YASH}/pdf`, /pdf/),
  };
  await p.goto(`/crm/students/${YASH}`);
  const idHref = await p.getByRole('link', { name: 'ID card' }).getAttribute('href');
  sizes['idCard' as never] = await check(idHref!, /pdf/) as never;
  console.log('sizes', sizes);
  record('files', true, JSON.stringify(sizes));
});

test('11. college assistant: a Register Number returns the record with a link', async ({ browser }) => {
  const p = await as(browser, 'principal');
  await p.goto('/crm/college-assistant');
  // the assistant's own box (the header now also has a search box named q)
  const box = p.locator('input[name=q], textarea[name=q]').filter({ hasNot: p.locator('xpath=ancestor::*[@data-testid="global-search"]') }).and(p.locator(':not([data-testid="global-search"] *)')).last();
  await box.fill(YASH);
  await box.press('Enter');
  await expect(p.getByTestId('assistant-record')).toBeVisible({ timeout: 60_000 });
  await expect(p.getByTestId('assistant-record').getByRole('link', { name: 'Open Student 360°' })).toHaveAttribute('href', `/crm/students/${YASH}`);
  await expect(p.locator('body')).not.toContainText(CRASH);
  record('assistant', true, 'Register Number → record card + Student 360° link');
});
