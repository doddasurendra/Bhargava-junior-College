import { expect, test } from '@playwright/test';
import { staffFor, staffLogin } from './helpers';

/** Super Admin only: deletes sign-ups and accounts already marked Test (student records are never deleted). */
test.skip(process.env.QA_RUN_CLEANUP !== '1', 'Set QA_RUN_CLEANUP=1');
test.setTimeout(3 * 60_000);
test('Super Admin deletes test sign-ups; the admin office cannot', async ({ browser }) => {
  const o = await (await browser.newContext()).newPage();
  await staffLogin(o, staffFor('admin_office'));
  await o.goto('/crm/students?view=test');
  await expect(o.getByText(/Only the Super Admin can delete test sign-ups/)).toBeVisible();
  const a = await (await browser.newContext()).newPage();
  await staffLogin(a, staffFor('super_admin'));
  await a.goto('/crm/students?view=test');
  console.log('preview:', (await a.getByText(/Will delete \d+ sign-up/).innerText()).slice(0, 160));
  await a.locator('input[name=confirm]').fill('DELETE');
  await a.getByRole('button', { name: /Delete \d+ test record/ }).click();
  await expect(a.getByTestId('last-cleanup')).toBeVisible({ timeout: 60_000 });
  console.log('result:', await a.getByTestId('last-cleanup').innerText());
});
