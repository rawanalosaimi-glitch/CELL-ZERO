/** Radiation Duel over the real server code, running in Cloudflare's own runtime on this machine. Two separate browsers. */
import { diary, expect, SITE, test, tidy, type Browser, type Page } from './site';
import { Hands, play } from '../hands';
/* eslint-disable @typescript-eslint/no-explicit-any */
declare const __cz: any;

test.afterEach(({ browser }) => tidy(browser));

const pilot = async (browser: Browser, name: string, url = '/') => {
  const c = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 750, height: 342 }, deviceScaleFactor: 0.25 }),
    page = await c.newPage();
  page.on('pageerror', e => {
    throw e;
  });
  await page.addInitScript(n => {
    if (!localStorage.getItem('cell-zero-3')) localStorage.setItem('cell-zero-3', JSON.stringify({ quality: 0, name: 'QA ' + n }));
  }, name);
  await page.goto(url);
  await page.waitForFunction(() => (window as any).__cz);
  return page;
};
/** Noor invites, Sami opens the link. Both are in the lobby afterwards. */
const pair = async (browser: Browser) => {
  const a = await pilot(browser, 'Noor');
  await a.tap('text=Radiation Duel');
  await a.tap('text=Invite a friend');
  const code = (await a.textContent('.bigcode'))!;
  const b = await pilot(browser, 'Sami', '/?duel=' + code);
  await b.tap('text=Join duel');
  await expect(a.locator('.seats')).toContainText('Sami');
  await expect(b.locator('.seats')).toContainText('Noor');
  return { a, b, code };
};
const auto = (p: Page, skill: number) => p.evaluate(k => __cz.autoDuel(k), skill);
const ready = async (...ps: Page[]) => {
  for (const p of ps) await p.tap('.go[data-a="duel-ready"]');
  for (const p of ps) await p.waitForFunction(() => __cz.mode === 'play');
};
const result = async (p: Page) => {
  await p.waitForSelector('.versus h2', { timeout: 200_000 });
  return p.evaluate(() => {
    const d = __cz.duel;
    return { title: document.querySelector('.versus h2')!.textContent, me: d.me, result: d.result, flown: __cz.check(), rounds: d.round };
  });
};

