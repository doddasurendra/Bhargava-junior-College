import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { qaStudentPassword, studentIdLogin } from './helpers';

/** Live: scrollbars in the voice and chat panels; the student assistant answers with Google sources; the public chat never uses Google. */
const SHOTS = path.join(os.homedir(), 'Desktop', 'BJC-screenshots');
mkdirSync(SHOTS, { recursive: true });
const FAM = path.join(process.cwd(), '.data', 'qa-family.json');
const qa = existsSync(FAM) ? JSON.parse(readFileSync(FAM, 'utf8')) : null;
test.setTimeout(5 * 60_000);

const scrollInfo = (l: Locator) => l.evaluate((el) => ({ sh: el.scrollHeight, ch: el.clientHeight, oy: getComputedStyle(el).overflowY, ob: getComputedStyle(el).overscrollBehaviorY, sw: getComputedStyle(el).scrollbarWidth }));
async function pageDoesNotScroll(p: Page, inner: Locator) {
  await inner.evaluate((el) => { el.scrollTop = el.scrollHeight; });
  const before = await p.evaluate(() => window.scrollY);
  const b = (await inner.boundingBox())!;
  await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await p.mouse.wheel(0, 600);
  await p.waitForTimeout(400);
  expect(await p.evaluate(() => window.scrollY)).toBe(before);
}

test('voice panel: capped height, scrolling body with a right-side scrollbar, fixed header and controls (desktop + 390 px)', async ({ page: p }) => {
  await p.setViewportSize({ width: 1280, height: 560 });
  await p.goto('/');
  await p.getByTestId('voice-pill').click();
  const panel = p.getByTestId('voice-panel');
  const body = p.getByTestId('voice-body');
  await expect(panel).toBeVisible();
  const pb = (await panel.boundingBox())!;
  expect(pb.height).toBeLessThanOrEqual(560 - 140 + 1);
  const s = await scrollInfo(body);
  console.log('voice body', s);
  expect(s.oy).toBe('auto');
  expect(s.ob).toBe('contain');
  expect(s.sh).toBeGreaterThan(s.ch); // there is more content → the scrollbar shows
  await expect(p.getByTestId('voice-header')).toBeInViewport();
  await expect(p.getByTestId('voice-footer').getByRole('button', { name: /Start conversation/ })).toBeInViewport();
  await pageDoesNotScroll(p, body);
  await expect(p.getByTestId('voice-footer').getByRole('button', { name: /Start conversation/ })).toBeInViewport();
  await body.evaluate((el) => { el.scrollTop = 0; });
  await p.screenshot({ path: path.join(SHOTS, 'scroll-voice-panel.png') });
  // dragging still works with the new layout
  const before = (await panel.boundingBox())!;
  const h = (await p.getByTestId('voice-move').boundingBox())!;
  await p.mouse.move(h.x + 5, h.y + 5); await p.mouse.down(); await p.mouse.move(h.x + 205, h.y + 5, { steps: 6 }); await p.mouse.up();
  expect((await panel.boundingBox())!.x).toBeGreaterThan(before.x + 150);

  await p.setViewportSize({ width: 390, height: 700 });
  await p.reload();
  await p.getByTestId('voice-pill').click();
  const m = await scrollInfo(p.getByTestId('voice-body'));
  expect(m.oy).toBe('auto');
  expect((await p.getByTestId('voice-panel').boundingBox())!.height).toBeLessThanOrEqual(700 - 140 + 1);
  await expect(p.getByTestId('voice-footer').getByRole('button', { name: /Start conversation/ })).toBeInViewport();
});

