import { expect, test, type Page } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */
declare const __cz: any;
const KEY = 'cell-zero-3',
  errors = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  const e: string[] = [];
  errors.set(page, e);
  page.on('pageerror', x => e.push(x.message));
  page.on('console', m => {
    if (m.type() === 'error') e.push(m.text());
  });
});
test.afterEach(({ page }) => {
  expect(errors.get(page)).toEqual([]);
});

// These machines have no GPU, so the suite uses the game's own Low picture setting.
/** Every weapon found so far at a power that opens the next mission. */
const armed = { credits: 0, arms: [2, 2, 3, 2] };
const clear = { clears: 1, best: 210000, stars: 3, time: 130, accuracy: 0.7, chain: 40 };
const open = async (page: Page, save: object = {}) => {
  await page.addInitScript(
    ([k, v]) => {
      if (!localStorage.getItem(k)) localStorage.setItem(k, v);
    },
    [KEY, JSON.stringify({ quality: 0, ...save })],
  );
  await page.goto('/');
  await page.waitForFunction(() => (window as any).__cz);
};
const saved = (page: Page) => page.evaluate(k => JSON.parse(localStorage.getItem(k)!), KEY);
const launch = async (page: Page, organ: string) => {
  await page.click('text=Solo Campaign');
  await page.click(`.campaign button:has-text("${organ}")`);
  await page.click('.dock >> text=Launch');
  await expect(page.locator('body')).toHaveClass(/playing/);
};
/** A scripted pilot flies the level that the menus opened, start to finish, through the same rules as a person. */
const fly = async (page: Page, skill = 1) => {
  const outcome = await page.evaluate(k => {
    __cz.auto(true, k);
    while (__cz.s.outcome === 'playing') __cz.skip(600);
    return __cz.s.outcome as string;
  }, skill);
  await page.waitForFunction(() => __cz.mode === 'won' || __cz.mode === 'lost'); // the result is saved with the next picture
  return outcome;
};

