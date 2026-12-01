import os from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';

/** "What makes Bhargava different?" now has 10 points. QA_RUN_WHY=1 npx playwright test tests/e2e/why-bhargava-10.spec.ts --workers=1 */
test.skip(process.env.QA_RUN_WHY !== '1', 'Set QA_RUN_WHY=1');
const SHOTS = path.join(os.homedir(), 'Desktop', 'BJC-screenshots');

test('home: 10 cards, two even rows of 5 on desktop; 09 and 10 link to their pages', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto('/');
  const cards = page.getByTestId('different-cards').locator('li');
  await expect(cards).toHaveCount(10);
  const tops = await cards.evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
  expect(new Set(tops).size).toBe(2);
  expect(tops.slice(0, 5).every((t) => t === tops[0]) && tops.slice(5).every((t) => t === tops[5])).toBe(true);
  await expect(cards.nth(8)).toContainText('09');
  await expect(cards.nth(8)).toContainText('Knowledge Base');
  await expect(cards.nth(8).locator('a')).toHaveAttribute('href', '/knowledge-base');
  await expect(cards.nth(9)).toContainText('Open Book – AI Digital Library');
  await expect(cards.nth(9).locator('a')).toHaveAttribute('href', '/open-book');
  await expect(cards.nth(0).locator('a')).toHaveAttribute('href', '/why-bhargava#different');
  await page.getByTestId('different-cards').scrollIntoViewIfNeeded();
  await page.locator('#why-bhargava').screenshot({ path: path.join(SHOTS, 'home-different-10.png') });
  await cards.nth(8).locator('a').click();
  await page.waitForURL(/\/knowledge-base/);
  await page.goto('/');
  await cards.nth(9).locator('a').click();
  await page.waitForURL(/\/open-book/);
});

test('home at 390 px: one card per row, no sideways scroll', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const cards = page.getByTestId('different-cards').locator('li');
  const lefts = await cards.evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().left)));
  expect(new Set(lefts).size).toBe(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  await page.locator('#why-bhargava').screenshot({ path: path.join(SHOTS, 'home-different-10-390.png') });
});

test('/why-bhargava: sections 09 and 10 with anchors', async ({ page }) => {
  await page.goto('/why-bhargava#knowledge-base');
  await expect(page.locator('#knowledge-base')).toContainText('09');
  await expect(page.locator('#knowledge-base')).toContainText('the source shown for every answer');
  await expect(page.locator('#open-book')).toContainText('10');
  await expect(page.locator('#open-book a')).toHaveAttribute('href', '/open-book');
  await page.locator('#knowledge-base').screenshot({ path: path.join(SHOTS, 'why-bhargava-09.png') });
});

for (const [lang, kb, ob] of [['te', 'నాలెడ్జ్ బేస్', 'ఓపెన్ బుక్'], ['hi', 'नॉलेज बेस', 'ओपन बुक']] as const) {
  test(`home in ${lang}: 09 and 10 translated`, async ({ page, context }) => {
    await context.addCookies([{ name: 'bjc_lang', value: lang, url: test.info().project.use.baseURL ?? 'https://bhargava-junior-college.vercel.app' }]);
    await page.goto('/');
    const cards = page.getByTestId('different-cards').locator('li');
    await expect(cards.nth(8)).toContainText(kb);
    await expect(cards.nth(9)).toContainText(ob);
    await page.locator('#why-bhargava').screenshot({ path: path.join(SHOTS, `home-different-10-${lang}.png`) });
  });
}