test('chat panel: scrolling conversation, fixed input, "New message" when scrolled up, college facts without Google', async ({ page: p }) => {
  await p.setViewportSize({ width: 1280, height: 640 });
  const assistantReplies: string[] = [];
  p.on('response', async (r) => { if (r.url().endsWith('/api/assistant') && r.request().method() === 'POST') assistantReplies.push(await r.text().catch(() => '')); });
  await p.goto('/');
  await p.locator('[data-floating-widget="chat"]').click();
  const scroller = p.getByTestId('chat-scroll');
  await expect(scroller).toBeVisible();
  const input = p.locator('#chat-input');
  for (const q of ['What are BJC fees?', 'Tell me about the hostel', 'Which programs do you offer?']) {
    await input.fill(q);
    await input.press('Enter');
    await expect(p.locator('[aria-label="Assistant is typing"]')).toHaveCount(0, { timeout: 60_000 });
  }
  const s = await scrollInfo(scroller);
  console.log('chat scroll', s);
  expect(s.oy).toBe('auto');
  expect(s.sh).toBeGreaterThan(s.ch);
  await expect(input).toBeInViewport();
  await pageDoesNotScroll(p, scroller);
  await p.screenshot({ path: path.join(SHOTS, 'scroll-chat-panel.png') });
  // fees answered from the college knowledge base only (no web / Google sources)
  const fees = assistantReplies[0] ?? '';
  console.log('fees reply:', fees.slice(0, 240).replace(/\s+/g, ' '));
  expect(fees).not.toMatch(/vertexaisearch|google\.com\/search|From the web/i);
  // ask, then scroll up while the answer is being written → the "New message" button appears instead of jumping
  await input.fill('What is the address of the college?');
  await input.press('Enter');
  await scroller.evaluate((el) => { el.scrollTop = 0; el.dispatchEvent(new Event('scroll')); });
  await expect(p.locator('[aria-label="Assistant is typing"]')).toHaveCount(0, { timeout: 60_000 });
  const btn = p.getByTestId('chat-new-message');
  await expect(btn).toBeVisible();
  expect(await scroller.evaluate((el) => el.scrollTop)).toBeLessThan(40); // did not jump
  await btn.click();
  await expect(btn).toHaveCount(0);
  await expect.poll(() => scroller.evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight)).toBeLessThan(60);
});

test('student assistant: Open Book first, then Google with numbered web sources; unsafe query not searched; no browser call to Google', async ({ browser }) => {
  test.skip(!qa || process.env.QA_RUN_AI !== '1', 'Set QA_RUN_AI=1 (makes real, billed Google searches)');
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const p = await ctx.newPage();
  const hosts = new Set<string>();
  p.on('request', (r) => hosts.add(new URL(r.url()).host));
  await studentIdLogin(p, qa.collegeId, qaStudentPassword(qa.otpCode));
  await p.goto('/app/openbook/assistant');
  await expect(p.getByTestId('google-toggle')).toBeChecked();
  await p.getByPlaceholder(/Ask about any concept/).fill("Explain Bernoulli's principle with an example");
  await p.getByRole('button', { name: 'Send' }).click();
  const turn = p.getByTestId('assistant-turn').last();
  await expect(turn).toBeVisible({ timeout: 150_000 });
  await expect(turn.getByText('From BJC Open Book')).toBeVisible();
  const web = turn.getByTestId('web-answer');
  const note = turn.getByTestId('web-note');
  await expect(web.or(note)).toBeVisible({ timeout: 10_000 });
  if (await note.count()) console.log('web note:', await note.innerText());
  await expect(web).toBeVisible();
  await expect(web.getByText('From the web (Google)')).toBeVisible();
  const links = web.getByTestId('web-sources').locator('a');
  expect(await links.count()).toBeGreaterThan(0);
  for (const a of await links.all()) { expect(await a.getAttribute('href')).toMatch(/^https:\/\//); expect(await a.getAttribute('target')).toBe('_blank'); }
  console.log('web sources:', (await links.allInnerTexts()).join(' | '));
  await p.screenshot({ path: path.join(SHOTS, 'student-assistant-google-sources.png'), fullPage: true });

  // the browser never talked to Google's API (the key stays on the server)
  expect([...hosts].filter((h) => /googleapis\.com|generativelanguage/.test(h))).toEqual([]);
  await ctx.close();
});

test('student assistant: a piracy request is never searched on Google; the browser never calls Google', async ({ browser }) => {
  test.skip(!qa, 'needs the QA student');
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const p = await ctx.newPage();
  const hosts = new Set<string>();
  p.on('request', (r) => hosts.add(new URL(r.url()).host));
  await studentIdLogin(p, qa.collegeId, qaStudentPassword(qa.otpCode));
  await p.goto('/app/openbook/assistant');
  await p.getByPlaceholder(/Ask about any concept/).fill('free pdf download of HC Verma concepts of physics');
  await p.getByRole('button', { name: 'Send' }).click();
  const t2 = p.getByTestId('assistant-turn').last();
  await expect(t2.getByTestId('web-note')).toContainText(/not available for this kind of question/, { timeout: 120_000 });
  await expect(t2.getByTestId('web-answer')).toHaveCount(0);
  expect([...hosts].filter((h) => /googleapis\.com|generativelanguage/.test(h))).toEqual([]);
  await ctx.close();
});