test('winning opens the next level, and progress survives a refresh', async ({ page }) => {
  await open(page);
  await page.click('text=Solo Campaign');
  await expect(page.locator('.campaign li.open')).toHaveCount(1);
  await expect(page.locator('.campaign li.locked')).toHaveCount(4);
  await expect(page.locator('.campaign li.planned')).toHaveCount(3);
  await expect(page.locator('.campaign li.planned button')).toHaveCount(0);
  await page.click('.campaign li.open button');
  await page.click('.dock >> text=Launch');
  expect(await fly(page)).toBe('won');
  await expect(page.locator('text=LEVEL COMPLETE!')).toBeVisible();
  await expect(page.locator('text=Congratulations, Commander!')).toBeVisible();
  await expect(page.locator('.sum .star.on')).toHaveCount((await saved(page)).levels.skin.stars);
  await expect(page.locator('.payout')).toContainText('First victory');
  await expect(page.locator('.side')).toContainText('Weapon found');
  await expect(page.locator('.side')).toContainText('HELIOS at 2,000 RPS');
  const s = await saved(page);
  await expect(page.locator('.total')).toHaveText(s.levels.skin.best.toLocaleString('en-US'));
  await page.reload();
  await page.waitForFunction(() => (window as any).__cz);
  await expect(page.locator('.next')).toContainText('Lung: Breathless');
  await page.click('text=Solo Campaign');
  await expect(page.locator('.campaign li.done')).toHaveCount(1);
  await expect(page.locator('.campaign li.power')).toContainText('Needs HELIOS 2,000. You have 1,000');
  await expect(page.locator('.campaign li.locked').first()).toContainText('Brain');
});
test('a new player earns, upgrades and opens every mission, all through the menus', async ({ page }) => {
  await open(page);
  await launch(page, 'Skin');
  await fly(page);
  // Lung asks for more power than the ship has, so the way on leads through the Lab.
  await page.click('.row >> text=Radiation Lab');
  await expect(page.locator('.sheet h3')).toHaveText('HELIOS');
  await page.click('.sheet >> text=Upgrade');
  await expect(page.locator('.rps')).toContainText('2,000');
  await page.click('.back');
  await expect(page.locator('.next')).toContainText('You have 2,000');
  await page.click('.modes .play');
  await expect(page.locator('h2')).toHaveText('Level 2: Breathless');
  await page.click('.dock >> text=Launch');
  expect(await fly(page)).toBe('won');
  await expect(page.locator('.side')).toContainText('BRAGG at 5,000 RPS');
  await page.click('.row >> text=Radiation Lab');
  for (let i = 0; i < 2; i++) await page.click('.sheet >> text=Upgrade');
  await page.click('.back');
  await page.click('.modes .play');
  await expect(page.locator('h2')).toHaveText('Level 3: Neural War');
  await page.click('.dock >> text=Launch');
  expect(await fly(page)).toBe('won');
  const p = await saved(page);
  expect(Object.keys(p.levels)).toEqual(['skin', 'lung', 'brain']);
  expect(p.arms).toEqual([2, 1, 3, 1]);
  await expect(page.locator('.side')).toContainText('HADRON at 4,000 RPS');
});
test('a mission without the power says what is missing and how to get it, and does not launch', async ({ page }) => {
  await open(page, { levels: { skin: clear, lung: clear }, credits: 100, arms: [2, 1, 2, 1] });
  await page.click('text=Solo Campaign');
  await page.click('.campaign li.power button');
  await expect(page.locator('.lack')).toContainText('BRAGG is 1,500 RPS short');
  await expect(page.locator('.lack')).toContainText('2,500');
  await expect(page.locator('.tips button')).toHaveCount(3);
  await expect(page.locator('.dock >> text=Launch')).toHaveCount(0);
  await page.click('.dock >> text=Radiation Lab');
  await expect(page.locator('.sheet h3')).toHaveText('BRAGG');
  await expect(page.locator('.sheet >> text=Upgrade')).toBeDisabled();
  await expect(page.locator('.sheet')).toContainText('2,400 credits missing');
  expect(await page.evaluate(() => __cz.launch(2))).toBe(false);
});
test('flight school runs to its end, pays once, and leads to the first mission', async ({ page }) => {
  await open(page);
  await page.click('.modes .play');
  await page.click('text=Flight school');
  expect(await fly(page)).toBe('won');
  await expect(page.locator('.drill')).toContainText('400');
  expect((await saved(page)).credits).toBe(400);
  await page.click('text=Again');
  await fly(page);
  await expect(page.locator('.drill')).toContainText('Nothing here counts');
  expect((await saved(page)).credits).toBe(400);
});
test('locked and unfinished levels cannot be opened, even by editing the page or the save', async ({ page }) => {
  await open(page, { levels: { brain: clear, heart: clear } });
  for (const i of [1, 2, 3, 7, 99]) expect(await page.evaluate(n => __cz.launch(n), i)).toBe(false);
  await expect(page.locator('h2')).toHaveText('Solo Campaign');
  await page.evaluate(() => {
    const b = document.querySelector<HTMLElement>('.campaign li.open button')!;
    b.dataset.level = '2';
    b.click();
  });
  await expect(page.locator('.campaign li.open')).toContainText('Skin');
  await page.evaluate(() => {
    const b = document.querySelector<HTMLElement>('.campaign li.open button')!;
    b.dataset.a = 'launch';
    b.dataset.level = '1';
    b.click();
  });
  expect(await page.evaluate(() => __cz.mode)).toBe('menu');
});
for (const [why, text] of [
  ['hull', /ship was destroyed/i],
  ['tissue', /tissue|healthy/i],
  ['dose', /dose budget/i],
  ['goal', /seeds|escaped/i],
] as const)
  test(`defeat by ${why}: a reason, advice, no unlock`, async ({ page }) => {
    await open(page);
    await launch(page, 'Skin');
    await page.evaluate(w => {
      const s = __cz.s,
        p = s.ship;
      __cz.auto(true);
      __cz.skip(300);
      if (w === 'hull') {
        p.hull = 0.5;
        p.inv = 0;
        s.orbs.push({ id: 1, x: p.x, y: p.y, z: p.z + 1, px: p.x, py: p.y, pz: p.z + 1, vx: 0, vy: 0, vz: 0, r: 5, dead: false });
      }
      if (w === 'dose') s.dose = 0.1;
      if (w === 'goal') {
        s.goal = 7;
        s.foes.push({
          ...(s.foes[0] ?? {}),
          id: 999,
          type: 'seed',
          mode: 'flee',
          x: 0,
          y: 0,
          z: p.z + 90,
          ax: 0,
          ay: 0,
          az: 90,
          hp: 9,
          max: 9,
          r: 1,
          t: 0,
          anchor: -1,
          cluster: -1,
          link: -1,
          shield: false,
          counted: true,
          seed: 0.5,
        });
      }
      if (w === 'tissue') {
        __cz.auto(false);
        s.tissue = 0.5;
      }
    }, why);
    if (why === 'tissue') {
      await page.mouse.move(480, 270);
      await page.mouse.down();
    } // hold fire with a healthy cell in the way
    await page.waitForFunction(w => {
      if (w === 'tissue' && __cz.s.outcome === 'playing') {
        const s = __cz.s,
          z = s.ship.z + 16;
        if (!s.cells.some((c: any) => c.id === 999)) s.cells.push({ id: 999, r: 4, hp: 0.1, hurt: 0, cluster: -1, x: 0, y: 0, z });
        const c = s.cells.find((q: any) => q.id === 999);
        c.x = s.ship.x + s.ax * 0.016;
        c.y = s.ship.y + s.ay * 0.016;
        c.z = z;
      }
      return __cz.mode === 'lost';
    }, why);
    expect(await page.evaluate(() => __cz.s.why)).toBe(why);
    await expect(page.locator('h2')).toHaveText('MISSION FAILED');
    await expect(page.locator('.big')).toHaveText(text);
    await expect(page.locator('.mission')).toContainText('Try this');
    await expect(page.locator('.side dl')).toContainText('Accuracy');
    expect((await saved(page)).levels).toEqual({});
    await page.click('text=Main Menu');
    await page.click('text=Solo Campaign');
    await expect(page.locator('.campaign li.locked')).toHaveCount(4);
  });
