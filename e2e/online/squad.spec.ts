/** A co-op mission between separate browsers over the real server code. Scripted test pilots press the buttons; every connection is real. */
import { diary, expect, test, tidy, type Browser, type Page } from './site';
/* eslint-disable @typescript-eslint/no-explicit-any */
declare const __cz: any;

test.afterEach(({ browser }) => tidy(browser));

const clear = { clears: 1, best: 210000, stars: 1, time: 130, accuracy: 0.7, chain: 40 };
const pilot = async (browser: Browser, name: string, path = '/') => {
  const c = await browser.newContext({ viewport: { width: 750, height: 342 }, deviceScaleFactor: 0.25 }),
    p = await c.newPage();
  p.on('pageerror', e => {
    throw e;
  });
  await p.addInitScript(
    v => localStorage.getItem('cell-zero-3') || localStorage.setItem('cell-zero-3', v),
    JSON.stringify({ quality: 0, name: 'QA ' + name, levels: { skin: clear }, arms: [2, 1, 1, 1] }),
  );
  await p.goto(path);
  await p.waitForFunction(() => (window as any).__cz);
  return p;
};
const squad = async (browser: Browser, n: number) => {
  const a = await pilot(browser, 'Noor');
  await a.click('text=Squad Campaign');
  await a.waitForTimeout(500);
  await a.click('text=Open a squad room');
  const code = (await a.locator('.bigcode').textContent())!,
    crew = [a];
  for (let k = 1; k < n; k++) {
    const p = await pilot(browser, ['', 'Sami', 'Lina', 'Omar'][k], '/?squad=' + code);
    await p.waitForTimeout(500);
    await p.click('text=Join squad');
    crew.push(p);
  }
  await expect(a.locator('.crewlist li:not(.free)')).toHaveCount(n);
  return { crew, code };
};
const fly = (p: Page, skill: number) => p.evaluate(k => __cz.auto(true, k), skill);
const go = async (crew: Page[]) => {
  for (const p of crew) await p.click('.go[data-a="squad-ready"]');
  for (const p of crew) await p.waitForFunction(() => __cz.mode === 'play');
};

const look = () => {
  const q = __cz.squad,
    z = q?.sure;
  return {
    sure: z?.tick,
    ahead: q?.ahead?.tick,
    lead: q?.lead,
    lost: q?.lost,
    phase: q?.phase,
    out: z?.outcome,
    section: z?.section,
    boss: z?.boss && [z.boss.phase, Math.round(z.boss.hp)],
    score: z?.score,
    crew: z?.crew?.map((c: any) => [c.down ?? c.hull, c.shots]),
  };
};

test('three pilots fly one mission: same world, same result, a score from the server', async ({ browser }) => {
  test.setTimeout(290_000);
  const { crew, code } = await squad(browser, 3),
    late = await pilot(browser, 'Late', '/?squad=' + code);
  for (const p of crew) await fly(p, 0.9);
  await go(crew);
  await late.waitForTimeout(500);
  await late.click('text=Join squad');
  await expect(late.locator('.bad')).toContainText('already started');
  await late.context().close();
  await crew[0].waitForFunction(() => __cz.squad.sure.tick > 1200, null, { timeout: 90_000 });
  // The same tick is the same world everywhere.
  const at = await Promise.all(crew.map(p => p.evaluate(() => [__cz.squad.sure.tick, __cz.squad.sure.score])));
  console.log(JSON.stringify(at));
  await expect(crew[0].locator('#crew > div')).toHaveCount(3);
  const log = diary({ a: crew[0], b: crew[1], c: crew[2] }, look);
  await log.around(async () => {
    for (const p of crew) await p.waitForSelector('.crewres', { timeout: 230_000 });
  });
  const all = await Promise.all(crew.map(p => p.evaluate(() => __cz.squad.result)));
  console.log(JSON.stringify(all[0]));
  expect(all[1]).toEqual(all[0]);
  expect(all[2]).toEqual(all[0]);
  expect(all[0].crew.every((c: any) => c.shots > 50)).toBe(true);
  await expect(crew[0].locator('.head')).toContainText('Squad rank +');
});
test('one line breaks and one page reloads in the middle, and the squad flies on together', async ({ browser }) => {
  test.setTimeout(290_000);
  const { crew, code } = await squad(browser, 2),
    [a, b] = crew;
  for (const p of crew) await fly(p, 0.9);
  await go(crew);
  const log = diary({ a, b }, look);
  await log.around(async () => {
    await a.waitForFunction(() => __cz.squad.sure.tick > 400, null, { timeout: 60_000 });
    await a.context().setOffline(true);
    await a.evaluate(() => __cz.squad.ws.close());
    await a.waitForFunction(() => __cz.squad.lost);
    await a.waitForTimeout(3000);
    expect(await b.evaluate(() => __cz.squad.seats[0].here)).toBe(false);
    const t = await b.evaluate(() => __cz.squad.sure.tick);
    await b.waitForTimeout(1500);
    expect(await b.evaluate(() => __cz.squad.sure.tick)).toBeGreaterThan(t + 30); // nobody has to wait
    await a.context().setOffline(false);
    await a.waitForFunction(() => !__cz.squad.lost && !__cz.squad.blind);
    log.note('b reloads');
    await b.goto('/?squad=' + code);
    await b.waitForFunction(() => (window as any).__cz);
    await fly(b, 0.9);
    await b.waitForTimeout(500);
    await b.click('text=Join squad');
    await b.waitForFunction(() => __cz.mode === 'play' && __cz.squad.sure.tick > 600);
    for (const p of crew) await p.waitForSelector('.crewres', { timeout: 200_000 });
    const [x, y] = await Promise.all(crew.map(p => p.evaluate(() => __cz.squad.result)));
    expect(x).toEqual(y);
  });
});
