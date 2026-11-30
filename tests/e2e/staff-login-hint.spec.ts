import { expect, test } from '@playwright/test';
import { staffFor, staffLogin } from './helpers';
test('staff sign-in: Register Number gets a clear message; staff email works', async ({ page: p }) => {
  await p.goto('/crm/login');
  await p.getByTestId('staff-email').fill('BJC-2027-JEE-0007');
  await p.locator('input[name=password]').fill('anything-123');
  await p.getByRole('button', { name: 'Sign in' }).click();
  await expect(p.getByText(/This is a student Register Number/)).toBeVisible({ timeout: 60_000 });
  await staffLogin(p, staffFor('admission_office'));
  await p.goto('/crm/students');
  await expect(p.getByTestId('students-table')).toBeVisible();
});