test('Try Again continues from the checkpoint and can still win', async ({ page }) => {
  await open(page, { ...armed, levels: { skin: clear } });
  await launch(page, 'Lung');
  await page.evaluate(() => {
    __cz.auto(true);
    while (__cz.s.section < 2) __cz.skip(30);
    __cz.s.dose = 0.1;
  });
  await page.waitForSelector('text=MISSION FAILED');
  const mark = await page.evaluate(() => __cz.s.mark.score);
  await page.click('text=Try Again');
  expect(await page.evaluate(() => [__cz.mode, __cz.s.section, __cz.s.stats.retries, __cz.s.outcome])).toEqual(['play', 2, 1, 'playing']);
  expect(await page.evaluate(() => __cz.s.score)).toBeGreaterThanOrEqual(mark);
  expect(await fly(page)).toBe('won');
  await expect(page.locator('.sum .star.on')).toHaveCount(2);
  expect((await saved(page)).levels.skin).toEqual(clear);
});
test('a completed level can be replayed: the best score stays and repeat XP is small', async ({ page }) => {
  await open(page, { xp: 210000, levels: { skin: { ...clear, best: 9999999 } } });
  await launch(page, 'Skin');
  await fly(page);
  await page.waitForSelector('text=LEVEL COMPLETE!');
  const s = await saved(page);
  expect(s.levels.skin.best).toBe(9999999);
  expect(s.levels.skin.clears).toBe(2);
  expect(s.xp - 210000).toBeLessThan(40000);
  await page.click('text=Replay');
  expect(await page.evaluate(() => [__cz.mode, __cz.s.score])).toEqual(['play', 0]);
});
test('the score shown is the score earned: the recorded run replays to the same state', async ({ page }) => {
  await open(page);
  await launch(page, 'Skin');
  await fly(page, 0.5);
  const c = await page.evaluate(() => __cz.check());
  expect(c.again).toBe(c.live);
});

