/** Real touch input: every gesture here is sent to the browser as fingers on glass, never by calling the game. */
import { expect, test, type Page } from '@playwright/test';
import { FIRE, Hands, LOOK, middle, play, STICK } from './hands';
/* eslint-disable @typescript-eslint/no-explicit-any */
declare const __cz: any;
const clear = { clears: 1, best: 210000, stars: 3, time: 130, accuracy: 0.7, chain: 40 };
test.use({ viewport: { width: 750, height: 342 }, hasTouch: true, isMobile: true, deviceScaleFactor: 0.25 }); // few pixels: these machines draw in software

/** Power for every mission so far. */
const armed = { credits: 0, arms: [2, 2, 3, 2] };
const start = async (page: Page, organ = 'Skin', save: object = {}) => {
  await page.addInitScript(v => localStorage.setItem('cell-zero-3', v), JSON.stringify({ quality: 0, ...armed, ...save }));
  await page.goto('/');
  await page.waitForFunction(() => (window as any).__cz);
  await page.tap('text=Solo Campaign');
  await page.tap(`.campaign button:has-text("${organ}")`);
  await expect(page.locator('.dock >> text=Launch')).toBeInViewport({ ratio: 1 });
  await page.tap('.dock >> text=Launch');
  await expect(page.locator('#bfire')).toBeVisible();
};
const read = <T>(page: Page, f: (s: any, ctl: any) => T) => page.evaluate(`(${f.toString()})(__cz.s, __cz.ctl)`) as Promise<T>;

test('move, aim and fire at the same time, and only FIRE fires', async ({ page }) => {
  await start(page);
  await page.evaluate(() => (__cz.s.ship.inv = 1e9));
  const h = await Hands.on(page),
    fire = await middle(page, '#bfire'),
    shots = () => read(page, s => s.stats.shots as number);
  // left thumb alone
  await h.press(STICK, 110, 250);
  await h.move({ [STICK]: { x: 150, y: 250 } });
  await page.waitForFunction(() => __cz.s.ship.x > 1);
  expect(await read(page, (_, c) => c.lx)).toBe(0);
  // and the right thumb, dragging
  await h.press(LOOK, 520, 130);
  for (let i = 1; i <= 8; i++) await h.move({ [STICK]: { x: 70, y: 250 }, [LOOK]: { x: 520 - i * 12, y: 130 } });
  await page.waitForFunction(() => __cz.s.ax < -0.3 && __cz.s.ship.vx < -3);
  expect(await shots()).toBe(0);
  // a drag that ends on top of the FIRE button does not fire
  await h.move({ [LOOK]: fire });
  await page.waitForTimeout(250);
  expect(await shots()).toBe(0);
  // three fingers: fly, aim and fire
  await h.move({ [LOOK]: { x: 480, y: 130 }, [STICK]: { x: 150, y: 250 } });
  await h.press(FIRE, fire.x, fire.y);
  const from = await read(page, (s, c) => ({ x: s.ship.x, lx: c.lx, shots: s.stats.shots }));
  for (let i = 1; i <= 10; i++) {
    await h.move({ [LOOK]: { x: 480 - i * 8, y: 130 } });
    await page.waitForTimeout(30);
  }
  await page.waitForFunction(f => __cz.s.stats.shots > f.shots + 3 && __cz.s.ship.x > f.x + 1 && __cz.ctl.lx < f.lx - 0.2, from);
  // letting go of FIRE stops the beam at once, while the other two fingers stay down
  await h.lift(FIRE);
  await page.waitForFunction(() => !__cz.ctl.firing());
  await page.waitForTimeout(80);
  const stopped = await shots();
  await page.waitForTimeout(500);
  expect(await shots()).toBe(stopped);
  expect(await read(page, (_, c) => c.stick.on)).toBe(true);
  // a quick tap fires too (these slow machines can take a few ticks to see the finger go), and holding FIRE while dragging it also turns the view
  await h.press(FIRE, fire.x, fire.y);
  await h.lift(FIRE);
  await page.waitForFunction(n => __cz.s.stats.shots > n, stopped);
  await page.waitForTimeout(300);
  expect(await shots()).toBeLessThan(stopped + 5);
  const lx = await read(page, (_, c) => c.lx);
  await h.press(FIRE, fire.x, fire.y);
  await h.move({ [FIRE]: { x: fire.x - 40, y: fire.y } });
  await page.waitForFunction(v => __cz.ctl.lx < v - 0.05 || __cz.ctl.lx === -0.85, lx);
  // fingers that the phone takes away are not left pressed
  await h.lift(FIRE);
  await h.lift(LOOK);
  await h.lift(STICK);
  expect(await read(page, (_, c) => [c.firing(), c.stick.on])).toEqual([false, false]);
});

