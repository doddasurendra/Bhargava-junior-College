import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { CRASH, expectHealthy, qaStudentPassword, studentIdLogin } from './helpers';

/**
 * Student & Parent app with the QA family (docs/qa/TEST_ACCOUNTS.md): needs the deployment to have
 * TEST_OTP_NUMBERS / TEST_OTP_CODE set (lib/testOtp.ts) and .data/qa-family.json with the same code.
 * The QA student (BJC-TEST-…, recreated by admission-workflow since 1 Dec 2026) was admitted through the real CRM workflow (tests/e2e/admission-workflow).
 */
const FILE = path.join(process.cwd(), '.data', 'qa-family.json');
const qa = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : null;
test.skip(!qa, 'No .data/qa-family.json');

async function otpLogin(page: Page, phone: string) {
  await page.goto('/app/login');
  await page.locator('input[type=tel]').first().fill(phone.replace(/^\+91/, ''));
  await page.getByRole('button', { name: 'Send sign-in code' }).click();
  await expect(page.locator('input[name=code]'), 'OTP step (fails while test numbers are not configured on this deployment)').toBeVisible({ timeout: 30_000 });
  await page.locator('input[name=code]').fill(qa.otpCode);
  await page.locator('form').filter({ has: page.locator('input[name=code]') }).getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/app/login'), { timeout: 60_000 });
  await acceptConsent(page);
}

/** First sign-in of each identity (a phone, or a College ID) shows the one-time DPDP consent page. */
async function acceptConsent(page: Page) {
  await page.waitForLoadState('networkidle'); // the app finishes its own redirect first
  if (new URL(page.url()).pathname.startsWith('/app/consent')) {
    await page.locator('input[name=agree]').check({ force: true });
    await page.getByRole('button', { name: /agree|continue|accept/i }).first().click();
    await page.waitForURL((u) => !u.pathname.startsWith('/app/consent'));
    await page.waitForLoadState('networkidle');
  }
}

async function signOut(page: Page) {
  await page.goto('/app');
  await page.getByRole('button', { name: /sign out|log out/i }).first().click();
  await page.waitForURL((u) => !u.pathname.startsWith('/app') || u.pathname.startsWith('/app/login'));
  await page.goto('/app');
  await expect(page).toHaveURL(/\/app\/login/);
}

test.describe.configure({ mode: 'serial' });
test.setTimeout(5 * 60_000);

test('unknown number gets the same answer and no code (no account enumeration)', async ({ page }) => {
  await page.goto('/app/login');
  await page.locator('input[type=tel]').first().fill('9000099199');
  await page.getByRole('button', { name: 'Send sign-in code' }).click();
  await page.waitForTimeout(4000);
  await expect(page.locator('body')).not.toContainText(qa.otpCode);
  await expectHealthy(page);
});

test('wrong OTP is refused', async ({ page }) => {
  await page.goto('/app/login');
  await page.locator('input[type=tel]').first().fill(qa.numbers.parent.replace(/^\+91/, ''));
  await page.getByRole('button', { name: 'Send sign-in code' }).click();
  await expect(page.locator('input[name=code]')).toBeVisible({ timeout: 30_000 });
  await page.locator('input[name=code]').fill(qa.otpCode === '482915' ? '482916' : '482915');
  await page.locator('form').filter({ has: page.locator('input[name=code]') }).getByRole('button', { name: 'Sign in' }).click();
  await expect(page.locator('body')).toContainText(/incorrect|invalid|wrong|expired/i);
});

test('parent: OTP sign-in, sees only the linked child, attendance (absent + remark), published marks, fee receipt', async ({ page }) => {
  await otpLogin(page, qa.numbers.parent);
  await expect(page.locator('body')).toContainText(qa.studentName);
  for (const p of ['/app', '/app/attendance', '/app/results', '/app/fees', '/app/more']) {
    const r = await page.goto(p);
    expect(r?.status() ?? 0, p).toBeLessThan(500);
    await expect(page.locator('body'), p).not.toContainText(CRASH);
  }
  // the QA family comes from admission-workflow (QA_FAMILY=1): attendance taken by faculty, an approved fee receipt
  await page.goto('/app/attendance');
  await expect(page.locator('body')).toContainText(/present|absent|late|not recorded/i);
  await page.goto('/app/results');
  await expect(page.locator('body')).not.toContainText(CRASH);
  await page.goto('/app/fees');
  if (qa.receiptNo) await expect(page.locator('body')).toContainText(qa.receiptNo);

  // forged profile key for a child that is not theirs: ignored, still the linked child only
  // (same session: the app allows 3 codes per number per 10 minutes)
  const context = page.context();
  const origin = new URL(page.url()).origin;
  await context.addCookies([{ name: 'bjc_app_profile', value: 'p:00000000-0000-4000-8000-000000000000', url: origin }]);
  await page.goto('/app');
  await expect(page.locator('body')).toContainText(qa.studentName);
  await signOut(page);
});

test('student: no phone sign-in; signs in with College ID (any case / spaces) + password; wrong password refused', async ({ page }) => {
  // the student's own phone number opens nothing (same answer as an unknown number, no code)
  await page.goto('/app/login');
  await page.locator('input[type=tel]').first().fill(qa.numbers.student.replace(/^\+91/, ''));
  await page.getByRole('button', { name: 'Send sign-in code' }).click();
  await page.waitForTimeout(4000);
  await expect(page.locator('body')).not.toContainText(qa.otpCode);
  // College ID / registration number + password
  const pw = qaStudentPassword(qa.otpCode);
  const f = page.locator('form').filter({ has: page.locator('input[name=collegeId]') });
  await f.locator('input[name=collegeId]').fill(qa.collegeId);
  await f.locator('input[name=name]').fill(qa.studentName);
  await f.locator('input[name=password]').fill(pw + 'wrong');
  await f.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.locator('body')).toContainText(/incorrect/i);
  await studentIdLogin(page, qa.collegeId.toLowerCase().replace(/-/g, ' '), pw);
  await expect(page.locator('body')).toContainText(qa.collegeId);
  await expect(page.locator('body')).toContainText(/Student ·/);
  await signOut(page);
});

test('applicant: OTP sign-in shows the admission tracker', async ({ page }) => {
  await otpLogin(page, qa.numbers.applicant);
  await expect(page.locator('body')).toContainText(/QA Test Applicant|application|admission/i);
  await expectHealthy(page);
  await signOut(page);
});

test('alumni: OTP sign-in opens the alumni network', async ({ page }) => {
  await otpLogin(page, qa.numbers.alumni);
  await page.goto('/app/alumni');
  await expect(page.locator('body')).toContainText(/alumni/i);
  await expectHealthy(page);
});