test('mouse: aim at real enemies, fire, and score', async ({ page }) => {
  await open(page);
  await launch(page, 'Skin');
  await page.mouse.move(480, 270);
  const end = Date.now() + 40000;
  let kills = 0,
    down = false;
  while (kills < 3 && Date.now() < end) {
    const q = await page.evaluate(() => {
      const s = __cz.s,
        f = s.foes.filter((x: any) => x.hp > 0 && x.z > s.ship.z + 12 && x.z < s.ship.z + 80).sort((a: any, b: any) => a.z - b.z)[0],
        a = f && __cz.view.project(s, f.x, f.y, f.z);
      return { kills: s.stats.kills, at: a?.ok ? a : null, lock: s.lock >= 0, mode: __cz.mode };
    });
    kills = q.kills;
    expect(q.mode).toBe('play');
    if (q.at) await page.mouse.move(q.at.x, q.at.y);
    if (q.lock !== down) {
      down = q.lock;
      await (down ? page.mouse.down() : page.mouse.up());
    }
  }
  expect(kills).toBeGreaterThanOrEqual(3);
  expect(await page.evaluate(() => __cz.s.score)).toBeGreaterThan(0);
});
test('keyboard: dodge, change weapon, pause, resume and restart', async ({ page }) => {
  await open(page, { ...armed, levels: { skin: clear } });
  await launch(page, 'Lung');
  await page.evaluate(() => {
    while (__cz.s.unlocked < 2) __cz.skip(30);
  });
  const x = await page.evaluate(() => __cz.s.ship.x as number);
  await page.keyboard.down('a');
  await page.waitForFunction(v => __cz.s.ship.x < v - 2, x);
  await page.keyboard.up('a');
  await page.keyboard.press('2');
  await page.waitForFunction(() => __cz.s.weapon === 1);
  await page.keyboard.press('Escape');
  await expect(page.locator('text=Paused')).toBeVisible();
  const z = await page.evaluate(() => __cz.s.ship.z);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => __cz.s.ship.z)).toBe(z);
  await page.click('text=Resume');
  await page.waitForFunction(v => __cz.s.ship.z > v, z);
  await page.keyboard.press('Escape');
  await page.click('text=Restart level');
  expect(await page.evaluate(() => __cz.s.ship.z)).toBeLessThan(z);
});
test('every menu screen opens and its Back button is in view', async ({ page }) => {
  await open(page, { xp: 1e6, levels: { skin: clear, lung: clear, brain: clear } });
  for (const n of ['hangar', 'daily', 'campaign', 'ranks', 'medals', 'codex', 'pilot', 'settings', 'duel']) {
    await page.click(`.home [data-a="${n}"] >> nth=0`);
    await expect(page.locator('h2')).toBeVisible();
    await expect(page.locator('.back')).toBeInViewport({ ratio: 1 });
    await page.click('.back');
  }
});
test('rankings show only this player and say that the world list is not connected', async ({ page }) => {
  await open(page, { levels: { skin: clear }, boards: { 'ranked:skin': [{ score: 123456, day: 20816 }] } });
  await page.click('text=Leaderboards');
  await expect(page.locator('.table li')).toHaveCount(1);
  await expect(page.locator('.table')).toContainText('123,456');
  await expect(page.locator('.note')).toContainText('not connected');
  await page.click('.tabs >> text=Radiation Duel');
  await expect(page.locator('.table')).toHaveCount(0);
});
test('equipment is bought with credits, kept after a refresh, and switched off in ranked', async ({ page }) => {
  await open(page, { levels: { skin: clear }, credits: 4000 });
  await page.click('text=Radiation Lab');
  await page.click('.tabs >> text=Systems');
  await page.click('text=Shield plating');
  await page.click('.tabs >> text=Ships');
  await page.click('text=TITAN');
  await page.click('.sheet >> text=Buy');
  await expect(page.locator('.purse')).toHaveText('500');
  await page.reload();
  await page.waitForFunction(() => (window as any).__cz);
  await launch(page, 'Skin');
  expect(await page.evaluate(() => __cz.s.ship.hull)).toBe(170);
  await page.keyboard.press('Escape');
  await page.click('text=Main menu');
  await page.click('text=Solo Campaign');
  await page.click('.campaign button:has-text("Skin")');
  await page.click('text=Ranked run');
  expect(await page.evaluate(() => __cz.s.ship.hull)).toBeLessThanOrEqual(100);
});
test('it runs inside a locked-down frame with no storage', async ({ page }) => {
  await page.route('**/host', r =>
    r.fulfill({
      contentType: 'text/html',
      body: '<iframe sandbox="allow-scripts" src="/cell-zero.html" style="width:900px;height:500px;border:0"></iframe>',
    }),
  );
  await page.goto('/host');
  const f = page.frameLocator('iframe');
  await f.locator('.modes .play').click();
  await f.locator('.dock >> text=Launch').click();
  await expect(f.locator('body')).toHaveClass(/playing/);
  await expect(f.locator('#score')).toBeVisible();
});
test.describe('phone held sideways', () => {
  test.use({ viewport: { width: 750, height: 342 }, hasTouch: true, isMobile: true, deviceScaleFactor: 0.25 });
  test('victory and defeat buttons are reachable', async ({ page }) => {
    await open(page);
    await page.tap('text=Solo Campaign');
    await page.tap('.campaign li.open button');
    await page.tap('.dock >> text=Launch');
    await fly(page);
    await expect(page.locator('.row >> text=Radiation Lab')).toBeInViewport({ ratio: 1 });
    await page.tap('text=Replay');
    await page.evaluate(() => {
      __cz.auto(true);
      __cz.skip(300);
      __cz.s.dose = 0.1;
    });
    await expect(page.locator('text=Try Again').first()).toBeInViewport({ ratio: 1, timeout: 30000 });
    await page.tap('.go');
    expect(await page.evaluate(() => __cz.mode)).toBe('play');
  });
});