test('two thumbs against a second browser: same tumor, live scores, one verdict, rematch', async ({ browser }) => {
  test.setTimeout(270_000);
  const { a, b } = await pair(browser);
  await auto(b, 0.4);
  await ready(a, b);
  expect(await a.evaluate(() => __cz.duel.seed)).toBe(await b.evaluate(() => __cz.duel.seed));
  const live: number[] = [];
  const timer = setInterval(
    () =>
      void a
        .evaluate(() => __cz.duel?.rival?.total ?? 0)
        .then(
          v => live.push(v),
          () => 0,
        ),
    3000,
  );
  await play(a, await Hands.on(a), true);
  clearInterval(timer);
  const [x, y] = await Promise.all([result(a), result(b)]);
  console.log(JSON.stringify(x.result.tallies.map((t: any) => [t.total, t.won, t.why, t.ticks])), x.title, y.title);
  expect(x.result).toEqual(y.result);
  expect(x.result.quit).toBe(-1);
  expect([x.title, y.title].sort()).toEqual(['DEFEAT', 'VICTORY']);
  expect(new Set(live).size).toBeGreaterThan(8); // the rival's score kept moving while the match ran
  await a.tap('text=Rematch');
  await expect(b.locator('.head')).toContainText('Noor wants a rematch');
  await b.tap('text=Rematch');
  for (const p of [a, b]) await p.waitForFunction(() => __cz.mode === 'play' && __cz.duel.round === 2);
});
test('one pilot loses the connection, the other is gone for 36 seconds, and the match still ends correctly', async ({ browser }) => {
  test.setTimeout(270_000);
  const { a, b } = await pair(browser);
  await auto(a, 1);
  await auto(b, 0.4);
  await ready(a, b);
  const log = diary({ a, b }, () => {
    const d = __cz.duel;
    return { tick: __cz.s.tick, sent: d?.sent.length, rival: d?.rival?.have, lost: d?.lost, phase: d?.phase, out: __cz.s.outcome };
  });
  await log.around(async () => {
    await a.waitForFunction(() => __cz.s.tick > 900, null, { timeout: 60_000 });
    await a.context().setOffline(true);
    await a.evaluate(() => __cz.duel.ws.close());
    await a.waitForFunction(() => __cz.duel.lost);
    await b.waitForFunction(() => document.getElementById('vrival')!.textContent!.includes('connection lost'));
    await a.waitForTimeout(4000);
    const before = await a.evaluate(() => __cz.s.tick);
    await a.context().setOffline(false);
    await a.waitForFunction(() => !__cz.duel.lost);
    expect(before).toBeGreaterThan(1050); // the ship kept flying while offline
    const had = await b.evaluate(() => __cz.s.tick);
    log.note('b reloads');
    const left = Date.now();
    await b.reload();
    await b.waitForFunction(() => (window as any).__cz);
    await auto(b, 0.4);
    await b.waitForTimeout(Math.max(0, 36_000 - (Date.now() - left))); // longer than 30 s: the rival is still flying, so the seat is kept
    await b.tap('text=Join duel');
    await b.waitForFunction(() => __cz.mode === 'play');
    expect(await b.evaluate(() => __cz.s.tick)).toBeGreaterThan(had - 60);
    const [x, y] = await Promise.all([result(a), result(b)]);
    console.log(JSON.stringify(x.result.tallies.map((t: any) => [t.total, t.won, t.why, t.ticks])), x.title, y.title);
    expect(x.result).toEqual(y.result);
    expect(x.result.quit).toBe(-1);
    expect([x.title, y.title].sort()).toEqual(['DEFEAT', 'VICTORY']);
  });
});
test('leaving gives the other pilot the win at once', async ({ browser }) => {
  const { a, b } = await pair(browser);
  await ready(a, b);
  await a.waitForFunction(() => __cz.s.tick > 60, null, { timeout: 30_000 });
  await a.tap('#bpause');
  await expect(a.locator('h2')).toHaveText('The duel goes on');
  const t = await a.evaluate(() => __cz.s.tick);
  await a.waitForTimeout(1500);
  expect(await a.evaluate(() => __cz.s.tick)).toBeGreaterThan(t + 40); // no pausing a duel
  await a.tap('text=Leave and lose');
  expect((await result(b)).title).toBe('VICTORY');
  await expect(b.locator('.head')).toContainText('Noor left the duel');
});
test('expired invitations, a third pilot, other websites and forged messages are refused', async ({ browser, request }) => {
  const lost = await pilot(browser, 'Late', '/?duel=ZZZZZ9');
  await lost.tap('text=Join duel');
  await expect(lost.locator('.bad')).toContainText('does not exist or has expired');
  const { a, b, code } = await pair(browser);
  const third = await pilot(browser, 'Third', '/?duel=' + code);
  await third.tap('text=Join duel');
  await expect(third.locator('.bad')).toContainText('Two pilots are already');
  expect((await request.get('/duel/' + code)).status()).toBe(403); // no origin at all
  expect((await request.get('/duel/' + code, { headers: { origin: SITE } })).status()).toBe(426);
  const other = await browser.newPage();
  await other.goto('about:blank');
  const talk = (page: Page, send: string[] | 'bytes') =>
    page.evaluate(
      ([u, m]) =>
        new Promise<string>(done => {
          const w = new WebSocket(u as string);
          w.onopen = () => {
            if (m === 'bytes') w.send(new Uint8Array(12));
            else for (const x of m as string[]) w.send(x);
          };
          w.onmessage = e => JSON.parse(e.data).t === 'no' && done(JSON.parse(e.data).why);
          w.onclose = () => done('closed');
          setTimeout(() => done('ACCEPTED'), 4000);
        }),
      [`${SITE.replace(/^http/, 'ws')}/duel/${code}`, send] as const,
    );
  expect(await talk(other, ['{"t":"ready","on":true}'])).toBe('closed'); // another origin never gets in
  expect(await talk(third, ['{"t":"ready","on":true}'])).toBe('say hello first');
  expect(await talk(third, 'bytes')).toBe('say hello first');
  expect(await talk(third, ['not json'])).toBe('bad message');
  expect(await talk(third, ['{"t":"hello","id":"1"}'])).toBe('bad message');
  await expect(a.locator('.seats')).toContainText('Sami'); // the two real pilots were not disturbed
  await expect(b.locator('.seats')).toContainText('Noor');
});
