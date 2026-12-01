import os from 'node:os';
import path from 'node:path';
import { expect, test, type Browser } from '@playwright/test';
import { staffFor, staffLogin } from './helpers';

/**
 * FIX PROMPT "Student 360: search by Register Number only" on the live site (read-only: nothing is written except the
 * search audit and "recently opened"). QA_RUN_360=1 npx playwright test tests/e2e/student360-search.spec.ts --workers=1
 */
test.skip(process.env.QA_RUN_360 !== '1', 'Set QA_RUN_360=1');
test.describe.configure({ mode: 'serial' });
test.setTimeout(5 * 60_000);
const SHOTS = path.join(os.homedir(), 'Desktop', 'BJC-screenshots');
const ID = 'BJC-2027-JEE-0023'; // Yash Chowdary, not in the QA faculty's sections
const as = async (browser: Browser, role: string, width = 1366) => { const p = await (await browser.newContext({ viewport: { width, height: 900 } })).newPage(); await staffLogin(p, staffFor(role)); return p; };

test('faculty: Register Number only → Student 360 opens (no filters); Enter, no dashes, Application No., partial name', async ({ browser }) => {
  const p = await as(browser, 'faculty');
  await p.goto('/crm/students');
  await expect(p.getByTestId('more-filters')).not.toHaveAttribute('open', '');
  await p.screenshot({ path: path.join(SHOTS, '360-search-faculty-start.png') });
  // type only the register number and click Search
  await p.getByTestId('student-search-input').fill(ID);
  await p.getByTestId('student-search-button').click();
  await p.waitForURL(new RegExp(`/crm/students/${ID}`), { timeout: 60_000 });
  await expect(p.getByTestId('s360-id')).toHaveText(ID);
  // another section: view only; no fees / documents / address / medical; parent phones masked
  await expect(p.getByTestId('view-only')).toContainText('Not in your sections – view only');
  const tabs = await p.getByTestId('s360-tabs').getByRole('tab').allInnerTexts();
  console.log('faculty tabs:', tabs.join(' | '));
  for (const hidden of ['Fees', 'Documents', 'Address', 'Medical & Safety', 'Personal & Parents']) expect(tabs).not.toContain(hidden);
  await expect(p.locator('body')).not.toContainText(/\b[6-9]\d{9}\b/); // no full phone number anywhere
  await p.screenshot({ path: path.join(SHOTS, '360-search-faculty-result.png'), fullPage: true });
  // the ID card prints the emergency number: not for teachers
  await expect(p.getByRole('link', { name: 'ID card' })).toHaveCount(0);
  expect((await p.request.get(`/api/crm/students/id-cards?ids=all`)).status()).toBe(403);
  // Enter key, lower case without dashes
  await p.goto('/crm/students');
  await p.getByTestId('student-search-input').fill('bjc2027jee0023');
  await p.getByTestId('student-search-input').press('Enter');
  await p.waitForURL(new RegExp(`/crm/students/${ID}`), { timeout: 60_000 });
  // Application Number
  await p.goto('/crm/students?q=BJC27-1039');
  await p.waitForURL(new RegExp(`/crm/students/${ID}`), { timeout: 60_000 });
  // partial name → a short list; suggestions while typing
  await p.goto('/crm/students');
  await p.getByTestId('student-search-input').fill('Chowdary');
  await expect(p.getByTestId('student-suggestions')).toContainText(ID, { timeout: 30_000 });
  await p.getByTestId('student-search-input').press('Enter');
  await expect(p.getByTestId('students-count')).toContainText(/matches for “Chowdary”/);
  await expect(p.getByTestId('students-table')).toContainText(ID);
  // wrong number → clear message, not "0 of 2 students"
  await p.goto('/crm/students?q=BJC-2027-JEE-0999');
  await expect(p.getByTestId('search-notice')).toHaveText('No student found with register number BJC-2027-JEE-0999. Check the number.');
  await expect(p.locator('body')).not.toContainText(/0 of \d+ students/);
  // recently opened
  await p.goto('/crm/students');
  await expect(p.getByTestId('recent-students')).toContainText(ID);
});

test('faculty: attendance and marks only for their own sections', async ({ browser }) => {
  const p = await as(browser, 'faculty');
  await p.goto('/crm/students/attendance?campus=Karmanghat&cls=XI&section=A');
  await expect(p.locator('body')).not.toContainText(ID);
  await p.goto(`/crm/students/${ID}?tab=attendance`);
  await expect(p.getByRole('button', { name: 'Save' })).toHaveCount(0); // no "Mark one day" outside their sections
});

test('faculty on a phone (390 px): search works', async ({ browser }) => {
  const p = await as(browser, 'faculty', 390);
  await p.goto('/crm/students');
  await p.getByTestId('student-search-input').fill(ID);
  await p.getByTestId('student-search-input').press('Enter');
  await p.waitForURL(new RegExp(`/crm/students/${ID}`), { timeout: 60_000 });
  expect(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  await p.screenshot({ path: path.join(SHOTS, '360-search-faculty-390.png'), fullPage: true });
});

test('admin office: full record; filters default to All and still work for browsing', async ({ browser }) => {
  const p = await as(browser, 'admin_office');
  await p.goto(`/crm/students?q=${ID}`);
  await p.waitForURL(new RegExp(`/crm/students/${ID}`), { timeout: 60_000 });
  expect((await p.getByTestId('s360-tabs').getByRole('tab').allInnerTexts()).length).toBe(16);
  await expect(p.getByTestId('view-only')).toHaveCount(0);
  await p.goto('/crm/students');
  await p.getByTestId('more-filters').locator('summary').first().click();
  for (const sel of await p.getByTestId('more-filters').locator('select').all()) expect(await sel.inputValue()).toBe('');
  await p.getByTestId('more-filters').locator('select[name=campus]').selectOption('Karmanghat');
  await p.getByRole('button', { name: 'Apply filters' }).click();
  await expect(p.getByTestId('students-table')).toContainText('Karmanghat');
  await expect(p.getByTestId('students-table')).not.toContainText('Kuntloor');
});