test('in combat: change weapon, open Dose Vision while moving, charge HADRON, burst, pause', async ({ page }) => {
  await start(page, 'Brain', { levels: { skin: clear, lung: clear } });
  await page.evaluate(() => {
    __cz.auto(true);
    while (__cz.s.unlocked < 4) __cz.skip(10);
    __cz.auto(false);
    __cz.s.ship.inv = 1e9;
  });
  const h = await Hands.on(page),
    fire = await middle(page, '#bfire'),
    swap = await middle(page, '#bswap .face'),
    eye = await middle(page, '#bvision');
  await h.press(STICK, 110, 250);
  await h.move({ [STICK]: { x: 150, y: 230 } });
  const first = await read(page, s => s.weapon as number);
  for (let i = 1; i <= 4; i++) {
    await h.press(4, swap.x, swap.y);
    await h.lift(4);
    await page.waitForFunction(w => __cz.s.weapon === w, (first + i) % 4);
  }
  expect(await read(page, (s, c) => [s.stats.shots, c.stick.on])).toEqual([expect.any(Number), true]);
  await h.press(4, eye.x, eye.y);
  await h.lift(4);
  await page.waitForFunction(() => __cz.s.vision > 0 && __cz.ctl.stick.on);
  await expect(page.locator('#hud')).toHaveClass(/seeing/);
  await expect(page.locator('#scan')).toBeInViewport({ ratio: 1 });
  // charge weapon: the ring fills, letting go early cancels it, holding releases one heavy shot
  while ((await read(page, s => s.weapon as number)) !== 3) {
    await h.press(4, swap.x, swap.y);
    await h.lift(4);
    await page.waitForTimeout(60);
  }
  const n = await read(page, s => s.stats.shots as number);
  await h.press(FIRE, fire.x, fire.y);
  await page.waitForFunction(() => __cz.s.charge > 8);
  await expect(page.locator('#bfire')).toHaveClass(/charging/);
  await h.lift(FIRE);
  await page.waitForFunction(() => __cz.s.charge === 0);
  expect(await read(page, s => s.stats.shots as number)).toBe(n);
  await h.press(FIRE, fire.x, fire.y);
  await page.waitForFunction(k => __cz.s.stats.shots === k + 1, n);
  await h.lift(FIRE);
  // double tap on the stick side is a burst
  await h.lift(STICK);
  await page.waitForTimeout(400);
  expect(await read(page, s => s.ship.dashCd <= 0)).toBe(true);
  await Promise.all([h.press(STICK, 110, 250), h.lift(STICK), h.press(STICK, 112, 250)]);
  await page.waitForFunction(() => __cz.s.ship.dashCd > 0);
  await h.lift(STICK);
  await page.tap('#bpause');
  await expect(page.locator('text=Paused')).toBeVisible();
  const z = await read(page, s => s.ship.z);
  await page.waitForTimeout(300);
  expect(await read(page, s => s.ship.z)).toBe(z);
});

test('gestures never scroll, zoom or select the page', async ({ page }) => {
  await start(page);
  const h = await Hands.on(page);
  await page.evaluate(() => {
    (window as any).open_ = 0;
    addEventListener('touchmove', e => !e.defaultPrevented && (window as any).open_++);
  });
  await h.press(STICK, 100, 300);
  await h.press(LOOK, 600, 60);
  for (let i = 1; i <= 10; i++)
    await h.move({ [STICK]: { x: 100 + i * 12, y: 300 - i * 18 }, [LOOK]: { x: 600 - i * 20, y: 60 + i * 15 } }); // a pinch, elsewhere
  await h.lift(LOOK);
  await h.lift(STICK);
  await page.touchscreen.tap(400, 100);
  await page.touchscreen.tap(400, 100); // double tap to zoom, elsewhere
  expect(await page.evaluate(() => [scrollX, scrollY, visualViewport!.scale, String(getSelection()), (window as any).open_])).toEqual([
    0,
    0,
    1,
    '',
    0,
  ]);
});

test('settings change the controls and stay after a refresh', async ({ page }) => {
  await start(page);
  await page.tap('#bpause');
  await page.tap('text=Settings');
  await page.locator('[name="touch.lefty"]').check();
  await page.locator('[name="touch.depth"]').check();
  await page.locator('[name="touch.haptics"]').uncheck();
  await page.locator('[name="touch.look"]').fill('2');
  await page.locator('[name="touch.size"]').fill('1.2');
  await page.tap('.back');
  await page.tap('text=Resume');
  expect((await middle(page, '#bfire')).x).toBeLessThan(375);
  expect((await middle(page, '#stick')).x).toBeGreaterThan(375);
  expect(await read(page, (_, c) => c.set)).toMatchObject({ lefty: true, depth: true, haptics: false, look: 2, size: 1.2 });
  const h = await Hands.on(page);
  await h.press(STICK, 640, 250);
  await h.move({ [STICK]: { x: 600, y: 250 } });
  await page.waitForFunction(() => __cz.s.ship.x < -1);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('cell-zero-3')!).touch);
  expect(saved).toMatchObject({ lefty: true, look: 2, size: 1.2, haptics: false });
});

