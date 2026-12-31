/** Run last: no test pilot may be left on any leaderboard. The pilot that looks is deleted like the others. */
import { LEVELS } from '../../src/content/campaign';
import { expect, SITE, test, tidy } from './site';

test.afterEach(({ browser }) => tidy(browser));

test('no test pilot is left on any leaderboard', async ({ browser }) => {
  const p = await (await browser.newContext()).newPage(),
    boards = [
      'global',
      'weekly',
      ...LEVELS.map(l => 'level:' + l.id),
      'daily:' + Math.floor(Date.now() / 86_400_000),
      'duel',
      'cup',
      'squad',
    ];
  await p.goto(SITE + '/none');
  const lists = await p.evaluate(
    ([url, names]) =>
      new Promise<Record<string, string[]>>((done, no) => {
        const key = Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, '0')).join(''),
          w = new WebSocket(url),
          out: Record<string, string[]> = {};
        localStorage.setItem('cell-zero-key', key); // so that tidy finds it
        w.onopen = () => w.send(JSON.stringify({ n: 1, op: 'enter', key, name: 'QA Check', avatar: 0 }));
        w.onmessage = e => {
          const m = JSON.parse(e.data);
          if (m.no) no(new Error(m.no));
          if (m.n === 1) names.forEach((board, i) => w.send(JSON.stringify({ n: i + 2, op: 'board', board })));
          if (m.n > 1) out[names[m.n - 2]] = m.ok.map((r: { name: string }) => r.name);
          if (Object.keys(out).length === names.length) done(out);
        };
        setTimeout(() => no(new Error('no answer')), 20_000);
      }),
    [SITE.replace(/^http/, 'ws') + '/world', boards] as const,
  );
  for (const [board, names] of Object.entries(lists)) {
    console.log(board, names.length, 'pilots');
    expect(names.filter(n => n.startsWith('QA '))).toEqual([]);
  }
});
