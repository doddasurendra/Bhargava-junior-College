import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { staffFor, staffLogin, studentIdLogin } from './helpers';

/**
 * Continues from an existing pending QA sign-up (no new sign-ups, so the hourly sign-up limit is not touched):
 * the pending student signs in (limited view) → the admin office imports the matching CSV row → the same sign-in
 * now shows the linked, active student → every QA sign-up and the imported QA record are marked Test → the Super
 * Admin deletes the test sign-ups. Env: PEND_CID (College ID) and PEND_TAG (the 4-character run tag).
 */
const FAM = path.join(process.cwd(), '.data', 'qa-family.json');
const qa = existsSync(FAM) ? JSON.parse(readFileSync(FAM, 'utf8')) : null;
const CID = process.env.PEND_CID ?? '';
const TAG = process.env.PEND_TAG ?? '';
test.skip(!qa || !CID || !TAG, 'Set PEND_CID and PEND_TAG');
test.setTimeout(6 * 60_000);
const SHOTS = path.join(os.homedir(), 'Desktop', 'BJC-screenshots');
mkdirSync(SHOTS, { recursive: true });
const NAME = `QA Pending ${TAG}`;

test('pending account → CSV import links it → active; QA data marked Test and cleaned up', async ({ browser }) => {
  const sc = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const s = await sc.newPage();
  await studentIdLogin(s, CID, `Qa-${TAG}-pass9`);
  await s.goto('/app');
  await expect(s.getByTestId('pending-banner')).toBeVisible();

  const oc = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  const o = await oc.newPage();
  await staffLogin(o, staffFor('admin_office'));
  await o.goto('/crm/students?view=import');
  const csv = `college_id,full_name,dob,gender,program,stay,guardian_name,guardian_phone\n${CID},${NAME},28/11/2010,male,iit-jee,day,QA Parent,${qa.numbers.parent.replace('+91', '')}\n`;
  await o.locator('input[name=file]').setInputFiles({ name: `qa-import-${TAG}.csv`, mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await o.getByRole('button', { name: 'Import' }).click();
  await expect(o.getByText(/Import done: 1 rows · 1 new · 1 pending sign-ups linked/)).toBeVisible({ timeout: 60_000 });
  await o.screenshot({ path: path.join(SHOTS, 'task2-import-report.png'), fullPage: true });

  await s.goto('/app');
  await expect(s.getByTestId('pending-banner')).toHaveCount(0);
  await expect(s.getByText(CID).first()).toBeVisible();
  await expect(s.getByTestId('verified-notice')).toBeVisible();
  await s.screenshot({ path: path.join(SHOTS, 'task2-linked-after-import.png'), fullPage: true });
  await sc.close();

  // clean-up: every QA sign-up and the imported QA record → Test; Super Admin deletes the test sign-ups
  await o.goto('/crm/students?view=test');
  const qaRows = o.locator('label', { hasText: /QA (Pending|Conflict) /i }).locator('input[name=pendingIds]');
  const n = await qaRows.count();
  for (let i = 0; i < n; i++) await qaRows.nth(i).check();
  await o.locator('label', { hasText: CID }).locator('input[name=studentIds]').check();
  await o.getByRole('button', { name: 'Mark selected as test' }).click();
  await expect(o.getByText(new RegExp(`${n + 1} record\\(s\\) marked as test`))).toBeVisible({ timeout: 30_000 });
  await oc.close();

  const ac = await browser.newContext();
  const a = await ac.newPage();
  await staffLogin(a, staffFor('super_admin'));
  await a.goto('/crm/students?view=test');
  await a.locator('input[name=confirm]').fill('DELETE');
  await a.getByRole('button', { name: /Delete \d+ test record/ }).click();
  await expect(a.getByTestId('last-cleanup')).toBeVisible({ timeout: 60_000 });
  await ac.close();
});
