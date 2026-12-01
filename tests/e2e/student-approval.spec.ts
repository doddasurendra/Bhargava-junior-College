import { mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test, type Browser } from '@playwright/test';
import { staffFor, staffLogin } from './helpers';

/** Approval of the imported records + the items built after the first report. QA_RUN_RECORDS=1 (live, Test data). */
test.describe.configure({ mode: 'serial' });
test.setTimeout(8 * 60_000);
// Test students only (BJC-TEST-…, from tests/e2e/student-records.spec.ts): real records are never edited.
test.skip(process.env.QA_RUN_RECORDS !== '1', 'Set QA_RUN_RECORDS=1');
const SHOTS = path.join(os.homedir(), 'Desktop', 'BJC-screenshots');
mkdirSync(SHOTS, { recursive: true });
const as = async (browser: Browser, role: string) => { const p = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); await staffLogin(p, staffFor(role)); return p; };

test('admission office: View / Edit / Approve / Delete buttons; reject, approve one, approve ticked (test students only)', async ({ browser }) => {
  const p = await as(browser, 'admission_office');
  // only test students (BJC-TEST-…, imported by student-records.spec): never real records
  await p.goto('/crm/students?test=1');
  const table = p.getByTestId('students-table');
  await expect(table).toBeVisible();
  const n = await table.locator('tbody tr').count();
  await table.locator('thead input[type=checkbox]').check();
  await p.getByTestId('approval-bar').locator('input[name=note]').fill('QA reset before the approval test');
  await p.getByRole('button', { name: 'Reject ticked' }).click();
  await expect(p.getByTestId('list-msg')).toHaveText(`${n} records rejected`, { timeout: 120_000 });
  const row = p.getByTestId('students-table').locator('tbody tr').first();
  for (const name of ['View', 'Edit', 'Delete']) await expect(row.getByRole('link', { name, exact: true })).toBeVisible();
  await expect(row.getByTestId('row-approve')).toBeVisible();
  await p.screenshot({ path: path.join(SHOTS, 'approval-buttons.png') });
  const id = await row.getByTestId('reg-link').innerText();
  await expect(row.getByText('test', { exact: true })).toBeVisible(); // a test student (the list is filtered to test=1)
  await row.getByTestId('row-approve').click();
  await expect(p.getByTestId('list-msg')).toHaveText('1 record approved', { timeout: 60_000 });
  await p.goto(`/crm/students/${id}`);
  await expect(p.getByTestId('approval-badge').first()).toHaveText('Approved');
  await expect(p.getByTestId('s360-edit')).toBeVisible();
  await p.screenshot({ path: path.join(SHOTS, 'approval-360-actions.png') });
  await p.goto('/crm/students?test=1&approval=rejected');
  const left = await p.getByTestId('students-table').locator('tbody tr').count();
  await p.getByTestId('students-table').locator('thead input[type=checkbox]').check();
  await p.getByTestId('approve-ticked').click();
  await expect(p.getByTestId('list-msg')).toHaveText(`${left} record${left === 1 ? '' : 's'} approved`, { timeout: 120_000 });
  await p.goto('/crm/students?test=1&approval=rejected');
  await expect(p.getByText('No students match.')).toBeVisible();
  writeFileSync(path.join(process.cwd(), '.data', 'approval-results.json'), JSON.stringify({ tested: n, approvedOne: id, approvedTicked: left }, null, 2));
});
test('concession: accounts requests, principal approves, committed fee drops', async ({ browser }) => {
  const id = 'BJC-TEST-1005';
  const a = await as(browser, 'accounts');
  await a.goto(`/crm/students/${id}?tab=fees`);
  const before = await a.getByTestId('fee-committed-fee').innerText();
  await a.locator('input[name=amount]').last().fill('1000');
  await a.getByPlaceholder('BSAT rank, sibling, financial need…').fill('QA test concession');
  await a.getByRole('button', { name: 'Request concession' }).click();
  await expect(a.getByText(/sent to the Principal/)).toBeVisible({ timeout: 60_000 });
  const pr = await as(browser, 'principal');
  await pr.goto('/crm/students');
  const q = pr.getByTestId('concession-queue');
  await expect(q).toBeVisible();
  await q.locator('li', { hasText: 'QA test concession' }).getByRole('button', { name: 'Approve' }).click();
  await expect.poll(async () => { await a.reload(); return a.getByTestId('fee-committed-fee').innerText(); }, { timeout: 60_000 }).not.toBe(before);
  console.log('committed', before, '→', await a.getByTestId('fee-committed-fee').innerText());
});

test('hostel beds, global search, biometric CSV', async ({ browser }) => {
  const p = await as(browser, 'super_admin');
  await p.goto('/crm/students/hostel');
  expect(Number(await p.getByTestId('beds-occupied').innerText())).toBeGreaterThan(10);
  await p.screenshot({ path: path.join(SHOTS, 'hostel-beds.png'), fullPage: true });
  await p.goto('/crm/students');
  await p.getByTestId('global-search').locator('input').fill('Test Yash');
  await p.getByTestId('global-search').locator('input').press('Enter');
  await expect(p.getByTestId('search-students')).toContainText('BJC-TEST-2001');
  const c = await as(browser, 'academic_coordinator');
  await c.goto('/crm/students/attendance?test=1');
  await c.getByTestId('biometric').locator('summary').click();
  const csv = 'Register Number,Date,Check-In,Check-Out\nBJC-TEST-2001,2026-11-27,08:20,16:30\nBJC-TEST-1001,27/11/2026,09:05,16:30\nBJC-9999-JEE-0001,2026-11-27,08:00,16:00\n';
  await c.getByTestId('biometric').locator('input[type=file]').setInputFiles({ name: 'bio.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await c.getByTestId('biometric').getByRole('button', { name: 'Import' }).click();
  await expect(c.getByText(/Biometric import: 2 marks over 1 day.*Skipped 1/)).toBeVisible({ timeout: 60_000 });
});
