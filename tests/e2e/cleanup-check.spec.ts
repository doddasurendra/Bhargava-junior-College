import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { qaStudentPassword, staffFor, staffLogin } from './helpers';

/** After removing the old test students on BJC-2027-JEE-0001…0007 (1 Dec 2026). Read-only. QA_RUN_CLEANUP_CHECK=1 */
test.skip(process.env.QA_RUN_CLEANUP_CHECK !== '1', 'live read-only check');
test.setTimeout(4 * 60_000);
const EXCEL = ['Tejas Naidu', 'Sahana Goud', 'Sneha Mishra', 'Pranav Rao', 'Tanvi Mishra', 'Shreya Naidu', 'Moksha Rao'];

test('search shows only the Excel students on JEE-0001…0007; dashboard counts', async ({ page: p }) => {
  await staffLogin(p, staffFor('principal'));
  await p.goto('/crm/search?q=BJC-2027-JEE-000');
  const t = p.getByTestId('search-students');
  const ids = (await t.locator('tbody tr td:first-child').allInnerTexts()).filter((x) => /JEE-000[1-7]$/.test(x)).sort();
  const rows = (await t.locator('tbody tr').allInnerTexts()).filter((r) => /JEE-000[1-7]\b/.test(r));
  const names = rows.map((r) => r.split('\t')[1]?.replace(/ \(test\)$/, '').trim() ?? '');
  console.log(ids.join(' '), '|', names.join(', '));
  expect(ids).toEqual(['BJC-2027-JEE-0001', 'BJC-2027-JEE-0002', 'BJC-2027-JEE-0003', 'BJC-2027-JEE-0004', 'BJC-2027-JEE-0005', 'BJC-2027-JEE-0006', 'BJC-2027-JEE-0007']);
  expect([...names].sort()).toEqual([...EXCEL].sort());
  await expect(t).not.toContainText(/QA|Suri|Rahul Kumar/);
  await p.goto('/crm/summary');
  const body = (await p.locator('main').innerText()).replace(/\s+/g, ' ');
  console.log('summary:', /STUDENTS \d+/.exec(body)?.[0], '·', /\d+ test record\(s\) excluded/.exec(body)?.[0]);
  await p.goto('/crm/students?test=0');
  console.log('students list:', await p.getByTestId('students-count').innerText());
});

test('the old QA student login no longer signs in', async ({ page: p }) => {
  const fam = path.join(process.cwd(), '.data', 'qa-family.json');
  const qa = existsSync(fam) ? JSON.parse(readFileSync(fam, 'utf8')) : null;
  test.skip(!qa, 'no QA file');
  for (const name of ['QA Test Student', 'Tejas Naidu']) {
    await p.goto('/app/login?as=student');
    await p.getByTestId('login-register').fill('BJC-2027-JEE-0001');
    await p.getByTestId('login-name').fill(name);
    await p.getByTestId('login-password').fill(qaStudentPassword(qa.otpCode));
    await p.getByRole('button', { name: 'Sign in' }).click();
    await expect(p.getByText('Register number, name or password is incorrect.')).toBeVisible({ timeout: 60_000 });
  }
});