for (const [w, h] of [
  [568, 320],
  [667, 375],
  [844, 390],
  [932, 430],
  [1180, 820],
  [390, 844],
])
  test(`layout ${w} by ${h}: every control on screen, big enough and clear of the others`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await start(page, 'Lung', { levels: { skin: clear } });
    await page.waitForSelector('#bswap .face'); // drawn with the first picture
    for (const [lefty, size] of [
      [false, 1],
      [true, 1],
      [false, 1.3],
    ] as const) {
      await page.evaluate(
        ([l, z]) => {
          document.body.classList.toggle('lefty', l as boolean);
          document.body.style.setProperty('--size', String(z));
        },
        [lefty, size],
      );
      const box = await page.evaluate(() =>
        Object.fromEntries(
          ['#stick', '#bfire', '#bswap .face', '#bvision', '#bpause', '#vitals', '.orders', '#combo'].map(q => {
            const r = document.querySelector(q)!.getBoundingClientRect();
            return [q, [r.left, r.top, r.right, r.bottom]];
          }),
        ),
      );
      const names = Object.keys(box);
      for (const n of names) {
        const [l, t, r, b] = box[n];
        expect(l, `${n} ${lefty} ${size}`).toBeGreaterThanOrEqual(0);
        expect(t, n).toBeGreaterThanOrEqual(0);
        expect(r, n).toBeLessThanOrEqual(w);
        expect(b, n).toBeLessThanOrEqual(h);
        if (n.startsWith('#b')) expect(Math.min(r - l, b - t), n).toBeGreaterThanOrEqual(43.9);
        for (const m of names) {
          if (m <= n) continue;
          const o = box[m],
            over = Math.min(r, o[2]) - Math.max(l, o[0]) > 1 && Math.min(b, o[3]) - Math.max(t, o[1]) > 1;
          expect(over, `${n} over ${m}, lefty ${lefty}, size ${size}`).toBe(false);
        }
      }
      expect(box['#bfire'][2] - box['#bfire'][0]).toBeGreaterThanOrEqual(84);
    }
  });

test('a whole mission is won with two thumbs', async ({ page }) => {
  test.setTimeout(480_000); // a mission takes two minutes, or much longer when every picture is drawn without a graphics card
  await start(page);
  const h = await Hands.on(page);
  expect(await play(page, h, true)).toBe('won');
  await expect(page.locator('text=LEVEL COMPLETE!')).toBeVisible();
  expect(await read(page, s => s.stats.hits)).toBeGreaterThanOrEqual(0);
  const c = await page.evaluate(() => __cz.check());
  expect(c.again).toBe(c.live); // the recorded touch run replays exactly
});
test('a mission is lost with two thumbs: careless fire empties the dose budget', async ({ page }) => {
  test.setTimeout(200_000);
  await start(page);
  const h = await Hands.on(page);
  expect(await play(page, h, false)).toBe('lost');
  await expect(page.locator('h2')).toHaveText('MISSION FAILED');
  await expect(page.locator('text=Try Again').first()).toBeInViewport({ ratio: 1 });
});

for (const [w, h] of [
  [568, 320],
  [844, 390],
  [390, 844],
  [1180, 820],
])
  test(`duel layout ${w} by ${h}: the score bar and the result fit`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto('/');
    await page.waitForFunction(() => (window as any).__cz);
    await page.tap('text=Radiation Duel');
    await expect(page.locator('text=Invite a friend')).toHaveCount(0); // this copy has no server, and says so
    await expect(page.locator('text=Two players need the online version')).toBeVisible();
    await page.tap('text=Ace');
    await page.waitForFunction(() => __cz.duel?.rival && __cz.s.tick > 60, null, { timeout: 40_000 });
    const box = async (q: string) => (await page.locator(q).boundingBox())!;
    const v = await box('#versus');
    for (const q of ['.orders', '#bpause', '#stick', '#bfire', '#bswap']) {
      const o = await box(q),
        x = Math.min(v.x + v.width, o.x + o.width) - Math.max(v.x, o.x),
        y = Math.min(v.y + v.height, o.y + o.height) - Math.max(v.y, o.y);
      expect(x > 1 && y > 1, `score bar over ${q}`).toBe(false);
    }
    expect(v.x).toBeGreaterThanOrEqual(0);
    expect(v.x + v.width).toBeLessThanOrEqual(w);
    // Doing nothing: the rival finishes, and doing nothing must not win.
    await page.evaluate(() => {
      __cz.duel.startAt = Date.now() - 171_000;
    });
    await expect(page.locator('h2')).toHaveText('DEFEAT', { timeout: 40_000 });
    for (const q of ['text=Rematch', 'text=Leave', '.sumrow']) await expect(page.locator(q)).toBeInViewport({ ratio: 0.95 });
    await expect(page.locator('text=It does not count')).toBeVisible();
    await page.tap('text=Rematch');
    await page.waitForFunction(() => __cz.duel.round === 2 && __cz.mode === 'play');
  });
