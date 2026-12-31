/**
 * Where the online tests play: the local server, or a real deployment with CZ_URL=https://… npm run e2e:online.
 * On a real deployment the server is untouched. Only the page inside the test browser gets the test hooks, which
 * the game otherwise offers on localhost alone.
 */
import { test as base, type Browser, type BrowserContext } from '@playwright/test';
export { expect, type Browser, type Page } from '@playwright/test';
import type { Page as P } from '@playwright/test';

export const SITE = (process.env.CZ_URL || 'http://localhost:8787').replace(/\/+$/, '');
const HOST = new URL(SITE).hostname,
  keys = new Set<string>();

const remember = async (c: BrowserContext) => {
  const { origins } = await c.storageState();
  for (const o of origins) for (const i of o.localStorage) if (i.name === 'cell-zero-key') keys.add(i.value);
};
export const test = base.extend<object, { browser: Browser }>({
  browser: [
    async ({ browser }, use) => {
      const make = browser.newContext.bind(browser);
      browser.newContext = async o => {
        const c = await make(o),
          close = c.close.bind(c);
        c.close = async () => {
          await remember(c).catch(() => {});
          await close();
        };
        if (HOST !== 'localhost')
          await c.route('**/assets/*.js', async r => {
            const answer = await r.fetch(),
              code = await answer.text();
            await r.fulfill({ response: answer, body: code.replace(/(["'`])127\.0\.0\.1\1/, JSON.stringify(HOST)) });
          });
        return c;
      };
      await use(browser);
    },
    { scope: 'worker' },
  ],
});
/**
 * After every test. Pages left open would keep flying in the background and slow down the next test, and test pilots
 * must not stay in the friend lists and rankings of real players, so their accounts are deleted.
 */
export async function tidy(browser: Browser) {
  for (const c of browser.contexts()) await c.close();
  if (!keys.size) return;
  const c = await browser.newContext(),
    p = await c.newPage();
  await p.goto(SITE + '/none'); // the right origin, without starting the game
  for (const key of keys) {
    const gone = await p.evaluate(
      ([url, key]) =>
        new Promise<boolean>(done => {
          const w = new WebSocket(url),
            say = (n: number, op: string) => w.send(JSON.stringify({ n, op, key, name: 'Test', avatar: 0 }));
          w.onopen = () => say(1, 'enter');
          w.onmessage = e => {
            const m = JSON.parse(e.data);
            if (m.n === 1) say(2, 'erase');
            if (m.n === 2) done(!m.no);
          };
          w.onclose = () => done(false);
          setTimeout(() => done(false), 10_000);
        }),
      [SITE.replace(/^http/, 'ws') + '/world', key] as const,
    );
    if (!gone) console.log('a test account was not deleted');
  }
  keys.clear();
  await c.close();
}

/** A diary of a match for tests that break connections: what each page knew every two seconds, and what the server said. */
export function diary(pages: Record<string, P>, look: () => unknown) {
  const t0 = Date.now(),
    lines: string[] = [],
    note = (text: string) => void lines.push(`${((Date.now() - t0) / 1000).toFixed(1)} ${text}`);
  for (const [n, p] of Object.entries(pages))
    p.on('websocket', w => {
      const at = new URL(w.url()).pathname.split('/')[1];
      note(`${n} opens ${at}`);
      w.on('close', () => note(`${n} closed ${at}`));
      w.on('framereceived', f => {
        const m = String(f.payload);
        if (/^{"t":"(room|gap|no)"/.test(m)) note(`${n} < ${m.replace(/"id":"[^"]*",/, '').slice(0, 420)}`);
      });
    });
  const timer = setInterval(() => {
    for (const [n, p] of Object.entries(pages))
      void p.evaluate(look).then(
        v => note(`${n} ${JSON.stringify(v)}`),
        () => 0,
      );
  }, 2000);
  return {
    note,
    /** Runs the rest of the test and prints the diary if it fails. */
    async around(rest: () => Promise<void>) {
      try {
        await rest();
      } catch (e) {
        console.log(lines.join('\n'));
        throw e;
      } finally {
        clearInterval(timer);
      }
    },
  };
}
