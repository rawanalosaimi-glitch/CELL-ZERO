/** Real fingers for the browser tests: every gesture is sent as a touch on glass, never by calling the game. */
import type { Page } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */
declare const __cz: any;
export class Hands {
  private down = new Map<number, { x: number; y: number }>();
  private constructor(private cdp: any) {}
  static async on(page: Page) {
    return new Hands(await page.context().newCDPSession(page));
  }
  has = (id: number) => this.down.has(id);
  at = (id: number) => this.down.get(id)!;
  private send(type: string) {
    return this.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...this.down].map(([id, p]) => ({ id, ...p })) });
  }
  async press(id: number, x: number, y: number) {
    this.down.set(id, { x, y });
    await this.send('touchStart');
  }
  /** Moves any number of fingers in one event. */
  async move(to: Record<number, { x: number; y: number }>) {
    for (const [id, p] of Object.entries(to)) if (this.down.has(+id)) this.down.set(+id, p);
    if (this.down.size) await this.send('touchMove');
  }
  async lift(id: number) {
    const p = this.down.get(id)!;
    this.down.delete(id);
    await this.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: this.down.size ? [{ id, ...p }] : [] });
  }
}

export const middle = async (page: Page, sel: string) => {
  const b = (await page.locator(sel).boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};

export const STICK = 1,
  LOOK = 2,
  FIRE = 3;

/** Two thumbs play the whole mission in real time. The scripted pilot only says what it wants; fingers have to do it. */
export async function play(page: Page, h: Hands, careful: boolean) {
  const fire = await middle(page, '#bfire'),
    swap = await middle(page, '#bswap .face'),
    look = { x: 470, y: 130 };
  await page.evaluate(() => __cz.coach(true));
  await h.press(STICK, 110, 250);
  await h.press(LOOK, look.x, look.y);
  let swapped = 0;
  for (;;) {
    const q = await page.evaluate(() => {
      const s = __cz.s,
        w = __cz.wish;
      return {
        mode: __cz.mode as string,
        mx: w.mx,
        my: w.my,
        fire: w.fire as boolean,
        weapon: w.weapon as number,
        now: s.weapon as number,
        unlocked: s.unlocked as number,
        ex: w.ax / 1000 - __cz.ctl.lx,
        ey: w.ay / 1000 - __cz.ctl.ly,
      };
    });
    if (q.mode !== 'play') return q.mode;
    const k = 342 / (0.6009 * 3.8),
      go = (v: number) => Math.max(-70, Math.min(70, v * k * 0.8));
    let { x, y } = h.at(LOOK);
    x += go(careful ? q.ex : 0.3);
    y -= go(careful ? q.ey : 0.3);
    if (x < 330 || x > 720 || y < 10 || y > 330) {
      await h.lift(LOOK); // out of glass: put the thumb back in the middle
      await h.press(LOOK, look.x, look.y);
    } else await h.move({ [LOOK]: { x, y }, [STICK]: { x: 110 + q.mx * 50, y: 250 - q.my * 50 } });
    const want = careful ? q.fire : true;
    if (want && !h.has(FIRE)) await h.press(FIRE, fire.x, fire.y);
    if (!want && h.has(FIRE)) await h.lift(FIRE);
    if (careful && q.weapon >= 0 && q.weapon !== q.now && Date.now() - swapped > 350) {
      swapped = Date.now();
      await h.press(5, swap.x, swap.y);
      await h.lift(5);
    }
  }
}
