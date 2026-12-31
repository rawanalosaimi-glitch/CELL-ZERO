/** What a judge sees: a new browser, no account, no sign-in, and the game exactly as it is served, without test hooks. */
import { expect, test } from '@playwright/test';
import { SITE } from './site';

test('a visitor plays at once, without signing in', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(SITE);
  await page.click('.play', { timeout: 60_000 });
  await expect(page.locator('#screen')).not.toContainText(/sign in|log in|password/i);
  for (let k = 0; k < 6 && !(await page.locator('#bpause').isVisible()); k++) {
    await page.locator('.go:visible').first().click({ timeout: 8000 });
    await page.waitForTimeout(1500);
  }
  await expect(page.locator('#bpause')).toBeVisible();
  const score = page.locator('#score');
  await page.mouse.move(480, 250);
  await page.mouse.down();
  await expect(async () => {
    await page.mouse.move(300 + Math.random() * 360, 150 + Math.random() * 200);
    expect(Number((await score.textContent())!.replace(/\D/g, ''))).toBeGreaterThan(0);
  }).toPass({ timeout: 90_000 });
  expect(errors).toEqual([]);
});
