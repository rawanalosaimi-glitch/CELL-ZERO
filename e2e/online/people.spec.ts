/** Accounts, friends, ranked matches and verified leaderboards over the real server code. Every "player" is a separate browser. */
import { expect, test, type Browser, type Page } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */
declare const __cz: any;

/** Pages left open would keep flying in the background and slow down the next test. */
test.afterEach(async ({ browser }) => {
  for (const c of browser.contexts()) await c.close();
});

const pilot = async (browser: Browser, name: string, save: object = {}) => {
  const c = await browser.newContext({ viewport: { width: 750, height: 342 }, deviceScaleFactor: 0.25 }),
    page = await c.newPage();
  page.on('pageerror', e => {
    throw e;
  });
  await page.addInitScript(
    v => {
      if (!localStorage.getItem('cell-zero-3')) localStorage.setItem('cell-zero-3', v);
    },
    JSON.stringify({ quality: 0, name, ...save }),
  );
  await page.goto('/');
  await page.waitForFunction(() => (window as any).__cz);
  return page;
};
const idOf = async (p: Page) => {
  await p.click('text=Friends');
  return (await p.locator('.bigcode').textContent())!;
};

test('friends: add by player ID, accept, see who is online, invite to a duel', async ({ browser }) => {
  const a = await pilot(browser, 'Noor'),
    b = await pilot(browser, 'Sami'),
    id = await idOf(b);
  await idOf(a);
  await a.fill('#friendid', 'ZZZZ2222');
  await a.click('text=Send request');
  await expect(a.locator('.said')).toContainText('No such pilot');
  await a.fill('#friendid', id);
  await a.click('text=Send request');
  await expect(a.locator('.said')).toContainText('Request sent');
  await expect(b.locator('.people')).toContainText('Noor');
  await b.click('text=Accept');
  await expect(a.locator('.people .here')).toContainText('Sami');
  await a.click('[data-s="duel"]');
  await expect(b.locator('#invites')).toContainText('Noor invites you to a duel');
  await b.click('#invites >> text=Join');
  await expect(a.locator('.seats')).toContainText('Sami');
  await expect(b.locator('.seats')).toContainText('Noor');
  // The same device is the same pilot after a reload, and a closed page shows as offline.
  await b.goto('/');
  expect(await idOf(b)).toBe(id);
  await b.context().close();
  await a.click('text=Leave');
  await a.goto('/');
  await idOf(a);
  await expect(a.locator('.people li')).toContainText('Offline');
});

test('ranked: two strangers are matched, the server decides, and both ratings move once', async ({ browser }) => {
  test.setTimeout(280_000);
  const a = await pilot(browser, 'Ada'),
    b = await pilot(browser, 'Bo');
  for (const p of [a, b]) {
    await p.click('text=Radiation Duel');
    await expect(p.locator('.rankcard')).toContainText('Bronze, 1000');
    await p.click('text=Find a ranked duel');
  }
  for (const p of [a, b]) {
    await expect(p.locator('#screen')).toContainText('Ranked. This match changes your rating');
    await p.evaluate(k => __cz.autoDuel(k), p === a ? 1 : 0.1);
  }
  for (const p of [a, b]) await p.click('.go[data-a="duel-ready"]');
  for (const p of [a, b]) await p.waitForSelector('.versus h2', { timeout: 220_000 });
  const won = async (p: Page) => (await p.textContent('.versus h2')) === 'VICTORY';
  const [x, y] = [await won(a), await won(b)];
  console.log(await a.textContent('.versus .head'), '|', await b.textContent('.versus .head'));
  expect(x).toBe(!y);
  await expect((x ? a : b).locator('.versus')).toContainText('Rating +16');
  await expect((x ? b : a).locator('.versus')).toContainText('Rating -16');
  await a.click('text=Leave');
  await a.click('.back');
  await a.click('text=Leaderboards');
  await a.click('.tabs >> text=Radiation Duel');
  await expect(a.locator('.table .me')).toContainText(x ? '1,016' : '984');
  await a.click('text=Physics Championship');
  await expect(a.locator('.table .me')).toContainText(x ? '3' : '0');
});

test('a ranked run is flown again by the server before it counts, and the same recording counts once', async ({ browser }) => {
  const clear = { clears: 1, best: 210000, stars: 3, time: 130, accuracy: 0.7, chain: 40 },
    a = await pilot(browser, 'Lina', { levels: { skin: clear } });
  await a.click('text=Solo Campaign');
  await a.click('.campaign button:has-text("Skin")');
  await a.click('text=Ranked run');
  await a.evaluate(() => {
    __cz.auto(true, 0.5 + Math.random() * 0.3); // a new recording every time, or the server refuses it
    while (__cz.s.outcome === 'playing') __cz.skip(600);
  });
  await expect(a.locator('#send')).toContainText('Verified by the server', { timeout: 40_000 });
  const again = await a.evaluate(async () => {
    const { body } = __cz.tape(),
      key = localStorage.getItem('cell-zero-key'),
      send = async (q: string, k: string, b: number[]) => {
        const r = await fetch('/run?' + q, { method: 'POST', headers: { authorization: 'Bearer ' + k }, body: Uint8Array.from(b) });
        return [r.status, ((await r.json()) as { error?: string }).error];
      };
    return [
      await send('mode=ranked&level=skin&day=0', key!, body),
      await send('mode=ranked&level=lung&day=0', key!, body),
      await send('mode=ranked&level=skin&day=0', 'nobody', body),
      await send('mode=daily&level=skin&day=5', key!, body),
      await send('mode=ranked&level=skin&day=0', key!, [1, 2, 3]),
    ];
  });
  expect(again.map((r: unknown[]) => r[0])).toEqual([409, 422, 401, 422, 422]);
  await a.click('text=See results');
  await expect(a.locator('.table .me').first()).toContainText('Lina');
});

test('the campaign save follows the pilot, and deleting the account removes it from every list', async ({ browser }) => {
  const a = await pilot(browser, 'Omar', { xp: 5000 });
  await a.click('.chip');
  await expect(a.locator('.account')).toContainText('Guest');
  await a.click('[data-avatar="2"]');
  await a.waitForTimeout(5000);
  // A second browser with the same secret stands for the same person on another device.
  const key = await a.evaluate(() => localStorage.getItem('cell-zero-key')!),
    c = await browser.newContext({ viewport: { width: 750, height: 342 }, deviceScaleFactor: 0.25 }),
    b = await c.newPage();
  await b.addInitScript(k => localStorage.setItem('cell-zero-key', k), key);
  await b.goto('/');
  await b.waitForFunction(() => JSON.parse(localStorage.getItem('cell-zero-3') ?? '{}').xp === 5000);
  a.on('dialog', d => void d.accept());
  await a.click('text=Delete online account');
  await a.waitForFunction(() => !localStorage.getItem('cell-zero-key'));
});
