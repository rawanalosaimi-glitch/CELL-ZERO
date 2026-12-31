/** npm run duel: scripted pilots of different styles play the arena, to see which style the scoring favours. */
import { careful, createBot, PILOTS } from '../src/sim/bot';
import { duelRun, judge, PARTS, tally } from '../src/sim/duel';
import { step } from '../src/sim/step';
import type { Input, State } from '../src/sim/types';

type Pilot = (s: State) => Input;
const styles: Record<string, (n: number) => Pilot> = {
  'practice Rookie': PILOTS[0].fly,
  'practice Veteran': PILOTS[1].fly,
  'practice Ace, careful': PILOTS[2].fly,
  'fast and careless': n => createBot(1, n),
  'photon only': n => createBot(1, n, 0),
  'electron only': n => createBot(1, n, 1),
  'proton only': n => createBot(1, n, 2),
  'carbon only': n => createBot(1, n, 3),
  reckless: n => {
    const b = createBot(1, n);
    return s => ({ ...b(s), fire: true });
  },
  'careful photon': n => careful(n, 0),
  'careful proton': n => careful(n, 2),
  'careful carbon': n => careful(n, 3),
  'never fires': n => {
    const b = createBot(1, n);
    return s => ({ ...b(s), fire: false });
  },
};
const N = 12,
  names = Object.keys(styles),
  runs = names.map((k, j) =>
    Array.from({ length: N }, (_, n) => {
      const s = duelRun(n + 1),
        p = styles[k](n * 31 + j);
      while (s.outcome === 'playing') step(s, p(s));
      return s;
    }),
  );
const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
console.log('| pilot | points | ' + PARTS.join(' | ') + ' | finished | failed | time |\n|---|---|' + '---|'.repeat(PARTS.length + 3));
names.forEach((k, j) => {
  const t = runs[j].map(tally);
  console.log(
    `| ${k} | ${Math.round(avg(t.map(x => x.total)))} | ${PARTS.map(p => Math.round(avg(t.map(x => x.raw[p])) * 100) + '%').join(' | ')} | ${t.filter(x => x.won).length}/${N} | ${t
      .filter(x => x.why && x.why !== 'time')
      .map(x => x.why)
      .join(' ')} | ${Math.round(avg(t.map(x => x.ticks)) / 60)}s |`,
  );
});
console.log('\nWins of the row against the column, same seeds:\n\n| | ' + names.join(' | ') + ' |\n|---|' + '---|'.repeat(names.length));
names.forEach((k, a) => {
  console.log(
    `| **${k}** | ` +
      names
        .map((_, b) => {
          if (a === b) return '·';
          let w = 0;
          for (let n = 0; n < N; n++) w += judge({ state: runs[a][n], quit: false }, { state: runs[b][n], quit: false }) === 0 ? 1 : 0;
          return w;
        })
        .join(' | ') +
      ' |',
  );
});
